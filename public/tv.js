import { newGame, start, introDone, calibrated, toggleLight, newGameRequested, step, click, hangUp } from './game.js';
import { aimToScreen, turnRate } from './aim.js';
import { createScene } from './scene.js';
import { play, soundBlocked, setMuted, createIdleLoop } from './video.js';

const $ = (id) => document.getElementById(id);
const ACTIVE = new Set(['play', 'warning', 'rescued']);
const DARK = new Set(['idle', 'intro', 'calibrate']);
const KEY = 'santa.tv.session';
const SMOOTH = 0.5; // per 60 fps frame
const CALL_DIM = 0.75; // how dark the frozen scene gets during Santa's call
const DEV = new URLSearchParams(location.search).has('dev');
const clamp1 = (v) => Math.max(-1, Math.min(1, v));

let ws, replaced = false, phone = false, settings = null, g = null, scene = null;
let lastInputAt = 0, input = { yaw: 0, pitch: 0, jx: 0, jy: 0 }, calib = { yaw: 0, pitch: 0 };
const aim = { x: 0, y: 0 };
let sessionId = '', publicUrl = location.origin, qrUntil = 0, sentState = '', lastPhase = null, wonSent = false;
let version = '', reloadPending = false;
try { sessionId = localStorage.getItem(KEY) || ''; } catch {}

// the room as arranged in the editor; the number of gift spots there is the number of gifts to place
let layout = null;
while (!layout) {
  layout = await fetch('/api/layout').then((r) => r.json()).catch(() => null);
  if (!layout) await new Promise((r) => setTimeout(r, 2000));
}
const gameSettings = () => ({ ...settings, giftCount: layout.gifts.length });
let hot = null; // clickable thing under the cursor and within reach

const idleLoop = createIdleLoop($('idleA'), $('idleB'));
const introVid = $('introVid');
let sceneFadeFrom = 0; // timestamp when the black → 3D fade started
function endIntro() {
  introVid.pause();
  introVid.hidden = true;
  if (g?.phase !== 'intro') return;
  g = introDone(g);
  sceneFadeFrom = performance.now();
}
introVid.addEventListener('ended', endIntro);
introVid.addEventListener('error', endIntro); // missing/broken file: go straight to the living room

// End: Santa waits on the roof and texts the player. Afterwards the idle loop runs blurred and dark
// behind "Check your phone" until the game goes back to idle.
const endVid = $('endVid');
let endDone = false;
function finishEnd() {
  endDone = true;
  endVid.pause();
  endVid.hidden = true;
  $('idle').classList.add('dim');
  idleLoop.start();
}
endVid.addEventListener('ended', finishEnd);
endVid.addEventListener('error', () => { if (g?.phase === 'won') finishEnd(); });
function startEnd() {
  endDone = false;
  endVid.currentTime = 0;
  endVid.hidden = false;
  if (endVid.error) finishEnd();
  else play(endVid);
}
const ownPhones = () => settings?.deviceMode !== 'provided';

$('fullscreen').addEventListener('click', (e) => {
  e.currentTarget.blur(); // keep Enter/Space for the ?dev keyboard
  const el = document.documentElement;
  const p = document.fullscreenElement || document.webkitFullscreenElement
    ? (document.exitFullscreen || document.webkitExitFullscreen).call(document)
    : (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  p?.catch?.(() => {}); // refused (e.g. embedded views) → just stay windowed
});

fetch('/api/info').then((r) => r.json()).then((i) => { publicUrl = i.publicUrl || publicUrl; drawQr(); }).catch(() => {});

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws?role=tv&s=${encodeURIComponent(sessionId)}`);
  ws.onmessage = (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    handle(m);
  };
  ws.onclose = () => { phone = false; input.jx = input.jy = 0; if (!replaced) setTimeout(connect, 1000); };
}
const send = (m) => ws?.readyState === WebSocket.OPEN && (ws.send(JSON.stringify(m)), true);

function drawQr() {
  if (!sessionId || typeof qrcode === 'undefined') return;
  const url = `${publicUrl}/control?s=${encodeURIComponent(sessionId)}`;
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('qrCode').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2 });
  $('qrUrl').textContent = url;
}

function handle(m) {
  if (!m || typeof m !== 'object') return;
  switch (m.t) {
    case 'session':
      sessionId = m.id;
      try { localStorage.setItem(KEY, m.id); } catch {}
      sentState = '';
      drawQr();
      break;
    case 'settings':
      settings = m.settings;
      setMuted(!!settings.muted);
      if (!g) { g = newGame(gameSettings()); scene = createScene($('scene'), settings, layout); }
      else scene.setLighting(settings); // light applies live for tuning; the rest from the next game
      break;
    case 'phone':
      phone = !!m.connected;
      if (m.newPlayer && g && g.phase !== 'idle') g = newGameRequested(g); // someone else scanned: start over for them
      if (!phone) input.jx = input.jy = 0;
      sentState = '';
      break;
    case 'replaced': replaced = true; break;
    case 'layout': reloadPending = true; break; // saved in the editor: pick up the new room once idle
    case 'version': // the front-end changed on the server: reload, but only when nobody is playing (see frame)
      if (!version) version = m.v;
      else if (m.v !== version) reloadPending = true;
      break;
    case 'input':
      lastInputAt = performance.now();
      if ([m.yaw, m.pitch, m.jx, m.jy].every(Number.isFinite)) input = { yaw: m.yaw, pitch: m.pitch, jx: clamp1(m.jx), jy: clamp1(m.jy) };
      break;
    case 'btn': if (g) button(m.name); break;
  }
}

let callAnswered = false;
function button(name) {
  // during Santa's call the game is frozen: only the call buttons, a reset and the QR work
  if (g.phase === 'call' && !['answer', 'hangUp', 'newGame', 'showQr'].includes(name)) return;
  if (name === 'answer') callAnswered = true;
  else if (name === 'hangUp') g = hangUp(g);
  else if (name === 'start') {
    g = start(newGame(gameSettings()));
    scene.setSettings(settings);
    scene.resetPlayer();
    introVid.currentTime = 0;
    introVid.hidden = false;
    if (introVid.error) endIntro();
    else play(introVid);
  } else if (name === 'light') {
    if (g.phase === 'calibrate') { recalibrate(); g = calibrated(g); } else g = toggleLight(g);
  } else if (name === 'click') g = click(g, scene.pick());
  else if (name === 'recalibrate') recalibrate();
  else if (name === 'newGame') g = newGameRequested(g);
  else if (name === 'showQr') qrUntil = performance.now() + 10_000;
}
function recalibrate() {
  calib = { yaw: input.yaw, pitch: input.pitch };
  aim.x = aim.y = 0;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (g) {
    if (keys.size) keyboardInput(dt);
    const s = g.settings, live = ACTIVE.has(g.phase) && phone;
    const raw = aimToScreen(input, calib, s), a = g.phase === 'call' ? 0 : 1 - Math.pow(1 - SMOOTH, dt * 60); // call: light frozen
    aim.x += (raw.x - aim.x) * a;
    aim.y += (raw.y - aim.y) * a;
    if (performance.now() - lastInputAt > 300) input.jx = input.jy = 0;
    let { jx, jy } = input;
    if (Math.hypot(jx, jy) < s.deadzone) jx = jy = 0;
    if (live) scene.move(dt, s.controlMode === 'edge' ? jx : 0, jy, turnRate(s.controlMode, aim.x, jx, s));
    g = step(g, dt, { speed: live ? Math.min(1, Math.hypot(jx, jy)) : 0, paused: ACTIVE.has(g.phase) && !phone });
    sync();
    videos(now);
    const covered = g.phase === 'idle' || g.phase === 'intro' || g.phase === 'won';
    if (!covered) scene.render(); // a fullscreen video covers the scene otherwise
  }
  overlays(now);
  if (reloadPending && (!g || g.phase === 'idle')) return location.reload();
  requestAnimationFrame(frame);
}

function sync() {
  if (g.phase !== lastPhase) {
    $('idle').classList.remove('dim'); // after the end screen the already running loop just gets sharp again
    if (g.phase === 'idle') { scene.resetPlayer(); idleLoop.start(); } else idleLoop.stop();
    if (g.phase !== 'intro' && !introVid.hidden) { introVid.pause(); introVid.hidden = true; }
    if (g.phase === 'won') startEnd();
    else if (!endVid.hidden) { endVid.pause(); endVid.hidden = true; }
    wonSent = false;
    if (g.phase === 'call') callAnswered = false;
    scene.showFamily(g.phase === 'rescued');
    lastPhase = g.phase;
  }
  scene.setAim(aim.x, aim.y);
  scene.setLight(g.light && !DARK.has(g.phase));
  g.gifts.forEach((placed, i) => placed && scene.placeGift(i));
  // the voucher goes to the phone when Santa sends his text in the end video (or when the video is over)
  const messageDue = endDone || endVid.currentTime >= settings.endMessageAtSeconds;
  if (g.phase === 'won' && !wonSent && messageDue && send({ t: 'won' })) wonSent = true;
  // highlight what can be clicked: open gift spots, then the fireplace; `hot` = under the cursor and close enough
  const allPlaced = g.gifts.every(Boolean), active = ACTIVE.has(g.phase);
  hot = g.phase === 'play' && g.light ? scene.pick() : null;
  if (hot && (hot.type === 'marker' ? g.gifts[hot.index] : !allPlaced)) hot = null; // only things that do something
  scene.setGlow({ spots: g.gifts.map((placed) => active && !placed), fireplace: active && allPlaced, hot });
  const key = JSON.stringify([g.phase, g.light, g.gifts, g.hint, !!hot]);
  if (key !== sentState && send({ t: 'state', phase: g.phase, light: g.light, gifts: g.gifts, hint: g.hint, hot: !!hot })) sentState = key;
}

// Idle loop crossfade; intro: picture fades to black in its last seconds (sound keeps playing), then black → 3D.
function videos(now) {
  const s = settings; // live values, so the fades can be tuned from the admin page without a new game
  if (g.phase === 'idle' || (g.phase === 'won' && endDone)) idleLoop.tick(s.idleCrossfadeSeconds);
  let black = 0;
  if (g.phase === 'intro') {
    const left = introVid.duration - introVid.currentTime;
    black = s.introVideoFadeSeconds > 0 && left >= 0 ? 1 - left / s.introVideoFadeSeconds : 0;
  } else if (sceneFadeFrom) {
    black = s.introSceneFadeSeconds > 0 ? 1 - (now - sceneFadeFrom) / 1000 / s.introSceneFadeSeconds : 0;
    if (black <= 0) sceneFadeFrom = 0;
  }
  if (g.phase === 'call') black = Math.max(black, Math.min(CALL_DIM, g.phaseTime / 0.4 * CALL_DIM)); // quick dim in
  const v = String(Math.max(0, Math.min(1, black)));
  if ($('black').style.opacity !== v) $('black').style.opacity = v;
}

const text = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
const show = (id, on) => { const el = $(id); if (el.hidden === on) el.hidden = !on; };

function overlays(now) {
  const phase = g?.phase ?? 'idle';
  const allPlaced = g?.gifts.every(Boolean);
  const [msg, sub] = {
    idle: ['', !phone ? 'Scanne den QR-Code mit dem Handy.' // the idle video carries the pitch
      : ownPhones() ? 'Scanne den QR-Code – oder drück START auf deinem Handy.' : 'Drück START auf dem Handy.'],
    intro: ['', ''],
    calibrate: ['', 'Zeig mit dem Handy aufs Kreuz und schalte die Taschenlampe ein'],
    play: ['', hot ? (hot.type === 'fireplace' ? '🔥 Drück KLICK – ab durch den Kamin!' : '🎁 Drück KLICK – Geschenk ablegen!')
      : g?.hint === 'gifts' ? 'Erst alle Geschenke ablegen!'
      : allPlaced ? 'Alle Geschenke liegen! Zurück zum leuchtenden Kamin: anleuchten und KLICK drücken.'
      : 'Psst, alle schlafen! Leuchte die goldenen Markierungen am Baum an und drück KLICK.'],
    warning: ['*knarz* …', ''],
    rescued: ['Ist da jemand? … Hab mich wohl getäuscht.', ''],
    caught: ['Erwischt! Alle sind wach.', ''],
    timeout: ['Zeit abgelaufen!', ''],
    won: endDone ? ['Check your phone!', 'Santa has sent you a message.'] : ['', ''],
    call: callAnswered ? ['Santa ist dran …', 'Auflegen, um weiterzuspielen']
      : ['Santa ruft an!', 'Geh ran – und leg danach auf, um weiterzuspielen'],
  }[phase];
  text('msg', msg);
  text('sub', sub);
  document.body.classList.toggle('warning', phase === 'warning');
  show('cross', phase === 'calibrate');
  // aim cursor: always on while playing; big and red with "KLICK!" when something clickable is under it
  const aimOn = ACTIVE.has(phase);
  show('reticle', aimOn);
  if (aimOn) {
    $('reticle').style.transform = `translate(${(aim.x + 1) / 2 * innerWidth}px, ${(1 - aim.y) / 2 * innerHeight}px)`;
    $('reticle').classList.toggle('hot', !!hot);
  }
  const hud = ACTIVE.has(phase) || phase === 'call'; // frozen HUD stays visible during the call
  show('hud', hud);
  if (hud) {
    const level = Math.min(1, g.noise / g.settings.noiseThreshold);
    const label = level < 0.4 ? 'LOW' : level < 0.75 ? 'MID' : 'HIGH';
    text('time', `${Math.max(0, Math.ceil(g.timeLeft))} s`);
    text('noiseLabel', label);
    $('noise').className = label;
    $('noiseFill').style.width = `${level * 100}%`;
  }
  const status = replaced ? 'Diese TV-Seite ist jetzt in einem anderen Fenster aktiv.' : !phone && phase !== 'idle' ? 'Handy getrennt' : '';
  text('status', status);
  show('status', !!status);
  // own phones: the QR is always up on idle (and on the end screen) so the next player can scan right away
  const qrFree = phase === 'idle' || (phase === 'won' && endDone);
  show('qr', !replaced && !!sessionId && ((qrFree && (ownPhones() || !phone)) || now < qrUntil));
  show('soundHint', soundBlocked());
}

// ponytail: dev aid. Fakes the phone from the console (santa.send({t:'btn',name:'start'})), or with /?dev the keyboard:
// WASD = joystick, arrows = aim, Space = KLICK, L = light, Enter = start, N = newGame, R = recalibrate, Q = showQr.
window.santa = { send: handle, get game() { return g; }, set game(v) { g = v; }, get scene() { return scene; } };
const keys = new Set(), BTN = { ' ': 'click', l: 'light', Enter: 'start', n: 'newGame', r: 'recalibrate', q: 'showQr', a: 'answer', h: 'hangUp' };
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
if (DEV) addEventListener('keydown', (e) => {
  if (!phone) handle({ t: 'phone', connected: true });
  const k = keyName(e);
  if (!e.repeat && BTN[k]) handle({ t: 'btn', name: BTN[k] });
  keys.add(k);
});
if (DEV) addEventListener('keyup', (e) => { keys.delete(keyName(e)); keyboardInput(0); });
if (DEV) addEventListener('blur', () => { if (keys.size) { keys.clear(); keyboardInput(0); } });
function keyboardInput(dt) {
  const k = (name) => (keys.has(name) ? 1 : 0);
  handle({ t: 'input', yaw: input.yaw + (k('ArrowLeft') - k('ArrowRight')) * 40 * dt,
    pitch: input.pitch + (k('ArrowUp') - k('ArrowDown')) * 40 * dt, jx: k('d') - k('a'), jy: k('s') - k('w') });
}

connect();
requestAnimationFrame(frame);
