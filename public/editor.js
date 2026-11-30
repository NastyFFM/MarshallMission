// Scene editor: upload files, place GLB model instances, the player's spawn, the walkable area, the speakers (Boxen)
// and the trigger zones with their action lists, and pick the idle/intro/lose videos. Saves the layout to the server; open TVs
// pick it up the next time they are idle.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { loadModel, placeModel, makeZoneBox, placeZoneBox, makeSpeakerMesh, placeSpeaker, rad } from './world.js';
import { zoneForm, fileSelect } from './editor-zones.js';
import { speakerForm } from './editor-speakers.js';

const $ = (id) => document.getElementById(id);
const deg = THREE.MathUtils.radToDeg;
const r3 = (v) => Math.round(v * 1000) / 1000;
const TILT = -0.2; // same as the game camera
const MAX_UPLOAD = 300 * 1024 * 1024;

const layout = await (await fetch('/api/layout')).json();
let files = [];

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x20242c);
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(5, 10, 7);
scene.add(sun, new THREE.GridHelper(20, 20, 0x667, 0x3a3f4a));
const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 200);
camera.position.set(6, 7, 9);
const orbit = new OrbitControls(camera, canvas);
const tc = new TransformControls(camera, canvas);
scene.add(tc);

// ---- editable items -------------------------------------------------------------------------------------------
const items = []; // { kind, label, obj, modes, ...kind data }
const add = (item) => { items.push(item); scene.add(item.obj); return item; };
const byKind = (k) => items.filter((i) => i.kind === k);
const nextId = (prefix) => { let n = 1; while (items.some((i) => i.id === prefix + n)) n++; return n; };
// helpers (spawn, zones, area corners) are drawn on top of the models, so they stay visible and clickable
// even inside a big room model
const onTop = (o) => o.traverse((m) => { if (m.material) { m.material.depthTest = false; m.renderOrder = 10; } });

function addModel(m) {
  const obj = new THREE.Group();
  placeModel(obj, m);
  loadModel(m.file).then((model) => model && obj.add(model));
  return add({ kind: 'model', id: m.id, file: m.file, label: `📦 ${m.file.replace(/\.glb$/i, '')} (${m.id})`, obj, modes: ['translate', 'rotate', 'scale'] });
}
layout.models.forEach(addModel);

// spawn: a red camera-ish marker at eye height, nose = viewing direction, with a post down to the floor
const spawn = new THREE.Group();
const nose = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 16), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
nose.rotation.x = -Math.PI / 2;
nose.position.z = -0.35;
const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
const post = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
spawn.add(nose, head, post);
spawn.position.fromArray(layout.spawn.pos);
spawn.rotation.y = rad(layout.spawn.yaw);
onTop(spawn);
add({ kind: 'spawn', label: '📍 Spieler-Start', obj: spawn, modes: ['translate', 'rotate'] });

// walkable area: two floor corners and the rectangle between them
const corner = (xz) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd400 }));
  m.position.set(xz[0], 0, xz[1]);
  onTop(m);
  return m;
};
add({ kind: 'boundsMin', label: '⬚ Begehbar: Ecke 1', obj: corner(layout.bounds.min), modes: ['translate'] });
add({ kind: 'boundsMax', label: '⬚ Begehbar: Ecke 2', obj: corner(layout.bounds.max), modes: ['translate'] });
const rect = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd400 }));
onTop(rect);
scene.add(rect);

// zone: translucent box with outline (the gizmo moves/scales the box), name as a sprite above it
function labelSprite(color = '#19e6d4') {
  const c = document.createElement('canvas'), tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.renderOrder = 11;
  s.scale.set(1.6, 0.3, 1);
  s.setText = (t) => {
    c.width = 512; c.height = 96;
    const g = c.getContext('2d');
    g.font = 'bold 54px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = '#000'; g.strokeText(t, 256, 48, 500);
    g.fillStyle = color; g.fillText(t, 256, 48, 500);
    tex.needsUpdate = true;
  };
  return s;
}
function addZone(zone) {
  const obj = makeZoneBox();
  obj.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x19e6d4 })));
  onTop(obj);
  placeZoneBox(obj, zone);
  const sprite = labelSprite();
  scene.add(sprite);
  return add({ kind: 'zone', id: zone.id, zone, obj, sprite, label: '', modes: ['translate', 'scale'] });
}
layout.zones.forEach(addZone);

// speaker: the placeholder box, its name above it and a wire sphere of its reach (shown while selected)
function addSpeaker(speaker) {
  const obj = makeSpeakerMesh();
  placeSpeaker(obj, speaker);
  const reach = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ wireframe: true, transparent: true, opacity: 0.35 }));
  reach.visible = false;
  reach.raycast = () => {}; // the sphere must not catch clicks meant for things inside it
  const sprite = labelSprite('#ffb066');
  sprite.position.y = 0.4;
  obj.add(reach, sprite);
  onTop(obj);
  return add({ kind: 'speaker', id: speaker.id, speaker, obj, reach, sprite, label: '', modes: ['translate'] });
}
(layout.speakers ?? []).forEach(addSpeaker);

// ---- objects → layout ------------------------------------------------------------------------------------------
let dirty = false;
function sync() {
  layout.models = byKind('model').map((i) => ({ id: i.id, file: i.file, pos: i.obj.position.toArray().map(r3), rotY: r3(deg(i.obj.rotation.y)), scale: i.obj.scale.toArray().map(r3) }));
  layout.spawn = { pos: spawn.position.toArray().map(r3), yaw: r3(deg(spawn.rotation.y)) };
  for (const k of ['boundsMin', 'boundsMax']) byKind(k)[0].obj.position.y = 0;
  const a = byKind('boundsMin')[0].obj.position, b = byKind('boundsMax')[0].obj.position;
  layout.bounds = { min: [r3(Math.min(a.x, b.x)), r3(Math.min(a.z, b.z))], max: [r3(Math.max(a.x, b.x)), r3(Math.max(a.z, b.z))] };
  const [x0, z0] = layout.bounds.min, [x1, z1] = layout.bounds.max;
  rect.geometry.setFromPoints([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new THREE.Vector3(x, 0.02, z)));
  post.scale.y = Math.max(0.01, spawn.position.y);
  post.position.y = -spawn.position.y / 2;
  for (const i of byKind('zone')) {
    const p = i.obj.position, s = i.obj.scale;
    const c = (v) => Math.min(60, Math.max(0.05, Math.abs(v))); // the server keeps 0.05–60 m
    s.set(c(s.x), c(s.y), c(s.z));
    i.zone.size = s.toArray().map(r3);
    i.zone.pos = [r3(p.x), r3(p.y - s.y / 2), r3(p.z)];
    i.sprite.position.set(p.x, p.y + s.y / 2 + 0.25, p.z);
  }
  for (const i of byKind('speaker')) {
    i.speaker.pos = i.obj.position.toArray().map(r3);
    i.reach.scale.setScalar(i.speaker.radius);
    i.reach.material.color.set(i.speaker.color);
  }
  labels();
  layout.zones = byKind('zone').map((i) => i.zone);
  layout.speakers = byKind('speaker').map((i) => i.speaker);
}
function labels() {
  for (const i of byKind('zone')) {
    const name = i.zone.name || i.zone.id;
    if (i.sprite.text !== name) { i.sprite.setText(name); i.sprite.text = name; }
    i.label = '🟦 ' + name;
  }
  for (const i of byKind('speaker')) {
    const name = i.speaker.name || i.speaker.id;
    if (i.sprite.text !== name) { i.sprite.setText(name); i.sprite.text = name; }
    i.label = `🔊 ${name}${i.speaker.home ? ' (Wohnzimmer)' : ''}`;
  }
}

// ---- selection, gizmo, fields -----------------------------------------------------------------------------------
let selected = null, mode = 'translate';
function listUI() {
  $('list').replaceChildren(...items.map((i) => {
    const b = document.createElement('button');
    b.textContent = i.label;
    b.classList.toggle('on', i === selected);
    b.onclick = () => select(i);
    return b;
  }));
}
function select(item) {
  selected = item;
  if (item) {
    if (!item.modes.includes(mode)) mode = item.modes[0];
    tc.attach(item.obj);
  } else tc.detach();
  for (const i of byKind('speaker')) i.reach.visible = i === item;
  applyMode();
  listUI();
  fieldsUI();
}
function applyMode() {
  tc.setMode(mode);
  const k = selected?.kind;
  tc.showX = tc.showZ = mode !== 'rotate'; // only turning around the vertical axis makes sense here
  tc.showY = mode === 'rotate' || !(k === 'boundsMin' || k === 'boundsMax');
  for (const b of $('modes').children) {
    b.classList.toggle('on', b.dataset.mode === mode);
    b.disabled = !!selected && !selected.modes.includes(b.dataset.mode);
  }
}
for (const b of $('modes').children) b.onclick = () => { if (!selected || selected.modes.includes(b.dataset.mode)) { mode = b.dataset.mode; applyMode(); } };

let uniform = true;
const scaleBefore = new THREE.Vector3();
function fieldsUI() {
  const f = $('fields');
  f.replaceChildren();
  if (!selected) return;
  const o = selected.obj, item = selected;
  const numIn = (value, onSet, step = 0.05) => {
    const el = document.createElement('input');
    el.type = 'number'; el.step = step; el.value = r3(value);
    el.oninput = () => { const v = parseFloat(el.value); if (Number.isFinite(v)) { onSet(v); changed(false); } };
    return el;
  };
  const row = (label, ...inputs) => {
    const l = document.createElement('label');
    if (inputs.length === 1) l.className = 'one';
    l.append(label, ...inputs);
    f.append(l);
  };
  if (item.kind === 'zone') {
    const z = item.zone, set = (key, i, min) => (v) => { z[key][i] = Math.max(min, v); placeZoneBox(o, z); };
    row('Position (Boden)', ...[0, 1, 2].map((i) => numIn(z.pos[i], set('pos', i, -100))));
    row('Größe (m)', ...[0, 1, 2].map((i) => numIn(z.size[i], set('size', i, 0.05))));
    const box = document.createElement('div');
    f.append(box);
    zoneForm(box, z, { zones: byKind('zone').map((i) => i.zone), speakers: byKind('speaker').map((i) => i.speaker), files, changed: () => { labels(); listUI(); markDirty(); } });
  } else {
    const flat = item.kind === 'boundsMin' || item.kind === 'boundsMax';
    const axes = flat ? ['x', 'z'] : ['x', 'y', 'z'];
    row(item.kind === 'spawn' ? 'Position (y = Augenhöhe)' : 'Position', ...axes.map((a) => numIn(o.position[a], (v) => { o.position[a] = v; })));
    if (item.modes.includes('rotate')) {
      row(item.kind === 'spawn' ? 'Blickrichtung °' : 'Drehung Y °', numIn(deg(o.rotation.y), (v) => { o.rotation.y = rad(v); }, 5));
    }
  }
  if (item.kind === 'model') {
    const scaleInputs = ['x', 'y', 'z'].map((a) => numIn(o.scale[a], (v) => {
      if (uniform) {
        o.scale.multiplyScalar(Math.max(0.01, v) / (o.scale[a] || 1));
        scaleInputs.forEach((el, i) => { if (i !== 'xyz'.indexOf(a)) el.value = r3(o.scale['xyz'[i]]); }); // keep the other fields in step
      } else o.scale[a] = Math.max(0.01, v);
    }));
    row('Skalierung', ...scaleInputs);
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = uniform;
    cb.onchange = () => { uniform = cb.checked; };
    row('Gleichmäßig', cb);
  }
  if (item.kind === 'speaker') {
    const box = document.createElement('div');
    f.append(box);
    speakerForm(box, item.speaker, { speakers: byKind('speaker').map((i) => i.speaker), files, changed: () => { sync(); listUI(); markDirty(); } });
  }
  if (DELETABLE.includes(item.kind)) {
    const del = document.createElement('button');
    del.textContent = { zone: 'Zone löschen', model: 'Modell löschen', speaker: 'Box löschen' }[item.kind];
    del.className = 'danger';
    del.onclick = removeSelected;
    f.append(del);
  }
}
const DELETABLE = ['model', 'zone', 'speaker'];
function markDirty() { if (!dirty) { dirty = true; say('Ungespeicherte Änderungen', false); } }
function changed(fromGizmo) {
  sync();
  if (fromGizmo) fieldsUI();
  markDirty();
}

tc.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !e.value;
  if (e.value) scaleBefore.copy(tc.object.scale);
});
tc.addEventListener('objectChange', () => {
  // uniform scaling of a model with the gizmo: follow whichever axis was dragged
  if (mode === 'scale' && uniform && selected?.kind === 'model') {
    const s = tc.object.scale, f = ['x', 'y', 'z'].map((a) => s[a] / scaleBefore[a]);
    const k = f.reduce((best, v) => (Math.abs(v - 1) > Math.abs(best - 1) ? v : best), 1);
    s.copy(scaleBefore).multiplyScalar(k);
  }
  changed(true);
});

// click in the view selects (a click, not an orbit drag or a gizmo grab)
let down = null, gizmoGrab = false;
tc.addEventListener('mouseDown', () => { gizmoGrab = true; });
canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => {
  const click = down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4;
  down = null;
  if (gizmoGrab) { gizmoGrab = false; return; }
  if (!click || playerView) return;
  const r = canvas.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.params.Line.threshold = 0.05; // zone outlines are lines; the 1 m default steals clicks from nearby models
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const objs = (models) => items.filter((i) => (i.kind === 'model') === models).map((i) => i.obj);
  const hit = ray.intersectObjects(objs(false), true)[0] ?? ray.intersectObjects(objs(true), true)[0]; // helpers win over the room
  let o = hit?.object;
  while (o && !items.some((i) => i.obj === o)) o = o.parent;
  select(items.find((i) => i.obj === o) ?? null);
});

const target = () => orbit.target.toArray().map(r3);
$('addModel').onclick = () => {
  const file = $('glbPick').value;
  if (!file) return say('Erst eine GLB-Datei hochladen', false);
  const item = addModel({ id: 'm' + nextId('m'), file, pos: target(), rotY: 0, scale: [1, 1, 1] });
  changed(false); select(item);
};
$('addZone').onclick = () => {
  const n = nextId('z');
  const item = addZone({ id: 'z' + n, name: 'Zone ' + n, pos: target(), size: [1.5, 2, 1.5], trigger: 'action', hint: 'Press SYNC', after: [], once: true, glow: true, actions: [] });
  changed(false); select(item);
};
$('addSpeaker').onclick = () => {
  if (byKind('speaker').length >= 8) return say('Höchstens 8 Boxen', false);
  const n = nextId('s');
  const item = addSpeaker({ id: 's' + n, name: 'Box ' + n, pos: target(), color: '#ff7300', track: '', radius: 6, bpm: 100, home: !byKind('speaker').length });
  changed(false); select(item);
};
function removeSelected() {
  if (!DELETABLE.includes(selected?.kind)) return;
  scene.remove(selected.obj);
  if (selected.sprite) scene.remove(selected.sprite);
  items.splice(items.indexOf(selected), 1);
  if (selected.kind === 'zone') for (const i of byKind('zone')) i.zone.after = i.zone.after.filter((id) => id !== selected.id);
  const speakers = byKind('speaker');
  if (selected.speaker?.home && speakers.length) speakers[0].speaker.home = true; // keep exactly one living room
  changed(false); select(null); // sync first so the list shows the moved living-room flag
}

addEventListener('keydown', (e) => {
  if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName)) return;
  const m = { w: 'translate', e: 'rotate', r: 'scale' }[e.key.toLowerCase()];
  if (m && (!selected || selected.modes.includes(m))) { mode = m; applyMode(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && (selected?.kind !== 'zone' || confirm(`Zone „${selected.zone.name || selected.id}“ mit allen Aktionen löschen?`))) removeSelected();
  if (e.key === 'Escape') select(null);
});

// ---- player view: look through the spawn camera exactly like the game starts --------------------------------------
let playerView = false, saved = null;
$('playerView').onclick = () => {
  playerView = !playerView;
  $('playerView').classList.toggle('on', playerView);
  $('playerView').textContent = playerView ? 'Zurück zum Editor' : 'Spieler-Sicht';
  orbit.enabled = !playerView;
  tc.visible = tc.enabled = !playerView;
  spawn.visible = !playerView;
  if (playerView) {
    saved = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
    camera.fov = 70;
    camera.position.copy(spawn.position);
    camera.rotation.set(TILT, spawn.rotation.y, 0, 'YXZ');
  } else {
    camera.fov = 60;
    camera.position.copy(saved.pos);
    camera.quaternion.copy(saved.quat);
  }
  camera.updateProjectionMatrix();
};

// ---- files: list, upload (picker or drag & drop), delete uploads --------------------------------------------------
const pw = () => { try { sessionStorage.setItem('adminKey', $('pw').value); } catch {} return $('pw').value; };
const upSay = (t) => { $('upStatus').textContent = t; };
const ERR = { 0: 'Server nicht erreichbar', 400: 'Dateityp nicht erlaubt', 401: 'Falsches Passwort', 413: 'zu groß (max. 300 MB)', 503: 'Kein Admin-Passwort am Server gesetzt' };

async function refreshFiles() {
  try { files = await (await fetch('/api/files')).json(); } catch { return upSay('Dateiliste nicht ladbar'); }
  $('files').replaceChildren(...files.map((f) => {
    const r = document.createElement('div');
    r.className = 'file';
    r.append(Object.assign(document.createElement('span'), { textContent: f.name, title: f.name }),
      Object.assign(document.createElement('small'), { textContent: `${f.kind} · ${(f.size / 1048576).toFixed(1)} MB` }));
    if (f.upload) r.append(Object.assign(document.createElement('button'), { textContent: '🗑', title: 'Upload löschen', onclick: () => removeFile(f.name) }));
    return r;
  }));
  const pick = $('glbPick'), keep = pick.value;
  pick.replaceChildren(...files.filter((f) => f.kind === 'glb').map((f) => new Option(f.name, f.name)));
  if (keep) pick.value = keep;
  videosUI();
  fieldsUI(); // file selects in the zone form
}
// XHR rather than fetch: only XHR reports upload progress, which matters for big videos
const putFile = (f) => new Promise((resolve) => {
  const x = new XMLHttpRequest();
  x.open('PUT', '/api/upload?name=' + encodeURIComponent(f.name));
  x.setRequestHeader('x-admin-key', pw());
  x.upload.onprogress = (e) => { if (e.lengthComputable) upSay(`${f.name}: ${Math.round((e.loaded / e.total) * 100)} %`); };
  x.onload = () => resolve(x.status);
  x.onerror = () => resolve(0);
  x.send(f);
});
async function upload(list) {
  const msgs = [];
  for (const f of list) {
    const status = f.size > MAX_UPLOAD ? 413 : await putFile(f);
    msgs.push(status === 200 ? `✓ ${f.name}` : `✗ ${f.name}: ${ERR[status] ?? 'Fehler ' + status}`);
    upSay(msgs.join(' · '));
  }
  refreshFiles();
}
async function removeFile(name) {
  if (!confirm(`Upload „${name}“ löschen?`)) return;
  const r = await fetch('/api/upload?name=' + encodeURIComponent(name), { method: 'DELETE', headers: { 'x-admin-key': pw() } }).catch(() => ({ status: 0 }));
  upSay(r.status === 200 ? `${name} gelöscht` : `${name}: ${ERR[r.status] ?? 'Fehler ' + r.status}`);
  refreshFiles();
}
$('upload').onchange = () => { upload([...$('upload').files]); $('upload').value = ''; };
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drop'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('drop'); upload([...e.dataTransfer.files]); });

// ---- video slots ---------------------------------------------------------------------------------------------------
function videosUI() {
  $('videos').replaceChildren(...[['idle', 'Idle (Loop)'], ['intro', 'Intro'], ['lose', 'Verloren'], ['won', 'Nach dem Gewinn (Loop)']].map(([k, label]) => {
    const l = document.createElement('label');
    l.className = 'one';
    l.append(label, fileSelect(files, ['video'], layout.videos[k], (v) => { layout.videos[k] = v; markDirty(); }));
    return l;
  }));
}

// ---- save --------------------------------------------------------------------------------------------------------
function say(msg, ok) { $('status').textContent = msg; $('status').className = ok ? 'ok' : 'err'; }
try { $('pw').value = sessionStorage.getItem('adminKey') || ''; } catch {}
$('save').onclick = async () => {
  sync();
  try {
    const r = await fetch('/api/layout', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin-key': pw() }, body: JSON.stringify(layout) });
    if (r.status === 401) return say('Falsches Passwort', false);
    if (r.status === 503) return say('Kein Admin-Passwort am Server gesetzt (ADMIN_PASSWORD)', false);
    if (!r.ok) return say('Speichern fehlgeschlagen (' + r.status + ')', false);
    dirty = false;
    say('Gespeichert – der TV übernimmt es beim nächsten Idle', true);
  } catch { say('Server nicht erreichbar', false); }
};
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

// ---- loop --------------------------------------------------------------------------------------------------------
function fit() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', fit);
fit();
sync();
select(null);
videosUI();
refreshFiles();
renderer.setAnimationLoop(() => { orbit.update(); renderer.render(scene, camera); });
