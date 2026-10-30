import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../server/settings.mjs';
import { newGame, start, calibrated, toggleLight, step, click, newGameRequested, introDone, hangUp, tutorialDone, TUTORIAL } from '../public/game.js';

const S = { ...DEFAULTS, callAfterSeconds: 0, tutorial: false }; // the call and the tutorial have their own tests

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

const calling = (after = 3) => calibrated({ ...start(newGame({ ...DEFAULTS, callAfterSeconds: after, tutorial: false })), phase: 'calibrate' });
const placeAll = (g) => g.gifts.reduce((acc, _, i) => click(acc, { type: 'marker', index: i }), g);

test('santa calls callAfterSeconds after the last gift is placed, and the game freezes', () => {
  let g = run(calling(3), 20, still);
  assert.equal(g.phase, 'play', 'no call while gifts are still missing');
  g = click(g, { type: 'marker', index: 0 });
  g = run(g, 10, still);
  assert.equal(g.phase, 'play', 'not after the first gift');
  g = placeAll(g);
  g = run(g, 2.5, still);
  assert.equal(g.phase, 'play');
  g = run(g, 0.6, still);
  assert.equal(g.phase, 'call');
  const frozen = { timeLeft: g.timeLeft, noise: g.noise };
  g = run(g, 30, fast);
  assert.equal(g.phase, 'call');
  assert.equal(g.timeLeft, frozen.timeLeft);
  assert.equal(g.noise, frozen.noise);
  assert.equal(click(g, { type: 'fireplace' }).phase, 'call', 'no clicking while on the phone');
});

test('hangUp resumes play with the same state, and santa calls only once', () => {
  let g = run(placeAll(calling(3)), 3.1, still);
  assert.equal(g.phase, 'call');
  const before = g.timeLeft;
  g = hangUp(g);
  assert.equal(g.phase, 'play');
  assert.equal(g.timeLeft, before);
  assert.ok(g.gifts.every(Boolean));
  assert.equal(g.light, true);
  g = run(g, 20, still);
  assert.notEqual(g.phase, 'call');
  assert.equal(hangUp(playing()).phase, 'play');
});

test('callAfterSeconds 0 disables the call; a new game calls again', () => {
  assert.equal(run(placeAll(calling(0)), 10, still).phase, 'play');
  const after = hangUp(run(placeAll(calling(3)), 3.1, still));
  assert.equal(start(after).called, false);
});

const calibrating = (s) => ({ ...start(newGame({ ...DEFAULTS, ...s })), phase: 'calibrate' });

test('with the tutorial on, switching on the light starts the tutorial; nothing counts until it is done', () => {
  let g = calibrated(calibrating({ tutorial: true, callAfterSeconds: 2 }));
  assert.equal(g.phase, 'tutorial');
  assert.equal(g.light, true);
  const before = g.timeLeft;
  g = run(g, 30, fast);
  assert.equal(g.phase, 'tutorial', 'no warning, no call, no timeout');
  assert.equal(g.timeLeft, before);
  assert.equal(g.noise, 0);
  assert.equal(click(g, { type: 'marker', index: 0 }).gifts[0], false, 'gifts only during play');
  g = tutorialDone(g);
  assert.equal(g.phase, 'play');
  assert.equal(g.timeLeft, before);
  assert.equal(tutorialDone(playing()).phase, 'play', 'no-op outside the tutorial');
});

test('with the tutorial off, the light goes straight to play', () => {
  assert.equal(calibrated(calibrating({ tutorial: false })).phase, 'play');
});

test('tutorial steps wait for the player: turn, then walk forward AND back, then the glow explanation, then play', () => {
  let g = calibrated(calibrating({ tutorial: true }));
  const turning = { speed: 0, turn: 90 }, ahead = { speed: 1, forward: 1 }, back = { speed: 1, forward: -1 };
  g = run(g, 5, ahead);
  assert.equal(g.tut.step, 1, 'walking does not count as turning');
  g = run(g, 0.5, turning);
  assert.equal(g.tut.step, 1, '45° is not enough');
  g = run(g, 0.3, turning);
  assert.equal(g.tut.step, 2);
  g = run(g, 5, turning);
  assert.equal(g.tut.step, 2, 'turning does not count as walking');
  g = run(g, 1.2, { speed: 0.1, forward: 0.1 });
  assert.equal(g.tut.step, 2, 'a slider inside the deadzone is not walking');
  g = run(g, 3, ahead);
  assert.equal(g.tut.step, 2, 'only forward is not enough – back as well');
  g = run(g, 0.4, back);
  assert.equal(g.tut.step, 3);
  g = run(g, TUTORIAL.infoSeconds - 0.5, still);
  assert.equal(g.phase, 'tutorial');
  g = run(g, 0.6, still);
  assert.equal(g.phase, 'play');
  assert.ok(g.timeLeft > g.settings.totalSeconds - 0.5, 'the clock only started with play');
});

test('walking back first, then forward, also passes the walk step', () => {
  let g = calibrated(calibrating({ tutorial: true }));
  g = run(g, 0.8, { speed: 0, turn: 90 });
  g = run(g, 0.4, { speed: 1, forward: -1 });
  assert.equal(g.tut.step, 2);
  g = run(g, 0.6, { speed: 1, forward: 1 });
  assert.equal(g.tut.step, 3);
});

test('the tutorial pauses while the phone is gone', () => {
  const g = calibrated(calibrating({ tutorial: true }));
  assert.equal(run(g, 5, { speed: 0, turn: 90, paused: true }).tut.step, 1);
});

test('a server that does not send the tutorial setting yet still gets the tutorial', () => {
  const { tutorial, ...old } = DEFAULTS;
  assert.equal(calibrated({ ...start(newGame(old)), phase: 'calibrate' }).phase, 'tutorial');
});
