import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPush, cleanSub } from '../server/push.mjs';

const sub = (n) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: 'p' + n, auth: 'a' + n } });

function setup(sendNotification) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gta-push-'));
  const file = path.join(dir, 'push.json');
  const p = createPush({ file, vapidFile: path.join(dir, 'vapid.json'), env: {}, sendNotification });
  return { p, file, dir };
}

test('keys are generated once and kept', () => {
  const { p, dir } = setup();
  assert.ok(p.publicKey.length > 40);
  const again = createPush({ file: path.join(dir, 'push.json'), vapidFile: path.join(dir, 'vapid.json'), env: {} });
  assert.equal(again.publicKey, p.publicKey);
});

test('subscribe dedupes by endpoint and rejects junk', () => {
  const { p } = setup();
  assert.equal(p.subscribe(sub(1)), 'ok');
  assert.equal(p.subscribe(sub(1)), 'ok');
  assert.equal(p.count(), 1);
  assert.equal(p.subscribe({ endpoint: 'http://fcm.googleapis.com/1', keys: { p256dh: 'a', auth: 'b' } }), 'bad');
  assert.equal(p.subscribe({ endpoint: 'https://fcm.googleapis.com/1' }), 'bad');
  assert.equal(p.count(), 1);
  assert.equal(cleanSub({ ...sub(2), extra: 'x'.repeat(5000) }).extra, undefined); // only endpoint + keys are stored
});

test('send removes endpoints that answer 410 and updates the file', async () => {
  const got = [];
  const { p, file } = setup(async (s, payload) => {
    got.push(JSON.parse(payload));
    if (s.endpoint.endsWith('/2')) throw { statusCode: 410 };
    if (s.endpoint.endsWith('/3')) throw { statusCode: 500 }; // other errors keep the subscription
  });
  for (const n of [1, 2, 3]) p.subscribe(sub(n));
  const r = await p.send({ text: 'Hi', image: 'pier.jpg' });
  assert.deepEqual(r, { sent: 1, removed: 1 });
  assert.deepEqual(got[0], { text: 'Hi', image: 'pier.jpg' });
  assert.equal(p.count(), 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).map((s) => s.endpoint), [sub(1).endpoint, sub(3).endpoint]);
});

test('only known push hosts on the default port (no SSRF)', () => {
  const ok = (endpoint) => !!cleanSub({ endpoint, keys: { p256dh: 'p', auth: 'a' } });
  for (const e of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://wns2-par02p.notify.windows.com/w/?token=x']) assert.ok(ok(e), e);
  for (const e of ['https://example.com/x', 'https://fcm.googleapis.com:8443/x', 'https://127.0.0.1/x', 'https://push.apple.com.evil.com/x',
    'https://evilpush.apple.com.example/x', 'https://u:p@fcm.googleapis.com/x', 'https://localhost/x']) assert.ok(!ok(e), e);
});
