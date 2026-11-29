const MODES = [['joystick', 'Joystick dreht'], ['edge', 'Bildrand dreht'], ['both', 'Beides']];
const DEVICE_MODES = [['own', 'Eigenes Handy der Spieler (QR immer sichtbar)'], ['provided', 'Gestelltes Handy (Fold am Stand)']];
const AUDIO_OUTPUTS = [['tv', 'TV / Laptop'], ['phone', 'Handy des Spielers (Tonspur <Film>.m4a)']];
const FIELDS = [
  ['deviceMode', 'Handy-Modus', DEVICE_MODES],
  ['controlMode', 'Steuerung', MODES],
  ['totalSeconds', 'Spielzeit (s, 0 = aus)'],
  ['endSeconds', 'Endscreen (s)'],
  ['idleTimeoutSeconds', 'Inaktiv-Timeout (s)'],
  ['deadzone', 'Deadzone (0–0,9)'], ['walkSpeed', 'Gehtempo (m/s)'], ['turnSpeed', 'Drehtempo (°/s)'],
  ['aimRangeDeg', 'Zielbereich (°)'], ['edgeZone', 'Bildrand-Zone (0,3–0,99)'],
  ['lookPitchDeg', 'Blick hoch/runter mit der Lampe (± °)'],
  ['invertPitch', 'Neigung invertieren'], // number of gifts = gift spots in the scene editor
  ['voucherCode', 'Gutscheincode'], ['voucherText', 'Gutschein-Text'], ['voucherImage', 'Gutschein-Bild', 'file'], ['chatAvatar', 'Chat-Avatar', 'file'],
  ['actionLabel', 'Knopf-Text (SYNC)'], ['chatName', 'Chat-Name'], ['shopUrl', 'Shop-Link (https)'],
  ['speakerModel', 'Box-Modell (GLB)', 'file', 'glb'], ['mixVolume', 'Box-Lautstärke (0–1)'],
  ['ambientLight', 'Raumlicht (0–1)'], ['lampIntensity', 'Taschenlampe Helligkeit (0–500)'],
  ['lampAngleDeg', 'Taschenlampe Größe (°, 5–60)'],
  ['idleCrossfadeSeconds', 'Idle-Loop Überblendung (s)'], ['introVideoFadeSeconds', 'Intro-Film Blende auf Schwarz (s)'],
  ['introSceneFadeSeconds', 'Blende Schwarz → 3D (s)'], ['muted', 'Ton aus (TV)'], ['audioOutput', 'Ton-Ausgabe der Filme', AUDIO_OUTPUTS],
  ['tutorial', 'Tutorial am Anfang (Drehen, Laufen, Blinken)'],
];
const $ = (id) => document.getElementById(id);
const inputs = {};
let types = {};
const fileSelects = [];
for (const [key, label, kind, fileKind = 'image'] of FIELDS) {
  const row = document.createElement('label');
  row.append(label);
  let el;
  if (kind === 'file') {
    el = document.createElement('select');
    el.dataset.kind = fileKind; // which /api/files kind the select lists
    if (fileKind === 'glb') el.add(new Option('(Platzhalter)', '')); // '' = built-in box
    fileSelects.push(el);
  } else if (Array.isArray(kind)) {
    el = document.createElement('select');
    for (const [v, t] of kind) el.add(new Option(t, v));
  } else {
    el = document.createElement('input');
  }
  inputs[key] = el;
  row.append(el);
  $('form').append(row);
}
function fill(s) {
  for (const [key, , kind] of FIELDS) {
    const v = s[key];
    if (v === undefined) continue;
    types[key] = typeof v;
    const el = inputs[key];
    if (typeof v === 'boolean') { el.type = 'checkbox'; el.checked = v; }
    else if (kind === 'file') { if (![...el.options].some((o) => o.value === v)) el.add(new Option(v, v)); el.value = v; }
    else if (!Array.isArray(kind)) { el.type = typeof v === 'number' ? 'number' : 'text'; el.step = 'any'; el.value = v; }
    else el.value = v;
  }
}
function collect() {
  const o = {};
  for (const key in inputs) {
    if (types[key] === undefined) continue;
    const el = inputs[key];
    o[key] = types[key] === 'boolean' ? el.checked : types[key] === 'number' ? Number(el.value) : el.value;
  }
  return o;
}
function say(msg, ok) { const s = $('status'); s.textContent = msg; s.className = ok ? 'ok' : 'err'; }
try { $('pw').value = sessionStorage.getItem('adminKey') || ''; } catch {}
$('save').onclick = async () => {
  try { sessionStorage.setItem('adminKey', $('pw').value); } catch {}
  try {
    const r = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', 'x-admin-key': $('pw').value },
      body: JSON.stringify(collect()),
    });
    if (r.status === 401) return say('Falsches Passwort', false);
    if (r.status === 503) return say('Kein Admin-Passwort am Server gesetzt (ADMIN_PASSWORD)', false);
    if (!r.ok) return say('Speichern fehlgeschlagen (' + r.status + ')', false);
    fill(await r.json());
    say('Gespeichert – gilt ab nächstem Spiel', true);
  } catch { say('Server nicht erreichbar', false); }
};
fetch('/api/files').then((r) => r.json()).then((fs) => {
  for (const el of [...fileSelects, $('pushImage')]) {
    for (const f of fs) if (f.kind === (el.dataset.kind || 'image') && ![...el.options].some((o) => o.value === f.name)) el.add(new Option(f.name, f.name));
  }
}).catch(() => {}).then(() => fetch('/api/settings', { headers: { 'x-admin-key': $('pw').value } }).then((r) => r.json()).then(fill).catch(() => say('Einstellungen nicht ladbar', false)));

// ---- Push: arrives on the phone as a Rico message (tap → /rico chat)
function pushSay(msg, ok) { Object.assign($('pushStatus'), { textContent: msg, className: ok ? 'ok' : 'err' }); }
const pushCount = () => fetch('/api/push/count', { headers: { 'x-admin-key': $('pw').value } })
  .then((r) => (r.ok ? r.json() : null)).then((j) => { $('pushCount').textContent = j ? j.count : '–'; }).catch(() => {});
$('pw').addEventListener('change', pushCount);
$('pushSend').onclick = async () => {
  try { sessionStorage.setItem('adminKey', $('pw').value); } catch {}
  try {
    const r = await fetch('/api/push/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': $('pw').value },
      body: JSON.stringify({ text: $('pushText').value, image: $('pushImage').value }),
    });
    if (r.status === 401) return pushSay('Falsches Passwort', false);
    if (r.status === 400) return pushSay('Text oder Bild angeben', false);
    if (!r.ok) return pushSay('Senden fehlgeschlagen (' + r.status + ')', false);
    const { sent, removed } = await r.json();
    pushSay(`Gesendet an ${sent}, ${removed} tote Abos entfernt`, true);
  } catch { pushSay('Server nicht erreichbar', false); }
  pushCount();
};
pushCount();
