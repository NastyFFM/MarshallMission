import * as THREE from 'three';

const W = 8, D = 6, H = 2.6, MARGIN = 0.3, REACH = 3;
const TILT = -0.2; // ponytail: fixed downward tilt so floor markers fall inside the 3 m reach on screen
const START = new THREE.Vector3(0, 1.5, 1.9);
// intro slides down just in front of the fireplace (box spans z 2.4..3, y 0..1.2), below the ceiling
const ROOF = new THREE.Vector3(0, 2.4, 2.2), HEARTH = new THREE.Vector3(0, 0.9, 2.2);
const TREE = new THREE.Vector3(3, 0, -2);

const mat = (color, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });
function box(w, h, d, color, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  return m;
}

export function createScene(canvas, settings) {
  let s = settings, yaw = 0;
  const aim = new THREE.Vector2();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 50);
  camera.rotation.order = 'YXZ';
  const ambient = new THREE.AmbientLight(0xffffff, 0.03);
  scene.add(camera, ambient);

  const spot = new THREE.SpotLight(0xfff1d6, 0, 14, 0.33, 0.45, 2);
  spot.position.set(0, 0, 0); // SpotLight defaults to (0,1,0)
  camera.add(spot, spot.target);

  scene.add(
    box(W, 0.1, D, 0x6b4f3a, 0, -0.05, 0),
    box(W, 0.1, D, 0xdddddd, 0, H + 0.05, 0),
    box(0.1, H, D, 0xb8a98a, -W / 2 - 0.05, H / 2, 0),
    box(0.1, H, D, 0xb8a98a, W / 2 + 0.05, H / 2, 0),
    box(W, H, 0.1, 0xa89a7c, 0, H / 2, -D / 2 - 0.05),
    box(W, H, 0.1, 0xa89a7c, 0, H / 2, D / 2 + 0.05),
    box(3, 2, 0.15, 0x555a66, 2.5, 1, -0.5), // divider hides the tree
    box(2, 0.8, 0.9, 0x3b4a6b, -2.5, 0.4, -1.5), // sofa
    box(1, 0.45, 0.6, 0x6d5a3c, -1.8, 0.225, 0.3), // table
    box(0.9, 0.9, 0.9, 0x5a3b4a, -3.2, 0.45, 1.8), // armchair
    box(0.5, 1.8, 1.2, 0x4a4036, 3.7, 0.9, 1.5), // cabinet
  );

  const fireplace = new THREE.Group();
  fireplace.name = 'fireplace';
  fireplace.userData.target = { type: 'fireplace' };
  fireplace.add(box(1.6, 1.2, 0.6, 0x8a3b2a, 0, 0.6, D / 2 - 0.3), box(0.9, 0.7, 0.05, 0x110805, 0, 0.4, D / 2 - 0.62));
  scene.add(fireplace);

  const tree = new THREE.Group();
  tree.name = 'tree';
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.4), mat(0x5b3a1e));
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.8, 12), mat(0x1f7a33));
  trunk.position.y = 0.2;
  crown.position.y = 1.3;
  tree.add(trunk, crown);
  tree.position.copy(TREE);
  scene.add(tree);

  const markers = [], gifts = [];
  for (let i = 0; i < 4; i++) {
    const target = { type: 'marker', index: i };
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), mat(0xffd84a));
    m.rotation.x = -Math.PI / 2;
    m.name = 'marker' + i;
    m.userData.target = target;
    const gift = box(0.3, 0.3, 0.3, 0xc8202a, 0, 0.15, 0);
    gift.name = 'gift' + i;
    gift.userData.target = target;
    gift.visible = false;
    markers.push(m);
    gifts.push(gift);
    scene.add(m, gift);
  }

  const family = new THREE.Group();
  family.name = 'family';
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.3), mat(0x8fb3ff, 0x1c2a44));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), mat(0xf0c8a0, 0x3a2a1c));
  body.position.y = 0.65;
  head.position.y = 1.5;
  family.add(body, head);
  family.visible = false;
  scene.add(family);

  function setSettings(next) {
    s = next;
    const n = s.giftCount;
    markers.forEach((m, i) => {
      const a = Math.PI / 2 + (i * 0.75 * Math.PI) / (n - 1);
      m.visible = i < n;
      m.position.set(TREE.x + 1.1 * Math.cos(a), 0.01, TREE.z + 1.1 * Math.sin(a));
      gifts[i].position.set(m.position.x, 0.15, m.position.z);
    });
  }
  setSettings(s);

  let ambientLevel = s.ambientLight, lampLevel = s.lampIntensity;
  function setLighting(next) {
    ambientLevel = next.ambientLight;
    lampLevel = next.lampIntensity;
    spot.angle = THREE.MathUtils.degToRad(next.lampAngleDeg);
    ambient.intensity = ambientLevel;
  }
  setLighting(s);

  const fit = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', fit);
  fit();

  const visible = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const raycaster = new THREE.Raycaster();
  raycaster.far = REACH;
  const forward = () => new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const clampRoom = (p) => {
    p.x = THREE.MathUtils.clamp(p.x, -W / 2 + MARGIN, W / 2 - MARGIN);
    p.z = THREE.MathUtils.clamp(p.z, -D / 2 + MARGIN, D / 2 - MARGIN);
    return p;
  };

  return {
    setSettings,
    setLighting,
    setAim(x, y) { aim.set(x, y); },
    setLight(on) { spot.intensity = on ? lampLevel : 0; }, // intensity, not visible: avoids a shader recompile hitch
    move(dt, joyX, joyY, turnDegPerS) {
      yaw -= THREE.MathUtils.degToRad(turnDegPerS) * dt;
      camera.rotation.set(TILT, yaw, 0);
      const len = Math.max(1, Math.hypot(joyX, joyY));
      const f = forward(), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const step = s.walkSpeed * dt / len;
      camera.position.addScaledVector(f, -joyY * step).addScaledVector(r, joyX * step);
      clampRoom(camera.position);
    },
    pick() {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(aim, camera);
      const hit = raycaster.intersectObjects(scene.children, true).find((h) => visible(h.object));
      for (let o = hit?.object; o; o = o.parent) if (o.userData.target) return o.userData.target;
      return null;
    },
    placeGift(index) { if (gifts[index]) gifts[index].visible = true; },
    resetPlayer() {
      yaw = 0;
      camera.position.copy(START);
      camera.rotation.set(TILT, 0, 0);
      gifts.forEach((g) => { g.visible = false; });
      family.visible = false;
      ambient.intensity = ambientLevel;
    },
    showFamily(on) {
      if (on && !family.visible) family.position.copy(clampRoom(camera.position.clone().addScaledVector(forward(), 1.8))).setY(0);
      family.visible = on;
    },
    introProgress(t) {
      t = THREE.MathUtils.clamp(t, 0, 1);
      ambient.intensity = t < 1 ? Math.max(0.6, ambientLevel) : ambientLevel; // dim room light so the intro is readable
      if (t < 0.6) camera.position.lerpVectors(ROOF, HEARTH, t / 0.6);
      else camera.position.lerpVectors(HEARTH, START, (t - 0.6) / 0.4);
      yaw = 0;
      camera.rotation.set(TILT, 0, 0);
    },
    render() {
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      spot.target.position.set(aim.x * t * camera.aspect, aim.y * t, -1);
      renderer.render(scene, camera);
    },
  };
}
