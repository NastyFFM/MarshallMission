# Santa Mission PoC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Spielbarer Proof of Concept: Handy (S24/Fold) steuert per WebSocket eine three.js-Primitive-Szene auf dem TV (MacBook-Browser), kompletter Ablauf Idle → Mission → Voucher → Idle, alle Werte per Admin-Seite einstellbar.

**Architecture:** Ein Node-Server (`node:http`/`node:https` + `ws`) liefert statische Dateien, eine kleine Admin-API und einen WebSocket-Hub, der Handy-Eingaben an den TV durchreicht. Spiellogik, Zielen und Fold-Erkennung sind reine ES-Module in `public/`, die Browser und `node:test` gleichermaßen importieren. TV und Handy sind Plain HTML/JS ohne Build-Schritt.

**Tech Stack:** Node ≥ 20.11, `ws`, three.js 0.160.0 (importmap, jsDelivr), qrcode-generator 1.4.4 (jsDelivr), `node:test`, openssl (lokales Zertifikat).

**Spec:** `docs/superpowers/specs/2026-10-30-santa-mission-design.md`

## Global Constraints

- Einzige npm-Abhängigkeit: `ws`. three.js und QR per CDN, kein Bundler.
- `"type": "module"`, `"engines": { "node": ">=20.11" }`, Tests: `node --test`.
- Kein Polling. Handy → TV nur über WebSocket.
- Port aus `PORT` (lokal Default 8443). HTTPS nur wenn `HTTPS=1` (lokal), auf Railway aus.
- Admin-Passwort aus `ADMIN_PASSWORD`; ist es nicht gesetzt, lehnt die API Schreibzugriffe mit 503 ab.
- Voucher-Code geht erst nach `won` an das Handy, nie vorher.
- Kein Code aus Tanzmatte importieren; Muster nachbauen.
- Alle UI-Texte deutsch, Platzhalter.
- Kommentardichte gering; `ponytail:`-Kommentare für bewusste Vereinfachungen.

## Gemeinsame Verträge

**Settings (Defaults, `server/settings.mjs`):**

| key | default | Bereich |
|---|---|---|
| controlMode | `'edge'` | `'joystick'` \| `'edge'` \| `'both'` |
| totalSeconds | 60 | 10–600 |
| penaltySeconds | 10 | 0–120 |
| reactSeconds | 2 | 0.5–10 |
| rescueSeconds | 3 | 1–10 |
| introSeconds | 3 | 0–15 |
| endSeconds | 4 | 1–15 |
| idleTimeoutSeconds | 120 | 10–600 |
| noiseThreshold | 1 | 0.1–10 |
| noiseRise | 0.6 | 0–10 |
| noiseFall | 0.3 | 0–10 |
| deadzone | 0.15 | 0–0.9 |
| walkSpeed | 1.5 | 0.1–10 (m/s bei vollem Joystick) |
| turnSpeed | 90 | 1–360 (°/s) |
| aimRangeDeg | 25 | 5–90 (Handywinkel bis Bildrand) |
| edgeZone | 0.8 | 0.3–0.99 |
| invertPitch | false | bool |
| giftCount | 3 | 3–4 |
| voucherCode | `'XMAS-DEMO'` | String, getrimmt, 1–32 Zeichen |
| foldRatio | 0.6 | 0.3–1 (min/max-Seitenverhältnis ab dem „offen“) |
| foldSimulator | true | bool |

**WebSocket** `/ws?role=tv|phone&s=<id>`, JSON-Nachrichten `{ t, ... }`, max. 2048 Byte, Rest wird ignoriert.

| Richtung | Nachricht |
|---|---|
| server → tv | `{t:'session', id}` · `{t:'settings', settings}` · `{t:'phone', connected}` · alles, was das Handy schickt (Relay) |
| phone → server → tv | `{t:'input', yaw, pitch, jx, jy}` · `{t:'btn', name}` mit name ∈ `start` `light` `click` `newGame` `recalibrate` `showQr` · `{t:'fold', open}` |
| tv → server → phone | `{t:'state', phase, light, gifts, hint}` (Relay) |
| tv → server | `{t:'won'}` (Server merkt sich `won`, schickt `{t:'voucher', code}` ans Handy) |
| server → phone | `{t:'voucher', code}` · `{t:'replaced'}` (dann Close) · `{t:'error', error:'unknown-session'}` |

`start` und `newGame` vom Handy löschen `won` serverseitig (vor dem Relay).

## Review Focus

1. **Handy-Verbindung bricht mitten im Spiel ab** (Display aus, WLAN-Wackler) → TV pausiert den Countdown und zeigt „Handy getrennt“, Handy verbindet sich nach 1 s neu und hält das Display per Wake Lock wach. Test: Task 2 (`phone close notifies tv`), Task 4 (`step with paused does not advance`).
2. **Fold lädt beim Aufklappen nach dem Gewinn neu** → Voucher erscheint wieder. Test: Task 2 (`reconnecting phone gets voucher again after won`).
3. **Gier-Winkel springt über 0°/360°** → Lampe springt nicht. Test: Task 5 (`yaw wraps across 0/360`).
4. **Admin schickt Unsinn** (Strings, negative Zahlen, giftCount 10, fremde Keys) → wird geklemmt/verworfen, Spiel stürzt nicht ab. Test: Task 1 (`sanitize clamps and drops`).
5. **Zweites Handy scannt mitten im Spiel** → neues Handy übernimmt, altes zeigt „Verbindung übernommen“. Test: Task 2 (`second phone replaces first`).

---

### Task 1: Projektgerüst + Settings

**Files:**
- Create: `package.json`, `server/settings.mjs`, `test/settings.test.mjs`
- Modify: `.gitignore` (+ `node_modules/`, `certs/`, `data/`)

**Interfaces:**
- Produces: `DEFAULTS` (Objekt laut Tabelle) · `sanitize(input: object) => Settings` (unbekannte Keys weg, Zahlen geklemmt, ungültige Werte → Default) · `loadSettings(file: string) => Settings` (fehlende/kaputte Datei → `DEFAULTS`) · `saveSettings(file: string, s: Settings) => void` (legt Ordner an). Datei: `data/settings.json`.

- [ ] **Step 1:** `package.json` mit `"type":"module"`, `engines`, `scripts: { test: "node --test", dev: "HTTPS=1 node server/index.mjs", start: "node server/index.mjs" }`; `npm install ws`.
- [ ] **Step 2: Failing tests** in `test/settings.test.mjs`:
  - `sanitize({}) deepEquals DEFAULTS`
  - `sanitize clamps and drops`: `sanitize({ totalSeconds: -5, giftCount: 10, controlMode: 'x', voucherCode: '  ABC ', foo: 1, noiseRise: 'abc', invertPitch: 'yes' })` → `totalSeconds 10, giftCount 4, controlMode 'edge', voucherCode 'ABC', noiseRise 0.6, invertPitch false`, kein `foo`.
  - `voucherCode ''` → `'XMAS-DEMO'`; 40 Zeichen → auf 32 gekürzt.
  - `loadSettings` auf nicht existierende Datei → `DEFAULTS`; `saveSettings` dann `loadSettings` → gleicher Wert (tmp-Dir via `fs.mkdtempSync`).
- [ ] **Step 3:** Run `node --test test/settings.test.mjs` → FAIL.
- [ ] **Step 4:** Implementieren. Bereiche als eine Tabelle `{ key: [min, max] }` neben `DEFAULTS`, ganzzahlig nur `giftCount`.
- [ ] **Step 5:** Run → PASS.
- [ ] **Step 6:** Commit `feat: settings with defaults and sanitize`.

### Task 2: WebSocket-Hub (Sessions, Koppeln, Relay, Voucher)

**Files:**
- Create: `server/hub.mjs`, `test/hub.test.mjs`

**Interfaces:**
- Consumes: `Settings` aus Task 1.
- Produces: `createHub({ getSettings: () => Settings, newId?: () => string }) => { join(role: 'tv'|'phone', sessionId: string|null, send: (obj) => void, close: () => void) => { message(raw: string): void, leave(): void }, broadcastSettings(): void }`
  - Sessions im Speicher: `Map<id, { tv, phone, won }>` (*ponytail: in-memory, geht bei Server-Neustart verloren; TV holt sich dann neue Session*).
  - `join('tv', id)`: unbekannte/leere id → neue Session (`randomBytes(6).toString('base64url')`); sendet `session`, `settings`, `phone{connected}`. Neuer TV ersetzt alten TV derselben Session.
  - `join('phone', id)`: unbekannt → `error` + close. Bekannt → altes Handy bekommt `replaced` + close; TV bekommt `phone{connected:true}`; ist `won`, bekommt das Handy sofort `voucher`.

- [ ] **Step 1: Failing tests** mit Fake-Sockets (`send` pusht in Array):
  - `tv without id gets new session and settings`
  - `tv with known id rejoins same session`
  - `phone with unknown session gets error and is closed`
  - `phone input is relayed to tv` (exakt dasselbe Objekt)
  - `tv state is relayed to phone`
  - `phone close notifies tv` → `{t:'phone', connected:false}`
  - `second phone replaces first` → erstes bekommt `replaced`, `close` aufgerufen
  - `won sends voucher to phone`; `no voucher before won` (Handy hat keine `voucher`-Nachricht nach input/fold/click)
  - `reconnecting phone gets voucher again after won`
  - `start or newGame clears won` (danach Reconnect → kein Voucher)
  - `malformed or oversized messages are ignored` (kein Throw, nichts gesendet)
  - `broadcastSettings sends settings to all tvs`
- [ ] **Step 2:** Run `node --test test/hub.test.mjs` → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: websocket hub with pairing, relay and voucher`.

### Task 3: HTTP-Server, Admin-API, Zertifikat

**Files:**
- Create: `server/index.mjs`, `server/http.mjs`, `scripts/cert.mjs`, `test/http.test.mjs`

**Interfaces:**
- Consumes: `createHub`, `loadSettings`, `saveSettings`, `sanitize`.
- Produces (`server/http.mjs`, rein, testbar):
  - `resolveStatic(urlPath: string, root: string) => string|null` — `/` → `tv.html`, `/control` → `control.html`, `/admin` → `admin.html`, sonst Datei unter `root`; alles, was nach `path.resolve` außerhalb `root` liegt → `null`.
  - `handleApi({ method, path, headers, body }, ctx: { settings, adminPassword, publicUrl, save(s) }) => { status, json }`:
    - `GET /api/info` → `{ publicUrl }`
    - `GET /api/settings` → 200 Settings (lesen ohne Passwort ok)
    - `PUT /api/settings` → ohne `ctx.adminPassword` 503; Header `x-admin-key` falsch → 401 (Vergleich mit `crypto.timingSafeEqual` auf gleich lange Buffer); sonst `sanitize(body)`, `save`, 200 mit neuen Settings.
    - sonst 404.
- `server/index.mjs`: verdrahtet alles. `HTTPS=1` → ruft `ensureCert()` aus `scripts/cert.mjs` und nutzt `https.createServer`. `publicUrl` = `PUBLIC_URL` oder `https://<erste nicht-interne IPv4>:<PORT>`. WebSocket via `new WebSocketServer({ noServer: true })` auf `upgrade` für `/ws`. Nach erfolgreichem PUT → `hub.broadcastSettings()`. Body-Limit 16 KB.
- `scripts/cert.mjs`: `ensureCert() => { key, cert }` — erzeugt bei Fehlen per `openssl req -x509 -newkey rsa:2048 -nodes -days 365` nach `certs/` mit SAN `DNS:localhost, IP:127.0.0.1, IP:<LAN-IP>`.

- [ ] **Step 1: Failing tests:**
  - `resolveStatic('/', root)` endet auf `tv.html`; `/control` → `control.html`; `'/../package.json'` und `'/%2e%2e/package.json'` → `null`.
  - `PUT without ADMIN_PASSWORD → 503`, `wrong key → 401`, `right key → 200 and sanitized` (`giftCount: 9` → 4, `save` wurde aufgerufen).
  - `GET /api/info returns publicUrl`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementieren. **Step 4:** Run → PASS.
- [ ] **Step 5: Manuell:** `ADMIN_PASSWORD=test npm run dev` → Log zeigt `https://<LAN-IP>:8443`; `curl -k https://localhost:8443/api/info` liefert die URL.
- [ ] **Step 6:** Commit `feat: http server, admin api, local https`.

### Task 4: Spiellogik (rein)

**Files:**
- Create: `public/game.js`, `test/game.test.mjs`

**Interfaces:**
- Consumes: `Settings`.
- Produces:
  - `newGame(settings) => Game` mit `{ phase: 'idle', timeLeft, noise, gifts: boolean[giftCount], light: false, phaseTime: 0, hint: null, settings }`
  - `start(g)` → `phase 'intro'`, Timer und Lärm zurückgesetzt, Geschenke leer.
  - `calibrated(g)` → aus `'calibrate'` nach `'play'`, `light: true`.
  - `toggleLight(g)`.
  - `step(g, dt, { speed, paused }) => Game` — `speed` ∈ [0,1] Joystick-Betrag; bei `paused` unverändert.
  - `click(g, target: { type: 'marker', index } | { type: 'fireplace' }) => Game`.
  - `newGameRequested(g)` → `'idle'`.
  - Alle Funktionen geben ein neues Objekt zurück.
- Phasen und Übergänge:
  - `intro` → nach `introSeconds` → `calibrate`
  - `play`: `timeLeft -= dt`; `noise = max(0, noise + (speed > deadzone ? speed*noiseRise : 0)*dt − noiseFall*dt)`; `noise ≥ noiseThreshold` → `warning`
  - `warning`: Timer läuft weiter; nach `reactSeconds`: `speed ≤ deadzone && !light` → `rescued` (`timeLeft −= penaltySeconds`, `noise = 0`), sonst `caught`
  - `rescued` → nach `rescueSeconds` → `play`
  - `timeLeft ≤ 0` in `play|warning|rescued` → `timeout`
  - `caught|timeout` → nach `endSeconds` → `idle`
  - `won` → nach `idleTimeoutSeconds` → `idle`
  - `click` wirkt nur in `play` mit `light`. Marker setzt `gifts[i] = true`. Kamin mit allen Geschenken → `won`, sonst `hint: 'gifts'`.

- [ ] **Step 1: Failing tests** (Settings = `DEFAULTS` aus `server/settings.mjs`):
  - `intro goes to calibrate after introSeconds`
  - `full speed raises noise to warning` (dt 0.1 in Schleife, speed 1 → `warning` innerhalb von 4 s)
  - `half speed never wakes anyone` (speed 0.5, 30 s → nie `warning`)
  - `standing still with light off rescues and costs penaltySeconds` (timeLeft danach ≈ vorher − Reaktionszeit − 10)
  - `moving during warning gets caught`; `light on during warning gets caught`
  - `caught returns to idle after endSeconds`
  - `timer runs out → timeout → idle`
  - `click without light does nothing`
  - `fireplace before all gifts gives hint, not won`
  - `all gifts then fireplace wins`
  - `won returns to idle after idleTimeoutSeconds`
  - `step with paused does not advance`
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementieren. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: pure game state machine`.

### Task 5: Zielen, Drehen, Fold-Erkennung (rein)

**Files:**
- Create: `public/aim.js`, `public/fold.js`, `test/aim.test.mjs`, `test/fold.test.mjs`

**Interfaces:**
- Produces:
  - `wrapDeg(d: number) => number` in (−180, 180]
  - `aimToScreen({ yaw, pitch }, calib: { yaw, pitch }, s: Settings) => { x, y }` in [−1, 1], geklemmt. `x = −wrapDeg(yaw − calib.yaw) / aimRangeDeg`; `y = (invertPitch ? −1 : 1) * (pitch − calib.pitch) / aimRangeDeg`. `yaw` = `alpha`, `pitch` = `beta` aus `deviceorientation`. Das Vorzeichen prüft der Builder am S24; der Admin-Schalter `invertPitch` ist der Korrekturknopf.
  - `turnRate(mode, aimX: number, joyX: number, s) => number` (°/s, positiv = rechts): `joystick` → `joyX*turnSpeed`; `edge` → Randanteil `sign(aimX)*max(0,|aimX|−edgeZone)/(1−edgeZone)*turnSpeed`; `both` → Summe.
  - `isOpen(width, height, s) => boolean`: `min/max ≥ foldRatio`.
- [ ] **Step 1: Failing tests:**
  - `yaw wraps across 0/360`: calib yaw 355, yaw 5 → `|x|` = 10/25, kein Sprung auf 1
  - `aim is clamped to [-1,1]`; `invertPitch flips y`
  - `turnRate joystick ignores aim`, `edge ignores joystick and is 0 inside edgeZone`, `edge at aimX 1 equals turnSpeed`, `both sums`
  - `isOpen`: 968×2376 (Fold Cover) → false; 1856×2160 (Fold innen) → true; 2160×1856 → true; 1440×3120 (S24) → false
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementieren. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: aim mapping, turn rate, fold detection`.

### Task 6: TV-Seite (Szene + Ablauf)

**Files:**
- Create: `public/tv.html`, `public/tv.css`, `public/tv.js`, `public/scene.js`

**Interfaces:**
- Consumes: Hub-Protokoll, `game.js`, `aim.js` (`aimToScreen`, `turnRate`), `GET /api/info`.
- Produces (`scene.js`): `createScene(canvas, settings) => { setAim(x, y), setLight(on), move(dt, joyX, joyY, turnDegPerS), pick() => target|null, placeGift(index), resetPlayer(), showFamily(on), introProgress(t01) , render() }`.
  - Wohnzimmer ca. 8×6 m aus Boxen. Kamin an einer Wand (Startpunkt, Blick weg vom Kamin). Baum (grüner Kegel + Zylinder) hinter einer Raumteiler-Box, also nicht direkt sichtbar. `giftCount` Bodenscheiben am Baum, je ein `userData.target`. Familienfigur (Zylinder + Kugel), standardmäßig unsichtbar.
  - Licht: `AmbientLight` sehr dunkel (~0.03) + `SpotLight` an der Kamera; Ziel folgt `setAim`. Bei Lampe aus nur ein kleiner Zielpunkt (HTML-Overlay).
  - `pick()`: Raycast von der Kamera durch den Aim-Punkt, max. 3 m Reichweite, liefert `{type:'marker', index}` oder `{type:'fireplace'}`.
  - `move`: Kollision nur gegen Raumgrenzen, Möbel-Kollision nicht nötig. *ponytail: AABB-Raumgrenzen reichen für den PoC.*
- `tv.js`:
  - Session-ID in `localStorage` (try/catch), WebSocket mit Reconnect nach 1 s.
  - QR (`publicUrl + '/control?s=' + id`) in Idle, wenn kein Handy verbunden ist oder 120 s nach `btn showQr`.
  - Pro Frame `step(game, dt, { speed, paused: !phoneConnected })`.
  - Buttons mappen: `start` → `start(newGame(latestSettings))` (Admin-Änderungen gelten so ab dem nächsten Spiel); `light` in `calibrate` speichert die aktuelle `{yaw,pitch}` als `calib` und ruft `calibrated`, sonst `toggleLight`; `click` → `click(g, scene.pick())`; `recalibrate` → `calib` = aktueller Wert; `newGame` → `newGameRequested`.
  - Bei Phasenwechsel nach `won` → `{t:'won'}` senden. `{t:'state', ...}` bei jeder Änderung von `phase|light|gifts|hint` senden, nicht pro Frame.
  - Overlays: Idle-Text („Werde Santa! Bring den Menschen Geschenke – dann gibt's auch eins für dich.“), Kreuz in `calibrate`, Countdown + Lärmbalken (LOW/MID/HIGH) in `play`, Texte für `warning` („*knarz* …“), `rescued` („Ist da jemand? … Hab mich wohl getäuscht.“, Familie sichtbar), `caught` („Erwischt! Alle sind wach.“), `timeout` („Zeit abgelaufen!“), `won` („Geschafft! Klapp dein Handy auf.“), „Handy getrennt“.
  - Intro: Kamera fährt in `introSeconds` vom Dach-Punkt in den Kamin.
- [ ] **Step 1:** Implementieren.
- [ ] **Step 2: Manuell:** `npm run dev`, `https://localhost:8443` im MacBook-Browser → Idle + QR sichtbar. Konsole ohne Fehler. Zum Testen ohne Handy: in der Konsole einen Fake-Phone-WebSocket öffnen und `start`, `light`, `input` senden → Szene reagiert.
- [ ] **Step 3:** Commit `feat: tv page with primitive scene and game flow`.

### Task 7: Handy-Controller

**Files:**
- Create: `public/control.html`, `public/control.css`, `public/control.js`

**Interfaces:**
- Consumes: Hub-Protokoll, `fold.js` (`isOpen`), `GET /api/settings` (für `foldRatio`, `foldSimulator`).
- Verhalten:
  - Fehlt `DeviceOrientationEvent` oder ist `!isSecureContext` → großer Hinweis „Bewegungssensoren brauchen HTTPS“.
  - `deviceorientation` → letzter `{yaw: alpha, pitch: beta}`; Joystick (Touch-Pad unten, Daumen) → `{jx, jy}` ∈ [−1,1]. Senden per `requestAnimationFrame`, gedrosselt auf ≤ 60 Hz, nur bei offenem Socket.
  - Wake Lock (`navigator.wakeLock.request('screen')`, try/catch, bei `visibilitychange` erneuern). Reconnect nach 1 s.
  - Ansicht nach `open = foldSimulator ? simState : isOpen(innerWidth, innerHeight, s)`; `resize` → neu bewerten und `{t:'fold', open}` senden.
    - **Zu:** je nach `phase` aus `state`: Idle → START + „QR zeigen“; `calibrate` → LICHT AN; Spiel → Joystick, KLICK, Lampe an/aus (langer Druck 1 s = `recalibrate`); `won` → „Jetzt aufklappen ↔“; nach `voucher` und zugeklappt → NEUES SPIEL.
    - **Offen:** mit Voucher → „Mission complete“ + Code groß, keine Knöpfe. Ohne Voucher → „Noch kein Geschenk! Zuklappen und Mission beenden.“
  - Fold-Simulator: kleiner Umschalter oben rechts „zu / auf“, nur bei `foldSimulator`.
  - `replaced` → „Verbindung von anderem Handy übernommen“. `error` → „QR-Code neu scannen“.
- [ ] **Step 1:** Implementieren.
- [ ] **Step 2: Manuell (S24 im selben WLAN):** QR scannen, Zertifikatswarnung bestätigen. Laufen die Sensoren nicht, über `chrome://flags` → „Insecure origins treated as secure“ mit der LAN-Adresse über HTTP auf Port `PORT` testen; das in der README notieren. Dann den ganzen Ablauf durchspielen: Start → Kalibrieren → Lampe folgt ohne spürbare Verzögerung → Baum finden → Geschenke → Kamin → Simulator „auf“ → Voucher → „zu“ → NEUES SPIEL → Idle. Danach einmal verlieren durch Rennen und einmal durch Zeitablauf, einmal retten durch Stehen bleiben mit Lampe aus.
- [ ] **Step 3:** Commit `feat: phone controller with fold simulator`.

### Task 8: Admin-Seite + README

**Files:**
- Create: `public/admin.html`, `public/admin.js`, `README.md`

**Interfaces:**
- Consumes: `GET/PUT /api/settings`, Header `x-admin-key`.
- Verhalten: Passwortfeld (im `sessionStorage`, try/catch). Formular aus den Settings: `controlMode` als Select mit „Joystick dreht“, „Bildrand dreht“, „Beides“; Bools als Checkbox; Rest als Zahl/Text. Speichern → PUT, Antwort zurück ins Formular schreiben (zeigt Klemmung), Status „Gespeichert – gilt ab nächstem Spiel“, bei 401/503 Klartext-Fehler.
- `README.md`: Start lokal (`ADMIN_PASSWORD=… npm run dev`), Zertifikatswarnung, chrome://flags-Fallback, URLs (`/`, `/control`, `/admin`), Hinweis Railway: `PORT` kommt von Railway, `HTTPS` nicht setzen, `PUBLIC_URL` auf die Railway-Domain, `ADMIN_PASSWORD` setzen; ohne Volume gehen die Settings bei Redeploy verloren.
- [ ] **Step 1:** Implementieren.
- [ ] **Step 2: Manuell:** `/admin` → falsches Passwort zeigt Fehler; Steuerungsart auf „Joystick dreht“ und `totalSeconds` 30 speichern → nächstes Spiel startet mit 30 s und Joystick-Drehung.
- [ ] **Step 3:** `npm test` → alle PASS.
- [ ] **Step 4:** Commit `feat: admin page and readme`.
