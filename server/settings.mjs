import fs from 'node:fs';
import path from 'node:path';
import { cleanFile } from './layout.mjs';

export const DEFAULTS = {
  deviceMode: 'own', // 'own' = players use their own phones (QR always on idle), 'provided' = the stand's Fold
  controlMode: 'edge',
  totalSeconds: 0, // 0 = no countdown
  endSeconds: 4,
  idleTimeoutSeconds: 120,
  deadzone: 0.15,
  walkSpeed: 1.5,
  turnSpeed: 90,
  aimRangeDeg: 25,
  edgeZone: 0.3, // turning starts at 30 % of the way from the centre to the screen edge
  lookPitchDeg: 10, // the view tilts up/down with the flashlight by up to this much
  invertPitch: false,
  voucherCode: 'MARSHALL-DEMO',
  voucherImage: 'voucher_marshall.jpg',
  voucherText: "Thanks for starting the party. Here's something from Marshall for you.",
  actionLabel: 'SYNC', // label of the action button on the phone
  chatName: 'Legends on Tour',
  chatAvatar: 'legends_avatar.jpg',
  shopUrl: 'https://www.marshall.com/',
  speakerModel: '3dModels/swift.glb', // speaker model file (Marshall Swift M), '' = built-in placeholder
  mixVolume: 0.8,
  ambientLight: 0.03,
  lampIntensity: 40,
  lampAngleDeg: 38,
  idleCrossfadeSeconds: 0, // 0 = the idle video loops by itself (no crossfade)
  introVideoFadeSeconds: 1,
  introSceneFadeSeconds: 1,
  muted: false,
  audioOutput: 'tv', // 'tv' = the films play their sound on the TV/laptop, 'phone' = on the player's phone (<Film>.m4a)
  tutorial: true, // short turn / walk / glow tutorial after switching on the light
};

const RANGES = {
  totalSeconds: [0, 600], endSeconds: [1, 15], idleTimeoutSeconds: [10, 600], deadzone: [0, 0.9], walkSpeed: [0.1, 10],
  turnSpeed: [1, 360], aimRangeDeg: [5, 90], edgeZone: [0.3, 0.99], lookPitchDeg: [0, 45],
  ambientLight: [0, 1], mixVolume: [0, 1], lampIntensity: [0, 500], lampAngleDeg: [5, 60],
  idleCrossfadeSeconds: [0, 5], introVideoFadeSeconds: [0, 5], introSceneFadeSeconds: [0, 5],
};
const STR_MAX = { actionLabel: 12, chatName: 40, voucherCode: 32 };
const ENUMS = { controlMode: ['joystick', 'edge', 'both'], deviceMode: ['own', 'provided'], audioOutput: ['tv', 'phone'] };

// settings without the voucher code: what TVs, phones and anyone without the admin key may see
export function publicSettings(s) {
  const { voucherCode, ...pub } = s;
  return pub;
}

export function sanitize(input) {
  const src = input && typeof input === 'object' ? input : {};
  const out = {};
  for (const [k, def] of Object.entries(DEFAULTS)) {
    const v = k === 'chatAvatar' && src[k] === undefined ? src.ricoAvatar : src[k]; // ricoAvatar: old name
    if (ENUMS[k]) out[k] = ENUMS[k].includes(v) ? v : def;
    else if (k === 'voucherImage' || k === 'chatAvatar' || k === 'speakerModel') out[k] = typeof v === 'string' && (v === '' || cleanFile(v)) ? v : def;
    else if (k === 'voucherText') out[k] = typeof v === 'string' ? v.trim().slice(0, 200) : def;
    else if (k === 'shopUrl') out[k] = typeof v === 'string' && /^https:\/\/\S{1,200}$/.test(v.trim()) ? v.trim() : def;
    else if (typeof def === 'string') out[k] = (typeof v === 'string' && v.trim().slice(0, STR_MAX[k]).trim()) || def; // short labels, voucher code
    else if (typeof def === 'boolean') out[k] = typeof v === 'boolean' ? v : def;
    else if (typeof v !== 'number' || !Number.isFinite(v)) out[k] = def;
    else {
      const [min, max] = RANGES[k];
      const n = Math.min(max, Math.max(min, v));
      out[k] = n;
    }
  }
  return out;
}

export function loadSettings(file) {
  try { return sanitize(JSON.parse(fs.readFileSync(file, 'utf8'))); }
  catch { return { ...DEFAULTS }; }
}

export function saveSettings(file, s) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(s, null, 2));
}
