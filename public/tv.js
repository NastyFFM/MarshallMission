import { newGame, start, introDone, calibrated, toggleLight, newGameRequested, step, click, hangUp } from './game.js';
import { aimToScreen, turnRate } from './aim.js';
import { createScene } from './scene.js';
import { play, soundBlocked, setMuted, createIdleLoop } from './video.js';
import { useAssetUrls, assetPath } from './world.js';
import { preload } from './preload.js';

const $ = (id) => document.getElementById(id);
const ACTIVE = new Set(['tutorial', 'play', 'warning', 'rescued']);
let deliveredAt = 0; // when the last gift was placed (0 = not yet)
// short praise in the middle of the screen: tutorial steps done, all gifts delivered
let cheer = null, lastTutStep = 0; // cheer = { big, sub, from, ms }
const cheerFor = (big, sub, ms) => { cheer = { big, sub, from: performance.now(), ms }; };
const TUT_CHEERS = { 2: ['👍 Great turn!', 'You’ve got the hang of looking around.'], 3: ['🚶 Nicely done!', 'Now you can walk through the house.'] };
const PLAYING = new Set(['play', 'warning', 'rescued']);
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

// Preload every video and model before anything starts, so playback never waits on the network
const videoEls = [...document.querySelectorAll('video[data-file]')];
const files = [...new Set([...videoEls.map((v) => v.dataset.file), ...Object.keys(layout.models), ...layout.gifts.map((g) => g.model).filter(Boolean)])].map(assetPath);
const assetUrl = await preload(files, (f) => {
  $('loaderBar').style.width = `${Math.round(f * 100)}%`;
  $('loaderPct').textContent = `Loading … ${Math.round(f * 100)}%`;
});
for (const v of videoEls) v.src = assetUrl(assetPath(v.dataset.file));
useAssetUrls(assetUrl);
$('loader').hidden = true;
let hot = null; // clickable thing under the cursor and within reach

const idleLoop = createIdleLoop($('idleA'), $('idleB'));
const introVid = $('introVid');
let sceneFadeFrom = 0; // timestamp when the black → 3D fade started
// Between idle and the intro video: the idle loop fades to black, a short "get ready" text, then the video.
const PRE_FADE = 1, PRE_TEXT = 2; // seconds
let preIntroFrom = 0; // timestamp when START was pressed; 0 = not in the pre-intro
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
// fireplace clicked: the 3D scene fades to black (1 s), then the end video fades in from black (1 s)
const END_FADE = 1; // seconds
let endFadeFrom = 0, endStarted = false;
function finishEnd() {
  endDone = true;
  endVid.pause();
  endVid.hidden = true;
  $('idle').classList.add('dim');
  idleLoop.start();
}
endVid.addEventListener('ended', finishEnd);
endVid.addEventListener('error', () => { if (g?.phase === 'won' && endStarted) finishEnd(); });
function startEnd() {
  endDone = false;
  endVid.currentTime = 0;
  endVid.hidden = false;
  if (endVid.error) finishEnd();
  else play(endVid);
}
const ownPhones = () => settings?.deviceMode !== 'provided';

const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
// a kiosk browser (e.g. chrome --kiosk) fills the screen without the Fullscreen API reporting it
const fillsScreen = () => isFullscreen() || (innerWidth >= screen.availWidth && innerHeight >= screen.availHeight);
const canFullscreen = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
function toggleFullscreen(e) {
  e.currentTarget.blur(); // keep Enter/Space for the ?dev keyboard
  const el = document.documentElement;
  const p = isFullscreen()
    ? (document.exitFullscreen || document.webkitExitFullscreen).call(document)
    : (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  p?.catch?.(() => {}); // refused (e.g. embedded views) → just stay windowed
}
$('fullscreen').addEventListener('click', toggleFullscreen);

// sound toggle on this TV (remembered per browser); the admin's "Ton aus (TV)" mutes on top of it
let tvMuted = false;
try { tvMuted = localStorage.getItem('santa.tv.muted') === '1'; } catch {}
// where the films' sound plays: the admin setting, unless this TV's toggle chose otherwise (remembered per browser)
let audioOut = null;
try { audioOut = localStorage.getItem('santa.tv.audioOut'); } catch {}
const phoneAudio = () => (audioOut ?? settings?.audioOutput) === 'phone';
function applyMute() {
  setMuted(tvMuted || !!settings?.muted || phoneAudio()); // phone audio: the films' sound plays on the phone instead
  $('audioOut').classList.toggle('on', phoneAudio());
  $('audioOut').title = $('audioOut').ariaLabel = phoneAudio() ? 'Sound on the TV' : 'Sound on the phone';
  $('mute').classList.toggle('muted', tvMuted);
  $('mute').title = $('mute').ariaLabel = tvMuted ? 'Sound on' : 'Sound off';
}
$('audioOut').addEventListener('click', (e) => {
  e.currentTarget.blur();
  audioOut = phoneAudio() ? 'tv' : 'phone';
  try { localStorage.setItem('santa.tv.audioOut', audioOut); } catch {}
  applyMute();
});
$('mute').addEventListener('click', (e) => {
  e.currentTarget.blur(); // keep Enter/Space for the ?dev keyboard
  tvMuted = !tvMuted;
  try { localStorage.setItem('santa.tv.muted', tvMuted ? '1' : '0'); } catch {}
  applyMute();
});
applyMute();
// the bubble goes fullscreen (never back out); the click itself also unlocks the sound (see video.js)
$('fsHint').addEventListener('click', (e) => { if (!isFullscreen()) toggleFullscreen(e); else e.currentTarget.blur(); });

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
      applyMute();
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
    preIntroFrom = performance.now(); // the video itself starts after the fade and the text (see videos())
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
    const turn = turnRate(s.controlMode, aim.x, jx, s);
    if (live) scene.move(dt, s.controlMode === 'edge' ? jx : 0, jy, turn);
    g = step(g, dt, { speed: live ? Math.min(1, Math.hypot(jx, jy)) : 0, turn: live ? turn : 0, forward: live ? -jy : 0, paused: ACTIVE.has(g.phase) && !phone });
    sync();
    videos(now);
    const covered = g.phase === 'idle' || g.phase === 'intro' || (g.phase === 'won' && endStarted);
    if (!covered) scene.render(); // a fullscreen video covers the scene otherwise
  }
  overlays(now);
  if (reloadPending && (!g || g.phase === 'idle')) return location.reload();
  requestAnimationFrame(frame);
}

function sync() {
  if (g.phase !== lastPhase) {
    $('idle').classList.remove('dim'); // after the end screen the already running loop just gets sharp again
    if (g.phase !== 'intro') preIntroFrom = 0;
    if (g.phase === 'idle') { scene.resetPlayer(); idleLoop.start(); }
    else if (!preIntroFrom) idleLoop.stop(); // during the pre-intro the idle loop keeps running while it fades out
    if (g.phase !== 'intro' && !introVid.hidden) { introVid.pause(); introVid.hidden = true; }
    if (g.phase === 'won') { endFadeFrom = performance.now(); endStarted = endDone = false; } // video starts in videos()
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
  const messageDue = endStarted && (endDone || endVid.currentTime >= settings.endMessageAtSeconds);
  if (g.phase === 'won' && !wonSent && messageDue && send({ t: 'won' })) wonSent = true;
  // game over and the phone is gone (display off, page closed): straight back to idle for the next player.
  // The server keeps the win, so that phone still gets its voucher when it comes back.
  if (g.phase === 'won' && wonSent && !phone) g = newGameRequested(g);
  // highlight what can be clicked: open gift spots, then the fireplace; `hot` = under the cursor and close enough
  // gift spots blink from the tutorial's last step on, the fireplace once all gifts are down
  const allPlaced = g.gifts.every(Boolean), playing = PLAYING.has(g.phase);
  const spotsOn = playing || (g.phase === 'tutorial' && g.tut.step === 3); // glow starts while step 3 explains it
  hot = g.phase === 'play' && g.light ? scene.pick() : null;
  if (hot && (hot.type === 'marker' ? g.gifts[hot.index] : !allPlaced)) hot = null; // only things that do something
  scene.setGlow({ spots: g.gifts.map((placed) => spotsOn && !placed), delivered: g.gifts.map((placed) => spotsOn && placed),
    fireplace: playing && allPlaced, hot });
  // last gift down: big congratulations, the lights fly up one after another
  if (!allPlaced) deliveredAt = 0;
  else if (playing && !deliveredAt) { deliveredAt = performance.now(); scene.flyAway(); cheerFor('🎁 All gifts delivered!', 'Great job, Santa’s little helper!', 3500); }
  const tutStep = g.phase === 'tutorial' ? g.tut.step : 0;
  if (tutStep > lastTutStep && TUT_CHEERS[tutStep]) cheerFor(...TUT_CHEERS[tutStep], 2000);
  lastTutStep = tutStep;
  const key = JSON.stringify([g.phase, g.light, g.gifts, g.hint, !!hot, phoneAudio()]);
  if (key !== sentState && send({ t: 'state', phase: g.phase, light: g.light, gifts: g.gifts, hint: g.hint, hot: !!hot, phoneAudio: phoneAudio() })) sentState = key;
}

// Phone audio mode: tell the phone which film runs and where, so it plays the matching <Film>.m4a in sync.
// Sent on every change and once a second while a film plays (also catches a phone that joins mid-film).
let avKey = '', avSentAt = 0;
function syncPhoneAudio(now) {
  const el = !phoneAudio() ? null : !introVid.hidden ? introVid : !endVid.hidden ? endVid : idleLoop.current();
  const playing = !!el && !el.paused && !el.ended;
  const file = playing ? el.dataset.file.replace(/\.\w+$/, '') : null;
  const key = `${file}`;
  if (key === avKey && (!playing || now - avSentAt < 1000)) return;
  if (send({ t: 'av', file, time: playing ? el.currentTime : 0 })) { avKey = key; avSentAt = now; }
}

// Idle loop crossfade; intro: picture fades to black in its last seconds (sound keeps playing), then black → 3D.
function videos(now) {
  const s = settings; // live values, so the fades can be tuned from the admin page without a new game
  if (g.phase === 'idle' || (g.phase === 'won' && endDone)) idleLoop.tick(s.idleCrossfadeSeconds);
  let black = 0;
  if (g.phase === 'intro' && preIntroFrom) {
    const t = (now - preIntroFrom) / 1000;
    black = Math.min(1, t / PRE_FADE);
    for (const v of [$('idleA'), $('idleB')]) v.volume = Math.min(v.volume, Math.max(0, 1 - black)); // sound fades too
    if (t >= PRE_FADE) idleLoop.stop();
    if (t >= PRE_FADE + PRE_TEXT) {
      preIntroFrom = 0;
      introVid.hidden = false;
      if (introVid.error) endIntro();
      else play(introVid);
    }
  } else if (g.phase === 'intro') {
    const left = introVid.duration - introVid.currentTime;
    black = s.introVideoFadeSeconds > 0 && left >= 0 ? 1 - left / s.introVideoFadeSeconds : 0;
  } else if (sceneFadeFrom) {
    black = s.introSceneFadeSeconds > 0 ? 1 - (now - sceneFadeFrom) / 1000 / s.introSceneFadeSeconds : 0;
    if (black <= 0) sceneFadeFrom = 0;
  }
  if (g.phase === 'call') black = Math.max(black, Math.min(CALL_DIM, g.phaseTime / 0.4 * CALL_DIM)); // quick dim in
  if (g.phase === 'won' && endFadeFrom) {
    const t = (now - endFadeFrom) / 1000;
    if (t >= END_FADE && !endStarted) { endStarted = true; startEnd(); }
    black = t < END_FADE ? t / END_FADE : Math.max(0, 1 - (t - END_FADE) / END_FADE);
    if (t >= 2 * END_FADE) endFadeFrom = 0;
  }
  syncPhoneAudio(now);
  const v = String(Math.max(0, Math.min(1, black)));
  if ($('black').style.opacity !== v) $('black').style.opacity = v;
}

const text = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };
const show = (id, on) => { const el = $(id); if (el.hidden === on) el.hidden = !on; };

function overlays(now) {
  const phase = g?.phase ?? 'idle';
  const allPlaced = g?.gifts.every(Boolean);
  const [msg, sub] = {
    idle: ['', !phone ? 'Scan the QR code with your phone.' // the idle video carries the pitch
      : ownPhones() ? 'Scan the QR code – or press START on your phone.' : 'Press START on the phone.'],
    intro: preIntroFrom && now - preIntroFrom >= PRE_FADE * 1000 ? ['Get ready, Santa’s little helper!', 'Your mission starts now 🎅'] : ['', ''],
    calibrate: ['', 'Point your phone at the cross and switch on the flashlight'],
    tutorial: [
      ['1/3 · Look around', 'Point your flashlight at the left or right edge of the screen to turn.'],
      ['2/3 · Walk', 'Push the slider up to walk forward – pull it down to walk back.'],
      ['3/3 · Follow the glow', 'Things you can use glow and light up their surroundings. Aim at them – when the cursor turns red, press CLICK.'],
    ][(g?.tut?.step ?? 1) - 1],
    play: ['', hot ? (hot.type === 'fireplace' ? '🔥 Press CLICK – up the chimney!' : '🎁 Press CLICK – drop the gift!')
      : g?.hint === 'gifts' ? 'Place all the gifts first!'
      : allPlaced ? 'All gifts delivered! Back to the glowing fireplace: shine your light on it and press CLICK.'
      : 'Shh, everyone is asleep! Shine your light on the golden spots by the tree and press CLICK.'],
    warning: ['*creak* …', ''],
    rescued: ['Is someone there? … Must have been my imagination.', ''],
    caught: ['Caught! Everyone is awake.', ''],
    timeout: ['Time’s up!', ''],
    won: endDone ? ['Check your phone!', 'Santa has sent you a message.'] : ['', ''],
    call: callAnswered ? ['Santa is on the line …', 'Hang up to keep playing']
      : ['Santa is calling!', 'Answer – then hang up to keep playing'],
  }[phase];
  // praise first, then the usual instructions
  const cheering = !!cheer && (phase === 'tutorial' || phase === 'play') && now - cheer.from < cheer.ms;
  text('msg', cheering ? '' : msg);
  text('sub', cheering ? '' : sub);
  show('congrats', cheering);
  if (cheering) {
    text('congratsBig', cheer.big);
    text('congratsSub', cheer.sub);
    $('congrats').style.animationDuration = `${cheer.ms}ms`;
  }
  document.body.classList.toggle('warning', phase === 'warning');
  document.body.classList.toggle('tutorial', phase === 'tutorial');
  // tutorial pictures on the right: the phone for turning and walking, a glowing spot for step 3
  const tutStep = phase === 'tutorial' && !cheering ? g.tut.step : 0;
  show('tutPhone', tutStep === 1 || tutStep === 2);
  show('tutGlow', tutStep === 3);
  if (tutStep) $('tutPhone').dataset.step = tutStep;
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
  const status = replaced ? 'This TV page is now active in another window.' : !phone && phase !== 'idle' ? 'Phone disconnected' : '';
  text('status', status);
  show('status', !!status);
  // own phones: the QR is always up on idle (and on the end screen) so the next player can scan right away
  const qrFree = phase === 'idle' || (phase === 'won' && endDone);
  show('qr', !replaced && !!sessionId && ((qrFree && (ownPhones() || !phone)) || now < qrUntil));
  // setup hint for whoever starts the TV: until fullscreen is on and the sound is unlocked
  const setupNeeded = !replaced && ((canFullscreen && !fillsScreen()) || soundBlocked());
  show('fsHint', setupNeeded);
  text('fsHint', canFullscreen && !fillsScreen() ? 'Click here: fullscreen + sound 🔊' : 'Click here once for sound 🔊');
  $('fullscreen').classList.toggle('attention', setupNeeded);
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
