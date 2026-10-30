import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../server/settings.mjs';
import { newGame, start, calibrated, toggleLight, step, click, newGameRequested, introDone, hangUp } from '../public/game.js';

const S = { ...DEFAULTS, callAfterSeconds: 0 }; // most tests run longer than the call trigger; the call has its own tests

const run = (g, secs, inp, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) g = step(g, dt, inp); return g; };
const playing = () => calibrated({ ...start(newGame(S)), phase: 'calibrate' });
const still = { speed: 0, paused: false };
const fast = { speed: 1, paused: false };
const toWarning = () => { let g = playing(); for (let i = 0; i < 40 && g.phase === 'play'; i++) g = step(g, 0.1, fast); return g; };

test('intro waits for the intro video, then calibrate', () => {
  let g = start(newGame(S));
  assert.equal(g.phase, 'intro');
  g = run(g, 30, still);
  assert.equal(g.phase, 'intro');
  assert.equal(introDone(g).phase, 'calibrate');
  assert.equal(introDone(newGame(S)).phase, 'idle');
});
test('full speed raises noise to warning', () => {
  const g = toWarning();
  assert.equal(g.phase, 'warning');
});
test('half speed never wakes anyone', () => {
  let g = playing();
  for (let i = 0; i < 300; i++) { g = step(g, 0.1, { speed: 0.5, paused: false }); assert.equal(g.phase, 'play'); }
});
test('standing still with light off rescues and costs penaltySeconds', () => {
  let g = toWarning();
  const before = g.timeLeft;
  g = toggleLight(g);
  g = run(g, S.reactSeconds, still);
  assert.equal(g.phase, 'rescued');
  assert.equal(g.noise, 0);
  assert.ok(Math.abs(g.timeLeft - (before - S.reactSeconds - S.penaltySeconds)) < 0.3);
  const afterRescue = g.timeLeft;
  g = run(g, S.rescueSeconds + 0.2, still);
  assert.equal(g.phase, 'play');
  assert.ok(Math.abs(g.timeLeft - (afterRescue - S.rescueSeconds)) < 0.3);
});
test('clock running out during rescued gives timeout', () => {
  let g = toWarning();
  g = { ...g, light: false, timeLeft: S.reactSeconds + 5 };
  g = run(g, S.reactSeconds + 0.2, still);
  assert.equal(g.phase, 'timeout');
});
test('bogus marker index is ignored; placing a marker clears hint', () => {
  let g = playing();
  for (const index of [-1, 99, 1.5, NaN, undefined]) g = click(g, { type: 'marker', index });
  assert.equal(g.gifts.length, S.giftCount);
  assert.ok(g.gifts.every((x) => x === false));
  g = click(g, { type: 'fireplace' });
  assert.equal(g.hint, 'gifts');
  assert.equal(click(g, { type: 'marker', index: 0 }).hint, null);
});
test('step without input does not crash', () => {
  assert.equal(step(playing(), 0.1).phase, 'play');
});
test('moving during warning gets caught', () => {
  const g = run(toWarning(), S.reactSeconds + 0.2, fast);
  assert.equal(g.phase, 'caught');
});
test('light on during warning gets caught', () => {
  const g = run(toWarning(), S.reactSeconds + 0.2, still);
  assert.equal(g.light, true);
  assert.equal(g.phase, 'caught');
});
test('caught returns to idle after endSeconds', () => {
  let g = run(toWarning(), S.reactSeconds + 0.2, fast);
  g = run(g, S.endSeconds + 0.2, still);
  assert.equal(g.phase, 'idle');
});
test('timer runs out → timeout → idle', () => {
  let g = { ...playing(), timeLeft: 0.3 };
  g = run(g, 0.5, still);
  assert.equal(g.phase, 'timeout');
  g = run(g, S.endSeconds + 0.2, still);
  assert.equal(g.phase, 'idle');
});
test('click without light does nothing', () => {
  const g = playing();
  const off = toggleLight(g);
  assert.deepEqual(click(off, { type: 'marker', index: 0 }).gifts, off.gifts);
  assert.equal(click(off, { type: 'fireplace' }).hint, null);
});
test('click null is a no-op', () => {
  const g = playing();
  assert.deepEqual(click(g, null), g);
});
test('fireplace before all gifts gives hint, not won', () => {
  const g = click(click(playing(), { type: 'marker', index: 0 }), { type: 'fireplace' });
  assert.equal(g.phase, 'play');
  assert.equal(g.hint, 'gifts');
});
test('all gifts then fireplace wins', () => {
  let g = playing();
  for (let i = 0; i < S.giftCount; i++) g = click(g, { type: 'marker', index: i });
  g = click(g, { type: 'fireplace' });
  assert.equal(g.phase, 'won');
});
test('won returns to idle after idleTimeoutSeconds', () => {
  let g = { ...playing(), phase: 'won', phaseTime: 0 };
  g = step(g, S.idleTimeoutSeconds + 0.1, still);
  assert.equal(g.phase, 'idle');
});
test('step with paused does not advance', () => {
  const g = playing();
  assert.deepEqual(step(g, 1, { speed: 1, paused: true }), g);
});
test('functions do not mutate input; newGameRequested -> idle', () => {
  const g = playing();
  const g2 = click(g, { type: 'marker', index: 0 });
  assert.equal(g.gifts[0], false);
  assert.equal(g2.gifts[0], true);
  assert.equal(newGameRequested(g).phase, 'idle');
});

const calling = (after = 10) => calibrated({ ...start(newGame({ ...DEFAULTS, callAfterSeconds: after })), phase: 'calibrate' });

test('santa calls after callAfterSeconds of play and the game freezes', () => {
  let g = run(calling(10), 9.5, still);
  assert.equal(g.phase, 'play');
  g = run(g, 1, still);
  assert.equal(g.phase, 'call');
  const frozen = { timeLeft: g.timeLeft, noise: g.noise };
  g = run(g, 30, fast);
  assert.equal(g.phase, 'call');
  assert.equal(g.timeLeft, frozen.timeLeft);
  assert.equal(g.noise, frozen.noise);
  assert.equal(click(g, { type: 'marker', index: 0 }).gifts[0], false);
});

test('hangUp resumes play with the same state, and santa calls only once', () => {
  let g = run(calling(10), 10.5, still);
  g = click({ ...g, phase: 'play' }, { type: 'marker', index: 0 }); // a gift placed before the call
  g = { ...g, phase: 'call' };
  const before = g.timeLeft;
  g = hangUp(g);
  assert.equal(g.phase, 'play');
  assert.equal(g.timeLeft, before);
  assert.equal(g.gifts[0], true);
  assert.equal(g.light, true);
  g = run(g, 20, still);
  assert.notEqual(g.phase, 'call');
  assert.equal(hangUp(playing()).phase, 'play');
});

test('callAfterSeconds 0 disables the call; a new game calls again', () => {
  assert.equal(run(calling(0), 30, still).phase, 'play');
  const after = hangUp(run(calling(10), 10.5, still));
  assert.equal(start(after).called, false);
});
