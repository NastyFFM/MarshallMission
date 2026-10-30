import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export const MAX_MESSAGE = 140;

// Personal message for the friend: plain text, no control characters, short.
export function cleanMessage(m) {
  return typeof m === 'string' ? m.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, MAX_MESSAGE) : '';
}

// Gift links a winner sends to a friend. Each one reveals its voucher code exactly once.
// ponytail: one JSON file rewritten on every change; fine for a store promotion, use a DB for real volumes
export function createGiftStore(file, { now = () => Date.now(), newToken = () => randomBytes(12).toString('base64url') } = {}) {
  let gifts = {};
  try { gifts = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch {}
  const save = () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(gifts, null, 2));
  };
  return {
    create(message) {
      const token = newToken();
      gifts[token] = { message: cleanMessage(message), createdAt: now(), redeemedAt: null };
      save();
      return token;
    },
    get(token) {
      const g = Object.hasOwn(gifts, token) ? gifts[token] : null;
      return g && { message: g.message, redeemed: !!g.redeemedAt };
    },
    // true the first time, false when unknown or already redeemed
    redeem(token) {
      const g = Object.hasOwn(gifts, token) ? gifts[token] : null;
      if (!g || g.redeemedAt) return false;
      g.redeemedAt = now();
      save();
      return true;
    },
  };
}
