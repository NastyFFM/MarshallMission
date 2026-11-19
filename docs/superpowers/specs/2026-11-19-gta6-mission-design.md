# GTA6 Mission – Design (Prototyp)

Stand: 2026-11-19 · Basis: Santa Mission (`208f730`) · Drehbuch: [2026-11-19-gta6-drehbuch.md](2026-11-19-gta6-drehbuch.md) (neue Story; Online-Doc https://claude.ai/artifact/SxQbZmydvdG3gbYNE2GroP ist veraltet)

## Worum es geht

Pitch-Prototyp für Samsung × MediaMarkt im Stil eines GTA-artigen Heists. Der Spieler steuert mit seinem **eigenen Handy** (Taschenlampe + Joystick + ACTION) einen Einbruch in eine Neon-Villa in Miami auf dem TV: Handy des Collectors entsperren, geheimen Code stehlen, mit Rico flüchten. Auf der Flucht zeigt das Handy das Live-Video der Fluchtroute, dank Vertical Lock ruhig auch in scharfen Kurven. Am Extraction Point schickt Rico den Voucher als Anteil an der Beute als Bild in einen Chat im Look der Samsung-Nachrichten-App. Die Handy-Seite ist eine installierbare Web-App mit Push, damit Rico nach dem Spiel auf dem Handy bleibt.

Noch nichts ist verkauft. Der Prototyp muss **morgen (2026-11-20)** vorführbar sein. Er soll im Pitch überzeugen, nicht im Store laufen.

Der zweite Kern: Der Ablauf steht nicht mehr fest im Code. Im **Editor** werden Modelle und Videos hochgeladen und **Trigger-Zonen** mit Aktionsfolgen gebaut. So lassen sich Story und Videos ändern, ohne zu programmieren, z. B. sobald die KI-Videos aus dem Drehbuch fertig sind.

## Ziele

- Durchspielbar von Idle bis Voucher im Chat, mit dem Ablauf aus dem Drehbuch (siehe Beispiel unten).
- Editor: GLB, Videos, Bilder und Ton hochladen; GLBs platzieren; feste Video-Plätze belegen; Trigger-Zonen anlegen, platzieren, löschen und mit Aktionen füllen.
- Handy: Controller → nach dem Sieg Rico-Chat mit Chat-Historie, Fluchtvideo, Voucher-Bild zum Speichern.
- Web-App installierbar (Android + iPhone), Push-Erlaubnis nach dem Voucher, Push live vorführbar über einen Knopf im Admin.
- Vertical-Lock-Moment: Das ruhige Live-Video der Fluchtroute läuft auf dem Handy, gleichzeitig die wacklige Verfolgungsfahrt durch scharfe Kurven auf dem TV, synchron.

## Nicht-Ziele (Prototyp)

- Lärm, Aufwachen, Strafzeit, Familie/Collector-Auftritt: **fliegen raus**.
- Fold-Erkennung, Fold-Simulator, Aufklappen, `deviceMode: provided`: fliegen raus. Nur noch eigenes Handy.
- Voucher per Mail: UI fliegt raus (Code darf liegen bleiben, wird nicht mehr angezeigt). *(meine Entscheidung)*
- KI-Chat, live generierte Bilder, weitere Stories, echte Datenbank, Login.
- 4K-/Store-Rollout, Kiosk, Auto-Update-Feinschliff: bleiben wie sie sind, werden nicht weiterentwickelt.
- Fertige Villa-Modelle und KI-Videos: liefert das Team, der Prototyp läuft mit Platzhaltern.

## Anti-Ziele

- Santa-Repo oder Santa-Railway anfassen.
- Eine Sequenz, die hängen bleibt (Video lädt nicht, Handy getrennt) und das Spiel blockiert. Jede Aktion muss weiterlaufen, auch wenn ihr Medium fehlt.
- Push-Abfrage ohne Klick des Spielers.

## Ansätze

| Ansatz | Kurz | Entscheidung |
| --- | --- | --- |
| A · Santa umbauen | Koppeln, Taschenlampe, Editor, Video-Pipeline bleiben; Inhalt + Ablauf werden datengetrieben | **gewählt** |
| B · wie A ohne Web-App/Push | spart ~½ Tag, aber das Pitch-Argument „Rico bleibt auf dem Handy“ fehlt | verworfen |
| C · Klick-Demo ohne Spiel | am schnellsten, aber nichts zum Anfassen | verworfen |

Innerhalb von A hat der User entschieden: Zonen und Videos kommen aus dem Editor statt aus festem Code.

## Spielablauf

1. **Idle:** Video-Platz „Idle“ als Loop, QR-Code wie bisher.
2. **Start** auf dem Handy → Video-Platz „Intro“.
3. **Kalibrieren:** wie bisher (LIGHT ON).
4. **Tutorial:** Schritt 1 (umsehen) und 2 (gehen) wie bisher, Schritt 3 erklärt: „Walk up to glowing spots and press ACTION.“
5. **Spielen:** Laufen mit Taschenlampe. Zonen lösen Aktionen aus (siehe unten). Optionaler Countdown.
6. **Gewonnen** (Aktion in einer Zone) → Handy wird zum Rico-Chat, Voucher-Bild kommt an. TV zeigt `MISSION COMPLETE. Check your phone.` und geht nach `idleTimeoutSeconds` in Idle.
7. **Verloren:** nur wenn der Countdown aktiv ist und abläuft → Video-Platz „Verloren“, dann Idle.

Countdown: `totalSeconds = 0` schaltet ihn ab. Dann gibt es kein Verlieren. Während eine Aktionsfolge läuft, stehen Countdown und Laufen still.

## Editor

Bestehender Editor (`/editor`, three.js + TransformControls, Passwort = `ADMIN_PASSWORD`) wird erweitert.

### Dateien

- Upload per Datei-Auswahl oder Drag & Drop: `.glb`, `.mp4`, `.webm`, `.jpg`, `.png`, `.webp`, `.m4a`, `.mp3`.
- Uploads landen in `data/uploads/` (nicht in Git, auf Railway Volume `/app/data`). Ausgeliefert unter `/assets/<name>` wie die Dateien aus `assets/`; bei Namensgleichheit gewinnt der Upload. *(meine Entscheidung, damit Uploads einen Redeploy überleben)*
- Liste aller Dateien (aus `assets/` und Uploads) mit Typ und Größe; Uploads können gelöscht werden.
- Dateinamen werden bereinigt (nur `a-z0-9._-`, keine Pfade). Limit pro Datei: 300 MB. *(meine Entscheidung)*
- Upload nur mit Admin-Passwort.

### Modelle

- Jede GLB-Datei kann **mehrfach** in die Szene gesetzt werden (Instanzen statt „ein Eintrag pro Datei“ wie heute). Instanz: `{ id, file, pos, rotY, scale }`. Hinzufügen, platzieren, löschen.
- Bestehendes Layout wird beim Laden übernommen (heutige `models`-Einträge werden zu Instanzen).

### Video-Plätze

Feste Plätze mit Dateiauswahl aus der Liste: **Idle** (Loop), **Intro**, **Verloren**. Gespeichert im Layout (`videos: { idle, intro, lose }`).

### Trigger-Zonen

Ersetzen Geschenk-Markierungen, Geschenke und Kamin-Zone komplett. Beliebig viele. Eine Zone ist eine Box (`pos`, `size`), im Editor wie heute die Kamin-Zone sichtbar und mit dem Gizmo verschiebbar/skalierbar.

| Feld | Werte |
| --- | --- |
| `name` | frei, z. B. „Schreibtisch“ |
| `trigger` | `enter` · `leave` · `action` (ACTION-Knopf, während man in der Zone steht) |
| `hint` | Text, der angezeigt wird, solange man in der Zone steht und sie auslösbar ist (sinnvoll bei `action`) |
| `after` | Liste von Zonen-IDs, die vorher ausgelöst sein müssen (leer = sofort) |
| `once` | ja/nein |
| `glow` | ja/nein – leuchtender Marker am Boden, solange die Zone auslösbar ist |
| `actions` | Liste, wird nacheinander abgearbeitet |

„In der Zone“ = Kameraposition (x/z) innerhalb der Box-Grundfläche. Zielen ist nicht nötig.

### Aktionen

| Typ | Felder | Wartet bis |
| --- | --- | --- |
| `tvVideo` | `file` | Video zu Ende (oder Ladefehler) |
| `wait` | `seconds` | Zeit um |
| `phoneMessage` | `kind` (`text` · `image` · `video`), `file`, `text`, `tvVideoOnOpen` (optional) | Spieler hat die Nachricht geöffnet **und** ggf. beide Videos sind zu Ende; ohne Video/Bild: sofort weiter |
| `call` | `file` (Ton) | Spieler legt auf (Anruf-UI aus Santa) |
| `hint` | `text`, `seconds` | sofort weiter, Text bleibt `seconds` stehen |
| `win` | – | Ende: Spiel gewonnen |

Absender von Handy-Nachrichten ist immer Rico. Während `phoneMessage` zeigt das Handy den Chat; danach wieder den Controller (außer nach `win`).

**Synchron (Vertical-Lock-Moment):** Beim Öffnen einer Video-Nachricht mit `tvVideoOnOpen` startet das Handy sein Video und meldet den Start; der TV startet `tvVideoOnOpen` stumm und folgt dem Handy. **Das Handy ist der Taktgeber** (umgekehrt zum heutigen `av`, wo der TV führt): Es schickt alle ~0,5 s seine Position (`av` Handy → TV, in `hub.mjs` als Handy-Nachricht zulassen), der TV springt bei mehr als 0,3 s Abweichung nach. Ton und Bild des Fluchtvideos (inkl. Ricos Zurufe) kommen beide vom Handy und sind dort immer synchron. *(meine Entscheidung)*

**Robustheit:** Fehlt eine Datei, lädt ein Video nicht oder ist das Handy getrennt, wird die Aktion übersprungen und die nächste läuft. Für `phoneMessage` gilt ein Timeout von 60 s ohne Öffnen. *(meine Entscheidung)*

### Beispiel: das Drehbuch als Zonen

```
Zone „Schreibtisch“  trigger action · hint "Press ACTION – grab the phone!" · once · glow
  1 tvVideo       steal_code.mp4
  2 phoneMessage  text "Security's doing rounds. Back exit. Now!"
  3 hint          "Get to the back exit – Rico is waiting!" · 5

Zone „Hintertür“     trigger action · after [Schreibtisch] · hint "Press ACTION – get out!" · once · glow
  1 tvVideo       out_to_car.mp4
  2 phoneMessage  video escape_route.mp4 · text "Keep the camera on the road!" · tvVideoOnOpen getaway_chase.mp4
  3 tvVideo       extraction.mp4
  4 win
```

Diese zwei Zonen werden als Startlayout in `seed/layout.json` angelegt, mit Platzhalter-Videos (siehe unten).

## Handy

### Controller

Wie bisher (Joystick, Lampe, Kalibrieren), aber der KLICK-Knopf heißt **ACTION** und leuchtet, solange eine `action`-Zone auslösbar ist. Fold- und Geschenk-UI entfallen.

### Rico-Chat

Eigene Ansicht im Look von Samsung Messages (One UI, dunkel): Kopfzeile mit Ricos Bild und Name, eingehende Bubbles grau links, eigene blau rechts, kleine Zeitstempel. Reines HTML/CSS, keine echten Samsung-Assets.

- **Neue Nachricht:** Banner oben `Rico · New video` / `New image` + Vibration + Ton (`PhoneRinging.m4a` oder eigener). Antippen öffnet den Chat; Video/Bild erscheint als Vorschau, Antippen spielt bzw. öffnet im Vollbild.
- **Chat-Historie (Easter Egg):** ältere Nachrichten über den neuen, per Scrollen lesbar. Inhalt aus `seed/chat.json` (Text aus dem Drehbuch, Bilder als Dateinamen). Im Prototyp nicht im Editor pflegbar. *(meine Entscheidung)*
- **Voucher:** nach `win` schickt Rico das Bild aus der Einstellung `voucherImage` (Datei aus der Dateiliste) mit dem Text `voucherText`. Vollbild mit **Save** (Download des Bildes) und **Share** (Web Share API mit Datei, wo vorhanden). Hinweis für iPhone: Share → „Bild sichern“.
- Der Chat-Verlauf (Historie + empfangene Nachrichten + Voucher) bleibt nach dem Spiel auf dem Handy (localStorage) und ist über die Web-App wieder erreichbar.

### Web-App und Push

- `manifest.webmanifest` (Name „Rico“, Ricos Bild als Icon, `display: standalone`, `start_url: /rico`) und ein Service Worker.
- `/rico` = Chat-Ansicht ohne TV-Session. Zeigt den gespeicherten Verlauf aus localStorage und neue Push-Nachrichten.
- Nach dem Voucher schreibt Rico „Keep my number. I'll text you when there's a new job.“ mit zwei Knöpfen: `Add Rico to home screen` (Android: Installations-Dialog; iPhone: kurze Anleitung Teilen → Zum Home-Bildschirm) und `Notify me` (Push-Erlaubnis, nur auf Klick).
- Push über Web Push mit VAPID. Neue Abhängigkeit `web-push`. Schlüssel aus Env (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`); fehlen sie, erzeugt der Server beim Start welche und legt sie in `data/vapid.json` ab.
- Abos in `data/push.json` (Liste, Endpoint als Schlüssel, tote Endpoints werden beim Senden entfernt). *(ponytail: Datei reicht für den Pitch; DB erst bei echtem Betrieb)*
- **Admin:** Bereich „Push“ mit Anzahl der Abos, Feldern Text + Bild (Datei aus der Liste) und Knopf **Senden**. Die Push-Nachricht landet beim Antippen als Rico-Nachricht im Chat.
- iPhone: Push nur, wenn die Web-App installiert ist (iOS 16.4+). Android: auch ohne Installation.
- Web Push braucht HTTPS mit gültigem Zertifikat. Lokal mit selbstsigniertem Zertifikat ist Push daher nicht zuverlässig testbar; vorgeführt wird Push auf dem Railway-Deploy. *(Hinweis, keine Entscheidung)*

## Admin

Neu bzw. geändert: `totalSeconds` (0 = aus), `voucherImage`, `voucherText`, Push-Bereich. Entfernt aus der Oberfläche: Lärm-, Aufwach-, Fold-, Geschenk-, Mail- und Anruf-nach-Geschenken-Werte. Alte Werte in `data/settings.json` werden beim Laden ignoriert.

## Platzhalter für morgen

- Videos: Die Stills aus `Christof/` werden zu kurzen MP4s mit langsamem Zoom (ffmpeg), je 5–8 s: Idle, Intro, Code stehlen, Raus ins Auto, Fluchtroute (Hochformat), Verfolgungsfahrt, Extraction Point, Verloren. Sobald die KI-Videos da sind, tauscht sie das Team im Editor aus.
- Voucher-Bild: einfache Grafik `YOUR CUT` + Code, im Look der Stil-Bibel.
- Raum: der Santa-Raum (`Walls.glb`, `furniture.glb`), `Tree.glb` raus. Licht neon (Magenta/Türkis) statt warm. *(meine Entscheidung)*
- Texte auf TV und Handy: Englisch, aus dem Drehbuch.

## Technik

- Bleibt: Node-Server mit `ws`, Plain HTML/JS ohne Build, three.js, Session/Koppeln, Asset-Preload und -Cache, Versionsabgleich, Kiosk-Skripte.
- `game.js` (reiner Zustandsautomat) verliert Lärm/Warnung/Rettung/Geschenke/Anruf und bekommt Zonen-Zustand (ausgelöste Zonen, laufende Aktionsfolge, aktueller Schritt). Zonen-Auswertung (drin/draußen, betreten/verlassen, `after`, `once`) als reine Funktion, testbar.
- Neue Nachrichten TV ↔ Handy: `msg` (TV → Handy: Rico-Nachricht), `opened` / `ended` (Handy → TV), `chat`-Ansicht nach `win` statt `voucher`.
- Upload-Endpunkt streamt auf die Platte (kein Puffern im Speicher), prüft Passwort und Endung.
- Tests (`node:test`): Layout-Bereinigung (Zonen, Aktionen, Instanzen, Altlayout), Zonen-Logik, Aktionsfolge inkl. Überspringen bei Fehler, Upload-Dateinamen, Push-Abo-Liste. Szene, Chat-Look und Gefühl werden von Hand getestet.
- Lokal starten wie bisher (`.claude/launch.json`, Port 8444). Railway: eigener Service für GTA6, erst auf Ansage des Users.

## Dem Builder überlassen

- Gestaltung der Zonen- und Aktions-Formulare im Editor.
- Genaue Chat-Optik innerhalb „Samsung Messages, dunkel“.
- Wie der Hinweis-Text und der Glow-Marker auf dem TV aussehen.
- Reihenfolge der Umsetzung, solange morgen ein durchspielbarer Stand steht.
