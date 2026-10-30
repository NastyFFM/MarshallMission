// The winner can send the voucher code to their own address. Sent through Resend's HTTP API (no SMTP: Railway
// blocks outgoing SMTP on smaller plans). Without RESEND_API_KEY nothing is sent: test mode, only logged.
export const validEmail = (e) => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export function createMailer({ apiKey, from, fetch = globalThis.fetch }) {
  return async (to, { code, redeemUrl }) => {
    const text = `Ho ho ho – mission complete! 🎅\n\nYour personal voucher code: ${code}\n\nRedeem it directly on samsung.de for 5% off: ${redeemUrl}\n`;
    if (!apiKey) { console.log(`[mail] test mode (no RESEND_API_KEY), not sent to ${to}:\n${text}`); return { ok: true, dry: true }; }
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject: 'Your Samsung voucher code 🎁', text }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) console.error('[mail] failed', r.status, await r.text().catch(() => ''));
      return { ok: r.ok };
    } catch (e) {
      console.error('[mail] failed', e.message);
      return { ok: false };
    }
  };
}
