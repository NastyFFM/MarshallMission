# Santa Mission (PoC)

Das Handy steuert ein three.js-Spiel auf dem TV (Browser). Server: Node + `ws`, Handy und TV sprechen nur über WebSocket. Weihnachts-Gimmick, alle Texte Platzhalter.

Spec: [docs/superpowers/specs/2026-10-30-santa-mission-design.md](docs/superpowers/specs/2026-10-30-santa-mission-design.md) · Plan: [docs/superpowers/plans/2026-10-30-santa-mission-poc.md](docs/superpowers/plans/2026-10-30-santa-mission-poc.md)

## Lokal starten

```
npm install
ADMIN_PASSWORD=geheim npm run dev
```

`npm run dev` startet mit `HTTPS=1` (selbstsigniertes Zertifikat in `certs/`) auf Port 8443. Ändert sich die LAN-IP: `rm -r certs` und neu starten. `npm start` startet ohne HTTPS.

Env: `PORT` (Default 8443), `HTTPS=1`, `PUBLIC_URL` (Basis-URL für den QR-Code), `ADMIN_PASSWORD`,
Ton auf dem Handy: Admin „Ton-Ausgabe“ oder das Handy-Symbol oben rechts am TV; das Handy spielt dann synchron zum Film
`assets/<Film>.m4a`, falls vorhanden, sonst die Tonspur aus `assets/<Film>.mp4` (IdleLoop, GameIntro, End).
`RESEND_API_KEY` + `MAIL_FROM` (Gutschein per Mail über resend.com; ohne Key Testmodus: Mail wird nur geloggt).

## Handy-Test (Galaxy S24, Android Chrome)

1. TV-Seite (`https://<LAN-IP>:8443/`) im Browser am Rechner/TV öffnen, QR-Code mit dem Handy scannen.
2. Zertifikatswarnung einmal akzeptieren.
3. Funktionieren die Bewegungssensoren trotzdem nicht: `chrome://flags` → „Insecure origins treated as secure“ → `http://<LAN-IP>:<PORT>` eintragen, Chrome neu starten, Server ohne `HTTPS=1` starten (`npm start`) und die Seite über diese http-Adresse nutzen.

Fold-Simulator: Schalter „zu / auf“ oben rechts am Handy (Admin-Einstellung `foldSimulator`).

## URLs

- `/` TV (Debug: `santa.send({...})` in der Konsole; mit `/?dev` Tasten WASD Joystick, Pfeile Zielen, Space Klick, L Licht, Enter Start)
- `/control?s=<id>` Handy (kommt per QR)
- `/admin` Einstellungen; Änderungen gelten ab dem nächsten Spiel, Licht und Video-Blenden sofort. Ohne `ADMIN_PASSWORD` lehnt der Server Speichern mit 503 ab. Werte werden in `data/settings.json` abgelegt.
- `/assets/…` Videos aus `assets/` (`IdleLoop.mp4` im Idle mit Überblendung in sich selbst, `GameIntro.mp4` nach START).
  Uploads aus dem Editor liegen in `data/uploads/` und gewinnen bei gleichem Namen.
- `/editor` Szene, Zonen und Aktionen; `/rico` Ricos Chat als Web-App (Push-Nachrichten nach dem Gewinn).

## Vollbild und Ton auf dem TV

Browser spielen Videos mit Ton erst nach einem Klick auf der Seite ab. Solange der TV nicht im Vollbild ist (oder der Ton noch gesperrt), hüpft oben rechts eine rote Blase „Click here: fullscreen + sound 🔊“ und der Vollbild-Button pulsiert. Ein Klick darauf schaltet ins Vollbild und gibt den Ton frei. Im Laden (PC am TV) startet man stattdessen Chrome im Kiosk-Modus: dann läuft das Spiel ohne Klick im Vollbild mit Ton, und die Blase erscheint nicht.

- Windows: `kiosk/santa-kiosk-windows.bat` (Autostart: Win+R → `shell:startup`, Verknüpfung hineinlegen)
- Mac: `kiosk/santa-kiosk-mac.command` (Autostart: Systemeinstellungen → Allgemein → Anmeldeobjekte)

Beide starten Chrome mit eigenem Profil, `--kiosk` und `--autoplay-policy=no-user-gesture-required`. Beenden: Alt+F4 bzw. Cmd+Q. Am PC Energiesparen/Bildschirmschoner ausschalten.

## Railway

- Start: `npm start` (Railway erkennt Node automatisch). `PORT` kommt von Railway, `HTTPS` nicht setzen.
- Variablen: `ADMIN_PASSWORD` = eigenes Passwort. `PUBLIC_URL` ist optional: ohne sie nimmt der QR-Code die Adresse,
  unter der die TV-Seite geöffnet wurde (hinter Railway aus den Proxy-Headern). Setzen, wenn der TV über eine andere Adresse läuft als die Handys nutzen sollen.
- `data/` (Einstellungen, Szenen-Layout, Geschenk-Links) ist nicht im Git. Ein neuer Server startet mit den Kopien aus `seed/`.
  Ohne Volume gehen Änderungen aus Admin/Editor und **alle Geschenk-Links** bei jedem Redeploy verloren → Volume auf `/app/data` mounten.
- Push: `VAPID_PUBLIC_KEY` und `VAPID_PRIVATE_KEY` setzen (einmal erzeugen: `npx web-push generate-vapid-keys`), optional `VAPID_SUBJECT`.
  Ohne sie und ohne Volume entstehen bei jedem Deploy neue Schlüssel und alle bisherigen Push-Abos sind tot.
  Abos und Uploads liegen ebenfalls in `data/` (Volume).
- Nach Änderungen im Admin/Editor, die bleiben sollen: `data/layout.json` bzw. `data/settings.json` nach `seed/` kopieren und committen.

## Tests

```
npm test
```
