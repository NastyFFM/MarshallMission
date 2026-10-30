import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULTS, sanitize, loadSettings, saveSettings } from '../server/settings.mjs';

test('sanitize({}) equals DEFAULTS', () => {
  assert.deepEqual(sanitize({}), DEFAULTS);
});

test('sanitize clamps and drops', () => {
  const s = sanitize({ totalSeconds: -5, giftCount: 10, controlMode: 'x', voucherCode: '  ABC ', foo: 1, noiseRise: 'abc', invertPitch: 'yes' });
  assert.equal(s.totalSeconds, 10);
  assert.equal(s.giftCount, 4);
  assert.equal(s.controlMode, 'edge');
  assert.equal(s.voucherCode, 'ABC');
  assert.equal(s.noiseRise, 0.6);
  assert.equal(s.invertPitch, false);
  assert.ok(!('foo' in s));
});

test('light settings clamp', () => {
  const s = sanitize({ ambientLight: 5, lampIntensity: -1, lampAngleDeg: 200 });
  assert.equal(s.ambientLight, 1);
  assert.equal(s.lampIntensity, 0);
  assert.equal(s.lampAngleDeg, 60);
});

test('video fade settings clamp, introSeconds is gone', () => {
  const s = sanitize({ idleCrossfadeSeconds: 9, introVideoFadeSeconds: -1, introSceneFadeSeconds: 0.5 });
  assert.equal(s.idleCrossfadeSeconds, 5);
  assert.equal(s.introVideoFadeSeconds, 0);
  assert.equal(s.introSceneFadeSeconds, 0.5);
  assert.equal(DEFAULTS.idleCrossfadeSeconds, 2);
  assert.ok(!('introSeconds' in DEFAULTS));
});

test('deviceMode defaults to own phones and only accepts own/provided', () => {
  assert.equal(DEFAULTS.deviceMode, 'own');
  assert.equal(sanitize({ deviceMode: 'provided' }).deviceMode, 'provided');
  assert.equal(sanitize({ deviceMode: 'tablet' }).deviceMode, 'own');
});

test('endMessageAtSeconds defaults to 8 and clamps', () => {
  assert.equal(DEFAULTS.endMessageAtSeconds, 8);
  assert.equal(sanitize({ endMessageAtSeconds: 99 }).endMessageAtSeconds, 60);
});

test('muted defaults to false and only accepts booleans', () => {
  assert.equal(DEFAULTS.muted, false);
  assert.equal(sanitize({ muted: true }).muted, true);
  assert.equal(sanitize({ muted: 'yes' }).muted, false);
});

test('voucherCode empty -> default, long -> 32', () => {
  assert.equal(sanitize({ voucherCode: '' }).voucherCode, 'XMAS-DEMO');
  assert.equal(sanitize({ voucherCode: 'x'.repeat(40) }).voucherCode.length, 32);
});

test('load missing -> DEFAULTS; save/load roundtrip', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm-'));
  const file = path.join(dir, 'sub', 'settings.json');
  assert.deepEqual(loadSettings(file), DEFAULTS);
  const s = sanitize({ totalSeconds: 99, foldSimulator: false });
  saveSettings(file, s);
  assert.deepEqual(loadSettings(file), s);
});

test('redeemUrl must be an https link, else the default', () => {
  assert.equal(DEFAULTS.redeemUrl, 'https://www.samsung.com/de/');
  assert.equal(sanitize({ redeemUrl: ' https://samsung.de/x?v=1 ' }).redeemUrl, 'https://samsung.de/x?v=1');
  for (const bad of ['javascript:alert(1)', 'http://x.de', '', 'https://a b', 5]) assert.equal(sanitize({ redeemUrl: bad }).redeemUrl, DEFAULTS.redeemUrl);
});

test('beacon lights at the targets: radius and brightness with defaults and limits', () => {
  assert.equal(DEFAULTS.beaconRadius, 2);
  assert.equal(DEFAULTS.beaconIntensity, 3);
  const s = sanitize({ beaconRadius: 50, beaconIntensity: -2 });
  assert.equal(s.beaconRadius, 10);
  assert.equal(s.beaconIntensity, 0);
});

test('look up/down follows the flashlight: ±10° by default, limited', () => {
  assert.equal(DEFAULTS.lookPitchDeg, 10);
  assert.equal(sanitize({ lookPitchDeg: 80 }).lookPitchDeg, 45);
  assert.equal(sanitize({ lookPitchDeg: -5 }).lookPitchDeg, 0);
});

test('audioOutput is tv by default and only tv or phone', () => {
  assert.equal(DEFAULTS.audioOutput, 'tv');
  assert.equal(sanitize({ audioOutput: 'phone' }).audioOutput, 'phone');
  assert.equal(sanitize({ audioOutput: 'speaker' }).audioOutput, 'tv');
});
