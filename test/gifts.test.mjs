import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGiftStore, cleanMessage, MAX_MESSAGE } from '../server/gifts.mjs';

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sm-gifts-')), 'data', 'gifts.json');

test('a gift link can be redeemed exactly once, and survives a restart', () => {
  const file = tmpFile();
  let n = 0;
  const store = createGiftStore(file, { newToken: () => 'tok' + ++n });
  const t = store.create('Frohe Weihnachten!');
  assert.deepEqual(store.get(t), { message: 'Frohe Weihnachten!', redeemed: false });
  assert.equal(store.redeem(t), true);
  assert.equal(store.redeem(t), false);
  const again = createGiftStore(file);
  assert.deepEqual(again.get(t), { message: 'Frohe Weihnachten!', redeemed: true });
  assert.equal(again.redeem(t), false);
});

test('unknown tokens and prototype keys are not gifts', () => {
  const store = createGiftStore(tmpFile());
  for (const t of ['nope', '__proto__', 'constructor', 'toString']) {
    assert.equal(store.get(t), null, t);
    assert.equal(store.redeem(t), false, t);
  }
});

test('messages are plain, trimmed and short', () => {
  assert.equal(cleanMessage('  Hallo\nDu\u0007!  '), 'Hallo Du !');
  assert.equal(cleanMessage('x'.repeat(500)).length, MAX_MESSAGE);
  assert.equal(cleanMessage(42), '');
  assert.equal(cleanMessage('<b>hi</b>'), '<b>hi</b>'); // shown with textContent, never as HTML
});
