# 078 Neues Rennen anlegen
Besitzer: claude
Status: offen
Branch: claude/078-neues-rennen (von `phase-2`)
Roadmap: Phase 3, "Neues Rennen in 10 Minuten"

## Worum es geht
Dima hat am 18.12. entschieden, dass "neues Rennen anlegen" ein fester Ablauf wird (`docs/decisions/2026-12-18-agentensystem.md`, "Übernommen", Punkt 6). Die Werkzeuge dafür gibt es fast alle. Was fehlt, ist die feste Reihenfolge, eine Prüfung vor dem Schreiben und ein Bericht am Ende. Dieses Paket baut den Ablauf. Es legt kein neues Rennen an.

Risiko hoch: Das Paket ändert eine Zeile in einer Tabu-Datei (`src/lib/view3d/geometry.ts`) und erzeugt eine Datei unter `supabase/functions/`. Der Gegenleser liest das Paket, bevor jemand baut.

So läuft es heute, gelesen am 18.12. (Stand `f1f469e`, Tor-Skript auf `phase-2` bei `431b189`):

1. **GPX besorgen** und nach `.cache/courses/` legen. Von Hand. GPX bleiben außerhalb des Repos (`scripts/new-race.ts` Zeile 4, `.gitignore`). In einem frischen Worktree fehlt `.cache/` (Paket 061, Abweichung)
2. **Konfig** `scripts/races/<slug>.json` von Hand schreiben. Felder: `scripts/new-race.ts` Zeilen 11 bis 24, Muster `scripts/races/barcelona-2027.json`. Koordinaten der Landmarks aus OSM, Wasserstellen nur aus einer Quelle des Veranstalters (Paket 061)
3. **Strecke:** `npm run new-race scripts/races/<slug>.json` schreibt `src/content/races/<slug>.json`. Gibt es. Die Skalierung wird nur ausgegeben (Zeile 67), niemand prüft sie. Der Slug wird nicht gegen die Regel der Datenbank geprüft (`supabase/migrations/20261112000000_init.sql` Zeile 50)
4. **Szene:** `node scripts/fetch-osm.ts <slug>` schreibt `public/data/<slug>/scene.json` und `trees.json`. Gibt es. Der Abruf geht nur am Mac (`docs/ROADMAP.md`, Phase 0, letzter Punkt). Der Cache liegt fest unter `.cache/osm/<slug>/` (Zeile 52). Einen Lauf ohne Netz gibt es nicht: Fehlt ein Teil im Cache, fragt das Skript Overpass
5. **Meer:** `node scripts/sea-km.ts <slug>` gibt die Abschnitte aus. Gibt es. Die Ausgabe kommt von Hand nach `seaKm` in die Konfig (Zeile 3), danach läuft Schritt 3 noch einmal (Paket 035, Auftrag 3)
6. **Streckenkopie für das Handy:** `course.route` von Hand nach `supabase/functions/phone/routes.ts` kopieren (dort Zeile 3). Sonst wird `tests/phone-ingest.test.ts` rot (Zeilen 191 bis 197)
7. **Vorschaubild:** `node scripts/og-images.ts` schreibt `public/og/<slug>.png`. Gibt es, aber immer für alle Rennen (Zeilen 12 bis 14). Ohne Bild wird `tests/og.test.ts` rot
8. **Prüfen:** `npm run check`, `npm test`, `npm run build`, `npm run e2e`. Gibt es, mit vier Lücken für ein neues Rennen:
   - Ein Rennen ohne `scene.json` besteht jeden Test (`tests/scene-budget.test.ts` Zeilen 13 bis 23). Die Seite zeigt dann still nur die 2D-Karte (`src/pages/[race].astro` Zeile 38)
   - Die Dreiecke der Stadt sind nur für Barcelona festgehalten (`tests/geometry.test.ts` Zeilen 197 bis 205). Genau dieses Budget hat Barcelona einmal gerissen (926.165 statt 400.000, `docs/decisions/2026-11-13-3d-konzept.md`)
   - Drei Browser-Checks nennen die Rennen fest: `e2e/race-page.e2e.ts` Zeile 5, `e2e/bundle.e2e.ts` Zeile 37, `e2e/privacy.e2e.ts` Zeile 3. Ein neues Rennen prüfen sie nicht
   - Die Dreiecke im Folgemodus misst nur `e2e/follow-budget.e2e.ts` und nur an vier Stellen in Barcelona (Zeilen 24 und 31)
9. **Sichtprüfung:** Kontrollbild `/dev/scene` (Roadmap, Schritt 4b) und die Rennseite hell und dunkel, Desktop und Handy (`CLAUDE.md`). Von Hand
10. **Nur Dima:** Zeile in `public.races` (`README.md`, "Neues Rennen", `distance_km` ist Pflicht seit `20261113000000_phase1.sql` Zeilen 30 bis 32). Wetterpunkt setzen (Paket 031, "Für Dima", Schritt 2). Edge Function `phone` neu deployen, weil sie die Streckenkopie mitnimmt (`docs/decisions/2026-12-02-handy-quelle.md`, "Einrichten", Schritt 3). In Overland den Receiver Endpoint auf das neue Rennen stellen, der Slug steht dort in der Adresse (dieselbe Notiz, Schritt 5). Merge und Push macht der Integrator

Nicht Teil des Anlegens, weil erst nach dem Rennen möglich: `scripts/fetch-weather.ts` (Wetter vom Renntag), `scripts/streams-to-replay.ts` und `scripts/course-from-track.ts` (Aufzeichnung).

Gemessen am 18.12. im Worktree, mit GPX und OSM-Cache aus dem Hauptordner kopiert, ohne Netz:
- `node scripts/new-race.ts scripts/races/barcelona-2027.json`: 773 auf 200 Punkte, GPX 42,737 km, Skalierung 0,9873, Sagrada Família 59 m und Fòrum 146 m neben der Strecke. `git status --short` danach leer
- `node scripts/fetch-osm.ts` für beide Rennen: alles aus dem Cache, 2,3 s und 1,7 s, `git status --short` leer
- `node scripts/og-images.ts`: 4 s, beide Bilder bytegleich. Das ist eine Beobachtung mit dem heute installierten Chrome, keine Zusage
- `OSM_CACHE=… node scripts/sea-km.ts barcelona-2027`: `[[23.38,24.75],[26.93,30.1],[38.57,39.12]]`, gleich der Konfig
- gzip wie im Wächter (`gzipSync`): Barcelona `scene.json` 449.966 Bytes, `trees.json` 139.223. Hamburg 263.473 und 89.878
- Dreiecke der Stadt, gezählt wie in `tests/geometry.test.ts` Zeilen 200 bis 205: Barcelona 378.236, Hamburg 201.256
- `src/lib/view3d/geometry.ts` lädt in Node nicht: Zeile 7 importiert `./world` ohne Endung. Mit `./world.ts` lädt es und liefert dieselben Zahlen

Lies vorher:
- `scripts/new-race.ts`, `scripts/fetch-osm.ts`, `scripts/lib/osm-fetch.ts`, `scripts/sea-km.ts`, `scripts/og-images.ts`
- `scripts/gate.ts` und `scripts/lib/gate.ts`: so sind Ablauf und reine Funktionen hier getrennt
- `tests/scene-budget.test.ts`, `tests/og.test.ts`, `tests/geometry.test.ts` ab Zeile 197, `e2e/og.e2e.ts` Zeilen 8 bis 10

## Auftrag
Zwei neue Dateien: reine Funktionen in `scripts/lib/add-race.ts`, der Ablauf in `scripts/add-race.ts`. Der Ablauf startet die vorhandenen Skripte als Kindprozesse in fester Reihenfolge, so wie `scripts/gate.ts` es mit `npm` tut. `scripts/new-race.ts` und `scripts/sea-km.ts` bleiben unverändert. Kommentare im Code auf Englisch, Ausgaben auf Deutsch.

Aufruf: `node scripts/add-race.ts <konfig.json> [--fetch]`. Ohne `--fetch` stellt der Ablauf keine Anfrage an Overpass. Der Cache liegt unter `OSM_CACHE`, sonst unter `.cache/osm`. Der Pfad der GPX steht in der Konfig.

### Reine Funktionen (`scripts/lib/add-race.ts`)
- `checkConfig(cfg: unknown): string[]`: Fehler als Sätze, leer heißt in Ordnung. Wirft nie. Geprüft wird nur, was später still schiefgeht, den Rest prüft das Zod-Schema im Build:
  - `race.slug` passt auf `/^[a-z0-9-]{3,64}$/` (Regel der Tabelle `races`)
  - `race.runner` 1 bis 40 Zeichen, `race.title`, `race.city` und `source` nicht leer
  - `race.distanceKm` größer 0 und höchstens 250, `race.targetSec` ganzzahlig von 600 bis 36000, `race.bib` und `race.block` höchstens 12 Zeichen (Grenzen der Tabelle)
  - `race.plannedStart` ist ein gültiger Zeitpunkt mit `Z`, `race.timezone` kennt `Intl`, `race.date` ist der Tag von `plannedStart` in dieser Zeitzone
  - `toleranceM` größer 0, `gpx` ein nicht leerer Text
  - jedes `landmarks[].at` ist `"start"`, `"finish"` oder ein Paar aus zwei Zahlen
  - `waterKm` steigt streng an und liegt zwischen 0 und `distanceKm`. In jedem Paar von `seaKm` ist der erste Wert kleiner als der zweite, beide liegen zwischen 0 und `distanceKm`
- `checkScale(rawKm: number, distanceKm: number): string | null`: `null`, wenn `distanceKm / rawKm` zwischen `SCALE_MIN = 0.97` und `SCALE_MAX = 1.02` liegt (Grenzen eingeschlossen). Sonst ein Satz mit Skalierung auf vier Stellen, GPX-Länge und Distanz
- `landmarkOffsets(landmarks: { name: string; at: "start" | "finish" | LatLng }[], course: { route: LatLng[]; landmarks: { idx: number }[] }): { name: string; offM: number }[]`: für jeden Eintrag mit Koordinaten der Abstand in Metern zum Streckenpunkt `route[idx]` des Eintrags mit gleichem Index. Grenze `LANDMARK_MAX_M = 500`
- `seaDiff(config: [number, number][], measured: [number, number][]): string | null`: `null` bei gleichem Inhalt. Sonst ein Satz mit der fertigen Zeile für die Konfig, zum Beispiel `"seaKm": [[23.38,24.75],[26.93,30.1],[38.57,39.12]]`. Sind keine gemessen und stehen welche in der Konfig, sagt der Satz das
- `routesModule(races: { slug: string; route: LatLng[] }[]): string`: der ganze Text von `supabase/functions/phone/routes.ts`. Rennen nach Slug sortiert, eine Zeile pro Rennen in der heutigen Form `  "<slug>": <JSON.stringify(route)>,`. Kopfzeilen 1 und 2 wie heute, Zeile 3 neu: `// Generated by scripts/add-race.ts from src/content/races/*.json. Do not edit by hand.`
- `cityTriangles(scene: SceneData): number`: Gebäude über `groupTiles` und `buildingMesh`, dazu `areaMesh` für Wasser und Grün, gezählt wie in `tests/geometry.test.ts` Zeilen 200 bis 205
- `budgetLines(m: { sceneGzip: number | null; treesGzip: number | null; ogBytes: number | null; cityTriangles: number | null }): { name: string; value: string; limit: string; ok: boolean }[]`: vier Zeilen. `null` heißt Datei fehlt: `value` ist `"fehlt"`, `ok` ist falsch. Grenzen wie in den Wächtern, als benannte Konstanten mit Verweis im Kommentar: `scene.json` höchstens 800 × 1024 Bytes gzip, `trees.json` höchstens 200 × 1024, Vorschaubild unter 300 × 1024 Bytes, Stadt unter 380.000 Dreiecken. Werte in kB mit einer Nachkommastelle und Komma, Dreiecke mit Tausenderpunkt
- `raceRowSql(race: { slug: string; runner: string; plannedStart: string; targetSec: number; bib?: string; block?: string; distanceKm: number; course: { bounds: { n: number; s: number; w: number; e: number } } }): string`: zwei Anweisungen. Einfache Anführungszeichen in Texten werden verdoppelt. Der Wetterpunkt ist die Mitte der Bounds auf vier Stellen (Paket 031). Für Barcelona genau:
  ```sql
  insert into public.races (slug, runner_name, planned_start, target_sec, bib, start_block, distance_km)
  values ('barcelona-2027', 'Dima', '2027-03-14T07:30:00Z', 13500, null, null, 42.195)
  on conflict (slug) do nothing;
  update public.races set weather_lat = 41.3986, weather_lng = 2.1843 where slug = 'barcelona-2027';
  ```
- `reportText(r: { slug: string; steps: StepResult[]; files: { path: string; exists: boolean }[]; budget: { name: string; value: string; limit: string; ok: boolean }[]; sql: string; routesChanged: boolean; waterCount: number }): string`: Markdown mit den Überschriften `## Bericht <slug>`, `### Schritte`, `### Erzeugt`, `### Budgets`, `### Für Dima`, `### Nicht geprüft`. `StepResult` ist `{ name: string; state: "bestanden" | "rot" | "ausgelassen"; detail: string }`. Pro Schritt eine Zeile, bei `rot` darunter `detail` als Codeblock
  - "Erzeugt": eine Zeile pro Pfad in `files`, bei `exists` falsch mit dem Zusatz "fehlt". Die Liste ist die Dateiliste für das Paket des Rennens
  - "Für Dima": das SQL mit dem Hinweis, dass die zweite Anweisung die Migration `20261125000000_weather.sql` braucht. Bei `routesChanged` die Zeile, dass die Edge Function `phone` neu deployt werden muss (ohne JWT-Prüfung, Verweis auf `docs/decisions/2026-12-02-handy-quelle.md`). Immer die Zeile, dass der Receiver Endpoint in Overland auf `?race=<slug>` enden muss (dieselbe Notiz, Schritt 5). Bei `waterCount` 0 die Zeile "Wasserstellen: keine in der Konfig"
  - "Nicht geprüft", immer dieselben vier Zeilen: Dreiecke im Folgemodus (Grenze 120.000, `e2e/follow-budget.e2e.ts` kennt nur Barcelona), 60 Bilder pro Sekunde auf Dimas Handy, Sichtprüfung von `/dev/scene` und der Rennseite, Vorschau in WhatsApp nach dem Deploy

### Ablauf (`scripts/add-race.ts`)
Sieben Schritte. Ist `konfig` rot, wird nichts geschrieben und der Rest ist `ausgelassen`. Danach hält ein roter Schritt die späteren nicht an. Fehlt einem Schritt seine Eingabe, ist er rot und nennt die Datei.
1. `konfig`: Konfig lesen, `checkConfig`. GPX lesen (`parseGpx`), mit `trackToCourse` die Länge messen, `checkScale`. Rot auch, wenn die GPX fehlt oder weniger als zwei Punkte hat. Alle Fehler werden gesammelt und stehen zusammen im Detail
2. `strecke`: `node scripts/new-race.ts <konfig>`. Danach `landmarkOffsets`, rot bei einem Abstand über `LANDMARK_MAX_M`. Im Detail stehen Punkte, Skalierung und die Abstände
3. `szene`: `node scripts/fetch-osm.ts <slug> --offline`, mit `--fetch` ohne `--offline`. Rot bei Exit-Code ungleich 0. Im Detail steht die letzte Zeile der Ausgabe und die Zahl der Warnungen
4. `meer`: Küstenwege aus `<Cache>/<slug>/coastline.json`, `kmNearLines` mit 300 m wie `scripts/sea-km.ts`, dann `seaDiff` gegen `seaKm` der Konfig. Nach dem Eintragen der gemeldeten Zeile läuft der Ablauf noch einmal
5. `handy`: `routesModule` über alle Dateien in `src/content/races/`, schreiben nur bei Unterschied. Im Detail steht "unverändert" oder "neu geschrieben"
6. `bild`: `node scripts/og-images.ts <slug>`
7. `budget`: Größen mit `gzipSync` wie in `tests/scene-budget.test.ts` Zeile 44, `cityTriangles` aus der entpackten Szene, dann `budgetLines`. Rot, sobald eine Zeile nicht `ok` ist

Am Ende `reportText` auf stdout. `files` sind diese fünf Pfade, geprüft mit `existsSync`: `src/content/races/<slug>.json`, `public/data/<slug>/scene.json`, `public/data/<slug>/trees.json`, `public/og/<slug>.png`, `supabase/functions/phone/routes.ts`. Exit-Code 1, sobald ein Schritt rot ist.

### Änderungen an Vorhandenem
- `scripts/fetch-osm.ts`: Die Cache-Wurzel kommt aus `OSM_CACHE`, sonst `.cache/osm`, wie in `scripts/sea-km.ts` Zeile 16. Neuer Schalter `--offline`: keine Anfrage, was nicht im Cache liegt, landet in `missing` und der vorhandene Abbruch greift (Zeilen 57 bis 60). `--offline` darf an jeder Stelle stehen und wird nicht als Korridor gelesen: Heute nimmt Zeile 11 das zweite Argument als Korridor, aus `--offline` würde `NaN`, die Bounds passten zu keinem Cache und das Skript fragte Overpass. Ohne Schalter verhält sich das Skript wie bisher
- `scripts/og-images.ts`: optionales Argument `<slug>`, dann nur dieses Bild. Unbekannter Slug: Meldung und Exit 1 vor dem Build. Ohne Argument wie bisher
- `supabase/functions/phone/routes.ts`: einmal mit dem Ablauf erzeugen. Es ändert sich nur Zeile 3
- `e2e/race-page.e2e.ts`, `e2e/bundle.e2e.ts`, `e2e/privacy.e2e.ts`: Die Rennen kommen aus `src/content/races/` wie in `e2e/og.e2e.ts` Zeilen 8 bis 10. Sonst keine Änderung an den Checks
- `README.md`, Abschnitt "Neues Rennen": die Befehlsfolge (GPX ablegen, Konfig schreiben, `node scripts/add-race.ts <konfig> --fetch`, gemeldete Zeile eintragen, noch einmal ohne `--fetch`, Tore) und der Hinweis, dass der Bericht das SQL für Dima enthält. Der Satz in "Supabase einrichten", Punkt 3, bleibt

### Tabu-Datei
`src/lib/view3d/geometry.ts` steht als bestehende Datei in `src/lib/` auf der Tabu-Liste von `AGENTS.md`. Freigegeben ist genau eine Änderung: Zeile 7, `from "./world"` wird `from "./world.ts"`. Begründung: `cityTriangles` muss `groupTiles`, `buildingMesh` und `areaMesh` in Node laden. `CLAUDE.md` verlangt für solche Module die Endung, `src/lib/osm.ts` Zeile 6 macht es schon so. Am Verhalten im Browser ändert sich nichts.

`package.json` wird nicht gebraucht: Der Aufruf ist `node scripts/add-race.ts`, wie bei `scripts/og-images.ts` (Paket 055).

## Erlaubte Dateien
- `scripts/add-race.ts`
- `scripts/lib/add-race.ts`
- `tests/add-race.test.ts`
- `scripts/fetch-osm.ts`
- `scripts/og-images.ts`
- `supabase/functions/phone/routes.ts`
- `src/lib/view3d/geometry.ts`
- `e2e/race-page.e2e.ts`
- `e2e/bundle.e2e.ts`
- `e2e/privacy.e2e.ts`
- `README.md`
- `docs/tasks/078-claude-neues-rennen.md`

## Prüfpunkt
Kein Prüfpunkt stellt eine Anfrage an Overpass. `<Hauptordner>` ist `~/Desktop/Dev/Race Tracker`, von dort wird nur gelesen.

1. Erst rote Tests in `tests/add-race.test.ts`, dann der Code. Mindestens diese Fälle:
   - `checkConfig`: `scripts/races/barcelona-2027.json` ergibt `[]`. Je ein Fehler, der das Feld nennt, bei Slug `Barcelona 2027`, `targetSec` 300, `bib` mit 13 Zeichen, fehlendem `runner`, `waterKm` `[5, 4]`, `waterKm` `[43]` bei 42,195 km, `at: "mitte"`. `date` `2027-03-15` zu `plannedStart` `2027-03-14T07:30:00Z` ist ein Fehler. `plannedStart` `2027-03-13T23:30:00Z` mit `Europe/Madrid` und `date` `2027-03-14` ist keiner. `checkConfig(null)` wirft nicht
   - `checkScale`: 42,737 und 42,329 km zu 42,195 ergeben `null` (0,9873 und 0,9968). 21,1 km zu 42,195 ergibt einen Satz mit `1,9998`. Genau 0,97 ergibt `null`
   - `landmarkOffsets`: Barcelona-Konfig gegen `src/content/races/barcelona-2027.json` ergibt Sagrada Família 59 und Fòrum am Meer 146, jeweils auf 1 m. Start und Ziel fehlen in der Liste
   - `seaDiff`: gleich ergibt `null`, beide leer ergibt `null`. Leere Konfig gegen die drei Abschnitte von Barcelona enthält die Zeile aus dem Auftrag wörtlich
   - `routesModule`: Für die zwei Rennen im Repo ist die Ausgabe gleich dem Inhalt von `supabase/functions/phone/routes.ts`. Umgekehrte Reihenfolge der Eingabe ergibt denselben Text
   - `cityTriangles`: Barcelona 378.236, Hamburg 201.256. Dazu für jede `scene.json` unter `public/data/` unter 380.000
   - `budgetLines`: 800 × 1024 Bytes ist `ok`, ein Byte mehr nicht. 300 × 1024 Bytes beim Bild ist nicht `ok`. 380.000 Dreiecke sind nicht `ok`, 379.999 schon. `null` ergibt `"fehlt"` und nicht `ok`. 449.966 Bytes ergeben `"439,4 kB"`
   - `raceRowSql`: Barcelona ergibt den Text aus dem Auftrag. Läufer `O'Brien` ergibt `'O''Brien'`. Hamburg ergibt `'14821'`, `'B'`, `53.5645` und `9.969`
   - `reportText`: ein roter Schritt zeigt sein Detail, ein Pfad mit `exists` falsch trägt "fehlt", `routesChanged` falsch lässt die Zeile zum Deploy weg, `waterCount` 0 zeigt die Zeile zu den Wasserstellen, die vier Zeilen unter "Nicht geprüft" stehen immer da
2. Schalter ohne Netz, vor jedem Lauf des Ablaufs:
   ```bash
   OSM_CACHE=.cache/leer node scripts/fetch-osm.ts barcelona-2027 --offline > .cache/offline.txt 2>&1; echo "exit $?"
   grep -c interpreter .cache/offline.txt
   ```
   Erwartet: `exit 1` und 0. Die Adressen der Overpass-Server enthalten alle `interpreter` (`scripts/fetch-osm.ts` Zeile 20), jede Anfrage schreibt ihre Adresse (Zeile 39)
3. Basislauf Barcelona, nach dem Commit aller Änderungen:
   ```bash
   mkdir -p .cache/courses .cache/osm
   cp "<Hauptordner>/.cache/courses/barcelona-strava.gpx" .cache/courses/
   cp -R "<Hauptordner>/.cache/osm/barcelona-2027" .cache/osm/
   node scripts/add-race.ts scripts/races/barcelona-2027.json; echo "exit $?"
   git status --short -- . ':!public/og'
   ```
   Erwartet: `exit 0`, sieben Schritte `bestanden`, `handy` "unverändert", unter "Erzeugt" fünf Pfade ohne "fehlt". Budgets: `scene.json` 439,4 kB von 800, `trees.json` 136,0 kB von 200, Stadt 378.236 von 380.000, Vorschaubild unter 300 kB (am 18.12. 57,3 kB). `git status` ist ohne `public/og/` leer. Für die Bilder gilt `tests/og.test.ts`: Ändert ein neuer Chrome ihre Bytes, ist das kein Fehler, dann `git checkout -- public/og` und im Ergebnis vermerken. Der Bericht kommt ganz ins Ergebnis
4. Gegenprobe falsche Länge:
   ```bash
   sed 's/"distanceKm": 42.195/"distanceKm": 21.0975/' scripts/races/barcelona-2027.json > .cache/rot-laenge.json
   node scripts/add-race.ts .cache/rot-laenge.json; echo "exit $?"
   git status --short
   ```
   Erwartet: `exit 1`, `konfig` rot, im Detail die Skalierung `0,4937` (dazu `waterKm` und `seaKm` jenseits der Distanz), sechs Schritte `ausgelassen`, `git status --short` leer
5. Gegenprobe Slug: dasselbe mit `sed 's/"slug": "barcelona-2027"/"slug": "Barcelona 2027"/'`. Erwartet: `exit 1`, `konfig` rot und nennt `race.slug`, `git status --short` leer
6. Gegenprobe leerer Cache: `OSM_CACHE=.cache/leer node scripts/add-race.ts scripts/races/barcelona-2027.json; echo "exit $?"`. Erwartet: `exit 1`, `szene` und `meer` rot, die anderen fünf `bestanden`, `git status --short -- . ':!public/og'` leer
7. `git diff phase-2 --stat -- supabase/functions/phone/routes.ts`: 1 Zeile dazu, 1 Zeile weg
8. `node scripts/og-images.ts hamburg-2026 | grep -c "^public/og/"` ergibt 1. `node scripts/og-images.ts nix-2027; echo $?` ergibt 1
9. `grep -c barcelona-2027 e2e/race-page.e2e.ts e2e/bundle.e2e.ts e2e/privacy.e2e.ts` ergibt dreimal 0. `npm run e2e`: 23 bestanden (am 18.12. mit `npx playwright test --list` gezählt)
10. `npm run check` 0 Fehler, `npm test` grün, `npm run build` grün. Ausgangslage: 655 Tests in 53 Dateien auf `f1f469e`, laut Ergebnis von Paket 075 auf `phase-2` 721 in 54 Dateien
11. Tore durch den Disponenten: `node scripts/gate.ts docs/tasks/078-claude-neues-rennen.md --list-from <Commit, der dieses Paket zuletzt geändert hat> --write`, alle bestanden

## Nicht Teil des Pakets
- Ein neues Rennen. Das nächste Rennen bekommt ein eigenes Paket und nutzt diesen Ablauf
- Die Konfig schreiben: Landmarks suchen und Wasserstellen recherchieren bleibt Handarbeit mit Quelle
- Dreiecke im Folgemodus für jedes Rennen messen. Das braucht einen Browser und wird ein eigenes Paket, bis dahin steht es im Bericht unter "Nicht geprüft"
- Wetter und Replay vom Renntag, Wahrzeichen als 3D-Modell
- Eine Konfig für Hamburg nachziehen. `scripts/races/` kennt nur Barcelona, Hamburg stammt aus der Aufzeichnung
- Änderungen an `scripts/new-race.ts`, `scripts/sea-km.ts`, `tests/scene-budget.test.ts`, `tests/og.test.ts`, `tests/geometry.test.ts`, `e2e/follow-budget.e2e.ts`
- npm-Skript in `package.json`, Zeile in `CLAUDE.md` unter "Wo was liegt" (beide tabu, die Zeile trägt die Hauptsitzung nach), `AGENTS.md`, `docs/ROADMAP.md`
- Alles im echten Supabase-Projekt, Deploy, ein neuer Overpass-Abruf

## Annahmen
- Der Ablauf startet die vorhandenen Skripte als Kindprozesse. Anderer Weg: den Kern von `new-race.ts` und `fetch-osm.ts` als Funktionen herausziehen. Sauberer, aber ein Umbau zweier Skripte, deren Ausgabe heute bytegleich ist
- Skalierung 0,97 bis 1,02. Belege: 0,9873 (Strava-Route) und 0,9968 (Spur 2025), beide in der Roadmap, Schritt 4b. Eine halbe oder doppelte Strecke liegt weit draußen. Anderer Weg: 0,98 bis 1,00, fängt mehr und lehnt eine Spur ab, die Kurven schneidet
- Landmark höchstens 500 m neben der Strecke. Das ist der Rand der Bounds (`scripts/new-race.ts` Zeile 51), weiter draußen läge sie außerhalb der Karte. Anderer Weg: nur melden
- Der Ablauf schreibt `seaKm` nicht selbst in die Konfig, er meldet die Zeile und läuft danach noch einmal. Ein Rennen am Meer braucht so zwei Läufe. Anderer Weg: selbst eintragen, dann formatiert das Skript eine von Hand geschriebene Datei um
- Overpass nur mit `--fetch`. So trifft kein Prüfpunkt und kein Tor den öffentlichen Server. Anderer Weg: Abruf als Standard wie heute bei `fetch-osm.ts`
- Eine Cache-Wurzel, `OSM_CACHE`, weil `sea-km.ts` sie schon so nennt. Anderer Weg: ein Schalter `--cache` am Ablauf
- Die Budgetgrenzen stehen ein zweites Mal als Konstanten in `scripts/lib/add-race.ts`. Die Wächter bleiben unverändert. Anderer Weg: eine gemeinsame Datei, braucht Änderungen an drei bestehenden Tests
- Die Dreiecke der Stadt zählt der Ablauf in Node, Grenze 380.000 für jedes Rennen wie heute für Barcelona. Anderer Weg ohne Tabu-Datei: nur ein vitest-Wächter, dann steht die Zahl nicht im Bericht
- Jedes Rennen hat eine Szene. Mit den Rennen aus `src/content/races/` wird `e2e/race-page.e2e.ts` für ein Rennen ohne `scene.json` rot. Anderer Weg: Rennen ohne Szene in den drei Checks überspringen
- Der Bericht steht nur auf stdout, das Rennen-Paket übernimmt ihn ins Ergebnis. Anderer Weg: eine Datei unter `docs/`
- Das SQL nimmt `on conflict (slug) do nothing` und überschreibt so nie Werte, die Dima schon gesetzt hat. Der Wetterpunkt ist eine eigene Anweisung, weil die Wetter-Migration im echten Projekt laut Roadmap, Schritt 12, noch offen ist
- Der Beweis läuft über Barcelona (bytegleich) und die Gegenproben. Ein zweites echtes Rennen gibt es noch nicht

## Rückfragen
Keine hält dieses Paket auf.

1. **GPX im Repo.** `Zurich Marató Barcelona1792749708470.gpx` im Hauptordner ist eingecheckt (Commit `8d55078`, Ausnahme in `.gitignore`) und hat dieselbe Prüfsumme wie `.cache/courses/barcelona-strava.gpx`. `scripts/new-race.ts` Zeile 4 sagt, GPX bleiben draußen. Optionen:
   - a) GPX bleiben draußen, die eine Datei kommt aus dem Repo. Jeder Lauf in einem Worktree kopiert die GPX aus dem Hauptordner
   - b) GPX gehören ins Repo, etwa neben die Konfig. Dann läuft der Basislauf überall ohne Kopie. Vorher klären, ob die Quelle das erlaubt (hier: Strava-Route von RPM SPORTS)
   - Empfehlung: a. Die Regel steht schon im Code. Die Rechte an Strecken der Veranstalter sind ungeklärt. Das Löschen der Datei bleibt bei dir
2. **OSM-Cache für das nächste Rennen.** Der Cache von Barcelona und Hamburg liegt im Hauptordner unter `.cache/osm/` (42 und 37 MB). Ein Agent im Worktree darf laut `AGENTS.md` außerhalb seines Ordners nichts anlegen. Optionen:
   - a) Ein Rennen-Paket darf mit `OSM_CACHE` in den Cache des Hauptordners schreiben. Ein Abruf pro Rennen, danach entsteht die Szene jederzeit ohne Netz neu
   - b) Der Cache bleibt im Worktree und geht mit ihm verloren. Jede spätere Neuerzeugung fragt Overpass wieder
   - Empfehlung: a, als Ausnahme im jeweiligen Rennen-Paket

## Ergebnis

## Tore

## Review
