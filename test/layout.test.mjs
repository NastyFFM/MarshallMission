import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_LAYOUT, sanitizeLayout, loadLayout, saveLayout, glbFilesIn } from '../server/layout.mjs';

test('empty input gives defaults with one model entry per GLB', () => {
  const l = sanitizeLayout({}, ['Tree.glb', 'Walls.glb']);
  assert.deepEqual(Object.keys(l.models), ['Tree.glb', 'Walls.glb']);
  assert.deepEqual(l.models['Tree.glb'], { pos: [0, 0, 0], rotY: 0, scale: [1, 1, 1] });
  assert.deepEqual(l.spawn, DEFAULT_LAYOUT.spawn);
  assert.equal(l.gifts.length, 2);
});

test('gifts: old position-only spots get a model, models take turns, unknown models fall back', () => {
  const files = ['GLB/buds.glb', 'GLB/watch.glb'];
  const l = sanitizeLayout({ gifts: [[1, 0, 1], { pos: [2, 0, 2], model: 'GLB/watch.glb', rotY: 45, scale: 2 }, { pos: [3, 0, 3], model: 'x.glb' }] }, [], files);
  assert.deepEqual(l.gifts[0], { pos: [1, 0, 1], model: 'GLB/buds.glb', rotY: 0, scale: 1 });
  assert.deepEqual(l.gifts[1], { pos: [2, 0, 2], model: 'GLB/watch.glb', rotY: 45, scale: 2 });
  assert.equal(l.gifts[2].model, 'GLB/buds.glb');
  assert.equal(sanitizeLayout({ gifts: [[1, 0, 1]] }).gifts[0].model, null, 'no gift models → the plain box');
});

test('models for missing files are dropped, junk is clamped or replaced', () => {
  const l = sanitizeLayout({
    models: { 'Old.glb': { pos: [1, 2, 3] }, 'Tree.glb': { pos: [1, 'x', 999], scale: [0, 5, -1], rotY: 720 } },
    spawn: { pos: [0, 1.7], yaw: 'north' },
    gifts: Array(12).fill([1, 0, 1]),
    fireplace: { size: [0, 1, 1] },
    bounds: { min: [3, 3], max: [-3, -3] },
    extra: 'dropped',
  }, ['Tree.glb']);
  assert.deepEqual(Object.keys(l.models), ['Tree.glb']);
  assert.deepEqual(l.models['Tree.glb'], { pos: [1, 0, 100], rotY: 360, scale: [0.01, 5, 0.01] });
  assert.deepEqual(l.spawn, { pos: [0, 1.7, 1.9], yaw: 0 });
  assert.equal(l.gifts.length, 8);
  assert.deepEqual(l.fireplace.size, [0.05, 1, 1]);
  assert.deepEqual(l.bounds, { min: [-3, -3], max: [3, 3] });
  assert.ok(!('extra' in l));
});

test('no gifts falls back to the default spots', () => {
  assert.equal(sanitizeLayout({ gifts: [] }).gifts.length, 2);
});

test('save/load roundtrip and GLB listing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-layout-'));
  fs.writeFileSync(path.join(dir, 'b.glb'), '');
  fs.writeFileSync(path.join(dir, 'a.GLB'), '');
  fs.writeFileSync(path.join(dir, 'clip.mp4'), '');
  const files = glbFilesIn(dir);
  assert.deepEqual(files, ['a.GLB', 'b.glb']);
  const file = path.join(dir, 'data', 'layout.json');
  assert.deepEqual(loadLayout(file, files), sanitizeLayout({}, files));
  const l = sanitizeLayout({ spawn: { pos: [1, 1.6, 2], yaw: 90 } }, files);
  saveLayout(file, l);
  assert.deepEqual(loadLayout(file, files), l);
  fs.rmSync(dir, { recursive: true });
});
