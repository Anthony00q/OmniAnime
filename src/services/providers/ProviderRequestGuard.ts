import { CanceledError, type AxiosResponse, type GenericAbortSignal } from 'axios';
import { providerFailureCopy, type ProviderFailure, type RemoteProviderId } from '../../types/providerFailure';

export class ProviderRequestError extends Error {
  readonly code: string;

  constructor(
    readonly failure: ProviderFailure,
    status?: number,
    transportCode?: string,
  ) {
    super(providerFailureCopy(failure).title);
    this.name = 'ProviderRequestError';
    this.code = [failure.kind, status, transportCode].filter(Boolean).join(':');
  }
}

export function isProviderCancellation(error: unknown): boolean {
  const value = error as { name?: string; code?: string } | null;
  return value?.name === 'CanceledError' || value?.name === 'AbortError' || value?.code === 'ERR_CANCELED';
}

function retryAfterMs(value: unknown, now: number): number | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value).trim();
  const ms = /^\d+$/.test(text) ? Number(text) * 1000 : Date.parse(text) - now;
  return Number.isFinite(ms) ? Math.max(0, Math.min(ms, Number.MAX_SAFE_INTEGER - now)) : undefined;
}

function classifyResponse(
  provider: RemoteProviderId,
  response: Partial<AxiosResponse>,
  now: number,
  readPageRetryDelay?: (html: string) => number | undefined,
) {
  const { status, headers, data } = response;
  const html = typeof data === 'string' ? data.slice(0, 16_384) : '';
  const pageRetryDelay = readPageRetryDelay?.(html);
  const challenge =
    headers?.['cf-mitigated'] === 'challenge' ||
    (/\/cdn-cgi\/challenge-platform\//i.test(html) && /just a moment|checking your browser|challenge-form/i.test(html));
  const retryAfter = retryAfterMs(headers?.['retry-after'], now);
  if (status === 429 || pageRetryDelay !== undefined) {
    const wait = retryAfter ?? pageRetryDelay ?? 60_000;
    return new ProviderRequestError({ provider, kind: 'rate-limit', retryAt: now + Math.max(wait, 1000) }, status);
  }
  if (challenge) return new ProviderRequestError({ provider, kind: 'verification' }, status);
  if (status === 401 || status === 403) return new ProviderRequestError({ provider, kind: 'denied' }, status);
  if (status === 408) return new ProviderRequestError({ provider, kind: 'timeout' }, status);
  if (status === 404 || status === 410) return new ProviderRequestError({ provider, kind: 'not-found' }, status);
  if (status !== undefined && status >= 500) {
    const retryAt = status === 503 && retryAfter !== undefined && retryAfter > 0 ? now + retryAfter : undefined;
    return new ProviderRequestError({ provider, kind: 'unavailable', retryAt }, status);
  }
  if (status !== undefined && status >= 400)
    return new ProviderRequestError({ provider, kind: 'request-rejected' }, status);
}

export class ProviderRequestGuard {
  private held: ProviderRequestError | undefined;
  private probe: Promise<void> | undefined;

  constructor(
    private readonly provider: RemoteProviderId,
    private readonly now = Date.now,
    private readonly readPageRetryDelay?: (html: string) => number | undefined,
  ) {}

  get cooldown(): ProviderFailure | undefined {
    return this.held && (this.held.failure.retryAt ?? 0) > this.now() ? this.held.failure : undefined;
  }

  async run<T>(load: () => Promise<AxiosResponse<T>>, signal?: GenericAbortSignal): Promise<AxiosResponse<T>> {
    this.assertReady(signal);
    if (this.probe) {
      await this.waitForProbe(this.probe, signal);
      this.assertReady(signal);
    }
    if (!this.held) return this.execute(load);
    this.held = undefined;
    const request = this.execute(load);
    const release = () => {
      this.probe = undefined;
    };
    this.probe = request.then(release, release);
    return request;
  }

  private assertReady(signal?: GenericAbortSignal): void {
    if (signal?.aborted) throw new CanceledError();
    if (this.held && (this.held.failure.retryAt ?? 0) > this.now()) throw this.held;
  }

  private async waitForProbe(probe: Promise<void>, signal?: GenericAbortSignal): Promise<void> {
    if (!signal?.addEventListener || !signal.removeEventListener) return probe;
    let abort: () => void = () => {};
    const cancelled = new Promise<never>((_, reject) => {
      abort = () => reject(new CanceledError());
      signal.addEventListener!('abort', abort, { once: true });
    });
    try {
      await Promise.race([probe, cancelled]);
    } finally {
      signal.removeEventListener('abort', abort);
    }
  }

  private async execute<T>(load: () => Promise<AxiosResponse<T>>): Promise<AxiosResponse<T>> {
    try {
      const response = await load();
      const problem = classifyResponse(this.provider, response, this.now(), this.readPageRetryDelay);
      if (problem) throw problem;
      return response;
    } catch (error) {
      if (isProviderCancellation(error)) throw error;
      const problem = this.classify(error);
      if ((problem.failure.retryAt ?? 0) > Math.max(this.now(), this.held?.failure.retryAt ?? 0)) {
        this.held = problem;
      }
      throw problem;
    }
  }

  private classify(error: unknown): ProviderRequestError {
    if (error instanceof ProviderRequestError) return error;
    const value = error as { code?: string; response?: Partial<AxiosResponse> } | null;
    const response =
      value?.response && classifyResponse(this.provider, value.response, this.now(), this.readPageRetryDelay);
    if (response) return response;
    const code = value?.code ?? '';
    const kind = /^(?:ETIMEDOUT|ECONNABORTED)$/.test(code)
      ? 'timeout'
      : /^(?:ERR_TLS|ERR_SSL|CERT_|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO_)/.test(code)
        ? 'secure-connection'
        : /^(?:ERR_NETWORK|ENOTFOUND|EAI_AGAIN|ECONNRESET|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH|ENETDOWN|EPIPE)$/.test(
              code,
            )
          ? 'connection'
          : 'unknown';
    return new ProviderRequestError(
      { provider: this.provider, kind },
      undefined,
      /^[A-Z_0-9]{1,48}$/.test(code) ? code : undefined,
    );
  }
}
