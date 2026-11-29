// Pure trigger-zone logic. A zone: { id, pos:[x,y,z], size:[x,y,z], trigger, hint, after, once, actions }.
export const inside = (z, x, zz) =>
  Math.abs(x - z.pos[0]) <= z.size[0] / 2 && Math.abs(zz - z.pos[2]) <= z.size[2] / 2;
export const available = (z, fired) =>
  !(z.once && fired[z.id]) && (z.after || []).every((id) => fired[id]);

export function nextTrigger(zones, prevIn, nowIn, fired, actionPressed) {
  return zones.find((z) => available(z, fired) && (
    (z.trigger === 'enter' && nowIn.has(z.id) && !prevIn.has(z.id)) ||
    (z.trigger === 'leave' && prevIn.has(z.id) && !nowIn.has(z.id)) ||
    (z.trigger === 'action' && nowIn.has(z.id) && actionPressed))) || null;
}
export const actionableZone = (zones, nowIn, fired) =>
  zones.find((z) => z.trigger === 'action' && nowIn.has(z.id) && available(z, fired)) || null;
export const hintZone = (zones, nowIn, fired) =>
  zones.find((z) => nowIn.has(z.id) && z.hint && available(z, fired)) || null;
// The zones the player is in that can fire right now. Kept as "previous" instead of the raw nowIn, so an `enter`
// zone also fires when it unlocks while the player already stands in it (e.g. one zone over the whole suite).
export const activeIn = (zones, nowIn, fired) =>
  new Set(zones.filter((z) => nowIn.has(z.id) && available(z, fired)).map((z) => z.id));
