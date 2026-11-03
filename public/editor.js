// Scene editor: arrange the GLB models, the player's spawn, the gift spots, the fireplace click zone and the
// walkable area. Saves the layout to the server; open TVs pick it up the next time they are idle.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { loadModel, placeModel, makeMarker, makeGift, makeFireplaceZone, placeFireplaceZone, rad } from './world.js';

const $ = (id) => document.getElementById(id);
const deg = THREE.MathUtils.radToDeg;
const r3 = (v) => Math.round(v * 1000) / 1000;
const TILT = -0.2; // same as the game camera

let layout = await (await fetch('/api/layout')).json();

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
const items = []; // { kind, key, label, obj, modes }
const add = (item) => { items.push(item); scene.add(item.obj); return item; };

for (const [file, m] of Object.entries(layout.models)) {
  const obj = new THREE.Group();
  placeModel(obj, m);
  loadModel(file).then((model) => model && obj.add(model));
  add({ kind: 'model', key: file, label: '📦 ' + file.replace(/\.glb$/i, ''), obj, modes: ['translate', 'rotate', 'scale'] });
}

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
add({ kind: 'spawn', label: '🎅 Spieler-Start', obj: spawn, modes: ['translate', 'rotate'] });

const fire = makeFireplaceZone();
fire.material.opacity = 0.35;
fire.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xff8a1f })));
placeFireplaceZone(fire, layout.fireplace);
add({ kind: 'fireplace', label: '🔥 Kamin-Klickzone', obj: fire, modes: ['translate', 'scale'] });

// gift spot: the group carries position, turn and size of the gift model; the floor marker keeps its size
function addGiftItem(spot) {
  const obj = new THREE.Group(), marker = makeMarker();
  marker.material.depthTest = false;
  marker.renderOrder = 10;
  obj.add(marker);
  obj.position.fromArray(spot.pos);
  obj.rotation.y = rad(spot.rotY ?? 0);
  obj.scale.setScalar(spot.scale ?? 1);
  const item = add({ kind: 'gift', label: '', obj, marker, modes: ['translate', 'rotate', 'scale'] });
  setGiftModel(item, spot.model ?? null);
  return item;
}
function setGiftModel(item, model) {
  if (item.gift) item.obj.remove(item.gift);
  item.model = model;
  item.gift = makeGift({ model });
  item.obj.add(item.gift);
}
layout.gifts.forEach(addGiftItem);

// walkable area: two floor corners and the rectangle between them
const corner = (xz) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd400 }));
  m.position.set(xz[0], 0, xz[1]);
  return m;
};
add({ kind: 'boundsMin', label: '⬚ Begehbar: Ecke 1', obj: corner(layout.bounds.min), modes: ['translate'] });
add({ kind: 'boundsMax', label: '⬚ Begehbar: Ecke 2', obj: corner(layout.bounds.max), modes: ['translate'] });
const rect = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd400 }));
scene.add(rect);

// helpers (spawn, gift spots, fireplace zone, area corners) are drawn on top of the models, so they stay
// visible and clickable even inside a big room model
for (const o of [...items.filter((i) => i.kind !== 'model' && i.kind !== 'gift').map((i) => i.obj), rect]) {
  o.traverse((m) => { if (m.material) { m.material.depthTest = false; m.renderOrder = 10; } });
}

// ---- objects → layout ------------------------------------------------------------------------------------------
const byKind = (k) => items.filter((i) => i.kind === k);
let dirty = false;
function sync() {
  for (const i of byKind('model')) {
    layout.models[i.key] = { pos: i.obj.position.toArray().map(r3), rotY: r3(deg(i.obj.rotation.y)), scale: i.obj.scale.toArray().map(r3) };
  }
  layout.spawn = { pos: spawn.position.toArray().map(r3), yaw: r3(deg(spawn.rotation.y)) };
  layout.fireplace = { pos: fire.position.toArray().map(r3), size: fire.scale.toArray().map(r3) };
  layout.gifts = byKind('gift').map((i) => {
    i.marker.scale.setScalar(1 / i.obj.scale.x);
    return { pos: i.obj.position.toArray().map(r3), model: i.model, rotY: r3(deg(i.obj.rotation.y)), scale: r3(i.obj.scale.x) };
  });
  for (const k of ['boundsMin', 'boundsMax']) byKind(k)[0].obj.position.y = 0;
  const a = byKind('boundsMin')[0].obj.position, b = byKind('boundsMax')[0].obj.position;
  layout.bounds = { min: [r3(Math.min(a.x, b.x)), r3(Math.min(a.z, b.z))], max: [r3(Math.max(a.x, b.x)), r3(Math.max(a.z, b.z))] };
  const [x0, z0] = layout.bounds.min, [x1, z1] = layout.bounds.max;
  rect.geometry.setFromPoints([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new THREE.Vector3(x, 0.02, z)));
  post.scale.y = Math.max(0.01, spawn.position.y);
  post.position.y = -spawn.position.y / 2;
}

// ---- selection, gizmo, fields -----------------------------------------------------------------------------------
let selected = null, mode = 'translate';
function listUI() {
  let n = 0;
  for (const i of items) if (i.kind === 'gift') i.label = '🎁 Geschenk ' + ++n + (i.model ? ' · ' + i.model.replace(/^GLB\/|\.glb$/gi, '') : '');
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

let uniform = true, scaleBefore = new THREE.Vector3();
function fieldsUI() {
  const f = $('fields');
  f.replaceChildren();
  if (!selected) return;
  const o = selected.obj;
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
  const flat = selected.kind === 'boundsMin' || selected.kind === 'boundsMax';
  const axes = flat ? ['x', 'z'] : ['x', 'y', 'z'];
  row(selected.kind === 'spawn' ? 'Position (y = Augenhöhe)' : 'Position', ...axes.map((a) => numIn(o.position[a], (v) => { o.position[a] = v; })));
  if (selected.modes.includes('rotate')) {
    row(selected.kind === 'spawn' ? 'Blickrichtung °' : 'Drehung Y °', numIn(deg(o.rotation.y), (v) => { o.rotation.y = rad(v); }, 5));
  }
  if (selected.kind === 'gift') {
    const sel = document.createElement('select');
    for (const f of [...(layout.giftFiles ?? []), null]) sel.add(new Option(f ? f.replace(/^GLB\//, '') : 'rote Box', f ?? ''));
    sel.value = selected.model ?? '';
    const item = selected;
    sel.onchange = () => { setGiftModel(item, sel.value || null); listUI(); changed(false); };
    row('Modell', sel);
    row('Größe (1 = 30 cm)', numIn(o.scale.x, (v) => { o.scale.setScalar(Math.max(0.05, v)); }, 0.1));
  } else if (selected.modes.includes('scale')) {
    const scaleInputs = ['x', 'y', 'z'].map((a) => numIn(o.scale[a], (v) => {
      if (uniform && selected.kind === 'model') {
        o.scale.multiplyScalar(Math.max(0.01, v) / (o.scale[a] || 1));
        scaleInputs.forEach((el, i) => { if (i !== 'xyz'.indexOf(a)) el.value = r3(o.scale['xyz'[i]]); }); // keep the other fields in step
      } else o.scale[a] = Math.max(0.01, v);
    }));
    row(selected.kind === 'fireplace' ? 'Größe (m)' : 'Skalierung', ...scaleInputs);
    if (selected.kind === 'model') {
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = uniform;
      cb.onchange = () => { uniform = cb.checked; };
      row('Gleichmäßig', cb);
    }
  }
}
function changed(fromGizmo) {
  sync();
  if (fromGizmo) fieldsUI();
  if (!dirty) { dirty = true; say('Ungespeicherte Änderungen', false); }
}

tc.addEventListener('dragging-changed', (e) => {
  orbit.enabled = !e.value;
  if (e.value) scaleBefore.copy(tc.object.scale);
});
tc.addEventListener('objectChange', () => {
  // uniform scaling with the gizmo: follow whichever axis was dragged
  if (mode === 'scale' && ((uniform && selected?.kind === 'model') || selected?.kind === 'gift')) {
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
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const objs = (models) => items.filter((i) => (i.kind === 'model') === models).map((i) => i.obj);
  const hit = ray.intersectObjects(objs(false), true)[0] ?? ray.intersectObjects(objs(true), true)[0]; // helpers win over the room
  let o = hit?.object;
  while (o && !items.some((i) => i.obj === o)) o = o.parent;
  select(items.find((i) => i.obj === o) ?? null);
});

$('addGift').onclick = () => {
  const last = byKind('gift').at(-1)?.obj.position;
  const files = layout.giftFiles ?? [];
  const item = addGiftItem({ pos: last ? [last.x + 0.5, last.y, last.z] : [orbit.target.x, 0, orbit.target.z], model: files[byKind('gift').length % files.length] ?? null });
  sync(); changed(false); select(item);
};
function removeGift() {
  if (selected?.kind !== 'gift' || byKind('gift').length <= 1) return say('Erst einen Geschenk-Platz auswählen (mind. einer bleibt)', false);
  scene.remove(selected.obj);
  items.splice(items.indexOf(selected), 1);
  select(null); sync(); changed(false);
}
$('removeGift').onclick = removeGift;

addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const m = { w: 'translate', e: 'rotate', r: 'scale' }[e.key.toLowerCase()];
  if (m && (!selected || selected.modes.includes(m))) { mode = m; applyMode(); }
  if (e.key === 'Delete' || e.key === 'Backspace') removeGift();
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

// ---- save --------------------------------------------------------------------------------------------------------
function say(msg, ok) { $('status').textContent = msg; $('status').className = ok ? 'ok' : 'err'; }
try { $('pw').value = sessionStorage.getItem('adminKey') || ''; } catch {}
$('save').onclick = async () => {
  try { sessionStorage.setItem('adminKey', $('pw').value); } catch {}
  try {
    const r = await fetch('/api/layout', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin-key': $('pw').value }, body: JSON.stringify(layout) });
    if (r.status === 401) return say('Falsches Passwort', false);
    if (r.status === 503) return say('Kein Admin-Passwort am Server gesetzt (ADMIN_PASSWORD)', false);
    if (!r.ok) return say('Speichern fehlgeschlagen (' + r.status + ')', false);
    layout = await r.json();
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
renderer.setAnimationLoop(() => { orbit.update(); renderer.render(scene, camera); });
