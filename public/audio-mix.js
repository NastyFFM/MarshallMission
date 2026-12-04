// Shared Web Audio engine: per speaker an own-track and a home-track source, each with its own gain.
// Every method is a silent no-op if the context or a buffer is missing.
export function createMix({ speakers, homeTrack, urlFor, volume = 1 }) {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  let ctx = null;
  // iOS: 'playback' keeps Web Audio audible with the silent switch on (Safari 16.4+; elsewhere skipped)
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* not supported */ }
  try { ctx = AC ? new AC() : null; } catch { ctx = null; }
  const noop = () => {};
  if (!ctx) return { ready: Promise.resolve(), start: noop, stop: noop, setGains: noop, setLevel: noop, setVolume: noop, unlock: noop, playOnce: noop };

  const master = ctx.createGain();
  master.gain.value = volume;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp);
  comp.connect(ctx.destination);

  const cache = new Map(); // path -> Promise<AudioBuffer | null>
  const load = (path) => {
    if (!path) return Promise.resolve(null);
    if (!cache.has(path)) {
      cache.set(path, Promise.resolve().then(() => fetch(urlFor(path)))
        .then((r) => { if (!r.ok) throw new Error('fetch failed'); return r.arrayBuffer(); })
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => null));
    }
    return cache.get(path);
  };

  const gains = {}; // id -> [ownGain, homeGain], both through the speaker's stereo panner
  const pans = {}; // id -> StereoPannerNode (missing on old Safari: then mono)
  for (const s of speakers) {
    gains[s.id] = [ctx.createGain(), ctx.createGain()];
    pans[s.id] = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    pans[s.id]?.connect(master);
    for (const g of gains[s.id]) { g.gain.value = 0; g.connect(pans[s.id] ?? master); }
  }
  let bufs = null; // { [id]: [ownBuf, homeBuf] }
  let sources = [];
  let want = false; // start() requested and not stopped since
  const ready = Promise.all([load(homeTrack), ...speakers.map((s) => load(s.track))]).then(([home, ...own]) => {
    bufs = {};
    speakers.forEach((s, i) => { bufs[s.id] = [own[i], home]; });
    if (want) startNow(); // start() arrived while decoding
  });

  function stop() {
    want = false;
    drop();
  }
  function drop() {
    for (const src of sources) { try { src.stop(); } catch { /* not started */ } src.disconnect(); }
    sources = [];
  }
  function start() {
    want = true;
    if (bufs) startNow();
  }
  function startNow() {
    drop();
    const t0 = ctx.currentTime + 0.1; // shared start time keeps all tracks in phase
    for (const s of speakers) {
      bufs[s.id].forEach((buf, i) => {
        if (!buf) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(gains[s.id][i]);
        src.start(t0);
        sources.push(src);
      });
    }
  }
  function setGains(next, rampS = 0.15) {
    for (const id in next) {
      const v = next[id];
      if (!gains[id] || !Array.isArray(v)) continue;
      gains[id].forEach((g, i) => { if (Number.isFinite(v[i])) g.gain.setTargetAtTime(v[i], ctx.currentTime, rampS / 3); });
      if (pans[id] && Number.isFinite(v[2])) pans[id].pan.setTargetAtTime(v[2], ctx.currentTime, 0.05); // [own, home, pan]
    }
  }
  let lastLevel = 1;
  function setLevel(level, rampS = 1) {
    lastLevel = level;
    master.gain.setTargetAtTime(volume * level, ctx.currentTime, rampS / 3);
  }
  function setVolume(v) {
    if (!Number.isFinite(v) || v === volume) return;
    volume = v;
    setLevel(lastLevel);
  }
  function unlock() { if (ctx.state !== 'running') ctx.resume().catch(noop); }
  // speakerId: the sound comes out of that speaker's side (its panner)
  async function playOnce(path, speakerId) {
    const buf = await load(path);
    if (!buf || ctx.state !== 'running') return; // no delayed burst after a late resume
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(pans[speakerId] ?? master);
    src.start();
  }
  return { ready, start, stop, setGains, setLevel, setVolume, unlock, playOnce };
}
