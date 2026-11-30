// Two looks of the game: 'neon' (Marshall black and white with neon green, the default) and 'color' (the original
// colours). The TV takes it from its route (/color, /neon), the phone from ?look= in the QR link.
const q = new URLSearchParams(location.search).get('look');
export const LOOK = location.pathname.startsWith('/color') || q === 'color' ? 'color' : 'neon';
document.documentElement.classList.toggle('look-color', LOOK === 'color');

// files that also exist in a colour version under assets/color/<same path> (scripts/marshall-films.sh LOOK=color)
const COLOR = new Set(['Videos/00_idle_legends.mp4', 'Videos/01_intro_legends.mp4', 'Videos/01_intro_legends.m4a',
  'Videos/02_videocall.mp4', 'Videos/02_videocall.m4a', 'Videos/03_party_end.mp4', 'Videos/03_party_end.m4a',
  'Videos/04_party_loop.mp4', 'voucher_legends.jpg', 'legends_avatar.jpg']);
export const lookFile = (f) => (LOOK === 'color' && COLOR.has(f) ? 'color/' + f : f);
