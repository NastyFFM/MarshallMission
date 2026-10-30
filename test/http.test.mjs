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
  assert.equal(handleApi({ method: 'GET', path: '/api/settings', headers: {} }, ctx).json.giftCount, 3);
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
  const r = handleApi(put({ 'x-admin-key': 'pw' }, { giftCount: 9 }), a.ctx);
  assert.equal(r.status, 200);
  assert.equal(r.json.giftCount, 4);
  assert.equal(a.saved.length, 1);
});

test('layout: GET is public, PUT needs the admin key and is sanitized', () => {
  const saved = [];
  const ctx = { settings: { ...DEFAULTS }, adminPassword: 'pw', layout: { gifts: [[1, 0, 1]] }, glbFiles: ['Tree.glb'],
    saveLayout: (l) => saved.push(l) };
  assert.deepEqual(handleApi({ method: 'GET', path: '/api/layout', headers: {} }, ctx), { status: 200, json: { gifts: [[1, 0, 1]] } });
  const put = (headers, body) => handleApi({ method: 'PUT', path: '/api/layout', headers, body }, ctx);
  assert.equal(put({}, {}).status, 401);
  assert.equal(handleApi({ method: 'PUT', path: '/api/layout', headers: {}, body: {} }, { ...ctx, adminPassword: '' }).status, 503);
  const r = put({ 'x-admin-key': 'pw' }, { models: { 'Tree.glb': { scale: [2, 2, 2] } }, spawn: { yaw: 90 } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.models['Tree.glb'].scale, [2, 2, 2]);
  assert.equal(r.json.spawn.yaw, 90);
  assert.deepEqual(saved, [r.json]);
});

test('gift API: shows the message, reveals the friend code once, never leaks it otherwise', async () => {
  const { createGiftStore } = await import('../server/gifts.mjs');
  const os = await import('node:os');
  const gifts = createGiftStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sm-g-')), 'g.json'), { newToken: () => 'T1' });
  gifts.create('Für dich!');
  const ctx = { settings: { ...DEFAULTS }, adminPassword: 'pw', gifts };
  const call = (method, p) => handleApi({ method, path: p, headers: {} }, ctx);
  assert.deepEqual(call('GET', '/api/gift/T1'), { status: 200, json: { message: 'Für dich!', redeemed: false } });
  assert.equal(call('GET', '/api/gift/nope').status, 404);
  assert.deepEqual(call('POST', '/api/gift/T1/redeem'), { status: 200, json: { code: DEFAULTS.friendVoucherCode } });
  assert.equal(call('POST', '/api/gift/T1/redeem').status, 410);
  assert.equal(call('POST', '/api/gift/nope/redeem').status, 404);
  assert.equal(call('GET', '/api/gift/T1').json.redeemed, true);
  assert.equal('friendVoucherCode' in call('GET', '/api/settings').json, false);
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
  assert.equal(notModified({ 'if-none-match': v.etag }, v), true);
  assert.equal(notModified({ 'if-none-match': `"other", ${v.etag}` }, v), true);
  assert.equal(notModified({ 'if-none-match': '"other"' }, v), false);
  assert.equal(notModified({ 'if-modified-since': v.lastModified }, v), true);
  assert.equal(notModified({ 'if-modified-since': new Date(1600000000000).toUTCString() }, v), false);
  assert.equal(notModified({}, v), false);
});
