import fs from 'node:fs';
import path from 'node:path';

const KINDS = { glb: 'glb', mp4: 'video', webm: 'video', jpg: 'image', jpeg: 'image', png: 'image', webp: 'image', m4a: 'audio', mp3: 'audio' };

export const fileKind = (name) => KINDS[String(name).split('.').pop().toLowerCase()] ?? null;

// upload name: base name only, lower-case, [a-z0-9._-]; null if the extension isn't allowed
export function cleanName(name) {
  const base = String(name ?? '').split(/[\\/]/).pop().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[.-]+/, '');
  return base.length <= 100 && base.includes('.') && fileKind(base) ? base : null;
}

function walk(dir, rel, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (e.name.startsWith('.')) continue;
    if (e.isDirectory()) walk(path.join(dir, e.name), rel + e.name + '/', out);
    else if (e.isFile() && fileKind(e.name)) out.push({ name: rel + e.name, size: fs.statSync(path.join(dir, e.name)).size });
  }
}

// assets/ (recursive) plus data/uploads/ (flat); an upload hides an asset of the same name
export function listFiles(assetsDir, uploadsDir) {
  const a = [], u = [];
  walk(assetsDir, '', a);
  try {
    for (const e of fs.readdirSync(uploadsDir, { withFileTypes: true })) {
      if (e.isFile() && !e.name.startsWith('.') && fileKind(e.name)) u.push({ name: e.name, size: fs.statSync(path.join(uploadsDir, e.name)).size });
    }
  } catch {}
  const names = new Set(u.map((f) => f.name));
  return [...a.filter((f) => !names.has(f.name)).map((f) => ({ ...f, upload: false })), ...u.map((f) => ({ ...f, upload: true }))]
    .map((f) => ({ name: f.name, size: f.size, kind: fileKind(f.name), upload: f.upload }))
    .sort((x, y) => x.name.localeCompare(y.name));
}

// "/a/b.glb" -> absolute file in uploads (preferred) or assets, null if it escapes or doesn't exist
export function resolveAsset(urlPath, assetsDir, uploadsDir) {
  let p;
  try { p = decodeURIComponent(String(urlPath).split('?')[0]); } catch { return null; }
  if (p.includes('\0') || p.split('/').some((seg) => seg.startsWith('.'))) return null; // also hides in-progress .tmp uploads
  for (const root of [uploadsDir, assetsDir]) {
    const base = path.resolve(root);
    const file = path.resolve(base, '.' + (p.startsWith('/') ? p : '/' + p));
    if (!file.startsWith(base + path.sep)) return null;
    try { if (fs.statSync(file).isFile()) return file; } catch {}
  }
  return null;
}
