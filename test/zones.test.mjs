import test from 'node:test';
import assert from 'node:assert/strict';
import { inside, available, nextTrigger, actionableZone, hintZone, activeIn } from '../public/zones.js';

const Z = (id, o = {}) => ({ id, pos: [0, 0, 0], size: [2, 1, 2], trigger: 'enter', hint: '', after: [], once: true, ...o });
const S = (...a) => new Set(a);

test('inside uses the x/z footprint', () => {
  assert.ok(inside(Z('a'), 0.9, 0.9));
  assert.ok(!inside(Z('a'), 1.1, 0));
});
test('enter, leave and action each fire once', () => {
  const zs = [Z('e'), Z('l', { trigger: 'leave' }), Z('a', { trigger: 'action' })];
  assert.equal(nextTrigger([zs[0]], S(), S('e'), {}, false).id, 'e');
  assert.equal(nextTrigger([zs[0]], S('e'), S('e'), {}, false), null);
  assert.equal(nextTrigger([zs[1]], S('l'), S(), {}, false).id, 'l');
  assert.equal(nextTrigger([zs[1]], S(), S(), {}, false), null);
  assert.equal(nextTrigger([zs[2]], S('a'), S('a'), {}, true).id, 'a');
  assert.equal(nextTrigger([zs[2]], S('a'), S('a'), {}, false), null);
  assert.equal(nextTrigger([zs[2]], S(), S(), {}, true), null);
});
test('once blocks refiring; without once it refires', () => {
  assert.equal(nextTrigger([Z('e')], S(), S('e'), { e: true }, false), null);
  assert.equal(nextTrigger([Z('e', { once: false })], S(), S('e'), { e: true }, false).id, 'e');
});
test('after blocks until fired', () => {
  const z = Z('b', { after: ['a'] });
  assert.ok(!available(z, {}));
  assert.equal(nextTrigger([z], S(), S('b'), {}, false), null);
  assert.equal(nextTrigger([z], S(), S('b'), { a: true }, false).id, 'b');
});
test('overlapping zones: first in list order fires', () => {
  assert.equal(nextTrigger([Z('x'), Z('y')], S(), S('x', 'y'), {}, false).id, 'x');
});
test('actionableZone and hintZone', () => {
  const zs = [Z('h', { hint: 'look' }), Z('a', { trigger: 'action' })];
  assert.equal(actionableZone(zs, S('h', 'a'), {}).id, 'a');
  assert.equal(actionableZone(zs, S('h'), {}), null);
  assert.equal(hintZone(zs, S('h', 'a'), {}).id, 'h');
  assert.equal(hintZone(zs, S('h'), { h: true }), null);
});
test('enter fires when a zone becomes available while the player is already inside it', () => {
  // "Alle" covers the whole suite and waits for the four rooms: the player never steps in, it unlocks around them
  const zs = [Z('room', { trigger: 'action' }), Z('all', { after: ['room'] })];
  let fired = {};
  const now = S('room', 'all');
  let prev = activeIn(zs, now, fired);
  assert.equal(nextTrigger(zs, prev, now, fired, false), null); // locked
  fired = { room: true };
  assert.equal(nextTrigger(zs, prev, now, fired, false).id, 'all'); // unlocked while inside
  fired = { room: true, all: true };
  prev = activeIn(zs, now, fired);
  assert.equal(nextTrigger(zs, prev, now, fired, false), null); // once
});
