import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, start, calibrated, toggleLight, step, newGameRequested, introDone, tutorialDone, setBusy, win, TUTORIAL } from '../public/game.js';

const D = { totalSeconds: 90, endSeconds: 8, idleTimeoutSeconds: 30, deadzone: 0.15, tutorial: false };
const run = (g, secs, inp, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) g = step(g, dt, inp); return g; };
const calibrating = (s) => ({ ...start(newGame({ ...D, ...s })), phase: 'calibrate' });
const playing = (s) => calibrated(calibrating(s));
const still = { speed: 0, paused: false };
const fast = { speed: 1, paused: false };

test('intro waits for the intro video, then calibrate', () => {
  let g = run(start(newGame(D)), 30, still);
  assert.equal(g.phase, 'intro');
  assert.equal(introDone(g).phase, 'calibrate');
  assert.equal(introDone(newGame(D)).phase, 'idle');
});
test('countdown runs in play, pauses while busy', () => {
  let g = run(playing(), 10, still);
  assert.ok(Math.abs(g.timeLeft - 80) < 0.2);
  g = run(setBusy(g, true), 10, still);
  assert.ok(Math.abs(g.timeLeft - 80) < 0.2);
  g = run(setBusy(g, false), 10, still);
  assert.ok(Math.abs(g.timeLeft - 70) < 0.3);
});
test('totalSeconds 0 means no countdown', () => {
  const g = run(playing({ totalSeconds: 0 }), 600, still);
  assert.equal(g.phase, 'play');
});
test('timer runs out → timeout → idle after endSeconds', () => {
  let g = run({ ...playing(), timeLeft: 0.3 }, 0.5, still);
  assert.equal(g.phase, 'timeout');
  g = run(g, D.endSeconds + 0.2, still);
  assert.equal(g.phase, 'idle');
});
test('win from play gives won, then idle after idleTimeoutSeconds; no-op elsewhere', () => {
  let g = win(playing());
  assert.equal(g.phase, 'won');
  assert.equal(win(newGame(D)).phase, 'idle');
  g = run(g, D.idleTimeoutSeconds + 0.2, still);
  assert.equal(g.phase, 'idle');
});
test('step without input does not crash; paused does not advance', () => {
  const g = playing();
  assert.equal(step(g, 0.1).phase, 'play');
  assert.deepEqual(step(g, 1, { speed: 1, paused: true }), g);
});
test('newGameRequested -> idle; toggleLight flips', () => {
  const g = playing();
  assert.equal(newGameRequested(g).phase, 'idle');
  assert.equal(toggleLight(g).light, false);
});
test('with the tutorial on, the light starts the tutorial; the clock waits for play', () => {
  let g = calibrated(calibrating({ tutorial: true }));
  assert.equal(g.phase, 'tutorial');
  const before = g.timeLeft;
  g = run(g, 30, fast);
  assert.equal(g.phase, 'tutorial');
  assert.equal(g.timeLeft, before);
  g = tutorialDone(g);
  assert.equal(g.phase, 'play');
  assert.equal(tutorialDone(playing()).phase, 'play');
});
test('tutorial steps: turn, walk forward, info, then play', () => {
  let g = calibrated(calibrating({ tutorial: true }));
  const turning = { speed: 0, turn: 90 }, ahead = { speed: 1, forward: 1 }, back = { speed: 1, forward: -1 };
  g = run(g, 5, ahead);
  assert.equal(g.tut.step, 1);
  g = run(g, 0.8, turning);
  assert.equal(g.tut.step, 2);
  g = run(g, 1.2, { speed: 0.1, forward: 0.1 });
  assert.equal(g.tut.step, 2, 'inside the deadzone');
  g = run(g, 3, back);
  assert.equal(g.tut.step, 2);
  g = run(g, TUTORIAL.walkSeconds + 0.1, ahead);
  assert.equal(g.tut.step, 3);
  g = run(g, TUTORIAL.infoSeconds + 0.2, still);
  assert.equal(g.phase, 'play');
});
test('the tutorial pauses while the phone is gone', () => {
  const g = calibrated(calibrating({ tutorial: true }));
  assert.equal(run(g, 5, { speed: 0, turn: 90, paused: true }).tut.step, 1);
});
test('no tutorial setting at all still gets the tutorial', () => {
  const { tutorial, ...old } = D;
  assert.equal(calibrated({ ...start(newGame(old)), phase: 'calibrate' }).phase, 'tutorial');
});
