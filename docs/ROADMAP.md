# Roadmap

Stand: 23.12.2026. Zielbild ist das Video aus München, Details und Kriterien in `docs/VISION.md`. Wann der Advisor gefragt wird: `docs/ADVISOR.md`. Was nur Dima erledigen kann, steht ausführlich in `docs/tasks/DIMA.md`.

## Meilenstein: Zurich Marató Barcelona, 14.03.2027
Marathon, 42,195 km, Start 8:30 an der Plaça de Catalunya. Erster echter Live-Einsatz mit Leuten an der Strecke.
- Für den Live-Einsatz gilt der Plan unten. Offene Punkte in den Phasen, die dort nicht stehen, braucht Barcelona nicht

## Plan bis zum Rennen (Stand 29.12.)
Lage: Die Rennseite mit 3D-Ansicht, Pinnwand, Spots, Zwischenzeiten und Einstellungen läuft gegen Supabase und liegt als Vorschau von `phase-2` online. Der Plan vom 24.11. (Code fertig bis 22.12.) ist bis auf die Live-Daten von der Uhr und die Punkte unten erfüllt. `main` ist noch auf dem Stand vom November. Größtes Risiko ist der Weg von der Uhr auf die Seite: bis zur Function auf einem Trainingslauf geprüft (29.12.), danach noch nicht. Eine Zeile der Uhr hat die Seite noch nie gezeigt.

In dieser Reihenfolge:
- [x] Erster Sendeversuch mit der echten Uhr, ein paar Minuten draußen (Dima, 23.12.). Das Datenfeld ist auf der Uhr, die Function `connectiq` läuft
- [x] Trainingslauf nach den Kriterien in Paket 073 (29.12., gut eine Stunde): 238 von 248 Versuchen angekommen, nichts verloren, Zahlen im Paket. Verzögerung 30 s und Schwelle 60 s bleiben. Auf der Seite erscheint bei einem Lauf zu Hause nichts: Die Function speichert nur Punkte bis 300 m neben der Strecke von Barcelona. Ob es klappt, zeigen die Anzeige der Uhr und das Log der Function
- [x] Ersatz über das iPhone entfällt: "Ich denke die Uhr allein reicht" (Dima, 29.12.). Fällt die Uhr aus, schätzt die Seite weiter, Zwischenzeiten und Sichtungen der Crew korrigieren sie
- [x] Offene Fehler unten beheben (23.12.)
- [x] Migrationen vom 22. und 23.12. einspielen und die Functions `connectiq` und `milestones` deployen (23.12.). Die vierte, `purge_guest_data`, ist durch die vom 01.01. ersetzt
- [ ] Migration `20270101000000_guest_data_48h.sql` einspielen, nach Dimas Go. Danach gehen Gästedaten 48 Stunden nach dem Rennen von selbst (`docs/decisions/2027-01-01-loeschfrist.md`)
- [ ] Vor dem Teilen des Links: Limit pro IP für Gäste prüfen, Seite auf dem iPhone ansehen und Bildrate messen, einen Split eintragen und wieder löschen (Dima)
- [ ] Impressum und Datenschutz fertig machen, bevor der Link breit geteilt wird: Angaben als `LEGAL_*` bei Cloudflare eintragen (Dima, Phase 4)
- [ ] `phase-2` nach `main` (Phase 4)
- [ ] Strecke und Wasserstellen mit den offiziellen Angaben für 2027 abgleichen, sobald sie da sind. Ändert sich die Strecke, `supabase/functions/phone/routes.ts` nachziehen und `connectiq` neu deployen, sonst fehlen dort Live-Punkte
- [x] Generalprobe mit langem Lauf Anfang März entfällt (Dima, 29.12.), der Trainingslauf vom 29.12. reicht als Dauertest. Geprobt wird auf einer kurzen Strecke in Barcelona, siehe unten
- [ ] Ab 12.03.2027 prüfen, ob Wetterzeilen für den 14.03. ankommen. In `weather` liegen noch 96 Zeilen vom 02.12., die Anzahl allein sagt nichts
- [ ] In Barcelona vor dem Rennen: mit gesetztem Start eine kurze Strecke auf dem Kurs laufen (Dima, im März), Uhr an, und auf der Seite nachsehen, ob Dima auftaucht. Danach Start und Ziel zurücksetzen. Wurde dafür der geplante Start geändert, den zuerst zurückstellen. Mit einem alten Start verwirft der Server am Renntag alle Live-Punkte

## Offene Fehler
- [x] `STALE_AFTER_MS` in `src/lib/estimate.ts` ist fest 4,5 h und passt nicht zum Marathon
- [x] Statuskachel und Spotzeiten rechneten ohne die Live-Daten der Uhr, im Versuch 10 Minuten daneben. Jetzt nutzt die ganze Seite dieselben Daten (PR 8, `docs/decisions/2026-12-22-live-kachel-spots.md`). Mit echten Daten der Uhr noch nicht gelaufen
- [x] Ohne gedrückten Start zeigte die Kachel eine Schätzung, 3D den Probelauf. Jetzt gilt für die ganze Seite dieselbe Startzeit (`docs/decisions/2026-12-23-start-ohne-knopf.md`, dort auch die bekannten Grenzen)
- [x] Späte Startwelle, vergessener Startknopf und später Zielknopf verfälschten Position, Meldungen und Laufzeit (Prüfung vom 28.12.). Jetzt zählen die gemessenen Zeiten (`docs/decisions/2026-12-28-start-ziel-gemessen.md`). Wirkt für die Meldungen erst mit neuer Function und neuem Zeitplan, siehe `docs/tasks/DIMA.md`
- [x] Nach einem Ladefehler kamen Rennen, Spots, Pinnwand und Zwischenzeiten erst beim Neuladen der Seite. Jetzt lädt alles von selbst nach, auch wenn das Handy aus dem Standby kommt
- [x] Riss die Live-Verbindung ab, blieben Rennen, Uhrdaten, Spots und Pinnwand bis zum Neuladen stehen. Jetzt fragt die Seite von selbst nach (`docs/decisions/2026-12-29-nachladen.md`). Auf echten Handys im Mobilnetz noch nicht erprobt
- [x] Massenhaft neue Gastkonten konnten die Pinnwand fluten. Jetzt nimmt die Datenbank höchstens 300 neue Gäste pro Stunde und 1000 pro Tag an (`docs/decisions/2026-12-29-gastkonten-bremse.md`). Am echten Supabase seit dem 29.12. aktiv
- [x] Fünf kleine Fehler auf schmalen Handys und Android (`docs/decisions/2026-12-29-android.md`). Nur simuliert geprüft
- [x] Die Spotliste wurde alle 15 s neu gebaut, dabei ging der Tastaturfokus verloren. Zeilen bleiben jetzt stehen (`src/components/row-list.ts`)
- [x] Zentrieren ging auf dem iPhone nicht (PR 10). Am echten iPhone noch nicht bestätigt
- [x] Am Handy blieb die Seite an der 3D-Karte hängen. Jetzt scrollt ein Finger hoch oder runter die Seite (`docs/decisions/2027-01-01-scrollen-auf-der-karte.md`). Auf echten Handys noch nicht geprüft
- [x] Die Figur blieb in 3D bei km 34 stehen, Bäume standen auf der Straße (PR 12 und Nacharbeit vom 23.12.)
- [ ] Im Demo-Lauf steht der Boden an der Sagrada Família bei 10× rund 7 s fast still. Dima hat am 23.12. die höhere Kamera gewählt, seitdem verdecken ihn die Häuser nie mehr ganz (PR 19, `docs/decisions/2026-12-23-wahrzeichen-detail.md`). Langsam bleibt der Boden, weil die Kamera weit weg steht, damit die ganze Kirche ins Bild passt. Dima schaut auf dem iPhone, ob das stört

## Phase 0: Fundament (erledigt 12.11.)
- [x] Astro 7 + TypeScript strict + three.js + Supabase-Client
- [x] Hamburg 2026 als erstes Rennen, Strecke maschinell aus dem Legacy-Code extrahiert (188 Punkte)
- [x] Schätzlogik und Geometrie als TypeScript portiert, 15 Tests
- [x] Designsystem 1:1 übernommen, Fonts selbst gehostet
- [x] Supabase-Schema mit RLS und Rate Limit, 8 RLS-Tests gegen echtes Postgres (PGlite)
- [x] Statische Rennseite mit SVG-Karte, Startseite mit Rennliste
- [x] Hamburg-Strecke durch die echte GPS-Spur ersetzt (die Rekonstruktion lag ab km 3,6 rund 0,5 km daneben, Wende ist bei km 17,0, nicht 17,5)
- [x] Replay-Daten Hamburg aus Strava: 1500 Messpunkte mit Puls, Kadenz, Höhe, auf die Strecke projiziert
- [x] Tabelle `telemetry` für Live-Daten aus beliebigen Quellen, mit RLS-Test
- [x] OSM-Skript für Gebäude, Parks, Wasser, Bäume (läuft auf dem Mac, Overpass ist aus der Cloud gesperrt)

## Phase 1: Feature-Parität mit dem Artifact
Ziel: Alles, was "Dima läuft Hamburg" konnte, läuft auf Supabase. Prüfbar über die Checkliste.
- [ ] Supabase-Projekt anlegen, Migration einspielen, Anonymous Sign-in + CAPTCHA aktivieren, Dima als Admin plus Anzeigenamen eintragen
  - [x] 24.11.: Projekt in Frankfurt, drei Migrationen, Barcelona in `races`, Dima als Admin mit Profil, `.env` lokal. Gegen das Projekt geprüft: Lesen geht, `race_secrets` und `admins` leer, anonymes Schreiben scheitert mit `profile required`, `subscribeRace` lädt Barcelona und abonniert (Status `live`)
  - [x] CAPTCHA (Cloudflare Turnstile) und Limit für anonyme Anmeldungen pro IP: Token vor jeder Gast-Anmeldung, Skript erst beim ersten Schreiben, Limit im Dashboard (Paket 051). Magic-Link-Login schickt das Token mit, Skript erst beim Fokus ins Feld (Paket 057)
    - [x] Turnstile bei Gast-Anmeldung und Login, Secret in Supabase, Site Key lokal und am Worker (Paket 024). Offen: Limit pro IP im Dashboard unter Authentication, Rate Limits prüfen (Dima)
- [x] Migration: sieben Schema-Lücken aus Checkpoint A plus diese drei Entscheidungen, jede mit RLS-Test, beim LiveTrack-Link inklusive der Fälle fremder Host, Subdomain-Trick, `http`, Port und Zugangsdaten in der URL (`docs/decisions/2026-11-12-architektur.md`)
- [x] Datenschicht `src/lib/live/supabase.ts`: races/spots/messages/checkpoints laden und per Realtime abonnieren
  - [x] `subscribeRace` mit Tests gegen einen nachgebauten Client (Paket 018), gegen das echte Projekt geladen und abonniert. Für `telemetry` kam am 02.12. ein Ereignis echt an (Phase 2b). Offen: dasselbe für Spots oder Pinnwand, zwei Fenster auf und eine Nachricht schreiben (Dima)
- [x] Gast-Onboarding: anonym anmelden, Anzeigenamen setzen (ersetzt die Artifact-Profile) (Paket 024)
- [x] Schwebende Navigation mit Abschnittsmarkierung, Vollbildmenü mobil (Paket 033)
- [x] Hero mit Phase (vor dem Start, live, im Ziel) und phasenabhängiger Hauptaktion (Paket 029)
- [x] Statuskarte: km, Pace, Zielzeit-Prognose, "zuletzt gesehen" (Paket 027)
- [x] Interaktive 2D-Karte: Läufer, gelaufener Teil, Spots, Tippen setzt Spot, Neigen-Ansicht, Mobil-Labels (Paket 034: Tippen in der 3D-Draufsicht, SVG-Karte als Ersatz ohne 3D, Neigen macht die 3D-Ansicht)
- [x] Cheering Spots mit ETA, eigener Spot hervorgehoben, Konfetti bei Durchlauf (Paket 025)
- [x] Pinnwand mit Schnellnachrichten und "Gesehen"-Button (Pakete 024 und 026)
- [ ] Zwischenzeiten-Tabelle und Split-Eingabe (nur Dima)
  - [x] Tabelle mit offiziell, geschätzt, Plan und Prognose (Paket 028). Eingabe siehe nächster Punkt
  - [x] Eingabe und Liste mit Löschen für Admin und Crew (Paket 032). Offen: einmal echt eintragen und wieder löschen (Dima)
- [ ] Einstellungen (nur Dima): Start, Ziel, Zielzeit, Startnummer, Start/Ziel zurücksetzen. LiveTrack-Link nur setzen über `set_livetrack_link` (nur `https://livetrack.garmin.com`, Liste erlaubter Hosts in der Funktion), angezeigt wird über `livetrack_link_status` nur "hinterlegt ja/nein" mit Zeitpunkt, nie der Link (`docs/decisions/2026-11-12-architektur.md`)
  - [x] Oberfläche mit Magic Link über den Footer (Paket 032). Redirect-URLs gesetzt, echter Login auf der Vorschau geht (Dima, 22.12.). Offen: Startnummer eintragen, sobald sie da ist, und dabei das Speichern prüfen. Das Feld für den LiveTrack-Link ist seit 23.12. weg, LiveTrack liefert keine Daten (Phase 2b)
- [x] Simulation mit Geschwindigkeitsstufen: ersetzt durch das Replay mit 1×, 10× und 60× auf der Rennseite (Paket 017)
- [x] FAQ, Abschluss, Footer mit Quellen (Paket 033)
- [x] Fehlertexte aus dem Legacy übernehmen (Rate Limit, keine Rechte, offline)
  - [x] Texte als `errorText` in `src/lib/live/errors.ts` (Paket 019), angezeigt beim Schreiben als Gast, bei Spots, "Gesehen" und in den Einstellungen (Pakete 024 bis 032)

## Phase 2: Video-Niveau (docs/VISION.md, Abschnitte 1 bis 5)
Ziel: Die Seite, die man Leuten zeigt. Bauschritte aus Checkpoint B (`docs/decisions/2026-11-13-3d-konzept.md`), jeder ein eigener Commit. Fokus ist Barcelona 2027: Bis Schritt 5 wurde gegen Hamburg entwickelt, ab Schritt 6 wird gegen Barcelona entwickelt und gemessen. Hamburg bleibt Testfall mit echten Replay-Daten und Archivseite.
- [x] `node scripts/fetch-osm.ts hamburg-2026` auf dem Mac ausführen, `public/data/hamburg-2026/scene.json` committen
- [x] 1. **Szenendaten reparieren.** Ringe verketten, Löcher für Wasser und Gebäude, `scene.json` aus dem Cache neu erzeugen. Prüfpunkt: Tests mit einer Relation aus mehreren Teilstücken und einer Insel. Außenalster ist eine Fläche mit einem Loch. Datei unter 5 MB. Kontrollbild der Szene von oben als SVG, Elbe und Alster haben die richtige Form
- [x] 2. **Welt und Strecke** (`world.ts`). Gemeinsame Umrechnung, `osm.ts` nutzt sie. Prüfpunkt: Test: Start liegt bei 0/0, `at(km)` weicht höchstens 1 m von `latLngAt` ab, Richtung dreht an der Wende um. `scene.json` bleibt nach dem Umbau Byte für Byte gleich
- [x] 3. **Uhr und Replay-Quelle** (`clock.ts`, `source.ts`). Die Kopie von `toLocal` in `replay.ts` wird durch `makeLocal` ersetzt. Prüfpunkt: Test "Puls ist echt": bei 1:00:00 liefert die Quelle 174. Test "Jeder Messwert kommt an": 30 s bei 10× ergeben für jeden Messpunkt einen neuen km
- [x] 4. **Geometrie als reine Funktionen** (`geometry.ts`). Kacheln, Gebäude mit Löchern, Flächen. Prüfpunkt: Tests: Dreieckszahl einer bekannten Kontur, Höhe, Hof bleibt offen. Summe über alle Kacheln lag bei 300.000 bis 320.000 Gebäude-Dreiecken, seit Schritt 5b (vereinfachte Umrisse) bei 170.000 bis 185.000
- [x] 4b. **Barcelona als Szene.** `npm run new-race`: GPX-Datei rein, JSON mit Route, kumulierten km und Bounds raus. Barcelona-Strecke aus der offiziellen GPX-Datei. OSM-Szene für Barcelona. Prüfpunkt: Skalierung der GPX zwischen 0,98 und 0,99. Sagrada Família liegt bei km 13,9 ± 0,3. `/barcelona-2027` baut und zeigt die Strecke. OSM-Szene unter 5 MB und unter 800 kB gzip. Kontrollbild `/dev/scene` für Barcelona: Die Strecke liegt auf den Straßen, Hafen und Meer sind Wasserflächen, offene Ringe werden gemeldet
  - Budget Szene pro Rennen: `scene.json` höchstens 800 kB gzip, `trees.json` höchstens 200 kB gzip (`docs/decisions/2026-11-13-meer.md`)
  - [x] Längenunterschied geklärt: Die Strava-Route (`barcelona-strava.gpx`, 42,737 km) ist 408 m länger als die goandrace-Spur 2025 (`barcelona-2025.gpx`, 42,329 km). Der Unterschied wächst gleichmäßig um etwa 10 m pro km, größter Einzelsprung 17 m, kein doppelter Abschnitt. Ursache: Die Strava-Route folgt der OSM-Straßengeometrie, die goandrace-Spur hat 50 m Punktabstand und schneidet Kurven
- [x] 5. **Statische Szene** auf `/dev/view3d` mit freier Kamera. Boden, Wasser, Parks, Gebäude, Nebel, Licht, hell und dunkel. Prüfpunkt: Sichtprüfung gegen `frame-03.jpg`. Check "Gebäude sind aus OSM": Elbphilharmonie, Hauptbahnhof und Alsterhäuser an der richtigen Stelle, unterschiedlich hoch. Erste Messung von Dreiecken, Zeichenaufrufen und Zeit pro Bild, Ergebnis in diese Notiz
  - [x] Nachtrag: mit Barcelona wiederholen
- [x] 5b. **Budget Barcelona:** Umrisse mit 2 m vereinfacht, Hochhäuser ab 50 m bleiben voll. Übersicht 377.000 statt 926.000 Dreiecke (Ziel höchstens 400.000), Folgemodus 58.000 bis 65.000 statt 130.000 bis 143.000 (Ziel höchstens 120.000). Ergebnis in `docs/decisions/2026-11-13-3d-konzept.md`
- [x] 6. **Bäume** instanziert, nur in der Nähe. Prüfpunkt: Sichtprüfung gegen `frame-05.jpg`. Dreiecke im Folgemodus unter 120.000 (gemessen höchstens 102.237 an den dichtesten Stellen, Bäume bis 300 m Kameraabstand)
- [x] 7. **Streckenband** mit fließender Textur, gelaufener Teil kräftiger. Prüfpunkt: Bei km 12 endet der kräftige Teil unter dem Läufer. Sichtprüfung gegen `frame-04.jpg`
- [x] 8. **Kamera-Rig** (`camera.ts`) und Bedienleiste. Prüfpunkt: Tests: kein Sprung im Übergang, Schwenk an der Wende höchstens 60° pro Sekunde, Berührung bricht ab. Sichtprüfung beider Modi
  - [x] Zoom mit zwei Fingern beim Folgen, ohne die Kamera freizugeben (Abstand 100 bis 400 m, Paket 014)
- [x] 9. **Läufer** aus `figures.ts`, vom Replay bewegt, Größe je nach Abstand, Ring. Position über `toThree` aus `world.ts`. Prüfpunkt: In der Übersicht ist der Läufer mindestens 40 px hoch und fällt zuerst auf. Laufanimation passt zum Tempo
  - [x] Übersicht 40 bis 44 px statt 26, Streckenband unter dem Läufer statt darüber (Paket 039)
  - [x] Startnummer als Textur, aus Rennendaten oder Supabase, ohne Nummer kein Feld (Paket 054). HUD-Zeile mit Nummer und Block aus Supabase (Paket 058)
  - [x] Laufanimation passt zum Tempo: ohne Pace steht die Figur, Übergang 500 ms, feste Pose bei reduzierter Bewegung, gemessen bei 1× und 10× (Paket 059). Die Uhr schickt Schritte pro Minute, wie erwartet (Trainingslauf 29.12., Paket 073)
- [x] 10. **Labels** (`labels.ts`) über Läufer und Spots. Prüfpunkt: Check "Labels kleben" als Playwright-Test: Kamera per Skript schnell drehen und zoomen, Label weicht in jedem Bild höchstens 1 px vom Anker ab, keine Überdeckung
  - [x] Spot-Namen in der Übersicht beim Antippen (Paket 038)
  - [x] km-Marken im Folgemodus, ganze km in der Nähe des Läufers (Paket 040)
- [x] 11. **Spots:** Pins, Avatare als Grüppchen, Passieren, Konfetti, Meldung, Liste "Als Nächstes". Prüfpunkt: Check "Spots werden wirklich passiert" als Test: genau beim Überschreiten, nicht doppelt, auch beim Vorspulen über mehrere Spots
  - [x] Passieren mit Test, Meldung, Konfetti, "Als Nächstes" (Pakete 012, 015, 025). Zuschauer als eine Figur pro Spot, mehrere Konfetti gleichzeitig (Paket 038). Mit Spots bis 81 Zeichenaufrufe: Dima hat am 02.12. entschieden, die 60 gelten für die Stadt, Spots kommen dazu. Endgültig mit der Messung auf Dimas Handy (Schritt 15)
- [ ] 12. **HUD und Panel** mit Replay-Daten, mobil als Bottom Sheet. Prüfpunkt: Sichtprüfung gegen `frame-01.jpg` und `frame-05.jpg`, hell und dunkel, Desktop und Handy. Schrift nach `docs/DESIGN.md`
  - [x] Obere Leiste, Panel und Bottom Sheet auf `/dev/live` mit Replay-Daten, Sichtprüfung hell und dunkel, Desktop und Handy (`docs/decisions/2026-11-13-3d-konzept.md`)
  - [ ] Wetter, Live-Indikator, Avatar, Startzeit und letzter offizieller Split. Es fehlt nur noch der Avatar
    - [x] Startzeit in der Zeitzone des Rennens, letzter offizieller Split (nur live), Live-Punkt nur bei "gemessen" (Paket 065). Offen: Avatar, Entscheidung Dima (Foto im Repo oder Spalte `avatar_url`)
    - [x] Wetter im Replay: Open-Meteo, Renntag aus fester Datei, Karte nur auf der eigenen Strecke (Paket 030)
    - [x] Wetter vor dem Start und live über Supabase, nie direkt vom Browser zum Anbieter (Paket 031). Migration, Edge Function und Zeitplan alle 15 min laufen seit 25.11., mit einem Testrennen geprüft. Echte Zeilen für Barcelona ab 12.03.2027
- [ ] 13. **Replay-Steuerung** ersetzt die Simulation. Mischquelle mit Rückfall auf die Schätzung. Prüfpunkt: Check "Rückfall ohne Sprung" als Test: Telemetrie 60 s abschneiden, km läuft stetig weiter, Qualität wechselt auf "geschätzt", beim Wiederkommen kein Rücksprung
  - [x] Mischquelle mit Rückfall und Check "Rückfall ohne Sprung" als Test (`mixedSource`, `tests/mixed-source.test.ts`)
  - [ ] Schwelle für "geschätzt" nach dem Trainingslauf mit der Uhr festlegen (Paket 073). Live gelten vorläufig 90 s, Check und Demo nehmen 30 s
  - [x] Replay-Steuerung auf der Rennseite (Paket 017)
- [x] 14. **Wahrzeichen:** Sagrada Família modellieren, OSM-Klotz an der Stelle entfernen. Prüfpunkt: Sichtprüfung: ein Gebäude, kein doppeltes
  - [x] Modell mit 14 Türmen, Jesusturm 172,5 m, OSM-Relation beim Bauen der Szene ausgelassen (Paket 042)
  - [x] Gaudís Formen: runde Türme, bunte Apostel-Spitzen, Kreuz und Stern, Stein in `--landmark` (Paket 043)
  - [x] Im Folgemodus sind die Türme nicht zu sehen, sie ragen oben aus dem Bild. Kamera am Wahrzeichen (Paket 047). Zeichenaufrufe im Moment bis 89 (Handy 67), von Dima am 02.12. angenommen bis zur Messung in Schritt 15
- [ ] 15. **Einbau in die Rennseite.** Nachladen beim Sichtbarwerden, 2D-Karte als Platzhalter, Rückfall ohne WebGL und bei reduzierter Bewegung. Prüfpunkt: Bundle unter 250 kB gzip aus dem Build. Layout-Verschiebung 0 per Playwright. 60 Bilder pro Sekunde im Folgemodus auf Dimas Handy. Roadmap-Punkte von Phase 2 abhaken
  - [x] Einbau mit Nachladen, 2D-Karte als Platzhalter, Rückfall ohne WebGL. 3D-Bundle 165 kB gzip, Skript der Rennseite 1,2 kB. Layout-Verschiebung 0 per Playwright (Paket 017)
  - [ ] 60 Bilder pro Sekunde im Folgemodus auf Dimas Handy. Die Vorschau ist online, die Messung fehlt. Auf Dimas Mac 120 (PR 5)
  - [x] Supabase lädt nach dem load-Event nach, eigener Posten im Bundle-Wächter: erstes Laden 22,5 kB (vorher 75,9), Supabase 55,4 kB, nach 3D ohne Supabase 197,0 kB, gemessen mit echter `.env` (Paket 063)

## Phase 2b: Echte Live-Daten (VISION 6)
- [x] Auf dem Mac prüfen, was ein geteilter Garmin-LiveTrack-Link liefert (Felder, Takt, Verzögerung), Ergebnis in `docs/decisions/2026-12-03-livetrack-messung.md`: Abruf ohne die Seite gibt 403, kein Poller
- [x] Uhr als Quelle: Connect-IQ-Datenfeld auf der FR 970 schickt Position, Puls und Kadenz an die Edge Function `connectiq` (Paket 073). Trainingslauf am 29.12. bestanden
- [ ] Client: frische Telemetrie vor Schätzung, nahtloser Rückfall, Quelle und Alter im HUD
  - [x] Live-Modus ab Start, Telemetrie per Realtime, kein Rücksprung bei Nachlieferung, Alter im HUD, mit Testzeilen geprüft (Paket 048)
  - [x] Gegen echtes Supabase geprüft (02.12.): Live-Modus ab Start, Realtime-Insert ohne Neuladen
  - [x] Verzögerung und Schwelle nach dem Trainingslauf festgelegt: 30 s und 60 s bleiben (Paket 073). Paket 037 ist durch die Messung vom 03.12. überholt
  - [x] Puls, Kadenz und Höhe hinter dem neuesten Punkt halten, solange "gemessen"
  - [x] Ohne Telemetrie folgt die 3D-Ansicht den Checkpoints wie die Statuskarte, Überblenden ohne Rücksprung (Paket 058)
  - [x] Telemetrie-Status für Dima in den Einstellungen: kommt an, seit wann nichts, Zeilen in 10 min (Paket 060)
  - [x] Zweite Quelle Handy: Overland schickt an die Edge Function `phone`, Filter auf dem Server (Rennfenster, 300 m, Zukunft, Genauigkeit), feste Rangfolge LiveTrack vor Connect IQ vor Handy vor Replay (Paket 072). LiveTrack fällt als Quelle weg, vorn steht damit die Uhr
  - [x] Overland als Ersatz wird nicht eingerichtet (Dima, 29.12.). Der Code der Function `phone` bleibt liegen, `connectiq` nutzt Filter und Strecke daraus. Einrichten ginge später nach `docs/decisions/2026-12-02-handy-quelle.md`
  - [x] Puls und Splits bleiben über einen Quellenwechsel erhalten, auch nach dem Ziel: Die Statistik nimmt alle Quellen des Rennens, die Ansicht folgt weiter einer (Paket 074)
- [x] Replay-Schreiber für Proben ohne Lauf: `scripts/replay-to-telemetry.ts` (Paket 052). Generalprobe 02.12. gegen Supabase bestanden: Barcelona 10×, Ausfall 300 bis 480 s mit Nachlieferung
- Generalprobe: siehe Plan oben

## Phase 3: Neues Rennen in 10 Minuten
- [x] Landmarks und Wasserstellen per kleiner Konfig ergänzen: `landmarks`, `waterKm` und `seaKm` in `scripts/races/<slug>.json` (Paket 035). Barcelona: 15 Stellen aus dem offiziellen Plan 2026 (Paket 061), Abgleich mit dem Racebook 2027 offen. Sichtbar als Tropfen auf der 2D-Karte und als Tische in 3D (Paket 064)
- [x] Performance-Budget an Barcelona prüfen
  - [x] Gemessen 25.11. (Paket 035): `scene.json` 442 kB und `trees.json` 138 kB gzip, 3D-Code 164 kB gzip, Übersicht 382.055 Dreiecke, alles unter den Grenzen. Folgemodus alle 300 s des Replays bei 1280 × 800: 34.820 bis 141.348 Dreiecke, über 120.000 bei km 21,0 (133.993), 40,5 (141.348) und 41,4 (122.142). Seit Paket 036 erledigt: am 02.12. höchstens 93.455, Wächter `e2e/follow-budget.e2e.ts` (Paket 066)
  - [x] Folgemodus unter 120.000: zwei Kachelstufen, im Folgemodus bis 89.724 Dreiecke und 60 Aufrufe an 287 Stellen (Paket 036). 60 Bilder pro Sekunde siehe Schritt 15
- [x] Mehr Details aus der Karte: 14 Wahrzeichen, Strand, Straßen, Dächer (PR 12, `docs/decisions/2026-12-23-wahrzeichen-barcelona.md`)
- [x] Strecke am Meer (km 27 bis 30, gemessen gegen OSM-Küstenlinie, Grenze 300 m) hervorheben (Sagrada Família siehe Schritt 14). Gemessen km 26,93 bis 30,10, dazu 23,38 bis 24,75 und 38,57 bis 39,12, im FAQ genannt (Paket 035, `docs/decisions/2026-11-25-meer-abschnitt.md`). Band als Säume in `--sea` in 3D und 2D (Paket 053)

- [x] Fester Ablauf für ein neues Rennen mit Prüfung vor dem Schreiben und Bericht am Ende: `scripts/add-race.ts` (Paket 078). Offen: ein grüner Lauf am Mac mit dem OSM-Cache

## Phase 4: Live gehen
- [x] Neues Design: ruhiger, Vorbild apple.com, eigenes Blau, 3D-Ansicht randlos (PR 5, gemergt 22.12., `docs/decisions/2026-12-22-apple-look.md`). Offen: auf einem echten iPhone ansehen
- [ ] Datenschutz und Impressum: klären, was eine öffentliche Seite mit Live-Standort, Gästen und Turnstile braucht, dann einbauen
  - [x] Seiten `/impressum` und `/datenschutz` mit Links im Footer (PR 7, `docs/decisions/2026-12-22-rechtliches.md`). Ohne `LEGAL_*` zeigen sie Platzhalter und "Entwurf"
  - [x] Löschfrist: 48 Stunden nach dem Rennen (Dima, 01.01.), die Datenbank löscht von selbst (`docs/decisions/2027-01-01-loeschfrist.md`). Die Migration ist noch nicht eingespielt
  - [ ] Angaben eintragen (Dima)
- [ ] `phase-2` nach `main` mergen, damit die Production-Adresse den neuen Stand zeigt (PR 1, Dima)
- [x] Hosting festlegen und `site` in `astro.config.mjs` setzen: Cloudflare Worker `race-tracker` mit statischen Assets (`wrangler.jsonc`), Production aus `main`, andere Branches als Preview unter `<branch>-race-tracker.dmitrij-helmer.workers.dev`
- [x] Revision vor der Beta: Sicherheit, Logik am Renntag, Texte. Spots nur noch Name und km änderbar, Live-Daten laden auch bei hängendem `load`-Event und nach Netzfehlern, kein Demo-Sprung im Ziel (`docs/decisions/2026-12-02-revision.md`)
- [x] CI: check, test, build, Audit, Secret- und SAST-Scan in `.gitlab-ci.yml` (GitLab statt GitHub Actions)
  - [ ] Der SAST-Job brach wegen drei Fehlalarmen ab, repariert (PR 3). Offen: Dima pusht `phase-2` zu GitLab, dann ein grüner Lauf dort
- [x] Env-Variablen im Hosting setzen (Build-Variablen am Worker: `NODE_VERSION`, `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`)
- [x] OG-Bild pro Rennen: `public/og/<slug>.png` aus `scripts/og-images.ts`, Meta-Tags im Build (Paket 055). Offen: Vorschau in WhatsApp nach dem Deploy auf `main` prüfen
- [ ] Meldungen aufs Handy bei Meilensteinen und freiwillige Google-Anmeldung (Paket 081). Der Code ist fertig und bleibt unsichtbar, bis er eingerichtet ist. Supabase und Zeitplan sind seit dem 23.12. eingerichtet. Startmeldung auf dem iPhone geprobt. Anmeldung mit Google ebenso. Offen: Meldungen unterwegs bei der Probe in Barcelona. Klappt es dort nicht gut, im Februar auf Mail umsteigen (`docs/decisions/2026-12-22-gaeste-push.md`)

## Später
- [x] Ergebnisseite nach dem Rennen: Strecke eingefärbt nach Puls oder Pace, Abschnitte mit Zeiten (VISION 5, Pakete 079 und 080, `docs/decisions/2026-12-18-ergebnisseite.md`). Zu sehen auf der Hamburg-Seite
- [x] Wahrzeichen noch genauer nachbauen (Dima, 23.12.): Sagrada Família, Torre Glòries und Arc de Triomf nach Fotos (Pakete 082 bis 086, PR 19, `docs/decisions/2026-12-23-wahrzeichen-detail.md`). Die anderen Bauten sind unverändert. Im Folgemodus sind an der engsten Stelle nur noch rund 200 Dreiecke frei, mehr Detail geht deshalb vor allem über den Shader
- [ ] Eigene Domain (Idee). Dann `site` in `astro.config.mjs`, Turnstile und die Redirect-URLs in Supabase nachziehen
- [ ] PWA mit Offline-Karte
- [x] Hamburg-Wahrzeichen (später, optional): Elbphilharmonie aus dem Legacy portieren, OSM-Klotz an der Stelle entfernen (Paket 067). Nicht gemacht: Teilhöhen der Gebäude-Relationen (u. a. Kunsthalle), bräuchte einen neuen Overpass-Lauf
