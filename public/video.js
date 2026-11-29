// Video helpers for the TV. Browsers block autoplay with sound until the page got one click/key,
// so we fall back to muted playback and unmute everything on the first interaction.
let blocked = false, forced = false; // forced = "Ton aus" from the admin page
const videos = new Set();

export function setMuted(on) {
  forced = on;
  videos.forEach((el) => { el.muted = forced || blocked; });
}

export function play(el) {
  videos.add(el);
  el.muted = forced || blocked;
  el.play().catch((e) => {
    if (e.name !== 'NotAllowedError' || el.muted) return; // a muted play is never blocked
    blocked = true;
    el.muted = true;
    el.play().catch(() => {});
  });
}
export const soundBlocked = () => blocked && !forced;

// Unmute only inside a real activation (click / end of a touch / key). On Android a touch counts only when the
// finger lifts; unmuting earlier (e.g. on pointerdown) makes Chrome pause the video for good.
const unlock = () => {
  if (!blocked || navigator.userActivation?.isActive === false) return;
  blocked = false;
  const playing = [...videos].filter((el) => !el.paused);
  videos.forEach((el) => { el.muted = forced; });
  // keep running whatever was running (also a moment later, in case the browser paused it on unmute)
  const resume = () => playing.forEach((el) => { if (el.paused) el.play().catch(() => {}); });
  resume();
  setTimeout(resume, 50);
};
for (const type of ['click', 'touchend', 'keydown']) addEventListener(type, unlock, true);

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
    // the copy whose sound leads: the new one as soon as it fades in (phone audio follows this one)
    current() { return on ? (fading ? nxt : cur) : null; },
    stop() {
      on = fading = false;
      for (const el of [a, b]) { el.pause(); el.hidden = true; }
    },
    tick(xf) {
      if (!on || !cur.duration) return;
      cur.loop = !(xf > 0); // 0 = the video is a seamless loop itself: the browser loops it, no second copy
      if (cur.loop) return;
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
      nxt.style.opacity = 0; // the stopped copy now sits on top; hide it until the next fade
      fading = false;
    },
  };
}
