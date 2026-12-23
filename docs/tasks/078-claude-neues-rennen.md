# 078 Neues Rennen anlegen
Besitzer: claude
Status: review
Branch: claude/078-neues-rennen (von `phase-2`)
Roadmap: Phase 3, "Neues Rennen in 10 Minuten". Klasse Daten, Risiko hoch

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
Zwei neue Dateien: reine Funktionen in `scripts/lib/add-race.ts`, der Ablauf in `scripts/add-race.ts`. Der Ablauf startet die vorhandenen Skripte als Kindprozesse in fester Reihenfolge, so wie `scripts/gate.ts` es mit `npm` tut. Jeder Kindprozess bekommt seine Argumente als Array und läuft ohne Shell. `scripts/new-race.ts` und `scripts/sea-km.ts` bleiben unverändert. Kommentare im Code auf Englisch, Ausgaben auf Deutsch.

Aufruf im Repo-Root: `node scripts/add-race.ts <konfig.json> [--fetch]`. Ohne `--fetch` stellt der Ablauf keine Anfrage an Overpass. Der Cache liegt unter `OSM_CACHE`, sonst unter `.cache/osm`. Der Pfad der GPX steht in der Konfig.

### Reine Funktionen (`scripts/lib/add-race.ts`)
- `checkConfig(cfg: unknown): string[]`: Fehler als Sätze, leer heißt in Ordnung. Wirft nie. Eine Zahl gilt nur, wenn `typeof` `"number"` ergibt und `Number.isFinite` wahr ist, `"42.195"` als Text ist ein Fehler. `bib` und `block` müssen Text sein, `14821` als Zahl ist ein Fehler. Geprüft wird nur, was später still schiefgeht, den Rest prüft das Zod-Schema im Build:
  - `race.slug` passt auf `/^[a-z0-9-]{3,64}$/` (Regel der Tabelle `races`)
  - `race.runner` 1 bis 40 Zeichen, `race.title`, `race.city` und `source` nicht leer
  - `race.distanceKm` größer 0 und höchstens 250, `race.targetSec` ganzzahlig von 600 bis 36000, `race.bib` und `race.block` höchstens 12 Zeichen (Grenzen der Tabelle)
  - `race.plannedStart` ist ein gültiger Zeitpunkt mit `Z`, `race.timezone` kennt `Intl`, `race.date` ist der Tag von `plannedStart` in dieser Zeitzone
  - `toleranceM` größer 0, `gpx` ein nicht leerer Text
  - jedes `landmarks[].at` ist `"start"`, `"finish"` oder ein Paar aus zwei Zahlen
  - `waterKm` steigt streng an und liegt zwischen 0 und `distanceKm`. In jedem Paar von `seaKm` ist der erste Wert kleiner als der zweite, beide liegen zwischen 0 und `distanceKm`
- `checkScale(rawKm: number, distanceKm: number): string | null`: `null`, wenn `distanceKm / rawKm` zwischen `SCALE_MIN = 0.97` und `SCALE_MAX = 1.02` liegt (Grenzen eingeschlossen). Sonst ein Satz mit Skalierung auf vier Stellen, GPX-Länge und Distanz
- `checkGpx(xml: string): string | null`: `null` bei genau einem `<trk>` und keinem `<rte>` oder bei genau einem `<rte>` und keinem `<trk>`. Sonst ein Satz mit beiden Zahlen. Grund: `parseGpx` hängt alle `trkpt` und `rtept` aneinander (`src/lib/track.ts` Zeilen 8 bis 16), zwei Spuren in einer Datei ergäben still eine doppelte Strecke. `<trkseg>`, `<trkpt>` und `<rtept>` zählen nicht mit
- `fetchOsmArgs(slug: string, fetch: boolean): string[]`: die Argumente für den Kindprozess, `["scripts/fetch-osm.ts", slug, "--offline"]`, bei `fetch` wahr ohne `"--offline"`. Der Ablauf baut den Aufruf nur über diese Funktion
- `landmarkOffsets(landmarks: { name: string; at: "start" | "finish" | LatLng }[], course: { route: LatLng[]; landmarks: { idx: number }[] }): { name: string; offM: number }[]`: für jeden Eintrag mit Koordinaten der Abstand in Metern zum Streckenpunkt `route[idx]` des Eintrags mit gleichem Index. Grenze `LANDMARK_MAX_M = 500`
- `seaDiff(config: [number, number][], measured: [number, number][]): string | null`: `null` bei gleichem Inhalt. Sonst ein Satz mit der fertigen Zeile für die Konfig, zum Beispiel `"seaKm": [[23.38,24.75],[26.93,30.1],[38.57,39.12]]`. Sind keine gemessen und stehen welche in der Konfig, sagt der Satz das
- `routesModule(races: { slug: string; route: LatLng[] }[]): string`: der ganze Text von `supabase/functions/phone/routes.ts`. Rennen nach Slug sortiert, eine Zeile pro Rennen in der heutigen Form `  "<slug>": <JSON.stringify(route)>,`, der Schlüssel entsteht mit `JSON.stringify(slug)`. Kopfzeilen 1 und 2 wie heute, Zeile 3 neu: `// Generated by scripts/add-race.ts from src/content/races/*.json. Do not edit by hand.`
- `cityTriangles(packed: PackedScene): number`: nimmt den Inhalt von `scene.json` und entpackt ihn selbst mit `unpackScene`. Gebäude über `groupTiles` und `buildingMesh`, dazu `areaMesh` für Wasser und Grün, gezählt wie in `tests/geometry.test.ts` Zeilen 200 bis 205
- `budgetLines(m: { sceneGzip: number | null; treesGzip: number | null; ogBytes: number | null; cityTriangles: number | null }): { name: string; value: string; limit: string; ok: boolean }[]`: vier Zeilen. `null` heißt Datei fehlt: `value` ist `"fehlt"`, `ok` ist falsch. Grenzen wie in den Wächtern, als benannte Konstanten mit Verweis im Kommentar: `scene.json` höchstens 800 × 1024 Bytes gzip, `trees.json` höchstens 200 × 1024, Vorschaubild unter 300 × 1024 Bytes, Stadt unter 380.000 Dreiecken. Werte in kB mit einer Nachkommastelle und Komma, Dreiecke mit Tausenderpunkt
- `raceRowSql(race: { slug: string; runner: string; plannedStart: string; targetSec: number; bib?: string; block?: string; distanceKm: number; course: { bounds: { n: number; s: number; w: number; e: number } } }): string`: zwei Anweisungen. Einfache Anführungszeichen in Texten werden verdoppelt. Der Wetterpunkt ist die Mitte der Bounds, gerundet mit `Math.round(v * 1e4) / 1e4` und nicht mit `toFixed(4)`, sonst stünde bei Hamburg `9.9690` (Paket 031). Die Funktion wirft, wenn der Slug nicht auf `/^[a-z0-9-]{3,64}$/` passt oder `targetSec`, `distanceKm` oder ein Bound keine endliche Zahl ist. So landet nie ein ungeprüfter Wert im SQL. Für Barcelona genau:
  ```sql
  insert into public.races (slug, runner_name, planned_start, target_sec, bib, start_block, distance_km)
  values ('barcelona-2027', 'Dima', '2027-03-14T07:30:00Z', 13500, null, null, 42.195)
  on conflict (slug) do update set planned_start = excluded.planned_start;
  update public.races set weather_lat = 41.3986, weather_lng = 2.1843 where slug = 'barcelona-2027';
  ```
- `reportText(r: { slug: string; steps: StepResult[]; overwrites: boolean; files: { path: string; exists: boolean }[]; budget: { name: string; value: string; limit: string; ok: boolean }[]; sql: string | null; routesChanged: boolean; waterCount: number }): string`: Markdown mit den Überschriften `## Bericht <slug>`, `### Schritte`, `### Erzeugt`, `### Budgets`, `### Für Dima`, `### Nicht geprüft`. `StepResult` ist `{ name: string; state: "bestanden" | "rot" | "ausgelassen"; detail: string }`. Pro Schritt eine Zeile, bei `rot` darunter `detail` als Codeblock. Bei `overwrites` steht direkt unter der ersten Überschrift die Zeile "überschreibt vorhandenes Rennen"
  - "Erzeugt": eine Zeile pro Pfad in `files`, bei `exists` falsch mit dem Zusatz "fehlt". Die Liste ist die Dateiliste für das Paket des Rennens
  - "Für Dima": das SQL mit dem Hinweis, dass die zweite Anweisung die Migration `20261125000000_weather.sql` braucht. Ist `sql` `null`, steht dort stattdessen "kein SQL: <Schritt> rot" mit dem ersten roten Schritt aus `konfig` und `strecke`. Bei `routesChanged` die Zeile, dass die Edge Function `phone` neu deployt werden muss (ohne JWT-Prüfung, Verweis auf `docs/decisions/2026-12-02-handy-quelle.md`). Immer die Zeile, dass der Receiver Endpoint in Overland auf `?race=<slug>` enden muss (dieselbe Notiz, Schritt 5). Bei `waterCount` 0 die Zeile "Wasserstellen: keine in der Konfig"
  - "Nicht geprüft", immer dieselben vier Zeilen: Dreiecke im Folgemodus (Grenze 120.000, `e2e/follow-budget.e2e.ts` kennt nur Barcelona), 60 Bilder pro Sekunde auf Dimas Handy, Sichtprüfung von `/dev/scene` und der Rennseite, Vorschau in WhatsApp nach dem Deploy

### Ablauf (`scripts/add-race.ts`)
Acht Schritte, `details` kam mit dem Nachtrag vom 23.12. dazu. Was ein roter Schritt mit den späteren macht:
- `konfig` rot: Es wird nichts geschrieben, alle sieben späteren Schritte sind `ausgelassen`
- `strecke` rot: Die sechs späteren Schritte sind `ausgelassen`. So landet eine verworfene Strecke weder in `routes.ts` noch unter `public/`. Die Rennen-JSON hat `new-race.ts` dann schon geschrieben, das Detail von `strecke` sagt das
- Ab `szene` hält ein roter Schritt die späteren nicht an. Fehlt einem Schritt seine Eingabe, ist er rot und nennt die Datei

1. `konfig`: Rot, wenn es im Arbeitsordner kein `src/content/races` gibt (falscher Ordner). Konfig lesen, `checkConfig`. GPX lesen, `checkGpx`, dann `parseGpx` und mit `trackToCourse` die Länge messen, `checkScale`. Rot auch, wenn die GPX fehlt oder weniger als zwei Punkte hat. Alle Fehler werden gesammelt und stehen zusammen im Detail. Gibt es `src/content/races/<slug>.json` schon, merkt sich der Ablauf das für `overwrites`
2. `strecke`: `node scripts/new-race.ts <konfig>`. Danach `landmarkOffsets`, rot bei einem Abstand über `LANDMARK_MAX_M`. Im Detail stehen Punkte, Skalierung und die Abstände
3. `szene`: Kindprozess mit `fetchOsmArgs(slug, fetch)`. Rot bei Exit-Code ungleich 0. Im Detail steht die letzte Zeile der Ausgabe und die Zahl der Warnungen
4. `details` (Nachtrag): Passt `details.json` zur `scene.json`, bleibt sie, auch mit `--fetch`. Sonst Kindprozess mit `fetchDetailsArgs(slug, fetch)`. Ist `szene` rot, wird nichts neu erzeugt
5. `meer`: Küstenwege aus `<Cache>/<slug>/coastline.json`, `kmNearLines` mit 300 m wie `scripts/sea-km.ts`, dann `seaDiff` gegen `seaKm` der Konfig. Rot, wenn `seaDiff` nicht `null` ergibt. Der erste Lauf eines Rennens am Meer endet also mit Exit-Code 1 und der Zeile für die Konfig. Nach dem Eintragen läuft der Ablauf noch einmal
6. `handy`: `routesModule` und `milestonesModule` (Nachtrag) über alle Dateien in `src/content/races/`, schreiben nur bei Unterschied. Im Detail steht "unverändert" oder "neu geschrieben" mit den Dateien
7. `bild`: `node scripts/og-images.ts <slug>`
8. `budget`: Größen mit `gzipSync` wie in `tests/scene-budget.test.ts` Zeile 44, `cityTriangles` aus dem Inhalt von `scene.json`, dann `budgetLines`. Rot, sobald eine Zeile nicht `ok` ist

Am Ende `reportText` auf stdout. Exit-Code 1, sobald ein Schritt rot ist.
- `sql`: Nur wenn `konfig` und `strecke` bestanden sind, baut der Ablauf es mit `raceRowSql` aus der frisch geschriebenen `src/content/races/<slug>.json`. Sonst `null`. So stehen nie Bounds eines älteren Laufs im Bericht und ein ungültiger Slug erreicht `raceRowSql` nicht
- `files`: acht Pfade in dieser Reihenfolge, geprüft mit `existsSync`: `scripts/races/<slug>.json`, `src/content/races/<slug>.json`, `public/data/<slug>/scene.json`, `public/data/<slug>/trees.json`, `public/data/<slug>/details.json`, `public/og/<slug>.png`, `supabase/functions/phone/routes.ts`, `supabase/functions/milestones/races.ts`. Die Konfig steht zuerst, weil das Paket des Rennens sie mit freigeben muss. Ist `konfig` rot, bleibt die Liste leer

### Änderungen an Vorhandenem
- `scripts/fetch-osm.ts`: Die Cache-Wurzel kommt aus `OSM_CACHE`, sonst `.cache/osm`, wie in `scripts/sea-km.ts` Zeile 16. Neuer Schalter `--offline`: keine Anfrage, was nicht im Cache liegt, landet in `missing` und der vorhandene Abbruch greift (Zeilen 57 bis 60). `--offline` darf an jeder Stelle stehen und wird nicht als Korridor gelesen: Heute nimmt Zeile 11 das zweite Argument als Korridor, aus `--offline` würde `NaN`, die Bounds passten zu keinem Cache und das Skript fragte Overpass. Ohne Schalter verhält sich das Skript wie bisher
- `scripts/og-images.ts`: optionales Argument `<slug>`, dann nur dieses Bild. Unbekannter Slug: Meldung und Exit 1 vor dem Build. Ohne Argument wie bisher
- `supabase/functions/phone/routes.ts`: einmal mit dem Ablauf erzeugen. Es ändert sich nur Zeile 3
- `e2e/race-page.e2e.ts`, `e2e/bundle.e2e.ts`, `e2e/privacy.e2e.ts`: Die Rennen kommen aus `src/content/races/` wie in `e2e/og.e2e.ts` Zeilen 8 bis 10. Sonst keine Änderung an den Checks
- `README.md`, Abschnitt "Neues Rennen": die Befehlsfolge (GPX ablegen, Konfig schreiben, `node scripts/add-race.ts <konfig> --fetch`, gemeldete Zeile eintragen, noch einmal ohne `--fetch`, Tore) und der Hinweis, dass der Bericht das SQL für Dima enthält. Dazu zwei Sätze: Der Lauf darf beliebig oft wiederholt werden. Er läuft nie zweimal gleichzeitig, weil `og-images.ts` fest Port 4339 nimmt und nach `dist/` baut. Der Satz in "Supabase einrichten", Punkt 3, bleibt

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

Die Prüfpunkte 2, 3 und 6 laufen mit einer Sperre, die nur Overpass trifft. Sie ersetzt `fetch` in jedem Node-Prozess samt Kindprozessen und weist jede Adresse mit `interpreter` ab, alle anderen gehen durch. Am 18.12. ausprobiert (Node 22.23.5), ohne eine Anfrage an Overpass:
```bash
export NODE_OPTIONS='--import=data:text/javascript,globalThis.fetch=(f=>(u,o)=>/interpreter/.test(String(u))?Promise.reject(Error(`Overpass%20gesperrt`)):f(u,o))(globalThis.fetch)'
node -e 'fetch("https://beispiel.invalid/interpreter").catch(e=>console.log(e.message))'
```
Erwartet: `Overpass gesperrt`. So war es am 18.12., auch aus einem Kindprozess, eine `data:`-Adresse ging durch. `NODE_OPTIONS` trennt an Leerzeichen und liest doppelte Anführungszeichen selbst, deshalb steht im Wert keins von beiden. Vor Prüfpunkt 2 setzen und die Probe laufen lassen, nach Prüfpunkt 6 `unset NODE_OPTIONS`. Versucht ein Lauf trotzdem eine Anfrage, wartet `fetch-osm.ts` in seinen Wiederholungen (30, 60 und 120 s je Server): abbrechen, das ist rot.

1. Erst rote Tests in `tests/add-race.test.ts`, dann der Code. Außer `vitest` und `node:`-Modulen importiert der Test nur `scripts/lib/add-race.ts`. Konfig, Rennen und Szenen liest er mit `readFileSync`. GPX liest er nur aus `tests/fixtures/`, nie aus `.cache/`: Der Ordner fehlt in frischen Worktrees und in der CI. Mindestens diese Fälle:
   - `checkConfig`: `scripts/races/barcelona-2027.json` ergibt `[]`. Je ein Fehler, der das Feld nennt, bei Slug `Barcelona 2027`, `targetSec` 300, `bib` mit 13 Zeichen, fehlendem `runner`, `waterKm` `[5, 4]`, `waterKm` `[43]` bei 42,195 km, `at: "mitte"`. Ebenso bei `distanceKm` als Text `"42.195"`, `distanceKm` `NaN`, `targetSec` `Infinity`, `bib` als Zahl `14821`, `at` `[41.4, "2.17"]`. `date` `2027-03-15` zu `plannedStart` `2027-03-14T07:30:00Z` ist ein Fehler. `plannedStart` `2027-03-13T23:30:00Z` mit `Europe/Madrid` und `date` `2027-03-14` ist keiner. `checkConfig(null)` wirft nicht
   - `checkScale`: 42,737 und 42,329 km zu 42,195 ergeben `null` (0,9873 und 0,9968). 21,1 km zu 42,195 ergibt einen Satz mit `1,9998`. Die Grenze: `checkScale(100, 97)` ergibt `null`, `checkScale(100, 96.9)` einen Satz
   - `checkGpx`: `tests/fixtures/mini.gpx` ergibt `null`. Derselbe Text mit verdoppeltem `<trk>`-Block ergibt einen Satz, ebenso ein `<trk>` und ein `<rte>` zusammen. Ein `<rte>` allein ergibt `null`, zwei `<trkseg>` in einem `<trk>` auch
   - `fetchOsmArgs`: `fetchOsmArgs("barcelona-2027", false)` enthält `"--offline"`, mit `true` nicht. Der Slug steht als eigenes Element im Array
   - `landmarkOffsets`: Barcelona-Konfig gegen `src/content/races/barcelona-2027.json` ergibt Sagrada Família 59 und Fòrum am Meer 146, jeweils auf 1 m. Start und Ziel fehlen in der Liste
   - `seaDiff`: gleich ergibt `null`, beide leer ergibt `null`. Leere Konfig gegen die drei Abschnitte von Barcelona enthält die Zeile aus dem Auftrag wörtlich
   - `routesModule`: Für die zwei Rennen im Repo ist die Ausgabe gleich dem Inhalt von `supabase/functions/phone/routes.ts`. Umgekehrte Reihenfolge der Eingabe ergibt denselben Text. Ein Slug mit Anführungszeichen steht in der Ausgabe als `"a\"b"`
   - `cityTriangles`: Barcelona 378.236, Hamburg 201.256. Dazu für jede `scene.json` unter `public/data/` unter 380.000
   - `budgetLines`: 800 × 1024 Bytes ist `ok`, ein Byte mehr nicht. 300 × 1024 Bytes beim Bild ist nicht `ok`. 380.000 Dreiecke sind nicht `ok`, 379.999 schon. `null` ergibt `"fehlt"` und nicht `ok`. 449.966 Bytes ergeben `"439,4 kB"`
   - `raceRowSql`: Barcelona ergibt den Text aus dem Auftrag. Läufer `O'Brien` ergibt `'O''Brien'`. Hamburg ergibt `'14821'`, `'B'`, `53.5645` und `9.969`, nicht `9.9690`. Die Funktion wirft bei Slug `x'; drop table races; --`, bei `distanceKm` `NaN`, bei `targetSec` `Infinity` und bei einem Bound `undefined`
   - `reportText`: ein roter Schritt zeigt sein Detail, ein Pfad mit `exists` falsch trägt "fehlt", `routesChanged` falsch lässt die Zeile zum Deploy weg, `waterCount` 0 zeigt die Zeile zu den Wasserstellen, die vier Zeilen unter "Nicht geprüft" stehen immer da. `sql` `null` mit rotem `strecke` ergibt "kein SQL: strecke rot" und kein `insert`. `overwrites` wahr zeigt "überschreibt vorhandenes Rennen", falsch nicht
2. Schalter ohne Netz, mit Sperre, vor jedem Lauf des Ablaufs:
   ```bash
   OSM_CACHE=.cache/leer node scripts/fetch-osm.ts barcelona-2027 --offline > .cache/offline.txt 2>&1; echo "exit $?"
   grep -c interpreter .cache/offline.txt; grep -c "Overpass gesperrt" .cache/offline.txt
   ```
   Erwartet: `exit 1`, 0 und 0. Die Adressen der Overpass-Server enthalten alle `interpreter` (`scripts/fetch-osm.ts` Zeile 20), jede Anfrage schreibt ihre Adresse (Zeile 39). Steht "Overpass gesperrt" in der Datei, hat der Schalter eine Anfrage versucht
3. Basislauf Barcelona, mit Sperre, nach dem Commit aller Änderungen:
   ```bash
   mkdir -p .cache/courses .cache/osm
   cp "<Hauptordner>/.cache/courses/barcelona-strava.gpx" .cache/courses/
   cp -R "<Hauptordner>/.cache/osm/barcelona-2027" .cache/osm/
   node scripts/add-race.ts scripts/races/barcelona-2027.json; echo "exit $?"
   git status --short -- . ':!public/og'
   ```
   Erwartet: `exit 0`, acht Schritte `bestanden`, `details` "passt zur Szene, nicht neu erzeugt", `handy` "unverändert", die Zeile "überschreibt vorhandenes Rennen", unter "Erzeugt" acht Pfade ohne "fehlt", `scripts/races/barcelona-2027.json` zuerst. Unter "Für Dima" das SQL aus dem Auftrag. Budgets: `scene.json` 439,4 kB von 800, `trees.json` 136,0 kB von 200, Stadt 378.236 von 380.000, Vorschaubild unter 300 kB (am 18.12. 57,3 kB). `git status` ist ohne `public/og/` leer. Für die Bilder gilt `tests/og.test.ts`: Ändert ein neuer Chrome ihre Bytes, ist das kein Fehler, dann `git checkout -- public/og` und im Ergebnis vermerken. Der Bericht kommt ganz ins Ergebnis
4. Gegenprobe falsche Länge:
   ```bash
   sed 's/"distanceKm": 42.195/"distanceKm": 21.0975/' scripts/races/barcelona-2027.json > .cache/rot-laenge.json
   node scripts/add-race.ts .cache/rot-laenge.json; echo "exit $?"
   git status --short
   ```
   Erwartet: `exit 1`, `konfig` rot, im Detail die Skalierung `0,4937` (dazu `waterKm` und `seaKm` jenseits der Distanz), sieben Schritte `ausgelassen`. Unter "Für Dima" steht "kein SQL: konfig rot" und kein `insert`, also auch keine Bounds des eingecheckten Rennens. `git status --short` leer
5. Gegenprobe Slug: dasselbe mit `sed 's/"slug": "barcelona-2027"/"slug": "Barcelona 2027"/'`. Erwartet: `exit 1` und kein Absturz, `konfig` rot und nennt `race.slug`, sieben Schritte `ausgelassen`, "kein SQL: konfig rot", "Erzeugt" leer, `git status --short` leer
6. Gegenprobe leerer Cache, mit Sperre: `OSM_CACHE=.cache/leer node scripts/add-race.ts scripts/races/barcelona-2027.json; echo "exit $?"`. Erwartet: `exit 1`, `szene` und `meer` rot, die anderen sechs `bestanden`, das SQL steht da (`konfig` und `strecke` sind bestanden), `git status --short -- . ':!public/og'` leer
7. Gegenprobe Landmark, die Sagrada Família rund 9 km nach Norden geschoben:
   ```bash
   sed 's/41.4035046/41.5035046/' scripts/races/barcelona-2027.json > .cache/rot-landmark.json
   node scripts/add-race.ts .cache/rot-landmark.json; echo "exit $?"
   git status --short
   git checkout -- src/content/races/barcelona-2027.json
   ```
   Erwartet: `exit 1`, `konfig` bestanden, `strecke` rot und nennt Sagrada Família mit rund 9.035 m (am 18.12. mit `new-race.ts` gemessen: 9.034 m), die sechs späteren Schritte `ausgelassen`, "kein SQL: strecke rot". `git status --short` zeigt genau eine Zeile, ` M src/content/races/barcelona-2027.json`. `supabase/functions/phone/routes.ts` und `public/` sind unberührt. Nach dem `git checkout` ist `git status --short` leer
8. `git diff phase-2 --stat -- supabase/functions/phone/routes.ts`: 1 Zeile dazu, 1 Zeile weg
9. Tabu-Datei: `git diff phase-2 -U0 -- src/lib/view3d/geometry.ts` zeigt genau eine entfernte und eine neue Zeile, `-import { toThree } from "./world";` und `+import { toThree } from "./world.ts";`. `git diff phase-2 --numstat -- src/lib/view3d/geometry.ts` ergibt `1 1` vor dem Pfad
10. `node scripts/og-images.ts hamburg-2026 | grep -c "^public/og/"` ergibt 1. `node scripts/og-images.ts nix-2027; echo $?` ergibt 1. Danach `git checkout -- public/og`
11. `grep -c barcelona-2027 e2e/race-page.e2e.ts e2e/bundle.e2e.ts e2e/privacy.e2e.ts` ergibt dreimal 0. `npm run e2e`: 23 bestanden (am 18.12. mit `npx playwright test --list` gezählt)
12. `npm run check` 0 Fehler, `npm run build` grün, `npm test` grün. Ausgangslage auf `phase-2`: 721 Tests in 54 Dateien (Ergebnis von Paket 075, dazu passt die eigene Zählung vom 18.12.: 655 vor dem Tor-Skript plus 66 in `tests/gate.test.ts`). Danach 55 Dateien und mehr als 721 Tests
13. Tore durch den Disponenten: `node scripts/gate.ts docs/tasks/078-claude-neues-rennen.md --write`, alle bestanden. Das Tor liest die Dateiliste aus dem Stand auf `phase-2`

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
- Der Ablauf schreibt `seaKm` nicht selbst in die Konfig, er meldet die Zeile und läuft danach noch einmal. Ein Rennen am Meer braucht so zwei Läufe, der erste endet mit Exit-Code 1. Anderer Weg: selbst eintragen, dann formatiert das Skript eine von Hand geschriebene Datei um
- Overpass nur mit `--fetch`. So trifft kein Prüfpunkt und kein Tor den öffentlichen Server. Anderer Weg: Abruf als Standard wie heute bei `fetch-osm.ts`
- Eine Cache-Wurzel, `OSM_CACHE`, weil `sea-km.ts` sie schon so nennt. Anderer Weg: ein Schalter `--cache` am Ablauf
- Die Budgetgrenzen stehen ein zweites Mal als Konstanten in `scripts/lib/add-race.ts`. Die Wächter bleiben unverändert. Anderer Weg: eine gemeinsame Datei, braucht Änderungen an drei bestehenden Tests
- Die Dreiecke der Stadt zählt der Ablauf in Node, Grenze 380.000 für jedes Rennen wie heute für Barcelona. Anderer Weg ohne Tabu-Datei: nur ein vitest-Wächter, dann steht die Zahl nicht im Bericht
- Jedes Rennen hat eine Szene. Mit den Rennen aus `src/content/races/` wird `e2e/race-page.e2e.ts` für ein Rennen ohne `scene.json` rot. Anderer Weg: Rennen ohne Szene in den drei Checks überspringen
- Der Bericht steht nur auf stdout, das Rennen-Paket übernimmt ihn ins Ergebnis. Anderer Weg: eine Datei unter `docs/`
- Gibt es die Zeile schon, ändert das SQL nur den geplanten Start (seit 23.12.2026, vorher `do nothing`). Sonst bliebe ein verschobener Start unbemerkt alt. Hat Dima ihn in den Einstellungen geändert, muss er auch in der Konfig stehen, bevor das SQL noch einmal läuft. Name, Startnummer, Block und Zielzeit bleiben, wie Dima sie gesetzt hat. Der Wetterpunkt ist eine eigene Anweisung, weil die Wetter-Migration im echten Projekt laut Roadmap, Schritt 12, noch offen ist
- Der Beweis läuft über Barcelona (bytegleich) und die Gegenproben. Ein zweites echtes Rennen gibt es noch nicht
- Ist `strecke` rot, ist auch `budget` `ausgelassen`. Es würde sonst die Dateien eines älteren Laufs messen. Anderer Weg: `budget` trotzdem laufen lassen, weil es nur liest
- Unter "Erzeugt" steht die Konfig immer als `scripts/races/<slug>.json`, auch wenn der Aufruf eine Datei an anderer Stelle nennt. Dann trägt die Zeile "fehlt" und zeigt, dass die Konfig noch nicht am festen Ort liegt. Anderer Weg: den Pfad vom Aufruf übernehmen
- `checkGpx` lässt mehrere `<trkseg>` in einem `<trk>` zu, weil eine Aufzeichnung mit Pause so aussieht. Anderer Weg: auch das ablehnen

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
Gebaut am 23.12. in der Cloud (Branch `nacht/rennen`, Basis `30da327`, Node 22.24.0), nicht auf Dimas Mac. Erst die roten Tests (`tests/add-race.test.ts`, Modul fehlte), dann der Code.

**Offen: der grüne Basislauf (Prüfpunkt 3).** Er braucht den OSM-Cache, den es nur auf dem Mac gibt. Auf dem Mac im Repo-Root, mit `.cache/courses/barcelona-strava.gpx` und `.cache/osm/barcelona-2027/`:
```bash
export NODE_OPTIONS='--import=data:text/javascript,globalThis.fetch=(f=>(u,o)=>/interpreter/.test(String(u))?Promise.reject(Error(`Overpass%20gesperrt`)):f(u,o))(globalThis.fetch)'
node scripts/add-race.ts scripts/races/barcelona-2027.json; echo "exit $?"
git status --short -- . ':!public/og'
unset NODE_OPTIONS
```
Erwartet: `exit 0`, acht Schritte `bestanden`, `git status` leer. Bis dahin ist nicht belegt, dass `szene` mit dem echten Cache bytegleich schreibt und `meer` die drei Abschnitte der Konfig misst.

### Prüfpunkte
2, 4, 5, 6 und 7 sind nach dem Nachtrag noch einmal gelaufen, die Zahlen der Schritte sind die neuen.

| Nr. | Stand | Gelaufen |
|---|---|---|
| Sperre | ja | Probe ergibt `Overpass gesperrt`, gesetzt bei 2, 4, 5, 6 und 7 |
| 1 | ja | 65 Tests in `tests/add-race.test.ts` grün. Stadt weiter 378.236 und 201.256 Dreiecke |
| 2 | ja | `exit 1`, 0 und 0. `--offline` vor dem Slug: auch 0 |
| 3 | **offen** | siehe oben |
| 4 | ja | `exit 1`, `konfig` rot mit Skalierung `0,4937`, dazu `waterKm` und `seaKm`, sieben Schritte `ausgelassen`, "kein SQL: konfig rot", `git status` leer |
| 5 | ja | `exit 1`, `konfig` rot nennt `race.slug`, sieben `ausgelassen`, "Erzeugt" leer, `git status` leer |
| 6 | ja | `exit 1`, `szene` und `meer` rot, die anderen sechs `bestanden`, SQL da, `git status` leer. Bericht unten |
| 7 | ja | `exit 1`, `strecke` rot mit Sagrada Família 9035 m, sechs `ausgelassen`, "kein SQL: strecke rot", genau eine geänderte Datei, nach `git checkout` leer |
| 8 | ja | `routes.ts` 1 dazu, 1 weg (gegen `30da327`, einen lokalen Branch `phase-2` gibt es hier nicht) |
| 9 | ja | `geometry.ts` genau die eine Zeile, `1 1` (ebenso) |
| 10 | ja | 1, und Exit 1 mit Meldung bei `nix-2027`. Bilder bytegleich, kein `git checkout` nötig |
| 11 | teils | `bundle` 0, `privacy` 0, `race-page` 2, siehe Abweichungen. Die drei geänderten Dateien: 15 von 15 bestanden. Die ganze Suite (heute 35 Tests in 15 Dateien) lief hier nicht |
| 12 | ja | `npm run check` 0 Fehler, `npm run build` grün, `npm test` 827 Tests in 59 Dateien grün (ohne dieses Paket 762 in 58) |
| 13 | offen | Tore laufen beim Lead |

Dazu eine Probe mit einem **künstlichen** Cache (eine erfundene Küstenlinie, ein erfundenes Haus), nur für die Logik und danach gelöscht. Kein Ersatz für Prüfpunkt 3. Gesehen: `szene` läuft bis zum Schreiben durch, `meer` meldet die Zeile `seaKm`, `meer` meldet eine Konfig ohne gemessene Küste, und ein Lauf ohne roten Schritt endet mit `exit 0`.

### Bericht aus Prüfpunkt 6 (leerer Cache)
````markdown
## Bericht barcelona-2027

überschreibt vorhandenes Rennen

### Schritte

- konfig: bestanden (scripts/races/barcelona-2027.json)
- strecke: bestanden (773 auf 200 Punkte, Skalierung 0,9873, neben der Strecke: Sagrada Família 59 m, Fòrum am Meer 146 m)
- szene: rot
```
scripts/fetch-osm.ts barcelona-2027 --offline endete mit 1
missing:    buildings-tile-1, buildings-tile-2, buildings-tile-3, buildings-tile-4, parks, water, trees, coastline
Not all parts loaded, scene.json not written. Run again later, cached parts are kept.
Cache: .cache/leer/barcelona-2027, ohne --fetch wird nichts nachgeladen
```
- details: bestanden (passt zur Szene, nicht neu erzeugt)
- meer: rot
```
Datei fehlt: .cache/leer/barcelona-2027/coastline.json
```
- handy: bestanden (unverändert)
- bild: bestanden (public/og/barcelona-2027.png)
- budget: bestanden (alle Grenzen eingehalten)

### Erzeugt

- `scripts/races/barcelona-2027.json`
- `src/content/races/barcelona-2027.json`
- `public/data/barcelona-2027/scene.json`
- `public/data/barcelona-2027/trees.json`
- `public/data/barcelona-2027/details.json`
- `public/og/barcelona-2027.png`
- `supabase/functions/phone/routes.ts`
- `supabase/functions/milestones/races.ts`

### Budgets

- scene.json (gzip): 432,8 kB (höchstens 800 kB), in Ordnung
- trees.json (gzip): 135,3 kB (höchstens 200 kB), in Ordnung
- Vorschaubild: 76,6 kB (unter 300 kB), in Ordnung
- Stadt, Dreiecke: 378.236 (unter 380.000), in Ordnung

### Für Dima

- Zeile in `public.races` anlegen. Die zweite Anweisung braucht die Migration `20261125000000_weather.sql`:
```sql
insert into public.races (slug, runner_name, planned_start, target_sec, bib, start_block, distance_km)
values ('barcelona-2027', 'Dima', '2027-03-14T07:30:00Z', 13500, null, null, 42.195)
on conflict (slug) do nothing;
update public.races set weather_lat = 41.3986, weather_lng = 2.1843 where slug = 'barcelona-2027';
```
- Der Receiver Endpoint in Overland muss auf `?race=barcelona-2027` enden (`docs/decisions/2026-12-02-handy-quelle.md`, Einrichten, Schritt 5)

### Nicht geprüft

- Dreiecke im Folgemodus (Grenze 120.000, `e2e/follow-budget.e2e.ts` kennt nur Barcelona)
- 60 Bilder pro Sekunde auf Dimas Handy
- Sichtprüfung von `/dev/scene` und der Rennseite
- Vorschau in WhatsApp nach dem Deploy
````

### Abweichungen
- **Zweite Kopie der Strecke, neu seit dem 22.12.:** Die Function `milestones` hat mit `supabase/functions/milestones/races.ts` eine eigene Kopie von `timezone` und `course.km`. Die Datei stand nicht in der Liste und blieb zuerst von Hand gepflegt. Seit dem Nachtrag erzeugt sie der Ablauf
- `routesChanged` vergleicht `routes.ts` auch mit dem letzten Commit, nicht nur mit dem Stand vor dem Lauf. Sonst fehlte die Zeile zum Deploy im zweiten Lauf eines Rennens am Meer, und dessen Bericht zählt
- Prüfpunkt 11: `e2e/race-page.e2e.ts` hat seit dem 22.12. (`8ab7ac4`) einen eigenen Mausrad-Test nur für Barcelona, daher 2 statt 0. Die Schleife über die Rennen nennt keins mehr fest, den Test habe ich wegen "Sonst keine Änderung an den Checks" gelassen
- Die gzip-Größen liegen 1 bis 2 % unter denen vom 18.12. (432,8 statt 439,4 kB). `scene.json` ist bytegleich zu `f1f469e`, der Unterschied kommt also vom Packen auf diesem Rechner. Das Vorschaubild ist heute 76,6 kB groß
- `overwrites` gilt erst, wenn `konfig` bestanden ist. Vorher überschreibt der Lauf nichts
- Falscher Aufruf (keine oder zwei Konfigs) endet mit Exit 2 wie bei `scripts/gate.ts`
- `checkConfig` meldet auch eine fehlende Liste `landmarks`, sonst bräche `new-race.ts` mit einem Stacktrace ab

### Nachtrag (23.12., vom Lead freigegeben)
Zwei Folgepunkte, gebaut auf Branch `nacht2/rennen`. Dafür kamen drei Dateien dazu, die nicht unter "Erlaubte Dateien" stehen: `scripts/fetch-details.ts`, `supabase/functions/milestones/races.ts`, `tests/milestones.test.ts`.

1. **Kopie für die Meldungen:** Der Schritt `handy` schreibt jetzt auch `supabase/functions/milestones/races.ts` (`milestonesModule`). Für die zwei Rennen ändert sich nur Kopfzeile 3. `tests/milestones.test.ts` prüft alle Rennen in `src/content/races/`, ein fehlendes fällt auf. Der Bericht verlangt den Deploy von `milestones`, wenn sich eine der beiden Kopien ändert, und den von `phone` nur bei der Strecke. `reportText` bekommt dafür `racesChanged`
2. **Kartendetails:** Neuer Schritt `details` nach `szene`. `details.json` trägt eine Prüfsumme der Häuser aus ihrer `scene.json`. `detailsProblem` vergleicht sie mit derselben Funktion wie die Seite (`detailsFor` in `src/lib/details.ts`)
   - Passt sie, bleibt die Datei unverändert, auch mit `--fetch`. Die heutigen zwei Dateien stammen aus Overture Maps (`docs/decisions/2026-12-22-kartendetails.md`), der Ablauf ersetzt sie also nicht
   - Fehlt sie, ist sie defekt oder gehört sie zu einer anderen Szene, läuft `scripts/fetch-details.ts`, ohne `--fetch` nur aus dem Cache. Reicht der nicht, ist der Schritt rot und die alte Datei bleibt liegen. Die Seite zeigt die Stadt dann ohne Details
   - `scripts/fetch-details.ts` kennt jetzt `OSM_CACHE` und `--offline` wie `scripts/fetch-osm.ts`

Grenze der Erkennung: Die Prüfsumme sieht nur die Häuser. Ändern sich in `scene.json` und `trees.json` nur Parks, Wasser oder Bäume, oder ändert sich nur der Verlauf der Strecke bei gleichen Häusern, gilt die alte `details.json` weiter als passend.

Gelaufen, mit der Sperre für Overpass:
- Prüfpunkte 2, 4, 5, 6 und 7 wie oben, Prüfpunkt 2 auch für `fetch-details.ts`
- In einem Wegwerf-Klon mit künstlichem Cache: neue Szene ohne Details im Cache ergibt `details` rot und eine unveränderte Datei, mit Cache wird sie neu erzeugt, der nächste Lauf mit `--fetch` lässt sie stehen. `szene` rot und `details.json` fehlt ergibt rot ohne Abruf. Nur die Zeitzone geändert: `races.ts` neu, der Bericht nennt nur den Deploy von `milestones`, auch im zweiten Lauf
- `npm run check` 0 Fehler, `npm test` 922 Tests in 63 Dateien grün, davon 70 in `tests/add-race.test.ts`

Offen: `tests/details.test.ts` nennt Barcelona und Hamburg fest. Die Grenze von 260 kB für `details.json` prüft bei einem neuen Rennen weder der Test noch der Schritt `budget`.

### Nicht geprüft
- `--fetch` mit echtem Overpass (nicht erlaubt), nur die Argumente im Test. `scripts/fetch-details.ts` lief noch nie gegen den echten Server

## Tore

## Review
### Vor dem Bau (18.12.): Änderungswünsche eingearbeitet
Der Gegenleser hat das Paket vor dem Bau gelesen, Urteil "erst ändern". Diese Überschrift ist keine Abnahme des Baus.
1. Kein SQL bei rotem Lauf: `reportText` mit `sql: string | null`, Ablauf unter "Am Ende", Prüfpunkte 4, 5 und 7
2. `strecke` rot lässt die späteren Schritte aus: Ablauf, Regeln vor Schritt 1, neue Gegenprobe in Prüfpunkt 7
3. `meer` ist rot, wenn `seaDiff` nicht `null` ergibt: Ablauf, Schritt 4, dazu die Annahmen
4. Overpass: `fetchOsmArgs` mit Testfall in Prüfpunkt 1, Sperre über `NODE_OPTIONS` am Anfang von "Prüfpunkt", gilt für 2, 3 und 6
5. Tabu-Datei: Prüfpunkt 9
6. "Erzeugt" mit sechs Pfaden, Konfig zuerst: Ablauf unter "Am Ende", Prüfpunkt 3
7. Testzahlen und Aufruf der Tore: Prüfpunkte 12 und 13

Dazu die Hinweise des Leads: Schlüssel in `routesModule`, Kindprozesse ohne Shell, Start nur im Repo-Root, strengere Zahlen in `checkConfig`, `raceRowSql` wirft, `checkGpx`, Zeile "überschreibt vorhandenes Rennen", Grenzfall `checkScale(100, 97)`, gerundeter Wetterpunkt, `git checkout -- public/og` nach Prüfpunkt 10, Importe des Tests, zwei Sätze im `README.md`.

Abweichungen vom Urteil:
- Ist `strecke` rot, ist auch `budget` `ausgelassen`, nicht nur die vier genannten Schritte (Begründung unter Annahmen)
- Die Sperre hat eine andere Form als der Vorschlag. Der Vorschlag endete mit `SyntaxError: Unexpected end of input`, weil `NODE_OPTIONS` am Leerzeichen hinter `const` trennt

### Vor dem Bau (18.12.): abgenommen
Derselbe Gegenleser, zweiter Durchgang auf der Fassung `a33b5b4`. Alle sieben Punkte sind behoben. Die Sperre für Overpass hat er mit dem Wert aus dem Paket selbst ausprobiert (Node 22, nur Adressen auf `.invalid`): "Overpass gesperrt" kommt auch im Kindprozess, `localhost` geht durch. Die erwarteten Zustände in den Gegenproben passen zu den Regeln im Ablauf.

Sein einer Wunsch ist eingetragen (Prüfpunkt 1: GPX in Tests nur aus `tests/fixtures/`). Die Kopfzeile nennt jetzt Klasse und Risiko.

Hinweis für den Umsetzer: Die Sperre prüft `String(u)`. `scripts/fetch-osm.ts` übergibt heute einen Text, damit wirkt sie. Ein `Request`-Objekt ginge durch.

Nicht geprüft: die 9.034 m aus Prüfpunkt 7, das Verhalten von `NODE_OPTIONS` bei `astro build` und Playwright im Schritt `bild`.
