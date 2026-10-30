import fs from 'node:fs';
import path from 'node:path';

// Scene layout from the editor: where the GLB models sit, where the player spawns, the gift spots,
// the fireplace click zone and the walkable area. Units are metres, angles degrees.
export const DEFAULT_LAYOUT = {
  models: {},
  spawn: { pos: [0, 1.5, 1.9], yaw: 0 },
  gifts: [[2.45, 0, -1.05], [2.04, 0, -1.94], [2.29, 0, -2.89]],
  fireplace: { pos: [0, 0.6, 2.7], size: [1.6, 1.2, 0.6] },
  bounds: { min: [-3.7, -2.7], max: [3.7, 2.7] },
};

const num = (v, def, min = -100, max = 100) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const vec = (v, def, min, max) => def.map((d, i) => num(Array.isArray(v) ? v[i] : undefined, d, min, max));

// models: one entry per GLB file in assets/ (new files appear with defaults, removed files drop out)
export function sanitizeLayout(input, glbFiles = []) {
  const src = input && typeof input === 'object' ? input : {};
  const d = DEFAULT_LAYOUT;
  const models = {};
  for (const f of glbFiles) {
    const m = src.models?.[f] ?? {};
    models[f] = { pos: vec(m.pos, [0, 0, 0]), rotY: num(m.rotY, 0, -360, 360), scale: vec(m.scale, [1, 1, 1], 0.01, 100) };
  }
  const gifts = (Array.isArray(src.gifts) ? src.gifts : d.gifts).slice(0, 8).map((g) => vec(g, [0, 0, 0]));
  const lo = vec(src.bounds?.min, d.bounds.min), hi = vec(src.bounds?.max, d.bounds.max);
  return {
    models,
    spawn: { pos: vec(src.spawn?.pos, d.spawn.pos), yaw: num(src.spawn?.yaw, d.spawn.yaw, -360, 360) },
    gifts: gifts.length ? gifts : d.gifts.map((g) => [...g]),
    fireplace: { pos: vec(src.fireplace?.pos, d.fireplace.pos), size: vec(src.fireplace?.size, d.fireplace.size, 0.05, 20) },
    bounds: { min: [Math.min(lo[0], hi[0]), Math.min(lo[1], hi[1])], max: [Math.max(lo[0], hi[0]), Math.max(lo[1], hi[1])] },
  };
}

export const glbFilesIn = (dir) => { try { return fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.glb')).sort(); } catch { return []; } };

export function loadLayout(file, glbFiles) {
  try { return sanitizeLayout(JSON.parse(fs.readFileSync(file, 'utf8')), glbFiles); }
  catch { return sanitizeLayout({}, glbFiles); }
}

export function saveLayout(file, layout) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(layout, null, 2));
}
