import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cleanName, fileKind, listFiles, resolveAsset } from '../server/uploads.mjs';

test('cleanName / fileKind', () => {
  assert.equal(cleanName('../../My File.GLB'), 'my-file.glb');
  assert.equal(cleanName('x.exe'), null);
  assert.equal(cleanName('noext'), null);
  assert.equal(fileKind('a.webm'), 'video');
  assert.equal(fileKind('a.M4A'), 'audio');
  assert.equal(fileKind('a.txt'), null);
});

function dirs() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-up-'));
  const a = path.join(root, 'assets'), u = path.join(root, 'uploads');
  fs.mkdirSync(path.join(a, 'GLB'), { recursive: true });
  fs.mkdirSync(u);
  fs.writeFileSync(path.join(a, 'a.mp4'), '1');
  fs.writeFileSync(path.join(a, 'GLB', 'w.glb'), '12');
  fs.writeFileSync(path.join(a, '.hidden.mp4'), '1');
  fs.writeFileSync(path.join(a, 'notes.txt'), '1');
  fs.writeFileSync(path.join(u, 'a.mp4'), '123');
  fs.writeFileSync(path.join(u, '.x.tmp'), '1');
  return { a, u };
}

test('listFiles: recursive, kinds only, uploads win', () => {
  const { a, u } = dirs();
  assert.deepEqual(listFiles(a, u), [
    { name: 'a.mp4', size: 3, kind: 'video', upload: true },
    { name: 'GLB/w.glb', size: 2, kind: 'glb', upload: false },
  ]);
});

test('resolveAsset prefers uploads and refuses traversal', () => {
  const { a, u } = dirs();
  assert.equal(resolveAsset('/a.mp4', a, u), path.join(u, 'a.mp4'));
  assert.equal(resolveAsset('/GLB/w.glb', a, u), path.join(a, 'GLB', 'w.glb'));
  assert.equal(resolveAsset('/../x', a, u), null);
  assert.equal(resolveAsset('/%2e%2e/assets/a.mp4', a, u), null);
  assert.equal(resolveAsset('/missing.mp4', a, u), null);
});

test('resolveAsset hides dot segments (temp uploads)', () => {
  const { a, u } = dirs();
  assert.equal(resolveAsset('/.x.tmp', a, u), null);
  assert.equal(resolveAsset('/GLB/.w.glb', a, u), null);
  assert.equal(resolveAsset('/.hidden.mp4', a, u), null);
});
