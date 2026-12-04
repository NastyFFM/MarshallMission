import { newGame, start, introDone, calibrated, toggleLight, newGameRequested, step, setBusy, win, tutorialDone } from './game.js';
import { inside, available, nextTrigger, actionableZone, hintZone, activeIn } from './zones.js';
import { runSequence } from './sequence.js';
import { aimToScreen, turnRate } from './aim.js';
import { createScene } from './scene.js';
import { play, soundBlocked, setMuted, createIdleLoop } from './video.js';
import { useAssetUrls, assetPath } from './world.js';
import { preload } from './preload.js';
import { speakerGains, speakerPans, syncedCount } from './mix.js';
import { createMix } from './audio-mix.js';

const $ = (id) => document.getElementById(id);
const ACTIVE = new Set(['tutorial', 'play']);
// short praise in the middle of the screen when a tutorial step is done
let cheer = null, lastTutStep = 0; // cheer = { big, sub, from, ms }
const cheerFor = (big, sub, ms) => { cheer = { big, sub, from: performance.now(), ms }; };
const TUT_CHEERS = { 2: ['👍 Great turn!', 'You’ve got the hang of looking around.'], 3: ['🚶 Nicely done!', 'Now you can walk around.'] };
const DARK = new Set(['idle', 'intro', 'calibrate']);
const KEY = 'santa.tv.session.color'; // same key as before, so a running TV keeps its session
const SMOOTH = 0.5; // per 60 fps frame
const DEV = new URLSearchParams(location.search).has('dev');
// solo: the game runs on the phone itself (landscape, on-screen stick + buttons) – the default on touch devices.
// ?mode=remote forces TV + QR phone controller, ?mode=solo the phone-only game (also for testing on a laptop).
const MODE = new URLSearchParams(location.search).get('mode');
const SOLO = MODE ? MODE === 'solo' : matchMedia('(pointer: coarse) and (hover: none)').matches;
document.body.classList.toggle('solo', SOLO);
const clamp1 = (v) => Math.max(-1, Math.min(1, v));

let ws, replaced = false, phone = false, settings = null, g = null, scene = null;
let lastInputAt = 0, input = { yaw: 0, pitch: 0, jx: 0, jy: 0 }, calib = { yaw: 0, pitch: 0 };
const aim = { x: 0, y: 0 };
let sessionId = '', publicUrl = location.origin, qrUntil = 0, sentState = '', lastPhase = null, wonSent = false;
let shownLabel = ''; // the action label a zone gives right now ('' = the default from the settings)
let version = '', reloadPending = false;
try { sessionId = localStorage.getItem(KEY) || ''; } catch {}

// the room as arranged in the editor: models, videos, trigger zones
let layout = null;
while (!layout) {
  layout = await fetch('/api/layout').then((r) => r.json()).catch(() => null);
  if (!layout) await new Promise((r) => setTimeout(r, 2000));
}
const zones = layout.zones || [];
const speakers = layout.speakers || [];
// public settings once up front, only for the preload list (the live ones arrive over the socket)
const boot = await fetch('/api/settings').then((r) => r.json()).catch(() => ({}));

// Preload every video and model before anything starts, so playback never waits on the network
const idleA = $('idleA'), idleB = $('idleB'), introVid = $('introVid'), actVid = $('actVid'), loseVid = $('loseVid');
const vids = layout.videos || {};
const roles = [[idleA, vids.idle], [idleB, vids.idle], [introVid, vids.intro], [loseVid, vids.lose]];
// end screen: the party loop (if set) replaces the idle film in the two loop players; QR comes after WON_QR_S
const WON_QR_S = 15;
// the Figma text overlays (assets/ui/tv/ovNN.webp, named after the Figma frames 03–23)
const OVERLAYS = ['03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23'];
const ovFile = (k) => `ui/tv/ov${k}.webp`;
// ponytail: the voucher part inside the door film 13_Marshall_PartyVoucher.mp4 (3 s party + 8.96 s voucher film); a layout field if the film changes
const VOUCHER_PART = [3, 11.96];
const PHONE_GONE_MS = 3000; // end screen: this long without the phone → back to idle
const actionFiles = zones.flatMap((z) => (z.actions ?? []).flatMap((a) => [a.type === 'tvVideo' ? a.file : '', a.type === 'phoneMessage' ? a.tvVideoOnOpen : '']));
// background music: the home song on the idle screen; on the end screen the party song, continuing where the end film left it
const BGM = 'audio/home.mp3', PARTY_SONG = 'audio/party.mp3', SYNC_SOUND = 'audio/sync.m4a';
const files = [...new Set([...(layout.models ?? []).map((m) => m.file), ...roles.map(([, f]) => f), vids.won, ...actionFiles, BGM, PARTY_SONG,
  ...speakers.map((s) => s.track), SYNC_SOUND, boot.speakerModel, ...OVERLAYS.map(ovFile)].filter(Boolean))].map(assetPath);
const assetUrl = await preload(files, (f) => {
  $('loaderBar').style.width = `${Math.round(f * 100)}%`;
  $('loaderPct').textContent = `Loading … ${Math.round(f * 100)}%`;
});
for (const [v, f] of roles) if (f) { v.dataset.file = f; v.src = assetUrl(assetPath(f)); }
// both loop players switch between the idle film and the party loop (end screen)
// returns true when it switched (a new src stops the players, so the loop has to start again)
function setLoopFilm(f) {
  if (!f || idleA.dataset.file === f) return false;
  for (const v of [idleA, idleB]) { v.dataset.file = f; v.src = assetUrl(assetPath(f)); }
  return true;
}
const bgm = $('bgm');
function setBgm(f, at = 0, vol = 0) {
  if (bgm.dataset.file === f) return;
  bgm.pause();
  bgm.src = assetUrl(assetPath(f));
  bgm.dataset.file = f;
  bgm.volume = vol;
  bgm.currentTime = at;
}
setBgm(BGM);
bgm.volume = 0;
useAssetUrls(assetUrl);
$('loader').hidden = true;
// the speakers' Web Audio mix (volume = settings.mixVolume, applied live through the level)
const mix = createMix({ speakers, homeTrack: speakers.find((s) => s.home)?.track || BGM, urlFor: (p) => assetUrl(assetPath(p)) });

const idleLoop = createIdleLoop(idleA, idleB);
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
introVid.addEventListener('error', endIntro); // missing/broken file: go straight to the room
// lose video: its last frame stays up behind "Busted" until the game goes back to idle
let loseEnded = false, loseFrom = 0;
loseVid.addEventListener('ended', () => { loseEnded = true; });
loseVid.addEventListener('error', () => { loseEnded = true; });
const ownPhones = () => settings?.deviceMode !== 'provided';
const chatName = () => settings?.chatName || 'The Frontman'; // who messages / calls the player

// ---- zones and their action sequences ----
let fired = {}, prevIn = new Set(), nowIn = new Set(), actionPressed = false;
let seqCtrl = null, stepCtrl = null, stepType = ''; // the running sequence, and its current action (aborted when the next one starts)
let hintText = '', hintUntil = 0, waitText = ''; // hint action text; what the TV waits for on the phone
let actSynced = false; // actVid follows the phone (its sound plays there), so the TV sends no `av` for it
let msgSeq = 0, lastMsgId = '';
let partyOn = false; // Play tapped in the playlist: the party song plays everywhere, the room tracks are off
let synced = new Set(), syncFadeUntil = 0; // synced speaker ids; the cross-fade of the last SYNC runs until then
const SYNC_FADE_MS = 1500;
const bus = new EventTarget(); // phone messages (btn, opened, ended, av) for the handlers

const fail = () => Promise.reject(new Error('skip'));
// resolves with the first `type` message that matches; rejects on abort
function when(type, match, signal) {
  return new Promise((resolve, reject) => {
    const on = (e) => { if (match(e.detail)) { off(); resolve(e.detail); } };
    const abort = () => { off(); reject(new Error('aborted')); };
    const off = () => { bus.removeEventListener(type, on); signal.removeEventListener('abort', abort); };
    if (signal.aborted) return reject(new Error('aborted'));
    bus.addEventListener(type, on);
    signal.addEventListener('abort', abort);
  });
}
const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
  const abort = () => { clearTimeout(t); reject(new Error('aborted')); };
  if (signal.aborted) return abort();
  signal.addEventListener('abort', abort, { once: true });
});
// fullscreen film on actVid; resolves when it ends, rejects on error/missing file/abort, hidden afterwards
function playAct(file, signal, { muted = false, hold = false, keep = false } = {}) {
  if (!file || signal.aborted) return fail();
  return new Promise((resolve, reject) => {
    const done = (ok) => () => {
      actVid.removeEventListener('ended', onEnd);
      actVid.removeEventListener('error', onErr);
      signal.removeEventListener('abort', onErr);
      actVid.pause();
      if (!keep) actVid.hidden = true; // keep: the caller hides it once the screen is black
      actSynced = false;
      ok ? resolve() : reject(new Error('video'));
    };
    const onEnd = done(true), onErr = done(false);
    actVid.addEventListener('ended', onEnd);
    actVid.addEventListener('error', onErr);
    signal.addEventListener('abort', onErr);
    actVid.dataset.file = file;
    actVid.src = assetUrl(assetPath(file));
    actVid.currentTime = 0;
    actVid.hidden = false;
    actSynced = muted;
    if (!hold) play(actVid); // hold: loaded and shown, the caller starts it
    actVid.volume = muted ? 0 : 1; // volume, not muted: video.js owns `muted` (autoplay fallback, admin mute)
  });
}

// ponytail: fixed cap on waiting for a phone video's end; use the clip's duration if films get longer than this
const ENDED_CAP_MS = 180000;
// zone films go through black: scene → black → film → black → scene (videos() animates filmBlack)
const FILM_FADE_MS = 700;
let lastEndFilm = ''; // the film right before 'win'; it hands over to the end screen without a fade
let filmBlack = 0, filmBlackShown = 0, lastVideosAt = 0;
async function playFilm(file, signal) {
  if (!file || signal.aborted) return fail();
  filmBlack = 1;
  try {
    await sleep(FILM_FADE_MS, signal);
    filmBlack = 0;
    await playAct(file, signal, { keep: true, muted: partyOn }); // party: the song runs on, the film stays silent
    // the end film runs straight into the end screen's party loop: no fade to black, it stays up until 'won' takes over
    if (file === lastEndFilm) return;
    filmBlack = 1; // last frame stays while it goes black
    await sleep(FILM_FADE_MS, signal);
  } finally {
    if (file !== lastEndFilm) actVid.hidden = true;
    filmBlack = 0;
  }
}
const handlers = {
  tvVideo: (a, signal) => playFilm(a.file, signal),
  wait: (a, signal) => sleep(a.seconds * 1000, signal),
  // a part of the mission is done: big "Objective complete" on the TV, the sequence waits while it shows
  done(a, signal) {
    cheerFor(a.title || '✅ Objective complete', a.text, a.seconds * 1000);
    return sleep(a.seconds * 1000, signal);
  },
  // a room joins the home song: its speaker fades from its own track to the home track (same t0, so in time)
  async sync(a, signal) {
    if (!speakers.some((s) => s.id === a.speaker)) return;
    synced = new Set(synced).add(a.speaker);
    scene.setSpeakers?.(synced);
    syncFadeUntil = performance.now() + SYNC_FADE_MS;
    if (syncedCount(speakers, synced) < speakers.length) cheerFor('You rock!', 'Next one!', 2500);
    if (!tvSilent()) mix.playOnce(SYNC_SOUND, a.speaker); // phone audio: the phone plays it when `state.synced` grows
    await sleep(SYNC_FADE_MS, signal);
  },
  // the party playlist opens on the phone; goes on when the player taps Play (or after the timeout, as skipped)
  async playlist(a, signal, { openTimeoutMs = 60000 } = {}) {
    if (!phone || !send({ t: 'playlist', title: a.title, cover: a.cover, tracks: a.tracks })) throw new Error('no phone');
    waitText = '📱 Start the party playlist on your phone!';
    const ctrl = new AbortController(), stop = () => ctrl.abort();
    signal.addEventListener('abort', stop, { once: true });
    const timer = setTimeout(stop, openTimeoutMs);
    try { await when('btn', (m) => m.name === 'playlist', ctrl.signal); }
    finally {
      clearTimeout(timer); signal.removeEventListener('abort', stop);
      // Play or timeout: the party song starts in every room (it keeps running through the end film into the end screen)
      if (!signal.aborted) { partyOn = true; setBgm(PARTY_SONG, 0, 1); }
    }
  },
  hint(a) {
    hintText = a.text;
    hintUntil = a.seconds > 0 ? performance.now() + a.seconds * 1000 : Infinity; // 0 = until the next zone fires
  },
  async call(a, signal) {
    if (!phone || !send({ t: 'call', file: a.file })) throw new Error('no phone');
    waitText = `📱 ${chatName()} is calling – answer your phone!`;
    try { await when('btn', (m) => m.name === 'hangUp', signal); }
    finally { send({ t: 'callEnd' }); } // hung up, aborted or skipped: the phone always closes the call screen
  },
  async phoneMessage(a, signal, { openTimeoutMs = 60000 } = {}) {
    // a TV film only along a phone video: that clip carries the sound and sends `ended`
    const id = `m${Date.now().toString(36)}${++msgSeq}`, sync = a.kind === 'video' && !!a.file && !!a.tvVideoOnOpen;
    if (!phone || !send({ t: 'msg', id, kind: a.kind, file: a.file, text: a.text, sync })) throw new Error('no phone');
    lastMsgId = id;
    // no TV film for this message: the game dims and points at the phone (see videos() / overlays())
    waitText = a.kind === 'video' ? `📱 New video message from ${chatName()}` : a.kind === 'image' ? `📱 ${chatName()} sent you a picture` : `📱 New message from ${chatName()}`;
    const mine = (m) => m.id === id;
    // only the wait for `opened` times out (unread → skip); a film after it may run as long as it is
    const openCtrl = new AbortController(), stopOpen = () => openCtrl.abort();
    signal.addEventListener('abort', stopOpen, { once: true });
    const timer = setTimeout(stopOpen, openTimeoutMs);
    try { await when('opened', mine, openCtrl.signal); }
    finally { clearTimeout(timer); signal.removeEventListener('abort', stopOpen); }
    if (!sync) {
      if (a.kind === 'video' && a.file) await Promise.race([when('ended', mine, signal), sleep(ENDED_CAP_MS, signal)]);
      return;
    }
    // the phone plays the clip with sound and reports its time; the TV shows its film muted and follows
    waitText = '';
    const local = new AbortController(), stop = () => local.abort();
    signal.addEventListener('abort', stop, { once: true });
    // the TV film waits (held) until the phone's clip really plays (first time > 0), so buffering on the phone
    // doesn't make the TV jump back to 0 again and again
    const follow = ({ detail: m }) => {
      if (m.id !== id || !Number.isFinite(m.time) || m.time <= 0 || actVid.hidden) return;
      if (Math.abs(actVid.currentTime - m.time) > 0.3) actVid.currentTime = m.time;
      if (actVid.paused) play(actVid);
    };
    bus.addEventListener('av', follow);
    try {
      // cap: a stalled phone clip or a lost `ended` must not hang the sequence
      const phoneEnded = Promise.race([when('ended', mine, local.signal), sleep(ENDED_CAP_MS, local.signal)]);
      phoneEnded.catch(() => {});
      // TV film over first: give the phone 2 s to report its end, then go on anyway.
      // TV film broken: the phone's clip still counts, so just wait for its end.
      const tvEnded = playAct(a.tvVideoOnOpen, local.signal, { muted: true, hold: true })
        .then(() => Promise.race([phoneEnded, sleep(2000, local.signal)]), () => phoneEnded);
      tvEnded.catch(() => {});
      await Promise.race([phoneEnded, tvEnded]);
    } finally {
      bus.removeEventListener('av', follow);
      signal.removeEventListener('abort', stop);
      local.abort(); // stops whichever side is still running
    }
  },
};
// each action gets its own signal: aborted by the sequence, by the next action (safety net)
// or by the phone going away (that action is skipped, the next one runs)
const steps = Object.fromEntries(Object.entries(handlers).map(([type, h]) => [type, (a, signal, opts) => {
  stepCtrl?.abort();
  const c = (stepCtrl = new AbortController());
  stepType = type;
  signal.addEventListener('abort', () => c.abort(), { once: true });
  waitText = '';
  return h(a, c.signal, opts);
}]));

// the voucher reaches the phone VOUCHER_AT s into the film right before "win" (the outro), not only after it.
// ponytail: fixed 9 s = 3 s party film + 6 s into the voucher film cut in (13_Marshall_PartyVoucher.mp4); a per-action field if other zones need other timings
const VOUCHER_AT = 9;
let voucherFilm = '';
actVid.addEventListener('timeupdate', () => {
  if (voucherFilm && actVid.dataset.file === voucherFilm && actVid.currentTime >= VOUCHER_AT && send({ t: 'won' })) voucherFilm = '';
});
function runZone(z) {
  const w = z.actions.findIndex((a) => a.type === 'win');
  voucherFilm = w > 0 && z.actions[w - 1].type === 'tvVideo' ? z.actions[w - 1].file : '';
  lastEndFilm = voucherFilm;
  fired = { ...fired, [z.id]: true };
  g = setBusy(g, true);
  hintText = '';
  const ctrl = (seqCtrl = new AbortController());
  runSequence(z.actions, steps, { signal: ctrl.signal }).then((r) => {
    stepCtrl?.abort();
    waitText = '';
    if (ctrl.signal.aborted) return; // new game / new player: g was already reset
    seqCtrl = null;
    g = r === 'win' ? win(g) : setBusy(g, false);
  });
}
// start / new game / new player: stop whatever runs, every zone is fresh again
function resetZones() {
  seqCtrl?.abort();
  voucherFilm = '';
  seqCtrl = null;
  fired = {};
  prevIn = new Set();
  nowIn = new Set();
  hintText = '';
  partyOn = false;
  synced = new Set();
  scene?.setSpeakers?.(synced);
  mix.stop();
}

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
const phoneAudio = () => !SOLO && (audioOut ?? settings?.audioOutput) === 'phone';
const tvSilent = () => phoneAudio() || tvMuted || !!settings?.muted; // the speaker mix stays quiet on this TV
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
// the action button's name (SYNC by default), as on the phone
function applyActionLabel(label = settings?.actionLabel || 'SYNC') {
  for (const el of document.querySelectorAll('.actionLabel')) el.textContent = label;
}
// the bubble goes fullscreen (never back out); the click itself also unlocks the sound (see video.js)
$('fsHint').addEventListener('click', (e) => { if (!isFullscreen()) toggleFullscreen(e); else e.currentTarget.blur(); });
// the same gestures unlock the speaker mix (iOS Safari only counts click/touchend, as in video.js); a kiosk browser needs none
for (const ev of ['click', 'touchend', 'keydown']) addEventListener(ev, () => mix.unlock());

fetch('/api/info').then((r) => r.json()).then((i) => { publicUrl = i.publicUrl || publicUrl; drawQr(); }).catch(() => {});

// ---- solo: the phone page (Rico's chat, video messages, call, voucher) runs in an iframe as this session's phone,
// so the server and the message flow stay the same as with a real phone. It says when it has something to show.
const phoneFrame = $('phoneFrame');
function loadPhoneFrame() {
  const src = `/control?s=${encodeURIComponent(sessionId)}&embed`;
  if (phoneFrame.getAttribute('src') !== src) phoneFrame.src = src;
}
const toPhone = (m) => phoneFrame.contentWindow?.postMessage(m, location.origin);
addEventListener('message', (e) => { if (e.source === phoneFrame.contentWindow && typeof e.data?.show === 'boolean') phoneFrame.hidden = !e.data.show; });
// left stick: up/down = walk, left/right = turn (read every frame); LIGHT and ACTION go through the phone page like real buttons
const stick = { x: 0, y: 0, id: null };
if (SOLO) {
  const pad = $('stick'), knob = $('stickKnob');
  const moveStick = (e) => {
    const r = pad.getBoundingClientRect(), half = r.width / 2;
    let x = (e.clientX - r.left - half) / half, y = (e.clientY - r.top - half) / half;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    Object.assign(stick, { x, y });
    knob.style.transform = `translate(${x * half * 0.6}px, ${y * half * 0.6}px)`;
  };
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); stick.id = e.pointerId; pad.setPointerCapture(e.pointerId); moveStick(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) moveStick(e); });
  const release = (e) => { if (e.pointerId !== stick.id) return; Object.assign(stick, { x: 0, y: 0, id: null }); knob.style.transform = ''; };
  pad.addEventListener('pointerup', release);
  pad.addEventListener('pointercancel', release);
  $('soloAction').addEventListener('pointerdown', (e) => { e.preventDefault(); toPhone({ btn: 'action' }); });
  $('soloLight').addEventListener('pointerdown', (e) => { e.preventDefault(); toPhone({ btn: 'light' }); });
  $('soloChat').addEventListener('click', () => toPhone({ open: true }));
  // START is a real tap: fullscreen, screen sideways and awake (where the browser allows it), and the films may play
  // with sound later – iPhone only allows that for elements started once inside a tap
  $('soloStart').addEventListener('click', () => {
    const el = document.documentElement;
    const fs = !isFullscreen() && (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
    Promise.resolve(fs).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    navigator.wakeLock?.request('screen').catch(() => {});
    for (const v of [introVid, actVid, loseVid].filter((x) => x.src)) {
      v.muted = true;
      v.play().then(() => { v.pause(); v.currentTime = 0; v.muted = false; }).catch(() => { v.muted = false; });
    }
    toPhone({ btn: 'start' }); // also after a win: start works from any phase
  });
}

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws?role=tv&s=${encodeURIComponent(sessionId)}`);
  ws.onmessage = (e) => {
    let m;
    try { m = JSON.parse(e.data); } catch { return; }
    handle(m);
  };
  ws.onclose = () => { phoneGone(); if (!replaced) setTimeout(connect, 1000); };
}
const send = (m) => ws?.readyState === WebSocket.OPEN && (ws.send(JSON.stringify(m)), true);
let phoneLostAt = 0;
function phoneGone() {
  if (phone) phoneLostAt = performance.now();
  phone = false;
  input.jx = input.jy = 0;
  if (['call', 'phoneMessage', 'playlist'].includes(stepType)) stepCtrl?.abort(); // can't finish without the phone: skip it
}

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
      if (SOLO) loadPhoneFrame();
      break;
    case 'settings':
      settings = m.settings;
      applyMute();
      applyActionLabel(shownLabel || undefined);
      if (!g) { g = newGame(settings); scene = createScene($('scene'), settings, layout); }
      else scene.setLighting(settings); // light applies live for tuning; the rest from the next game
      break;
    case 'phone':
      if (m.connected) phone = true; else phoneGone();
      if (m.newPlayer && g && g.phase !== 'idle') { resetZones(); g = newGameRequested(g); } // someone else scanned: start over for them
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
    case 'opened': case 'ended': case 'av':
      bus.dispatchEvent(new CustomEvent(m.t, { detail: m }));
      break;
    case 'btn':
      if (!g) break;
      bus.dispatchEvent(new CustomEvent('btn', { detail: m }));
      button(m.name);
      break;
  }
}

function button(name) {
  if (name === 'start') {
    resetZones();
    g = start(newGame(settings));
    scene.setSettings(settings);
    scene.resetPlayer();
    introVid.currentTime = 0;
    preIntroFrom = performance.now(); // the video itself starts after the fade and the text (see videos())
  } else if (name === 'light') {
    if (g.phase === 'calibrate') { recalibrate(); g = calibrated(g); } else g = toggleLight(g);
  } else if (name === 'action') actionPressed = true;
  else if (name === 'recalibrate') recalibrate();
  else if (name === 'newGame') { resetZones(); g = newGameRequested(g); }
  else if (name === 'showQr') qrUntil = performance.now() + 10_000;
  // answer / hangUp: the phone handles the call; hangUp reaches the call action through the bus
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
    if (SOLO) { lastInputAt = now; input = { yaw: 0, pitch: 0, jx: stick.x, jy: stick.y }; } // light stays in the middle
    // walking and turning always work, also while a sequence (call, message, wait) runs – only a fullscreen film covers the room
    const s = g.settings, live = ACTIVE.has(g.phase) && phone && actVid.hidden && loseVid.hidden;
    const mode = SOLO ? 'joystick' : s.controlMode; // solo turns with the stick, there is no flashlight to aim
    const raw = aimToScreen(input, calib, s), a = 1 - Math.pow(1 - SMOOTH, dt * 60);
    aim.x += (raw.x - aim.x) * a;
    aim.y += (raw.y - aim.y) * a;
    if (performance.now() - lastInputAt > 300) input.jx = input.jy = 0;
    let { jx, jy } = input;
    if (Math.hypot(jx, jy) < s.deadzone) jx = jy = 0;
    const turn = turnRate(mode, aim.x, jx, s);
    if (live) scene.move(dt, mode === 'edge' ? jx : 0, jy, turn);
    // hold "timeout" until the lose film is over; capped in case it stalls (duration + 2 s, or 15 s if unknown)
    const loseCap = Number.isFinite(loseVid.duration) ? loseVid.duration + 2 : 15;
    const losing = g.phase === 'timeout' && !loseVid.hidden && !loseEnded && (now - loseFrom) / 1000 < loseCap;
    g = step(g, dt, { speed: live ? Math.min(1, Math.hypot(jx, jy)) : 0, turn: live ? turn : 0, forward: live ? -jy : 0,
      paused: (ACTIVE.has(g.phase) && !phone) || losing });
    zoneTriggers();
    sync();
    videos(now);
    const covered = ['idle', 'intro', 'won'].includes(g.phase) || !actVid.hidden || !loseVid.hidden;
    if (!covered) scene.render(); // a fullscreen video covers the scene otherwise
  }
  actionPressed = false;
  overlays(now);
  if (reloadPending && (!g || g.phase === 'idle')) return location.reload();
  requestAnimationFrame(frame);
}

function zoneTriggers() {
  if (!(g.phase === 'play' || g.phase === 'tutorial') || g.busy) return;
  const p = scene.playerPos();
  nowIn = new Set(zones.filter((z) => inside(z, p.x, p.z)).map((z) => z.id));
  // the spots glow during the tutorial already: ACTION on one ends the tutorial and fires it with that same press
  if (g.phase === 'tutorial') {
    if (!(actionPressed && actionableZone(zones, nowIn, fired))) { prevIn = activeIn(zones, nowIn, fired); return; }
    g = tutorialDone(g);
  }
  const z = nextTrigger(zones, prevIn, nowIn, fired, actionPressed);
  prevIn = activeIn(zones, nowIn, fired);
  if (z) runZone(z);
}
const activeHint = () => (performance.now() < hintUntil ? hintText : '');
const currentHint = () => (g.phase === 'play' && !g.busy && hintZone(zones, nowIn, fired)?.hint) || activeHint();

function sync() {
  if (SOLO && g.phase === 'calibrate') { recalibrate(); g = calibrated(g); } // nothing to point: straight on, light on
  if (g.phase !== lastPhase) {
    if (g.phase !== 'play' && seqCtrl) { seqCtrl.abort(); seqCtrl = null; } // safety net: a sequence only runs in play
    if (g.phase !== 'intro') preIntroFrom = 0;
    const party = g.phase === 'won' && !!vids.won;
    $('idle').classList.toggle('dim', g.phase === 'won' && !party); // no party loop: the idle loop runs dimmed behind "Check your phone"
    // won → idle (next player): the loop is still running with the party film; after the switch it restarts below
    if ((g.phase === 'idle' || g.phase === 'won') && setLoopFilm(party ? vids.won : vids.idle)) idleLoop.stop();
    // end screen: the party song picks up where the end film (its sound is the same song from the top) stopped
    if (g.phase === 'won') {
      setBgm(PARTY_SONG, Number.isFinite(actVid.duration) ? actVid.duration : 0, 1); // straight on at film level
      if (!actVid.hidden) { actVid.pause(); actVid.hidden = true; } // the end film's last frame gives way to the loop
    }
    else if (g.phase === 'idle') { partyOn = false; setBgm(BGM); }
    if (g.phase === 'idle') { scene.resetPlayer(); mix.stop(); }
    if (ROOM.has(g.phase) && !ROOM.has(lastPhase)) mix.start(); // solo skips calibrate within the same frame
    if (g.phase === 'idle' || g.phase === 'won') idleLoop.start();
    else if (!preIntroFrom) idleLoop.stop(); // during the pre-intro the idle loop keeps running while it fades out
    if (g.phase !== 'intro' && !introVid.hidden) { introVid.pause(); introVid.hidden = true; }
    if (g.phase === 'timeout' && loseVid.dataset.file && !loseVid.error) {
      loseEnded = false;
      loseFrom = performance.now();
      loseVid.currentTime = 0;
      loseVid.hidden = false;
      play(loseVid);
    } else if (!loseVid.hidden) { loseVid.pause(); loseVid.hidden = true; }
    wonSent = false;
    lastPhase = g.phase;
  }
  scene.setAim(aim.x, aim.y);
  scene.setLight(g.light && !DARK.has(g.phase));
  if (g.phase === 'won' && !wonSent && send({ t: 'won' })) wonSent = true;
  // game over and the phone has been gone for a moment (page closed, display off): back to the idle screen for the
  // next player. The grace covers a short reconnect. The server keeps the win, so that phone still gets its voucher.
  if (g.phase === 'won' && wonSent && !phone && performance.now() - phoneLostAt > PHONE_GONE_MS) g = newGameRequested(g);
  // available zones glow as soon as the room shows (calibration, every tutorial step), and in play while nothing runs
  const glowOn = (g.phase === 'play' && !g.busy) || g.phase === 'tutorial' || g.phase === 'calibrate';
  scene.setZoneGlow(Object.fromEntries(zones.map((z) => [z.id, glowOn && z.glow !== false && available(z, fired)])));
  const tutStep = g.phase === 'tutorial' ? g.tut.step : 0;
  if (tutStep > lastTutStep && TUT_CHEERS[tutStep]) cheerFor(...TUT_CHEERS[tutStep], 2000);
  lastTutStep = tutStep;
  const actZone = (g.phase === 'play' || g.phase === 'tutorial') && !g.busy ? actionableZone(zones, nowIn, fired) : null;
  const actionable = !!actZone, label = actZone?.label || '';
  if (label !== shownLabel) { shownLabel = label; applyActionLabel(label || undefined); }
  const hint = currentHint();
  const n = syncedCount(speakers, synced), total = speakers.length;
  const key = JSON.stringify([g.phase, g.light, hint, actionable, label, g.busy, phoneAudio(), n, total]);
  if (key !== sentState && send({ t: 'state', phase: g.phase, light: g.light, hint, actionable, label, busy: g.busy, phoneAudio: phoneAudio(), synced: n, total })) sentState = key;
}

// Phone audio mode: tell the phone which film runs and where, so it plays the matching <Film>.m4a in sync.
// Sent on every change and once a second while a film plays (also catches a phone that joins mid-film).
// A synced phone message is the other way round: the phone leads, so the TV stays quiet about it.
let avKey = '', avSentAt = 0;
function syncPhoneAudio(now) {
  // the idle video is silent (the background music plays instead), so the phone gets the music there too
  const el = !phoneAudio() ? null : !introVid.hidden ? introVid : partyOn ? bgm : !actVid.hidden ? (actSynced ? null : actVid)
    : !loseVid.hidden ? loseVid : bgm;
  const playing = !!el && !el.paused && !el.ended;
  const file = playing ? el.dataset.file : null; // with extension, so the phone fetches exactly this file
  const vol = el === bgm ? Math.round(bgm.volume * 20) / 20 : 1; // music fades and ducks on the phone like on the TV
  const key = `${file}|${vol}`;
  if (key === avKey && (!playing || now - avSentAt < 1000)) return;
  if (send({ t: 'av', file, time: playing ? el.currentTime : 0, vol })) { avKey = key; avSentAt = now; }
}

// The speaker mix while the room shows: gains from where the player stands, level 1 in the room, ducked while a
// sequence waits on the phone, 0 under a film and outside the room. Phone audio: this TV stays silent and the
// phone mixes the same way from `mix` (sent on change and once a second; once more with level 0 on leaving).
// ponytail: fixed duck level; an admin slider if it needs tuning on site
const ROOM = new Set(['calibrate', 'tutorial', 'play']), MIX_DUCK = 0.25;
const DUCK_STEPS = new Set(['tvVideo', 'phoneMessage', 'call', 'playlist']); // not sync, done, wait, hint
const round20 = (v) => Math.round(v * 20) / 20;
let mixKey = '', mixSentAt = 0, engineKey = '';
function speakerMix(now) {
  const room = ROOM.has(g.phase);
  const pos = scene.playerPos();
  const gains = room ? speakerGains(speakers, pos, synced) : null;
  if (gains) { const pans = speakerPans(speakers, pos, pos.yaw); for (const id in gains) gains[id].push(pans[id]); } // [own, home, pan]
  const level = !room || partyOn || !actVid.hidden || filmBlack > 0 ? 0 : g.busy && DUCK_STEPS.has(stepType) ? MIX_DUCK : 1;
  const volume = Number(settings?.mixVolume ?? 1); // sent along, so the phone follows admin changes live
  const key = JSON.stringify([gains && Object.values(gains).map((v) => v.map(round20)), level, volume]);
  // the engine only hears about changes (its ramps smooth the 0.05 steps)
  const tvLevel = tvSilent() ? 0 : level * volume;
  if (`${key}|${tvLevel}` !== engineKey) {
    engineKey = `${key}|${tvLevel}`;
    if (gains) mix.setGains(gains, now < syncFadeUntil ? SYNC_FADE_MS / 1000 : 0.15);
    mix.setLevel(tvLevel);
  }
  if (!phoneAudio()) return;
  if (key === mixKey && (!room || now - mixSentAt < 1000)) return;
  if (send({ t: 'mix', gains: gains ?? {}, level, volume })) { mixKey = key; mixSentAt = now; }
}

// Idle loop crossfade; intro: picture fades to black in its last seconds (sound keeps playing), then black → 3D.
// Background music on the idle and end screens (in the 3D room the speaker mix plays instead): fades in and out,
// off during zone films. Starts from the top for every new round.
// ponytail: fixed levels; admin sliders if they need tuning on site
const BGM_VOL = 0.5, BGM_DUCK = 0.12, BGM_FADE_S = 1.5;
let bgmAt = 0;
function backgroundMusic(now) {
  const room = (partyOn && g.phase === 'play') || (['idle', 'won'].includes(g.phase) && actVid.hidden && filmBlack === 0);
  // the party song continues the end film's sound, so it plays at film level (full), not as quiet background
  const target = !room ? 0 : ricoNotice() ? BGM_DUCK : bgm.dataset.file === PARTY_SONG ? 1 : BGM_VOL;
  const step = Math.min(1, (now - (bgmAt || now)) / 1000 / BGM_FADE_S) * BGM_VOL;
  bgmAt = now;
  const d = target - bgm.volume;
  bgm.volume = Math.max(0, Math.min(1, bgm.volume + Math.sign(d) * Math.min(Math.abs(d), step)));
  if (target > 0 && bgm.paused) { if (bgm.volume === 0 && g.phase === 'idle') bgm.currentTime = 0; play(bgm); } // the party song keeps its place
  else if (target === 0 && bgm.volume === 0 && !bgm.paused) bgm.pause();
}
function videos(now) {
  const s = settings; // live values, so the fades can be tuned from the admin page without a new game
  if (g.phase === 'idle' || g.phase === 'won') idleLoop.tick(s.idleCrossfadeSeconds);
  idleA.volume = idleB.volume = 0; // the idle video stays silent, the background music plays instead
  let black = 0;
  if (g.phase === 'intro' && preIntroFrom) {
    const t = (now - preIntroFrom) / 1000;
    black = Math.min(1, t / PRE_FADE);
    for (const v of [idleA, idleB]) v.volume = Math.min(v.volume, Math.max(0, 1 - black)); // sound fades too
    if (t >= PRE_FADE) idleLoop.stop();
    if (t >= PRE_FADE + PRE_TEXT) {
      preIntroFrom = 0;
      introVid.hidden = false;
      if (introVid.error || !introVid.dataset.file) endIntro();
      else play(introVid);
    }
  } else if (g.phase === 'intro') {
    const left = introVid.duration - introVid.currentTime;
    black = s.introVideoFadeSeconds > 0 && left >= 0 ? 1 - left / s.introVideoFadeSeconds : 0;
  } else if (sceneFadeFrom) {
    black = s.introSceneFadeSeconds > 0 ? 1 - (now - sceneFadeFrom) / 1000 / s.introSceneFadeSeconds : 0;
    if (black <= 0) sceneFadeFrom = 0;
  }
  if (ricoNotice()) black = Math.max(black, NOTICE_DIM);
  backgroundMusic(now);
  speakerMix(now);
  const step = Math.min(1, (now - (lastVideosAt || now)) / FILM_FADE_MS), d = filmBlack - filmBlackShown;
  filmBlackShown += Math.sign(d) * Math.min(Math.abs(d), step);
  lastVideosAt = now;
  black = Math.max(black, filmBlackShown);
  syncPhoneAudio(now);
  const v = String(Math.max(0, Math.min(1, black)));
  if ($('black').style.opacity !== v) $('black').style.opacity = v;
}

// a Rico message or call is waiting on the phone (and no TV film runs): dim the game, say so big in the middle
const NOTICE_DIM = 0.75;
const ricoNotice = () => g?.phase === 'play' && g.busy && actVid.hidden && !!waitText;

const text = (id, v) => { const el = $(id); if (el.textContent !== v) el.textContent = v; };

// which Figma overlay fits the game right now ('' = none, the live texts show). Solo keeps its own texts (stick, no QR).
function overlayKey(phase, actionable, cheering) {
  if (replaced || SOLO) return '';
  const n = syncedCount(speakers, synced), all = speakers.length > 0 && n >= speakers.length;
  if (phase === 'idle') return '03';
  if (phase === 'intro') return '04';
  if (phase === 'calibrate') return '05';
  if (phase === 'tutorial') return cheering ? { 2: '07', 3: '09' }[g.tut.step] ?? '' : ['06', '08', '10'][g.tut.step - 1] ?? '';
  if (phase === 'won') return g.phaseTime >= WON_QR_S ? '03' : '22'; // party, then the QR for the next player
  if (phase !== 'play') return '';
  if (!actVid.hidden) { // the door film: the voucher part says "check your phone"
    const t = actVid.currentTime;
    return actVid.dataset.file !== lastEndFilm ? '' : t >= VOUCHER_PART[0] && t < VOUCHER_PART[1] ? '23' : '22';
  }
  if (cheering && !all) return '13';
  if (g.busy) {
    if (stepType === 'sync' || (stepType === 'done' && !partyOn)) return all ? '16' : '13';
    if (stepType === 'done') return '19';
    if (stepType === 'phoneMessage' || stepType === 'call') return '17';
    if (stepType === 'playlist') return '18';
  }
  if (all) return actionable ? '21' : '20';
  return actionable ? (n ? '15' : '12') : (n ? '14' : '11');
}
let shownOv = '';
function showOverlay(k) {
  if (k === shownOv) return;
  shownOv = k;
  const el = $('ovl');
  el.hidden = !k;
  if (k) el.src = assetUrl(assetPath(ovFile(k)));
}
const show = (id, on) => { const el = $(id); if (el.hidden === on) el.hidden = !on; };

function overlays(now) {
  const phase = g?.phase ?? 'idle';
  const actionable = (phase === 'play' || phase === 'tutorial') && !g.busy && !!actionableZone(zones, nowIn, fired);
  const playSub = phase !== 'play' ? '' : !g.busy ? currentHint() || 'Find the glowing spot.' : actVid.hidden ? waitText || activeHint() : '';
  const [msg, sub] = {
    idle: ['', SOLO && !phone ? 'Connecting …' : ''], // the idle video carries the pitch and the "scan" call, nothing under the QR
    intro: preIntroFrom && now - preIntroFrom >= PRE_FADE * 1000 ? ['Get ready.', 'Party tonight – and you set it up.'] : ['', ''],
    calibrate: ['', 'Point your phone at the cross and switch on the flashlight'],
    tutorial: (SOLO ? [
      ['1/3 · Look around', 'Push the stick left or right to turn.'],
      ['2/3 · Walk', 'Push the stick up to walk forward – pull it down to walk back.'],
    ] : [
      ['1/3 · Look around', 'Point your flashlight at the left or right edge of the screen to turn.'],
      ['2/3 · Walk', 'Push the slider up to walk forward – pull it down to walk back.'],
    ]).concat([['3/3 · Find the glowing spots', 'Walk into a room and press SYNC.']])[(g?.tut?.step ?? 1) - 1],
    play: ricoNotice() ? [waitText, SOLO ? '' : 'Check your phone.'] : ['', playSub],
    timeout: ['Time’s up. The party starts without you.', ''],
    // end screen: first the party with the voucher hint; once the QR is up (WON_QR_S) the invite for the next player
    won: SOLO ? ['PARTY STARTED.', 'Your voucher is in the chat 💬']
      : (g?.phaseTime ?? 0) >= WON_QR_S ? ['', 'Scan the code – the next party starts with you!'] : ['PARTY STARTED.', 'Check your phone.'],
  }[phase] ?? ['', ''];
  // praise first, then the usual instructions
  const cheering = !!cheer && (phase === 'tutorial' || phase === 'play') && now - cheer.from < cheer.ms;
  const ov = overlayKey(phase, actionable, cheering);
  showOverlay(ov); // a Figma overlay carries all texts of its state: the live ones stay empty
  text('msg', cheering || ov ? '' : msg);
  text('sub', cheering || ov ? '' : sub);
  show('congrats', cheering && !ov);
  if (cheering) {
    text('congratsBig', cheer.big);
    text('congratsSub', cheer.sub);
    $('congrats').style.animationDuration = `${cheer.ms}ms`;
  }
  document.body.classList.toggle('tutorial', phase === 'tutorial');
  // tutorial pictures on the right: the phone for turning and walking, a glowing spot for step 3
  const tutStep = phase === 'tutorial' && !cheering ? g.tut.step : 0;
  show('tutPhone', !SOLO && (tutStep === 1 || tutStep === 2));
  if (tutStep) $('tutPhone').dataset.step = tutStep;
  show('cross', phase === 'calibrate');
  // aim cursor while playing; big and red with "ACTION!" when an action zone can be triggered
  const aimOn = ACTIVE.has(phase) && actVid.hidden;
  show('reticle', aimOn);
  if (aimOn) {
    $('reticle').style.transform = `translate(${(aim.x + 1) / 2 * innerWidth}px, ${(1 - aim.y) / 2 * innerHeight}px)`;
    $('reticle').classList.toggle('hot', actionable);
  }
  const clock = ACTIVE.has(phase) && g.settings.totalSeconds > 0 && actVid.hidden;
  const rooms = phase === 'play' && actVid.hidden && speakers.length > 0;
  show('hud', (clock || rooms) && !ov);
  show('time', clock);
  if (clock) text('time', `${Math.max(0, Math.ceil(g.timeLeft))} s`);
  show('rooms', rooms);
  if (rooms) text('rooms', `Rooms in sync ${syncedCount(speakers, synced)}/${speakers.length}`);
  const status = replaced ? 'This TV page is now active in another window.' : !phone && phase !== 'idle' && phase !== 'won' ? (SOLO ? 'Connection lost …' : 'Phone disconnected') : '';
  text('status', status);
  show('status', !!status);
  // own phones: the QR is always up on idle (and on the end screen) so the next player can scan right away
  const qrFree = phase === 'idle' || (phase === 'won' && g.phaseTime >= WON_QR_S); // end screen: party first, then the QR
  show('qr', !SOLO && !replaced && !!sessionId && ((qrFree && (ownPhones() || !phone)) || now < qrUntil));
  if (SOLO) {
    show('solo', ACTIVE.has(phase));
    $('soloAction').classList.toggle('busy', !!g?.busy); // only ACTION is off during a sequence: walking and turning keep going
    $('soloAction').classList.toggle('glow', actionable);
    $('soloLight').classList.toggle('on', !!g?.light);
    show('soloStart', phone && qrFree);
    text('soloStart', phase === 'won' ? 'PLAY AGAIN' : 'START');
    show('soloChat', phoneFrame.hidden && !!phoneFrame.getAttribute('src'));
  }
  // setup hint for whoever starts the TV: until fullscreen is on and the sound is unlocked (solo: START does both)
  const setupNeeded = !SOLO && !replaced && ((canFullscreen && !fillsScreen()) || soundBlocked());
  show('fsHint', setupNeeded);
  text('fsHint', canFullscreen && !fillsScreen() ? 'Click here: fullscreen + sound 🔊' : 'Click here once for sound 🔊');
  $('fullscreen').classList.toggle('attention', setupNeeded);
}

// ponytail: dev aid. Fakes the phone from the console (santa.send({t:'btn',name:'start'})), or with /?dev the keyboard:
// WASD = joystick, arrows = aim, Space = ACTION, L = light, Enter = start, N = newGame, R = recalibrate, Q = showQr,
// H = hangUp, P = playlist Play, O / E = the last Rico message was opened / its video ended.
window.santa = { send: handle, get game() { return g; }, set game(v) { g = v; }, get scene() { return scene; }, get fired() { return fired; }, get session() { return sessionId; } };
const keys = new Set(), BTN = { ' ': 'action', l: 'light', Enter: 'start', n: 'newGame', r: 'recalibrate', q: 'showQr', h: 'hangUp', p: 'playlist' };
const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
if (DEV) addEventListener('keydown', (e) => {
  if (!phone) handle({ t: 'phone', connected: true });
  const k = keyName(e);
  if (!e.repeat && BTN[k]) handle({ t: 'btn', name: BTN[k] });
  if (!e.repeat && (k === 'o' || k === 'e')) handle({ t: k === 'o' ? 'opened' : 'ended', id: lastMsgId });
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
