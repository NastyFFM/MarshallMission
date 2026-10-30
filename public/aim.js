export const wrapDeg = (d) => {
  const m = ((d % 360) + 360) % 360;
  return m > 180 ? m - 360 : m;
};
const clamp = (v) => Math.max(-1, Math.min(1, v));

export function aimToScreen({ yaw, pitch }, calib, s) {
  const x = -wrapDeg(yaw - calib.yaw) / s.aimRangeDeg;
  const y = (s.invertPitch ? -1 : 1) * (pitch - calib.pitch) / s.aimRangeDeg;
  return { x: clamp(x), y: clamp(y) };
}

export function turnRate(mode, aimX, joyX, s) {
  const joy = joyX * s.turnSpeed;
  const over = Math.abs(aimX) - s.edgeZone;
  const edge = over > 0 ? Math.sign(aimX) * over / (1 - s.edgeZone) * s.turnSpeed : 0;
  return mode === 'joystick' ? joy : mode === 'edge' ? edge : joy + edge;
}
