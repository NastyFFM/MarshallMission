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
  const s = sanitize({ totalSeconds: -5, controlMode: 'x', voucherCode: '  ABC ', foo: 1, walkSpeed: 'abc', invertPitch: 'yes' });
  assert.equal(s.totalSeconds, 0);
  assert.equal(s.controlMode, 'edge');
  assert.equal(s.voucherCode, 'ABC');
  assert.equal(s.walkSpeed, 1.5);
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
  const s = sanitize({ totalSeconds: 99, muted: true });
  saveSettings(file, s);
  assert.deepEqual(loadSettings(file), s);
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

test('totalSeconds: 0 = no countdown, default 90, max 600', () => {
  assert.equal(DEFAULTS.totalSeconds, 90);
  assert.equal(sanitize({ totalSeconds: 0 }).totalSeconds, 0);
  assert.equal(sanitize({ totalSeconds: 9999 }).totalSeconds, 600);
});

test('removed keys are gone', () => {
  for (const k of ['noiseThreshold', 'noiseRise', 'noiseFall', 'penaltySeconds', 'reactSeconds', 'rescueSeconds', 'giftCount', 'callAfterSeconds',
    'foldRatio', 'foldSimulator', 'redeemUrl', 'beaconRadius', 'beaconIntensity', 'endMessageAtSeconds']) assert.ok(!(k in DEFAULTS), k);
  assert.ok(!('foldRatio' in sanitize({ foldRatio: 1 })));
});

test('voucher image, text and Rico avatar', () => {
  assert.equal(DEFAULTS.voucherImage, 'voucher.png');
  assert.equal(DEFAULTS.ricoAvatar, 'rico.jpg');
  assert.equal(sanitize({ voucherText: 'x'.repeat(250) }).voucherText.length, 200);
  assert.equal(sanitize({ voucherImage: '../x.png' }).voucherImage, 'voucher.png');
  assert.equal(sanitize({ voucherImage: 'a/b.png' }).voucherImage, 'a/b.png');
  assert.equal(sanitize({ voucherText: 5 }).voucherText, DEFAULTS.voucherText);
});
