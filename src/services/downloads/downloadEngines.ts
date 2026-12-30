import * as path from 'path';
import type { DownloadService, FfmpegRuntimeTools } from './DownloadService';
import { downloadHlsToMp4 } from '../hls/HlsNativeDownloader';
import { MP4UPLOAD_REFERER, resolveMp4UploadDirect } from './Mp4UploadResolver';
import type { Mp4UploadResolveFn } from './Mp4UploadResolver';
import { resolveVoeDirect } from './VoeResolver';
import type { VoeResolveFn } from './VoeResolver';
import { normalizeMp4UploadUrl, providerDownloadReferer, resolveHlsPlaybackUrl } from '../../utils/serverUtils';
import type { DownloadContext, DownloadEngine, DownloadResult, DownloadSource } from './downloadContracts';

// Adaptadores sobre la implementación existente: sin reintentos ni fallback propios.

function handles(serverId: string, source: DownloadSource): boolean {
  return source.canonicalServer === serverId || source.server === serverId;
}

export class MegaDownloadEngine implements DownloadEngine {
  readonly id = 'Mega';
  // Mega no sigue la ladder global: su concurrencia se congela por stream y el
  // controller no debe sondearla ni moverla (capacidad not-applicable).
  readonly concurrencyApplication = 'not-applicable' as const;

  constructor(private readonly downloadService: DownloadService) {}

  canHandle(source: DownloadSource): boolean {
    return handles('Mega', source);
  }

  async download(source: DownloadSource, ctx: DownloadContext): Promise<DownloadResult> {
    // Mega aplica el cambio en el siguiente slice: megajs fija maxConnections al
    // crear el stream.
    const ok = await this.downloadService.downloadMega(
      source.url,
      ctx.dest,
      (fraction01, loadedBytes) => {
        ctx.onProgress({ fraction01, ...(loadedBytes !== undefined ? { loadedBytes } : {}) });
      },
      ctx.signal,
      undefined,
      undefined,
      ctx.concurrency,
    );
    return { ok };
  }
}

export class MediafireDownloadEngine implements DownloadEngine {
  readonly id = 'Mediafire';

  constructor(private readonly downloadService: DownloadService) {}

  canHandle(source: DownloadSource): boolean {
    return handles('Mediafire', source);
  }

  async download(source: DownloadSource, ctx: DownloadContext): Promise<DownloadResult> {
    const ok = await this.downloadService.downloadMediafire(
      source.url,
      ctx.dest,
      (fraction01, loadedBytes) => {
        ctx.onProgress({ fraction01, ...(loadedBytes !== undefined ? { loadedBytes } : {}) });
      },
      ctx.signal,
      providerDownloadReferer(ctx.item.providerId),
      ctx.concurrency,
    );
    return { ok };
  }
}

// Si el resolve falla no hay descarga directa; el coordinador sigue al siguiente servidor.
export class Mp4UploadDownloadEngine implements DownloadEngine {
  readonly id = 'MP4Upload';

  constructor(
    private readonly downloadService: DownloadService,
    private readonly resolveDirect: Mp4UploadResolveFn = resolveMp4UploadDirect,
  ) {}

  canHandle(source: DownloadSource): boolean {
    return handles('MP4Upload', source);
  }

  async download(source: DownloadSource, ctx: DownloadContext): Promise<DownloadResult> {
    const embedUrl = normalizeMp4UploadUrl(source.url);
    const resolved = await this.resolveDirect(embedUrl).catch(() => ({ ok: false as const }));
    if (!resolved.ok || !resolved.directUrl || ctx.signal.aborted) {
      const reason =
        !resolved.ok && (resolved as { reason?: string }).reason ? ` (${(resolved as { reason: string }).reason})` : '';
      return { ok: false, error: `MP4Upload sin directo útil${reason}.` };
    }
    const ok = await this.downloadService.downloadDirectAxios(
      resolved.directUrl,
      ctx.dest,
      (fraction01, loadedBytes) => {
        ctx.onProgress({ fraction01, ...(loadedBytes !== undefined ? { loadedBytes } : {}) });
      },
      ctx.signal,
      MP4UPLOAD_REFERER,
      ctx.concurrency,
    );
    if (!ok && !ctx.signal.aborted) return { ok: false, error: 'MP4Upload directo falló.' };
    return { ok };
  }
}

export class VoeDownloadEngine implements DownloadEngine {
  readonly id = 'Voe';

  constructor(
    private readonly downloadService: DownloadService,
    private readonly resolveDirect: VoeResolveFn = resolveVoeDirect,
  ) {}

  canHandle(source: DownloadSource): boolean {
    return handles('Voe', source);
  }

  async download(source: DownloadSource, ctx: DownloadContext): Promise<DownloadResult> {
    const resolved = await this.resolveDirect(String(source.url || '').trim()).catch(() => ({ ok: false as const }));
    if (!resolved.ok || !resolved.directUrl || ctx.signal.aborted) {
      const reason =
        !resolved.ok && (resolved as { reason?: string }).reason ? ` (${(resolved as { reason: string }).reason})` : '';
      return { ok: false, error: `Voe sin directo útil${reason}.` };
    }
    if (resolved.kind === 'hls') return { ok: false, error: 'Voe solo expone HLS.' };
    const ok = await this.downloadService.downloadDirectAxios(
      resolved.directUrl,
      ctx.dest,
      (fraction01, loadedBytes) => {
        ctx.onProgress({ fraction01, ...(loadedBytes !== undefined ? { loadedBytes } : {}) });
      },
      ctx.signal,
      providerDownloadReferer(ctx.item.providerId),
      ctx.concurrency,
    );
    if (!ok && !ctx.signal.aborted) return { ok: false, error: 'Voe directo falló.' };
    return { ok };
  }
}

export interface HlsEngineDeps {
  getFfmpegTools: () => FfmpegRuntimeTools;
  userAgent: string;
  hlsPlayerReferer: string;
  downloader?: typeof downloadHlsToMp4;
}

export class HlsDownloadEngine implements DownloadEngine {
  readonly id = 'HLS';

  constructor(private readonly deps: HlsEngineDeps) {}

  canHandle(source: DownloadSource): boolean {
    return handles('HLS', source);
  }

  async download(source: DownloadSource, ctx: DownloadContext): Promise<DownloadResult> {
    const downloadUrl = resolveHlsPlaybackUrl(source.url);
    const ffmpegDir = this.deps.getFfmpegTools()?.ffmpegDir;
    const ffmpegPath = ffmpegDir ? path.join(ffmpegDir, 'ffmpeg.exe') : 'ffmpeg.exe';
    const downloader = this.deps.downloader ?? downloadHlsToMp4;
    const result = await downloader(downloadUrl, ctx.dest, {
      userAgent: this.deps.userAgent,
      referer: this.deps.hlsPlayerReferer,
      concurrency: ctx.settings.hlsConnections,
      attempts: Math.max(1, Math.min(3, ctx.settings.retries)),
      ffmpegPath,
      signal: ctx.signal,
      onProgress: (hlsProgress) => {
        ctx.onProgress({
          fraction01: hlsProgress.fraction01,
          phase: hlsProgress.phase,
          ...(hlsProgress.loadedBytes !== undefined ? { loadedBytes: hlsProgress.loadedBytes } : {}),
          ...(hlsProgress.speedBps !== undefined ? { speedBps: hlsProgress.speedBps } : {}),
        });
      },
    });
    if (result.ok) return { ok: true };
    return { ok: false, error: result.error || 'Descarga HLS nativa falló.' };
  }
}

export interface DefaultDownloadEnginesDeps {
  downloadService: DownloadService;
  getFfmpegTools: () => FfmpegRuntimeTools;
  userAgent: string;
  hlsPlayerReferer: string;
  resolveMp4UploadDirect?: Mp4UploadResolveFn;
  resolveVoeDirect?: VoeResolveFn;
  hlsDownloader?: typeof downloadHlsToMp4;
}

// Registry con dependencias reales (inyectables para tests).
export function createDefaultDownloadEngines(deps: DefaultDownloadEnginesDeps): DownloadEngine[] {
  return [
    new HlsDownloadEngine({
      getFfmpegTools: deps.getFfmpegTools,
      userAgent: deps.userAgent,
      hlsPlayerReferer: deps.hlsPlayerReferer,
      downloader: deps.hlsDownloader ?? downloadHlsToMp4,
    }),
    new MegaDownloadEngine(deps.downloadService),
    new MediafireDownloadEngine(deps.downloadService),
    new Mp4UploadDownloadEngine(deps.downloadService, deps.resolveMp4UploadDirect ?? resolveMp4UploadDirect),
    new VoeDownloadEngine(deps.downloadService, deps.resolveVoeDirect ?? resolveVoeDirect),
  ];
}

export function findDownloadEngine(engines: DownloadEngine[], source: DownloadSource): DownloadEngine | undefined {
  return engines.find((engine) => engine.canHandle(source));
}
