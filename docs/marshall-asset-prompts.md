# Marshall Legends on Tour – Prompts für fehlende Assets

Stand 2026-11-29. Die Videos werden zuerst durch Standbilder ersetzt (Zoom-Effekt per ffmpeg, wie bei GTA6).
Prompts auf Englisch, weil die Tools damit besser arbeiten.

**Look für alle Bilder (gleich wie das Idle-Video):** Ego-Perspektive, Lederhandschuhe, luxuriöse Hotelsuite bei Nacht, Samt, Messing, warmes Lampenlicht, Skyline im Fenster, filmisch, Marshall-Schwarz mit Gold/Creme-Schrift.
Viele Bild- und Musik-Tools blocken echte Namen; dann die Beschreibung ohne Namen nehmen (steht in Klammern).

Bereits da: Idle-Video (`kling_…_845_0.mp4`), Suite-Modell (`interior_15…glb`), Track `Before_We_Take_It_All.mp3`, Klingelton `PhoneRinging.m4a`.

---

## Grafiken

### G1 · Missionsbild nach dem QR-Scan (ersetzt das Intro-Video) · 16:9, 1920×1080

> First-person POV from a rock star's hotel suite at night, the viewer's black leather gloved hands in the foreground. At the open double door of the suite stand three rock legends, waving goodbye and grinning, heading out to the hotel bar: a 1960s psychedelic guitar legend with afro, headband and colorful silk shirt (Jimi Hendrix), a hard-rock guitarist with black top hat, curly hair, sunglasses and leather jacket (Slash), a shirtless lean punk icon with long blond hair (Iggy Pop). Velvet sofas, brass lamps, whisky glasses, city skyline through the window. Warm cinematic light, film grain, photorealistic.

Optional zweites Bild als Missionskarte (Text setzen wir im Spiel, nicht im Bild):

> Close-up of a compact black Marshall-style Wi-Fi speaker with gold logo and three brass knobs on top, on a marble side table in a luxury hotel suite at night, soft orange glow, shallow depth of field, empty space on the left for text. Photorealistic product shot, 16:9.

### G2 · Videoanruf der drei Stars (Handy, Hochformat) · 9:16, 1080×1920

> Smartphone selfie video call frame, vertical. The three rock legends (afro guitarist with headband, top-hat guitarist with sunglasses, shirtless blond punk singer) squeeze into the frame in a long luxury hotel corridor, holding champagne bottles and drinks, laughing and shouting into the camera. Behind them the corridor is packed with around 300 excited fans, phone lights, confetti. Slightly wide-angle selfie distortion, warm hotel light, photorealistic.

### G3 · Endsequenz: Party des Jahrhunderts · 16:9, 1920×1080 (2–3 Bilder für eine Abfolge)

> a) First-person POV: the double door of a luxury hotel suite bursts open, the three rock legends storm in, arms raised, a wave of fans and confetti behind them. Motion blur, cinematic.
>
> b) Wide shot of the same hotel suite turned into a wild party: hundreds of fans dancing, the afro guitarist playing guitar on the velvet sofa, the top-hat guitarist on the table, the shirtless punk singer crowd-surfing. Small black Marshall speakers glowing orange in every room, all rooms visibly connected by the same light pulse. Confetti, warm and orange light, photorealistic.
>
> c) Close-up: the punk singer winks at the camera and holds a phone toward the viewer. Same party in the background, shallow depth of field.

### G4 · Voucher-Karte (kommt als Bild im Chat) · 4:5, 1080×1350

> Premium black gift card design, Marshall-style: black textured leather background, gold script logo area at the top (leave empty for the real logo), large cream text area in the middle (leave empty), small brass knob details in the corners, subtle orange glow at the edges. Flat graphic, no text, no people.

Text (Code, Betrag, „Thanks for starting the party“) setzen wir im Code, damit er editierbar bleibt.

### G5 · Profilbild für den Chat (Absender) · 1:1, 512×512

> Portrait avatar of a rock legend (pick one: afro guitarist with headband / top-hat guitarist / shirtless blond punk singer), backstage at night, warm light, looking into camera, slight smile, photorealistic, square crop, head and shoulders.

Alternativ ein Gruppenbild „Legends on Tour“ als Gruppenchat-Avatar.

### G6 · Cover für die Party-Playlist (Spotify-artige Ansicht) · 1:1, 1000×1000

> Album cover style artwork: three silhouettes of rock legends against a burning orange stage light, a small black Marshall speaker in the center, bold space at the bottom for the title. Grainy vintage rock poster look, black and orange.

Dazu 3–4 kleine Cover für die anderen Titel der Playlist, gleicher Look, je eine andere Farbe (blau, grün, pink).

### G7 · Die Box als 3D-Modell (GLB, für Meshy / Tripo / Rodin)

> Compact Wi-Fi home speaker, rectangular box with rounded edges, about 25 × 15 × 12 cm, black textured vinyl covering, black metal grille on the front, gold script logo on the grille, three small brass knobs on the top panel, Marshall amplifier style. Clean low-poly game asset, PBR textures, real-world scale.

### G8 · Raum-Requisiten pro Star (optional, GLB)

Das Suite-Modell ist modern und leer. Die vier Räume unterscheiden wir im Spiel über Licht- und Wellenfarbe. Wer mehr will, erzeugt pro Raum 2–3 Requisiten:

- Jimi: *psychedelic lava lamp; vintage white Stratocaster on a stand; colorful patterned floor cushion and tapestry*
- Slash: *black top hat on a guitar stand with a Les Paul; stack of guitar amps; whisky bottle and leather chair*
- Iggy: *torn punk poster wall panel; microphone stand with chain; graffiti-covered amp*
- Wohnzimmer: *large velvet sofa; vinyl record player on a sideboard*

---

## Sounds

Alle Raum-Tracks **ohne Gesang** (oder nur kurze Ausrufe) und **als nahtloser Loop**, 60–90 s. Absichtlich **verschiedene Tempi und Tonarten**, damit es im Übergang zwischen zwei Räumen hörbar beißt.
Musik-Tools (Suno, Udio, Stable Audio) erlauben meist keine Künstlernamen, darum Stil statt Name.

### S1 · Wohnzimmer = Sync-Song (alles synchronisiert auf diesen)

Vorschlag: `Before_We_Take_It_All.mp3` nehmen, der passt schon zur Seite. Sonst:

> Anthemic modern rock, 100 BPM, A major, big drums, crunchy guitar riff, uplifting, party energy, instrumental, seamless loop.

### S2 · Jimi-Zimmer

> Psychedelic blues rock jam, late 1960s, 72 BPM, E minor, wah-wah fuzz guitar, lazy groove, heavy reverb, hazy and stoned mood, instrumental, seamless loop.

### S3 · Slash-Zimmer

> 1980s hard rock, 124 BPM, D minor, Les Paul through a cranked amp, fast lead guitar licks, driving drums, sleazy Sunset Strip vibe, instrumental, seamless loop.

### S4 · Iggy-Zimmer

> Raw 1970s proto-punk, 152 BPM, F sharp, distorted primitive guitar riff, pounding drums, snotty energy, garage sound, instrumental, seamless loop.

### S5 · Party-Hit für die Playlist

Entweder wieder S1 (dann ist der Sync-Song auch der Party-Song), oder ein eigener:

> Stadium rock party anthem, 128 BPM, crowd chants "hey", huge drums, guitar hook, euphoric, 60 seconds with a clear ending.

### S6 · Effekte (ElevenLabs Sound Effects o. ä.)

- **Sync-Lock:** *short satisfying "lock-in" sound: rising whoosh into a punchy guitar power chord hit, 1.5 seconds.*
- **Kakophonie-Stör-Layer (optional):** *subtle radio static and phase warble, loopable, 10 seconds.*
- **Fans im Gang (Videoanruf):** *crowd of 300 excited fans in a hotel corridor, cheering and chanting, muffled behind a door, loopable 20 seconds.*
- **Tür auf + Partylärm (Endsequenz):** *heavy double door bursts open, crowd roar and rock music flood in, 4 seconds.*
- **Neue Nachricht:** vorhandenes `PhoneRinging.m4a` oder *short rock guitar notification sting, 1 second.*

### S7 · Sprachaufnahmen (ElevenLabs Voice Design; keine Stimmen echter Personen klonen)

Drei Stimmen: *warm laid-back 1960s American guitarist*, *raspy calm hard rocker*, *wild hoarse punk singer*.

- **Missionsbild (G1):**
  - Guitarist: „Tonight we party, man. We're getting drinks downstairs.“
  - Punk: „You stay here. Get all the speakers in sync before we're back!“
- **Videoanruf (G2):**
  - Hard rocker: „Hey! Look what we found at the bar.“
  - Punk: „Three hundred fans, baby! Start the party song and open the doors!“
- **Voucher:**
  - Punk: „Thanks for starting the party. Here's something from Marshall for you.“
