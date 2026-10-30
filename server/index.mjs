import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createHub } from './hub.mjs';
import { loadSettings, saveSettings } from './settings.mjs';
import { resolveStatic, handleApi } from './http.mjs';
import { ensureCert, lanIp } from '../scripts/cert.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const SETTINGS_FILE = path.join(ROOT, 'data', 'settings.json');
const PORT = Number(process.env.PORT) || 8443;
const useHttps = process.env.HTTPS === '1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const MAX_BODY = 16 * 1024;

let settings = loadSettings(SETTINGS_FILE);
const hub = createHub({ getSettings: () => settings });
const publicUrl = process.env.PUBLIC_URL || `${useHttps ? 'https' : 'http'}://${lanIp()}:${PORT}`;
const ctx = {
  get settings() { return settings; },
  adminPassword: process.env.ADMIN_PASSWORD || '',
  publicUrl,
  save(s) { settings = s; saveSettings(SETTINGS_FILE, s); },
};

const send = (res, status, body, type, extra = {}) => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(body);
};
const sendJson = (res, status, json, extra) => send(res, status, JSON.stringify(json), 'application/json', extra);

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
      if (req.method === 'PUT' && r.status === 200) hub.broadcastSettings();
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
  const file = resolveStatic(url.pathname, PUBLIC);
  if (!file) return send(res, 404, 'not found', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'not found', 'text/plain');
    send(res, 200, data, MIME[path.extname(file)] || 'application/octet-stream');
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
      () => { try { ws.close(); } catch {} });
    ws.on('message', (d) => conn.message(d.toString()));
    ws.on('close', () => conn.leave());
    ws.on('error', () => {});
  });
});

server.listen(PORT, () => console.log(`Santa Mission on ${publicUrl}`));
