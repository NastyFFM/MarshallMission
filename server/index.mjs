import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createHub } from './hub.mjs';
import { loadSettings, saveSettings } from './settings.mjs';
import { loadLayout, saveLayout, cleanFile } from './layout.mjs';
import { createPush } from './push.mjs';
import { listFiles, resolveAsset, cleanName } from './uploads.mjs';
import { resolveStatic, handleApi, parseRange, folderVersion, assetValidators, notModified, keyOk } from './http.mjs';
import { ensureCert, lanIp } from '../scripts/cert.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const ASSETS = path.join(ROOT, 'assets');
const SETTINGS_FILE = path.join(ROOT, 'data', 'settings.json');
const LAYOUT_FILE = path.join(ROOT, 'data', 'layout.json');
const UPLOADS = path.join(ROOT, 'data', 'uploads');
const CHAT_FILE = path.join(ROOT, 'seed', 'chat.json');
const MAX_UPLOAD = 300 * 1024 * 1024;

// A fresh server (e.g. a new Railway deploy without a volume) starts from the committed seed/ copies;
// data/ itself is not in git. seed/ is never served: settings.json holds the voucher codes.
for (const f of ['layout.json', 'settings.json']) {
  const dst = path.join(ROOT, 'data', f), src = path.join(ROOT, 'seed', f);
  if (!fs.existsSync(dst) && fs.existsSync(src)) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); }
}
const PORT = Number(process.env.PORT) || 8443;
const useHttps = process.env.HTTPS === '1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.glb': 'model/gltf-binary',
  '.webm': 'video/webm', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const MAX_BODY = 16 * 1024;
const push = createPush({ file: path.join(ROOT, 'data', 'push.json'), vapidFile: path.join(ROOT, 'data', 'vapid.json') });

let settings = loadSettings(SETTINGS_FILE);
const scheme = useHttps ? 'https' : 'http';
const publicUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, ''); // optional; see publicOrigin()
const lanUrl = `${scheme}://${lanIp()}:${PORT}`;
const hub = createHub({ getSettings: () => settings });
const ctx = {
  get settings() { return settings; },
  // read from disk each time: small file, rarely fetched; saves from another server instance show up without a restart
  get layout() { return loadLayout(LAYOUT_FILE); },
  get files() { return listFiles(ASSETS, UPLOADS); },
  get chat() { try { return JSON.parse(fs.readFileSync(CHAT_FILE, 'utf8')); } catch { return []; } },
  adminPassword: process.env.ADMIN_PASSWORD || '',
  publicUrl,
  lanUrl,
  scheme,
  save(s) { settings = s; saveSettings(SETTINGS_FILE, s); },
  saveLayout(l) { saveLayout(LAYOUT_FILE, l); },
};

const send = (res, status, body, type, extra = {}) => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(body);
};
const sendJson = (res, status, json, extra) => send(res, status, JSON.stringify(json), 'application/json', extra);
// content hash per asset, computed once per file version (assets are ~10 MB, so a sync read takes a few ms)
const hashes = new Map();
function contentHash(file, st) {
  if (file.startsWith(UPLOADS + path.sep)) return undefined; // big uploads: size+mtime ETag, no synchronous full read
  const key = `${st.size}-${st.mtimeMs}`;
  if (hashes.get(file)?.key !== key) hashes.set(file, { key, hash: createHash('sha1').update(fs.readFileSync(file)).digest('base64url').slice(0, 16) });
  return hashes.get(file).hash;
}

function readBody(req, cb, max = MAX_BODY) {
  const chunks = [];
  let size = 0;
  let over = false;
  req.on('data', (c) => {
    size += c.length;
    if (over) return; // drain the rest so the 413 can be delivered
    if (size > max) { over = true; cb(413); } else chunks.push(c);
  });
  req.on('end', () => { if (!over) cb(null, Buffer.concat(chunks).toString()); });
}

// PUT /api/upload?name=x streams the raw body to data/uploads/x (via a temp file); DELETE removes it
function handleUpload(req, res, url) {
  if (!ctx.adminPassword) return sendJson(res, 503, { error: 'admin-disabled' });
  if (!keyOk(req.headers['x-admin-key'], ctx.adminPassword)) return sendJson(res, 401, { error: 'unauthorized' });
  const name = cleanName(url.searchParams.get('name'));
  if (!name) return sendJson(res, 400, { error: 'bad-name' });
  const dst = path.join(UPLOADS, name);
  if (req.method === 'DELETE') {
    try { fs.unlinkSync(dst); } catch { return sendJson(res, 404, { error: 'not-found' }); }
    broadcast({ t: 'layout' });
    return sendJson(res, 200, { name });
  }
  if (req.method !== 'PUT') return sendJson(res, 405, { error: 'method' });
  fs.mkdirSync(UPLOADS, { recursive: true });
  const tmp = path.join(UPLOADS, `.${name}.${randomBytes(6).toString('hex')}.tmp`);
  const out = fs.createWriteStream(tmp);
  let size = 0, over = false;
  const fail = (status, error) => { out.destroy(); fs.rm(tmp, { force: true }, () => {}); if (!res.writableEnded) sendJson(res, status, { error }, { Connection: 'close' }); };
  req.on('data', (c) => {
    size += c.length;
    if (!over && size > MAX_UPLOAD) { over = true; req.unpipe(out); res.once('finish', () => req.destroy()); fail(413, 'too-large'); }
  });
  req.on('aborted', () => fail(400, 'aborted'));
  req.pipe(out);
  out.on('error', () => fail(500, 'write-failed'));
  out.on('finish', () => {
    if (over) return;
    fs.rename(tmp, dst, (err) => {
      if (err) return fail(500, 'write-failed');
      broadcast({ t: 'layout' });
      sendJson(res, 200, { name });
    });
  });
}

// ponytail: in-memory per-IP limit for the public subscribe (10/min), reset when the map gets big; behind a proxy
// (Railway) the last X-Forwarded-For entry is the one the proxy added, the rest is client-controlled
const subHits = new Map();
function tooMany(req) {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress;
  const now = Date.now();
  if (subHits.size > 10000) subHits.clear();
  const h = subHits.get(ip);
  if (!h || now - h.t > 60000) { subHits.set(ip, { t: now, n: 1 }); return false; }
  return ++h.n > 10;
}

// /api/push/*: key (public), subscribe (public, ≤4 KB, validated in push.mjs), count + send (admin)
function handlePush(req, res, url) {
  const route = `${req.method} ${url.pathname}`;
  if (route === 'GET /api/push/key') return sendJson(res, 200, { key: push.publicKey });
  const admin = route === 'GET /api/push/count' || route === 'POST /api/push/send';
  if (!admin && route !== 'POST /api/push/subscribe') return sendJson(res, 404, { error: 'not-found' });
  if (!admin && tooMany(req)) return sendJson(res, 429, { error: 'too-many' });
  if (admin) {
    if (!ctx.adminPassword) return sendJson(res, 503, { error: 'admin-disabled' });
    if (!keyOk(req.headers['x-admin-key'], ctx.adminPassword)) return sendJson(res, 401, { error: 'unauthorized' });
    if (req.method === 'GET') return sendJson(res, 200, { count: push.count() });
  }
  readBody(req, (err, raw) => {
    if (err) return sendJson(res, err, { error: 'too-large' }, { Connection: 'close' });
    let body;
    try { body = JSON.parse(raw); } catch { return sendJson(res, 400, { error: 'bad-json' }); }
    if (!admin) {
      const r = push.subscribe(body);
      return r === 'ok' ? sendJson(res, 200, { ok: true }) : sendJson(res, r === 'full' ? 503 : 400, { error: r === 'full' ? 'full' : 'bad-subscription' });
    }
    const text = typeof body?.text === 'string' ? body.text.slice(0, 300) : '';
    const image = cleanFile(body?.image);
    if (!text && !image) return sendJson(res, 400, { error: 'empty' });
    push.send({ text, image }).then((r) => sendJson(res, 200, r), () => sendJson(res, 500, { error: 'send-failed' }));
  }, 4096);
}

function onRequest(req, res) {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return send(res, 400, 'bad request', 'text/plain'); }
  if (url.pathname === '/api/upload') return handleUpload(req, res, url);
  if (url.pathname.startsWith('/api/push/')) return handlePush(req, res, url);
  if (url.pathname.startsWith('/api/')) {
    const run = (body) => {
      let r;
      try { r = handleApi({ method: req.method, path: url.pathname, headers: req.headers, body }, ctx); }
      catch (e) { console.error(e); return sendJson(res, 500, { error: 'save-failed' }); }
      if (req.method === 'PUT' && r.status === 200) {
        if (url.pathname === '/api/layout') broadcast({ t: 'layout' }); // TVs reload with the new scene once idle
        else hub.broadcastSettings();
      }
      sendJson(res, r.status, r.json);
    };
    if (req.method !== 'PUT') return run();
    return readBody(req, (err, raw) => {
      if (err) return sendJson(res, err, { error: 'too-large' }, { Connection: 'close' });
      let body;
      try { body = JSON.parse(raw); } catch { return sendJson(res, 400, { error: 'bad-json' }); }
      run(body);
    }, url.pathname === '/api/layout' ? 256 * 1024 : MAX_BODY); // a layout with many zones and long texts passes 16 KB
  }
  const asset = url.pathname.startsWith('/assets/');
  const file = asset ? resolveAsset(url.pathname.slice('/assets'.length), ASSETS, UPLOADS) : resolveStatic(url.pathname, PUBLIC);
  if (!file) return send(res, 404, 'not found', 'text/plain');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'not found', 'text/plain');
    // Range support: Safari won't play <video> without 206 responses
    // assets: kept by the browser ("no-cache" = store, but ask first); unchanged → 304 without the body.
    // Pages and scripts stay no-store so updates show up at once.
    const v = asset && assetValidators(st, contentHash(file, st));
    const head = { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes',
      'Cache-Control': asset ? 'no-cache' : 'no-store', ...(v && { ETag: v.etag, 'Last-Modified': v.lastModified }) };
    if (v && notModified(req.headers, v)) { res.writeHead(304, head); return res.end(); }
    let start = 0, end = st.size - 1, status = 200;
    if (req.headers.range) {
      const r = parseRange(req.headers.range, st.size);
      if (!r) return send(res, 416, '', 'text/plain', { 'Content-Range': `bytes */${st.size}` });
      ({ start, end } = r);
      status = 206;
      head['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    res.writeHead(status, { ...head, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  });
}

const server = useHttps ? https.createServer(ensureCert(), onRequest) : http.createServer(onRequest);
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });

// ponytail: no Origin check on the WS upgrade; add one if the server is ever exposed publicly
server.on('upgrade', (req, socket, head) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return socket.destroy(); }
  const role = url.searchParams.get('role');
  if (url.pathname !== '/ws' || (role !== 'tv' && role !== 'phone')) return socket.destroy();
  wss.handleUpgrade(req, socket, head, (ws) => {
    const conn = hub.join(role, url.searchParams.get('s') || '',
      (m) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); },
      () => { try { ws.close(); } catch {} },
      (url.searchParams.get('p') || '').slice(0, 64), url.searchParams.get('fresh') === '1');
    ws.on('message', (d) => conn.message(d.toString()));
    ws.on('close', () => conn.leave());
    ws.on('error', () => {});
    ws.send(JSON.stringify({ t: 'version', v: version }));
  });
});

function broadcast(m) {
  const msg = JSON.stringify(m);
  for (const c of wss.clients) if (c.readyState === c.OPEN) c.send(msg);
}

// Update pages that are already open: tell every client when public/ changes; TV and phone reload once idle.
let version = folderVersion(PUBLIC), versionTimer = null;
fs.watch(PUBLIC, () => {
  clearTimeout(versionTimer);
  versionTimer = setTimeout(() => {
    const v = folderVersion(PUBLIC);
    if (v === version) return;
    version = v;
    broadcast({ t: 'version', v });
  }, 300); // editors write files in bursts
});

server.listen(PORT, () => {
  console.log(`Marshall Mission on ${publicUrl || lanUrl}`);
  console.log(ctx.adminPassword ? 'Admin password: set' : 'Admin password: NOT set (ADMIN_PASSWORD) – admin page and editor cannot save');
});
// Railway stops the old container with SIGTERM on every redeploy: exit 0 so it isn't reported as a crash
process.on('SIGTERM', () => process.exit(0));
