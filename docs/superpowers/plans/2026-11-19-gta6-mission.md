# GTA6 Mission Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Santa Mission clone into a GTA-style heist prototype. The flow comes from editor-built trigger zones with action lists, a Rico chat on the phone, a voucher image, a PWA and push.

**Architecture:** The existing Node + `ws` server, plain-JS TV/phone/editor pages and three.js stay. Layout gains model instances, video slots and zones. A pure `zones.js` evaluates zones and a pure `sequence.js` runs action lists against injected handlers; `tv.js` supplies the side effects. The phone gains a chat view, and the server gains a streamed upload, a file list and web push.

**Tech Stack:** Node ≥20 ESM, `ws`, `web-push` (new, Task 8 only), three.js 0.160 via CDN importmap, `node:test`, ffmpeg (placeholders only).

**Spec:** `docs/superpowers/specs/2026-11-19-gta6-mission-design.md`. Read it, especially the sections Editor, Aktionen, Handy and Beispiel.

## Global Constraints

- Never touch `~/Documents/GitHub/SantaMission` or its Railway. No `git push`, and no Railway setup.
- No build step, no frameworks. Pages stay plain ES modules. The only new dependency is `web-push`.
- On-screen text on TV and phone is English. Editor and admin labels are German (as today).
- The player never speaks. Rico is the only sender of phone messages.
- No noise, wake or penalty mechanics, and no fold or gift UI. Remove them; don't hide them.
- `totalSeconds = 0` means no countdown. Lose happens only by countdown.
- Uploads go to `data/uploads/`, are served under `/assets/<name>`, and win on a name clash with `assets/`. Allowed extensions are `.glb .mp4 .webm .jpg .jpeg .png .webp .m4a .mp3`, names are cleaned to `[a-z0-9._-]`, the limit is 300 MB per file, and the admin password is required.
- A missing file, a failed video or a disconnected phone skips that action and the next one runs. `phoneMessage` gives up after 60 s without being opened.
- Countdown and walking pause while an action sequence runs.
- Run `npm test` before every commit; it must pass. Commit only your own task's files (`git add <paths>`). If `.git/index.lock` exists, wait 2 s and retry.
- End every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Shared contracts (all tasks rely on these)

**Layout** (`GET /api/layout`, `PUT /api/layout`):
```js
{
  models: [{ id: 'm1', file: 'Walls.glb', pos: [x,y,z], rotY: deg, scale: [x,y,z] }],
  videos: { idle: 'IdleLoop.mp4', intro: 'GameIntro.mp4', lose: '' },   // '' = none
  spawn: { pos, yaw }, bounds: { min: [x,z], max: [x,z] },
  zones: [{ id: 'z1', name: 'Schreibtisch', pos: [x,y,z], size: [x,y,z],
            trigger: 'enter'|'leave'|'action', hint: '', after: ['z0'], once: true, glow: true,
            actions: [ /* see below */ ] }],
}
// actions:
{ type: 'tvVideo', file }
{ type: 'wait', seconds }                       // 0–120
{ type: 'phoneMessage', kind: 'text'|'image'|'video', file, text, tvVideoOnOpen }   // file/tvVideoOnOpen may be ''
{ type: 'call', file }
{ type: 'hint', text, seconds }                 // seconds 0–60
{ type: 'win' }
```
File fields are relative asset paths: up to 120 chars of `[A-Za-z0-9._/-]`, no `..`, no leading `/`. Anything else becomes `''`.

**WebSocket messages** (the hub forwards them):
- TV → phone: `state` `{ phase, light, hint, actionable, busy, phoneAudio }`. `actionable` means an `action` zone can be triggered right now.
- TV → phone: `msg` `{ id, kind, file, text, sync }`. `sync` is true when there is a `tvVideoOnOpen`.
- TV → phone: `call` `{ file }` and `callEnd` `{}`.
- TV → phone: `av` (existing, TV-led film audio).
- Phone → TV: `btn` with `name` ∈ `start light action recalibrate newGame showQr answer hangUp`.
- Phone → TV: `opened` `{ id }` (the message was opened on the phone).
- Phone → TV: `ended` `{ id }` (that message's video ended).
- Phone → TV: `av` `{ id, time }` (phone-master sync, about every 0.5 s while a synced video plays).
- Server → phone on win: `voucher` `{ code, image, text }`. `image` and `text` come from the settings `voucherImage` and `voucherText`.

**Settings changes:** remove these keys:
- noise: `noiseThreshold noiseRise noiseFall penaltySeconds reactSeconds rescueSeconds`
- gifts and call: `giftCount callAfterSeconds`
- fold: `foldRatio foldSimulator`
- mail: `redeemUrl`
- beacon: `beaconRadius beaconIntensity`
- end: `endMessageAtSeconds`

Change `totalSeconds` range to `[0, 600]`, default 90.

Add:
- `voucherImage` (file path, default `'voucher.png'`)
- `voucherText` (≤200 chars, default `"Your cut. Don't spend it all at once."`)
- `ricoAvatar` (file path, default `'rico.jpg'`)

The current string rule (slice to 32) applies only to `voucherCode`.

## Review Focus

1. A zone with `after` pointing at a deleted zone id never becomes available. Expected: unknown ids in `after` are dropped on sanitize. Test in Task 1.
2. The phone reconnects or a new player scans mid-sequence. Expected: `newGameRequested` cancels the running sequence; no stale TV video stays on screen. Test in Task 2 (sequence cancel).
3. Upload name `../../x.glb`, `.GLB` upper-case, a space, or an unknown extension. Expected: cleaned or rejected with 400. Test in Task 1.
4. The player stands in two overlapping zones. Expected: the first available zone in list order fires, one sequence at a time. Test in Task 2.
5. Old `data/layout.json` with `models` as an object, plus `gifts`/`fireplace`. Expected: it migrates to instances, gifts and fireplace are dropped, and nothing crashes. Test in Task 1.

---

### Task 1: Server — layout schema, uploads, file list, settings, hub messages

**Files:**
- Modify: `server/layout.mjs`, `server/settings.mjs`, `server/hub.mjs`, `server/http.mjs`, `server/index.mjs`
- Create: `server/uploads.mjs`, `seed/chat.json`
- Test: `test/layout.test.mjs`, `test/settings.test.mjs`, `test/hub.test.mjs`, `test/uploads.test.mjs` (new); delete `test/fold.test.mjs` and `public/fold.js`

**Interfaces:**
- Produces:
  - `sanitizeLayout(input) → Layout`. No more glb/gift params; models are instances.
  - `DEFAULT_LAYOUT` with `models: [], videos: {idle:'IdleLoop.mp4', intro:'GameIntro.mp4', lose:''}, zones: []`.
  - `cleanFile(v) → string`.
  - `cleanName(name) → string|null`: lower-case and cleaned; null if the extension is not allowed.
  - `fileKind(name) → 'glb'|'video'|'image'|'audio'|null`.
  - `listFiles(assetsDir, uploadsDir) → [{ name, size, kind, upload: bool }]`. Recursive over `assets/`; skip dotfiles and unknown kinds; uploads win.
  - `resolveAsset(urlPath, assetsDir, uploadsDir) → absPath|null`.
  - HTTP routes:
    - `GET /api/files`.
    - `PUT /api/upload?name=<n>`: raw body streamed to a temp file in `data/uploads/`, then renamed; returns `{ name }`.
    - `DELETE /api/upload?name=<n>`.
    - `GET /api/chat`: the contents of `seed/chat.json`.
  - MIME types for `.webm .jpg .jpeg .webp .mp3 .webmanifest`.

- [ ] **Step 1: Write failing tests**
  - `layout.test.mjs`:
    - Old layout: `{models:{'Walls.glb':{pos:[1,0,0],rotY:90,scale:[2,2,2]}}, gifts:[...], fireplace:{...}}` migrates to `models:[{id:'m1',file:'Walls.glb',pos:[1,0,0],rotY:90,scale:[2,2,2]}]`, with no `gifts` or `fireplace` keys.
    - A zone with `trigger:'bogus'` becomes `'enter'`.
    - `after:['z9']` where z9 doesn't exist becomes `[]`.
    - An action `{type:'nope'}` is dropped.
    - `{type:'wait',seconds:999}` becomes `120`.
    - The file `'../x.mp4'` becomes `''`.
    - Up to 50 zones and 20 actions each are kept; extras are dropped.
    - Missing ids get unique `z1…` / `m1…`.
  - `uploads.test.mjs`:
    - `cleanName('../../My File.GLB') === 'my-file.glb'`.
    - `cleanName('x.exe') === null`.
    - `fileKind('a.webm') === 'video'`.
    - `listFiles` on a tmp dir pair lists the upload over a same-named asset with `upload:true`.
    - `resolveAsset('/a.mp4', …)` prefers uploads.
    - `resolveAsset('/../x', …)` returns null.
  - `settings.test.mjs`:
    - `totalSeconds:0` stays 0.
    - Removed keys are absent.
    - `voucherText` keeps 200 chars.
  - `hub.test.mjs`:
    - Phone `opened`, `ended`, `av` are forwarded to the TV; phone `fold` is not forwarded.
    - TV `msg`, `call`, `callEnd` are forwarded to the phone.
    - TV `won` sends the phone `{t:'voucher', code, image, text}`.
- [ ] **Step 2:** Run `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - `uploads.mjs` holds `cleanName`, `fileKind`, `listFiles`, `resolveAsset`.
  - In `index.mjs`, handle `/api/upload` and `/api/files` before `handleApi`:
    - Stream with `req.pipe(fs.createWriteStream(tmp))`.
    - Count bytes; over 300 MB → 413, delete the temp file.
    - Check `x-admin-key` (reuse the `keyOk` logic; export it from `http.mjs`).
    - After an upload or delete, `broadcast({t:'layout'})`.
  - Serve `/assets/*` via `resolveAsset`.
  - `ctx.layout` becomes `loadLayout(LAYOUT_FILE)`; drop `glbFiles`/`giftFiles` everywhere.
  - Hub:
    - `PHONE_TYPES = {'input','btn','opened','ended','av'}`.
    - TV-forwarded types: `state av msg call callEnd`.
    - Keep the mail code unused or delete it (prefer delete, together with `mail.mjs` and its env lines).
  - `seed/chat.json` is `[{ from:'rico'|'me', text, image?, at:'2026-…' }]` with 8–10 friendship messages taken from the Drehbuch's "Chat-Historie" table. The Drehbuch is the Claude Doc; if it can't be read, write plausible ones: Rico and the player as old friends, a pier photo `pier.jpg`, banter, the last one Rico: "Got a job for us tonight. You in?".
- [ ] **Step 4:** Run `npm test`. Expected: all PASS.
- [ ] **Step 5:** Commit: `feat(server): zones layout, uploads, file list, chat history, new phone messages`.

### Task 2: Pure game core — game.js, zones.js, sequence.js

**Files:**
- Modify: `public/game.js`
- Create: `public/zones.js`, `public/sequence.js`
- Test: `test/game.test.mjs` (rewrite), `test/zones.test.mjs`, `test/sequence.test.mjs`

**Interfaces:**
- Produces:
  - `game.js`:
    - Phases: `idle intro calibrate tutorial play won timeout`.
    - `newGame(settings)`, `start`, `introDone`, `calibrated`, `tutorialDone`, `toggleLight`, `newGameRequested`, `TUTORIAL`.
    - `step(g, dt, {speed, paused, turn, forward})`: the countdown only in `play`, skipped when `g.busy` or `totalSeconds===0`.
    - `setBusy(g, bool)` and `win(g)`.
    - `timeout` → after `endSeconds`, `idle`; `won` → after `idleTimeoutSeconds`, `idle`.
    - Removed: `click`, `hangUp`, noise, gifts.
  - `zones.js`:
    - `inside(zone, x, z) → bool`, using the box footprint `pos ± size/2` on x/z.
    - `available(zone, fired) → bool`: false if `once && fired[zone.id]`, otherwise true when all `after` ids are fired.
    - `nextTrigger(zones, prevIn: Set, nowIn: Set, fired, actionPressed) → zone|null`: the first available zone in list order with enter (∈nowIn∖prevIn), leave (∈prevIn∖nowIn) or action (∈nowIn && actionPressed).
    - `actionableZone(zones, nowIn, fired) → zone|null`: the first available `action` zone in nowIn.
    - `hintZone(zones, nowIn, fired) → zone|null`: the first available zone in nowIn with a non-empty hint.
  - `sequence.js`:
    - `runSequence(actions, handlers, {signal}) → Promise<'done'|'win'|'cancelled'>`.
    - `handlers = { tvVideo(a, signal), wait(a, signal), phoneMessage(a, signal), call(a, signal), hint(a) }`. Each returns a Promise; a rejection or a missing handler skips to the next action.
    - `win` stops and resolves `'win'`. An aborted signal resolves `'cancelled'` before the next action.
    - `phoneMessage` gets a 60 s timeout inside `runSequence`: `Promise.race` with a timer that resolves.

- [ ] **Step 1: Write failing tests**
  - `game.test.mjs` (adapt the existing tutorial tests):
    - The countdown runs in play, pauses with `setBusy(g,true)`, and is off with `totalSeconds:0`.
    - A timeout reaches `timeout`, then `idle` after `endSeconds`.
    - `win` from play gives `won`.
  - `zones.test.mjs`:
    - Box at `pos [0,0,0] size [2,1,2]`: (0.9,0.9) is inside and (1.1,0) is not.
    - enter, leave and action each fire once.
    - `once` blocks refiring.
    - `after` blocks until fired.
    - With overlapping zones, the first in list order fires.
  - `sequence.test.mjs`:
    - Order of calls is recorded.
    - A rejecting tvVideo is skipped and the next runs.
    - `win` stops and later actions don't run.
    - Abort mid-wait gives `'cancelled'`.
    - phoneMessage that never resolves continues after the timeout. Make the timeout injectable: `runSequence(actions, handlers, {signal, messageTimeoutMs = 60000})`; the test uses 20.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement the three modules (pure, no DOM, no imports besides each other).
- [ ] **Step 4:** Run `npm test`. Expected: PASS. Note that `tv.js` will be broken until Task 4; that is expected.
- [ ] **Step 5:** Commit: `feat(game): zones, action sequence, no noise/gifts`.

### Task 3: Editor — files, model instances, video slots, zones and actions

**Files:**
- Modify: `public/editor.js`, `public/editor.html`, `public/editor.css`, `public/world.js` (remove marker/gift/fireplace helpers once Task 4 doesn't need them; add `makeZoneBox()`/`placeZoneBox(mesh, zone)`)
- Create: `public/editor-zones.js` (zone and action forms) if `editor.js` would pass ~400 lines

**Interfaces:**
- Consumes: the Task 1 routes `GET /api/files`, `PUT/DELETE /api/upload?name=`, and the layout contract.
- Produces: `makeZoneBox()` and `placeZoneBox(mesh, zone)` in `world.js` (TV uses them too).

- [ ] **Step 1: Files panel.**
  - File input plus drag & drop onto the page.
  - `fetch('/api/upload?name='+encodeURIComponent(f.name), {method:'PUT', headers:{'x-admin-key':pw}, body:f})` with progress text.
  - List from `/api/files` (name, kind, MB, 🗑 for uploads).
- [ ] **Step 2: Models.**
  - "+ Modell" picks a `.glb` from the file list and adds an instance `{id:'m'+n, file, pos:[0,0,0], rotY:0, scale:[1,1,1]}` at the orbit target.
  - Selection, gizmo and fields work as today; add a delete button. The same file can be used multiple times.
- [ ] **Step 3: Video slots.** Three selects (Idle, Intro, Verloren) from the video files, plus "— keins —". They write `layout.videos`.
- [ ] **Step 4: Zones.**
  - "+ Zone" adds `{id:'z'+n, name:'Zone n', pos: orbit target, size:[1.5,2,1.5], trigger:'action', hint:'Press ACTION', after:[], once:true, glow:true, actions:[]}`.
  - Each zone is a translucent box (`makeZoneBox`) with the name as a sprite label, selectable, translate+scale gizmo, and a delete button.
  - The form has name, trigger select, hint, `after` (checkboxes of the other zones), once and glow.
  - The action list has add, remove and ↑↓ per action, with type-specific fields as in the contract. File fields are selects filtered by kind: video for tvVideo/tvVideoOnOpen, image|video by `kind` for phoneMessage, audio for call.
- [ ] **Step 5:** Remove the gift and fireplace UI. Save still uses `PUT /api/layout`.
- [ ] **Step 6: Verify by hand.**
  - Run `npm test` (must still pass).
  - Start the server via `.claude/launch.json` (or `HTTPS=1 PORT=8444 ADMIN_PASSWORD=geheim node server/index.mjs`).
  - `curl -k` an upload, then `curl -k https://localhost:8444/api/layout` after an editor save, made through a quick Node/fetch script or by PUTting a layout that has a zone. Confirm it round-trips.
- [ ] **Step 7:** Commit: `feat(editor): uploads, model instances, video slots, trigger zones with actions`.

### Task 4: TV — zones, actions, videos from the layout

**Files:**
- Modify: `public/tv.js`, `public/tv.html`, `public/tv.css`, `public/scene.js`, `public/world.js` (consume Task 3's `makeZoneBox` if present, otherwise add it here with the same signature)

**Interfaces:**
- Consumes: `zones.js`, `sequence.js`, `game.js` (Task 2) and the layout and messages contracts.
- Produces: `scene.playerPos() → {x, z}`, `scene.setZoneGlow(map: {[zoneId]: bool})`.

- [ ] **Step 1: scene.js.**
  - Models from `layout.models` (an array).
  - Remove markers, gifts, family, flyAway and fireplace.
  - Add a pulsing floor ring and point light per zone. Visible when glow is on and the zone is available; set via `setZoneGlow`.
  - Add `playerPos()`.
  - Lighting: neon look. Add a magenta (`0xff2bd6`) and a teal (`0x19e6d4`) low-intensity point light near the room corners, on top of the existing ambient and flashlight.
- [ ] **Step 2: Videos.**
  - `tv.html` video elements get their `data-file` from `layout.videos` at runtime (idle A/B, intro).
  - Rename the end video to `actVid`, used for `tvVideo` and `tvVideoOnOpen`.
  - Add a `loseVid`.
  - Preload: models, videos, and every file referenced by zone actions (`tvVideo.file`, `tvVideoOnOpen`). Skip `''`.
- [ ] **Step 3: Zone loop in `frame`.**
  - While `phase==='play' && !g.busy`, compute `nowIn` from `scene.playerPos()`.
  - `const z = nextTrigger(...)` with `actionPressed` set by the `btn action` handler and cleared every frame.
  - On a hit, mark it fired, `g = setBusy(g,true)`, and start `runSequence(z.actions, handlers, {signal})`.
  - When the sequence resolves: `'win'` → `g = win(g)`; `'done'` → `setBusy(g,false)`.
  - `newGameRequested`, a new player or `start` aborts the controller.
  - `live` movement is off while busy.
- [ ] **Step 4: Handlers.**
  - `tvVideo`: show `actVid` fullscreen, play, resolve on `ended`; reject on `error`/missing; hide after.
  - `wait`: timer.
  - `hint`: set a `hintText` overlay for `seconds`.
  - `call`: `send({t:'call', file})`, resolve on `btn hangUp`, and `send({t:'callEnd'})` on abort. Reject immediately if no phone.
  - `phoneMessage`:
    - Reject immediately if no phone.
    - `send({t:'msg', id, kind, file, text, sync: !!tvVideoOnOpen})`.
    - When `opened{id}` arrives and there is a `tvVideoOnOpen`: play `actVid` muted with that file, following `av{id,time}` from the phone (seek if |diff| > 0.3 s). Resolve when the phone sends `ended{id}` (or `actVid` ends and no `ended` came within 2 s).
    - Without `tvVideoOnOpen`: resolve on `opened` (text/image), or on `ended` for a video.
  - `win` is handled by `runSequence`'s result.
- [ ] **Step 5: Overlays and state.**
  - Remove the noise HUD, gifts, fireplace, call and cheers that refer to gifts. Keep the tutorial cheers.
  - Tutorial step 3 text: `'3/3 · Find the glowing spots', 'Walk up to glowing spots and press ACTION.'`.
  - Play subtext: the `hintZone` hint, else the active `hint` action text, else `'Find the glowing spot.'`. Show time only when `totalSeconds > 0`.
  - `timeout`: play `loseVid` if set, with the message `'Busted. Time’s up.'`.
  - `won`: after the sequence, idle loop dimmed with `'Check your phone!'`, `'Rico has sent you something.'`. Send `{t:'won'}` once on entering `won`.
  - `state` message fields per the contract (`actionable` = `!!actionableZone(...)` while play and not busy).
  - Dev keyboard: Space = `action`.
- [ ] **Step 6: Verify.**
  - `npm test` passes.
  - Start the server and open `https://localhost:8444/?dev` in the browser pane, or curl the page and check the console via a quick headless run if the pane refuses the certificate.
  - At minimum: no module load errors (`node --check` each changed file), and the page serves.
- [ ] **Step 7:** Commit: `feat(tv): trigger zones run action sequences; videos from layout; neon room`.

### Task 5: Phone — ACTION button, Rico chat, call, voucher, sync video

**Files:**
- Modify: `public/control.js`, `public/control.html`, `public/control.css`

**Interfaces:**
- Consumes: the messages contract and `GET /api/chat`.
- Produces: localStorage key `rico.chat`, holding a JSON array of chat entries `{from, text, kind, file, at}`; Task 8 reads it.

- [ ] **Step 1:** Remove the fold, gift, mail and voucher-code UI. The CLICK button becomes `ACTION` (`data-btn="action"`) and gets class `glow` when `state.actionable`. Controls are disabled (dimmed) while `state.busy`.
- [ ] **Step 2: Chat view** (`#chat`), Samsung Messages dark look:
  - Black background.
  - Header with a round avatar (`/assets/` + `ricoAvatar` setting; fallback initial "R") and "Rico".
  - Incoming bubbles `#2b2b2b` on the left, own bubbles `#3b6cf5` on the right, small timestamps.
  - History from `/api/chat` first, then entries from `rico.chat`.
- [ ] **Step 3: Message arrives** (`msg`).
  - Append to `rico.chat`.
  - Show a top banner `Rico · New video|New image|New message` with `navigator.vibrate?.(200)` and `PhoneRinging.m4a`.
  - Tapping the banner opens the chat scrolled to the bottom.
  - Tapping a video or image bubble opens fullscreen and sends `opened{id}`.
  - For a video: play it with sound. Send `av{id,time}` every 500 ms while playing, and `ended{id}` on end.
  - Closing the viewer goes back to the controller while `state.phase==='play'`.
- [ ] **Step 4: Call** (`call{file}`). Reuse the existing call view (answer/hangup) with "Rico" instead of Santa; answering plays `/assets/<file>`. The hangup sends `btn hangUp`. `callEnd` closes the view.
- [ ] **Step 5: Voucher** (`voucher{code,image,text}`).
  - Append a Rico image message (`kind:'image', file:image, text`) plus the text `"Keep my number. I'll text you when there's a new job."` to `rico.chat`, and open the chat.
  - The image viewer has **Save** (`<a download>` of the blob) and **Share** (`navigator.share({files:[file]})` when `navigator.canShare?.({files})`), plus the iPhone hint `'iPhone: Share → Save Image'`.
  - Leave a `<div id="ricoActions">` placeholder under that message for Task 8.
- [ ] **Step 6: Verify.** `npm test`, `node --check public/control.js`, and serve `/control` without errors.
- [ ] **Step 7:** Commit: `feat(phone): ACTION button, Rico chat with video/image messages, call, voucher image`.

### Task 6: Placeholder media + seed layout

**Files:**
- Create: in `assets/`: `steal_code.mp4`, `out_to_car.mp4`, `escape_route.mp4` (portrait 720×1280), `getaway_chase.mp4`, `extraction.mp4`, `lose.mp4`, `voucher.png`, `rico.jpg`, `pier.jpg`. Replace `IdleLoop.mp4` and `GameIntro.mp4` only if you make GTA ones; otherwise keep them.
- Create: `scripts/placeholders.sh` (the ffmpeg commands, so they can be re-run)
- Modify: `seed/layout.json`, `seed/settings.json`

- [ ] **Step 1: Videos.** Look at the stills in `Christof/`, map each still to the scene name it best fits, and make each video:
  - Ken-Burns 6 s, 1920×1080, H.264, `yuv420p`, `+faststart`, silent AAC track; portrait for `escape_route`.
  - Use `ffmpeg -loop 1 -i still.png -f lavfi -i anullsrc -t 6 -vf "scale=…,zoompan=z='min(zoom+0.0008,1.15)':d=180:s=1920x1080:fps=30" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest -movflags +faststart out.mp4`.
  - Also put the big English scene name as burned-in text with `drawtext`, if the fontfile `/System/Library/Fonts/Helvetica.ttc` exists, so a tester knows which video plays.
- [ ] **Step 2: Images.**
  - `voucher.png` (1080×1350): dark background, magenta→teal gradient, `YOUR CUT` large, `XMAS-DEMO` code, "Samsung × MediaMarkt", made with ffmpeg `drawtext`/`color`.
  - `rico.jpg`: a 512² crop of a still showing Rico, or the most fitting one.
  - `pier.jpg`: any still, resized to 1080 wide.
- [ ] **Step 3: Seed layout.**
  - Convert the models to instances: Walls, furniture; drop Tree.
  - `videos: {idle:'IdleLoop.mp4', intro:'GameIntro.mp4', lose:'lose.mp4'}`.
  - Add the two zones exactly as in the spec's "Beispiel" (ids `z1` Schreibtisch, `z2` Hintertür with `after:['z1']`). Put z1 at the old gift spot `[2.45,0,0.12]` and z2 at the old fireplace `[-3.684,0,0.015]`, size `[1.5,2,1.5]`.
  - Seed settings: remove the dropped keys and add `totalSeconds: 90`, `voucherImage: 'voucher.png'`, `voucherText: "Your cut. Don't spend it all at once."`, `ricoAvatar: 'rico.jpg'`.
  - Also copy the seed layout over `data/layout.json` and the settings over `data/settings.json` locally (data/ is gitignored), so the running local server uses them.
- [ ] **Step 4:** Commit the assets, script and seed: `feat: placeholder heist videos, voucher, Rico avatar, seed zones`.

### Task 7: Admin page

**Files:** Modify: `public/admin.js`, `public/admin.html`

- [ ] Show only the remaining settings. `voucherImage` and `ricoAvatar` are selects from `/api/files` (images); `voucherText` is a text field. Replace the title "Santa Mission" with "GTA6 Mission" in the admin, editor and tv `<title>`s. Commit: `feat(admin): GTA6 settings`.

### Task 8: PWA + push

**Files:**
- Create: `public/manifest.webmanifest`, `public/sw.js`, `server/push.mjs`
- Modify: `server/index.mjs`, `server/http.mjs` (PAGES `/rico` → `control.html`), `public/control.js`, `public/control.html`, `public/admin.js`, `public/admin.html`, `package.json`
- Test: `test/push.test.mjs`

**Interfaces:**
- `server/push.mjs`:
  - `createPush({ file, vapidFile, env }) → { publicKey, count(), subscribe(sub), send({text, image}) → Promise<{sent, removed}> }`.
  - Keys come from env `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`, else from `data/vapid.json`, generated with `webpush.generateVAPIDKeys()` and saved if missing.
  - Subscriptions are kept in `data/push.json`, deduplicated by endpoint. Endpoints that answer 404/410 on send are removed.
- Routes:
  - `GET /api/push/key` → `{key}`.
  - `POST /api/push/subscribe` (body = subscription JSON, ≤4 KB).
  - `POST /api/push/send` (admin key) `{text, image}` → `{sent, removed}`.
  - `GET /api/push/count` (admin).

- [ ] **Step 1: Failing test.** `push.test.mjs`, with the web-push sender injected:
  - subscribe twice with the same endpoint → `count() === 1`.
  - Send with a fake sender that throws `{statusCode:410}` for one endpoint → `removed === 1` and the file is updated.
- [ ] **Step 2:** `npm i web-push`, then implement `push.mjs` (`createPush` takes an optional `sendNotification` for tests).
- [ ] **Step 3: Manifest and service worker.**
  - Manifest: name "Rico", `display:'standalone'`, `start_url:'/rico'`, `background_color:'#000'`, icon `/assets/rico.jpg` (192 and 512 sizes declared on the same file is acceptable for the prototype).
  - `sw.js` (served from `/sw.js`, scope `/`):
    - `push` → `showNotification('Rico', {body:text, icon:'/assets/rico.jpg', image, data:{text,image}})`.
    - `notificationclick` → `clients.openWindow('/rico?m=' + encodeURIComponent(JSON.stringify(data)))`.
    - No fetch caching (YAGNI).
- [ ] **Step 4: Phone.**
  - `control.html` links the manifest and registers `sw.js`.
  - On `/rico` (pathname), `control.js` shows only the chat: no WebSocket, no controller. It reads `?m=` and appends it as a Rico message to `rico.chat`.
  - In the `#ricoActions` placeholder after the voucher:
    - `Add Rico to home screen`: use the `beforeinstallprompt` event if captured; else show the iPhone hint `'Tap Share → Add to Home Screen'`.
    - `Notify me`: on click, `Notification.requestPermission()` → `reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey})` → POST subscribe → button text `'You'll hear from me.'`.
- [ ] **Step 5: Admin.** Push section with count, text field, image select, and a **Senden** button with the result line.
- [ ] **Step 6:** `npm test` passes. Commit: `feat: Rico PWA with web push, admin push button`.

### Task 9: End-to-end check

- [ ] Restart the local server (preview `gta6-dev`, or the existing one on 8444).
- [ ] `npm test` all green.
- [ ] `node --check` on every `public/*.js` and `server/*.mjs`.
- [ ] curl `/`, `/control`, `/editor`, `/admin`, `/rico`, `/api/layout`, `/api/files`, `/api/chat`, `/manifest.webmanifest`, `/sw.js`, and each placeholder asset: all 200.
- [ ] Run a headless WS walk-through script (`scripts/smoke.mjs`, kept in scratch, not committed) using `ws`:
  - TV joins and a phone joins.
  - The phone sends `btn start`, then fakes positions? Not possible headless, because the TV logic runs in the browser. So only check that the hub forwards `msg`/`opened`/`ended`/`voucher` correctly.
  - Leave the in-browser play test to the user's device test.
- [ ] Report what was verified and what wasn't.
