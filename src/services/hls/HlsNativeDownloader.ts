import { BROAD_OUTBOUND_POLICY, outboundGet } from '../../utils/security/outboundPolicy';
import * as fsp from 'fs/promises';
import * as http from 'http';
import * as https from 'https';
import * as path from 'path';
import { execFile } from 'child_process';
import { createHash } from 'crypto';
import { parseMasterPlaylist, parseMediaPlaylist } from './HlsPlaylistParser';
import { remuxPartsViaConcatProtocol } from './HlsAssembler';
import { downloadHlsPart } from './HlsSegmentTransfer';
import { hlsCacheFiles, isHlsCacheArtifact } from './HlsCacheFiles';
import { assembleHlsIncrementally } from './HlsIncrementalAssembler';
import { UnsupportedHlsFragmentError } from './HlsFragment';
import { HlsTransferProgress } from './HlsTransferProgress';
import { errorDetailForLog, safeErrorMessage } from '../../utils/logging/redactLog';

export const HLS_NATIVE_CONCURRENCY = 10;
// La bajada ocupa el 90% de la barra; el ensamblado local, el 10% final.
export const HLS_DOWNLOAD_SHARE = 0.9;
const HLS_INCREMENTAL_DOWNLOAD_SHARE = 0.98;
const HLS_PREPARING_FRACTION = 0.99;

const PLAYLIST_TIMEOUT_MS = 15_000;
const SEGMENT_ATTEMPTS = 3;
const RESUME_STAT_BATCH_SIZE = 16;

const noop = (): void => undefined;

export interface HlsDownloadProgress {
  fraction01: number;
  doneSegments: number;
  totalSegments: number;
  phase: 'downloading' | 'assembling';
  loadedBytes?: number;
  speedBps?: number;
}

export interface HlsDownloadDeps {
  fetchText?: (url: string) => Promise<string>;
  remux?: (partPaths: string[], outPath: string) => Promise<void>;
}

export interface HlsDownloadOptions {
  userAgent: string;
  referer: string;
  concurrency?: number;
  attempts?: number;
  ffmpegPath: string;
  signal?: AbortSignal;
  onProgress?: (progress: HlsDownloadProgress) => void;
  deps?: HlsDownloadDeps;
}

export interface HlsDownloadResult {
  ok: boolean;
  bytes?: number;
  segments?: number;
  resumedSegments?: number;
  error?: string;
  aborted?: boolean;
}

interface HlsResumeManifest {
  m3u8Url: string;
  mediaUrl: string;
  segmentCount: number;
  mapUri: string | null;
  segmentIdentity?: string;
}

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 32 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 32 });

function isLoopbackHost(hostname: string): boolean {
  const normalized = String(hostname || '').toLowerCase();
  return normalized === '127.0.0.1' || normalized === '::1' || normalized === 'localhost';
}

export function assertSameOriginUrl(rawUrl: string, playlistUrl: string): string {
  let parsed: URL;
  let base: URL;
  try {
    parsed = new URL(rawUrl);
    base = new URL(playlistUrl);
  } catch {
    // Sin la URL en el mensaje: acaba en failureReason y en el log.
    throw new Error('URL de segmento inválida');
  }
  const loopbackHttp = parsed.protocol === 'http:' && isLoopbackHost(parsed.hostname);
  if (parsed.protocol !== 'https:' && !loopbackHttp) throw new Error('segmento fuera de https');
  if (parsed.hostname !== base.hostname) throw new Error('segmento fuera del host del playlist');
  return parsed.toString();
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort);
  });
}

function isAbortError(error: unknown): boolean {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    if (code === 'ERR_CANCELED') return true;
    if (error.name === 'CanceledError' || error.name === 'AbortError') return true;
  }
  return false;
}

function isDiskFull(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOSPC';
}

class HlsTransferError extends Error {}

export async function downloadHlsToMp4(
  m3u8Url: string,
  destPath: string,
  options: HlsDownloadOptions,
): Promise<HlsDownloadResult> {
  const { userAgent, referer, ffmpegPath, signal, onProgress, deps } = options;
  const concurrency = Math.max(
    1,
    Math.min(32, Math.round(options.concurrency ?? HLS_NATIVE_CONCURRENCY) || HLS_NATIVE_CONCURRENCY),
  );
  const segmentAttempts = Math.max(
    1,
    Math.min(10, Math.round(options.attempts ?? SEGMENT_ATTEMPTS) || SEGMENT_ATTEMPTS),
  );
  if (signal?.aborted) return { ok: false, aborted: true, error: 'descarga abortada' };

  const headers = {
    'User-Agent': userAgent,
    Referer: referer,
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
  };
  const fetchText =
    deps?.fetchText ??
    (async (url: string): Promise<string> => {
      const response = await outboundGet(
        url,
        {
          headers,
          timeout: PLAYLIST_TIMEOUT_MS,
          maxRedirects: 5,
          httpAgent,
          httpsAgent,
          signal: signal as never,
          validateStatus: (status) => status >= 200 && status < 300,
        },
        BROAD_OUTBOUND_POLICY,
      );
      return String(response.data ?? '');
    });
  const transferAbort = new AbortController();
  const transferSignal = signal ? AbortSignal.any([signal, transferAbort.signal]) : transferAbort.signal;
  let transferProgress: HlsTransferProgress | undefined;
  const fetchPart = (url: string, partPath: string, partSignal = transferSignal, index?: number): Promise<number> =>
    downloadHlsPart(url, partPath, {
      headers,
      httpAgent,
      httpsAgent,
      signal: partSignal,
      onTransfer: (bytes, loaded, total) => transferProgress?.receive(index, bytes, loaded, total),
    });
  const fetchWithRetry = async (
    url: string,
    file: string,
    partSignal: AbortSignal,
    index?: number,
  ): Promise<number> => {
    for (let attempt = 1; ; attempt++) {
      partSignal.throwIfAborted();
      try {
        return await fetchPart(url, file, partSignal, index);
      } catch (error) {
        if (index !== undefined) transferProgress?.retry(index);
        if (partSignal.aborted || isAbortError(error) || isDiskFull(error) || attempt >= segmentAttempts) throw error;
        await sleepAbortable(attempt === 1 ? 1000 : 2000, partSignal);
      }
    }
  };
  const describeTransfer =
    (
      download: (url: string, file: string, partSignal: AbortSignal, index?: number) => Promise<number>,
      message: string,
    ): typeof fetchPart =>
    async (url, file, partSignal = transferSignal, index) => {
      try {
        return await download(url, file, partSignal, index);
      } catch (error) {
        if (partSignal.aborted || isAbortError(error) || isDiskFull(error)) throw error;
        throw new HlsTransferError(`${message}: ${errorDetailForLog(error)}`);
      }
    };

  const destDir = path.dirname(destPath);
  const cacheDir = path.join(destDir, '.cache');
  const baseName = path.basename(destPath);
  const files = hlsCacheFiles(cacheDir, baseName);
  const segmentParts: Array<string | undefined> = [];
  let mapPart = '';
  let tmpOut = '';
  const cleanupTransient = async (): Promise<void> => {
    if (tmpOut) await fsp.rm(tmpOut, { force: true }).catch(noop);
  };
  const purgeHlsTemps = async (): Promise<void> => {
    const names = await fsp.readdir(cacheDir);
    const artifacts = names.filter((name) => isHlsCacheArtifact(name, files.prefix));
    for (let start = 0; start < artifacts.length; start += RESUME_STAT_BATCH_SIZE) {
      const results = await Promise.allSettled(
        artifacts
          .slice(start, start + RESUME_STAT_BATCH_SIZE)
          .map((name) => fsp.rm(path.join(cacheDir, name), { force: true })),
      );
      const failed = results.find((result) => result.status === 'rejected');
      if (failed) throw failed.reason;
    }
    await fsp.rm(files.manifest, { force: true });
  };
  const readManifest = async (): Promise<HlsResumeManifest | null> => {
    try {
      const raw = await fsp.readFile(files.manifest, 'utf8');
      const parsed = JSON.parse(raw) as Partial<HlsResumeManifest>;
      if (
        !parsed ||
        typeof parsed.m3u8Url !== 'string' ||
        typeof parsed.mediaUrl !== 'string' ||
        typeof parsed.segmentCount !== 'number' ||
        (parsed.mapUri !== null && typeof parsed.mapUri !== 'string')
      ) {
        return null;
      }
      return parsed as HlsResumeManifest;
    } catch {
      return null;
    }
  };

  try {
    let playlistText: string;
    try {
      playlistText = await fetchText(m3u8Url);
    } catch (error: unknown) {
      if (signal?.aborted || isAbortError(error)) return { ok: false, aborted: true, error: 'descarga abortada' };
      return { ok: false, error: `no se pudo leer el playlist: ${safeErrorMessage(error)}` };
    }
    const variantUrl = parseMasterPlaylist(playlistText, m3u8Url);
    let mediaBase = m3u8Url;
    if (variantUrl) {
      mediaBase = variantUrl;
      try {
        playlistText = await fetchText(variantUrl);
      } catch (error: unknown) {
        if (signal?.aborted || isAbortError(error)) return { ok: false, aborted: true, error: 'descarga abortada' };
        return { ok: false, error: `no se pudo leer la variante HLS: ${safeErrorMessage(error)}` };
      }
    }
    const media = parseMediaPlaylist(playlistText, mediaBase);
    if (media.keyMethod) return { ok: false, error: `HLS cifrado (${media.keyMethod}) no soportado` };
    if (!media.endlist) return { ok: false, error: 'HLS en vivo no soportado' };
    if (media.segments.length === 0) return { ok: false, error: 'playlist HLS sin segmentos' };

    let segmentUrls: string[];
    try {
      segmentUrls = media.segments.map((s) => assertSameOriginUrl(s, mediaBase));
    } catch (error: unknown) {
      return { ok: false, error: safeErrorMessage(error) || 'segmento HLS no válido' };
    }
    let downloadedBytes = 0;

    try {
      await fsp.mkdir(cacheDir, { recursive: true });
      if (process.platform === 'win32') {
        execFile('attrib', ['+h', cacheDir], { windowsHide: true }, () => {});
      }
    } catch {
      return { ok: false, error: 'no se pudo preparar la carpeta temporal' };
    }

    const total = segmentUrls.length;
    const totalDurationMs = media.segmentDurationsMs.reduce((acc, ms) => acc + (ms > 0 ? ms : 0), 0);
    let done = 0;
    let resumedSegments = 0;
    let reportedFraction = 0;
    let downloadShare = HLS_DOWNLOAD_SHARE;
    let phase: 'downloading' | 'assembling' = 'downloading';
    const report = (done01?: number): void => {
      try {
        const frac = done01 ?? (transferProgress?.fraction ?? 0) * downloadShare;
        reportedFraction = Math.max(reportedFraction, Math.min(1, frac));
        onProgress?.({
          fraction01: reportedFraction,
          phase,
          doneSegments: done,
          totalSegments: total,
          loadedBytes: downloadedBytes,
          ...(phase === 'downloading' ? { speedBps: transferProgress?.speedBps ?? 0 } : {}),
        });
      } catch {
        /* progreso best-effort */
      }
    };
    transferProgress = new HlsTransferProgress(total, () => {
      if (!signal?.aborted) report();
    });
    // El 100 % se reserva para el vídeo ya publicado.
    const reportRemux = (outTimeMs: number): void => {
      if (!(outTimeMs > 0) || !(totalDurationMs > 0)) return;
      report(
        Math.min(HLS_PREPARING_FRACTION, HLS_DOWNLOAD_SHARE + ((1 - HLS_DOWNLOAD_SHARE) * outTimeMs) / totalDurationMs),
      );
    };

    // Resume: mismo playlist + misma variante + mismo conteo + mismo MAP
    // reutiliza las .part completas; cualquier cambio arranca en fresco.
    const manifest: HlsResumeManifest = {
      m3u8Url,
      mediaUrl: mediaBase,
      segmentCount: total,
      mapUri: media.mapUri,
      segmentIdentity: createHash('sha256').update(JSON.stringify(segmentUrls)).digest('hex'),
    };
    const previous = await readManifest();
    const canResume =
      previous !== null &&
      previous.m3u8Url === manifest.m3u8Url &&
      previous.mediaUrl === manifest.mediaUrl &&
      previous.segmentCount === manifest.segmentCount &&
      previous.mapUri === manifest.mapUri &&
      (previous.segmentIdentity === undefined || previous.segmentIdentity === manifest.segmentIdentity);
    if (!canResume && media.canAppendFragments && media.mapUri && !deps?.remux) {
      downloadShare = HLS_INCREMENTAL_DOWNLOAD_SHARE;
      try {
        const result = await assembleHlsIncrementally({
          files,
          identity: createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),
          mapUrl: assertSameOriginUrl(media.mapUri, mediaBase),
          segmentUrls,
          concurrency,
          signal,
          resetCache: purgeHlsTemps,
          downloadInit: describeTransfer(fetchPart, 'no se pudo leer el init HLS'),
          downloadSegment: describeTransfer(fetchWithRetry, 'segmento HLS irrecuperable'),
          onResume: (count) => transferProgress?.restorePrefix(count),
          onSegmentReady: (index) => transferProgress?.complete(index),
          onProgress: (count, bytes) => {
            done = count;
            downloadedBytes = bytes;
            report();
          },
          onFinalizing: () => {
            if (signal?.aborted) return;
            transferProgress?.stop();
            phase = 'assembling';
            report(HLS_PREPARING_FRACTION);
          },
        });
        signal?.throwIfAborted();
        await fsp.rename(files.ordered, destPath);
        await Promise.allSettled(
          [...result.retainedParts, files.checkpoint, files.checkpointDraft].map((file) =>
            fsp.rm(file, { force: true }),
          ),
        );
        report(1);
        return { ok: true, bytes: result.bytes, resumedSegments: result.resumedSegments, segments: total };
      } catch (error) {
        if (!(error instanceof UnsupportedHlsFragmentError)) throw error;
        signal?.throwIfAborted();
        transferProgress.stop();
        phase = 'downloading';
        downloadShare = HLS_DOWNLOAD_SHARE;
        done = 0;
        downloadedBytes = 0;
      }
    }
    if (!canResume) {
      await purgeHlsTemps();
    } else {
      for (let start = 0; start < total && !signal?.aborted; start += RESUME_STAT_BATCH_SIZE) {
        const count = Math.min(RESUME_STAT_BATCH_SIZE, total - start);
        await Promise.all(
          Array.from({ length: count }, async (_, offset) => {
            const index = start + offset;
            const partPath = files.part(index);
            const st = await fsp.stat(partPath).catch(noop);
            if (st?.isFile() && st.size > 0) {
              segmentParts[index] = partPath;
              done += 1;
              resumedSegments += 1;
              downloadedBytes += st.size;
              transferProgress?.complete(index);
            }
          }),
        );
      }
    }
    signal?.throwIfAborted();
    await fsp.writeFile(files.manifest, JSON.stringify(manifest)).catch(noop);
    await fsp.rm(files.mux, { force: true }).catch(noop);
    if (!media.mapUri) report();
    const fetchSegmentGuarded = async (url: string, index: number): Promise<void> => {
      const partPath = files.part(index);
      const bytes = await fetchWithRetry(url, partPath, transferSignal, index);
      transferProgress?.complete(index);
      segmentParts[index] = partPath;
      done += 1;
      downloadedBytes += bytes;
      report();
    };

    let next = 0;
    let segmentError: unknown = null;
    let initFailure: HlsDownloadResult | undefined;
    const pendingParts = total - done + Number(Boolean(media.mapUri));
    const workers = Array.from({ length: Math.min(concurrency, pendingParts) }, async (_, workerIndex) => {
      if (workerIndex === 0 && media.mapUri) {
        mapPart = files.init;
        try {
          const initBytes = await fetchPart(assertSameOriginUrl(media.mapUri, mediaBase), mapPart);
          downloadedBytes += initBytes;
          report();
        } catch (error: unknown) {
          initFailure =
            signal?.aborted || isAbortError(error)
              ? { ok: false, aborted: true, error: 'descarga abortada' }
              : {
                  ok: false,
                  error: isDiskFull(error)
                    ? 'espacio insuficiente para HLS'
                    : `no se pudo leer el init HLS: ${safeErrorMessage(error)}`,
                };
          transferAbort.abort();
          return;
        }
      }
      while (next < total && !transferSignal.aborted && !segmentError) {
        const index = next;
        next += 1;
        if (segmentParts[index]) continue;
        try {
          await fetchSegmentGuarded(segmentUrls[index], index);
        } catch (error: unknown) {
          segmentError = error;
        }
      }
    });
    await Promise.all(workers);
    if (signal?.aborted) {
      await cleanupTransient();
      return { ok: false, aborted: true, error: 'descarga abortada' };
    }
    if (initFailure) return initFailure;
    if (segmentError) {
      await cleanupTransient();
      if (isDiskFull(segmentError)) return { ok: false, error: 'espacio insuficiente para HLS' };
      return { ok: false, error: `segmento HLS irrecuperable: ${safeErrorMessage(segmentError).slice(0, 200)}` };
    }

    const orderedParts: string[] = [];
    if (mapPart) orderedParts.push(mapPart);
    for (let i = 0; i < total; i += 1) {
      const part = segmentParts[i];
      if (!part) {
        await cleanupTransient();
        return { ok: false, error: `falta el segmento HLS ${i}` };
      }
      orderedParts.push(part);
    }
    transferProgress.stop();
    phase = 'assembling';
    report(HLS_DOWNLOAD_SHARE);
    tmpOut = files.mux;
    const remux =
      deps?.remux ??
      ((parts: string[], out: string) =>
        remuxPartsViaConcatProtocol(parts, out, ffmpegPath, signal, reportRemux, { cwd: cacheDir }));
    try {
      await remux(orderedParts, tmpOut);
    } catch (error: unknown) {
      if (signal?.aborted) {
        await cleanupTransient();
        return { ok: false, aborted: true, error: 'descarga abortada' };
      }
      await cleanupTransient();
      return { ok: false, error: `no se pudo ensamblar el mp4: ${errorDetailForLog(error)}`.slice(0, 300) };
    }
    if (signal?.aborted) {
      await cleanupTransient();
      return { ok: false, aborted: true, error: 'descarga abortada' };
    }
    let bytes = 0;
    try {
      const st = await fsp.stat(tmpOut);
      if (!st.isFile() || st.size <= 0) {
        await cleanupTransient();
        return { ok: false, error: 'ensamblado HLS vacío' };
      }
      bytes = st.size;
      signal?.throwIfAborted();
      await fsp.rename(tmpOut, destPath);
      tmpOut = '';
    } catch (error: unknown) {
      await cleanupTransient();
      if (signal?.aborted) return { ok: false, aborted: true, error: 'descarga abortada' };
      return { ok: false, error: `no se pudo publicar el mp4: ${errorDetailForLog(error)}` };
    }
    await purgeHlsTemps().catch(noop);
    report(1);
    return { ok: true, bytes, segments: total, resumedSegments };
  } catch (error: unknown) {
    await cleanupTransient();
    if (signal?.aborted) return { ok: false, aborted: true, error: 'descarga abortada' };
    if (isDiskFull(error)) return { ok: false, error: 'espacio insuficiente para HLS' };
    if (error instanceof HlsTransferError) return { ok: false, error: safeErrorMessage(error) };
    return { ok: false, error: `fallo HLS desconocido (${errorDetailForLog(error)})` };
  } finally {
    transferProgress?.stop();
  }
}
