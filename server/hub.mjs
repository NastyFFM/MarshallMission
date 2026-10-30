import { randomBytes } from 'node:crypto';
import { publicSettings } from './settings.mjs';
import { validEmail } from './mail.mjs';

const MAX_BYTES = 2048;
const PHONE_TYPES = new Set(['input', 'btn', 'fold']);
const noop = { message() {}, leave() {} };
const MAILS_PER_WIN = 3; // a typo can be fixed, but the stand can't be used to spam

// sendMail(to, { code, redeemUrl }) -> Promise<{ ok, dry? }> mails the voucher to the winner
export function createHub({ getSettings, newId = () => randomBytes(6).toString('base64url'), sendMail = async () => ({ ok: false }) }) {
  // ponytail: in-memory, lost on server restart; the TV then gets a fresh session
  const sessions = new Map(); // id -> { tv, phone, won, pid, mails }

  const parse = (raw) => {
    if (typeof raw !== 'string' || Buffer.byteLength(raw) > MAX_BYTES) return null;
    try {
      const m = JSON.parse(raw);
      return m && typeof m === 'object' && !Array.isArray(m) ? m : null;
    } catch { return null; }
  };

  // pid: a random id each phone keeps in its storage, so a reconnect of the same phone can be told from a new player
  // fresh: the phone page was just opened from the QR code (not a reconnect or reload)
  function join(role, sessionId, send, close, pid = '', fresh = false) {
    const me = { send, close };
    let s = sessions.get(sessionId);

    if (role === 'tv') {
      if (!s) {
        sessionId = newId();
        s = { tv: null, phone: null, won: false };
        sessions.set(sessionId, s);
      }
      if (s.tv) { s.tv.send({ t: 'replaced' }); s.tv.close(); }
      s.tv = me;
      send({ t: 'session', id: sessionId });
      send({ t: 'settings', settings: tvSettings() });
      send({ t: 'phone', connected: !!s.phone });
      return {
        message(raw) {
          const m = parse(raw);
          if (!m || s.tv !== me) return;
          if (m.t === 'state' || m.t === 'av') s.phone?.send(m); // av: film + position for phone audio
          else if (m.t === 'won') {
            s.won = true;
            s.mails = 0;
            s.phone?.send({ t: 'voucher', code: getSettings().voucherCode });
          }
        },
        leave() { if (s.tv === me) s.tv = null; },
      };
    }

    if (!s) {
      send({ t: 'error', error: 'unknown-session' });
      close();
      return noop;
    }
    if (s.phone) { s.phone.send({ t: 'replaced' }); s.phone.close(); }
    s.phone = me;
    // a different phone took over (own-phone mode), or the winner scanned the QR again to play another round
    const newPlayer = (s.pid !== undefined && s.pid !== pid) || (fresh && s.won);
    s.pid = pid;
    if (newPlayer) s.won = false; // the voucher belongs to the previous player
    s.tv?.send(newPlayer ? { t: 'phone', connected: true, newPlayer: true } : { t: 'phone', connected: true });
    if (s.won) send({ t: 'voucher', code: getSettings().voucherCode });
    return {
      message(raw) {
        const m = parse(raw);
        if (!m || s.phone !== me) return;
        if (m.t === 'mail') { // winner sends the voucher to their own address
          if (!s.won) return;
          if (!validEmail(m.email) || s.mails >= MAILS_PER_WIN) return send({ t: 'mailed', ok: false });
          s.mails++;
          const { voucherCode: code, redeemUrl } = getSettings();
          sendMail(m.email, { code, redeemUrl }).then((r) => send({ t: 'mailed', ok: !!r.ok, dry: !!r.dry, email: m.email }));
          return;
        }
        if (!PHONE_TYPES.has(m.t)) return;
        if (m.t === 'btn' && (m.name === 'start' || m.name === 'newGame')) s.won = false;
        s.tv?.send(m);
      },
      leave() {
        if (s.phone !== me) return;
        s.phone = null;
        s.tv?.send({ t: 'phone', connected: false });
      },
    };
  }

  const tvSettings = () => publicSettings(getSettings());

  function broadcastSettings() {
    const settings = tvSettings();
    for (const s of sessions.values()) s.tv?.send({ t: 'settings', settings });
  }

  return { join, broadcastSettings };
}
