// Pure game state machine. No DOM, no imports; settings are passed in.
export function newGame(settings) {
  return { phase: 'idle', timeLeft: settings.totalSeconds, light: false, phaseTime: 0, busy: false, settings };
}
const go = (g, phase, extra = {}) => ({ ...g, ...extra, phase, phaseTime: 0 });

export const start = (g) => go(g, 'intro', { timeLeft: g.settings.totalSeconds, light: false, busy: false });
export const introDone = (g) => (g.phase === 'intro' ? go(g, 'calibrate') : g); // the TV calls this when the intro video ends
// Light on: a short tutorial first; the countdown waits for 'play'. On unless switched off.
export const TUTORIAL = { turnDeg: 60, walkSeconds: 1, infoSeconds: 5 };
export const calibrated = (g) => (g.phase !== 'calibrate' ? { ...g }
  : g.settings.tutorial !== false ? go(g, 'tutorial', { light: true, tut: { step: 1, turned: 0, ahead: 0, info: 0 } })
  : go(g, 'play', { light: true }));
export const tutorialDone = (g) => (g.phase === 'tutorial' ? go(g, 'play') : g); // skip
export const toggleLight = (g) => ({ ...g, light: !g.light });
export const newGameRequested = (g) => go(g, 'idle', { busy: false });
export const setBusy = (g, busy) => ({ ...g, busy: !!busy }); // an action sequence is running: countdown pauses
export const win = (g) => (g.phase === 'play' ? go(g, 'won', { busy: false }) : g);

// turn: view turn speed (deg/s); forward: slider direction. Only the tutorial uses them.
export function step(g, dt, { speed = 0, paused = false, turn = 0, forward = 0 } = {}) {
  g = { ...g };
  if (paused) return g;
  const s = g.settings;
  g.phaseTime += dt;
  const moving = speed > s.deadzone;
  switch (g.phase) {
    case 'tutorial': {
      const t = (g.tut = { ...g.tut });
      if (t.step === 1 && (t.turned += Math.abs(turn) * dt) >= TUTORIAL.turnDeg) t.step = 2;
      else if (t.step === 2 && (t.ahead = moving && forward > 0 ? t.ahead + dt : 0) >= TUTORIAL.walkSeconds) t.step = 3;
      else if (t.step === 3 && (t.info += dt) >= TUTORIAL.infoSeconds) return go(g, 'play');
      return g;
    }
    case 'play':
      if (g.busy || !(s.totalSeconds > 0)) return g;
      g.timeLeft -= dt;
      return g.timeLeft <= 0 ? go(g, 'timeout', { timeLeft: 0 }) : g;
    case 'timeout': return g.phaseTime >= s.endSeconds ? go(g, 'idle') : g;
    case 'won': return g.phaseTime >= s.idleTimeoutSeconds ? go(g, 'idle') : g;
    default: return g;
  }
}
