// Video helpers for the TV. Browsers block autoplay with sound until the page got one click/key,
// so we fall back to muted playback and unmute everything on the first interaction.
let blocked = false;
const videos = new Set();

export function play(el) {
  videos.add(el);
  el.muted = blocked;
  el.play().catch((e) => {
    if (e.name !== 'NotAllowedError' || el.muted) return;
    blocked = true;
    el.muted = true;
    el.play().catch(() => {});
  });
}
export const soundBlocked = () => blocked;

const unlock = () => {
  if (!blocked) return;
  blocked = false;
  videos.forEach((el) => { el.muted = false; });
};
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);

// Two <video> elements with the same file take turns: shortly before the end of the current one the other
// starts from 0 on top and fades in (picture and sound) over `xf` seconds.
export function createIdleLoop(a, b) {
  let cur = a, nxt = b, on = false, fading = false;
  const volume = (el, v) => { el.volume = Math.max(0, Math.min(1, v)); };
  return {
    start() {
      if (on) return;
      on = true;
      fading = false;
      a.hidden = b.hidden = false;
      cur.style.zIndex = 0;
      nxt.style.zIndex = 1;
      nxt.style.opacity = 0;
      cur.style.opacity = 1;
      volume(cur, 1);
      cur.currentTime = 0;
      play(cur);
    },
    stop() {
      on = fading = false;
      for (const el of [a, b]) { el.pause(); el.hidden = true; }
    },
    tick(xf) {
      if (!on || !cur.duration) return;
      if (!fading && (cur.ended || cur.duration - cur.currentTime <= xf)) {
        fading = true;
        nxt.style.opacity = 0;
        volume(nxt, 0);
        nxt.currentTime = 0;
        play(nxt);
      }
      if (!fading) return;
      const t = xf > 0 ? Math.min(1, nxt.currentTime / xf) : 1;
      nxt.style.opacity = t;
      volume(nxt, t);
      volume(cur, 1 - t);
      if (t < 1) return;
      cur.pause();
      [cur, nxt] = [nxt, cur];
      cur.style.zIndex = 0;
      nxt.style.zIndex = 1;
      fading = false;
    },
  };
}
