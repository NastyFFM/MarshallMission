import * as THREE from 'three';
import { loadModel, placeModel, makeMarker, makeGift, makeFireplaceZone, placeFireplaceZone, rad } from './world.js';

const REACH = 3; // how close (m) the player must be to click something
const TILT = -0.2; // ponytail: fixed downward tilt so floor markers fall inside the reach on screen
const FLY_GAP = 1 / 3, FLY_SECONDS = 1.4, FLY_HEIGHT = 3.5; // all gifts delivered: the lights fly up one after another
const mat = (color, emissive = 0) => new THREE.MeshLambertMaterial({ color, emissive });

// The room comes from the editor's layout: GLB models, spawn, gift spots, fireplace click zone, walkable area.
export function createScene(canvas, settings, layout) {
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

  // fallback floor so the room is never a void if a model is missing
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), mat(0x2a2018));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.005;
  scene.add(floor);
  for (const [file, m] of Object.entries(layout.models)) {
    loadModel(file).then((obj) => { if (obj) { placeModel(obj, m); scene.add(obj); } });
  }

  const markers = [], gifts = [];
  layout.gifts.forEach((pos, i) => {
    const target = { type: 'marker', index: i };
    const m = makeMarker(), gift = makeGift();
    m.position.set(pos[0], pos[1] + 0.01, pos[2]);
    gift.position.set(pos[0], pos[1] + 0.15, pos[2]);
    m.userData.target = gift.userData.target = target;
    gift.visible = false;
    markers.push(m);
    gifts.push(gift);
    scene.add(m, gift);
  });
  const fireplace = makeFireplaceZone();
  placeFireplaceZone(fireplace, layout.fireplace);
  fireplace.userData.target = { type: 'fireplace' };
  scene.add(fireplace);
  const targets = [...markers, ...gifts, fireplace];

  // beacon lights: a pulsing glow around each active target that lights up the surroundings, so a spot hidden
  // behind a sofa still shows. Always in the scene (only intensity changes) to avoid shader recompiles.
  const beacon = (color, x, y, z) => {
    const l = new THREE.PointLight(color, 0, 2, 2);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  };
  const spotBeacons = markers.map((m) => beacon(0xffc040, m.position.x, m.position.y + 0.6, m.position.z));
  // the visible light ball that flies away; transparent (not hidden) all the time, so showing it needs no new shader
  const orbs = spotBeacons.map((l) => {
    const o = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    o.position.copy(l.position);
    scene.add(o);
    return o;
  });
  const beaconY = spotBeacons.map((l) => l.position.y);
  let flyFrom = null; // performance.now() when the lights took off
  const [fx, fy, fz] = layout.fireplace.pos;
  const fireBeacon = beacon(0xff7a1a, fx, fy, fz);

  const family = new THREE.Group();
  family.name = 'family';
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.3), mat(0x8fb3ff, 0x1c2a44));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), mat(0xf0c8a0, 0x3a2a1c));
  body.position.y = 0.65;
  head.position.y = 1.5;
  family.add(body, head);
  family.visible = false;
  scene.add(family);

  let ambientLevel = s.ambientLight, lampLevel = s.lampIntensity, beaconLevel = s.beaconIntensity ?? 3;
  let pitchRange = rad(s.lookPitchDeg ?? 10); // view tilts up/down with the flashlight height
  function setLighting(next) {
    pitchRange = rad(next.lookPitchDeg ?? 10);
    ambientLevel = next.ambientLight;
    lampLevel = next.lampIntensity;
    beaconLevel = next.beaconIntensity ?? 3;
    for (const l of [...spotBeacons, fireBeacon]) l.distance = next.beaconRadius ?? 2;
    spot.angle = rad(next.lampAngleDeg);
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

  const raycaster = new THREE.Raycaster();
  raycaster.far = REACH;
  const forward = () => new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const { min, max } = layout.bounds;
  const clampRoom = (p) => {
    p.x = THREE.MathUtils.clamp(p.x, min[0], max[0]);
    p.z = THREE.MathUtils.clamp(p.z, min[1], max[1]);
    return p;
  };
  const flatDist = (o) => Math.hypot(o.position.x - camera.position.x, o.position.z - camera.position.z);

  // what is blinking: the open gift spots, and the fireplace once all gifts are down. They pulse all the
  // time so they can be found in the dark; stronger when near, solid when under the cursor.
  // delivered: spots that already got their gift keep a calm light until all are done
  let glow = { spots: [], delivered: [], fireplace: false, hot: null };
  function updateGlow(now) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 160);
    markers.forEach((m, i) => {
      const on = glow.spots[i];
      const near = on && flatDist(m) < REACH;
      const hot = glow.hot?.type === 'marker' && glow.hot.index === i;
      m.material.emissiveIntensity = !on ? 0 : hot ? 1.8 : near ? 0.5 + 1.0 * pulse : 0.15 + 0.75 * pulse;
      const l = spotBeacons[i], orb = orbs[i];
      const t = flyFrom === null ? -1 : ((now - flyFrom) / 1000 - i * FLY_GAP) / FLY_SECONDS;
      if (t >= 0) { // taking off: speeds up, fades out near the top
        const k = Math.min(1, t);
        l.position.y = orb.position.y = beaconY[i] + FLY_HEIGHT * k * k;
        l.intensity = beaconLevel * 0.8 * (1 - k);
        orb.material.opacity = 1 - k;
        return;
      }
      l.position.y = orb.position.y = beaconY[i];
      const resting = flyFrom !== null || glow.delivered[i];
      l.intensity = on ? beaconLevel * (hot ? 1.2 : 0.35 + 0.65 * pulse) : resting ? beaconLevel * 0.8 : 0;
      orb.material.opacity = !on && resting ? 0.9 : 0;
    });
    const near = glow.fireplace && flatDist(fireplace) < REACH + 1;
    const fireHot = glow.hot?.type === 'fireplace';
    fireplace.material.opacity = !glow.fireplace ? 0 : fireHot ? 0.5 : near ? 0.12 + 0.3 * pulse : 0.05 + 0.25 * pulse;
    fireBeacon.intensity = !glow.fireplace ? 0 : beaconLevel * (fireHot ? 1.5 : 0.5 + 0.8 * pulse);
  }

  return {
    setSettings(next) { s = next; },
    setLighting,
    setAim(x, y) {
      aim.set(x, y);
      camera.rotation.x = TILT + y * pitchRange; // light high → look a bit at the ceiling, low → at the floor
    },
    setLight(on) { spot.intensity = on ? lampLevel : 0; }, // intensity, not visible: avoids a shader recompile hitch
    setGlow(next) { glow = next; },
    flyAway() { flyFrom ??= performance.now(); },
    move(dt, joyX, joyY, turnDegPerS) {
      yaw -= rad(turnDegPerS) * dt;
      camera.rotation.y = yaw; // pitch comes from setAim
      const len = Math.max(1, Math.hypot(joyX, joyY));
      const f = forward(), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const step = s.walkSpeed * dt / len;
      camera.position.addScaledVector(f, -joyY * step).addScaledVector(r, joyX * step);
      clampRoom(camera.position);
    },
    // only the clickable things are hit-tested (models would otherwise block the fireplace zone)
    pick() {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(aim, camera);
      const hit = raycaster.intersectObjects(targets, false).find((h) => h.object.visible);
      return hit?.object.userData.target ?? null;
    },
    placeGift(index) { if (gifts[index]) gifts[index].visible = true; },
    resetPlayer() {
      yaw = rad(layout.spawn.yaw);
      camera.position.fromArray(layout.spawn.pos);
      camera.rotation.set(TILT, yaw, 0);
      gifts.forEach((g) => { g.visible = false; });
      family.visible = false;
      flyFrom = null;
      ambient.intensity = ambientLevel;
    },
    showFamily(on) {
      if (on && !family.visible) family.position.copy(clampRoom(camera.position.clone().addScaledVector(forward(), 1.8))).setY(0);
      family.visible = on;
    },
    render(now = performance.now()) {
      const t = Math.tan(rad(camera.fov / 2));
      spot.target.position.set(aim.x * t * camera.aspect, aim.y * t, -1);
      updateGlow(now);
      renderer.render(scene, camera);
    },
  };
}
