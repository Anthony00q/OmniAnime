import * as path from 'path';

export function hlsCacheFiles(cacheDir: string, baseName: string) {
  const prefix = `${baseName}.hls-`;
  const file = (suffix: string) => path.join(cacheDir, `${prefix}${suffix}`);
  return {
    prefix,
    manifest: path.join(cacheDir, `${baseName}.hls.json`),
    init: file('init.part'),
    part: (index: number) => file(`${String(index).padStart(5, '0')}.part`),
    mux: file('mux.mp4'),
    ordered: file('ordered.part'),
    checkpoint: file('ordered.json'),
    checkpointDraft: file('ordered.json.tmp'),
  };
}

export function isHlsCacheArtifact(name: string, prefix: string): boolean {
  if (!name.startsWith(prefix)) return false;
  const suffix = name.slice(prefix.length);
  return (
    /^(?:\d{5,}|init)\.part(?:\.downloading)?$/.test(suffix) ||
    ['mux.mp4', 'ordered.part', 'ordered.json', 'ordered.json.tmp'].includes(suffix)
  );
}
