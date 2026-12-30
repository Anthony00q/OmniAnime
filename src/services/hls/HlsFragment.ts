import { open, type FileHandle } from 'fs/promises';

const BUFFERED_PART_BYTES = 2 * 1024 * 1024;
const COPY_BUFFER_BYTES = 256 * 1024;

export class UnsupportedHlsFragmentError extends Error {}

interface Box {
  type: string;
  data: number;
  end: number;
}

type ReadBytes = (position: number, length: number) => Promise<Buffer>;

async function* boxes(read: ReadBytes, start: number, end: number): AsyncGenerator<Box> {
  for (let position = start; position < end;) {
    if (end - position < 8) throw new UnsupportedHlsFragmentError();
    const header = await read(position, 8);
    const type = header.toString('ascii', 4, 8);
    const size32 = header.readUInt32BE(0);
    const headerSize = size32 === 1 ? 16 : 8;
    if (end - position < headerSize) throw new UnsupportedHlsFragmentError();
    const size = size32 === 1 ? Number((await read(position + 8, 8)).readBigUInt64BE(0)) : size32;
    if (!Number.isSafeInteger(size) || size < headerSize || size > end - position) {
      throw new UnsupportedHlsFragmentError();
    }
    position += size;
    yield { type, data: position - size + headerSize, end: position };
  }
}

async function hasMovieTracks(read: ReadBytes, movie: Box): Promise<boolean> {
  const types = new Set<string>();
  for await (const box of boxes(read, movie.data, movie.end)) types.add(box.type);
  return types.has('trak') && types.has('mvex');
}

async function hasRelativeTracks(read: ReadBytes, fragment: Box): Promise<boolean> {
  let tracks = 0;
  let implicitBase = false;
  for await (const track of boxes(read, fragment.data, fragment.end)) {
    if (track.type !== 'traf') continue;
    tracks++;
    const types = new Set<string>();
    for await (const field of boxes(read, track.data, track.end)) {
      types.add(field.type);
      if (field.type === 'tfhd') {
        if (field.end - field.data < 8) return false;
        const flags = (await read(field.data, 4)).readUIntBE(1, 3);
        if (flags & 0x000001) return false;
        if (!(flags & 0x020000)) implicitBase = true;
      }
    }
    if (!['tfhd', 'tfdt', 'trun'].every((type) => types.has(type))) return false;
  }
  return tracks > 0 && (!implicitBase || tracks === 1);
}

async function validatePart(read: ReadBytes, size: number, init: boolean): Promise<void> {
  let hasType = false;
  let hasContent = false;
  let expectingMedia = false;
  for await (const box of boxes(read, 0, size)) {
    if (init) {
      if (box.type === 'ftyp' && box.data === 8 && box.end - box.data >= 8) hasType = true;
      else if (box.type === 'moov' && hasType && !hasContent) hasContent = await hasMovieTracks(read, box);
      else if (!['free', 'skip'].includes(box.type)) throw new UnsupportedHlsFragmentError();
    } else if (box.type === 'moof' && !expectingMedia) {
      if (!(await hasRelativeTracks(read, box))) throw new UnsupportedHlsFragmentError();
      expectingMedia = true;
    } else if (box.type === 'mdat' && expectingMedia && box.end > box.data) {
      hasContent = true;
      expectingMedia = false;
    } else if (!['styp', 'sidx', 'emsg', 'prft', 'free', 'skip'].includes(box.type)) {
      throw new UnsupportedHlsFragmentError();
    }
  }
  if (!hasContent || expectingMedia) throw new UnsupportedHlsFragmentError();
}

async function readExactly(file: FileHandle, buffer: Buffer, position: number): Promise<Buffer> {
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, position + offset);
    if (bytesRead === 0) throw new UnsupportedHlsFragmentError();
    offset += bytesRead;
  }
  return buffer;
}

async function writeAll(output: FileHandle, data: Buffer): Promise<void> {
  let offset = 0;
  while (offset < data.length) {
    const { bytesWritten } = await output.write(data, offset, data.length - offset, null);
    if (bytesWritten === 0) throw new Error('no se pudo escribir el fragmento HLS');
    offset += bytesWritten;
  }
}

export async function appendHlsFragment(
  output: FileHandle,
  source: string,
  init: boolean,
  signal: AbortSignal,
): Promise<number> {
  const file = await open(source, 'r');
  try {
    signal.throwIfAborted();
    const { size } = await file.stat();
    if (size <= BUFFERED_PART_BYTES) {
      const data = await readExactly(file, Buffer.allocUnsafe(size), 0);
      await validatePart(async (start, length) => data.subarray(start, start + length), size, init);
      signal.throwIfAborted();
      await writeAll(output, data);
    } else {
      await validatePart((start, length) => readExactly(file, Buffer.allocUnsafe(length), start), size, init);
      const buffer = Buffer.allocUnsafe(COPY_BUFFER_BYTES);
      for (let offset = 0; offset < size; offset += COPY_BUFFER_BYTES) {
        signal.throwIfAborted();
        const data = await readExactly(file, buffer.subarray(0, Math.min(buffer.length, size - offset)), offset);
        await writeAll(output, data);
      }
    }
    return size;
  } finally {
    await file.close();
  }
}
