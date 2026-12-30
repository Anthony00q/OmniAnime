import { createWriteStream } from 'fs';
import * as fsp from 'fs/promises';
import type * as http from 'http';
import type { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import type { AxiosProgressEvent } from 'axios';
import { BROAD_OUTBOUND_POLICY, outboundGet } from '../../utils/security/outboundPolicy';

interface HlsPartOptions {
  headers: Record<string, string>;
  signal?: AbortSignal;
  httpAgent?: http.Agent;
  httpsAgent?: http.Agent;
  onTransfer?: (bytes: number, loaded: number, total?: number) => void;
}

export async function downloadHlsPart(url: string, partPath: string, options: HlsPartOptions): Promise<number> {
  options.signal?.throwIfAborted();
  const temporary = `${partPath}.downloading`;
  let body: Readable | undefined;
  let earlySample: AxiosProgressEvent | undefined;
  let onWireProgress = (sample: AxiosProgressEvent) => {
    earlySample = sample;
  };
  let observedBytes = 0;
  const forwardProgress = ({ loaded, total }: AxiosProgressEvent) => {
    if (loaded <= observedBytes) return;
    const delta = loaded - observedBytes;
    observedBytes = loaded;
    try {
      options.onTransfer?.(delta, loaded, total);
    } catch {
      // La medición no puede interrumpir la transferencia.
    }
  };
  try {
    const response = await outboundGet<Readable>(
      url,
      {
        headers: options.headers,
        timeout: 30_000,
        maxRedirects: 5,
        responseType: 'stream',
        httpAgent: options.httpAgent,
        httpsAgent: options.httpsAgent,
        signal: options.signal,
        validateStatus: () => true,
        ...(options.onTransfer
          ? {
              // Axios mide la respuesta antes de descomprimirla: total y loaded usan la misma unidad.
              onDownloadProgress: (sample) => onWireProgress(sample),
            }
          : {}),
      },
      BROAD_OUTBOUND_POLICY,
    );
    body = response.data;
    if (response.status < 200 || response.status >= 300) throw new Error('Respuesta HLS no válida');
    options.signal?.throwIfAborted();
    onWireProgress = forwardProgress;
    if (earlySample) forwardProgress(earlySample);
    const writer = createWriteStream(temporary, { highWaterMark: 1024 * 1024 });
    await pipeline(body, writer, { signal: options.signal });
    options.signal?.throwIfAborted();
    const bytes = writer.bytesWritten;
    if (bytes <= 0) throw new Error('Parte HLS vacía');
    await fsp.rename(temporary, partPath);
    return bytes;
  } catch (error) {
    onWireProgress = () => undefined;
    body?.destroy();
    await fsp.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  } finally {
    onWireProgress = () => undefined;
    body?.destroy();
  }
}
