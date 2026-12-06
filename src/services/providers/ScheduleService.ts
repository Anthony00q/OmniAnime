import type { ScheduleData } from '../../types/anime';
import type { ProviderGatewayPort } from './ProviderGateway';
import type { ProviderReadOptions } from './AnimeProvider';

interface FreshCacheEntry {
  data: ScheduleData;
  expiresAt: number;
}

interface StaleCacheEntry {
  data: ScheduleData;
  fetchedAt: number;
}

export interface ScheduleLogger {
  warn(message: string): void;
}

// Horario semanal por proveedor. El horario cambia poco: caché fresh de 30
// min y respaldo de 24h para servir el último conocido si la red falla.
export class ScheduleService {
  private readonly freshCache: Record<string, FreshCacheEntry> = {};
  private readonly staleCache: Record<string, StaleCacheEntry> = {};
  private readonly inFlight: Record<string, Promise<ScheduleData | null> | undefined> = {};

  constructor(
    private readonly providerGateway: ProviderGatewayPort,
    private readonly logger: ScheduleLogger = console,
  ) {}

  async getSchedule(force = false, providerId?: string, options?: ProviderReadOptions): Promise<ScheduleData | null> {
    const requested =
      typeof providerId === 'string' && providerId.trim()
        ? this.providerGateway.getProvider(providerId.trim())
        : undefined;
    const target = requested ?? this.providerGateway.activeProvider;
    const cacheKey = target.id;
    const now = Date.now();
    const freshTtlMs = 30 * 60 * 1000;
    const staleTtlMs = 24 * 60 * 60 * 1000;

    const readStale = (): ScheduleData | null => {
      const stale = this.staleCache[cacheKey];
      if (!stale || now - stale.fetchedAt > staleTtlMs) return null;
      return stale.data;
    };

    const cached = this.freshCache[cacheKey];
    if (!force && cached && cached.expiresAt > now) {
      return cached.data;
    }

    const present = (request: Promise<ScheduleData | null>) => (options?.strict ? request : request.catch(() => null));
    const active = this.inFlight[cacheKey];
    if (!force && active) return present(active);

    const pending: Promise<ScheduleData | null> = Promise.resolve().then(async () => {
      let data: ScheduleData | null;
      try {
        data = await target.getSchedule(force, { strict: true });
      } catch (error) {
        const stale = !force && readStale();
        if (!stale) throw error;
        this.logger.warn(`[Schedule] fallo en ${cacheKey}. Usando cache de respaldo.`);
        return stale;
      }
      if (data) {
        if (this.inFlight[cacheKey] === pending) {
          const fetchedAt = Date.now();
          this.freshCache[cacheKey] = { data, expiresAt: fetchedAt + freshTtlMs };
          this.staleCache[cacheKey] = { data, fetchedAt };
        }
        return data;
      }
      if (force) return null;
      const stale = readStale();
      if (stale) {
        this.logger.warn(`[Schedule] fallo en ${cacheKey}. Usando cache de respaldo.`);
        return stale;
      }
      return null;
    });

    this.inFlight[cacheKey] = pending;
    try {
      return await present(pending);
    } finally {
      if (this.inFlight[cacheKey] === pending) {
        delete this.inFlight[cacheKey];
      }
    }
  }

  clearFreshCache(): void {
    Object.keys(this.freshCache).forEach((key) => delete this.freshCache[key]);
  }
}
