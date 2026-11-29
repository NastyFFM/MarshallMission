# Marshall Legends on Tour Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the GTA6 heist clone into "Marshall Legends on Tour": sync four speakers in a 3D suite (audible cacophony, sound-wave spheres), then video call, party playlist on the phone, end film and Marshall voucher.

**Architecture:** Builds on the GTA6 zone/action engine. The layout gains `speakers`; new actions `sync` and `playlist`. A pure module computes per-speaker gains from player position and sync state; one Web Audio engine (shared by TV and phone) plays all tracks from a common `t0` and applies those gains. The TV mixes locally, or in phone-audio mode sends the gains to the phone. Waves are instanced sphere shells with a shader that distorts where unsynced waves overlap.

**Tech Stack:** Node ≥ 20.11 + `ws`, plain ES modules without build, three.js 0.160 (CDN import map), Web Audio API, `node:test`, ffmpeg/`npx @gltf-transform/cli` for assets only.

**Spec:** [docs/superpowers/specs/2026-11-29-marshall-legends-on-tour-design.md](../specs/2026-11-29-marshall-legends-on-tour-design.md)

## Global Constraints

- Never touch `~/Documents/GitHub/GTA6Mission`, `~/Documents/GitHub/SantaMission` or their Railway services. No new Railway service, no `git push` until the user has tested on devices.
- No new runtime dependency in `package.json`; asset tools run via `npx`/ffmpeg only.
- All player-facing text English. Product name "Marshall Swift", only in text/settings, never baked into images or audio.
- Marshall look: black, cream/gold, accent `#FF7300`. No Samsung or Spotify names, logos or colours.
- Every action must continue if its media is missing, the phone is gone or audio is locked (as in GTA6).
- `MarshallAssets/` is not committed (`.gitignore`); only copies under `assets/`.
- Comments and identifiers in English, like the existing code; commit messages `feat:`/`fix:`/`docs:` style ending with the Co-Authored-By line.

## Review Focus

1. **TV audio locked (no click, not kiosk):** the game runs silent and the mix starts on the first click without restarting the round. → test in Task 6 (manual check list) + `createMix` resumes on `unlock()`.
2. **Phone joins or reconnects mid-room in phone-audio mode:** it must get the current gains within 1 s, not wait for the next change. → Task 6: `mix` resent at least once per second; hub test in Task 2.
3. **A speaker track missing or undecodable:** that speaker is silent, its zone can still be synced, the game does not stall. → Task 5 test `speakerGains ignores speakers without track`; Task 6 engine skips failed buffers.
4. **Layout edits:** a `sync` action pointing at a deleted speaker, zero speakers, or several/no `home`. → Task 2 tests.
5. **New game after a win or a new player scanning:** all speakers unsynced, wave colours and lights back, mix restarts from a fresh `t0`. → Task 6 `resetSpeakers()` called from `resetZones()`; manual check.

---

### Task 1: Assets and placeholders

**Files:**
- Create: `assets/3dModels/suite.glb`, `assets/Videos/00_idle_legends.mp4`, `assets/audio/home.mp3`, `assets/audio/jimi.mp3`, `assets/audio/slash.mp3`, `assets/audio/iggy.mp3`, `assets/audio/sync.m4a`, `assets/Videos/01_intro_legends.mp4`, `assets/Videos/02_videocall.mp4`, `assets/Videos/03_party_end.mp4`, `assets/marshall_voucher.png`, `assets/legends_avatar.jpg`, `assets/party_cover.jpg`, `scripts/marshall-placeholders.sh`
- Modify: `.gitignore`, `package.json` (`"name": "marshall-legends-on-tour"`)

- [ ] **Step 1:** Add `MarshallAssets/` to `.gitignore`; set the package name.
- [ ] **Step 2:** Copy and shrink the suite: `npx -y @gltf-transform/cli resize "MarshallAssets/interior_15__minimalist_panoramic_viem (1).glb" assets/3dModels/suite.glb --width 2048 --height 2048`. Expected: file < 30 MB and loads in the editor (Task 8 check).
- [ ] **Step 3:** Copy `MarshallAssets/kling_20261128_VIDEO_Use_the_up_845_0.mp4` → `assets/Videos/00_idle_legends.mp4` and `~/Documents/GitHub/Marshall/Videos/Before_We_Take_It_All.mp3` → `assets/audio/home.mp3`.
- [ ] **Step 4:** Write `scripts/marshall-placeholders.sh` (re-runnable, overwrites only the placeholder files listed above):
  - three room loops, 30 s, mono 44.1 kHz mp3, clearly different tempo and pitch so the clash is audible: jimi 72 BPM low drone + slow pulse, slash 124 BPM saw-ish riff, iggy 152 BPM noisy pulse (ffmpeg `aevalsrc`/`sine` + `apulsator`);
  - `sync.m4a`: 1.2 s rising sweep into a hit;
  - films: black 1920×1080 card with centred cream text, 6 s (`01_intro_legends.mp4` "We're getting drinks – sync the suite!", `03_party_end.mp4` "PARTY OF THE CENTURY", 12 s so `VOUCHER_AT = 8` falls inside), and `02_videocall.mp4` 1080×1920, 8 s, "Video call: Legends on Tour", all with a silent AAC track and an `.m4a` sibling for phone audio (`<Film>.m4a`, as GTA6 expects);
  - `marshall_voucher.png` 1080×1350 black with orange border, `legends_avatar.jpg` 512×512 orange "L", `party_cover.jpg` 1000×1000.
- [ ] **Step 5:** Run it. Verify: `for f in assets/audio/*.mp3 assets/Videos/0[123]_*.mp4; do ffprobe -v error -show_entries format=duration -of csv=p=0 "$f"; done` prints a duration for every file.
- [ ] **Step 6:** Commit `feat: Marshall assets and placeholder media`.

### Task 2: Layout, settings and hub contracts

**Files:**
- Modify: `server/layout.mjs`, `server/settings.mjs`, `server/hub.mjs`
- Test: `test/layout.test.mjs`, `test/settings.test.mjs`, `test/hub.test.mjs`

**Interfaces:**
- Produces: layout `speakers: [{ id, name, pos:[x,y,z], color:'#rrggbb', track, radius, bpm, home }]` (ids prefix `s`, max 8, `radius` 1–30 default 6, `bpm` 40–200 default 100, exactly one `home`); actions `{ type:'sync', speaker }` and `{ type:'playlist', title, cover, tracks:[{ title, artist }] }` (max 8 tracks, strings ≤ 60).
- Produces: settings `actionLabel` ('SYNC', ≤ 12 chars), `chatName` ('Legends on Tour', ≤ 40), `chatAvatar` (file, default `legends_avatar.jpg`, old `ricoAvatar` value adopted), `shopUrl` (default `https://www.marshall.com/`, must start with `https://`), `speakerModel` (file or ''), `mixVolume` (0–1, default 0.8); defaults changed: `totalSeconds: 0`, `voucherCode: 'MARSHALL-DEMO'`, `voucherImage: 'marshall_voucher.png'`, `voucherText: "Thanks for starting the party. Here's something from Marshall for you."`.
- Produces: hub forwards TV → phone `playlist`, `mix`; phone → TV `btn` already passes (`name: 'playlist'`).

- [ ] **Step 1: Failing tests**
  - `speakers are cleaned: bad colour → '#ff7300', radius clamped to 30, ids unique, max 8`
  - `exactly one home: none → first speaker, two → first of them`
  - `sync action keeps only an existing speaker id, else the action is dropped`
  - `playlist action keeps title/cover/tracks, cuts tracks to 8`
  - settings: `shopUrl 'javascript:x' falls back to default`, `ricoAvatar is taken over as chatAvatar`, `totalSeconds defaults to 0`
  - hub: `tv mix and playlist reach the phone`
- [ ] **Step 2:** `npm test` → the new tests fail.
- [ ] **Step 3:** Implement in `sanitizeLayout` (speakers sanitized before zones so `sync` can check ids; `DEFAULT_LAYOUT.speakers = []`), `settings.mjs` (`DEFAULTS`, `RANGES.mixVolume = [0, 1]`, string rules), `hub.mjs` (`TV_TYPES` + `'playlist'`, `'mix'`). Raise hub `MAX_BYTES` only if a `mix` for 8 speakers exceeds 2048 (it does not: keep).
- [ ] **Step 4:** `npm test` → all pass.
- [ ] **Step 5:** Commit `feat(server): speakers, sync/playlist actions, Marshall settings`.

### Task 3: Seed content

**Files:** Modify `seed/layout.json`, `seed/settings.json`, `seed/chat.json`

- [ ] **Step 1:** `seed/layout.json`: one model instance `3dModels/suite.glb` (pos/scale to be tuned in Task 8), videos `{ idle: 'Videos/00_idle_legends.mp4', intro: 'Videos/01_intro_legends.mp4', lose: '' }`; four speakers `living` (home, `audio/home.mp3`, `#ff7300`), `jimi` (`#b04cff`), `slash` (`#e0262b`), `iggy` (`#29d3ff`) at rough positions in the three ground-floor areas + one more (tuned in Task 8); zones exactly as in the spec's "Startlayout" (hints verbatim from the spec), final zone `Alle` with `trigger: 'enter'`, `after` = the four zone ids, size covering `bounds`, actions `done` → `phoneMessage` video `Videos/02_videocall.mp4` text "We brought some friends 🤘 Start the party song and open the door!" → `playlist` "Party of the Century" cover `party_cover.jpg`, tracks [Before We Take It All / Legends on Tour, plus 3 invented titles] → `tvVideo Videos/03_party_end.mp4` → `win`.
- [ ] **Step 2:** `seed/settings.json` = new defaults (Task 2) + `ambientLight` raised so the suite is visible without the flashlight (start 0.35, tune in Task 8).
- [ ] **Step 3:** `seed/chat.json`: 4–6 short tour messages from the three (English, no real quotes).
- [ ] **Step 4:** `npm test` (layout test loads the seed if one exists) and `node -e "import('./server/layout.mjs').then(m=>console.log(m.loadLayout('seed/layout.json').speakers.length))"` → `4`.
- [ ] **Step 5:** Commit `feat: Marshall seed layout, settings and chat`.

### Task 4: Pure mix and wave math

**Files:**
- Create: `public/mix.js`
- Test: `test/mix.test.mjs`

**Interfaces:**
- Produces: `gainAt(dist: number, radius: number): number` — 1 up to `radius/2`, cosine down to 0 at `radius`, 0 beyond.
- Produces: `speakerGains(speakers, pos:{x,z}, synced:Set<string>): { [id]: [own:number, home:number] }` — distance on x/z; synced or home speaker → `[0, g]`, else `[g, 0]`; speakers without `track` get `[0, 0]` unless synced (home track still plays).
- Produces: `waveRadii(t: number, bpm: number, radius: number, n = 6): number[]` — n shells, one new shell per beat, each grows linearly from 0 to `radius` over `n` beats; sorted ascending.
- Produces: `syncedCount(speakers, synced): number`.

- [ ] **Step 1: Failing tests**
  - `gainAt(0,6) === 1`, `gainAt(3,6) === 1`, `gainAt(6,6) === 0`, `gainAt(4.5,6)` ≈ 0.5 (±0.01), `gainAt(10,6) === 0`
  - `midpoint between two unsynced speakers 6 m apart, radius 6: both own gains > 0` (cacophony exists)
  - `after syncing both: own gains 0, home gains equal the former own gains`
  - `home speaker always uses the home channel`
  - `speaker without track: [0,0] until synced`
  - `waveRadii at t=0 bpm 60 radius 6 n 6 → all within [0,6], length 6`; `waveRadii(t+60/bpm)` equals `waveRadii(t)` (periodic per beat)
- [ ] **Step 2:** `node --test test/mix.test.mjs` → fails (module missing).
- [ ] **Step 3:** Implement `public/mix.js` (no DOM, no imports).
- [ ] **Step 4:** `npm test` → pass.
- [ ] **Step 5:** Commit `feat: pure speaker gain and wave math`.

### Task 5: Shared Web Audio engine

**Files:** Create `public/audio-mix.js`

**Interfaces:**
- Consumes: decoded file URLs (`urlFor(path)` = the page's preload `assetUrl(assetPath(file))`).
- Produces: `createMix({ speakers, homeTrack, urlFor, volume }) → { ready: Promise<void>, start(), stop(), setGains(gains, rampS = 0.15), setLevel(level, rampS = 1), unlock(), playOnce(path) }`
  - one `AudioContext`; per speaker two `AudioBufferSourceNode`s (own track, home track) → each its own `GainNode` → master `GainNode` (`volume × level`) → `DynamicsCompressorNode` → destination;
  - `start()` creates fresh sources and starts all at the same `ctx.currentTime + 0.1` (`t0`), `loop = true`; `stop()` stops and drops them (next `start()` = fresh `t0`);
  - buffers that fail to fetch/decode are `null`: their sources are skipped (Review Focus 3);
  - `unlock()` calls `ctx.resume()`; call it from any user gesture. While `ctx.state !== 'running'` everything still works silently;
  - `setGains` uses `setTargetAtTime(value, now, rampS / 3)` per gain; sync fade = `setGains(next, 1.5)`.

- [ ] **Step 1:** Implement. Keep it ≤ ~90 lines; no unit test (Web Audio is not in Node).
- [ ] **Step 2:** Manual check in Task 6.
- [ ] **Step 3:** Commit `feat: Web Audio mix engine for the speakers`.

### Task 6: TV – speakers, sync, playlist, mix

**Files:** Modify `public/tv.js`, `public/tv.html` (texts), `public/game.js` only if a text lives there

**Interfaces:**
- Consumes: Task 2 contracts, `speakerGains`, `syncedCount` (Task 4), `createMix` (Task 5), `scene.setSpeakers(synced:Set)` (Task 7).
- Produces: TV → phone `state` gains `synced`, `total`; `mix { gains }` (phone-audio mode only, on change and at least every 1000 ms while in the room); `playlist { title, cover, tracks }`; phone → TV `btn` `playlist`.

- [ ] **Step 1:** Preload: add every speaker `track`, `assets/audio/sync.m4a` and `settings.speakerModel` to the TV preload list; BGM constant becomes `audio/home.mp3` (idle music stays as is).
- [ ] **Step 2:** State: `let synced = new Set()`; `resetZones()` also clears it, calls `scene.setSpeakers(synced)` and `mix.stop()` (Review Focus 5). Mix starts (`mix.start()`) when the phase enters `calibrate`.
- [ ] **Step 3:** Handlers: `sync(a, signal)` → unknown id resolves immediately; else add to `synced`, `scene.setSpeakers(synced)`, play sync sound (TV: `mix.playOnce`, phone-audio: phone plays it on the next `state` whose `synced` grew), `await sleep(1500, signal)`. `playlist(a, signal, { openTimeoutMs })` → `send({ t:'playlist', ... })` or throw `'no phone'`; `waitText = '📱 Start the party playlist on your phone!'`; `await` `when('btn', (m) => m.name === 'playlist', signal)` raced with `openTimeoutMs`. `phoneGone()` also aborts `playlist`.
- [ ] **Step 4:** Every frame in `tutorial`/`play`: `gains = speakerGains(layout.speakers, scene.playerPos(), synced)`. Level: 1 in the room, 0.25 while `g.busy` and no film, 0 when a film covers the scene or phase is `won`/`idle`. TV-audio → `mix.setGains/setLevel`; phone-audio → TV engine level 0 and `send({ t:'mix', gains, level })` when the rounded (0.05) gains or level change or 1000 ms passed. The old in-room BGM (`backgroundMusic`) is off in `calibrate`/`tutorial`/`play`.
- [ ] **Step 5:** `mix.unlock()` on the same gestures that unlock video sound (the `fsHint` click and any `pointerdown`), kiosk needs none.
- [ ] **Step 6:** Texts: tutorial step 3 "Walk into a room and press SYNC."; HUD line `Rooms in sync ${n}/${total}` while playing; won screen `PARTY STARTED. Check your phone.`
- [ ] **Step 7:** `npm test` passes; manual: `preview_start gta6-dev`, open `/?dev` — walk (WASD) from one speaker to the next: two tracks audible in the middle, one near each box; press Space in a zone → that room fades to the home song in time; after four → done card, phone message, playlist wait. Mute the tab afterwards.
- [ ] **Step 8:** Commit `feat(tv): speaker mix, sync and playlist actions`.

### Task 7: Waves, room lights, speaker model

**Files:**
- Create: `public/waves.js`
- Modify: `public/scene.js` (create/update hooks), `public/world.js` (shared speaker placement for editor)

**Interfaces:**
- Consumes: `waveRadii` (Task 4), `layout.speakers`, `settings.speakerModel`.
- Produces: `createWaves(scene, speakers) → { update(t, synced:Set, homeColor), dispose() }` in `public/waves.js`; `scene.setSpeakers(synced)` and per-frame `waves.update` inside `scene.render`.

- [ ] **Step 1:** Speaker mesh: `speakerModel` GLB if set, else a 0.25×0.15×0.12 m black box with a thin gold edge; placed at `pos`.
- [ ] **Step 2:** Room light: one `PointLight` per speaker at `pos + [0,1.5,0]`, range `radius × 1.2`, colour = speaker colour; on sync lerp to home colour over 1.5 s.
- [ ] **Step 3:** Waves: per speaker an `InstancedMesh` of `n = 6` low-poly spheres (`SphereGeometry(1, 24, 16)`), additive, `depthWrite:false`, scale from `waveRadii(t, bpm, radius)`, opacity fading with radius. A synced speaker uses the home speaker's `bpm` and `t0` so all synced waves pulse together.
- [ ] **Step 4:** Chaos shader (`onBeforeCompile` or `ShaderMaterial`): uniforms = positions, current radii and synced flags of all speakers (max 8). A fragment on a shell of speaker A that lies within the wave front (±0.4 m) of another speaker B, where A and B are not both synced, gets vertex noise displacement, flicker and a mix of both colours with streaks. Synced pairs: none of that.
- [ ] **Step 5:** Manual: `/?dev`, look at the overlap between two unsynced rooms (visible chaos), sync both (calm, same colour); fps ≥ 50 in Chrome on the dev laptop (`performance` panel or a quick rAF counter in the console).
- [ ] **Step 6:** Commit `feat(scene): sound-wave spheres, room lights, speaker model`.

### Task 8: Editor – speakers and new actions

**Files:**
- Create: `public/editor-speakers.js`
- Modify: `public/editor.js`, `public/editor-zones.js`, `public/editor.html`

**Interfaces:**
- Consumes: layout contract (Task 2), `fileSelect` from `editor-zones.js`.
- Produces: `speakerForm(box, speaker, { speakers, files, changed })`.

- [ ] **Step 1:** Speakers list like zones: add, select, gizmo translate, delete; wire-sphere of `radius` around the selected one; form fields name, colour (`<input type=color>`), track (audio files), radius, bpm, "Wohnzimmer (Sync-Song)" checkbox (setting one clears the others).
- [ ] **Step 2:** `editor-zones.js`: `ACTIONS.sync = ['Box synchronisieren', () => ({ speaker: '' })]` with a speaker select; `ACTIONS.playlist = ['Playlist', () => ({ title: '', cover: '', tracks: [] })]` with title, cover (image), tracks as one textarea "Titel – Künstler" per line; trigger label `action: 'SYNC-/ACTION-Knopf'`.
- [ ] **Step 3:** Manual in `/editor`: place the suite (scale so a door is ~2 m high), set spawn/bounds to the ground floor, position four speakers in four areas and size the four zones around them; save; copy `data/layout.json` → `seed/layout.json`.
- [ ] **Step 4:** `npm test`; commit `feat(editor): speakers, sync and playlist actions; tuned suite layout`.

### Task 9: Phone – SYNC, playlist, mix playback, Marshall chat and voucher

**Files:** Modify `public/control.js`, `public/control.html`, `public/control.css`, `public/manifest.webmanifest`, `public/sw.js` (names only)

**Interfaces:**
- Consumes: `state { synced, total }`, `playlist`, `mix { gains, level }`, `createMix` (Task 5), settings `actionLabel`, `chatName`, `chatAvatar`, `shopUrl`.
- Produces: `btn { name:'playlist' }`.

- [ ] **Step 1:** Controller: ACTION button text = `settings.actionLabel`; progress `2/4 rooms in sync` from `state`.
- [ ] **Step 2:** Playlist view (new `<section id="playlist">`): cover, title, track list, round orange Play; Play → `btn('playlist')`, then 2 s "Now playing in every room", then back. Shown on `playlist`, hidden on `state.phase` ≠ `play`.
- [ ] **Step 3:** Phone-audio mix: load speaker tracks + home + sync sound into the preload list; `createMix` once; `unlock()` inside the START tap (same place the iPhone film unlock happens); on `mix` → `start()` if not running, `setGains`, `setLevel`; on `state.phase` `idle`/`won` → `stop()`; play the sync sound when `state.synced` grows.
- [ ] **Step 4:** Rename: every visible "Rico" → `settings.chatName`; avatar from `chatAvatar` (initial "L"); manifest name/short_name "Legends on Tour"; install text "Add Legends on Tour to home screen"; remove the "Samsung Horizontal Lock" badge; voucher card title "FROM THE LEGENDS", button "Redeem on marshall.com ›" → `settings.shopUrl`; chat look neutral dark with orange own bubbles.
- [ ] **Step 5:** Manual on the dev laptop + one real phone (LAN, `https://<LAN-IP>:8444`): full round in TV-audio and in phone-audio mode; phone reload mid-room keeps the mix (Review Focus 2).
- [ ] **Step 6:** Commit `feat(phone): SYNC, party playlist, phone mix, Legends on Tour chat and voucher`.

### Task 10: README and final pass

**Files:** Modify `README.md`, `.claude/launch.json` (config name `marshall-dev`)

- [ ] **Step 1:** README head: title "Marshall Legends on Tour", one paragraph of the game, links to spec/plan/prompts, how to swap placeholders (editor upload, same file names or new slots), Railway note "own service only on request".
- [ ] **Step 2:** `npm test` all green; full manual round Idle → voucher in both audio modes; check `git status` shows no `MarshallAssets/`.
- [ ] **Step 3:** Commit `docs: README for Marshall Legends on Tour`. Do not push.
