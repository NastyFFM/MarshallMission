import { isOpen } from './fold.js';
import { preload } from './preload.js';

const $ = (id) => document.getElementById(id);
const text = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
const sid = new URLSearchParams(location.search).get('s');
const LIVE = new Set(['calibrate', 'tutorial', 'play', 'warning', 'rescued']);
const TEXT = {
  intro: 'Get ready – look at the TV! 📺', caught: 'Caught!', timeout: 'Time’s up!',
  won: 'You did it! Look at the TV 📺', // until Santa's message (= voucher) arrives
};

let settings = { foldRatio: 0.6, foldSimulator: true, deviceMode: 'own' };
let state = { phase: 'idle', light: false };
let voucher = null, simOpen = false, open = false, dead = null;
// own phones: no folding — "Geschenk öffnen" reveals the voucher. provided: the stand's Fold is unfolded.
const ownPhone = () => settings.deviceMode !== 'provided';
let giftOpened = false;
let mailing = false;
// pid tells the server whether a reconnect is this phone again or a new player (who must not get the old voucher)
let pid = '';
try { pid = localStorage.getItem('santa.pid') || ''; if (!pid) localStorage.setItem('santa.pid', pid = crypto.randomUUID()); } catch {}
if (!pid) pid = Math.random().toString(36).slice(2);
// opened by scanning the QR (not a reload, e.g. when a Fold unfolds): a winner scanning again plays a new round
let fresh = performance.getEntriesByType?.('navigation')[0]?.type !== 'reload';
let ws = null, orient = null, jx = 0, jy = 0, lastSent = 0;
let version = '', reloadPending = false; // new front-end on the server → reload on the START screen
// voucherSeen: customer has unfolded and seen the code; survives reload (sessionStorage, keyed by session)
const SEEN_KEY = `voucherSeen:${sid}`;
let voucherSeen = false;
try { voucherSeen = sessionStorage.getItem(SEEN_KEY) === '1'; } catch {}
function setSeen(v) {
  voucherSeen = v;
  try { v ? sessionStorage.setItem(SEEN_KEY, '1') : sessionStorage.removeItem(SEEN_KEY); } catch {}
}
// mailedTo: the address the voucher went to; then the "To samsung.de" button shows (survives reload like voucherSeen)
const MAILED_KEY = `voucherMailed:${sid}`;
let mailedTo = '';
try { mailedTo = sessionStorage.getItem(MAILED_KEY) || ''; } catch {}
function setMailed(v) {
  mailedTo = v;
  try { v ? sessionStorage.setItem(MAILED_KEY, v) : sessionStorage.removeItem(MAILED_KEY); } catch {}
}

if (!isSecureContext || !('DeviceOrientationEvent' in window)) $('sensorHint').hidden = false;
addEventListener('deviceorientation', (e) => { if (e.alpha != null) orient = { yaw: e.alpha, pitch: e.beta }; });

// iPhone: motion sensors need an explicit permission, and audio started later from a message (ringing) only plays
// if the element was started once inside a real tap. Both only count on touchend/click, not on pointerdown.
let sensorAsked = false, audioUnlocked = false;
function onRealTap() {
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function' && !sensorAsked) {
    sensorAsked = true;
    DeviceOrientationEvent.requestPermission().then((r) => {
      if (r !== 'granted') { $('sensorHint').textContent = 'Motion access was denied – reload the page and tap “Allow”'; $('sensorHint').hidden = false; }
    }).catch(() => { sensorAsked = false; });
  }
  if (!audioUnlocked) {
    audioUnlocked = true;
    for (const a of [ring, voice, chime, film].filter((x) => x.src)) { // film has no source until the TV sends one
      if (!a.paused) continue;
      a.muted = true;
      a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; audioUnlocked = false; });
    }
  }
}
addEventListener('touchend', onRealTap, true);
addEventListener('click', onRealTap, true);
addEventListener('contextmenu', (e) => e.preventDefault());

const send = (m) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };

function btn(name) {
  if (name === 'start' || name === 'newGame') { voucher = null; setMailed(''); $('email').value = $('mailInfo').textContent = ''; setSeen(false); giftOpened = false; updateFold(); }
  send({ t: 'btn', name });
  wakeLock();
  render();
}

function connect() {
  if (document.hidden || ws?.readyState <= WebSocket.OPEN) return;
  if (!sid) { dead = 'Please scan the QR code again'; return render(); }
  $('status').textContent = 'Connecting …';
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=phone&s=${encodeURIComponent(sid)}&p=${encodeURIComponent(pid)}${fresh ? '&fresh=1' : ''}`);
  fresh = false; // only the very first connect after opening the page counts as a new scan
  ws.onopen = () => { $('status').textContent = ''; send({ t: 'fold', open }); };
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'state') state = m;
    else if (m.t === 'av') return syncFilm(m);
    else if (m.t === 'voucher') voucher = m.code; // the message screen then rings and vibrates (syncChime)
    else if (m.t === 'mailed') {
      mailing = false;
      if (m.ok) setMailed(m.email);
      $('mailInfo').textContent = !m.ok ? 'Sorry, that didn’t work – please check the address.'
        : m.dry ? `Test mode: not really sent to ${m.email}` : `Sent to ${m.email} ✓`;
    }
    else if (m.t === 'version') { if (!version) version = m.v; else if (m.v !== version) reloadPending = true; }
    else if (m.t === 'replaced') dead = 'Another phone has taken over';
    else if (m.t === 'error') dead = 'Please scan the QR code again';
    render();
  };
  ws.onclose = () => {
    if (dead) return render();
    $('status').textContent = 'Connection lost …';
    setTimeout(connect, 1000);
  };
}

const unfolded = () => (ownPhone() ? giftOpened : settings.foldSimulator ? simOpen : isOpen(innerWidth, innerHeight, settings));
function updateFold() {
  const now = unfolded();
  if (now !== open) { open = now; send({ t: 'fold', open }); }
  render();
}

// Santa's call: the TV switches to phase 'call'; the phone rings, the player answers (Santa's voice plays) and hangs up.
// call: null | 'ringing' | 'talking' | 'ended' ('ended' until the TV has left the call, so it doesn't ring again)
const ring = new Audio(), voice = new Audio(), chime = new Audio(); // sources set after preloading (bottom of the file)
const SOUNDS = [[ring, '/assets/PhoneRinging.m4a'], [voice, '/assets/PhoneCallSanta.m4a'], [chime, '/assets/PhoneRinging.m4a']]; // gift message rings like the call
ring.loop = chime.loop = true;
// phone audio mode: the TV reports which film runs and where ({ t: 'av', file, time }); the phone plays the film's
// sound along: <file>.m4a if there is one (small, preloaded), else the soundtrack of the film itself (<file>.mp4, streamed)
const film = new Audio();
const FILMS = ['IdleLoop', 'GameIntro', 'End'];
let filmUrl = (f) => `/assets/${f}.m4a`; // after preloading: the .m4a's blob URL, or the .mp4
let lastAv = null, soundOn = false; // soundOn: the player confirmed sound in phone audio mode (once per page load)
function syncFilm(av) {
  lastAv = av;
  const { file, time } = av;
  if (!file) return film.pause();
  const src = filmUrl(file);
  if (film.dataset.file !== file) { film.dataset.file = file; film.src = src; }
  // the message took a moment to arrive; jump only when clearly off, small drift is not audible
  if (Math.abs(film.currentTime - (time + 0.05)) > 0.3) { try { film.currentTime = time + 0.05; } catch {} }
  if (film.paused) film.play().catch(() => {});
}
// gift message: the chime loops while "your gift is here" is on screen and stops once it is opened, like the ringing
let chiming = false, chimeBuzz = null;
function syncChime(on) {
  if (on === chiming) return;
  chiming = on;
  clearInterval(chimeBuzz);
  if (on) {
    chime.currentTime = 0;
    chime.play().catch(() => {});
    buzz([800, 400]); // vibrates in step with the ringing until opened, like the call
    chimeBuzz = setInterval(() => buzz([800, 400]), 1200);
  } else {
    chime.pause();
    buzz(0);
  }
}
let call = null, callStart = 0, vibrate = null, ticker = null;
const buzz = (p) => { if (navigator.userActivation?.hasBeenActive ?? true) navigator.vibrate?.(p); }; // Chrome blocks it before a real tap
function silence() {
  ring.pause(); voice.pause();
  clearInterval(vibrate); clearInterval(ticker);
  buzz(0);
}
function syncCall() {
  if (state.phase !== 'call') { if (call) { silence(); call = null; } return; }
  if (call) return;
  call = 'ringing';
  ring.currentTime = 0;
  ring.play().catch(() => {}); // the earlier START tap counts as user activation, so this normally plays
  buzz([800, 400]);
  vibrate = setInterval(() => buzz([800, 400]), 1200);
}
$('answer').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (call !== 'ringing') return;
  silence();
  call = 'talking';
  voice.currentTime = 0;
  voice.play().catch(() => {});
  callStart = Date.now();
  ticker = setInterval(render, 500);
  btn('answer');
});
$('hangup').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  silence();
  call = 'ended';
  btn('hangUp');
});
const mmss = (ms) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

function render() {
  $('foldToggle').hidden = ownPhone() || !settings.foldSimulator;
  $('showQr').hidden = ownPhone(); // the QR is always on the TV in own-phone mode
  $('openGift').hidden = !ownPhone();
  $('unfoldHint').hidden = ownPhone();
  $('notifText').textContent = ownPhone() ? 'Your gift is here – tap “Open gift”!'
    : 'Unfold your phone to receive your gift!';
  $('foldToggle').textContent = simOpen ? 'open' : 'closed';
  syncCall();
  const p = state.phase;
  let view = null, msg = '';
  if (dead) msg = dead;
  else if (call === 'ringing' || call === 'talking') {
    view = 'call';
    $('callInfo').textContent = call === 'ringing' ? 'calling …' : mmss(Date.now() - callStart);
    $('answer').hidden = call !== 'ringing';
    $('hangup').hidden = call !== 'talking';
  }
  else if (p === 'call') msg = '…';
  else if (open) msg = voucher ? '' : 'No gift yet! Fold your phone and finish the mission.';
  else if (voucher && voucherSeen) view = 'newGame';
  else if (voucher) view = 'message';
  else if (p === 'idle') view = 'idle';
  else if (p === 'calibrate') { view = 'calib'; msg = 'Point your phone at the cross'; }
  else if (LIVE.has(p)) view = 'play';
  else msg = TEXT[p] ?? '';
  $('voucher').hidden = !(open && voucher && !dead);
  $('sendMail').disabled = mailing;
  $('sendMail').textContent = mailing ? 'Sending …' : mailedTo ? 'Send again' : 'Send voucher';
  $('redeem').hidden = !mailedTo;
  $('redeem').href = settings.redeemUrl || 'https://www.samsung.com/de/';
  $('code').textContent = voucher ?? '';
  $('msg').hidden = !$('voucher').hidden;
  $('msg').textContent = msg;
  if (reloadPending && view === 'idle' && !open) return location.reload();
  for (const v of ['idle', 'calib', 'play', 'newGame', 'call', 'message']) $(v).hidden = v !== view;
  const askSound = !!state.phoneAudio && !soundOn;
  $('soundOn').hidden = !askSound;
  $('start').hidden = askSound;
  text('volume', state.phoneAudio ? '🔊 The sound plays on your phone – turn the volume up' : '🔊 Turn up the volume – on the TV/PC and on your phone');
  syncChime(view === 'message');
  if (open && voucher && !dead && !voucherSeen) setSeen(true);
  if (view !== 'play' && padId !== null) resetPad();
  $('lamp').classList.toggle('on', !!state.light);
  $('klick').classList.toggle('hot', !!state.hot); // something clickable is under the TV cursor
  $('lampLabel').textContent = state.light ? 'Light off' : 'Light on';
}

for (const b of document.querySelectorAll('[data-btn]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); btn(b.dataset.btn); });
}

// Lamp: short press = light, hold 1 s = recalibrate
const lamp = $('lamp');
let holdTimer = null;
lamp.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  lamp.setPointerCapture(e.pointerId);
  lamp.classList.add('holding');
  holdTimer = setTimeout(() => { holdTimer = null; lamp.classList.remove('holding'); btn('recalibrate'); }, 1000);
});
const lampUp = (e) => {
  lamp.classList.remove('holding');
  if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; if (e.type === 'pointerup') btn('light'); }
};
lamp.addEventListener('pointerup', lampUp);
lamp.addEventListener('pointercancel', lampUp);

// Joystick: forward/back only (jy = -1 forward, toward the top edge); turning is done with the flashlight.
// jx stays 0, so strafing and joystick turning are off whatever the control mode.
const pad = $('pad'), knob = $('knob');
let padId = null;
function padMove(e) {
  const r = pad.getBoundingClientRect(), half = r.height / 2;
  const y = Math.max(-1, Math.min(1, (e.clientY - r.top - half) / half));
  jy = y;
  knob.style.transform = `translateY(${y * half * 0.7}px)`;
}
pad.addEventListener('pointerdown', (e) => {
  e.preventDefault(); padId = e.pointerId; pad.setPointerCapture(padId); padMove(e);
});
pad.addEventListener('pointermove', (e) => { if (e.pointerId === padId) padMove(e); });
function resetPad() {
  const moved = jx || jy;
  padId = null; jx = jy = 0; knob.style.transform = '';
  if (moved) sendInput(performance.now());
}
const padUp = (e) => { if (e.pointerId === padId) resetPad(); };
pad.addEventListener('pointerup', padUp);
pad.addEventListener('pointercancel', padUp);

function sendInput(now) {
  if (!orient || !LIVE.has(state.phase) || ws?.readyState !== WebSocket.OPEN) return;
  lastSent = now;
  send({ t: 'input', yaw: orient.yaw, pitch: orient.pitch, jx, jy });
}
(function loop(now) {
  if (now - lastSent >= 1000 / 60 - 1) sendInput(now); // ponytail: caps 120 Hz displays at ~60 Hz
  requestAnimationFrame(loop);
})(0);

let lock = null;
async function wakeLock() {
  if (lock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch {}
}
document.addEventListener('visibilitychange', () => {
  wakeLock();
  if (document.hidden) ws?.close();
  else if (!dead) connect();
});

$('foldToggle').addEventListener('pointerdown', (e) => { e.preventDefault(); simOpen = !simOpen; updateFold(); });
$('openGift').addEventListener('pointerdown', (e) => { e.preventDefault(); giftOpened = true; updateFold(); });

// the server mails the code (only to the winning phone); the browser checks the address format first
$('mail').addEventListener('submit', (e) => {
  e.preventDefault();
  mailing = true;
  $('mailInfo').textContent = '';
  send({ t: 'mail', email: $('email').value.trim() });
  setTimeout(() => { if (mailing) { mailing = false; $('mailInfo').textContent = 'No answer – please try again.'; render(); } }, 15000);
  render();
});
// a real tap (click): the sound unlock in onRealTap runs first, then the film's sound starts right here
$('soundOn').addEventListener('click', () => {
  soundOn = true;
  if (lastAv) syncFilm(lastAv);
  render();
});
addEventListener('resize', updateFold);

try { settings = { ...settings, ...(await (await fetch('/api/settings', { signal: AbortSignal.timeout(3000) })).json()) }; } catch {}
const filmPaths = FILMS.map(filmUrl); // small; tried always, since each TV can switch to phone audio itself
const assetUrl = await preload([...new Set([...SOUNDS.map(([, p]) => p), ...filmPaths])], (f) => { $('loaderBar').style.width = `${Math.round(f * 100)}%`; });
for (const [audio, p] of SOUNDS) audio.src = assetUrl(p);
{ const path = filmUrl; filmUrl = (f) => { const u = assetUrl(path(f)); return u.startsWith('blob:') ? u : `/assets/${f}.mp4`; }; }
// iPhone only lets a sound play later if it was started once in a tap (START); that needs a source that
// surely exists – the ringtone; the first film message then swaps in the real track
film.src = assetUrl('/assets/PhoneRinging.m4a');
$('loader').hidden = true;
giftOpened = voucherSeen; // own phone reloaded after opening: keep showing the voucher
if (mailedTo) $('mailInfo').textContent = `Sent to ${mailedTo} ✓`;
open = unfolded();
render();
wakeLock();
connect();
