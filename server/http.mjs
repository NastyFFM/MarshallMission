import path from 'node:path';
import fs from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { sanitize, publicSettings } from './settings.mjs';
import { sanitizeLayout } from './layout.mjs';

const PAGES = { '/': 'tv.html', '/control': 'control.html', '/admin': 'admin.html', '/editor': 'editor.html', '/gift': 'gift.html' };

// Version of the front-end = newest file change in the (flat) public folder. Pages reload when it changes.
export function folderVersion(dir) {
  const files = fs.readdirSync(dir);
  return `${files.length}-${Math.max(0, ...files.map((f) => fs.statSync(path.join(dir, f)).mtimeMs))}`;
}

export function resolveStatic(urlPath, root) {
  let p;
  try { p = decodeURIComponent(urlPath.split('?')[0]); } catch { return null; }
  if (p.includes('\0')) return null;
  const file = path.resolve(root, '.' + (PAGES[p] ? '/' + PAGES[p] : p));
  const base = path.resolve(root);
  return file === base || !file.startsWith(base + path.sep) ? null : file;
}

// Assets (videos, sounds, models) stay in the browser cache; on a new visit it only asks whether they changed.
// The ETag changes whenever a file is replaced (size or modification time), so new assets still come through.
export function assetValidators(st) {
  return { etag: `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`, lastModified: new Date(Math.floor(st.mtimeMs / 1000) * 1000).toUTCString() };
}
export function notModified(headers, v) {
  const inm = headers['if-none-match'];
  if (inm) return inm.split(',').some((t) => t.trim() === v.etag);
  const ims = Date.parse(headers['if-modified-since'] || '');
  return Number.isFinite(ims) && ims >= Date.parse(v.lastModified);
}

// "bytes=a-b" → { start, end } (inclusive), null if unsatisfiable
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || '');
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : null;
}

function keyOk(given, expected) {
  const a = Buffer.from(String(given ?? ''));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Base URL for the QR code: PUBLIC_URL if set, else the address the TV page was opened with (behind a proxy
// like Railway's from X-Forwarded-*), unless that is localhost — a phone can't reach that, so use the LAN address.
export function publicOrigin(headers, ctx) {
  if (ctx.publicUrl) return ctx.publicUrl;
  const host = String(headers['x-forwarded-host'] || headers.host || '').split(',')[0].trim();
  if (!host || /^(localhost|127\.|\[::1\])/.test(host)) return ctx.lanUrl;
  const proto = String(headers['x-forwarded-proto'] || ctx.scheme).split(',')[0].trim();
  return `${proto}://${host}`;
}

export function handleApi({ method, path: p, headers, body }, ctx) {
  if (p === '/api/info' && method === 'GET') return { status: 200, json: { publicUrl: publicOrigin(headers, ctx) } };
  if (p === '/api/layout' && method === 'GET') return { status: 200, json: ctx.layout };
  // a friend's gift link: GET shows the personal message, POST …/redeem reveals the friend code exactly once
  const gift = /^\/api\/gift\/([\w-]{1,64})(\/redeem)?$/.exec(p);
  if (gift && ctx.gifts) {
    const [, token, redeem] = gift;
    const g = ctx.gifts.get(token);
    if (!g) return { status: 404, json: { error: 'unknown-gift' } };
    if (!redeem && method === 'GET') return { status: 200, json: g };
    if (redeem && method === 'POST') {
      return ctx.gifts.redeem(token) ? { status: 200, json: { code: ctx.settings.friendVoucherCode } } : { status: 410, json: { error: 'redeemed' } };
    }
  }
  if (p === '/api/layout' && method === 'PUT') {
    if (!ctx.adminPassword) return { status: 503, json: { error: 'admin-disabled' } };
    if (!keyOk(headers['x-admin-key'], ctx.adminPassword)) return { status: 401, json: { error: 'unauthorized' } };
    const l = sanitizeLayout(body, ctx.glbFiles);
    ctx.saveLayout(l);
    return { status: 200, json: l };
  }
  if (p === '/api/settings' && method === 'GET') {
    if (ctx.adminPassword && keyOk(headers['x-admin-key'], ctx.adminPassword)) return { status: 200, json: ctx.settings };
    return { status: 200, json: publicSettings(ctx.settings) };
  }
  if (p === '/api/settings' && method === 'PUT') {
    if (!ctx.adminPassword) return { status: 503, json: { error: 'admin-disabled' } };
    if (!keyOk(headers['x-admin-key'], ctx.adminPassword)) return { status: 401, json: { error: 'unauthorized' } };
    const s = sanitize({ ...ctx.settings, ...body });
    ctx.save(s);
    return { status: 200, json: s };
  }
  return { status: 404, json: { error: 'not-found' } };
}
