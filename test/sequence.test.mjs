import test from 'node:test';
import assert from 'node:assert/strict';
import { runSequence } from '../public/sequence.js';

const rec = (log, extra = {}) => ({
  tvVideo: async (a) => { log.push('tv:' + a.file); },
  wait: async (a) => { log.push('wait'); },
  phoneMessage: async (a) => { log.push('msg'); },
  call: async (a) => { log.push('call'); },
  hint: async (a) => { log.push('hint'); },
  ...extra,
});

test('actions run in order', async () => {
  const log = [];
  const r = await runSequence([{ type: 'tvVideo', file: 'a' }, { type: 'wait' }, { type: 'hint' }, { type: 'call' }], rec(log));
  assert.equal(r, 'done');
  assert.deepEqual(log, ['tv:a', 'wait', 'hint', 'call']);
});
test('a rejecting or missing handler is skipped', async () => {
  const log = [];
  const h = rec(log, { tvVideo: async () => { throw new Error('x'); } });
  delete h.call;
  assert.equal(await runSequence([{ type: 'tvVideo' }, { type: 'call' }, { type: 'hint' }], h), 'done');
  assert.deepEqual(log, ['hint']);
});
test('win stops the sequence', async () => {
  const log = [];
  assert.equal(await runSequence([{ type: 'hint' }, { type: 'win' }, { type: 'hint' }], rec(log)), 'win');
  assert.deepEqual(log, ['hint']);
});
test('abort mid-wait gives cancelled', async () => {
  const log = [];
  const ac = new AbortController();
  const h = rec(log, { wait: (a, s) => new Promise((r) => s.addEventListener('abort', r)) });
  const p = runSequence([{ type: 'wait' }, { type: 'hint' }], h, { signal: ac.signal });
  setTimeout(() => ac.abort(), 10);
  assert.equal(await p, 'cancelled');
  assert.deepEqual(log, []);
});
test('phoneMessage gets the open timeout; a long film after opening is not cut off', async () => {
  const log = [];
  const h = rec(log, {
    phoneMessage: async (a, s, { openTimeoutMs }) => {
      log.push('open<=' + openTimeoutMs);
      await new Promise((r) => setTimeout(r, 60)); // opened in time, then a film 3× longer than the timeout
      log.push('film done');
    },
  });
  assert.equal(await runSequence([{ type: 'phoneMessage' }, { type: 'hint' }], h, { messageTimeoutMs: 20 }), 'done');
  assert.deepEqual(log, ['open<=20', 'film done', 'hint']);
});
test('phoneMessage that times out waiting for opened is skipped', async () => {
  const log = [];
  const h = rec(log, { phoneMessage: (a, s, { openTimeoutMs }) => new Promise((_, rej) => setTimeout(rej, openTimeoutMs)) });
  assert.equal(await runSequence([{ type: 'phoneMessage' }, { type: 'hint' }], h, { messageTimeoutMs: 20 }), 'done');
  assert.deepEqual(log, ['hint']);
});
