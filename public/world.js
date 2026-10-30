// Scene pieces shared by the TV and the editor, so both place everything from the layout the same way.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
export const rad = THREE.MathUtils.degToRad;

export const assetPath = (file) => '/assets/' + encodeURIComponent(file);
let resolveAsset = (path) => path;
export const useAssetUrls = (fn) => { resolveAsset = fn; }; // the TV hands in its preloaded blob URLs

// GLB from assets/; resolves to null if the file can't be loaded so the rest of the scene still works
export const loadModel = (file) => loader.loadAsync(resolveAsset(assetPath(file))).then((g) => g.scene, () => null);

export function placeModel(obj, m) {
  obj.position.fromArray(m.pos);
  obj.rotation.set(0, rad(m.rotY), 0);
  obj.scale.fromArray(m.scale);
}

// gift spot on the floor; the gift box sits on it once placed
export function makeMarker() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), new THREE.MeshLambertMaterial({ color: 0xffd84a, emissive: 0xffb400, emissiveIntensity: 0 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.01;
  return m;
}
export function makeGift() {
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshLambertMaterial({ color: 0xc8202a }));
  g.position.y = 0.15;
  return g;
}

// click zone in front of the fireplace (the fireplace itself is part of a model); a unit box scaled to `size`
export function makeFireplaceZone() {
  return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, opacity: 0, depthWrite: false }));
}
export function placeFireplaceZone(zone, f) {
  zone.position.fromArray(f.pos);
  zone.scale.fromArray(f.size);
}
