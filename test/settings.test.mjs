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
