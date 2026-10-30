// Downloads assets up front so videos, models and sounds start without network hiccups later.
// Each file becomes an in-memory blob URL; onProgress(0…1) follows the bytes. Resolves to url(path) → blob
// URL, or the original path if that file could not be loaded (it then just streams as before).
export async function preload(paths, onProgress = () => {}) {
  const size = new Map(), got = new Map(), urls = new Map();
  const report = () => {
    let total = 0, done = 0;
    for (const p of paths) { total += size.get(p) || 0; done += got.get(p) || 0; }
    onProgress(total ? done / total : 0);
  };
  await Promise.all(paths.map(async (p) => {
    try {
      const r = await fetch(p);
      if (!r.ok || !r.body) throw new Error(r.status);
      size.set(p, Number(r.headers.get('content-length')) || 0);
      const reader = r.body.getReader(), chunks = [];
      let n = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got.set(p, n += value.length);
        report();
      }
      urls.set(p, URL.createObjectURL(new Blob(chunks, { type: r.headers.get('content-type') || '' })));
    } catch {
      urls.set(p, p);
    }
  }));
  onProgress(1);
  return (p) => urls.get(p) ?? p;
}
