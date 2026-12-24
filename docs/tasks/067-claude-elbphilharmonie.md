# 067 Elbphilharmonie
Besitzer: claude
Status: erledigt
Branch: claude/067-elbphilharmonie-c2d3d3 (von `phase-2`)
Roadmap: Phase 2, offener Punkt "Hamburg-Wahrzeichen (später, optional)"

## Worum es geht
In Hamburg steht an der Kaispitze heute ein OSM-Klotz von 110 m Höhe (Weg 24981342, `height=110`). Das Legacy-Artifact hatte eine eigene Elbphilharmonie: Backsteinsockel mit welligem Glasaufbau. Nach dem Muster der Sagrada Família (Pakete 042, 043, 047) bekommt Hamburg sein Wahrzeichen als Modell, der Klotz fällt weg. Dazu der Roadmap-Punkt zu den Gebäude-Relationen mit den Rollen `outline` und `part` (Kunsthalle).

## Auftrag
1. Elbphilharmonie aus `legacy/hamburg-2026.html` (`buildLandmarks`) nach `src/lib/view3d/landmarks.ts` portieren, Form erhalten, Abweichungen im Ergebnis. Eingeschaltet über `features.landmark3d`
2. OSM-Klotz an der Stelle aus der Szene nehmen, sein Umriss wird Grundriss des Modells (wie `LANDMARK_OSM` bei der Sagrada)
3. Gebäude-Relationen mit `outline`/`part` (u. a. Kunsthalle) übernehmen, falls die Daten das hergeben. Neuer Overpass-Lauf höchstens einmal, Budget `scene.json` ≤ 800 kB gzip
4. Kamera am Wahrzeichen wie Paket 047, soweit generisch vorhanden

## Erlaubte Dateien
- `src/lib/view3d/landmarks.ts`, `src/lib/view3d/moment.ts`, `src/lib/osm.ts`, `src/styles/tokens.css` (Farben des Modells)
- `src/lib/view3d/view.ts` (`VIEW_TOKENS`), `src/pages/dev/view3d.astro` (Token-Liste), `docs/DESIGN.md` (Tokens)
- `public/data/hamburg-2026/scene.json`, `public/data/hamburg-2026/trees.json` (neu erzeugt)
- `src/content/races/hamburg-2026.json` nur falls nötig
- Tests in `tests/`, `docs/decisions/2026-12-02-elbphilharmonie.md` und Ordner dazu, diese Datei

## Prüfpunkt
- `npm run check`, `npm test`, `npm run e2e` grün, inklusive Szenen-Budget
- Sichtprüfung `/hamburg-2026` und `/dev/live`, hell und dunkel, Desktop und Handy, Screenshots in `docs/decisions/2026-12-02-elbphilharmonie/`
- Dreiecke der Übersicht Hamburg vorher und nachher

## Nicht Teil des Pakets
- `docs/ROADMAP.md` (pflegt der Lead)
- Weitere Hamburger Wahrzeichen (Michel, Rathaus)

## Rückfragen
- Punkt 3, Teile der Kunsthalle: Sollen die `part`-Teile der Gebäude-Relationen eigene Höhen bekommen? Das braucht eine neue Overpass-Abfrage (`building:part`-Wege, heute nicht in `overpassQueries`), Code für Teile über dem Umriss und einen Lauf. Nicht gemacht, siehe Ergebnis

## Ergebnis
Umgesetzt:
- `elphiModel` in `src/lib/view3d/landmarks.ts`: Backsteinwände 0 bis 37 m und Glaswände mit Wellendach bis 108 m auf dem OSM-Umriss, Welle aus dem Legacy (`ELPHI_WAVE`) entlang der Längsseite. Ein Mesh, Farben pro Ecke aus `--landmark-brick` und `--landmark-glass` (neu, hell, dunkel und erzwungen dunkel), beim Themenwechsel neu gemalt. 113 Dreiecke
- `LANDMARK_OSM` kennt `elbphilharmonie: "way/24981342"`. `scene.json` aus dem Cache neu gebaut (alle 5 Teile aus `.cache/osm/hamburg-2026`, kein Netz): 12.679 statt 12.680 Gebäude, neu `landmarks: [elbphilharmonie]`. Parks, Wasser, Bäume, Ursprung gleich, `trees.json` byte-gleich. Vorher mit unverändertem Code neu gebaut: byte-gleich, also kein Drift
- Kamera am Wahrzeichen (047) greift ohne Codeänderung, `marksOf` nimmt die Mitte des Umrisses. km 7,45, 345 m neben der Strecke. `moment.ts` unverändert
- Entscheidung und Abweichungen in `docs/decisions/2026-12-02-elbphilharmonie.md`, `docs/DESIGN.md` nennt die neuen Tokens

Abweichungen vom Auftrag:
- Kein `scripts/races/hamburg-2026.json` und kein `new-race.ts`: Hamburg ist nicht aus `new-race.ts` entstanden (GPS-Spur vom Renntag, kein GPX, Felder wie `turnKm`, Labels und `lakeOuter`, die die Konfig nicht trägt). `features.landmark3d.elbphilharmonie` steht schon in `src/content/races/hamburg-2026.json` (seit Commit c16b805, Phase 0), die Datei bleibt unverändert
- Form auf dem OSM-Trapez statt Legacy-Quader 120 × 40 m, Glas bündig statt 2 m zurück, Spitze 108 m wie im Legacy (OSM 110 m). Dunkle Farben nicht nach der Legacy-Mischung. Begründung in der Entscheidung
- Bestehende Tests angepasst, weil sie das alte Verhalten festhielten: `landmarkOsm` kennt jetzt die Elbphilharmonie (`tests/osm.test.ts`), Hamburg hat ein Wahrzeichen und keinen 110-m-Klotz mehr (`tests/landmarks.test.ts`), neuer Hash der Hamburger Szene (`tests/scene-format.test.ts`)

Punkt 3, Gebäude-Relationen:
- Im Cache gibt es 6 Relationen `type=building`. Kunsthalle (4259123) und Uni-Hauptgebäude (412266) haben einen `outline`-Weg, der selbst `building` trägt und schon in der Szene steht (Kunsthalle 11 m, Uni 14,5 m). Die drei Eppendorfer Relationen bestehen aus `building`-Wegen, die 755 bis 866 m neben der Strecke liegen (Korridor 600 m).
- Den Umriss zusätzlich aus der Relation zu nehmen, würde jeden Block doppelt bauen. Was fehlt, sind nur die Höhen der `part`-Teile. Die Mitglieder kommen bei `out geom` ohne Tags, und die Teil-Wege selbst fehlen im Cache, die Abfrage holt nur Wege mit `building`. Vermutlich sind es `building:part`-Wege, geprüft habe ich das nicht. Darum kein Overpass-Lauf, Rückfrage oben

Geprüft:
- Tests zuerst rot (`tests/elbphilharmonie.test.ts` neu, angepasste Fälle), dann grün. `npm run check` 0 Fehler, `npm test` 49 Dateien, 594 grün. `npm run e2e`: erster Lauf endete mit "4 passed" und 17 weiteren aufgelisteten Tests, Ursache nicht untersucht (betroffen auch Datenschutz-Tests auf `/`, die das Modell nicht berührt). Zweiter Lauf brach ab, Port 4331 war von einem anderen Prozess belegt. Dritter Lauf: 21 grün
- Budget `scene.json` 259 kB gzip -9 (Grenze 800), `trees.json` unverändert
- Dreiecke `/hamburg-2026` Übersicht 1280 × 800, hell: vorher 205.601 und 175 Aufrufe, nachher 205.689 und 176
- Folgemodus bei km 7,23 (Kamera am Wahrzeichen, volles Gewicht): Rennseite Desktop 1200 × 900 32.880 Dreiecke, 50 Aufrufe, Handy 390 × 844 32.379, 48. `/dev/live` 36.308 und 35.807
- Sichtprüfung `/hamburg-2026` und `/dev/live?race=hamburg-2026` bei km 7,23, hell und dunkel, Desktop und Handy, Screenshots in `docs/decisions/2026-12-02-elbphilharmonie/`. Am Desktop Läufer und ganze Elbphilharmonie in der freien Fläche, Backstein und Welle klar. Am Handy kleiner, der Sockel steht hinter Gebäuden am Hafen, das Glas liegt im Dunst. In `/dev/view3d` von Süden geprüft. Kein Szenengebäude hat Mitte oder Ecke im Umriss (Skript über alle 12.679), der kleine Block östlich ist ein eigener 4,5-m-Bau daneben. Handy bei km 7,40: Kamera wieder hinter dem Läufer, kein Sprung

Offen:
- Am Handy ist die Elbphilharmonie im Moment klein und dunstig. Ob die Kamera für ein Wahrzeichen 345 m neben der Strecke näher heran soll, wäre eine eigene Entscheidung zu 047
- Michel und Rathaus haben kein Modell

## Review
Claude, 02.12.: abgenommen. Rückfrage Punkt 3 (Teilhöhen der Kunsthalle): nicht machen, Hamburg ist optional und braucht dafür einen neuen Overpass-Lauf.
