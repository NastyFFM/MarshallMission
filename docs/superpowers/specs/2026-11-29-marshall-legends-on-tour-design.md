# Marshall Legends on Tour – Design (Pitch-Prototyp)

Stand: 2026-11-29 · Basis: GTA6Mission `9f5f998` (geklont, eigenes Repo `NastyFFM/MarshallMission`) · Prompts für fehlende Assets: [../../marshall-asset-prompts.md](../../marshall-asset-prompts.md) · Briefing: `~/Documents/GitHub/Marshall/261127_1314h_Marshall_Swift_Briefing_Missionen.pptx`

## Worum es geht

Cheil pitcht Marshall am 8.12.2026 (auf Englisch) Retail-Aktivierungen für den neuen Multiroom-Lautsprecher. Dieses Spiel ist eine davon: Der Besucher steuert mit seinem eigenen Handy eine 3D-Suite auf dem Entry-Screen. Er ist mit Jimi Hendrix, Slash und Iggy Pop auf Tour. Die drei holen unten an der Bar Getränke, er soll die Suite für die Party vorbereiten: In jedem der vier Zimmer läuft auf einer Marshall-Box die Musik ihres Bewohners, dazwischen entsteht Kakophonie. Raum für Raum drückt er „Sync“, bis die ganze Suite den Wohnzimmer-Song spielt. Dann rufen die drei per Video an, mit 300 Fans im Gang, er startet auf dem Handy die Party-Playlist, die Tür geht auf, und einer der Stars schickt ihm einen Marshall-Voucher.

Das Spiel soll die zwei Dinge zeigen, die das Briefing verlangt, so dass man sie sofort versteht: **jeder Raum seine eigene Soundwelt** und **ein Song synchron überall**. Ein Swift steht immer für einen Raum, nie für ein Instrument.

Spieldauer laut Briefing 1–3 Minuten. Der Prototyp muss im Pitch überzeugen, nicht im Store laufen.

## Ziele

- Durchspielbar von Idle bis Voucher, mit Platzhalter-Bildern statt Videos.
- Hörbare und sichtbare Kakophonie zwischen den Zimmern, die mit jedem Sync verschwindet.
- Schallwellen als wachsende Kugeln aus jeder Box, je Track eine Farbe; wo sich nicht synchrone Wellen treffen, sieht es chaotisch aus.
- Boxen, Zimmer-Zonen und Ablauf bleiben im Editor änderbar (wie bei GTA6).

## Nicht-Ziele

- Echte Videos (kommen später, im Editor austauschbar), echte Musik mit Rechten, echte Stimmen der Stars.
- Multiplayer, Leaderboard, „Nach Gehör zum Sales-Tisch“ aus dem Briefing.
- Neues 3D-Modell mit vier echten Zimmern: Wir nehmen das gelieferte Modell und grenzen die Zimmer per Licht ab (Entscheidung User).
- Links-rechts-Ortung des Tons (HRTF). *(meine Entscheidung, siehe Ansätze)*
- Verlieren: Countdown ist aus (`totalSeconds = 0`), die Einstellung bleibt. *(meine Entscheidung; ein Verlieren-Bild gibt es nicht)*

## Anti-Ziele

- `GTA6Mission`, `SantaMission` oder deren Railway-Deploys anfassen.
- Ein Ablauf, der hängen bleibt (Datei fehlt, Handy weg, Ton gesperrt). Jede Aktion läuft weiter, auch ohne ihr Medium (wie bei GTA6).
- Ton, der nicht im Takt ist, nachdem ein Raum synchronisiert wurde. Der Sync-Moment ist der Kern; er muss sauber klingen.
- Kakophonie, die so unangenehm ist, dass Besucher weggehen. Sie soll stören, nicht wehtun.

## Ansätze

| Ansatz | Kurz | Entscheidung |
| --- | --- | --- |
| A · Auf GTA6 aufbauen | Zonen + Aktionen bleiben; neu: Boxen im Layout, Aktionen `sync` und `playlist`, Web-Audio-Mix auf dem TV, Wellen-Shader | **gewählt** |
| B · Ablauf fest im Code | schneller, aber Boxen und Zimmer nicht mehr im Editor verschiebbar | verworfen |
| C · Raumklang mit three.js `PositionalAudio` | realistischer (Ortung), aber Überblenden und Takt schwerer zu steuern | verworfen |

Den Bauweg hat der User mir überlassen; A ist meine Wahl.

## Spielablauf

1. **Idle:** `videos.idle` = Legends-on-Tour-Video (Kling, liegt in `MarshallAssets/`), stumm, im Loop, QR-Code in der Mitte wie bei GTA6. Dazu läuft `Before_We_Take_It_All.mp3` als Hintergrundmusik (bisheriger `BGM`-Mechanismus). *(meine Entscheidung, passt zur gh-page)*
2. **QR scannen, Start** → `videos.intro` = Missionsfilm (Platzhalter aus Bild G1 + Sprache S7): „Tonight we party … get all the speakers in sync.“
3. **Kalibrieren und Tutorial** wie bei GTA6, Schritt 3 heißt: „Walk into a room and press SYNC.“
4. **Mission 1 – Suite synchronisieren** (3D): Vier Zimmer, vier Boxen, vier Tracks, Kakophonie. In jedem Zimmer drückt der Spieler auf dem Handy **SYNC**. Die Box spielt ab dann im Takt den Wohnzimmer-Song, Licht und Wellen des Zimmers wechseln auf die Wohnzimmer-Farbe. Das Wohnzimmer selbst muss auch einmal synchronisiert werden (es „verbindet“ sich mit dem System, hörbar ändert sich dort nichts). TV zeigt `Rooms in sync 2/4`.
5. **Alle vier synchron** → „Objective complete“ → **Videoanruf** der drei (bestehende Video-Nachricht mit Annehmen/Auflegen; Platzhalter-Film aus G2 + Fans-Ton + Sprache).
6. **Mission 2 – Party-Playlist** (Handy): Eine Ansicht im Stil einer Musik-App zeigt die Playlist „Party of the Century“ mit Cover und Titelliste. Antippen von **Play** startet die Party.
7. **Endsequenz** (`tvVideo`, Platzhalter aus G3 a–c): Tür auf, Stars und Fans kommen rein. Der Voucher kommt wie bei GTA6 `VOUCHER_AT` Sekunden in diesen Film aufs Handy: Nachricht eines Stars „Thanks for starting the party. Here's something from Marshall for you.“ + Voucher-Karte.
8. **Gewonnen:** TV `PARTY STARTED. Check your phone.`, nach `idleTimeoutSeconds` zurück in Idle.

## Die Suite

- Modell: `MarshallAssets/interior_15__minimalist_panoramic_viem (1).glb` (30 MB) wird nach `assets/3dModels/suite.glb` kopiert und eingecheckt. Ersetzt den „modern living room“ im Startlayout.
- Das Modell ist ein offenes, modernes Glashaus: im Erdgeschoss ein langer Raum mit Bartresen, ein Essbereich links und ein dunkler Bereich mit Sofa vorne; dazu Obergeschoss, Terrasse, Pool, Felsen und eine große Himmelskugel. Die vier Zimmer (Wohnzimmer, Jimi, Slash, Iggy) werden im Editor als Bereiche darin festgelegt. Welcher Bereich wem gehört, entscheidet das Team im Editor.
- **Zimmer per Licht:** Jede Box hat ein farbiges Raumlicht (PointLight mit großer Reichweite) in der Farbe ihres Tracks, das ihren Bereich einfärbt. Nach dem Sync wechselt es weich auf die Wohnzimmer-Farbe. Grundlicht der Szene so hoch, dass man ohne Taschenlampe sieht; die Taschenlampe bleibt als Bedienelement.
- `spawn` und `bounds` neu im Editor setzen (Begehbarer Bereich = Erdgeschoss).
- Optionale Requisiten pro Star (G8) setzt das Team im Editor als Modell-Instanzen.

## Boxen (neu im Layout)

```
speakers: [{ id, name, pos:[x,y,z], color:'#rrggbb', track:'audio/jimi.mp3', radius: 6, home: false }]
```

| Feld | Bedeutung |
| --- | --- |
| `name` | „Jimi“, „Wohnzimmer“ … (Anzeige im Editor und im HUD) |
| `pos` | Position der Box; dort steht das Box-Modell (`speakerModel` in den Einstellungen, Platzhalter: schwarzer Quader mit goldenem Rand) |
| `color` | Farbe von Wellen und Raumlicht |
| `track` | Loop-Datei (mp3/m4a) aus der Dateiliste |
| `radius` | Reichweite in Metern: bis `radius/2` volle Lautstärke, bis `radius` ausgeblendet |
| `home` | genau eine Box ist das Wohnzimmer; ihr Track ist der Sync-Song |

- Im Editor wie Modelle/Zonen: hinzufügen, mit dem Gizmo verschieben, Felder bearbeiten, löschen. Reichweite als Drahtkugel sichtbar.
- Sanitizing in `server/layout.mjs` wie bei Zonen (max. 8 Boxen, Farbe als Hex geprüft, genau eine `home`, sonst die erste).

## Ton (TV, Web Audio)

- Ein `AudioContext`. Alle Box-Tracks werden beim Laden der Szene dekodiert und beim Spielstart **zum selben Zeitpunkt `t0`** als Loop gestartet. Jede Box hat zwei Quellen: ihren eigenen Track und den Home-Track, beide ab `t0`, jeweils mit eigenem Gain.
- Lautstärke je Box = Abstand Spieler ↔ Box: 1 bis `radius/2`, dann weich auf 0 bei `radius` (z. B. Kosinus). Gesamtsumme begrenzt (Kompressor/Limiter), damit es nicht übersteuert.
- **Sync:** Eigener Track blendet in ~1,5 s aus, Home-Track blendet ein. Weil beide ab `t0` laufen, ist die Box sofort im Takt des Wohnzimmers. Dazu der Sync-Sound (S6).
- Zwischen zwei nicht synchronen Boxen sind beide Gains > 0 → Kakophonie. Sind beide synchron, spielen beide denselben Song im selben Takt → klingt wie ein Song.
- Tracks unterschiedlich lang: jeder loopt für sich. Der Home-Track liegt in allen Boxen gleich, darum bleibt der synchrone Zustand im Takt.
- Während Filmen, Videoanruf und Playlist wird der Mix weich leiser (wie heute die Hintergrundmusik), danach wieder auf.
- In der Endsequenz verstummt der Mix; der Film trägt den Ton.
- **Ton aufs Handy (Admin „Ton-Ausgabe“ = phone, Entscheidung User: der Mix muss auch dort laufen):** Dann ist der TV stumm und das Handy baut denselben Web-Audio-Graphen. Das Mischen bleibt auf dem TV: Er schickt ~10× pro Sekunde `mix { gains: { <boxId>: [own, home] } }` (nur bei Änderung), das Handy setzt die Gains geglättet (`setTargetAtTime`). Das Handy startet alle Quellen mit seinem eigenen `t0`; da nur das Handy spielt, müssen die Uhren von TV und Handy nicht übereinstimmen. Den Sync-Sound spielt das Handy beim `sync`. Die Tracks lädt das Handy über die bestehende Preload-Liste vor; den `AudioContext` entsperrt der Start-Tipp des Spielers. Fallen Nachrichten aus, hält das Handy die letzten Gains. Testbar als reine Funktion: Gains aus Position + Sync-Stand (gleiche Funktion auf beiden Seiten).
- Die bisherige Hintergrundmusik im 3D-Raum entfällt; der Box-Mix ersetzt sie. Im Idle bleibt sie (Home-Track). *(meine Entscheidung)*
- Browser-Sperre: Der `AudioContext` wird mit derselben Klick-Freigabe wie die Videos entsperrt (Kiosk: ohne Klick). Ist er gesperrt, läuft das Spiel stumm weiter.

## Schallwellen (TV, three.js)

- Pro Box ein Satz von 5–6 transparenten Kugelschalen (Instanzen), die von der Box aus wachsen (Radius 0 → `radius`), dabei ausblenden und neu starten. Takt der Wellen: fest je Track (z. B. BPM aus einem Feld `bpm`, Standard 100) *(meine Entscheidung: kein Beat-Tracking)*.
- Shader (Fresnel-Rand, additiv, Farbe der Box). Synchrone Boxen haben dieselbe Farbe und denselben Takt → Wellen laufen gleichmäßig.
- **Chaos-Effekt:** Der Shader kennt Position und aktuelle Wellenradien der anderen Boxen. Wo eine Schale innerhalb der Wellen einer **nicht synchronen** anderen Box liegt, wird sie verzerrt (Rauschen auf der Normalen), flackert und mischt beide Farben mit Störstreifen. Sind beide synchron, entfällt das.
- Leistung: Ziel 60 fps mit 4 Boxen auf einem normalen Laptop (Pitch-Rechner unbekannt). Kugeln mit wenig Segmenten, keine Schatten. Das Suite-Modell wird einmal verkleinert (Texturen auf max. 2048 px, `gltf-transform` per `npx`, nicht als Abhängigkeit), die Himmelskugel bleibt. *(meine Entscheidung)*

## Zonen und Aktionen

Bleiben wie bei GTA6. Neue Aktionstypen:

| Typ | Felder | Wartet bis |
| --- | --- | --- |
| `sync` | `speaker` (Box-ID) | Überblendung fertig (~1,5 s) |
| `playlist` | `title`, `cover`, `tracks` (Liste Titel/Künstler, nur Anzeige) | Spieler tippt Play; Timeout 60 s → weiter |

Der ACTION-Knopf auf dem Handy heißt **SYNC** (Text in den Einstellungen: `actionLabel`, Standard „SYNC“). Er leuchtet wie heute, solange eine `action`-Zone auslösbar ist.

### Startlayout (`seed/layout.json`)

```
Zone „Wohnzimmer“ trigger action · hint "Press SYNC – connect the living room" · once · glow
  1 sync  living
Zone „Jimi“       trigger action · hint "Press SYNC – bring Jimi's room in sync" · once · glow
  1 sync  jimi
Zone „Slash“      … 1 sync slash
Zone „Iggy“       … 1 sync iggy
Zone „Alle“       trigger enter · after [Wohnzimmer, Jimi, Slash, Iggy] · once · glow aus · Größe = ganze Suite
  1 done          "Suite in sync" · "Every room plays the same song." · 3
  2 phoneMessage  video videocall.mp4 · "We brought some friends 🤘 Start the party song and open the door!"
  3 playlist      "Party of the Century" · cover party.jpg
  4 tvVideo       end.mp4
  5 win
```

Reihenfolge der Zimmer ist frei (kein `after` zwischen den Zimmern).

**Änderung 2026-11-30 (User):** Für den Pitch müssen nur zwei Bereiche synchronisiert werden, die beiden rechts vom Startpunkt: Wohnzimmer (`living`) und Iggy (`iggy`). Jimi und Slash sind aus dem Startlayout entfernt; im Editor lassen sie sich wieder anlegen.

## Handy

- **Controller** wie GTA6, Knopf SYNC statt ACTION. Fortschritt `2/4 rooms in sync` oben.
- **Chat statt Rico:** Absender ist der Gruppenchat „Legends on Tour“ (Name + Avatar G5 aus Einstellungen `chatName`, `chatAvatar`; ersetzt die festen „Rico“-Texte in `control.html`/`control.js`, Manifest, `/rico`). Chat-Historie (`seed/chat.json`) neu: ein paar Tour-Nachrichten der drei. Route `/rico` bleibt technisch, heißt aber nach außen „Legends on Tour“.
- **Videoanruf:** bestehende Video-Nachricht (Annehmen, Laufzeit, Stumm, Auflegen). Den Badge „Samsung Horizontal Lock“ entfernen.
- **Playlist-Ansicht (neu):** dunkel, Cover groß, Titel, Liste von 4–5 Titeln, runder Play-Knopf in Marshall-Orange. Kein Spotify-Logo, keine Spotify-Farben. Play → `btn playlist` an den TV, Ansicht zeigt kurz „Now playing in every room“ und geht zum Controller/Chat zurück.
- **Voucher:** Karte mit Bild aus `voucherImage` (G4), Text `voucherText`, persönlichem Code wie heute, Knopf „Redeem on marshall.com ›“ (`SHOP` als Einstellung `shopUrl`, Standard `https://www.marshall.com/`). Titel „YOUR CUT“ → „FROM THE LEGENDS“.
- Push/Web-App bleiben technisch drin, Texte angepasst („Add Legends on Tour to home screen“).

## Admin und Einstellungen

Neu: `actionLabel`, `chatName`, `chatAvatar`, `shopUrl`, `speakerModel`, `mixVolume`. Geändert: `totalSeconds` Standard 0, `voucherCode` Standard `MARSHALL-DEMO`, `voucherText`. `ricoAvatar` wird zu `chatAvatar` (alter Wert wird übernommen).

## Branding

- Alle Texte Englisch. Marshall-Look: Schwarz, Creme/Gold, Akzent Orange `#FF7300` (aus den Cheil-Seiten). Keine Samsung-Texte mehr (`Samsung Messages`-Look des Chats wird neutral dunkel).
- `package.json` `name` → `marshall-legends-on-tour`, README-Kopf neu.
- Produktname im Spiel: „Marshall Swift“ wie im Briefing (User sagte einmal „Drift“). Er steht nur in Texten und Einstellungen, nicht in Bildern oder Sprachaufnahmen, damit ein Wechsel nichts neu erzeugen muss. *(meine Entscheidung)*

## Platzhalter

- Videos aus Standbildern (ffmpeg, langsamer Zoom, 5–10 s, Ton aus S6/S7 darunter): Intro (G1), Videoanruf (G2, Hochformat), Ende (G3 a–c). Bis die Bilder da sind: schwarze Tafeln mit Text.
- Raum-Tracks S1–S4: bis sie da sind, vier kurze generierte Loops (ffmpeg-Sinus-/Rauschmuster in verschiedenen Tempi), damit Mix und Sync testbar sind. `Before_We_Take_It_All.mp3` als Home-Track ab sofort.
- Box-Modell: einfacher Quader bis G7 kommt.

## Technik

- Bleibt: Node + `ws`, Plain HTML/JS ohne Build, three.js 0.160, Session/Koppeln, Asset-Preload, Editor, Admin, Kiosk-Skripte, Tests mit `node:test`.
- Neue reine Module, testbar: Lautstärke-Kurve (`gainAt(dist, radius)`), Sync-Zustand der Boxen, Layout-Bereinigung der Boxen und der neuen Aktionen.
- Neue Nachrichten: `playlist` (TV → Handy, Felder der Aktion), `btn playlist` (Handy → TV), `state` bekommt `synced`/`total`; `mix` (TV → Handy, nur bei Ton aufs Handy).
- `MarshallAssets/` selbst wird nicht eingecheckt (`.gitignore`), nur die kopierten Dateien unter `assets/`.
- Lokal wie bisher (`.claude/launch.json`, Port 8444). Railway-Service erst auf Ansage des Users. Push erst nach Gerätetest des Users.

## Dem Builder überlassen

- Genaue Wellen-Optik und Shader-Details innerhalb „Kugeln, Chaos bei Überlagerung“.
- Formulare für Boxen im Editor.
- Gestaltung der Playlist-Ansicht und des HUD.
- Reihenfolge der Umsetzung.

**Änderung 2026-12-01 (User):** Nach dem Anruf startet der Spieler die Playlist; ab „Play“ läuft der Party-Song (`audio/party.mp3`) in der ganzen Suite, die Raum-Songs gehen aus. Neuer Zwischenschritt: Das TV schickt den Spieler zur Tür (`done` + `hint`), die Zone `z_door` (Durchgang links vom Start, nach `z_alle`) leuchtet, der Aktions-Button heißt dort „OPEN“ (neues Zonenfeld `label`). OPEN startet den Party-Film (stumm, der Song läuft weiter) und den Gewinn.
