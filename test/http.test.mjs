import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { resolveStatic, handleApi, parseRange, folderVersion } from '../server/http.mjs';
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
