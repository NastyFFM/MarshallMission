// Scene pieces shared by the TV and the editor, so both place everything from the layout the same way.
import * as THREE from 'three';
import { lookFile } from './look.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // models compressed with EXT_meshopt_compression (e.g. the Tripo living room)
export const rad = THREE.MathUtils.degToRad;

export const assetPath = (file) => '/assets/' + lookFile(file).split('/').map(encodeURIComponent).join('/'); // keeps GLB/x.glb's slash
let resolveAsset = (path) => path;
export const useAssetUrls = (fn) => { resolveAsset = fn; }; // the TV hands in its preloaded blob URLs

// GLB from assets/; resolves to null if the file can't be loaded so the rest of the scene still works
export const loadModel = (file) => loader.loadAsync(resolveAsset(assetPath(file))).then((g) => g.scene, () => null);

// Marshall look: the room renders in black and white (the sound waves keep their colours, they are separate meshes).
// Patches each material's fragment shader to output luminance only.
export function blackAndWhite(obj) {
  obj.traverse((o) => {
    for (const mat of [o.material].flat().filter(Boolean)) {
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, '  gl_FragColor.rgb = vec3(dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)));\n}');
      };
      mat.customProgramCacheKey = () => 'bw';
      mat.needsUpdate = true;
    }
  });
  return obj;
}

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

// speaker placeholder: a 0.25×0.15×0.12 m black box with a thin gold edge (used when no speaker model is set or it fails)
export function makeSpeakerMesh() {
  const geo = new THREE.BoxGeometry(0.25, 0.15, 0.12);
  const box = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x0b0b0b }));
  box.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xc9a227 })));
  return box;
}
export const placeSpeaker = (mesh, speaker) => mesh.position.fromArray(speaker.pos);
