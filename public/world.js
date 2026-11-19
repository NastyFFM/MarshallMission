// Scene pieces shared by the TV and the editor, so both place everything from the layout the same way.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
export const rad = THREE.MathUtils.degToRad;

export const assetPath = (file) => '/assets/' + file.split('/').map(encodeURIComponent).join('/'); // keeps GLB/x.glb's slash
let resolveAsset = (path) => path;
export const useAssetUrls = (fn) => { resolveAsset = fn; }; // the TV hands in its preloaded blob URLs

// GLB from assets/; resolves to null if the file can't be loaded so the rest of the scene still works
export const loadModel = (file) => loader.loadAsync(resolveAsset(assetPath(file))).then((g) => g.scene, () => null);

export function placeModel(obj, m) {
  obj.position.fromArray(m.pos);
  obj.rotation.set(0, rad(m.rotY), 0);
  obj.scale.fromArray(m.scale);
}

// trigger zone: a translucent unit box scaled to zone.size, standing on zone.pos (pos[1] is the floor of the box)
export function makeZoneBox() {
  return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0x19e6d4, transparent: true, opacity: 0.25, depthWrite: false }));
}
export function placeZoneBox(mesh, zone) {
  mesh.position.set(zone.pos[0], zone.pos[1] + zone.size[1] / 2, zone.pos[2]);
  mesh.scale.fromArray(zone.size);
}

// ponytail: the gift/marker/fireplace helpers below stay only until editor.js (their last user) is rewritten
// gift spot on the floor; the gift box sits on it once placed
export function makeMarker() {
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.22, 32), new THREE.MeshLambertMaterial({ color: 0xffd84a, emissive: 0xffb400, emissiveIntensity: 0 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.01;
  return m;
}
// the gift that appears on a spot: the spot's model (assets/GLB/…), sized so its longest side is 30 cm × scale
// and standing on the floor; a red box until it has loaded or if there is none
const GIFT_SIZE = 0.3;
export function makeGift(gift = {}) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(GIFT_SIZE, GIFT_SIZE, GIFT_SIZE), new THREE.MeshLambertMaterial({ color: 0xc8202a }));
  box.position.y = GIFT_SIZE / 2;
  g.add(box);
  placeGift(g, gift);
  if (gift.model) loadModel(gift.model).then((obj) => {
    if (!obj) return;
    const b = new THREE.Box3().setFromObject(obj), size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    const k = GIFT_SIZE / (Math.max(size.x, size.y, size.z) || 1);
    obj.scale.setScalar(k);
    obj.position.set(-c.x * k, -b.min.y * k, -c.z * k);
    g.remove(box);
    g.add(obj);
    g.dispatchEvent({ type: 'loaded' });
  });
  return g;
}
export function placeGift(g, gift) {
  g.rotation.set(0, rad(gift.rotY ?? 0), 0);
  g.scale.setScalar(gift.scale ?? 1);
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
