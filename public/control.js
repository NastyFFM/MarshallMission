import { isOpen } from './fold.js';

const $ = (id) => document.getElementById(id);
const sid = new URLSearchParams(location.search).get('s');
const LIVE = new Set(['calibrate', 'play', 'warning', 'rescued']);
const TEXT = {
  intro: 'Gleich geht’s los …', caught: 'Erwischt!', timeout: 'Zeit abgelaufen!',
  won: 'Jetzt aufklappen ↔',
};

let settings = { foldRatio: 0.6, foldSimulator: true };
let state = { phase: 'idle', light: false };
let voucher = null, simOpen = false, open = false, dead = null;
let ws = null, orient = null, jx = 0, jy = 0, lastSent = 0;

if (!isSecureContext || !('DeviceOrientationEvent' in window)) $('sensorHint').hidden = false;
addEventListener('deviceorientation', (e) => { if (e.alpha != null) orient = { yaw: e.alpha, pitch: e.beta }; });
addEventListener('contextmenu', (e) => e.preventDefault());

const send = (m) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); };

function btn(name) {
  if (name === 'start' || name === 'newGame') voucher = null;
  send({ t: 'btn', name });
  wakeLock();
  render();
}

function connect() {
  if (!sid) { dead = 'QR-Code neu scannen'; return render(); }
  $('status').textContent = 'Verbinde …';
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=phone&s=${encodeURIComponent(sid)}`);
  ws.onopen = () => { $('status').textContent = ''; send({ t: 'fold', open }); };
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'state') state = m;
    else if (m.t === 'voucher') voucher = m.code;
    else if (m.t === 'replaced') dead = 'Verbindung von anderem Handy übernommen';
    else if (m.t === 'error') dead = 'QR-Code neu scannen';
    render();
  };
  ws.onclose = () => {
    if (dead) return render();
    $('status').textContent = 'Verbindung getrennt …';
    setTimeout(connect, 1000);
  };
}

function updateFold() {
  const now = settings.foldSimulator ? simOpen : isOpen(innerWidth, innerHeight, settings);
  if (now !== open) { open = now; send({ t: 'fold', open }); }
  render();
}

function render() {
  $('foldToggle').hidden = !settings.foldSimulator;
  $('foldToggle').textContent = simOpen ? 'auf' : 'zu';
  const p = state.phase;
  let view = null, msg = '';
  if (dead) msg = dead;
  else if (open) msg = voucher ? '' : 'Noch kein Geschenk! Zuklappen und Mission beenden.';
  else if (voucher) view = 'newGame';
  else if (p === 'idle') view = 'idle';
  else if (p === 'calibrate') { view = 'calib'; msg = 'Zeig mit dem Handy aufs Kreuz'; }
  else if (LIVE.has(p)) view = 'play';
  else msg = TEXT[p] ?? '';
  $('voucher').hidden = !(open && voucher && !dead);
  $('code').textContent = voucher ?? '';
  $('msg').hidden = !$('voucher').hidden;
  $('msg').textContent = msg;
  for (const v of ['idle', 'calib', 'play', 'newGame']) $(v).hidden = v !== view;
  $('lamp').classList.toggle('on', !!state.light);
  $('lampLabel').textContent = state.light ? 'Lampe aus' : 'Lampe an';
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

// Joystick: jx right = +1, jy = -1 forward (toward top edge)
const pad = $('pad'), knob = $('knob');
let padId = null;
function padMove(e) {
  const r = pad.getBoundingClientRect(), rad = r.width / 2;
  let x = (e.clientX - r.left - rad) / rad, y = (e.clientY - r.top - rad) / rad;
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  jx = x; jy = y;
  knob.style.transform = `translate(${x * rad * 0.8}px, ${y * rad * 0.8}px)`;
}
pad.addEventListener('pointerdown', (e) => {
  e.preventDefault(); padId = e.pointerId; pad.setPointerCapture(padId); padMove(e);
});
pad.addEventListener('pointermove', (e) => { if (e.pointerId === padId) padMove(e); });
const padUp = (e) => {
  if (e.pointerId !== padId) return;
  padId = null; jx = jy = 0; knob.style.transform = '';
  sendInput(performance.now());
};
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
document.addEventListener('visibilitychange', wakeLock);

$('foldToggle').addEventListener('pointerdown', (e) => { e.preventDefault(); simOpen = !simOpen; updateFold(); });
addEventListener('resize', updateFold);

try { settings = { ...settings, ...(await (await fetch('/api/settings')).json()) }; } catch {}
open = settings.foldSimulator ? simOpen : isOpen(innerWidth, innerHeight, settings);
render();
wakeLock();
connect();
