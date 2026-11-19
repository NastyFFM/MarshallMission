# GTA6 Mission – Drehbuch

2026-11-19 · Chris Pohl

## Überblick

Der Spieler und sein Partner Rico sollen einen streng geheimen Code vom Handy des Collectors ablesen. Das Privacy Display macht das unmöglich, also bricht der Spieler ein, entsperrt das Handy und stiehlt den Code. Auf der Flucht hält Vertical Lock das Video der Fluchtroute auf dem Handy ruhig, auch in scharfen Kurven. Am Extraction Point gibt es den Anteil an der Beute: Rico schickt den Voucher als Bild in den Chat, und der Spieler speichert ihn auf seinem Handy. Der Code ist die Beute im Spiel, der Voucher die echte Belohnung. Das Spiel läuft auf jedem Smartphone, ein Foldable ist nicht nötig. Claim: **PLAY. STEAL. SCORE.**

**Mission-Text (Start-Screen, Store-Material):**

```
Mission: The Samsung Heist – Steal the Secret Code!
Your plan: Spy on your target’s phone to grab a top-secret code. There’s just one catch—thanks to the new Samsung Privacy Display, all you see from a distance is a pitch-black screen. Time for a real heist! Sneak into the house, unlock the phone, and steal the code. During your high-speed getaway, Samsung’s Vertical Lock technology keeps the video feed showing your escape route rock-steady and crystal clear, even through sharp turns. Make it to the extraction point, and you’ll get your cut of the heist: a voucher worth real money!
```

Der Ablauf bleibt der des Santa-Spiels, mit neuen Video-Sequenzen mitten im Spiel. Statt auf Ziele zu zeigen und KLICK zu drücken, reicht es jetzt, nah genug heranzugehen und den Action-Button zu drücken.

1. **Idle (Video 1):** Die Villa bei Nacht mit QR-Code als Loop.
2. **Intro (Video 2):** Rico holt den Spieler ab. Durchs Fernglas soll er den geheimen Code vom Handy des Collectors lesen, aber der Bildschirm ist von der Seite schwarz. Plan B: Einbruch. Rico steht Schmiere und verrät den Entsperrcode, den ein Spitzel beschafft hat.
3. **Kalibrieren und Tutorial:** Taschenlampe an, wie bisher.
4. **Gameplay Teil 1:** durchs dunkle Haus zum Schreibtisch, auf dem das Handy liegt. Nah genug dran: `Press ACTION`.
5. **Code stehlen (Video 3):** Handy nehmen, Entsperrcode eingeben, der geheime Code erscheint und wird gestohlen, Handy zurücklegen.
6. **Ricos Nachricht:** Auf dem Handy kommt eine Textnachricht von Rico: „Security’s doing rounds. Back exit. Now!“
7. **Gameplay Teil 2:** zur Hintertür. Nah genug dran: `Press ACTION`.
8. **Raus (Video 4):** durch die Hintertür, ins Auto, Vollgas.
9. **Flucht mit Vertical Lock (Video 5):** Auf dem Handy läuft das Live-Video der Fluchtroute, absolut ruhig und klar. Gleichzeitig zeigt der TV von außen, wie das Auto mit wackliger Kamera durch scharfe Kurven driftet.
10. **Extraction Point (Video 6):** Ankunft, High Five. Rico tippt aufs Dashboard und schickt den Voucher.
11. **Bildnachricht:** Auf dem Handy erscheint „New image from Rico“ im Look des Samsung-Chats. Antippen öffnet die Voucher-Grafik, die der Spieler speichern kann.
12. **Verloren (Video 7):** wenn der Spieler entdeckt wird oder die Zeit abläuft.

| Nr. | Video | Wo | Format | Länge |
| --- | --- | --- | --- | --- |
| 1 | IdleLoop | TV | 16:9, 4K | 15–20 s, Loop |
| 2 | Intro: Abholen und Fernglas | TV | 16:9, 4K | 35–45 s |
| 3 | Code stehlen | TV | 16:9, 4K | 10–12 s |
| 4 | Raus und ins Auto | TV | 16:9, 4K | 8–10 s |
| 5a | Live-Video der Fluchtroute | Handy | Hochformat | 10–12 s |
| 5b | Flucht durch scharfe Kurven | TV, gleichzeitig mit 5a | 16:9, 4K | 10–12 s |
| 6 | Extraction Point und Voucher | TV | 16:9, 4K | 10–12 s |
| 7 | Verloren | TV | 16:9, 4K | 5–8 s |

Texte auf dem Bildschirm und Dialoge sind auf Englisch, die Prompts für die Video-KI ebenfalls. Regieanweisungen stehen auf Deutsch.

## Look & Stil-Bibel

Alle Clips teilen einen Look: Miami bei Nacht, nasser Asphalt, Neon in Pink und Türkis, dazu kinoreifer Realismus wie bei einem modernen Open-World-Spiel. Den folgenden Block setzt ihr vor jeden Prompt, damit die Clips zusammenpassen.

```
STYLE: cinematic photoreal video game cutscene, Miami at night, wet reflective ground after rain, neon magenta and teal accent lighting, palm trees, deep shadows, anamorphic lens, shallow depth of field, subtle film grain, 24 fps, slow deliberate camera moves, no on-screen logos or brand names, no text unless specified.
```

- **Farben:** Schwarzblau als Grundton, Neon-Magenta (#FF2BD6) und Türkis (#22E6E0) als Akzente, Alarmrot (#FF2B2B) nur für Gefahr und den QR-Code.
- **Licht:** wenige, harte Lichtquellen: Neonleisten, Pool-Licht, Taschenlampenkegel. Gesichter halb im Schatten.
- **Kamera:** langsame Dollyfahrten und Push-ins, Ego-Perspektive mit Handschuhen für alles, was der Spieler selbst tut, Fernglas-POV fürs Briefing.
- **HUD (wird in der Postproduktion eingesetzt, nicht von der KI):** Fernglas-Maske mit Kompassleiste, oben links `STATUS: ONLINE` / `SYS_ID: 080-AGENT`, Untertitel in einer türkisen Box mit Eckwinkeln, Schrift Rajdhani oder Saira Condensed in Versalien.
- **Ton:** dumpfer Synth-Bass, Regen, entfernter Party-Beat aus der Villa. Sprecher ruhig und tief, mit Funk- bzw. Telefon-Filter.
- **Nicht verwenden:** echte Marken- oder Spielnamen, Logos, Waffen, Blut, Polizei-Abzeichen. Die Modelle blocken sonst häufig, und die Rechte wären ungeklärt.

**Spielname im Prompt?** Nein. Die meisten Video-KIs blocken Prompts mit geschützten Spielnamen oder liefern dann schwächere Ergebnisse, und ohne Lizenz wäre es auch rechtlich heikel. Den Look erreicht ihr zuverlässiger mit dem STYLE-Block oben und den Beispiel-Stills als Referenzbild bzw. Style-Referenz im Tool. Ist eine Lizenz da, nutzt offizielles Material als Referenzbild, nicht den Namen im Text.

## Figuren

Drei Figuren reichen. Ihre Beschreibung kommt wortgleich in jeden Prompt, in dem sie auftauchen. Am besten erzeugt ihr pro Figur zuerst ein Referenzbild und gebt es der KI als Bild-Input mit.

| Figur | Rolle | Prompt-Beschreibung |
| --- | --- | --- |
| Der Agent (Spieler) | Nie im Gesicht zu sehen, immer Ego-Perspektive. Spricht nie, nur Rico und der Collector haben Text | `first-person view, hands in worn dark grey leather tactical gloves, black hoodie sleeves` |
| Rico | Partner und Fahrer, holt den Spieler ab, steht Schmiere, fährt die Flucht, schickt den Voucher | `man in his late 20s, dark short hair, black face mask he can pull down, black hoodie, black gloves, confident grin` |
| Der Collector | Besitzt das Handy mit dem geheimen Code, wacht bei zu viel Lärm auf | `man in his late 50s, short grey beard, slicked-back grey hair, black silk robe with gold paisley embroidery` |

In den Prompts steht in eckigen Klammern ein Platzhalter für die Beschreibung aus dieser Tabelle, z. B. `[RICO]`.

## Video 1 · IdleLoop (15–20 s, Loop)

Der Loop läuft im Laden, solange niemand spielt, und soll Passanten anlocken. Das Spiel blendet ihn in sich selbst über, deshalb sollten Anfang und Ende ähnlich aussehen. QR-Code und Texte legt das Spiel darüber, sie gehören nicht ins Video.

| Shot | Dauer | Bild & Regie | Text-Overlay |
| --- | --- | --- | --- |
| 1.1 | 8 s | Totale: moderne weiße Villa mit Neonleisten, zwei Sportwagen in der nassen Einfahrt. Sehr langsamer Dolly nach vorn, Regen, Pfützen spiegeln das Neon. | `LOCATION: Miami Suburbs – Ocean Drive` / `OBJECTIVE: Infiltration & Data Heist` |
| 1.2 | 7 s | Seitlich vom Pool: die Villa von hinten, Palme im Vordergrund, Licht vom Pool flackert auf der Fassade. Langsamer Schwenk nach rechts. | `SCAN TO START. PLAY. STEAL. ``SCORE``.` beim QR-Code |

**Prompt 1.1**

```
[STYLE] Wide establishing shot of a modern white two-story luxury villa at night, glowing magenta and teal neon light strips along the roof edges and doorways, two dark sports cars parked on a wet driveway reflecting the neon, palm trees, light rain, very slow dolly forward, no people, empty and quiet.
```

**Prompt 1.2**

```
[STYLE] Night shot from the side of a turquoise-lit swimming pool behind the same modern villa, a tall palm tree in the foreground, pool light rippling on the white facade, magenta neon on the balconies, city skyline glowing in the distance, very slow pan to the right, calm and seamless for looping.
```

**Ton:** Regen, tiefer Synth-Drone, ganz leiser Party-Bass aus dem Haus. Ohne Sprecher.

## Video 2 · Intro: Abholen und Fernglas (35–45 s)

Nach START holt Rico den Spieler ab. Eigentlich sollen sie nur durchs Fernglas einen Code vom Handy des Collectors ablesen, doch das Privacy Display zeigt von der Seite nur Schwarz. Rico wechselt zu Plan B. Das Video endet im dunklen Flur der Villa, von dort übernimmt die 3D-Szene mit dem Kalibrieren.

| Shot | Dauer | Bild & Regie | Dialog (Rico) | Text-Overlay |
| --- | --- | --- | --- | --- |
| 2.1 | 5 s | Ego-Perspektive am Straßenrand im Regen. Ein dunkler Sportwagen rollt heran, das Seitenfenster fährt runter, Rico grinst. | „Get in. Easy job tonight.“ | – |
| 2.2 | 6 s | Beifahrersicht während der Fahrt: Rico am Steuer, Neon zieht vorbei. Er reicht dem Spieler ein Fernglas. | „The Collector keeps a top-secret code on his phone. We just read it off the screen. No one goes inside.“ | – |
| 2.3 | 5 s | Fernglas-POV aus dem Gebüsch: die Villa, Party am Pool. Leichtes Wackeln wie aus der Hand. | – | Fernglas-HUD, `MISSION: THE SAMSUNG HEIST` / `STEAL THE SECRET CODE!` |
| 2.4 | 6 s | Das Fernglas zoomt ins Fenster im 1. Stock: Der Collector schaut auf sein Handy, aus diesem Winkel ist der Bildschirm komplett schwarz. | „What? I can’t see a thing!“ | Zielrahmen am Handy: `ENCRYPTION DETECTED: PRIVACY DISPLAY ACTIVE` |
| 2.5 | 7 s | Zurück im Auto: Rico flucht leise, dann schaut er den Spieler ernst an. | „Privacy Display. Damn. Plan B: you go in, I keep watch. Our snitch got his unlock code: [CODE]. The phone’s on his desk.“ | `UNLOCK CODE: [CODE]` |
| 2.6 | 5 s | Fernglas-Totale auf die Villa, der Collector legt das Handy auf den Schreibtisch und geht. Langsamer Zoom-out. | „Move fast. But don’t make a sound.“ | `MISSION STARTS NOW.` („NOW“ in Rot), darunter `GOOD LUCK, AGENT.` |
| 2.7 | 5 s | Ego-Perspektive: Handschuh-Hände, langer dunkler Betonflur mit Lichtfugen. Langsam vorwärts, das Licht dimmt fast auf Schwarz ab. | – | – (danach Kalibrier-Screen im Spiel) |

**Prompt 2.1**

```
[STYLE] First-person view standing at a wet curb at night in light rain, a dark sports car rolls up and stops right in front of the camera, the passenger window slides down revealing [RICO] in the driver seat grinning and nodding to get in, neon reflections on the car body.
```

**Prompt 2.2**

```
[STYLE] Passenger seat point of view inside a sports car driving at night, [RICO] at the wheel talking casually, he hands a pair of binoculars toward the camera, neon signs and palm trees streaming past the rainy windows, purple ambient interior light.
```

**Prompt 2.3**

```
[STYLE] Handheld point of view through binoculars from dark bushes, looking at a modern luxury villa at night with a pool party, guests silhouetted by turquoise pool light, magenta neon interiors, slight handheld sway, black circular binocular vignette.
```

**Prompt 2.4**

```
[STYLE] Point of view through binoculars, slow zoom into a lit upper-floor window, a wood-panelled study with bookshelves and a warm desk lamp, [THE COLLECTOR] standing in profile looking at a smartphone whose screen appears completely black from this side angle, black circular binocular vignette.
```

**Prompt 2.5**

```
[STYLE] Passenger seat point of view inside a parked sports car at night, [RICO] lowers a pair of binoculars, frustrated, then turns to the camera with a serious look and talks urgently, rain on the windshield, villa lights blurred in the background.
```

**Prompt 2.6**

```
[STYLE] Point of view through binoculars, [THE COLLECTOR] in a lit study puts his smartphone down on a large wooden desk and walks out of the room, the light stays on, then slow zoom out to the whole villa at night, black circular binocular vignette.
```

**Prompt 2.7**

```
[STYLE] First-person view, [THE AGENT] gloved hands raised slightly in front, slowly walking down a long minimalist concrete corridor with warm LED light strips along the floor and ceiling edges, glass door at the end showing a neon city skyline, the lights slowly fade until it is almost completely dark.
```

## Gameplay Teil 1 · Zum Schreibtisch

Der Spieler schleicht mit der Taschenlampe durchs Haus und sucht das Arbeitszimmer. Kommt er nah genug an den Schreibtisch, erscheint der Hinweis für den Action-Button. Zielen ist nicht nötig. Lärm, Aufwachen und Countdown bleiben wie im Santa-Spiel.

| Moment | TV-Overlay | Handy |
| --- | --- | --- |
| Gekoppelt, wartet | `SCAN TO START. PLAY. STEAL. ``SCORE``.` | `START` |
| Kalibrieren | `Point your phone at the cross and switch on the flashlight.` | `LIGHT ON` |
| Tutorial 1 | `Aim at the edge of the screen to look around.` | Joystick, Lampe, `ACTION` |
| Tutorial 2 | `Push the stick forward to move.` | – |
| Spiel läuft | Countdown, Lärmanzeige `NOISE: LOW → HIGH`, `Find the Collector’s phone. Stay quiet.` | – |
| Nah am Schreibtisch | `Press ACTION – grab the phone!` | `ACTION` leuchtet |
| Zu laut | `Someone’s awake! Freeze – light off!` | `LIGHT OFF!` blinkt |
| Gerettet | Der Collector im Morgenmantel: `Hello? … Must have been the cat.` | – |

**3D-Szene:** Die Villa braucht innen eigene Modelle statt Wohnzimmer, Baum und Kamin: eine Lounge mit Neonlicht, ein Arbeitszimmer mit großem Holzschreibtisch und dem Handy darauf, später die Hintertür als Ausgang. Das Handy leuchtet leicht, damit der Spieler es findet.

## Video 3 · Code stehlen (10–12 s)

Nach ACTION am Schreibtisch pausiert das Spiel und das Video läuft. Der Spieler nimmt das Handy, gibt den Entsperrcode des Spitzels ein, sieht den geheimen Code, stiehlt ihn und legt das Handy zurück. Danach kommt Ricos Nachricht, und das Spiel geht mit Teil 2 weiter.

| Shot | Dauer | Bild & Regie | Text / Ton |
| --- | --- | --- | --- |
| 3.1 | 3 s | Ego-Perspektive im dunklen Arbeitszimmer, Taschenlampenkegel auf dem Schreibtisch. Die Handschuh-Hand greift das Handy. | leises Rascheln, Herzschlag-Bass |
| 3.2 | 4 s | Nahaufnahme: Das Handy in beiden Händen, ein Daumen tippt den Code ins Tastenfeld. Display von vorn gut lesbar. | Tastentöne; Display: `[CODE]` → `UNLOCKED` |
| 3.3 | 3 s | Auf dem Display erscheint der geheime Code, türkis leuchtend. Kurzer Push-in. | Display: `TOP SECRET` + Code; TV-Overlay `SECRET CODE STOLEN` |
| 3.4 | 2 s | Die Hand legt das Handy exakt zurück an seinen Platz. | – |

**Prompt 3.1–3.4 (eine Einstellung)**

```
[STYLE] First-person view in a dark wood-panelled study lit only by a flashlight beam, [THE AGENT] gloved hand picks up a smartphone from a large wooden desk, brings it close with both hands, thumb taps on the screen, the screen glows brighter, then the hand places the phone back exactly where it was, tense and quiet, the phone screen is a plain bright green screen for compositing.
```

**Hinweis:** Video-KIs schreiben Ziffern und Texte auf Displays unzuverlässig. Lasst den Bildschirm deshalb als Greenscreen erzeugen und setzt Tastenfeld und geheimen Code in der Postproduktion ein. Der Code ist nur Beute im Spiel und hat keinen echten Wert, der Voucher kommt erst am Extraction Point.

## Gameplay Teil 2 · Zur Hintertür

Direkt nach Video 3 vibriert das Handy, im Chat steht eine Textnachricht von Rico: „Security’s doing rounds. Back exit. Now!“ Der Spieler hat den Code und muss schnell und leise zur Hintertür. Wie am Schreibtisch reicht es, nah heranzukommen und ACTION zu drücken.

| Moment | TV-Overlay | Handy |
| --- | --- | --- |
| Spiel läuft weiter | `Get to the back exit – Rico is waiting!` | Ricos Nachricht im Chat, dann wieder Controller |
| Nah an der Tür | `Press ACTION – get out!` | `ACTION` leuchtet |
| Zu laut | `Someone’s awake! Freeze – light off!` | `LIGHT OFF!` blinkt |
| Gerettet | Der Collector im Morgenmantel: `Hello? … Must have been the cat.` | – |

## Video 4 · Raus und ins Auto (8–10 s)

Nach ACTION an der Tür rennt der Spieler hinaus, steigt zu Rico ins Auto, und beide rasen davon. Danach startet sofort Video 5.

| Shot | Dauer | Bild & Regie | Dialog (Rico) | Text-Overlay |
| --- | --- | --- | --- | --- |
| 4.1 | 4 s | Ego-Perspektive: Die Handschuh-Hand stößt die Hintertür auf, Regen, Neon. Der Sportwagen steht schräg davor, die Beifahrertür offen, Scheinwerfer an. | „Get in, get in!“ | – |
| 4.2 | 5 s | Außen, tiefe Kamera: Der Wagen startet mit durchdrehenden Reifen, Wasser spritzt, die Rücklichter ziehen Streifen. In der Villa gehen nacheinander die Lichter an. | – | `CODE STOLEN. NOW GET OUT!` |

**Prompt 4.1**

```
[STYLE] First-person view, [THE AGENT] gloved hand pushes open a back door of a modern villa into the rain, a dark sports car is parked at an angle right outside with headlights on and the passenger door open, [RICO] leaning over from the driver seat waving urgently.
```

**Prompt 4.2**

```
[STYLE] Low ground-level shot, a dark sports car launches away from the back of a modern neon-lit villa at night, wheels spinning, water spraying, red taillights streaking, behind it the villa windows light up one after another, palm trees, slow motion for the first second then real speed.
```

## Video 5 · Flucht mit Vertical Lock (10–12 s)

Das ist der Produktmoment. Auf dem Handy und auf dem TV läuft dieselbe Flucht gleichzeitig aus zwei Perspektiven. Auf dem Handy läuft das Live-Video der Fluchtroute, das der Spieler vom Beifahrersitz aus filmt: absolut ruhig, klar und mit geradem Horizont, auch in scharfen Kurven. Auf dem TV sieht man von außen, wie das Auto durch die Kurven driftet und die Kamera dabei heftig wackelt. Der Kontrast zeigt, was Vertical Lock leistet.

Ablauf: Am Ende von Video 4 vibriert das Handy, im Chat erscheint `LIVE · ESCAPE ROUTE` mit Ricos Text „Keep the camera on the road!“. Antippen startet 5a auf dem Handy und gleichzeitig 5b auf dem TV. Den Ton spielt das Handy, damit Bild und Stimme zusammenpassen.

### 5a · Auf dem Handy (Hochformat)

| Zeit | Bild & Regie | Dialog (Rico, laut über den Motor) |
| --- | --- | --- |
| 0–4 s | Blick durch die Windschutzscheibe auf die nasse Neon-Straße. Das Bild ist absolut ruhig und der Horizont gerade, obwohl das Auto mit hohem Tempo fährt. | „Hold on!“ |
| 4–8 s | Scharfe Linkskurve, dann rechts: Die Straße schwingt durchs Bild, aber das Bild selbst kippt nicht und bleibt scharf. Leuchtende Pfeile der Route liegen in der Postproduktion auf der Straße. | „Left! … Now right!“ |
| 8–12 s | Gerade Strecke, am Ende taucht der Extraction Point auf: eine Neon-beleuchtete Marina unter einer Brücke. | „Extraction point, dead ahead!“ |

**Prompt 5a**

```
[STYLE] Vertical 9:16 phone camera video filmed from the passenger seat through the windshield of a sports car speeding along a wet neon-lit Miami street at night, perfectly stabilized gimbal-like footage with a rock-steady level horizon and crisp sharp detail, the car swerves hard through a sharp left turn and then a sharp right turn while the image stays completely level and smooth, palm trees and neon signs rushing past, at the end a neon-lit marina under a bridge appears straight ahead.
```

### 5b · Auf dem TV (16:9, gleichzeitig)

| Zeit | Bild & Regie | Ton |
| --- | --- | --- |
| 0–4 s | Verfolgerkamera tief hinter dem Sportwagen, Wasser spritzt, die Kamera wackelt und ruckelt wie bei einer Handkamera im zweiten Auto. | Motor, Reifenquietschen |
| 4–8 s | Seitlich durchs Beifahrerfenster in der Kurve: Man sieht die Handschuh-Hand des Agenten, die ein Handy ruhig nach vorn hält, während Auto und Kamera durchgeschüttelt werden. | Motor |
| 8–12 s | Der Wagen driftet um eine zweite scharfe Kurve Richtung Hafen, die Kamera wird abgehängt. | Motor wird leiser |

Text-Overlay auf dem TV ab Sekunde 4: `SHOT ON GALAXY – VERTICAL LOCK` (Wording klärt Samsung).

**Prompt 5b**

```
[STYLE] Low chase camera behind a dark sports car drifting at high speed through sharp turns on a wet neon-lit street at night, water spraying, violent handheld camera shake and jolts as if filmed from a second car, then a side view through the passenger window shows a gloved hand holding a smartphone perfectly steady toward the windshield while everything around it shakes, the car slides around a second sharp corner toward a harbor.
```

**Hinweis:** Die Chat-Oberfläche (Nachricht, Play-Button, `LIVE`-Badge) baut das Spiel nach. Die meisten Handys sind schmaler als 9:16 (etwa 19,5:9). Rendert 9:16 und haltet die Straße in der Mitte, dann lässt sich das Bild sauber zuschneiden.

## Video 6 · Extraction Point und Voucher (10–12 s)

Das Auto erreicht den Extraction Point. Rico und der Spieler feiern, dann tippt Rico aufs Dashboard und schickt den Voucher als Bildnachricht. Das Video endet auf Rico, der dem Spieler zunickt. Auf dem TV steht dann der Hinweis, aufs Handy zu schauen.

| Shot | Dauer | Bild & Regie | Dialog (Rico) | Text-Overlay / Handy |
| --- | --- | --- | --- | --- |
| 6.1 | 4 s | Außen: Der Sportwagen rollt mit quietschenden Reifen auf die Marina unter der Brücke und hält. Neon spiegelt sich im Wasser. | – | `EXTRACTION POINT REACHED.` |
| 6.2 | 3 s | Beifahrersicht: Rico streckt die Hand zum High Five hin, beide lachen. | „We did it!“ | – |
| 6.3 | 5 s | Rico tippt lässig aufs große Touch-Dashboard, dort läuft eine „Send“-Animation. Dann nickt er dem Spieler zu. | „Here’s your cut. Check your phone.“ | Handy vibriert: `New image from Rico` |
| Ende | Standbild | Das letzte Bild von 6.3 bleibt stehen. | – | TV: `MISSION COMPLETE.` / `Your cut is on your phone.` |

**Prompt 6.1**

```
[STYLE] Wide low shot at night, a dark sports car slides to a stop on a neon-lit marina dock under a large concrete bridge, tires screeching, yachts and turquoise water reflecting magenta neon, light rain, calm after the chase.
```

**Prompt 6.2**

```
[STYLE] Passenger seat point of view inside a parked sports car at a neon-lit marina at night, [RICO] in the driver seat raises his gloved hand for a high five, the camera's gloved hand slaps it, both laugh with relief, purple ambient interior light, rain on the windows.
```

**Prompt 6.3**

```
[STYLE] Passenger seat point of view inside a parked sports car at a neon-lit marina at night, [RICO] at the wheel relaxed and smiling, taps a large modern touchscreen dashboard showing a glowing turquoise send animation, then turns his head and gives the camera a knowing nod, ends on a calm stable frame.
```

## Handy · Der Rico-Chat

Nach dem Sieg wird aus dem Controller ein Chat mit Rico im Look der Samsung-Nachrichten-App. Darin kommt der Voucher als Bild an, das der Spieler öffnet und speichert. Das funktioniert auf jedem Smartphone, weil der Spieler mit seinem eigenen Handy spielt.

### Ablauf auf dem Handy

1. Benachrichtigung oben: `Rico · New image` mit Ricos Profilbild.
2. Antippen öffnet den Chat. Unten stehen Ricos Nachricht aus dem Haus und das Fluchtvideo aus Video 5, darunter die neue Bildnachricht als Vorschau.
3. Antippen öffnet das Bild im Vollbild wie in der Galerie, mit `Save` und `Share` unten.
4. `Save` legt die Voucher-Grafik in die Galerie bzw. in die Downloads.
5. Wer im Chat nach oben scrollt, findet die Chat-Historie (Easter Egg, siehe unten).

**Look:** dunkler Modus wie One UI, oben Ricos Name und Profilbild, eingehende Bubbles grau, eigene Bubbles blau, Zeitstempel klein darunter. Die Oberfläche baut das Spiel in HTML nach, Videos braucht es dafür nicht.

### Die Voucher-Grafik

Ein Hochformat-Bild im Look der Stil-Bibel: Rico und die Villa im Hintergrund, groß `YOUR CUT`, darunter der Voucher-Code, ein QR-Code zum Einlösen, Gültigkeit und die Logos von Samsung und MediaMarkt. Ricos Begleittext im Chat: „Your cut. Don’t spend it all on tacos.“

### Easter Egg: Chat-Historie

Die älteren Nachrichten zeigen, dass der Spieler und Rico seit Jahren befreundet sind. Der Taco-Witz am Ende greift das wieder auf.

| Wann | Wer | Nachricht |
| --- | --- | --- |
| 2 years ago | Rico | Bro. You still owe me for Daytona. |
| 2 years ago | Spieler | I paid you in tacos. That counts. |
| 2 years ago | Rico | It counts as half. |
| Last summer | Rico | [Bild: zwei Freunde von hinten auf einem Pier im Sonnenuntergang] Best summer ever. |
| Last summer | Spieler | Until your car got towed. |
| Last summer | Rico | We don’t talk about that. |
| March | Rico | Mom says hi. She still thinks you’re a good influence. |
| March | Spieler | I AM a good influence. |
| March | Rico | lol |
| Last week | Rico | Got a job. Easy money. We just read a screen. |
| Last week | Spieler | Nothing’s ever „just“ with you. |
| Last week | Rico | This time it is. Picking you up Friday, 10 pm. |
| Today | Rico | Security’s doing rounds. Back exit. Now! |
| Today | Rico | [Video: LIVE · ESCAPE ROUTE aus Video 5] Keep the camera on the road! |
| Today | Rico | [Bild: Voucher] Your cut. Don’t spend it all on tacos. |

**Prompt für das Pier-Bild**

```
[STYLE] Golden hour instead of night: two young men seen from behind sitting on the edge of a wooden pier at sunset over the ocean in Miami, one with dark short hair in a black hoodie, arms around each other’s shoulders, palm trees, warm nostalgic phone-photo look.
```

## Ausbaustufe · Rico als KI-Freund

Damit die Journey nach dem Voucher weitergeht, kann der Spieler Rico im Chat zurückschreiben. Eine KI antwortet in Ricos Rolle und schickt ab und zu ein KI-Bild, das zur Szene passt. Wer den Chat-Link behält, erlebt mit Rico weitere kleine Abenteuer.

| Stufe | Was der Spieler bekommt | Aufwand |
| --- | --- | --- |
| 1 · Rollout | fester Chat mit Historie, Videobotschaft und Voucher-Bild; die Seite ist eine installierbare Web-App und fragt nach Push-Erlaubnis | HTML, Manifest, Service Worker, Push-Versand vom Server |
| 2 · Neue Stories | Push-Nachricht „Rico: Got another job for you“, im Chat startet eine neue Story mit Text, Videos und Bildern | Story pro Ausgabe schreiben, Bilder vorab generieren und freigeben |
| 3 · KI-Chat | Rico antwortet frei auf Nachrichten, bleibt in seiner Rolle und kennt die bisherigen Stories | Sprachmodell über den Server, Kosten pro Nachricht |
| 4 · KI-Bilder live | Rico schickt passend zum Gespräch neue Bilder im Look der Stil-Bibel | Bildmodell, Kosten pro Bild, Filter |

### Progressive Web App und Push

Die Handy-Seite wird zur Progressive Web App. So bleibt Rico nach dem Spiel als App-Symbol auf dem Homescreen, und wir können neue Stories per Push ankündigen. Eine App aus dem Store ist nicht nötig.

1. Nach dem Speichern des Vouchers schreibt Rico: „Keep my number. I’ll text you when there’s a new job.“ Darunter erscheinen zwei Knöpfe: `Add Rico to home screen` und `Notify me`.
2. Antippen installiert die Web-App bzw. fragt die Push-Erlaubnis ab. Die Abfrage kommt erst nach einer Aktion des Spielers, nie automatisch.
3. Bei einer neuen Story schickt der Server eine Push-Nachricht mit Ricos Bild, z. B. `Rico: Got another job for you.`
4. Antippen öffnet direkt den Chat mit der neuen Story. Der Chat-Verlauf mit Voucher bleibt erhalten.

| Plattform | Installieren | Push |
| --- | --- | --- |
| Android (Chrome, Samsung Internet) | Hinweis „Zum Startbildschirm hinzufügen“ direkt aus der Seite | geht auch ohne Installation |
| iPhone (Safari) | nur über Teilen → „Zum Home-Bildschirm“, das Spiel zeigt dafür eine kurze Anleitung | nur nach der Installation, ab iOS 16.4 |

**Technik in Kürze:** Web-App-Manifest mit Rico als App-Symbol, ein Service Worker für Offline-Chat und Push, Web-Push mit eigenen Schlüsseln über den bestehenden Node-Server. Die Push-Abos brauchen eine Datenbank, die Dateien auf dem Server reichen dafür nicht. Jeder Spieler bekommt eine anonyme ID, ganz ohne Login.

**E****ntschieden (19.11.)****:** Web-App und Push-Erlaubnis kommen schon zum Rollout, auch wenn die erste neue Story erst später kommt. So sammeln wir ab dem ersten Tag Abonnenten.

**Datenschutz:** Push und die gespeicherte Spieler-ID brauchen eine Einwilligung und einen Hinweis in der Datenschutzerklärung. Abmelden geht im Chat mit `Stop`.

### Neue Stories mit Rico-Bildern

Jede neue Story ist eine kurze Chat-Episode von 3 bis 5 Minuten: Rico schreibt, schickt Sprachnachrichten oder kurze Videos, und der Spieler wählt Antworten aus. Zu jeder Story gehören 3 bis 6 Bilder, die Rico „unterwegs“ aufgenommen hat.

- Die Bilder entstehen mit derselben Stil-Bibel und Ricos Referenzbild, damit er überall gleich aussieht.
- In Stufe 2 werden sie vorab generiert und vom Team freigegeben. Erst ab Stufe 4 entstehen sie live im Gespräch.
- Eine Story kann wieder einen Voucher oder einen Grund für einen Besuch im Markt enthalten, etwa „Meet me at the store, I left something for you.“

**Ricos Rolle in Kurzform (Grundlage für die KI):** Rico ist Ende 20, loyal, großmäulig und herzlich. Er kennt den Spieler seit Jahren, liebt Tacos und schnelle Autos und redet nie über Gewalt. Er spricht Englisch in kurzen Chat-Sätzen. Echte Spielnamen, Marken und Figuren nennt er nicht.

**Was vorher geklärt sein muss:**

- **Jugendschutz und Moderation:** Im Laden spielen auch Kinder. Die KI braucht feste Grenzen und einen Filter für Text und Bilder.
- **Datenschutz:** Chats werden auf dem Server verarbeitet. Dafür braucht es einen Hinweis, eine Löschfrist und keine Abfrage persönlicher Daten.
- **Rechte:** Die Bilder dürfen nach dem Spiel aussehen, aber keine geschützten Figuren oder Logos zeigen.
- **Kosten:** Pro Nachricht und Bild fallen Kosten an. Ein Tageslimit pro Spieler hält sie planbar.
- **Zeit:** Zum Rollout am 1. Dezember ist Stufe 1 realistisch, Stufe 2 bis 4 als Update danach.

## Video 7 · Verloren (5–8 s)

Ein Clip deckt beide Fälle ab, das Text-Overlay sagt, was passiert ist. Danach geht es zurück in den IdleLoop.

| Fall | Bild & Regie | Dialog | Text-Overlay |
| --- | --- | --- | --- |
| Entdeckt (Lampe an oder bewegt) | Ego-Perspektive: grelles Licht von vorn, der Collector im Morgenmantel steht in der Tür und zeigt auf die Kamera. Rotes Alarmlicht pulsiert. | Collector: „Security! In here!“ | `BUSTED.` / `Try again – scan to start.` |
| Zeit abgelaufen | gleicher Clip | Rico (Sprachnachricht): „Too late, I’m out!“ | `TIME’S UP.` / `Rico left without you.` |

**Prompt 7**

```
[STYLE] First-person view in a dark luxury living room, suddenly blinded by a harsh white light from the doorway, [THE COLLECTOR] standing in the doorway pointing at the camera, red alarm light starts pulsing across the walls, camera recoils slightly.
```

## Offene Fragen

- Tippt der Spieler den Entsperrcode selbst auf dem Handy ein, oder zeigt das Video 3 die Eingabe nur? Wie lautet der Code `[CODE]`?
- Wie darf das TV-Overlay das Feature nennen („Vertical Lock“)? Auf welchem Galaxy-Modell gibt es Privacy Display und Vertical Lock?
- Ist der Extraction Point als Marina unter der Brücke gesetzt, oder gibt es einen anderen Ort?
- Ist der Samsung-Chat „Samsung Messages“? Das Spiel baut dessen Oberfläche nach, dafür brauchen wir ein Referenz-Screenshot.
- Welchen Wert hat der Voucher, und wie wird er eingelöst?
- Sprache: Dialoge Englisch wie in den Stills oder Deutsch für die Stores? Untertitel dazu?
- Rechte: Dürfen Name, Logo oder Figuren des Spiels vorkommen? Bis das geklärt ist, bleibt alles „inspiriert von“, ohne Marken.
- Welche Video-KI nutzt ihr (z. B. Veo, Kling, Runway, Sora)? Davon hängen Cliplänge pro Prompt und 4K-Upscaling ab.
- Neuer Claim ohne Aufklappen: Vorschlag `PLAY. STEAL. SCORE.` Passt das?
- Wie speichert der Spieler das Voucher-Bild: Download-Button, Teilen-Menü oder beides? Auf iPhones speichert nur das Teilen-Menü direkt in die Fotos.
- Wie viele Stufen der KI-Ausbaustufe sollen kommen, und wer übernimmt Moderation und Kosten nach der Aktion?

