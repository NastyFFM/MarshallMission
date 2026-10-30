import test from 'node:test';
import assert from 'node:assert/strict';
import { createHub } from '../server/hub.mjs';
import { DEFAULTS } from '../server/settings.mjs';

function setup() {
  let n = 0;
  const hub = createHub({ getSettings: () => DEFAULTS, newId: () => 's' + ++n });
  const sock = () => {
    const s = { msgs: [], closed: 0 };
    s.send = (o) => s.msgs.push(o);
    s.close = () => s.closed++;
    s.types = () => s.msgs.map((m) => m.t);
    return s;
  };
  return { hub, sock };
}
const pair = () => {
  const { hub, sock } = setup();
  const tv = sock(), phone = sock();
  const tvH = hub.join('tv', null, tv.send, tv.close);
  const phH = hub.join('phone', 's1', phone.send, phone.close);
  return { hub, sock, tv, phone, tvH, phH };
};

test('tv without id gets new session and settings', () => {
  const { hub, sock } = setup();
  const tv = sock();
  hub.join('tv', null, tv.send, tv.close);
  assert.deepEqual(tv.msgs[0], { t: 'session', id: 's1' });
  const { voucherCode, ...pub } = DEFAULTS;
  assert.deepEqual(tv.msgs[1], { t: 'settings', settings: pub });
  assert.equal('voucherCode' in tv.msgs[1].settings, false);
  assert.deepEqual(tv.msgs[2], { t: 'phone', connected: false });
});

test('tv with known id rejoins same session', () => {
  const { hub, sock } = setup();
  const a = sock(), b = sock();
  const h = hub.join('tv', null, a.send, a.close);
  h.leave();
  hub.join('tv', 's1', b.send, b.close);
  assert.deepEqual(b.msgs[0], { t: 'session', id: 's1' });
});

test('new tv replaces old tv of same session', () => {
  const { hub, sock } = setup();
  const a = sock(), b = sock();
  hub.join('tv', null, a.send, a.close);
  hub.join('tv', 's1', b.send, b.close);
  assert.deepEqual(a.msgs.at(-1), { t: 'replaced' });
  assert.equal(a.closed, 1);
});

test('phone with unknown session gets error and is closed', () => {
  const { hub, sock } = setup();
  const p = sock();
  hub.join('phone', 'nope', p.send, p.close);
  assert.deepEqual(p.msgs, [{ t: 'error', error: 'unknown-session' }]);
  assert.equal(p.closed, 1);
});

test('phone input is relayed to tv', () => {
  const { tv, phH } = pair();
  assert.deepEqual(tv.msgs.at(-1), { t: 'phone', connected: true });
  phH.message(JSON.stringify({ t: 'input', yaw: 1, pitch: 2, jx: 0, jy: 0 }));
  assert.deepEqual(tv.msgs.at(-1), { t: 'input', yaw: 1, pitch: 2, jx: 0, jy: 0 });
});

test('tv state is relayed to phone', () => {
  const { phone, tvH } = pair();
  tvH.message(JSON.stringify({ t: 'state', phase: 'play', light: 1, gifts: 2, hint: 'x' }));
  assert.deepEqual(phone.msgs.at(-1), { t: 'state', phase: 'play', light: 1, gifts: 2, hint: 'x' });
});

test('phone close notifies tv', () => {
  const { tv, phH } = pair();
  phH.leave();
  assert.deepEqual(tv.msgs.at(-1), { t: 'phone', connected: false });
});

test('second phone replaces first', () => {
  const { hub, sock, tv, phone } = pair();
  const p2 = sock();
  hub.join('phone', 's1', p2.send, p2.close);
  assert.deepEqual(phone.msgs.at(-1), { t: 'replaced' });
  assert.equal(phone.closed, 1);
  assert.deepEqual(tv.msgs.at(-1), { t: 'phone', connected: true });
});

test('replaced phone leaving does not mark tv disconnected', () => {
  const { hub, sock, tv, phH } = pair();
  const p2 = sock();
  hub.join('phone', 's1', p2.send, p2.close);
  phH.leave();
  assert.deepEqual(tv.msgs.at(-1), { t: 'phone', connected: true });
});

test('won sends voucher to phone', () => {
  const { phone, tvH } = pair();
  tvH.message('{"t":"won"}');
  assert.deepEqual(phone.msgs.at(-1), { t: 'voucher', code: DEFAULTS.voucherCode });
});

test('no voucher before won', () => {
  const { phone, phH } = pair();
  phH.message('{"t":"input","yaw":0,"pitch":0,"jx":0,"jy":0}');
  phH.message('{"t":"fold","open":true}');
  phH.message('{"t":"btn","name":"click"}');
  assert.ok(!phone.types().includes('voucher'));
});

test('reconnecting phone gets voucher again after won', () => {
  const { hub, sock, tvH } = pair();
  tvH.message('{"t":"won"}');
  const p2 = sock();
  hub.join('phone', 's1', p2.send, p2.close);
  assert.deepEqual(p2.msgs.at(-1), { t: 'voucher', code: DEFAULTS.voucherCode });
});

test('start or newGame clears won', () => {
  for (const name of ['start', 'newGame']) {
    const { hub, sock, tvH, phH } = pair();
    tvH.message('{"t":"won"}');
    phH.message(JSON.stringify({ t: 'btn', name }));
    const p2 = sock();
    hub.join('phone', 's1', p2.send, p2.close);
    assert.ok(!p2.types().includes('voucher'), name);
  }
});

test('malformed or oversized messages are ignored', () => {
  const { tv, phone, tvH, phH } = pair();
  const a = tv.msgs.length, b = phone.msgs.length;
  for (const raw of ['nope', '[]', '"x"', 'null', '{"t":"zzz"}', '{"t":"won","pad":"' + 'x'.repeat(2100) + '"}', '{"t":"input","pad":"' + 'x'.repeat(2100) + '"}']) {
    phH.message(raw);
    tvH.message(raw);
  }
  assert.equal(tv.msgs.length, a);
  assert.equal(phone.msgs.length, b);
});

test('broadcastSettings sends settings to all tvs', () => {
  const { hub, sock } = setup();
  const a = sock(), b = sock();
  hub.join('tv', null, a.send, a.close);
  hub.join('tv', null, b.send, b.close);
  hub.broadcastSettings();
  assert.equal(a.msgs.at(-1).t, 'settings');
  assert.equal(b.msgs.at(-1).t, 'settings');
  assert.equal('voucherCode' in a.msgs.at(-1).settings, false);
});

test('a different phone (own-phone mode) never gets the previous player\'s voucher', () => {
  const { hub, sock, tv } = setup();
  const t = sock(), a = sock(), b = sock();
  const tvH = hub.join('tv', null, t.send, t.close);
  hub.join('phone', 's1', a.send, a.close, 'player-a');
  tvH.message('{"t":"won"}');
  hub.join('phone', 's1', b.send, b.close, 'player-b');
  assert.ok(!b.types().includes('voucher'));
  assert.deepEqual(t.msgs.at(-1), { t: 'phone', connected: true, newPlayer: true });
});

test('the same phone reconnecting keeps its voucher and is not a new player', () => {
  const { hub, sock } = setup();
  const t = sock(), a = sock(), a2 = sock();
  const tvH = hub.join('tv', null, t.send, t.close);
  hub.join('phone', 's1', a.send, a.close, 'player-a');
  tvH.message('{"t":"won"}');
  hub.join('phone', 's1', a2.send, a2.close, 'player-a');
  assert.deepEqual(a2.msgs.at(-1), { t: 'voucher', code: DEFAULTS.voucherCode });
  assert.deepEqual(t.msgs.at(-1), { t: 'phone', connected: true });
});

test('only the winning phone can mail itself the voucher, with a valid address, at most 3 times', async () => {
  const sent = [];
  const hub = createHub({ getSettings: () => DEFAULTS, newId: () => 's1', sendMail: async (to, v) => { sent.push([to, v]); return { ok: true }; } });
  const sock = () => { const s = { msgs: [] }; s.send = (o) => s.msgs.push(o); s.close = () => {}; return s; };
  const t = sock(), a = sock(), b = sock();
  const tvH = hub.join('tv', null, t.send, t.close);
  const aH = hub.join('phone', 's1', a.send, a.close, 'player-a');
  aH.message('{"t":"mail","email":"a@b.de"}');
  assert.equal(sent.length, 0, 'not before winning');
  tvH.message('{"t":"won"}');
  aH.message('{"t":"mail","email":"not-an-address"}');
  for (let i = 0; i < 4; i++) aH.message('{"t":"mail","email":"a@b.de"}');
  await new Promise((r) => setImmediate(r));
  assert.equal(sent.length, 3);
  assert.deepEqual(sent[0], ['a@b.de', { code: DEFAULTS.voucherCode, redeemUrl: DEFAULTS.redeemUrl }]);
  const mailed = a.msgs.filter((m) => m.t === 'mailed');
  assert.equal(mailed.filter((m) => m.ok).length, 3);
  assert.equal(mailed.filter((m) => !m.ok).length, 2, 'bad address and the 4th try are refused');
  assert.ok(!t.msgs.some((m) => m.t === 'mail'), 'not relayed to the TV');
  const bH = hub.join('phone', 's1', b.send, b.close, 'player-b');
  bH.message('{"t":"mail","email":"b@b.de"}');
  assert.equal(sent.length, 3, 'a new player has not won');
});

test('the same phone scanning the QR again after winning starts over instead of seeing the old gift', () => {
  const { hub, sock } = setup();
  const t = sock(), a = sock(), again = sock(), back = sock();
  const tvH = hub.join('tv', null, t.send, t.close);
  hub.join('phone', 's1', a.send, a.close, 'player-a');
  tvH.message('{"t":"won"}');
  // display off / on: a reconnect (not fresh) keeps the voucher
  hub.join('phone', 's1', back.send, back.close, 'player-a', false);
  assert.deepEqual(back.msgs.at(-1), { t: 'voucher', code: DEFAULTS.voucherCode });
  // a fresh scan of the QR code: new round
  hub.join('phone', 's1', again.send, again.close, 'player-a', true);
  assert.ok(!again.types().includes('voucher'));
  assert.deepEqual(t.msgs.at(-1), { t: 'phone', connected: true, newPlayer: true });
});

test('a fresh scan mid-game (no win yet) just reconnects', () => {
  const { hub, sock } = setup();
  const t = sock(), a = sock(), a2 = sock();
  hub.join('tv', null, t.send, t.close);
  hub.join('phone', 's1', a.send, a.close, 'player-a');
  hub.join('phone', 's1', a2.send, a2.close, 'player-a', true);
  assert.deepEqual(t.msgs.at(-1), { t: 'phone', connected: true });
});

test('the TV\'s film position goes to the phone (phone audio mode)', () => {
  const { hub, sock } = setup();
  const t = sock(), a = sock();
  const tvH = hub.join('tv', null, t.send, t.close);
  hub.join('phone', 's1', a.send, a.close, 'player-a');
  tvH.message('{"t":"av","file":"GameIntro","time":3.2}');
  assert.deepEqual(a.msgs.at(-1), { t: 'av', file: 'GameIntro', time: 3.2 });
});
