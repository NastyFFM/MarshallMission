import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { resolveStatic, handleApi, parseRange, folderVersion, assetValidators, notModified } from '../server/http.mjs';
import { DEFAULTS } from '../server/settings.mjs';

const root = path.resolve('public');

test('folderVersion changes when a file in the folder changes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-ver-'));
  fs.writeFileSync(path.join(dir, 'a.js'), '1');
  fs.utimesSync(path.join(dir, 'a.js'), 1000, 1000);
  const v1 = folderVersion(dir);
  assert.equal(folderVersion(dir), v1);
  fs.writeFileSync(path.join(dir, 'b.js'), '2');
  assert.notEqual(folderVersion(dir), v1);
  fs.rmSync(dir, { recursive: true });
});

test('parseRange handles video byte ranges', () => {
  assert.deepEqual(parseRange('bytes=0-', 100), { start: 0, end: 99 });
  assert.deepEqual(parseRange('bytes=10-19', 100), { start: 10, end: 19 });
  assert.deepEqual(parseRange('bytes=90-500', 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange('bytes=-10', 100), { start: 90, end: 99 });
  assert.equal(parseRange('bytes=100-', 100), null);
  assert.equal(parseRange('bytes=5-2', 100), null);
  assert.equal(parseRange('bytes=-', 100), null);
  assert.equal(parseRange('items=0-1', 100), null);
});

test('resolveStatic maps pages and blocks traversal', () => {
  assert.ok(resolveStatic('/', root).endsWith('tv.html'));
  assert.ok(resolveStatic('/control', root).endsWith('control.html'));
  assert.ok(resolveStatic('/admin', root).endsWith('admin.html'));
  assert.ok(resolveStatic('/game.js?x=1', root).endsWith('game.js'));
  assert.equal(resolveStatic('/../package.json', root), null);
  assert.equal(resolveStatic('/%2e%2e/package.json', root), null);
  assert.equal(resolveStatic('/%zz', root), null);
});

const mk = (adminPassword) => {
  const saved = [];
  return { saved, ctx: { settings: { ...DEFAULTS }, adminPassword, publicUrl: 'https://x:1', save: (s) => saved.push(s) } };
};
const put = (headers, body) => ({ method: 'PUT', path: '/api/settings', headers, body });

test('GET info and settings', () => {
  const { ctx } = mk('pw');
  assert.deepEqual(handleApi({ method: 'GET', path: '/api/info', headers: {} }, ctx), { status: 200, json: { publicUrl: 'https://x:1' } });
  assert.equal(handleApi({ method: 'GET', path: '/api/settings', headers: {} }, ctx).json.totalSeconds, 90);
  assert.equal(handleApi({ method: 'GET', path: '/api/nope', headers: {} }, ctx).status, 404);
});

test('GET settings hides voucherCode without admin key', () => {
  const { ctx } = mk('pw');
  const get = (headers) => handleApi({ method: 'GET', path: '/api/settings', headers }, ctx).json;
  assert.equal('voucherCode' in get({}), false);
  assert.equal('voucherCode' in get({ 'x-admin-key': 'bad' }), false);
  assert.equal(get({ 'x-admin-key': 'pw' }).voucherCode, DEFAULTS.voucherCode);
  assert.equal('voucherCode' in handleApi({ method: 'GET', path: '/api/settings', headers: {} }, mk('').ctx).json, false);
});

test('PUT partial body keeps other fields', () => {
  const a = mk('pw');
  const r = handleApi(put({ 'x-admin-key': 'pw' }, { totalSeconds: 30 }), a.ctx);
  assert.equal(r.json.totalSeconds, 30);
  assert.equal(r.json.voucherCode, DEFAULTS.voucherCode);
});

test('PUT auth and sanitize', () => {
  assert.equal(handleApi(put({}, {}), mk('').ctx).status, 503);
  const a = mk('pw');
  assert.equal(handleApi(put({ 'x-admin-key': 'bad' }, {}), a.ctx).status, 401);
  assert.equal(handleApi(put({}, {}), a.ctx).status, 401);
  assert.equal(a.saved.length, 0);
  const r = handleApi(put({ 'x-admin-key': 'pw' }, { totalSeconds: 9999 }), a.ctx);
  assert.equal(r.status, 200);
  assert.equal(r.json.totalSeconds, 600);
  assert.equal(a.saved.length, 1);
});

test('layout: GET is public, PUT needs the admin key and is sanitized', () => {
  const saved = [];
  const ctx = { settings: { ...DEFAULTS }, adminPassword: 'pw', layout: { zones: [] }, files: [{ name: 'a.mp4' }], chat: [{ from: 'rico', text: 'hi' }],
    saveLayout: (l) => saved.push(l) };
  assert.deepEqual(handleApi({ method: 'GET', path: '/api/layout', headers: {} }, ctx), { status: 200, json: { zones: [] } });
  assert.deepEqual(handleApi({ method: 'GET', path: '/api/files', headers: {} }, ctx).json, [{ name: 'a.mp4' }]);
  assert.deepEqual(handleApi({ method: 'GET', path: '/api/chat', headers: {} }, ctx).json, [{ from: 'rico', text: 'hi' }]);
  const put = (headers, body) => handleApi({ method: 'PUT', path: '/api/layout', headers, body }, ctx);
  assert.equal(put({}, {}).status, 401);
  assert.equal(handleApi({ method: 'PUT', path: '/api/layout', headers: {}, body: {} }, { ...ctx, adminPassword: '' }).status, 503);
  const r = put({ 'x-admin-key': 'pw' }, { models: [{ file: 'Tree.glb', scale: [2, 2, 2] }], spawn: { yaw: 90 } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.models[0].scale, [2, 2, 2]);
  assert.equal(r.json.spawn.yaw, 90);
  assert.deepEqual(saved, [r.json]);
});

test('QR base URL: PUBLIC_URL wins, else the address the TV used (proxy-aware), else the LAN address', () => {
  const info = (ctx, headers) => handleApi({ method: 'GET', path: '/api/info', headers }, { settings: DEFAULTS, ...ctx }).json.publicUrl;
  const lan = { publicUrl: '', lanUrl: 'https://192.168.0.5:8443', scheme: 'https' };
  assert.equal(info({ ...lan, publicUrl: 'https://santa.example' }, { host: 'whatever' }), 'https://santa.example');
  // behind Railway's proxy: internal plain http, public https domain
  assert.equal(info({ ...lan, scheme: 'http' }, { host: 'santa.up.railway.app', 'x-forwarded-proto': 'https' }), 'https://santa.up.railway.app');
  assert.equal(info(lan, { host: '192.168.0.5:8443' }), 'https://192.168.0.5:8443');
  // TV opened on the Mac itself: a phone can't reach "localhost", use the LAN address
  for (const host of ['localhost:8443', '127.0.0.1:8443', '[::1]:8443']) assert.equal(info(lan, { host }), 'https://192.168.0.5:8443', host);
  assert.equal(info(lan, {}), 'https://192.168.0.5:8443');
});

test('asset validators: same file → same ETag; 304 only when the browser already has this exact version', () => {
  const st = { size: 1234, mtimeMs: 1700000000123.4 };
  const v = assetValidators(st);
  assert.equal(v.etag, assetValidators({ ...st }).etag);
  assert.notEqual(v.etag, assetValidators({ ...st, size: 1235 }).etag, 'replaced file → new ETag');
  assert.notEqual(v.etag, assetValidators({ ...st, mtimeMs: st.mtimeMs + 1000 }).etag);
  const h = assetValidators(st, 'abc');
  assert.equal(h.etag, assetValidators({ ...st, mtimeMs: st.mtimeMs + 1000 }, 'abc').etag, 'redeploy (new mtime, same content) → same ETag');
  assert.notEqual(h.etag, assetValidators(st, 'xyz').etag);
  assert.equal(notModified({ 'if-none-match': v.etag }, v), true);
  assert.equal(notModified({ 'if-none-match': `"other", ${v.etag}` }, v), true);
  assert.equal(notModified({ 'if-none-match': '"other"' }, v), false);
  assert.equal(notModified({ 'if-modified-since': v.lastModified }, v), true);
  assert.equal(notModified({ 'if-modified-since': new Date(1600000000000).toUTCString() }, v), false);
  assert.equal(notModified({}, v), false);
});
