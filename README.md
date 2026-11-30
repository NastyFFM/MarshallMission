# Marshall Legends on Tour

Das Handy steuert ein three.js-Spiel auf dem TV (Browser). Server: Node + `ws`, Handy und TV sprechen nur über WebSocket. Pitch-Prototyp für Marshall: Drei Stars sind auf Tour, die Suite ist ein Chaos aus vier Boxen mit vier Songs. Alle Texte im Spiel sind Englisch, alle Medien Platzhalter.

Spec: [docs/superpowers/specs/2026-11-29-marshall-legends-on-tour-design.md](docs/superpowers/specs/2026-11-29-marshall-legends-on-tour-design.md) · Plan: [docs/superpowers/plans/2026-11-29-marshall-legends-on-tour.md](docs/superpowers/plans/2026-11-29-marshall-legends-on-tour.md) · Prompts für die echten Assets: [docs/marshall-asset-prompts.md](docs/marshall-asset-prompts.md)

## Spielablauf

Idle-Video mit QR-Code → Handy koppeln, START → Intro-Film → Kalibrieren und Tutorial → Mission 1: in jedem der vier Zimmer **SYNC** drücken, bis alle Boxen im Takt spielen (`Rooms in sync 4/4`) → Videoanruf der drei → Mission 2: auf dem Handy in der Playlist „Party of the Century“ **Play** → Endfilm, darin kommt der Voucher aufs Handy → `PARTY STARTED. Check your phone.` → zurück zu Idle.

## Platzhalter tauschen

Filme, Bilder und Tracks in `assets/` sind Platzhalter. Zwei Wege zum Ersetzen:

- Im Editor (`/editor`) hochladen. Uploads liegen in `data/uploads/` und gewinnen bei gleichem Namen; neue Slots gehen ebenfalls über den Editor/Admin.
- Oder die Datei unter **demselben Namen** in `assets/` ersetzen.

Die generierten Platzhalter (schwarze Tafeln, Loops) neu erzeugen: `scripts/marshall-placeholders.sh` (braucht ffmpeg). `MarshallAssets/` (Rohmaterial) ist nicht im Git.

## Lokal starten

```
npm install
ADMIN_PASSWORD=geheim npm run dev
```

`npm run dev` startet mit `HTTPS=1` (selbstsigniertes Zertifikat in `certs/`) auf Port 8443. Ändert sich die LAN-IP: `rm -r certs` und neu starten. `npm start` startet ohne HTTPS.

In Claude-Preview gibt es zwei Konfigurationen (`.claude/launch.json`): `marshall-dev` (HTTPS, Port 8444) und `marshall-http` (Port 8445, ohne HTTPS). `marshall-http` ist nur für Checks am Laptop/in der Vorschau; Handys brauchen die HTTPS-Variante, sonst gibt Chrome die Bewegungssensoren nicht frei.

Env: `PORT` (Default 8443), `HTTPS=1`, `PUBLIC_URL` (Basis-URL für den QR-Code), `ADMIN_PASSWORD`, `VAPID_*` (siehe Railway).

Ton auf dem Handy: Admin „Ton-Ausgabe“ oder das Handy-Symbol oben rechts am TV; das Handy spielt dann synchron zum Film.

## Handy-Test (Android Chrome)

1. TV-Seite (`https://<LAN-IP>:8443/`) im Browser am Rechner/TV öffnen, QR-Code mit dem Handy scannen.
2. Zertifikatswarnung einmal akzeptieren.
3. Funktionieren die Bewegungssensoren trotzdem nicht: `chrome://flags` → „Insecure origins treated as secure“ → `http://<LAN-IP>:<PORT>` eintragen, Chrome neu starten, Server ohne `HTTPS=1` starten (`npm start`) und die Seite über diese http-Adresse nutzen.

## URLs

- `/` TV (Debug: `santa.send({...})` in der Konsole; mit `/?dev` Tasten WASD Joystick, Pfeile Zielen, Space Klick, L Licht, Enter Start)
- `/neon` TV im Marshall-Look (schwarz-weiß + Neongrün, wie `/`), `/color` TV in Originalfarben mit orangen Akzenten.
  Der QR-Code gibt den Look ans Handy weiter (`&look=color`). Farbversionen der Filme/Fotos liegen unter `assets/color/`
  (`LOOK=color sh scripts/marshall-films.sh`, `LOOK=color sh scripts/marshall-videocall.sh`, `sh scripts/marshall-look.sh`).
- `/control?s=<id>` Handy (kommt per QR)
- `/admin` Einstellungen; Änderungen gelten ab dem nächsten Spiel, Licht und Video-Blenden sofort. Ohne `ADMIN_PASSWORD` lehnt der Server Speichern mit 503 ab. Werte liegen in `data/settings.json`.
- `/assets/…` Medien aus `assets/` (Uploads aus dem Editor in `data/uploads/` gewinnen bei gleichem Namen).
- `/editor` Zimmer, Zonen, Boxen und Aktionen; `/rico` ist der Gruppenchat „Legends on Tour“ als Web-App (Push-Nachrichten nach dem Gewinn; die Route heißt technisch noch `rico`).

## Vollbild und Ton auf dem TV

Browser spielen Videos mit Ton erst nach einem Klick auf der Seite ab. Solange der TV nicht im Vollbild ist (oder der Ton noch gesperrt), erscheint oben rechts eine Blase „Click here: fullscreen + sound“ und der Vollbild-Button pulsiert. Ein Klick darauf schaltet ins Vollbild und gibt den Ton frei. Im Laden (PC am TV) startet man stattdessen Chrome im Kiosk-Modus: dann läuft das Spiel ohne Klick im Vollbild mit Ton.

- Windows: `kiosk/marshall-kiosk-windows.bat` (Autostart: Win+R → `shell:startup`, Verknüpfung hineinlegen)
- Mac: `kiosk/marshall-kiosk-mac.command` (Autostart: Systemeinstellungen → Allgemein → Anmeldeobjekte)

In den Skripten steht die Railway-URL (`URL=`); bei einer anderen Adresse anpassen. Beide starten Chrome mit eigenem Profil, `--kiosk` und `--autoplay-policy=no-user-gesture-required`. Beenden: Alt+F4 bzw. Cmd+Q. Am PC Energiesparen/Bildschirmschoner ausschalten.

## Railway

Eigener Service nur für dieses Projekt (liegt bereits an, deployt `main`). **Kein Push, bevor der Handy-/TV-Test auf den Geräten durch ist.**

- Start: `npm start`. `PORT` kommt von Railway, `HTTPS` nicht setzen. Der Ziel-Port der Domain muss dem `PORT` entsprechen, den Railway setzt (den Port, den das Deploy-Log beim Start nennt; bei Railway meist 8080).
- Variablen: `ADMIN_PASSWORD` setzen. `PUBLIC_URL` ist optional: ohne sie nimmt der QR-Code die Adresse, unter der die TV-Seite geöffnet wurde.
- `data/` (Einstellungen, Layout, Geschenk-Links, Push-Abos, Uploads) ist nicht im Git. Ein neuer Server startet mit den Kopien aus `seed/`. Ohne Volume gehen Änderungen und alle Geschenk-Links bei jedem Redeploy verloren → Volume auf `/app/data` mounten.
- Push: `VAPID_PUBLIC_KEY` und `VAPID_PRIVATE_KEY` setzen (einmal erzeugen: `npx web-push generate-vapid-keys`), optional `VAPID_SUBJECT`. Ohne sie entstehen bei jedem Deploy neue Schlüssel und alle bisherigen Push-Abos sind tot.
- Änderungen aus Admin/Editor, die bleiben sollen: `data/layout.json` bzw. `data/settings.json` nach `seed/` kopieren und committen.

## Tests

```
npm test
```
