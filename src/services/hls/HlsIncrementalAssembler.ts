import * as fsp from 'fs/promises';
import * as path from 'path';
import type { hlsCacheFiles } from './HlsCacheFiles';
import { appendHlsFragment } from './HlsFragment';

const CHECKPOINT_INTERVAL = 10;

interface HlsCheckpoint {
  version: 1;
  identity: string;
  segments: number;
  bytes: number;
}

interface IncrementalOptions {
  files: ReturnType<typeof hlsCacheFiles>;
  identity: string;
  mapUrl: string;
  segmentUrls: string[];
  concurrency: number;
  signal?: AbortSignal;
  resetCache: () => Promise<void>;
  downloadInit: (url: string, file: string, signal: AbortSignal) => Promise<number>;
  downloadSegment: (url: string, file: string, signal: AbortSignal, index: number) => Promise<number>;
  onResume: (count: number) => void;
  onSegmentReady: (index: number) => void;
  onProgress: (committed: number, loadedBytes: number) => void;
  onFinalizing: () => void;
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';
}

async function statIfPresent(file: string) {
  return fsp.lstat(file).catch((error: unknown) => {
    if (!isMissing(error)) throw error;
    return null;
  });
}

async function readCheckpoint({ files, identity, segmentUrls }: IncrementalOptions): Promise<HlsCheckpoint | null> {
  const info = await statIfPresent(files.checkpoint);
  if (!info?.isFile() || info.size > 1024) return null;
  const raw = await fsp.readFile(files.checkpoint, 'utf8');
  let checkpoint: Partial<HlsCheckpoint> | null;
  try {
    checkpoint = JSON.parse(raw) as Partial<HlsCheckpoint> | null;
  } catch {
    return null;
  }
  if (
    checkpoint?.version !== 1 ||
    checkpoint.identity !== identity ||
    typeof checkpoint.segments !== 'number' ||
    !Number.isSafeInteger(checkpoint.segments) ||
    checkpoint.segments < 0 ||
    checkpoint.segments > segmentUrls.length ||
    typeof checkpoint.bytes !== 'number' ||
    !Number.isSafeInteger(checkpoint.bytes) ||
    checkpoint.bytes <= 0
  )
    return null;
  const output = await statIfPresent(files.ordered);
  if (!output?.isFile() || output.size < checkpoint.bytes) return null;
  return checkpoint as HlsCheckpoint;
}

async function writeCheckpoint(files: IncrementalOptions['files'], checkpoint: HlsCheckpoint): Promise<void> {
  await fsp.rm(files.checkpointDraft, { force: true });
  const draft = await fsp.open(files.checkpointDraft, 'wx');
  try {
    await draft.writeFile(JSON.stringify(checkpoint));
    await draft.sync();
  } finally {
    await draft.close();
  }
  await fsp.rename(files.checkpointDraft, files.checkpoint);
}

async function pruneCommittedParts(files: IncrementalOptions['files'], segments: number): Promise<void> {
  const directory = path.dirname(files.ordered);
  const names = await fsp.readdir(directory);
  for (const name of names) {
    if (!name.startsWith(files.prefix)) continue;
    const suffix = name.slice(files.prefix.length);
    const match = /^(\d{5,})\.part(?:\.downloading)?$/.exec(suffix);
    if ((match && Number(match[1]) < segments) || suffix === 'init.part' || suffix === 'init.part.downloading') {
      await fsp.rm(path.join(directory, name), { force: true });
    }
  }
}

export async function assembleHlsIncrementally(options: IncrementalOptions): Promise<{
  bytes: number;
  resumedSegments: number;
  retainedParts: string[];
}> {
  const { files, identity, segmentUrls, concurrency } = options;
  const cancellation = new AbortController();
  const signal = options.signal ? AbortSignal.any([options.signal, cancellation.signal]) : cancellation.signal;
  signal.throwIfAborted();
  const saved = await readCheckpoint(options);
  if (saved) {
    await fsp.truncate(files.ordered, saved.bytes);
    await pruneCommittedParts(files, saved.segments);
  } else await options.resetCache();
  signal.throwIfAborted();

  const output = await fsp.open(files.ordered, saved ? 'a' : 'wx');
  let bytes = saved?.bytes ?? 0;
  let committed = saved?.segments ?? 0;
  let readySegments = committed;
  let loadedBytes = bytes;
  let resumedSegments = committed;
  const pending = new Map<number, Promise<void>>();
  const consumed: string[] = [];
  const commit = async () => {
    // La copia original solo se retira cuando el vídeo y su punto de reanudación están guardados.
    await output.sync();
    await writeCheckpoint(files, { version: 1, identity, segments: committed, bytes });
    await Promise.all(consumed.splice(0).map((file) => fsp.rm(file, { force: true })));
  };
  const schedule = (index: number) => {
    if (index >= segmentUrls.length || signal.aborted) return;
    const ready = (async () => {
      const file = files.part(index);
      const existing = saved ? await statIfPresent(file) : null;
      if (existing?.isFile() && existing.size > 0) {
        resumedSegments++;
        loadedBytes += existing.size;
      } else {
        if (existing) await fsp.rm(file);
        const transferred = await options.downloadSegment(segmentUrls[index], file, signal, index);
        loadedBytes += transferred;
      }
      options.onSegmentReady(index);
      options.onProgress(committed, loadedBytes);
      if (++readySegments === segmentUrls.length) options.onFinalizing();
    })();
    ready.catch(() => undefined);
    pending.set(index, ready);
  };

  try {
    if (!saved) {
      loadedBytes += await options.downloadInit(options.mapUrl, files.init, signal);
      bytes = await appendHlsFragment(output, files.init, true, signal);
      consumed.push(files.init);
      await commit();
    }
    options.onResume(committed);
    options.onProgress(committed, loadedBytes);
    if (readySegments === segmentUrls.length) options.onFinalizing();
    for (let index = committed; index < Math.min(committed + concurrency, segmentUrls.length); index++) {
      schedule(index);
    }
    for (let index = committed; index < segmentUrls.length; index++) {
      signal.throwIfAborted();
      await pending.get(index);
      const file = files.part(index);
      bytes += await appendHlsFragment(output, file, false, signal);
      pending.delete(index);
      consumed.push(file);
      schedule(index + concurrency);
      committed++;
      if (committed < segmentUrls.length && committed % CHECKPOINT_INTERVAL === 0) await commit();
      options.onProgress(committed, loadedBytes);
    }
    signal.throwIfAborted();
    // El último lote se conserva hasta publicar el MP4; si falla, el checkpoint anterior sigue siendo válido.
    if (consumed.length > 0) await output.sync();
    return { bytes, resumedSegments, retainedParts: consumed };
  } finally {
    cancellation.abort();
    await Promise.allSettled(pending.values());
    await output.close();
  }
}
