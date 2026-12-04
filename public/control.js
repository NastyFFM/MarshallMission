import { preload } from './preload.js';
import { createMix } from './audio-mix.js';

const $ = (id) => document.getElementById(id);
const text = (id, v) => { if ($(id).textContent !== v) $(id).textContent = v; };
const sid = new URLSearchParams(location.search).get('s');
const RICO = location.pathname === '/rico'; // installed web app: chat only, no TV session
// embed: inside the phone-only game (/?mode=solo) as its phone – chat, viewer and call only; the game page sends the buttons
const EMBED = new URLSearchParams(location.search).has('embed');
document.body.classList.toggle('embed', EMBED);
let embedShown = null;
const LIVE = new Set(['calibrate', 'tutorial', 'play']);
const TEXT = { intro: 'LOOK AT THE TV', timeout: 'TIME’S UP!', won: 'YOU DID IT! LOOK AT THE TV' };
// the playlist on the phone (Figma "playlist"): what the party plays
const TRACKS = [['Back In Black', 'AC/DC'], ['Rebel Rebel', 'David Bowie'], ['Barracuda', 'Heart'], ['London Calling', 'The Clash'],
  ['Born to Be Wild', 'Steppenwolf'], ['Should I Stay or Should I Go', 'The Clash']];

const DEFAULTS = { deviceMode: 'own', chatAvatar: 'band_avatar.jpg', chatName: 'The Frontman', actionLabel: 'SYNC', shopUrl: 'https://www.marshall.com/' };
let settings = { ...DEFAULTS };
let state = { phase: 'idle', light: false };
let dead = null;
// pid tells the server whether a reconnect is this phone again or a new player (who must not get the old voucher)
let pid = '';
try { pid = localStorage.getItem('santa.pid') || ''; if (!pid) localStorage.setItem('santa.pid', pid = crypto.randomUUID()); } catch {}
if (!pid) pid = Math.random().toString(36).slice(2);
// opened by scanning the QR (not a reload): a winner scanning again plays a new round
let fresh = performance.getEntriesByType?.('navigation')[0]?.type !== 'reload';
let ws = null, orient = null, jx = 0, jy = 0, lastSent = 0;
let version = '', reloadPending = false; // new front-end on the server → reload on the START screen
// the server resends the voucher on every reconnect after a win; it goes into the chat only once (survives reload)
const VOUCHER_KEY = `voucherSeen:${sid}`;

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
  mix?.unlock(); // the speaker mix's AudioContext: every real tap (START, sound on, …) resumes it if the phone suspended it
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
addEventListener('contextmenu', (e) => { if (!e.target.closest?.('#viewer')) e.preventDefault(); }); // viewer: long press = save

// true only if the message really went out (a closed or reconnecting socket drops it)
const send = (m) => { if (ws?.readyState !== WebSocket.OPEN) return false; ws.send(JSON.stringify(m)); return true; };

function btn(name) {
  if (name === 'start' || name === 'newGame') {
    try { sessionStorage.removeItem(VOUCHER_KEY); } catch {}
    for (const e of chat) e.stale = true; // messages of the last round no longer report opened/ended to the TV
    saveChat();
    if (EMBED) chatOpen = false; // the new round's game shows, not last round's chat
    if (incoming) { incoming = null; silence(); }
  }
  send({ t: 'btn', name });
  wakeLock();
  render();
}

function connect() {
  if (RICO || document.hidden || ws?.readyState <= WebSocket.OPEN) return;
  if (!sid) { dead = 'Please scan the QR code again'; return render(); }
  $('status').textContent = 'Connecting …';
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=phone&s=${encodeURIComponent(sid)}&p=${encodeURIComponent(pid)}${fresh ? '&fresh=1' : ''}`);
  fresh = false; // only the very first connect after opening the page counts as a new scan
  ws.onopen = () => { $('status').textContent = ''; flush(); }; // opened/ended that got lost while offline
  ws.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'state') {
      // a message sequence just ended during play: back to the controller (a video does this itself on close)
      // ponytail: 5 s so Rico's last text can still be read; a new message, a viewer or a new sequence keeps it open
      clearTimeout(chatCloseTimer);
      if (state.busy && !m.busy && m.phase === 'play') chatCloseTimer = setTimeout(() => {
        if (!viewing && !state.busy && state.phase === 'play') { chatOpen = false; render(); }
      }, 5000);
      onMixState(m);
      const wasBusy = state.busy;
      state = m;
      if (m.phase === 'idle' && call) endCall();
      if (m.phase !== 'play' || (wasBusy && !m.busy)) playlist = null; // the TV's playlist step ended (Play, timeout or abort)
    }
    else if (m.t === 'mix') onMix(m);
    else if (m.t === 'playlist') onPlaylist(m);
    else if (m.t === 'av') return syncFilm(m); // TV → phone: { file, time } film sound
    else if (m.t === 'msg') onMsg(m);
    else if (m.t === 'call') startCall(m.file);
    else if (m.t === 'callEnd') endCall();
    else if (m.t === 'voucher') onVoucher(m);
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

// Rico's media (message videos/images, voucher) come preloaded as blob URLs once the page is ready, so they start without buffering
let preloaded = (p) => p;
const asset = (f) => preloaded(`/assets/${encodeURI(f)}`);

// ---- Rico chat: history from /api/chat (seed, read-only), then rico.chat in localStorage
// rico.chat entries: { from: 'rico'|'me', text, kind: 'text'|'image'|'video', file, at } (+ id, sid, sync, opened/openedSent, ended/endedSent, stale for
// TV messages of a running game; actions: true marks the message the #ricoActions buttons go under)
let history = [], chat = [], chatOpen = false, chatCloseTimer = 0;
try { chat = JSON.parse(localStorage.getItem('rico.chat')) || []; if (!Array.isArray(chat)) chat = []; } catch {}
function saveChat() { try { localStorage.setItem('rico.chat', JSON.stringify(chat)); } catch {} }
function addChat(e) { chat.push({ from: 'rico', text: '', kind: 'text', file: '', at: new Date().toISOString(), ...e }); saveChat(); renderChat(); }
const hhmm = (at) => { const d = new Date(at); return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); };
const toBottom = () => { if (chatOpen) $('chatList').scrollTop = $('chatList').scrollHeight; };
function renderChat() {
  const list = $('chatList');
  const actions = $('ricoActions') || Object.assign(document.createElement('div'), { id: 'ricoActions' }); // keep what Task 8 put in
  const all = [...history.map((h) => ({ ...h, kind: h.image ? 'image' : 'text', file: h.image || '' })), ...chat];
  let last = all.findLastIndex((e) => e.actions);
  if (last < 0 && RICO) last = all.length - 1; // web app on a fresh phone (empty localStorage): buttons still reachable
  list.replaceChildren();
  if (!all.length && RICO) list.append(actions);
  all.forEach((e, i) => {
    const me = e.from === 'me' ? ' me' : '';
    // the group chat: seed messages name who of the legends wrote them (jimi → Jimi)
    if (!me && e.from && e.from !== 'rico') list.append(Object.assign(document.createElement('div'), { className: 'from', textContent: e.from[0].toUpperCase() + e.from.slice(1) }));
    const b = Object.assign(document.createElement('div'), { className: `bubble${me}` });
    if (e.file && (e.kind === 'image' || e.kind === 'video')) {
      const vid = e.kind === 'video';
      const m = document.createElement(vid ? 'video' : 'img');
      if (vid) Object.assign(m, { muted: true, playsInline: true, preload: 'metadata' });
      m.addEventListener(vid ? 'loadedmetadata' : 'load', toBottom);
      m.src = asset(e.file) + (vid ? '#t=0.1' : ''); // #t: iPhone shows the first frame as preview
      const wrap = Object.assign(document.createElement('div'), { className: `media${vid ? ' vid' : ''}` });
      wrap.append(m);
      wrap.addEventListener('click', () => openViewer(e));
      b.append(wrap);
    }
    if (e.kind === 'voucher') b.append(voucherCard(e));
    else if (e.text) b.append(e.text);
    list.append(b, Object.assign(document.createElement('div'), { className: `time${me}`, textContent: hhmm(e.at) }));
    if (i === last) list.append(actions);
  });
  toBottom();
}
// a TV message of this game that the TV still waits for
// opened/ended = it happened on the phone; *Sent = the TV got it. flush() (re)sends what's missing, also on reconnect.
const current = (e) => e.id != null && e.sid === sid && !e.stale;
function flush() {
  for (const e of chat) {
    if (!current(e)) continue;
    if (e.opened && !e.openedSent) e.openedSent = send({ t: 'opened', id: e.id });
    if (e.ended && !e.endedSent) e.endedSent = send({ t: 'ended', id: e.id });
  }
  saveChat();
}
function opened(e) { if (!current(e) || e.opened) return false; e.opened = true; flush(); return true; }
// a push the player tapped arrives as /rico?m={"text","image"}: untrusted, so text stays text and the image must be a plain asset name
function takePush() {
  const raw = new URLSearchParams(location.search).get('m');
  if (raw == null) return;
  window.history.replaceState(null, '', '/rico'); // a reload must not add it again
  let m = {};
  try { m = JSON.parse(raw) || {}; } catch {}
  addPush(m);
}
// also posted by sw.js when /rico is already open
function addPush(m) {
  m = m && typeof m === 'object' ? m : {};
  const text = typeof m.text === 'string' ? m.text.slice(0, 300) : '';
  const image = typeof m.image === 'string' && /^[A-Za-z0-9._-][A-Za-z0-9._/-]{0,119}$/.test(m.image) && !m.image.includes('..') ? m.image : '';
  if (text || image) addChat({ kind: image ? 'image' : 'text', file: image, text });
}

// ---- #ricoActions under "Keep this chat": install the web app, allow push (only on a tap)
// service worker only for the web app and after the win, not during the TV game
const regSw = () => navigator.serviceWorker?.register('/sw.js').catch(() => {});
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
const hint = (t) => Object.assign($('ricoHint'), { textContent: t, hidden: false });
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('install').hidden = true;
$('install').addEventListener('click', () => {
  if (!installEvt) return hint(/iPhone|iPad/.test(navigator.userAgent) ? 'Tap Share → Add to Home Screen' : 'Open the browser menu → Add to Home screen');
  installEvt.prompt();
  installEvt.userChoice.then((c) => { if (c.outcome === 'accepted') $('install').hidden = true; }).catch(() => {});
  installEvt = null;
});
$('notify').addEventListener('click', async () => {
  const b = $('notify');
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return hint('Add Legends on Tour to your home screen first, then open it from there.');
  b.disabled = true;
  try {
    if (await Notification.requestPermission() !== 'granted') { b.disabled = false; return hint('Notifications are blocked for this site.'); }
    await navigator.serviceWorker.register('/sw.js'); // a failed registration (e.g. untrusted cert) must throw, or `ready` never comes
    const reg = await navigator.serviceWorker.ready;
    const { key } = await (await fetch('/api/push/key')).json();
    const applicationServerKey = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    const r = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sub) });
    if (!r.ok) throw new Error(r.status);
    b.textContent = 'You\'ll hear from me.';
  } catch { b.disabled = false; hint('That didn\'t work – try again later.'); }
});

function openChat() {
  chatOpen = true;
  $('banner').hidden = true;
  chime.pause();
  for (const e of chat) if (e.kind === 'text') opened(e); // a text counts as opened once the chat shows it
  render();
  toBottom();
}

function onMsg({ id, kind, file, text, sync }) {
  kind = file && (kind === 'image' || kind === 'video') ? kind : 'text';
  addChat({ id, sid, kind, file: kind === 'text' ? '' : file, text: text || '', sync: !!sync });
  if (kind !== 'text') return ringIn(chat[chat.length - 1]); // video/picture: full-screen "incoming", tap plays it
  buzz(200);
  chime.currentTime = 0;
  chime.play().catch(() => {});
  if (chatOpen || EMBED) return openChat(); // embedded: no banner, the chat comes up over the game right away
  $('bannerText').textContent = { video: 'New video', image: 'New image' }[kind] || 'New message';
  $('banner').hidden = false;
}

let voucherShown = false; // once per page load the voucher opens the chat, also when it was already in it
// the voucher: "From the Legends" card with its image, the player's private code (tap = copy) and a button to the shop
const LOGO = 'marshall_logo.png'; // white script logo
function voucherCard(e) {
  const el = (tag, cls, txt) => Object.assign(document.createElement(tag), { className: cls, textContent: txt });
  const card = el('div', 'voucher');
  const code = el('button', 'vCode', e.code);
  code.append(el('small', '', 'tap to copy'));
  code.addEventListener('click', () => navigator.clipboard?.writeText(e.code).then(() => { code.lastChild.textContent = 'copied ✓'; }).catch(() => {}));
  const shop = Object.assign(el('a', 'vShop', 'Redeem on marshall.com ›'), { href: settings.shopUrl || DEFAULTS.shopUrl, target: '_blank', rel: 'noopener' });
  // the legends' photo fills the card behind the text (dark fade so the code stays readable); missing image: plain card
  if (e.file) card.style.backgroundImage = `linear-gradient(#0003, #000c 55%, #000e), url("${asset(e.file)}")`;
  const logo = Object.assign(document.createElement('img'), { className: 'vLogo', src: asset(LOGO), alt: 'Marshall' });
  logo.addEventListener('error', () => logo.remove());
  card.append(logo, el('p', 'vTitle', 'FROM THE LEGENDS'), ...(e.text ? [el('p', 'vText', e.text)] : []), el('p', 'vLabel', 'Your private voucher code'), code, shop);
  return card;
}
// the reward: "new message" rings first (Figma), OPEN MESSAGE shows the voucher screen with the player's private code
let reward = null, rewardOpen = false;
function onVoucher({ code, text, image }) {
  let seen = false;
  try { seen = sessionStorage.getItem(VOUCHER_KEY) === '1'; sessionStorage.setItem(VOUCHER_KEY, '1'); } catch {}
  reward = { code: code || '' };
  text = text || '';
  $('vCode').textContent = reward.code || 'MARSHALL15';
  if (!seen) {
    if (code) addChat({ kind: 'voucher', code, text, file: typeof image === 'string' ? image : '' });
    addChat({ text: "Keep this chat. We'll text you when we're back on tour.", actions: true });
    if (code) ringIn(chat[chat.length - 2]);
  } else rewardOpen = true; // reconnect after the win: straight to the voucher
  regSw();
  voucherShown = true;
}
$('vCode').addEventListener('click', () => navigator.clipboard?.writeText(reward?.code || '').then(() => { $('vSave').textContent = 'CODE COPIED ✓'; }).catch(() => {}));
$('vSave').addEventListener('click', () => {
  navigator.clipboard?.writeText(reward?.code || '').catch(() => {});
  window.open(settings.shopUrl || DEFAULTS.shopUrl, '_blank', 'noopener');
});

// ---- fullscreen viewer: image (Save/Share) or video (with sound; synced videos lead the TV via av)
const vid = $('viewerVid'), img = $('viewerImg');
let viewing = null, avTimer = null, blobUrl = '', shareFile = null;
function openViewer(e) {
  const isVid = e.kind === 'video', isVoucher = e.kind === 'voucher';
  viewing = { e, id: opened(e) && isVid ? e.id : null }; // id: a video of this round the TV waits for
  img.hidden = isVid || isVoucher; vid.hidden = !isVid; $('viewerTools').hidden = isVid || isVoucher; $('viewerProg').hidden = !isVid; $('viewerCall').hidden = !isVid;
  vid.muted = false; $('viewerMute').firstChild.textContent = '🔊';
  $('viewerCard').replaceChildren(...(isVoucher ? [voucherCard(e)] : []));
  $('viewerSub').textContent = isVid ? 'Video message' : isVoucher ? 'From the Legends' : 'Photo';
  $('viewerTime').textContent = hhmm(e.at);
  if (isVoucher) { /* the card is all */ }
  else if (isVid) {
    vid.src = asset(e.file);
    vid.play().catch(() => {}); // inside the tap, so sound is allowed
    if (e.sync && viewing.id != null) avTimer = setInterval(() => { if (!vid.paused) send({ t: 'av', id: viewing.id, time: vid.currentTime }); }, 500);
  } else {
    img.src = asset(e.file);
    prepImage(e.file);
  }
  render();
}
function endVideo() {
  clearInterval(avTimer);
  if (viewing?.id != null && !viewing.e.ended) { viewing.e.ended = true; flush(); } // videos only
}
function closeViewer() {
  const closing = viewing?.e;
  endVideo(); // closed early counts as ended, so the TV's sequence goes on
  vid.pause(); vid.removeAttribute('src'); vid.load();
  viewing = null;
  if (state.phase === 'play' && closing?.kind !== 'voucher') chatOpen = false; // back to the controller; after the voucher the chat stays
  render();
}
vid.addEventListener('ended', closeViewer);
// messenger-style player: tap pauses/plays, the bar shows the progress, ▶ while paused
vid.addEventListener('click', () => (vid.paused ? vid.play().catch(() => {}) : vid.pause()));
vid.addEventListener('timeupdate', () => {
  $('viewerBar').style.width = `${(vid.currentTime / vid.duration || 0) * 100}%`;
  if (viewing?.e.kind === 'video') text('viewerSub', `● Video message · ${mmss(vid.currentTime * 1000)}`); // call-style running time
});
$('viewerHangup').addEventListener('click', closeViewer);
$('viewerMute').addEventListener('click', () => { vid.muted = !vid.muted; $('viewerMute').firstChild.textContent = vid.muted ? '🔇' : '🔊'; });
for (const ev of ['play', 'pause', 'emptied']) vid.addEventListener(ev, () => { $('viewerPaused').hidden = !viewing || !vid.paused || vid.hidden; });
$('viewerPaused').addEventListener('click', () => vid.play().catch(() => {}));
vid.addEventListener('error', () => { if (viewing && vid.getAttribute('src')) closeViewer(); }); // failed video: skip it
async function prepImage(file) {
  const name = file.split('/').pop();
  Object.assign($('save'), { href: asset(file), download: name });
  $('share').hidden = true;
  try {
    const blob = await (await fetch(asset(file))).blob();
    if (viewing?.e.file !== file) return;
    URL.revokeObjectURL(blobUrl);
    $('save').href = blobUrl = URL.createObjectURL(blob);
    const f = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [f] })) { shareFile = f; $('share').hidden = false; }
  } catch {}
}
$('share').addEventListener('click', () => navigator.share({ files: [shareFile] }).catch(() => {}));
$('viewerClose').addEventListener('click', closeViewer);
$('banner').addEventListener('click', openChat);
$('openChat').addEventListener('click', openChat);
$('chatBack').addEventListener('click', () => { chatOpen = false; render(); });

// ---- the group's call (call { file }): ringing → answer plays /assets/<file> → hang up; callEnd from the TV closes it
// call: null | 'ringing' | 'talking' | 'ended' ('ended' until the TV sends callEnd)
const ring = new Audio(), voice = new Audio(), chime = new Audio(); // sources set after preloading (bottom of the file)
const SOUNDS = [[ring, '/assets/PhoneRinging.m4a'], [chime, '/assets/PhoneRinging.m4a']]; // chime: new-message sound
ring.loop = true;
// phone audio mode: the TV reports which film runs and where ({ t: 'av', file, time }); the phone plays the film's
// sound along: <file>.m4a if there is one (small, preloaded), else the file itself (streamed); also the background music
const film = new Audio();
const FILMS = ['IdleLoop', 'GameIntro', 'End']; // + the layout's intro and zone films (added after /api/layout)
let filmUrl = (f) => `/assets/${f}.m4a`; // after preloading: the .m4a's blob URL, or the film
let lastAv = null, soundOn = false; // soundOn: the player confirmed sound in phone audio mode (once per page load)
function syncFilm(av) {
  lastAv = av;
  const { file, time, vol = 1 } = av;
  if (!file) return film.pause();
  film.volume = Math.max(0, Math.min(1, vol));
  const src = filmUrl(file);
  if (film.dataset.file !== file) { film.dataset.file = file; film.src = src; }
  // the message took a moment to arrive; jump only when clearly off, small drift is not audible
  if (Math.abs(film.currentTime - (time + 0.05)) > 0.3) { try { film.currentTime = time + 0.05; } catch {} }
  if (film.paused) film.play().catch(() => {});
}
let call = null, callStart = 0, vibrate = null, ticker = null, incomingStop = 0;
const buzz = (p) => { if (navigator.userActivation?.hasBeenActive ?? true) navigator.vibrate?.(p); }; // Chrome blocks it before a real tap
function silence() {
  ring.pause(); voice.pause();
  clearInterval(vibrate); clearInterval(ticker); clearTimeout(incomingStop);
  buzz(0);
}
function startCall(file) {
  if (viewing) closeViewer(); // a running video stops (and counts as ended) before the call shows
  silence();
  if (file) voice.src = asset(file);
  call = 'ringing';
  ringing();
}
function ringing() {
  ring.currentTime = 0;
  ring.play().catch(() => {}); // the earlier START tap counts as user activation, so this normally plays
  buzz([800, 400]);
  vibrate = setInterval(() => buzz([800, 400]), 1200);
}
// ---- incoming video/picture/voucher: rings and vibrates full screen until the player taps it, then plays/shows it
let incoming = null;
function ringIn(e) {
  if (viewing) closeViewer();
  silence();
  incoming = e;
  // a video: Figma "incoming video call" (ACCEPT); the voucher or a picture: Figma "new message" (OPEN MESSAGE)
  const msg = e.kind !== 'video';
  $('incoming').classList.toggle('msg', msg);
  $('incomingTitle').textContent = msg ? 'NEW MESSAGE' : 'INCOMING VIDEO CALL';
  $('incomingInfo').textContent = msg ? 'YOU HAVE RECEIVED A MESSAGE' : 'INCOMING CALL...';
  ringing();
  incomingStop = setTimeout(silence, 30000); // ponytail: rings 30 s, the screen stays until tapped
  render();
}
function acceptIncoming() {
  if (!incoming) return;
  silence();
  const e = incoming;
  incoming = null;
  if (e.kind === 'voucher') { rewardOpen = true; render(); }
  else openViewer(e); // inside the tap, so the video starts with sound
}
$('incomingOpen').addEventListener('click', acceptIncoming);
$('incomingMsg').addEventListener('click', acceptIncoming);
function endCall() { silence(); call = null; }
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
// ---- phone audio mode: the speaker mix plays here (the TV sends `mix { gains, level }` from where the player stands)
// created on the first state with phoneAudio, so phones in TV-audio mode never decode the tracks
let mix = null, mixOn = false, mixSpeakers = [], homeTrack = '', syncFadeUntil = 0;
// SYNC_FADE_S mirrors SYNC_FADE_MS in tv.js (the `mix` message carries no ramp) – change both together
const SYNC_SOUND = 'audio/sync.m4a', SYNC_FADE_S = 1.5;
function onMixState(m) {
  if (m.phoneAudio && !mix && !RICO && mixSpeakers.length) {
    mix = createMix({ speakers: mixSpeakers, homeTrack, urlFor: asset, volume: Number(settings.mixVolume ?? 1) });
  }
  if (!m.phoneAudio || !LIVE.has(m.phase)) { mix?.stop(); mixOn = false; } // outside the room (idle, intro, won, timeout …)
  // a room joined the song: the sync sound here (not in solo – the game page plays it), gains fade slowly
  if (m.phoneAudio && state.synced != null && m.synced > state.synced) {
    mix?.playOnce(SYNC_SOUND);
    syncFadeUntil = performance.now() + SYNC_FADE_S * 1000;
  }
}
function onMix({ gains, level, volume }) {
  if (!mix) return;
  mix.setVolume(volume); // settings.mixVolume, live from the TV (ignored if missing)
  // only in the room and audible: the level-0 `mix` the TV sends on leaving must not restart the tracks
  if (!mixOn && LIVE.has(state.phase) && level > 0) { mix.start(); mixOn = true; }
  if (gains && typeof gains === 'object') mix.setGains(gains, performance.now() < syncFadeUntil ? SYNC_FADE_S : 0.15);
  if (Number.isFinite(level)) mix.setLevel(level);
}

// ---- party playlist: cover, title, tracks, Play → the TV starts the party song everywhere
// PLAYLIST_OPEN_MS mirrors openTimeoutMs in tv.js: the TV goes on after it, so the overlay closes too
let playlist = null, playlistTimer = 0;
const PLAYLIST_OPEN_MS = 60000;
function onPlaylist() { // the TV's title/cover/tracks are ignored: the phone shows the Figma playlist
  clearTimeout(playlistTimer);
  if (incoming) { silence(); incoming = null; } // the TV went on without the unanswered video message (it stays in the chat)
  const pl = playlist = { done: false };
  playlistTimer = setTimeout(() => { if (playlist === pl && !pl.done) { playlist = null; render(); } }, PLAYLIST_OPEN_MS);
}
$('tracks').replaceChildren(...TRACKS.map(([t, a], i) => {
  const li = document.createElement('li');
  li.append(Object.assign(document.createElement('i'), { textContent: String(i + 1).padStart(2, '0') }),
    Object.assign(document.createElement('b'), { textContent: t }), Object.assign(document.createElement('span'), { textContent: a }));
  return li;
}));
let plTick = 0;
$('plPlay').addEventListener('click', () => {
  if (!playlist || playlist.done) return;
  playlist.done = true;
  playlist.from = Date.now();
  btn('playlist');
  clearTimeout(playlistTimer);
  clearInterval(plTick);
  plTick = setInterval(render, 250); // NOW PLAYING: the time runs for the few seconds the screen stays
  playlistTimer = setTimeout(() => { playlist = null; clearInterval(plTick); render(); }, 3500);
});

const mmss = (ms) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

// a room just joined: the SYNC card shows success for a moment (Figma "sync success")
let syncedSeen = 0, syncOkUntil = 0;
function render() {
  $('showQr').hidden = settings.deviceMode !== 'provided'; // the QR is always on the TV in own-phone mode
  const p = state.phase;
  let view = null, msg = '';
  if (dead) msg = dead;
  else if (call === 'ringing' || call === 'talking') {
    view = 'call';
    $('callInfo').textContent = call === 'ringing' ? 'INCOMING CALL...' : mmss(Date.now() - callStart);
    $('answer').hidden = call !== 'ringing';
    $('hangup').hidden = call !== 'talking';
  }
  else if (p === 'idle') view = 'idle';
  else if (LIVE.has(p)) view = 'play';
  else if (p === 'won') { view = 'newGame'; msg = TEXT.won; }
  else msg = TEXT[p] ?? '';
  text('msg', msg);
  if (reloadPending && view === 'idle' && !chatOpen && !viewing && !incoming) return location.reload();
  for (const v of ['idle', 'play', 'newGame', 'call']) $(v).hidden = v !== view;
  $('newGame').hidden = view !== 'newGame' || settings.deviceMode !== 'provided'; // provided phones: the next player starts here
  if (p === 'intro' || p === 'calibrate' || p === 'tutorial') { reward = null; rewardOpen = false; } // a new round: the last win's voucher stays in the chat only
  // one screen at a time: call > video > ringing > playlist > voucher > note
  const covered = view === 'call' || !!viewing || !!incoming;
  const showReward = !!reward && rewardOpen && (p === 'won' || p === 'play') && !covered && !playlist;
  $('voucher').hidden = !showReward;
  $('note').hidden = !msg || showReward || covered || !!playlist;

  // controls: calibrate = CONNECT TO PHONE; play = WALK + SYNC (OPEN DOOR once every room plays the song)
  const calib = p === 'calibrate', total = state.total ?? 0, synced = state.synced ?? 0;
  if (synced > syncedSeen && p === 'play') syncOkUntil = Date.now() + 2500;
  syncedSeen = p === 'play' || p === 'tutorial' ? synced : 0;
  const ok = Date.now() < syncOkUntil, door = total > 0 && synced >= total && !ok; // the last SYNC shows its success first
  $('lamp').hidden = !calib;
  $('walk').hidden = calib;
  $('lamp').classList.toggle('on', !!state.light);
  $('lampLabel').textContent = state.light ? 'ON' : 'OFF';
  $('roomHead').hidden = door && !calib;
  $('nowPlaying').hidden = !door || calib;
  $('suiteBar').style.width = `${Math.max(8, (synced / ((total || 2) + 1)) * 100)}%`; // the door is the last step
  text('suiteLabel', `SUITE CONNECTION / ${String(Math.min(synced + 1, (total || 2) + 1)).padStart(2, '0')} OF ${String((total || 2) + 1).padStart(2, '0')}`);
  const act = $('action'), ready = !!state.actionable && !state.busy;
  act.hidden = calib;
  act.classList.toggle('done', ok);
  act.classList.toggle('ready', ready && !ok);
  act.classList.toggle('off', !ready && !ok);
  text('actionSub', door ? 'THE PARTY PEOPLE ARE HERE' : 'SPEAKER CONNECTION');
  text('actionLabel', door ? 'OPEN DOOR' : ok ? 'SPEAKER SYNCED' : 'SYNCHRONIZE SPEAKER');
  const h = $('hint');
  h.className = `t hint${calib ? '' : ok ? ' done' : ready ? ' ready' : ''}`;
  text('hint', calib ? 'POINT YOUR PHONE AT THE CROSS' : ok ? 'SUCCESS — SYNCHRONIZATION COMPLETED'
    : door ? (ready ? 'AT THE DOOR — TAP TO OPEN' : 'MOVE CLOSER TO THE DOOR') : ready ? 'SPEAKER IN RANGE — TAP TO SYNC' : 'MOVE CLOSER TO A SPEAKER TO SYNC');
  if (ok) setTimeout(render, 2600);
  if ((view !== 'play' || covered || playlist || showReward) && walking) walkUp(); // a screen on top: stop walking

  $('playlist').hidden = !playlist || covered;
  if (covered || playlist || showReward) for (const v of ['idle', 'play', 'newGame']) $(v).hidden = true; // the screens are see-through (Figma frame behind)
  if (playlist) {
    const on = !!playlist.done, t = on ? Date.now() - playlist.from : 0;
    $('playlist').classList.toggle('on', on);
    text('plState', on ? 'NOW PLAYING' : 'READY TO PLAY');
    text('plTime', `${mmss(t)} / 03:42`);
    $('plBar').style.width = `${Math.min(100, t / 2220)}%`;
    $('tracks').firstChild?.classList.toggle('now', on);
  }
  $('chat').hidden = !chatOpen;
  $('chatBack').hidden = RICO;
  $('openChat').hidden = !RICO;
  $('viewer').hidden = !viewing;
  $('incoming').hidden = !incoming || call === 'ringing' || call === 'talking';
  // footer label of the Figma frame
  text('footLabel', !$('incoming').hidden ? ($('incoming').classList.contains('msg') ? 'MESSAGE' : 'INCOMING CALL') : view === 'call' ? 'INCOMING CALL'
    : playlist ? 'MUSIC' : showReward ? 'YOUR REWARD' : view === 'play' ? 'CONTROLS' : 'WELCOME');
  const askSound = !!state.phoneAudio && !soundOn;
  $('soundOn').hidden = !askSound;
  $('start').hidden = askSound;
  text('volume', state.phoneAudio ? 'THE SOUND PLAYS ON YOUR PHONE – VOLUME UP' : 'VOLUME UP · TAKE CONTROL');
  const shown = chatOpen || !!playlist || !!viewing || !!incoming || call === 'ringing' || call === 'talking';
  if (EMBED && shown !== embedShown) { embedShown = shown; parent.postMessage({ show: shown }, location.origin); }
}
if (EMBED) addEventListener('message', (e) => {
  if (e.source !== parent || e.origin !== location.origin) return;
  if (typeof e.data?.btn === 'string') btn(e.data.btn);
  if (e.data?.open) openChat();
});

for (const b of document.querySelectorAll('[data-btn]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); btn(b.dataset.btn); });
}

// CONNECT TO PHONE (calibrate): switches the flashlight on – the TV takes the phone's aim as the middle
$('lamp').addEventListener('pointerdown', (e) => { e.preventDefault(); btn('light'); });
// ponytail: hold CONTROL THE ROOM 1 s = recalibrate (the old lamp's hold); invisible, for whoever runs the demo
let holdTimer = null;
$('recal').style.pointerEvents = 'auto';
$('recal').addEventListener('pointerdown', () => { holdTimer = setTimeout(() => { holdTimer = null; buzz(80); btn('recalibrate'); }, 1000); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('recal').addEventListener(ev, () => clearTimeout(holdTimer));

// WALK: held = forward (jy = -1), let go = stop; turning is done with the flashlight (jx stays 0)
const walkBtn = $('walk');
let walking = false;
function walkUp() {
  walking = false; jy = 0;
  walkBtn.classList.remove('on'); $('walkLabel').textContent = 'OFF';
  sendInput(performance.now());
}
walkBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault(); walkBtn.setPointerCapture(e.pointerId);
  walking = true; jy = -1;
  walkBtn.classList.add('on'); $('walkLabel').textContent = 'ON';
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) walkBtn.addEventListener(ev, () => { if (walking) walkUp(); });

function sendInput(now) {
  if (EMBED || !orient || !LIVE.has(state.phase) || ws?.readyState !== WebSocket.OPEN) return;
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

// a real tap (click): the sound unlock in onRealTap runs first, then the film's sound starts right here
$('soundOn').addEventListener('click', () => {
  soundOn = true;
  if (lastAv) syncFilm(lastAv);
  render();
});

const get = (u) => fetch(u, { signal: AbortSignal.timeout(3000) }).then((r) => r.json());
const [s, h, layout] = await Promise.all([get('/api/settings').catch(() => ({})), get('/api/chat').catch(() => []),
  RICO ? null : get('/api/layout').catch(() => null)]);
settings = { ...settings, ...s };
history = Array.isArray(h) ? h : [];
for (const el of document.querySelectorAll('.chatName')) el.textContent = settings.chatName || DEFAULTS.chatName;
if (settings.chatAvatar) { // round avatar everywhere; the initial "L" stays if the image fails
  const im = new Image();
  im.onload = () => { for (const a of document.querySelectorAll('.ava')) { a.style.backgroundImage = `url("${im.src}")`; a.classList.add('img'); } };
  im.src = asset(settings.chatAvatar);
}
const zoneActions = (layout?.zones ?? []).flatMap((z) => z.actions ?? []);
// phone audio: the intro and zone films' sound tracks (<film>.m4a) too
FILMS.push(...[layout?.videos?.intro, ...zoneActions.map((a) => (a.type === 'tvVideo' ? a.file : ''))].filter(Boolean).map((f) => f.replace(/\.\w+$/, '')));
mixSpeakers = Array.isArray(layout?.speakers) ? layout.speakers : [];
homeTrack = mixSpeakers.find((sp) => sp.home)?.track || 'audio/home.mp3'; // same fallback as the TV
const mixFiles = [...mixSpeakers.map((sp) => sp.track), homeTrack, SYNC_SOUND];
const filmPaths = [...new Set(FILMS)].map(filmUrl); // small; tried always, since each TV can switch to phone audio itself
// the files Rico sends during the game (phoneMessage actions) and the voucher, as asset() names them
const ricoFiles = [...zoneActions.map((a) => (a.type === 'phoneMessage' && a.kind !== 'text' ? a.file : a.type === 'playlist' ? a.cover : '')),
  settings.voucherImage, LOGO, ...mixFiles].filter(Boolean).map((f) => `/assets/${encodeURI(f)}`); // same paths as asset()
const assetUrl = RICO ? (p) => p : await preload([...new Set([...SOUNDS.map(([, p]) => p), ...filmPaths, ...ricoFiles])], (f) => { $('loaderBar').style.width = `${Math.round(f * 100)}%`; });
preloaded = assetUrl;
for (const [audio, p] of SOUNDS) audio.src = assetUrl(p);
{ // the TV may name the film with or without extension; no preloaded .m4a → stream the film itself
  const path = filmUrl;
  filmUrl = (f) => { const base = f.replace(/\.\w+$/, ''); const u = assetUrl(path(base)); return u.startsWith('blob:') ? u : `/assets/${base === f ? `${f}.mp4` : f}`; };
}
// iPhone only lets a sound play later if it was started once in a tap (START); that needs a source that
// surely exists – the ringtone; the first film message / call then swaps in the real track
film.src = voice.src = assetUrl('/assets/PhoneRinging.m4a');
$('loader').hidden = true;
if (RICO) {
  takePush();
  chatOpen = true;
  regSw();
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.t === 'push') { addPush(e.data); openChat(); } });
}
renderChat();
render();
wakeLock();
connect();
