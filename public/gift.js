// Page a friend opens from the gift link: shows the sender's message, reveals the voucher code once.
const $ = (id) => document.getElementById(id);
const token = new URLSearchParams(location.search).get('t') || '';
const KEY = 'santaGift:' + token; // the code stays visible on the device that opened it, even after a reload

function show(code) {
  $('box').classList.add('open');
  $('title').textContent = 'Frohe Weihnachten!';
  $('code').textContent = code;
  $('result').hidden = false;
  $('open').hidden = true;
}
const fail = (text) => { $('title').textContent = text; $('box').textContent = '🎄'; $('open').hidden = true; };

let saved = null;
try { saved = localStorage.getItem(KEY); } catch {}

const r = token ? await fetch('/api/gift/' + encodeURIComponent(token)).catch(() => null) : null;
const gift = r?.ok ? await r.json() : null;
if (gift?.message) { $('message').textContent = gift.message; $('note').hidden = false; }

if (saved) show(saved);
else if (!r) fail('Gerade keine Verbindung – bitte gleich nochmal versuchen.');
else if (!gift) fail('Dieser Geschenk-Link ist leider ungültig.');
else if (gift.redeemed) fail('Dieses Geschenk wurde schon geöffnet.');
else $('open').hidden = false;

$('open').addEventListener('click', async () => {
  $('open').disabled = true;
  const res = await fetch('/api/gift/' + encodeURIComponent(token) + '/redeem', { method: 'POST' }).catch(() => null);
  if (res?.ok) {
    const { code } = await res.json();
    try { localStorage.setItem(KEY, code); } catch {}
    return show(code);
  }
  if (res?.status === 410) return fail('Dieses Geschenk wurde schon geöffnet.');
  $('open').disabled = false;
  $('info').textContent = 'Das hat nicht geklappt – bitte nochmal tippen.';
});
