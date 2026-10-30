import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../server/settings.mjs';
import { aimToScreen, turnRate, wrapDeg } from '../public/aim.js';

const s = DEFAULTS;
test('wrapDeg range', () => {
  assert.equal(wrapDeg(190), -170);
  assert.equal(wrapDeg(-180), 180);
  assert.equal(wrapDeg(360), 0);
});
test('yaw wraps across 0/360', () => {
  const a = aimToScreen({ yaw: 5, pitch: 0 }, { yaw: 355, pitch: 0 }, s);
  assert.ok(Math.abs(Math.abs(a.x) - 10 / 25) < 1e-9);
});
test('aim is clamped to [-1,1]', () => {
  const a = aimToScreen({ yaw: 100, pitch: 90 }, { yaw: 0, pitch: 0 }, s);
  assert.equal(a.x, -1); assert.equal(a.y, 1);
});
test('invertPitch flips y', () => {
  const a = aimToScreen({ yaw: 0, pitch: 10 }, { yaw: 0, pitch: 0 }, s);
  const b = aimToScreen({ yaw: 0, pitch: 10 }, { yaw: 0, pitch: 0 }, { ...s, invertPitch: true });
  assert.equal(a.y, -b.y); assert.ok(a.y > 0);
});
test('turnRate joystick ignores aim', () => {
  assert.equal(turnRate('joystick', 1, 0.5, s), 0.5 * s.turnSpeed);
});
test('turnRate edge ignores joystick and is 0 inside edgeZone', () => {
  assert.equal(turnRate('edge', 0.5, 1, s), 0);
  assert.equal(turnRate('edge', -0.8, 1, s), 0);
});
test('turnRate edge at aimX 1 equals turnSpeed', () => {
  assert.equal(turnRate('edge', 1, 0, s), s.turnSpeed);
  assert.equal(turnRate('edge', -1, 0, s), -s.turnSpeed);
});
test('turnRate both sums', () => {
  assert.equal(turnRate('both', 1, 0.5, s), 1.5 * s.turnSpeed);
});
