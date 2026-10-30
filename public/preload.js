// Downloads assets up front so videos, models and sounds start without network hiccups later.
// Each file becomes an in-memory blob URL; onProgress(0…1) follows the bytes. Resolves to url(path) → blob
// URL, or the original path if that file could not be loaded (it then just streams as before).
//
// Files are also kept in the page's Cache Storage, so a later visit only asks the server whether they changed
// (ETag → 304, a few bytes) instead of downloading ~50 MB again – and still starts when the network is down.
// The browser's normal HTTP cache is not enough: it drops big files when space is tight.
const CACHE = 'santa-assets-v1';

async function fetchCached(p, cache) {
  const cached = cache && (await cache.match(p));
  const etag = cached?.headers.get('etag');
  let r = null;
  try { r = await fetch(p, { cache: 'no-store', headers: etag ? { 'If-None-Match': etag } : {} }); } catch {}
  if (cached && (!r || r.status === 304 || !r.ok)) return cached; // unchanged (or offline): our stored copy
  if (r?.ok && cache) cache.put(p, r.clone()).catch(() => {}); // store the new version while we read it
  return r;
}

export async function preload(paths, onProgress = () => {}) {
  const size = new Map(), got = new Map(), urls = new Map();
  const report = () => {
    let total = 0, done = 0;
    for (const p of paths) { total += size.get(p) || 0; done += got.get(p) || 0; }
    onProgress(total ? done / total : 0);
  };
  // Cache Storage needs a secure context (https or localhost); elsewhere it's just a normal download
  const cache = await globalThis.caches?.open(CACHE).catch(() => null);
  await Promise.all(paths.map(async (p) => {
    try {
      const r = await fetchCached(p, cache);
      if (!r?.ok || !r.body) throw new Error(r?.status);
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
