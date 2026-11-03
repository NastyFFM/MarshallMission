import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createHub } from './hub.mjs';
import { loadSettings, saveSettings } from './settings.mjs';
import { loadLayout, saveLayout, glbFilesIn, giftFilesIn } from './layout.mjs';
import { createMailer } from './mail.mjs';
import { resolveStatic, handleApi, parseRange, folderVersion, assetValidators, notModified } from './http.mjs';
import { ensureCert, lanIp } from '../scripts/cert.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const ASSETS = path.join(ROOT, 'assets');
const SETTINGS_FILE = path.join(ROOT, 'data', 'settings.json');
const LAYOUT_FILE = path.join(ROOT, 'data', 'layout.json');

// A fresh server (e.g. a new Railway deploy without a volume) starts from the committed seed/ copies;
// data/ itself is not in git. seed/ is never served: settings.json holds the voucher codes.
for (const f of ['layout.json', 'settings.json']) {
  const dst = path.join(ROOT, 'data', f), src = path.join(ROOT, 'seed', f);
  if (!fs.existsSync(dst) && fs.existsSync(src)) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); }
}
const PORT = Number(process.env.PORT) || 8443;
const useHttps = process.env.HTTPS === '1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.glb': 'model/gltf-binary' };
const MAX_BODY = 16 * 1024;

let settings = loadSettings(SETTINGS_FILE);
const scheme = useHttps ? 'https' : 'http';
const publicUrl = (process.env.PUBLIC_URL || '').replace(/\/+$/, ''); // optional; see publicOrigin()
const lanUrl = `${scheme}://${lanIp()}:${PORT}`;
const sendMail = createMailer({ apiKey: process.env.RESEND_API_KEY, from: process.env.MAIL_FROM || 'Santa Mission <onboarding@resend.dev>' });
const hub = createHub({ getSettings: () => settings, sendMail });
const ctx = {
  get settings() { return settings; },
  // read from disk each time: small file, rarely fetched; new GLBs in assets/ and saves from another
  // server instance show up without a restart
  get layout() { return loadLayout(LAYOUT_FILE, glbFilesIn(ASSETS), giftFilesIn(ASSETS)); },
  get glbFiles() { return glbFilesIn(ASSETS); },
  get giftFiles() { return giftFilesIn(ASSETS); },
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
  const key = `${st.size}-${st.mtimeMs}`;
  if (hashes.get(file)?.key !== key) hashes.set(file, { key, hash: createHash('sha1').update(fs.readFileSync(file)).digest('base64url').slice(0, 16) });
  return hashes.get(file).hash;
}

function readBody(req, cb) {
  const chunks = [];
  let size = 0;
  let over = false;
  req.on('data', (c) => {
    size += c.length;
    if (over) return; // drain the rest so the 413 can be delivered
    if (size > MAX_BODY) { over = true; cb(413); } else chunks.push(c);
  });
  req.on('end', () => { if (!over) cb(null, Buffer.concat(chunks).toString()); });
}

function onRequest(req, res) {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { return send(res, 400, 'bad request', 'text/plain'); }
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
    });
  }
  const asset = url.pathname.startsWith('/assets/');
  const file = asset ? resolveStatic(url.pathname.slice('/assets'.length), ASSETS) : resolveStatic(url.pathname, PUBLIC);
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
  console.log(`Santa Mission on ${publicUrl || lanUrl}`);
  console.log(ctx.adminPassword ? 'Admin password: set' : 'Admin password: NOT set (ADMIN_PASSWORD) – admin page and editor cannot save');
  console.log(process.env.RESEND_API_KEY ? 'Voucher mail: on' : 'Voucher mail: TEST MODE (RESEND_API_KEY not set) – mails are only logged');
});
