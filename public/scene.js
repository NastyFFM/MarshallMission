import * as THREE from 'three';
import { loadModel, placeModel, rad, makeSpeakerMesh, placeSpeaker } from './world.js';
import { createWaves } from './waves.js';

const ACCENT = 0xD6B77D; // Marshall gold (Figma): zone glow rings and lights

const TILT = -0.2; // ponytail: fixed downward tilt so floor rings stay in view
const GLOW = 3; // zone point-light intensity at full pulse
const CORNER = 3; // the two corner lights; low, just a tint
const mat = (color) => new THREE.MeshLambertMaterial({ color });

// The room comes from the editor's layout: GLB models, spawn, trigger zones, walkable area.
export function createScene(canvas, settings, layout) {
  let s = settings, yaw = 0;
  const aim = new THREE.Vector2();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // fill rate: the wave shells cover the screen
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.05, 50);
  camera.rotation.order = 'YXZ';
  const ambient = new THREE.AmbientLight(0xffffff, 0.03);
  scene.add(camera, ambient);

  const spot = new THREE.SpotLight(0xfff1d6, 0, 14, 0.33, 0.45, 2);
  spot.position.set(0, 0, 0); // SpotLight defaults to (0,1,0)
  camera.add(spot, spot.target);

  // coloured accent lights: magenta and teal near opposite room corners
  const { min, max } = layout.bounds;
  for (const [color, x, z] of [[0xff2bd6, min[0] + 0.5, min[1] + 0.5], [0x19e6d4, max[0] - 0.5, max[1] - 0.5]]) {
    const l = new THREE.PointLight(color, CORNER, 8, 2);
    l.position.set(x, 2.2, z);
    scene.add(l);
  }

  // fallback floor so the room is never a void if a model is missing
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), mat(0x15121c));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.005;
  scene.add(floor);
  // the front door on the wall behind the door zone: leaf, gold frame and handle
  // ponytail: fixed spot on suite.glb's wall (x -4.04); a layout field if the door zone moves
  const door = new THREE.Group();
  const box = (w, h, d, color, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color)); b.position.set(x, y, z); door.add(b); };
  box(0.05, 2.1, 1.0, 0x2a1d14, 0, 1.05, 0); // leaf
  for (const z of [-0.54, 0.54]) box(0.08, 2.2, 0.08, ACCENT, 0, 1.1, z); // frame sides
  box(0.08, 0.08, 1.16, ACCENT, 0, 2.18, 0); // frame top
  box(0.06, 0.04, 0.16, ACCENT, 0.05, 1.0, 0.36); // handle
  door.position.set(-4.0, 0, 1.8);
  scene.add(door);
  for (const m of layout.models) {
    loadModel(m.file).then((obj) => { if (obj) { placeModel(obj, m); scene.add(obj); } });
  }

  // speakers: the speakerModel GLB (one clone each) or the box placeholder; waves and room lights around them
  const speakers = layout.speakers ?? [];
  const homeColor = speakers.find((sp) => sp.home)?.color ?? '#ffffff';
  (s.speakerModel ? loadModel(s.speakerModel) : Promise.resolve(null)).then((model) => {
    for (const sp of speakers) {
      const mesh = model ? model.clone() : makeSpeakerMesh();
      placeSpeaker(mesh, sp);
      scene.add(mesh);
    }
  });
  const waves = createWaves(scene, speakers);
  let synced = new Set(), t0 = performance.now(); // wave time base; a new game (empty set) restarts it

  // per zone: a pulsing floor ring and a point light. Always in the scene (only opacity/intensity change)
  // so switching them on needs no shader recompile.
  const glows = layout.zones.map((z) => {
    const r = Math.max(0.2, Math.min(z.size[0], z.size[2]) / 2);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.75, r, 48),
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(z.pos[0], z.pos[1] + 0.02, z.pos[2]);
    const light = new THREE.PointLight(ACCENT, 0, 2.5, 2);
    light.position.set(z.pos[0], z.pos[1] + 0.6, z.pos[2]);
    scene.add(ring, light);
    return { id: z.id, ring, light };
  });
  let glowOn = {};

  let ambientLevel = s.ambientLight, lampLevel = s.lampIntensity;
  let pitchRange = rad(s.lookPitchDeg ?? 10); // view tilts up/down with the flashlight height
  function setLighting(next) {
    pitchRange = rad(next.lookPitchDeg ?? 10);
    ambientLevel = next.ambientLight;
    lampLevel = next.lampIntensity;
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

  const forward = () => new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const clampRoom = (p) => {
    p.x = THREE.MathUtils.clamp(p.x, min[0], max[0]);
    p.z = THREE.MathUtils.clamp(p.z, min[1], max[1]);
    return p;
  };

  return {
    setSettings(next) { s = next; },
    setLighting,
    setAim(x, y) {
      aim.set(x, y);
      camera.rotation.x = TILT + y * pitchRange; // light high → look a bit at the ceiling, low → at the floor
    },
    setLight(on) { spot.intensity = on ? lampLevel : 0; }, // intensity, not visible: avoids a shader recompile hitch
    setZoneGlow(map) { glowOn = map; },
    setSpeakers(next) {
      synced = next;
      if (!next.size) t0 = performance.now();
    },
    playerPos() { return { x: camera.position.x, z: camera.position.z, yaw }; },
    move(dt, joyX, joyY, turnDegPerS) {
      yaw -= rad(turnDegPerS) * dt;
      camera.rotation.y = yaw; // pitch comes from setAim
      const len = Math.max(1, Math.hypot(joyX, joyY));
      const f = forward(), r = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const step = s.walkSpeed * dt / len;
      camera.position.addScaledVector(f, -joyY * step).addScaledVector(r, joyX * step);
      clampRoom(camera.position);
    },
    resetPlayer() {
      yaw = rad(layout.spawn.yaw);
      camera.position.fromArray(layout.spawn.pos);
      camera.rotation.set(TILT, yaw, 0);
      ambient.intensity = ambientLevel;
    },
    render(now = performance.now()) {
      const t = Math.tan(rad(camera.fov / 2));
      spot.target.position.set(aim.x * t * camera.aspect, aim.y * t, -1);
      const pulse = 0.5 + 0.5 * Math.sin(now / 200);
      for (const { id, ring, light } of glows) {
        const on = !!glowOn[id];
        ring.material.opacity = on ? 0.35 + 0.5 * pulse : 0;
        light.intensity = on ? GLOW * (0.35 + 0.65 * pulse) : 0;
      }
      waves.update((now - t0) / 1000, synced, homeColor);
      renderer.render(scene, camera);
    },
  };
}
