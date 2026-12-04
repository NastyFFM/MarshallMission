import test from 'node:test';
import assert from 'node:assert/strict';
import { gainAt, speakerGains, speakerPans, waveRadii, syncedCount } from '../public/mix.js';

const sp = (id, x, o = {}) => ({ id, name: id, pos: [x, 0, 0], color: '#fff', track: `${id}.mp3`, radius: 6, bpm: 60, home: false, ...o });
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

test('gainAt: flat, cosine falloff, zero beyond radius', () => {
  assert.equal(gainAt(0, 6), 1);
  assert.equal(gainAt(3, 6), 1);
  assert.equal(gainAt(6, 6), 0);
  near(gainAt(4.5, 6), 0.5, 0.01);
  assert.equal(gainAt(10, 6), 0);
});

test('unsynced speakers overlap at the midpoint, syncing moves gain to home', () => {
  const s = [sp('a', 0), sp('b', 6), sp('h', 100, { home: true })];
  const before = speakerGains(s, { x: 3, z: 0 }, new Set());
  assert.ok(before.a[0] > 0 && before.b[0] > 0);
  const after = speakerGains(s, { x: 3, z: 0 }, new Set(['a', 'b']));
  for (const id of ['a', 'b']) {
    assert.equal(after[id][0], 0);
    assert.equal(after[id][1], before[id][0]);
  }
});

test('home speaker always uses the home channel', () => {
  const s = [sp('h', 0, { home: true })];
  assert.deepEqual(speakerGains(s, { x: 0, z: 0 }, new Set()).h, [0, 1]);
  assert.deepEqual(speakerGains(s, { x: 0, z: 0 }, new Set(['h'])).h, [0, 1]);
});

test('speaker without track is silent until synced', () => {
  const s = [sp('a', 0, { track: undefined })];
  assert.deepEqual(speakerGains(s, { x: 0, z: 0 }, new Set()).a, [0, 0]);
  assert.deepEqual(speakerGains(s, { x: 0, z: 0 }, new Set(['a'])).a, [0, 1]);
});

test('waveRadii stays in range and is periodic per beat', () => {
  const r = waveRadii(0, 60, 6, 6);
  assert.equal(r.length, 6);
  assert.ok(r.every((v) => v >= 0 && v <= 6));
  const a = waveRadii(0.37, 90, 6), b = waveRadii(0.37 + 60 / 90, 90, 6);
  a.forEach((v, i) => near(v, b[i], 1e-9));
  assert.deepEqual([...a].sort((x, y) => x - y), a);
});

test('syncedCount counts synced ids only', () => {
  const s = [sp('a', 0), sp('h', 1, { home: true })];
  assert.equal(syncedCount(s, new Set()), 0);
  assert.equal(syncedCount(s, new Set(['a', 'h', 'zzz'])), 2);
});

test('speakerPans: left/right from the view direction, centred on top', () => {
  const s = [sp('r', 3), sp('l', -3), sp('here', 0)];
  const p = speakerPans(s, { x: 0, z: 0 }, 0); // yaw 0 looks down -z, so +x is right
  near(p.r, 1); near(p.l, -1); assert.equal(p.here, 0);
  const turned = speakerPans(s, { x: 0, z: 0 }, Math.PI); // turned around: sides swap
  near(turned.r, -1); near(turned.l, 1);
  assert.ok(Math.abs(speakerPans([sp('ahead', 0, { pos: [0, 0, -3] })], { x: 0, z: 0 }, 0).ahead) < 1e-9);
});
