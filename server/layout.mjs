import fs from 'node:fs';
import path from 'node:path';

// Scene layout from the editor: model instances, videos, spawn, walkable area and trigger zones with their
// action sequences. Units are metres, angles degrees.
export const DEFAULT_LAYOUT = {
  models: [],
  videos: { idle: 'IdleLoop.mp4', intro: 'GameIntro.mp4', lose: '', won: '' }, // won: loop on the end screen
  spawn: { pos: [0, 1.5, 1.9], yaw: 0 },
  bounds: { min: [-3.7, -2.7], max: [3.7, 2.7] },
  zones: [],
  speakers: [],
};

const num = (v, def, min = -100, max = 100) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def);
const vec = (v, def, min, max) => def.map((d, i) => num(Array.isArray(v) ? v[i] : undefined, d, min, max));
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

// relative asset path or ''
export const cleanFile = (v) => (typeof v === 'string' && /^[A-Za-z0-9._-][A-Za-z0-9._/ -]{0,119}$/.test(v) && !v.includes('..') ? v : '');

const TRIGGERS = ['enter', 'leave', 'action'];

function action(a, speakerIds = []) {
  const t = a?.type;
  if (t === 'tvVideo' || t === 'call') return { type: t, file: cleanFile(a.file) };
  if (t === 'wait') return { type: t, seconds: num(a.seconds, 1, 0, 120) };
  if (t === 'phoneMessage') {
    const kind = ['text', 'image', 'video'].includes(a.kind) ? a.kind : 'text', file = cleanFile(a.file);
    // a TV film on open only for a phone video (the phone's clip carries the sound and reports its end)
    return { type: t, kind, file, text: str(a.text, 500), tvVideoOnOpen: kind === 'video' && file ? cleanFile(a.tvVideoOnOpen) : '' };
  }
  if (t === 'hint') return { type: t, text: str(a.text, 200), seconds: num(a.seconds, 5, 0, 60) };
  if (t === 'done') return { type: t, title: str(a.title, 60), text: str(a.text, 120), seconds: num(a.seconds, 3, 1, 20) };
  if (t === 'win') return { type: t };
  if (t === 'sync') return speakerIds.includes(a.speaker) ? { type: t, speaker: a.speaker } : null;
  if (t === 'playlist') {
    const tracks = (Array.isArray(a.tracks) ? a.tracks : []).filter((x) => x && typeof x === 'object').slice(0, 8).map((x) => ({ title: str(x.title, 60), artist: str(x.artist, 60) }));
    return { type: t, title: str(a.title, 60), cover: cleanFile(a.cover), tracks };
  }
  return null;
}

// ids: keep a valid unique one, else hand out prefix1, prefix2, ...
function uniqueIds(list, prefix) {
  const used = new Set();
  const ids = list.map((x) => { const id = typeof x?.id === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(x.id) && !used.has(x.id) ? x.id : null; if (id) used.add(id); return id; });
  let n = 0;
  return ids.map((id) => { if (id) return id; while (used.has(prefix + ++n)); used.add(prefix + n); return prefix + n; });
}

export function sanitizeLayout(input) {
  const src = input && typeof input === 'object' ? input : {};
  const d = DEFAULT_LAYOUT;
  // old layouts: models was an object keyed by file name
  const rawModels = Array.isArray(src.models) ? src.models : src.models && typeof src.models === 'object'
    ? Object.entries(src.models).map(([file, m]) => ({ ...m, file })) : [];
  const mi = rawModels.filter((m) => m && typeof m === 'object' && cleanFile(m.file)).slice(0, 200);
  const mids = uniqueIds(mi, 'm');
  const models = mi.map((m, i) => ({ id: mids[i], file: m.file, pos: vec(m.pos, [0, 0, 0]), rotY: num(m.rotY, 0, -360, 360), scale: vec(m.scale, [1, 1, 1], 0.01, 100) }));

  const si = (Array.isArray(src.speakers) ? src.speakers : []).filter((x) => x && typeof x === 'object').slice(0, 8);
  const sids = uniqueIds(si, 's');
  let homeAt = si.findIndex((x) => x.home === true);
  if (homeAt < 0) homeAt = 0;
  const speakers = si.map((x, i) => ({
    id: sids[i], name: str(x.name, 60), pos: vec(x.pos, [0, 0, 0]),
    color: typeof x.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(x.color) ? x.color.toLowerCase() : '#ff7300',
    track: cleanFile(x.track), radius: num(x.radius, 6, 1, 30), bpm: num(x.bpm, 100, 40, 200), home: i === homeAt,
  }));

  const zi = (Array.isArray(src.zones) ? src.zones : []).filter((z) => z && typeof z === 'object').slice(0, 50);
  const zids = uniqueIds(zi, 'z');
  const zones = zi.map((z, i) => ({
    id: zids[i], name: str(z.name, 60), pos: vec(z.pos, [0, 0, 0]), size: vec(z.size, [1, 1, 1], 0.05, 60),
    trigger: TRIGGERS.includes(z.trigger) ? z.trigger : 'enter', hint: str(z.hint, 120), label: str(z.label, 12),
    after: [...new Set(Array.isArray(z.after) ? z.after : [])].filter((a) => a !== zids[i] && zids.includes(a)),
    once: typeof z.once === 'boolean' ? z.once : true, glow: typeof z.glow === 'boolean' ? z.glow : true,
    actions: (Array.isArray(z.actions) ? z.actions : []).slice(0, 20).map((a) => action(a, sids)).filter(Boolean),
  }));

  const v = src.videos && typeof src.videos === 'object' ? src.videos : {};
  const videos = Object.fromEntries(Object.entries(d.videos).map(([k, def]) => [k, k in v ? cleanFile(v[k]) : def]));
  const lo = vec(src.bounds?.min, d.bounds.min), hi = vec(src.bounds?.max, d.bounds.max);
  return {
    models, videos,
    spawn: { pos: vec(src.spawn?.pos, d.spawn.pos), yaw: num(src.spawn?.yaw, d.spawn.yaw, -360, 360) },
    bounds: { min: [Math.min(lo[0], hi[0]), Math.min(lo[1], hi[1])], max: [Math.max(lo[0], hi[0]), Math.max(lo[1], hi[1])] },
    zones, speakers,
  };
}

export function loadLayout(file) {
  try { return sanitizeLayout(JSON.parse(fs.readFileSync(file, 'utf8'))); }
  catch { return sanitizeLayout({}); }
}

export function saveLayout(file, layout) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(layout, null, 2));
}
