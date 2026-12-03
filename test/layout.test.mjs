import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_LAYOUT, sanitizeLayout, loadLayout, saveLayout, cleanFile } from '../server/layout.mjs';

test('empty input gives the defaults', () => {
  const l = sanitizeLayout({});
  assert.deepEqual(l.models, []);
  assert.deepEqual(l.zones, []);
  assert.deepEqual(l.videos, { idle: 'IdleLoop.mp4', intro: 'GameIntro.mp4', lose: '', won: '' });
  assert.deepEqual(l.spawn, DEFAULT_LAYOUT.spawn);
  assert.deepEqual(l.bounds, DEFAULT_LAYOUT.bounds);
});

test('old layout migrates: models object -> instances, gifts and fireplace gone', () => {
  const l = sanitizeLayout({ models: { 'Walls.glb': { pos: [1, 0, 0], rotY: 90, scale: [2, 2, 2] } }, gifts: [[1, 0, 1]], fireplace: { pos: [0, 0, 0] } });
  assert.deepEqual(l.models, [{ id: 'm1', file: 'Walls.glb', pos: [1, 0, 0], rotY: 90, scale: [2, 2, 2] }]);
  assert.ok(!('gifts' in l) && !('fireplace' in l));
});

test('zone fields: bad trigger, dangling after, unknown and out-of-range actions, bad files', () => {
  const l = sanitizeLayout({ zones: [{ id: 'z1', trigger: 'bogus', after: ['z9', 'z1', 'z2'], actions: [
    { type: 'nope' }, { type: 'wait', seconds: 999 }, { type: 'tvVideo', file: '../x.mp4' }, { type: 'hint', text: 'hi', seconds: 99 },
    { type: 'phoneMessage', kind: 'image', file: 'a/b.jpg', text: 't', tvVideoOnOpen: '/abs.mp4' }, { type: 'win' }, null,
  ] }, { id: 'z2' }] });
  const z = l.zones[0];
  assert.equal(z.trigger, 'enter');
  assert.deepEqual(z.after, ['z2']);
  assert.deepEqual(z.actions, [
    { type: 'wait', seconds: 120 }, { type: 'tvVideo', file: '' }, { type: 'hint', text: 'hi', seconds: 60 },
    { type: 'phoneMessage', kind: 'image', file: 'a/b.jpg', text: 't', tvVideoOnOpen: '' }, { type: 'win' },
  ]);
  assert.equal(z.once, true);
  assert.equal(z.glow, true);
  assert.deepEqual(l.zones[1].after, []);
});

test('limits: 50 zones, 20 actions; missing or clashing ids get unique ones', () => {
  const l = sanitizeLayout({ zones: Array.from({ length: 60 }, (_, i) => ({ id: i === 0 ? 'z2' : undefined, actions: Array(30).fill({ type: 'win' }) })),
    models: [{ file: 'a.glb' }, { id: 'm1', file: 'b.glb' }, { id: 'm1', file: 'c.glb' }] });
  assert.equal(l.zones.length, 50);
  assert.equal(l.zones[0].actions.length, 20);
  assert.equal(new Set(l.zones.map((z) => z.id)).size, 50);
  assert.deepEqual(l.models.map((m) => m.id), ['m2', 'm1', 'm3']);
});

test('videos and cleanFile', () => {
  assert.deepEqual(sanitizeLayout({ videos: { idle: '', intro: 'x/../y.mp4', lose: 'L.mp4' } }).videos, { idle: '', intro: '', lose: 'L.mp4', won: '' });
  assert.equal(cleanFile('a/b-c_1.mp4'), 'a/b-c_1.mp4');
  assert.equal(cleanFile('3dModels/modern living room 3d model.glb'), '3dModels/modern living room 3d model.glb'); // names as dropped into assets/
  assert.equal(cleanFile(' a.mp4'), '');
  for (const bad of ['/a.mp4', '../a', 'x'.repeat(121), 5, null]) assert.equal(cleanFile(bad), '');
});

test('junk is clamped, bounds sorted', () => {
  const l = sanitizeLayout({ models: [{ file: 'T.glb', pos: [1, 'x', 999], scale: [0, 5, -1], rotY: 720 }], spawn: { pos: [0, 1.7], yaw: 'north' }, bounds: { min: [3, 3], max: [-3, -3] }, extra: 1 });
  assert.deepEqual(l.models[0], { id: 'm1', file: 'T.glb', pos: [1, 0, 100], rotY: 360, scale: [0.01, 5, 0.01] });
  assert.deepEqual(l.spawn, { pos: [0, 1.7, 1.9], yaw: 0 });
  assert.deepEqual(l.bounds, { min: [-3, -3], max: [3, 3] });
  assert.ok(!('extra' in l));
});

test('save/load roundtrip', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-layout-'));
  const file = path.join(dir, 'data', 'layout.json');
  assert.deepEqual(loadLayout(file), sanitizeLayout({}));
  const l = sanitizeLayout({ spawn: { pos: [1, 1.6, 2], yaw: 90 }, zones: [{ name: 'Desk', actions: [{ type: 'win' }] }] });
  saveLayout(file, l);
  assert.deepEqual(loadLayout(file), l);
  fs.rmSync(dir, { recursive: true });
});

test('duplicate ids in after are removed', () => {
  const l = sanitizeLayout({ zones: [{ id: 'z1', after: ['z2', 'z2', 'z2'] }, { id: 'z2' }] });
  assert.deepEqual(l.zones[0].after, ['z2']);
});

test('tvVideoOnOpen only stays on a video message with a file', () => {
  const msg = (kind, file) => ({ type: 'phoneMessage', kind, file, text: '', tvVideoOnOpen: 'tv.mp4' });
  const [a, b, c, d] = sanitizeLayout({ zones: [{ actions: [msg('video', 'p.mp4'), msg('video', ''), msg('text', ''), msg('image', 'p.jpg')] }] }).zones[0].actions;
  assert.equal(a.tvVideoOnOpen, 'tv.mp4');
  for (const x of [b, c, d]) assert.equal(x.tvVideoOnOpen, '');
});

test('done action: text and seconds clamped', () => {
  const z = sanitizeLayout({ zones: [{ id: 'z', actions: [{ type: 'done', text: 'Phone found', seconds: 99 }, { type: 'done' }] }] }).zones[0];
  assert.deepEqual(z.actions, [{ type: 'done', title: '', text: 'Phone found', seconds: 20 }, { type: 'done', title: '', text: '', seconds: 3 }]);
});

test('speakers are cleaned: bad colour → #ff7300, radius clamped to 30, ids unique, max 8', () => {
  const l = sanitizeLayout({ speakers: [{ id: 'a', color: 'red', radius: 99 }, { id: 'a', bpm: 5 }, ...Array(9).fill({})] });
  assert.equal(l.speakers.length, 8);
  assert.equal(l.speakers[0].color, '#ff7300');
  assert.equal(l.speakers[0].radius, 30);
  assert.equal(l.speakers[1].bpm, 40);
  assert.equal(new Set(l.speakers.map((s) => s.id)).size, 8);
  assert.ok(l.speakers.every((s) => /^s?[a-z0-9]/.test(s.id)));
});

test('exactly one home: none → first speaker, two → first of them', () => {
  const homes = (sp) => sanitizeLayout({ speakers: sp }).speakers.map((s) => s.home);
  assert.deepEqual(homes([{}, {}]), [true, false]);
  assert.deepEqual(homes([{}, { home: true }, { home: true }]), [false, true, false]);
});

test('sync action keeps only an existing speaker id, else the action is dropped', () => {
  const l = sanitizeLayout({ speakers: [{ id: 's1' }], zones: [{ actions: [{ type: 'sync', speaker: 's1' }, { type: 'sync', speaker: 'nope' }] }] });
  assert.deepEqual(l.zones[0].actions, [{ type: 'sync', speaker: 's1' }]);
});

test('playlist action keeps title/cover/tracks, cuts tracks to 8', () => {
  const tracks = Array.from({ length: 10 }, (_, i) => ({ title: 't' + i, artist: 'a'.repeat(80) }));
  const [a] = sanitizeLayout({ zones: [{ actions: [{ type: 'playlist', title: 'P', cover: 'c.jpg', tracks }] }] }).zones[0].actions;
  assert.equal(a.title, 'P');
  assert.equal(a.cover, 'c.jpg');
  assert.equal(a.tracks.length, 8);
  assert.equal(a.tracks[0].artist.length, 60);
});

test('zone size up to 60 is kept, 61 is clamped to 60', () => {
  const l = sanitizeLayout({ zones: [{ size: [60, 4, 61] }] });
  assert.deepEqual(l.zones[0].size, [60, 4, 60]);
});

test('zone label: the action button text a zone gives, clipped to 12 chars', () => {
  const l = sanitizeLayout({ zones: [{ id: 'a', label: 'OPEN' }, { id: 'b', label: 'A VERY LONG LABEL' }, { id: 'c', label: 5 }] });
  assert.deepEqual(l.zones.map((z) => z.label), ['OPEN', 'A VERY LONG ', '']);
});

test('seed layout: the door opens only after the suite is in sync and plays the party film, then the voucher film', () => {
  const l = sanitizeLayout(JSON.parse(fs.readFileSync(new URL('../seed/layout.json', import.meta.url), 'utf8')));
  const door = l.zones.find((z) => z.id === 'z_door');
  assert.equal(door.label, 'OPEN');
  assert.deepEqual(door.after, ['z_alle']);
  assert.deepEqual(door.actions.map((a) => a.type), ['tvVideo', 'tvVideo', 'win']);
  assert.match(door.actions[1].file, /13b_Marshall_SendVoucher/); // the voucher reaches the phone during this film
  assert.ok(!l.zones.find((z) => z.id === 'z_alle').actions.some((a) => a.type === 'win'));
});
