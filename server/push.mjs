import fs from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';

// ponytail: subscriptions in one JSON file, capped; a DB only for real operation
const MAX_SUBS = 10000;

// keep only what web-push needs; null if the subscription is not plausible
export function cleanSub(s) {
  const e = s?.endpoint, k = s?.keys;
  if (typeof e !== 'string' || e.length > 1000 || typeof k?.p256dh !== 'string' || typeof k?.auth !== 'string') return null;
  if (k.p256dh.length > 200 || k.auth.length > 100) return null;
  try { if (new URL(e).protocol !== 'https:') return null; } catch { return null; }
  return { endpoint: e, keys: { p256dh: k.p256dh, auth: k.auth } };
}

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v)); };

export function createPush({ file, vapidFile, env = process.env, sendNotification }) {
  let keys = env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY ? { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY } : readJson(vapidFile);
  if (!keys?.publicKey || !keys?.privateKey) writeJson(vapidFile, keys = webpush.generateVAPIDKeys());
  const subject = env.VAPID_SUBJECT || 'mailto:rico@example.com';
  const deliver = sendNotification || ((s, payload) => webpush.sendNotification(s, payload, { vapidDetails: { subject, ...keys }, TTL: 86400 }));
  let subs = (readJson(file) || []).map(cleanSub).filter(Boolean);
  const save = () => writeJson(file, subs);

  return {
    publicKey: keys.publicKey,
    count: () => subs.length,
    subscribe(raw) {
      const s = cleanSub(raw);
      if (!s) return false;
      subs = subs.filter((x) => x.endpoint !== s.endpoint);
      subs.push(s);
      if (subs.length > MAX_SUBS) subs = subs.slice(-MAX_SUBS); // oldest drop out
      save();
      return true;
    },
    async send({ text = '', image = '' } = {}) {
      const payload = JSON.stringify({ text, image });
      const dead = new Set();
      let sent = 0;
      await Promise.all(subs.map(async (s) => {
        try { await deliver(s, payload); sent++; } catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) dead.add(s.endpoint); }
      }));
      if (dead.size) { subs = subs.filter((s) => !dead.has(s.endpoint)); save(); }
      return { sent, removed: dead.size };
    },
  };
}
