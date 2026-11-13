# Santa Mission – Design (Proof of Concept)

Stand: 2026-10-30 · Status: freigegeben (2026-10-30)

## Worum es geht

Interaktive Weihnachts-Mission für Samsung bei MediaMarkt: **„PLAY. STAY QUIET. UNFOLD YOUR REWARD.“**
Der Spieler ist Santa. Ein Samsung Galaxy Fold dient als Taschenlampe und Controller für ein 3D-Spiel auf einem TV. Er schleicht durch ein dunkles Haus, legt Geschenke unter den Baum, ohne die Familie zu wecken, und kehrt zum Kamin zurück. Danach klappt er das Fold auf, und auf dem großen Innendisplay erscheint sein Voucher-Code.

Der eigentliche Werbemoment ist das **Aufklappen**. Das Fold-Feature ist die Belohnung.

## Ziel dieses Dokuments: Proof of Concept

- **PoC spielbar:** heute oder morgen (2026-10-30/31).
- **Einsatz im Markt:** in ca. 3 Wochen (ca. 2026-11-20). Dafür gibt es ein eigenes Folgedesign, sobald der PoC bewertet ist.

Der PoC soll klären, **wie es sich anfühlt**: Steuerung, Taschenlampe, Schleichen, Aufwachen, Aufklappen. Die Optik ist dabei egal.

### Ziele
- Kompletter Spielablauf von Idle bis Voucher und zurück, durchspielbar.
- Handy steuert TV in Echtzeit (Ausrichtung ~30–60 Hz), spürbar ohne Verzögerung.
- Alle Spielwerte und die Steuerungsart sind über eine Admin-Seite verstellbar, damit beim Testen ohne Code-Änderung getunt werden kann.

### Nicht-Ziele (PoC)
- Kein Design, keine finalen 3D/2D/Audio-Assets. Alles aus three.js-Grundformen (Boxen, Kegel, Zylinder, Scheiben), Text-Overlays statt Animationen. Assets liefern später die Designer; Rive ist für später im Gespräch.
- Keine echten Voucher-Codes, kein Code-Pool, keine Gewinnspiel-/Personendaten, kein Datenschutzthema.
- Kein AWS-Deployment.
- Keine Optimierung für den Samsung-TV-Browser – aber nichts einbauen, was dort sicher scheitert (siehe Randbedingungen).

### Anti-Ziele
- Ruckelige oder verzögerte Taschenlampe. Wenn das Licht dem Handy nicht direkt folgt, ist der PoC gescheitert, egal was sonst funktioniert.
- Voucher sichtbar, ohne die Mission gewonnen zu haben.
- Spieler sieht seinen Voucher versehentlich nicht mehr (z. B. durch Neustart, solange das Handy aufgeklappt ist).

## Rahmen im Markt

- Ein **Promoter** steht am Stand und spricht Passanten an.
- Das **Fold ist ein Demogerät des Stands**, nicht das Handy des Kunden. Der Kunde fotografiert den Voucher-Code am Ende mit seinem eigenen Handy. *(Annahme, im Gespräch nicht widersprochen.)*
- TV: wahrscheinlich ein **Samsung-TV/Signage mit eingebautem Browser** (Tizen, älteres Chromium, schwache GPU). Notfalls ein Stick oder Rechner.

## Testumgebung PoC

- TV-Seite: MacBook-Browser.
- Handy: **Galaxy S24 Ultra (Android, Chrome)**, kein Fold. Deshalb gibt es einen Umschalter für „zugeklappt / aufgeklappt“ (siehe unten).
- Bewegungssensoren laufen in Chrome/Android nur über **HTTPS**, eine Freigabe-Abfrage wie bei iOS gibt es nicht. iOS-Unterstützung entfällt im PoC.

## Spielablauf

Durchnummeriert wie im Storyboard. Texte auf dem Bildschirm sind Platzhalter.

**0 · Idle/Attract (TV).** Läuft in Schleife. Botschaft sinngemäß: „Werde Santa! Bring den Menschen Geschenke – dann gibt's auch eins für dich.“ Ist kein Handy verbunden, wird der QR-Code eingeblendet. Ist eines verbunden, kann der QR-Code trotzdem eingeblendet werden. Das Koppeln funktioniert wie bei Tanzmatte (siehe Technik).

**1 · Start.** Das Handy ist gekoppelt, der Cover-Screen (zugeklappt) zeigt **START**. Der Spieler oder Promoter drückt START.

**2 · Intro.** Kurze Sequenz: Santa springt in den Schornstein und kommt unten im Kamin heraus. Im PoC reicht eine Kamerafahrt durch die Primitive-Szene mit Text.

**3 · Kalibrieren.** Das Haus ist dunkel. In der Mitte des TV erscheint ein Kreuz mit dem Text „Zeig mit dem Handy aufs Kreuz und schalte die Taschenlampe ein“. Das Handy zeigt **LICHT AN**. Beim Drücken wird die aktuelle Handy-Ausrichtung als „Bildmitte“ gespeichert. Erst danach startet der Countdown.

**Haltung:** Das Handy wird wie eine TV-Fernbedienung gehalten: flach bis leicht schräg, Bildschirm nach oben, Oberkante zeigt zum TV. Links/rechts schwenken (Gieren) bewegt die Lampe horizontal, Oberkante heben/senken (Nicken) bewegt sie vertikal. Joystick und Knöpfe sind für Daumenbedienung mit einer Hand unten auf dem Screen angeordnet.

**4 · Erkunden.** Das Handy zeigt einen Joystick (unten) und einen **KLICK**-Knopf sowie einen Taschenlampen-Schalter (an/aus).
- Die Taschenlampe ist gleichzeitig Lichtkegel und Cursor und folgt der Ausrichtung des Handys. Ist sie aus, bleibt ein schwacher Zielpunkt sichtbar, KLICK wirkt dann aber nicht. Geschenke ablegen geht also nur mit Licht (*meine Entscheidung*).
- Der Joystick steuert das Laufen. Wie sich der Spieler dreht, hängt von der eingestellten **Steuerungsart** ab (siehe Admin).
- Auf dem TV sind Countdown und **Lärmanzeige** zu sehen (LOW → HIGH, sinngemäß mit „Alle schlafen. Leise sein!“).
- Ziel: den Weihnachtsbaum finden.

**5 · Geschenke ablegen.** Am Baum sind **3–4 Markierungen** auf dem Boden. Der Spieler leuchtet eine Markierung an und drückt KLICK, dann erscheint dort ein Geschenk (Primitive-Box). Wenn alle belegt sind: Hinweis „Zurück zum Kamin“.

**6 · Zurück zum Kamin.** Der Spieler leuchtet den Kamin an und drückt KLICK. Das geht erst, wenn alle Geschenke liegen; vorher kommt ein Hinweis. Danach folgt eine kurze Gratulation, TV und Cover-Screen zeigen „Klapp dein Handy auf“.

**7 · Aufklappen → Voucher.** Aufgeklappt zeigt das Innendisplay „Mission complete“ und den **Voucher-Code** groß und gut fotografierbar. Solange aufgeklappt ist, gibt es **keinen Neustart-Knopf**.

**8 · Zurück in Idle.** Der Spieler gibt das Handy dem Promoter zurück. Der Promoter klappt zu, und der Cover-Screen zeigt **NEUES SPIEL**. Drücken schickt den TV zurück in Idle; das Handy bleibt gekoppelt und zeigt wieder START.
Zusätzlich (*meine Entscheidung*): Gibt es nach Spielende länger keine Eingabe (Admin-Wert, Start 120 s), geht der TV von selbst in Idle.

### Zu früh aufgeklappt
Klappt der Spieler auf, bevor die Mission gewonnen ist, zeigt das Innendisplay: „Noch kein Geschenk! Zuklappen und Mission beenden.“ Das Spiel auf dem TV läuft weiter. Der Voucher-Code wird **erst nach dem Gewinn vom Server ans Handy geschickt**; vorher ist er auf dem Handy gar nicht vorhanden.

### Lärm, Aufwachen, Verlieren
- Der Lärm steigt, wenn sich der Spieler schnell bewegt, und sinkt beim Stehen bzw. langsamen Gehen langsam wieder. Wie genau er berechnet wird, entscheidet der Builder; das Prinzip ist „schnell laufen = laut“. Die Werte sind einstellbar.
- Erreicht der Lärm die Schwelle, **wacht jemand auf**. Es gibt eine Vorwarnung (Knarzen/Tür, im PoC Text + Signal) und danach ein Reaktionsfenster (Admin-Wert, Start 2 s).
- **Gerettet:** Steht der Spieler am Ende des Reaktionsfensters still und ist die Taschenlampe aus, erscheint ein Familienmitglied im Schlafanzug (Primitive-Figur) im Raum: „Ist da jemand? … Hab mich wohl getäuscht.“ Es geht wieder ins Bett. Das Spiel geht weiter, der Lärm ist zurückgesetzt, aber vom Countdown wird die **Strafzeit** abgezogen.
- **Entdeckt:** Läuft der Spieler weiter oder lässt die Lampe an, verliert er. Es folgt eine kurze Verloren-Sequenz, dann Idle.
- **Zeit abgelaufen:** Verloren-Sequenz, dann Idle.
- Während des Countdowns läuft die Zeit auch in der Aufwach-Sequenz weiter (*meine Entscheidung*; der Builder kann das anpassen, wenn es sich falsch anfühlt).

## Zugeklappt / aufgeklappt erkennen

- **Echtes Fold:** Die Controller-Seite ist responsiv. Beide Zustände werden über die Viewport-Breite (bzw. das Seitenverhältnis) unterschieden: Cover-Screen schmal und hoch, Innendisplay fast quadratisch. Die Grenze ist ein Admin-Wert, damit sie am echten Gerät justiert werden kann. Ein Resize-Event zeigt den Wechsel an.
- **Testhandy ohne Fold:** Ein sichtbarer Umschalter „zugeklappt / aufgeklappt“ auf der Controller-Seite überschreibt die Erkennung und simuliert beide Layouts. Er lässt sich per Admin-Einstellung ausblenden.
- Unsicher bleibt nur das Verhalten am echten Fold (z. B. ob der Browser beim Aufklappen neu lädt oder die Sitzung behält). Das muss vor dem Markteinsatz an einem echten Galaxy Z Fold getestet werden. Device Posture API und `viewport-segments` sind für den PoC nicht nötig.

## Steuerungsarten (Admin-Auswahl)

1. **Joystick dreht:** Joystick links/rechts dreht die Blickrichtung, vor/zurück läuft. Die Taschenlampe bewegt sich nur innerhalb des Bildes.
2. **Bildrand dreht:** Joystick läuft nur (vor/zurück, seitlich). Leuchtet die Taschenlampe nahe an den Bildrand, dreht die Ansicht langsam in diese Richtung mit.
3. **Beides:** Joystick dreht grob, die Taschenlampe am Rand dreht fein nach.

## Admin-Seite

Passwortgeschützt (wie Tanzmatte, Passwort als Umgebungsvariable). Änderungen gelten ab dem nächsten Spiel. Einstellungen (Startwerte in Klammern, alle zum Tuning gedacht):

- Steuerungsart (1/2/3) (2)
- Gesamtzeit (60 s), Strafzeit beim Aufwachen (10 s), Reaktionsfenster (2 s)
- Lärmschwelle, Lärmanstieg pro Geschwindigkeit, Lärmabfall – Startwerte setzt der Builder
- Laufgeschwindigkeit, Drehgeschwindigkeit, Taschenlampen-Empfindlichkeit (Winkel des Handys → Weg auf dem Bildschirm), Randzone für „Bildrand dreht“
- Anzahl Geschenk-Markierungen (3–4) (3)
- Voucher-Code (`XMAS-DEMO`)
- Breiten-Grenze für zugeklappt/aufgeklappt; Fold-Simulator ein/aus (ein)
- Idle-Timeout nach Spielende (120 s)
- Neu kalibrieren: Knopf auf dem Handy (z. B. langes Drücken auf den Lampen-Schalter), damit der Promoter bei Gyro-Drift nachjustieren kann (*meine Entscheidung*)

## Technik

### Entschieden
- **3D:** three.js, Plain HTML/JS ohne Build-Schritt (wie Tanzmatte). Szene nur aus Grundformen: ein Wohnzimmer mit Möbel-Boxen, Kamin, Baum (Kegel), Markierungen (Scheiben), Familienfigur (Zylinder/Kugel). Licht: dunkles Umgebungslicht + ein SpotLight als Taschenlampe.
- **Verbindung Handy → TV:** WebSockets über einen kleinen persistenten **Node-Server**. Kein Polling. Das Handy sendet Ausrichtung + Joystick mit ~30–60 Hz (nur der jeweils aktuelle Wert zählt, nichts wird gepuffert). Knöpfe (START, LICHT, KLICK, NEUES SPIEL) als einzelne Nachrichten. Der TV meldet Spielzustand und am Ende den Voucher ans Handy.
- **Hosting PoC, Schritt 1: lokal im WLAN.** Der Node-Server läuft auf dem MacBook und liefert HTTPS + WSS mit einem selbstsignierten Zertifikat für die LAN-IP. Das Handy öffnet die LAN-Adresse (der QR-Code enthält sie) und bestätigt einmal die Zertifikatswarnung. Fallback, falls die Sensoren danach nicht laufen: in Chrome auf dem Handy `chrome://flags` → „Insecure origins treated as secure“ mit der LAN-Adresse über HTTP. Den Weg dokumentiert der Builder in der README.
- **Hosting PoC, Schritt 2: Railway** (persistenter Node-Prozess, HTTPS automatisch), wird danach gemeinsam eingerichtet. Der Server darf also nicht an lokale Pfade oder IPs gebunden sein (Port aus `PORT`, HTTPS lokal nur per Schalter). Später AWS als Container (App Runner/ECS) mit demselben Server; Lambda kann keine WebSockets halten.
- **Koppeln** nach dem Muster von Tanzmatte, aber neu geschrieben (kein Code-Import): TV erzeugt eine Session, zeigt QR auf `/control?s=<id>`, das zuletzt gekoppelte Gerät gewinnt, der TV merkt sich die Session in `localStorage` über Reloads hinweg. Der QR-Code kann wie bei Tanzmatte per Befehl ein-/ausgeblendet werden. Verbindungsstatus ergibt sich bei WebSockets direkt aus der offenen Verbindung statt aus Heartbeats.
- **Spielzustand lebt auf dem TV.** Der Server reicht Nachrichten durch und hält Session + Einstellungen. Ausnahme: Meldet der TV „gewonnen“, merkt sich der Server pro Session `won` + Voucher und schickt beides auch nach einem Reload oder Reconnect des Handys erneut. Das Handy zeigt den Voucher, solange es aufgeklappt ist, auch wenn der TV per Timeout schon in Idle ist. Gelöscht wird der Zustand erst mit NEUES SPIEL bzw. dem nächsten START. Der Server prüft „gewonnen“ im PoC nicht weiter (*meine Entscheidung*; für einen Demo-Code reicht das).
- **Einstellungen** liegen auf dem Server in einer JSON-Datei mit Startwerten im Code. Auf Railway geht die Datei ohne Volume bei Redeploy verloren – für den PoC akzeptiert.
- **Tests:** `node:test` für die Logik, die ohne Browser testbar ist (Lärm/Aufwach-Zustandsautomat, Countdown/Strafzeit, Kalibrierung Winkel → Bildposition, Server-Session/Koppeln). Szene und Gefühl werden von Hand am Gerät getestet.
- **Abhängigkeiten minimal:** `ws` für WebSockets, three.js und QR-Lib per CDN oder vendored.

### Randbedingungen für später (nicht PoC-Ziel, aber nicht verbauen)
- Der Samsung-TV-Browser hat eine schwache GPU: wenige Polygone, ein dynamisches Licht (Taschenlampe), später eingebackenes Licht in Texturen, keine teuren Post-Effekte. Nach dem PoC zuerst auf echter TV-Hardware messen; wenn es ruckelt → Stick/PC.
- Spätere Assets (Designer, evtl. Rive) ersetzen die Grundformen. Spielobjekte (Baum, Markierungen, Kamin, Familie) daher als klar benannte Objekte anlegen, nicht hart in die Geometrie verwoben.

## Offen für die Markt-Version (nicht PoC)
- Herkunft der echten Voucher-Codes (fester Code vs. Pool von Einmal-Codes), ggf. Gewinnspiel und Datenschutz.
- Echte TV-Hardware und Performance-Test.
- Test am echten Galaxy Z Fold (Erkennung, Verhalten beim Aufklappen).
- Hosting-Ziel AWS (Container) und Admin-Passwort (`KNOX_API_KEY` wie geplant).
- Finale Texte, Sprache(n), Audio, Animationen.

## Rollout in 20 Stores (Stand 13.11.2026)
- **Termin:** Aufbau in 20 Stores am 1. Dezember 2026.
- **Ausspielung in 4K (3840×2160)** über einen Windows-PC pro TV. Szene, Videos und UI müssen in 4K scharf und flüssig laufen. Gemessen wird auf dem Entwicklungsrechner, der dasselbe Modell wie im Store ist.
- **Alle PCs sind gleich konfiguriert:** Chrome im Kiosk-Modus (`kiosk/santa-kiosk-windows.bat`) startet per Autostart immer dieselbe URL. Im Store werden nur Strom und HDMI angeschlossen.
- **Automatische Updates (Pflicht):** Die Anwendung prüft selbst, ob es eine neue Version gibt, und lädt sie ohne Eingriff im Store. Ein Deploy erreicht so alle 20 TVs.
  - Neu geladen wird nur, wenn gerade niemand spielt (Idle). Ein laufendes Spiel wird nie unterbrochen.
  - Bereits geladene Assets bleiben im Cache, nur geänderte Dateien werden neu geladen.
  - Nach einem Server-Neustart oder Verbindungsabbruch verbindet sich der TV selbst wieder und holt dabei die aktuelle Version.
  - Ist beim Hochfahren noch kein Internet da, darf keine Chrome-Fehlerseite stehen bleiben: Der TV versucht es so lange erneut, bis der Server erreichbar ist.
  - Stand heute umgesetzt: Versionsabgleich per WebSocket, Reload im Idle, Reconnect, Asset-Cache. Noch offen: Start ohne Netz.
- **Tracking pro Store (optional, Entscheidung offen):** Sollen Stores getrennt ausgewertet werden, bekommt jeder PC eine Store-ID, z. B. als URL-Parameter im Startskript. Dann muss jeder PC einzeln konfiguriert und beschriftet werden. Ohne Store-ID gibt es nur eine Gesamtauswertung.

## Dem Builder überlassen
- Raumaufteilung der Testszene, Position von Baum und Kamin (der Baum sollte nicht sofort sichtbar sein, sonst gibt es nichts zu „finden“).
- Lärmformel und Startwerte, Glättung der Handy-Ausrichtung.
- Layout der Handy-Seite (Joystick, Knöpfe) für Cover- und Innendisplay.
- Nachrichtenformat über WebSocket.
