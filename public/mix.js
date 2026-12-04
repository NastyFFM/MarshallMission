// Pure speaker mix and wave math (no DOM, no imports).

// 1 up to radius/2, cosine falloff to 0 at radius, 0 beyond.
export function gainAt(dist, radius) {
  const half = radius / 2;
  if (dist <= half) return 1;
  if (dist >= radius) return 0;
  return 0.5 * (1 + Math.cos(Math.PI * (dist - half) / half));
}

// Per speaker [own, home] gains. Synced or home speakers play on the home channel.
export function speakerGains(speakers, pos, synced) {
  const out = {};
  for (const s of speakers) {
    const g = gainAt(Math.hypot(pos.x - s.pos[0], pos.z - s.pos[2]), s.radius);
    if (s.home || synced.has(s.id)) out[s.id] = [0, g];
    else out[s.id] = s.track ? [g, 0] : [0, 0];
  }
  return out;
}

// Per speaker stereo pan -1 (left) … 1 (right), from where it stands relative to the player's view.
// Centred when standing on it (no hard flip while walking through). ponytail: no front/back cue (stereo can't).
export function speakerPans(speakers, pos, yaw) {
  const out = {};
  for (const s of speakers) {
    const dx = s.pos[0] - pos.x, dz = s.pos[2] - pos.z, d = Math.hypot(dx, dz);
    out[s.id] = d < 1e-6 ? 0 : ((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d) * Math.min(1, d / 1.5);
  }
  return out;
}

// n shells, one new per beat, each growing 0 -> radius over n beats; ascending.
export function waveRadii(t, bpm, radius, n = 6) {
  const beats = (t * bpm) / 60;
  const out = [];
  for (let k = 0; k < n; k++) out.push((((beats + k) % n + n) % n) / n * radius);
  return out.sort((a, b) => a - b);
}

export const syncedCount = (speakers, synced) => speakers.filter((s) => synced.has(s.id)).length;
