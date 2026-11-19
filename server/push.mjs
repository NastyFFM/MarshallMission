import fs from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';

// ponytail: subscriptions in one JSON file, capped (new ones are refused when full); a DB only for real operation
const MAX_SUBS = 10000;
const BATCH = 20; // parallel sends
// only real push services, default port: the server POSTs to the endpoint, so anything else would be SSRF
const PUSH_HOST = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;

// keep only what web-push needs; null if the subscription is not plausible
export function cleanSub(s) {
  const e = s?.endpoint, k = s?.keys;
  if (typeof e !== 'string' || e.length > 1000 || typeof k?.p256dh !== 'string' || typeof k?.auth !== 'string') return null;
  if (k.p256dh.length > 200 || k.auth.length > 100) return null;
  try {
    const u = new URL(e);
    if (u.protocol !== 'https:' || u.port || u.username || u.password || !PUSH_HOST.test(u.hostname)) return null;
  } catch { return null; }
  return { endpoint: e, keys: { p256dh: k.p256dh, auth: k.auth } };
}

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const writeJson = (f, v) => { // tmp + rename: a crash never leaves half a file
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(v));
  fs.renameSync(`${f}.tmp`, f);
};

export function createPush({ file, vapidFile, env = process.env, sendNotification }) {
  let keys = env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY ? { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY } : readJson(vapidFile);
  if (!keys?.publicKey || !keys?.privateKey) writeJson(vapidFile, keys = webpush.generateVAPIDKeys());
  const subject = env.VAPID_SUBJECT || 'mailto:rico@example.com';
  const deliver = sendNotification || ((s, payload) => webpush.sendNotification(s, payload, { vapidDetails: { subject, ...keys }, TTL: 86400, timeout: 10000 }));
  let subs = (readJson(file) || []).map(cleanSub).filter(Boolean);
  const save = () => writeJson(file, subs);

  return {
    publicKey: keys.publicKey,
    count: () => subs.length,
    // 'ok' | 'bad' | 'full'
    subscribe(raw) {
      const s = cleanSub(raw);
      if (!s) return 'bad';
      const i = subs.findIndex((x) => x.endpoint === s.endpoint);
      if (i < 0 && subs.length >= MAX_SUBS) return 'full';
      if (i < 0) subs.push(s); else subs[i] = s;
      save();
      return 'ok';
    },
    async send({ text = '', image = '' } = {}) {
      const payload = JSON.stringify({ text, image });
      const dead = new Set();
      let sent = 0;
      for (let i = 0; i < subs.length; i += BATCH) {
        await Promise.all(subs.slice(i, i + BATCH).map(async (s) => {
          try { await deliver(s, payload); sent++; } catch (e) { if (e?.statusCode === 404 || e?.statusCode === 410) dead.add(s.endpoint); }
        }));
      }
      if (dead.size) { subs = subs.filter((s) => !dead.has(s.endpoint)); save(); }
      return { sent, removed: dead.size };
    },
  };
}
