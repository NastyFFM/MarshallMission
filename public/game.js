// Pure game state machine. No DOM, no imports; settings are passed in.
export function newGame(settings) {
  return { phase: 'idle', timeLeft: settings.totalSeconds, noise: 0, gifts: Array(settings.giftCount).fill(false),
    light: false, phaseTime: 0, hint: null, sinceGifts: 0, called: false, settings };
}
const go = (g, phase, extra = {}) => ({ ...g, ...extra, phase, phaseTime: 0 });

export const start = (g) => go(g, 'intro', { timeLeft: g.settings.totalSeconds, noise: 0, light: false, hint: null,
  sinceGifts: 0, called: false, gifts: Array(g.settings.giftCount).fill(false) });
// Santa's phone call, callAfterSeconds after the last gift is down: the game freezes in 'call' until the player hangs up
export const hangUp = (g) => (g.phase === 'call' ? go(g, 'play') : g);
export const introDone = (g) => (g.phase === 'intro' ? go(g, 'calibrate') : g); // the TV calls this when the intro video ends
// Light on: a short tutorial first; time, noise and the call wait for 'play'.
// Step 1: turn (by aiming at the screen edge), step 2: walk forward and back, step 3: a few seconds explaining
// that glowing things are the ones to click. On unless switched off (older servers don't send the setting).
export const TUTORIAL = { turnDeg: 60, forwardM: 0.75, backM: 0.5, infoSeconds: 5 };
export const calibrated = (g) => (g.phase !== 'calibrate' ? { ...g, gifts: [...g.gifts] }
  : g.settings.tutorial !== false ? go(g, 'tutorial', { light: true, tut: { step: 1, turned: 0, ahead: 0, back: 0, info: 0 } })
  : go(g, 'play', { light: true }));
export const tutorialDone = (g) => (g.phase === 'tutorial' ? go(g, 'play') : g); // skip
export const toggleLight = (g) => ({ ...g, gifts: [...g.gifts], light: !g.light });
export const newGameRequested = (g) => go(g, 'idle', { gifts: [...g.gifts] });

// turn: how fast the view is turning (deg/s); forward: slider direction (+ ahead, − back). Only the tutorial uses them.
export function step(g, dt, { speed = 0, paused = false, turn = 0, forward = 0 } = {}) {
  g = { ...g, gifts: [...g.gifts] };
  if (paused) return g;
  const s = g.settings;
  g.phaseTime += dt;
  const moving = speed > s.deadzone;
  switch (g.phase) {
    case 'tutorial': {
      const t = (g.tut = { ...g.tut });
      if (t.step === 1 && (t.turned += Math.abs(turn) * dt) >= TUTORIAL.turnDeg) t.step = 2;
      else if (t.step === 2) {
        const m = moving ? speed * s.walkSpeed * dt : 0;
        if (forward > 0) t.ahead += m; else if (forward < 0) t.back += m;
        if (t.ahead >= TUTORIAL.forwardM && t.back >= TUTORIAL.backM) t.step = 3;
      }
      else if (t.step === 3 && (t.info += dt) >= TUTORIAL.infoSeconds) return go(g, 'play');
      return g;
    }
    case 'play':
    case 'warning':
    case 'rescued': {
      g.timeLeft -= dt;
      if (g.timeLeft <= 0) return go(g, 'timeout', { timeLeft: 0 });
      if (g.phase === 'rescued') return g.phaseTime >= s.rescueSeconds ? go(g, 'play') : g;
      if (g.phase === 'play') {
        if (g.gifts.every(Boolean)) g.sinceGifts += dt;
        if (!g.called && s.callAfterSeconds > 0 && g.sinceGifts >= s.callAfterSeconds) return go(g, 'call', { called: true });
        g.noise = Math.max(0, g.noise + (moving ? speed * s.noiseRise : 0) * dt - s.noiseFall * dt);
        return g.noise >= s.noiseThreshold ? go(g, 'warning') : g;
      }
      if (g.phaseTime < s.reactSeconds) return g;
      return !moving && !g.light
        ? go(g, 'rescued', { timeLeft: g.timeLeft - s.penaltySeconds, noise: 0 })
        : go(g, 'caught');
    }
    case 'caught':
    case 'timeout': return g.phaseTime >= s.endSeconds ? go(g, 'idle') : g;
    case 'won': return g.phaseTime >= s.idleTimeoutSeconds ? go(g, 'idle') : g;
    default: return g;
  }
}

export function click(g, target) {
  g = { ...g, gifts: [...g.gifts] };
  if (g.phase !== 'play' || !g.light || !target) return g;
  if (target.type === 'marker') {
    const i = target.index;
    if (Number.isInteger(i) && i >= 0 && i < g.gifts.length) { g.gifts[i] = true; g.hint = null; }
  }
  else if (target.type === 'fireplace') return g.gifts.every(Boolean) ? go(g, 'won', { hint: null }) : { ...g, hint: 'gifts' };
  return g;
}
