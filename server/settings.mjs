import fs from 'node:fs';
import path from 'node:path';

export const DEFAULTS = {
  deviceMode: 'own', // 'own' = players use their own phones (QR always on idle), 'provided' = the stand's Fold
  controlMode: 'edge',
  totalSeconds: 60,
  penaltySeconds: 10,
  reactSeconds: 2,
  rescueSeconds: 3,
  endSeconds: 4,
  idleTimeoutSeconds: 120,
  noiseThreshold: 1,
  noiseRise: 0.6,
  noiseFall: 0.3,
  deadzone: 0.15,
  walkSpeed: 1.5,
  turnSpeed: 90,
  aimRangeDeg: 25,
  edgeZone: 0.3, // turning starts at 30 % of the way from the centre to the screen edge
  lookPitchDeg: 10, // the view tilts up/down with the flashlight by up to this much
  invertPitch: false,
  giftCount: 3,
  voucherCode: 'XMAS-DEMO',
  redeemUrl: 'https://www.samsung.com/de/', // "To samsung.de" button after the voucher was mailed
  foldRatio: 0.6,
  foldSimulator: true,
  ambientLight: 0.03,
  lampIntensity: 40,
  lampAngleDeg: 19,
  beaconRadius: 2, // pulsing light at each active target, so it shows even behind a sofa
  beaconIntensity: 3,
  idleCrossfadeSeconds: 2,
  introVideoFadeSeconds: 1,
  introSceneFadeSeconds: 1,
  muted: false,
  audioOutput: 'tv', // 'tv' = the films play their sound on the TV/laptop, 'phone' = on the player's phone (<Film>.m4a)
  callAfterSeconds: 3, // Santa calls this long after the last gift is placed (0 = no call)
  tutorial: true, // short turn / walk / glow tutorial after switching on the light
  endMessageAtSeconds: 8,
};

const RANGES = {
  totalSeconds: [10, 600], penaltySeconds: [0, 120], reactSeconds: [0.5, 10],
  rescueSeconds: [1, 10], endSeconds: [1, 15],
  idleTimeoutSeconds: [10, 600], noiseThreshold: [0.1, 10], noiseRise: [0, 10],
  noiseFall: [0, 10], deadzone: [0, 0.9], walkSpeed: [0.1, 10], turnSpeed: [1, 360],
  aimRangeDeg: [5, 90], edgeZone: [0.3, 0.99], lookPitchDeg: [0, 45], giftCount: [3, 4], foldRatio: [0.3, 1],
  ambientLight: [0, 1], lampIntensity: [0, 500], lampAngleDeg: [5, 60], beaconRadius: [0.5, 10], beaconIntensity: [0, 50],
  idleCrossfadeSeconds: [0, 5], introVideoFadeSeconds: [0, 5], introSceneFadeSeconds: [0, 5],
  callAfterSeconds: [0, 600], endMessageAtSeconds: [0, 60],
};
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
    const v = src[k];
    if (ENUMS[k]) out[k] = ENUMS[k].includes(v) ? v : def;
    else if (k === 'redeemUrl') out[k] = typeof v === 'string' && /^https:\/\/\S{1,500}$/.test(v.trim()) ? v.trim() : def;
    else if (typeof def === 'string') out[k] = (typeof v === 'string' && v.trim().slice(0, 32).trim()) || def; // voucher code
    else if (typeof def === 'boolean') out[k] = typeof v === 'boolean' ? v : def;
    else if (typeof v !== 'number' || !Number.isFinite(v)) out[k] = def;
    else {
      const [min, max] = RANGES[k];
      const n = Math.min(max, Math.max(min, v));
      out[k] = k === 'giftCount' ? Math.round(n) : n;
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
