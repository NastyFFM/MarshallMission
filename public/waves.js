// Sound waves and room lights per speaker: growing additive sphere shells (one per beat) and a coloured
// PointLight. Synced speakers fade to the home colour and pulse on the home beat; where a shell crosses the
// wave front of a speaker it is not in sync with, the shader distorts, flickers and streaks it (chaos).
import * as THREE from 'three';

const MAX = 8; // ponytail: uniform arrays sized for 8 speakers, extra speakers get no waves; raise MAX if a layout needs more
const N = 6; // shells per speaker
const FADE_S = 1.5; // colour change on sync
const ROOM_LIGHT = 3; // room PointLight intensity (decay 1, range radius × 1.2)
const STRENGTH = 0.35; // overall shell brightness

// shared by vertex and fragment shader: the strongest wave front of another speaker that is not in sync
// with this one at world point p. x = amount 0..1 (0 = none), y = that speaker's index.
const CHAOS = /* glsl */ `
#define MAXS ${MAX}
#define N ${N}.0
#define BAND 0.4
uniform vec4 uFront[MAXS]; // xyz centre, w max radius
uniform float uPhase[MAXS]; // fractional beat: fronts sit at (k + phase) / N * radius
uniform float uSync[MAXS];
uniform vec3 uColor[MAXS];
uniform int uCount;
uniform int uSelf;
uniform float uTime;
vec2 chaosAt(vec3 p) {
  vec2 best = vec2(0.0, -1.0);
  for (int i = 0; i < MAXS; i++) {
    if (i >= uCount) break;
    if (i == uSelf || (uSync[i] > 0.5 && uSync[uSelf] > 0.5)) continue;
    float R = uFront[i].w, gap = R / N, band = min(BAND, 0.4 * gap); // small radii: band stays thinner than the shell gap
    float x = distance(p, uFront[i].xyz) / gap - uPhase[i];
    float k = floor(x + 0.5);
    if (k < 0.0 || k > N - 1.0) continue;
    float a = (1.0 - abs(x - k) * gap / band) * (1.0 - (k + uPhase[i]) / N); // weighted like the shell's own fade
    if (a > best.x) best = vec2(a, float(i));
  }
  return best;
}
`;

const vertexShader = CHAOS + /* glsl */ `
varying vec3 vWorld;
varying vec3 vNormal;
varying float vR;
void main() {
  vR = length(instanceMatrix[0].xyz);
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal); // shells are unrotated spheres
  float c = chaosAt(world.xyz).x;
  float noise = sin(world.x * 7.0 + uTime * 13.0) * sin(world.y * 9.0 - uTime * 11.0) * sin(world.z * 8.0 + uTime * 17.0);
  world.xyz += vNormal * noise * c * 0.3;
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const fragmentShader = CHAOS + /* glsl */ `
uniform float uStrength;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vR;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(cameraPosition - vWorld))), 2.0); // Fresnel edge
  float a = (0.15 + 0.85 * rim) * (1.0 - vR / uFront[uSelf].w);
  vec3 col = uColor[uSelf];
  vec2 c = chaosAt(vWorld);
  if (c.x > 0.0) {
    float streak = step(0.6, fract(vWorld.y * 10.0 + sin(vWorld.x * 3.0 + vWorld.z * 2.0) * 2.0 + uTime * 5.0));
    float flicker = 0.5 + 0.5 * sin(uTime * 55.0 + vWorld.x * 17.0);
    col = mix(col, uColor[int(c.y)], c.x * (0.5 + 0.5 * streak));
    a *= 1.0 + c.x * (2.0 * flicker + 2.0 * streak);
  }
  gl_FragColor = vec4(col, a * uStrength);
}
`;

export function createWaves(scene, allSpeakers) {
  const speakers = allSpeakers.slice(0, MAX);
  const shared = {
    uFront: { value: speakers.map((s) => new THREE.Vector4(...s.pos, s.radius)) },
    uPhase: { value: new Float32Array(MAX) },
    uSync: { value: new Float32Array(MAX) },
    uColor: { value: speakers.map((s) => new THREE.Color(s.color)) },
    uCount: { value: speakers.length },
    uTime: { value: 0 },
    uStrength: { value: STRENGTH },
  };
  // GLSL arrays need all MAX entries
  while (shared.uFront.value.length < MAX) shared.uFront.value.push(new THREE.Vector4(0, 0, 0, 1));
  while (shared.uColor.value.length < MAX) shared.uColor.value.push(new THREE.Color());

  const geometry = new THREE.SphereGeometry(1, 24, 16);
  const matrix = new THREE.Matrix4();
  const parts = speakers.map((s, i) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, uSelf: { value: i } }, // same uniform objects, so one update feeds every material
      vertexShader, fragmentShader,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, // inside: back faces; outside: the far hemisphere's rim draws the same silhouette
    });
    const mesh = new THREE.InstancedMesh(geometry, material, N);
    mesh.position.fromArray(s.pos);
    mesh.frustumCulled = false; // bounds of the unit sphere don't cover the scaled shells
    const light = new THREE.PointLight(s.color, ROOM_LIGHT, s.radius * 1.2, 1);
    light.position.set(s.pos[0], s.pos[1] + 1.5, s.pos[2]);
    scene.add(mesh, light);
    return { s, mesh, light, own: new THREE.Color(s.color), mix: 0 };
  });
  const home = speakers.find((s) => s.home);
  const homeCol = new THREE.Color();
  let last = 0;

  return {
    // t: seconds on the shared time base; synced: ids in sync (home counts as synced); homeColor: any THREE colour
    update(t, synced, homeColor) {
      const dt = Math.max(0, t - last);
      last = t;
      homeCol.set(homeColor);
      shared.uTime.value = t;
      parts.forEach((p, i) => {
        const on = p.s.home || synced.has(p.s.id);
        p.mix = THREE.MathUtils.clamp(p.mix + (on ? dt : -dt) / FADE_S, 0, 1);
        shared.uColor.value[i].copy(p.own).lerp(homeCol, p.mix);
        p.light.color.copy(shared.uColor.value[i]);
        shared.uSync.value[i] = on ? 1 : 0;
        const bpm = (on && home ? home.bpm : p.s.bpm) || 100;
        const beats = (t * bpm) / 60, phase = beats - Math.floor(beats);
        shared.uPhase.value[i] = phase;
        for (let k = 0; k < N; k++) { // same set as mix.js waveRadii, without the per-frame array
          const r = (phase + k) / N * p.s.radius;
          p.mesh.setMatrixAt(k, matrix.makeScale(r, r, r));
        }
        p.mesh.instanceMatrix.needsUpdate = true;
      });
    },
    dispose() {
      for (const { mesh, light } of parts) {
        scene.remove(mesh, light);
        mesh.material.dispose();
        mesh.dispose();
      }
      geometry.dispose();
    },
  };
}
