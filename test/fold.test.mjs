import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../server/settings.mjs';
import { isOpen } from '../public/fold.js';

test('isOpen', () => {
  assert.equal(isOpen(968, 2376, DEFAULTS), false);
  assert.equal(isOpen(1856, 2160, DEFAULTS), true);
  assert.equal(isOpen(2160, 1856, DEFAULTS), true);
  assert.equal(isOpen(1440, 3120, DEFAULTS), false);
});
