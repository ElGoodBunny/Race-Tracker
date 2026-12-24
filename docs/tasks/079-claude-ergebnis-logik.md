# 079 Ergebnisseite: Abschnitte und Stufen
Besitzer: claude
Status: erledigt
Branch: claude/079-ergebnis-logik (von `phase-2`)
Roadmap: VISION 5, Ergebnisseite. Klasse Logik, Risiko normal

## Worum es geht
`docs/VISION.md`, Abschnitt 5, verlangt nach dem Rennen: "Strecke eingefärbt nach Puls oder Pace, Splits, Replay". Dieses Paket baut nur die Rechnung dafür: Aus den Messpunkten einer Aufzeichnung wird pro km ein Wert für Pace und Puls und daraus eine Stufe von 0 bis 4. Farben, Markup und der Einbau in die Seite kommen in Paket 080.

Stand am 18.12. auf `f1f469e`, geprüft im Code:

Was es nach dem Ziel schon gibt
- Phase "Im Ziel": `src/pages/[race].astro:30` nimmt die Nettozeit aus der Rennendatei, die Pille in Zeile 67 zeigt "Im Ziel", Zeile 73 bis 77 zeigen Netto und Pace. Die Statuskarte hat den Zustand in `src/lib/live/status.ts:53`, die Hauptaktion "Zeiten ansehen" führt nach `#ergebnis` (`src/lib/live/status.ts:84`)
- Splits: Abschnitt `#ergebnis` mit der Tabelle alle 5 km (`src/components/Splits.astro:20`, Zeilen aus `splitRows` in `src/lib/live/splits.ts:33`). Dazu im Panel der 3D-Ansicht die letzten 8 km als Balken (`src/components/live-stage.ts:305`), gerechnet von `createStats` in `src/lib/live/stats.ts:16`
- Replay: Die 3D-Ansicht spielt `public/data/hamburg-2026/replay.json` ab (`src/components/live-stage.ts:52`), mit 1×, 10× und 60× (`src/components/LiveStage.astro:100`)

Was fehlt
- Nichts in `src/` färbt die Strecke nach einem Messwert. Die 2D-Karte zeichnet die Route in einer Farbe (`src/components/CourseMap.astro:53`), das 3D-Band kennt nur gelaufen und offen (`src/lib/view3d/scene.ts:217`)
- Es gibt keine Funktion, die Messpunkte zu Abschnitten der Strecke mit einem Wert zusammenfasst. `createStats` liefert Sekunden pro vollem km und einen Pulsschnitt über das ganze Rennen, aber keinen Puls pro km und keinen Rest bis ins Ziel

Lies vorher:
- `src/lib/live/stats.ts`: so werden die km-Durchgänge zwischen zwei Messpunkten interpoliert. Die neue Rechnung muss für volle km dieselben Zeiten liefern
- `src/lib/replay.ts` (`ReplaySample`) und `src/lib/live/source.ts` (`ReplayFile`)
- `tests/stats.test.ts`: so laden die Tests `replay.json` und bauen erfundene Punkte
- `docs/decisions/2026-11-12-architektur.md`, Absatz "Telemetrie wird nach dem Rennen statisch": Die Ergebnisseite rechnet aus `replay.json` und braucht kein Backend

## Auftrag
Eine neue Datei `src/lib/result.ts` mit reinen Funktionen. Kein DOM, kein three.js, kein `fetch`, keine Farbe. Kommentare im Code auf Englisch wie im Rest von `src/lib/`. Bestehende Dateien werden nur importiert, nicht geändert.

```ts
export type Metric = "hr" | "pace";
export const RESULT_STEPS = 5;

export interface ResultSegment {
  fromKm: number;
  toKm: number;
  /** Whole seconds per km, null when the segment was not measured. */
  pace: number | null;
  /** Mean pulse of the measurements in the segment, whole bpm, null without pulse. */
  hr: number | null;
}

export function replaySamples(file: ReplayFile): ReplaySample[];
export function timeAtKm(points: readonly Pick<ReplaySample, "t" | "km">[], km: number): number | null;
export function resultSegments(points: readonly ReplaySample[], distanceKm: number, stepKm?: number): ResultSegment[];
export function stepBounds(values: readonly (number | null)[]): number[];
export function stepOf(value: number | null, bounds: readonly number[], metric: Metric): number | null;
export function resultLegend(values: readonly (number | null)[], metric: Metric): { step: number; label: string }[];
export function resultSummary(points: readonly ReplaySample[], segments: readonly ResultSegment[], metric: Metric): string | null;
```

Die Regeln stehen hier wörtlich, weil die Zahlen im Prüfpunkt nur für genau diese Rechnung gelten.

### `replaySamples`
Macht aus den Spalten von `replay.json` eine Liste von Messpunkten, wie es `replaySource` in `src/lib/live/source.ts:43` intern tut.

### `timeAtKm`
Rennzeit in Sekunden, zu der `km` erreicht wurde. Die Punkte werden nach `t` sortiert. Der Start (0 s, 0 km) zählt als erster Punkt. Zwischen zwei Messpunkten wird linear interpoliert. Ein Punkt, dessen km kleiner ist als der bisher größte, wird übersprungen. Für `km <= 0` ist das Ergebnis 0. Liegt `km` hinter dem letzten Messpunkt, ist das Ergebnis `null`. Das ist dieselbe Regel wie in `createStats`.

### `resultSegments`
1. Grenzen: 0, `stepKm`, 2 × `stepKm` und so weiter, Vorgabe `stepKm = 1`. Die letzte Grenze ist `distanceKm`. Ist der Rest hinter der letzten vollen Grenze kürzer als die Hälfte von `stepKm`, gehört er zum letzten vollen Abschnitt. Sonst ist er ein eigener Abschnitt
2. Zeit an jeder Grenze aus `timeAtKm`. Endet die Aufzeichnung höchstens 0,05 km vor `distanceKm`, gilt die Zeit des letzten Messpunkts als Zeit im Ziel
3. Zu einem Abschnitt gehören die Messpunkte mit Zeit an der unteren Grenze ≤ `t` < Zeit an der oberen Grenze. Beim letzten Abschnitt zählt die obere Grenze mit
4. `pace` ist die Dauer des Abschnitts geteilt durch seine gemessene Länge in km, gerundet auf ganze Sekunden. Die gemessene Länge ist `toKm - fromKm`. Greift Regel 2, endet sie am km des letzten Messpunkts
5. `hr` ist das Mittel der Pulswerte dieser Messpunkte, jeder Punkt zählt gleich, gerundet auf ganze bpm. Punkte ohne Puls zählen nicht mit. Hat kein Punkt Puls, ist `hr` `null`
6. Ein Abschnitt mit weniger als zwei Messpunkten oder ohne Zeit an einer seiner Grenzen ist nicht gemessen: `pace` und `hr` sind `null`. So entsteht über eine Lücke kein Wert, den niemand gemessen hat

### `stepBounds` und `stepOf`
- `stepBounds`: Die Werte ohne `null` aufsteigend sortieren, `n` ist ihre Zahl. Die vier Grenzen sind die Werte an den Stellen `Math.floor(i * n / 5)` für `i` von 1 bis 4. Gibt es keinen Wert oder sind alle gleich, ist das Ergebnis eine leere Liste
- `stepOf`: `null` bleibt `null`. Bei leerer Liste ist die Stufe 2. Sonst sei `c` die Zahl der Grenzen, die kleiner oder gleich dem Wert sind. Für Puls ist die Stufe `c`, für Pace `4 - c`. Die höhere Stufe heißt also mehr Puls oder schneller

Beide rechnen mit den gerundeten Werten aus `resultSegments`. So landet ein Wert, der in der Tabelle als 171 steht, nie in einer Stufe, deren Legende bei 172 beginnt.

### `resultLegend`
Ein Eintrag pro Stufe, die bei den übergebenen Werten vorkommt, aufsteigend nach Stufe. Mit den Grenzen `b0` bis `b3` aus `stepBounds` und `f` als Formatierung (Puls: die ganze Zahl, Pace: `fmtPace` aus `src/lib/format.ts`):
- `c = 0`: `unter f(b0)`
- `c = 1` bis `3`: `f(b[c-1]) bis f(b[c] - 1)`, bei gleichen Enden nur `f(b[c-1])`
- `c = 4`: `ab f(b3)`
- Leere Liste der Grenzen: ein Eintrag mit Stufe 2 und dem einen Wert als Text

### `resultSummary`
Ein Satz mit echten Zahlen für die Kernaussage, wie `docs/DESIGN.md` es für Diagramme verlangt. Wörtlich:
- Puls: `Im Schnitt 170 bpm. Am höchsten lag der Puls auf km 21, dort im Mittel bei 181 bpm.` Der Schnitt ist das Mittel aller Pulswerte der Messpunkte, gerundet, also derselbe Wert wie `createStats(points).hr(Infinity).avg`. Der höchste km ist der Abschnitt mit dem größten `hr`, bei Gleichstand der erste. "Im Mittel" steht da, weil das HUD daneben den höchsten einzelnen Messwert zeigt (185)
- Pace: `Am schnellsten war km 6 mit 4:48 /km, am langsamsten km 20 mit 5:27 /km.` Bei Gleichstand der erste
- Ein Abschnitt heißt nach seiner Nummer in der Liste, der erste ist km 1
- `null`, wenn weniger als zwei Abschnitte einen Wert für die Messgröße haben

Texte ohne Gedankenstrich, ohne Ausrufezeichen, Zahlen aus den Daten.

## Erlaubte Dateien
- `src/lib/result.ts`
- `tests/result.test.ts`
- `docs/tasks/079-claude-ergebnis-logik.md`

Keine bestehende Datei in src/lib wird geändert, es wird nur aus ihnen importiert.

## Prüfpunkt
1. Erst rote Tests in `tests/result.test.ts`, dann der Code. Mit den echten Daten aus `public/data/hamburg-2026/replay.json` und `distanceKm = 21.0975`:
   - `resultSegments` liefert 21 Abschnitte, der letzte geht von 20 bis 21,0975
   - Pace pro Abschnitt in Sekunden: 304 303 304 296 297 288 298 308 307 302 295 297 297 300 307 310 315 308 318 327 318
   - Puls pro Abschnitt: 106 167 170 173 172 169 171 168 172 172 175 173 175 174 173 174 176 175 175 174 181
   - Die ersten 20 Pace-Werte sind die gerundeten Werte aus `createStats(points).splits(Infinity)`. Der 21. weicht ab (dort 322 für km 20 bis 21, hier 318 bis ins Ziel)
   - `stepBounds` für Puls: 170 172 174 175, für Pace: 297 302 307 310
   - Stufen Puls in der Reihenfolge der Abschnitte: 0 0 1 2 2 0 1 0 2 2 4 2 4 3 2 3 4 4 4 3 4
   - Stufen Pace: 2 2 2 4 3 4 3 1 1 2 4 3 3 3 1 0 0 1 0 0 0
   - `resultLegend` Puls: `unter 170`, `170 bis 171`, `172 bis 173`, `174`, `ab 175` für die Stufen 0 bis 4. Pace: `ab 5:10`, `5:07 bis 5:09`, `5:02 bis 5:06`, `4:57 bis 5:01`, `unter 4:57`
   - `resultSummary` liefert die beiden Sätze aus dem Auftrag Zeichen für Zeichen
2. Der Check "Puls ist echt" aus `docs/VISION.md`, in zwei getrennten Tests:
   - Messpunkt: `replaySource(replay).sampleAt(3600)` hat `hr` 174 und `km` 12,005
   - Abschnitt: Der Abschnitt, in dem km 12,005 liegt, ist der 13. (12 bis 13). Er hat `hr` 175, `pace` 297 und für Puls die Stufe 4. Die 174 ist der einzelne Messpunkt, die 175 das Mittel über den km. Beide Zahlen kommen aus der Datei
3. Fälle mit erfundenen Punkten (gleichmäßig 300 s pro km, ein Punkt alle 10 s, Puls 150, wenn nichts anderes dasteht):
   - `timeAtKm`: 0 bei km 0, Wert zwischen zwei Punkten, `null` hinter dem letzten Punkt. Punkte (300 s, 1,0 km), (310 s, 0,9 km), (360 s, 1,2 km): km 1,1 ist bei 330 s erreicht
   - 42,195 km: 42 Abschnitte, der letzte von 41 bis 42,195, alle mit `pace` 300. Der letzte Punkt liegt bei 12650 s und km 42,167, die Pace des letzten Abschnitts rechnet also mit 1,167 km und nicht mit 1,195
   - 10,6 km: 11 Abschnitte, der letzte von 10 bis 10,6
   - Hamburg mit `stepKm = 0.5`: 42 Abschnitte, der letzte von 20,5 bis 21,0975
   - Abschnitt ohne Puls: Punkte im 3. km mit `hr: null` ergeben dort `hr` `null` und `pace` 300
   - Lücke: ohne die Punkte mit 1500 < `t` < 2400 sind der 6., 7. und 8. Abschnitt nicht gemessen, alle anderen haben `pace` 300
   - Grenze: Der Punkt genau bei km 1 hat Puls 200. Der 1. Abschnitt hat `hr` 150, der 2. hat 152
   - Aufzeichnung endet bei km 21,06 von 21,0975: der letzte Abschnitt ist gemessen. Endet sie bei km 20,5: er ist es nicht
   - Drei Abschnitte mit Puls 150, 160 und 170: Stufen 1, 3 und 4
   - Alle Werte gleich: `stepBounds` ist leer, jede Stufe ist 2, `resultLegend` hat einen Eintrag, `resultSummary` für Puls nennt den ersten km
   - Nur `null`: `stepBounds` ist leer, `resultLegend` ist leer, `resultSummary` ist `null`
4. Nachrechnen ohne den neuen Code. Dieser Wegwerf-Befehl liest nur `replay.json` und muss im Projektordner genau diese fünf Zeilen ausgeben. Beim Kopieren die Einrückung entfernen, sonst schließt `EOF` nicht:
   ```
   node --input-type=module <<'EOF'
   import { readFileSync } from "node:fs";
   const r = JSON.parse(readFileSync("public/data/hamburg-2026/replay.json", "utf8"));
   const D = 21.0975;
   const at = (km) => { let a = { t: 0, km: 0 }; for (let i = 0; i < r.t.length; i++) { const b = { t: r.t[i], km: r.km[i] }; if (b.km >= km) return a.t + ((km - a.km) / (b.km - a.km || 1)) * (b.t - a.t); if (b.km >= a.km) a = b; } return null; };
   const edges = Array.from({ length: Math.floor(D) + 1 }, (_, i) => i);
   if (D - Math.floor(D) >= 0.5) edges.push(D); else edges[edges.length - 1] = D;
   const segs = edges.slice(1).map((to, i) => { const from = edges[i], t0 = at(from), t1 = at(to), last = i === edges.length - 2;
     const hr = r.hr.filter((h, j) => h != null && r.t[j] >= t0 && (last ? r.t[j] <= t1 : r.t[j] < t1));
     return { pace: Math.round((t1 - t0) / (to - from)), hr: Math.round(hr.reduce((a, b) => a + b, 0) / hr.length) }; });
   const bounds = (v) => { const s = [...v].sort((a, b) => a - b); return [1, 2, 3, 4].map((i) => s[Math.floor((i * s.length) / 5)]); };
   const bh = bounds(segs.map((s) => s.hr)), bp = bounds(segs.map((s) => s.pace));
   const step = (x, b) => b.filter((y) => y <= x).length;
   console.log("pace", segs.map((s) => s.pace).join(" "));
   console.log("hr", segs.map((s) => s.hr).join(" "));
   console.log("grenzen hr", bh.join(" "), "pace", bp.join(" "));
   console.log("stufe hr", segs.map((s) => step(s.hr, bh)).join(""), "pace", segs.map((s) => 4 - step(s.pace, bp)).join(""));
   const i = r.t.indexOf(3600);
   console.log("1:00:00", "hr", r.hr[i], "km", r.km[i], "schnitt", (r.hr.reduce((a, b) => a + b, 0) / r.hr.length).toFixed(3));
   EOF
   ```
   Erwartet (am 18.12. so gelaufen):
   ```
   pace 304 303 304 296 297 288 298 308 307 302 295 297 297 300 307 310 315 308 318 327 318
   hr 106 167 170 173 172 169 171 168 172 172 175 173 175 174 173 174 176 175 175 174 181
   grenzen hr 170 172 174 175 pace 297 302 307 310
   stufe hr 001220102242432344434 pace 222434311243331001000
   1:00:00 hr 174 km 12.005 schnitt 169.898
   ```
5. `npm run check` meldet 0 Fehler, `npm test` ist grün. Die Tests, die dieselben Daten festhalten, bleiben unverändert und grün: `tests/stats.test.ts`, `tests/replay.test.ts`, `tests/mixed-source.test.ts`
6. Das Bundle ändert sich nicht, weil noch keine Seite das Modul lädt: `grep -rn "lib/result" src/pages src/components` gibt nichts aus. `npm run e2e` ist grün, darin die Wächter `e2e/bundle.e2e.ts` (erstes Laden höchstens 30 kB, nach 3D höchstens 250 kB) und `e2e/follow-budget.e2e.ts` (höchstens 120.000 Dreiecke). `tests/scene-budget.test.ts` bleibt grün
7. Gegenprobe, je einmal und danach zurücknehmen, `git status --short` ist am Ende leer. Die roten Ausgaben ins Ergebnis:
   - In `stepOf` die Richtung für Pace umdrehen (`c` statt `4 - c`): Der Test der Pace-Stufen für Hamburg wird rot
   - In `resultSegments` den Rest immer als eigenen Abschnitt führen: Der Test "21 Abschnitte" wird rot
   - In `resultSegments` die untere Grenze ausschließen (`<` statt `≤`): Der Fall "Grenze" wird rot

## Nicht Teil des Pakets
- Farben, Tokens, Markup, Umschalter, Legende als Bild, Einbau in die Rennseite: Paket 080
- Das 3D-Band einfärben
- Kadenz und Höhe als weitere Messgrößen
- Änderungen an `createStats`, `splitRows` oder der Tabelle der Zwischenzeiten. Die Tabelle zeigt nach dem Ziel für Hamburg weiter geschätzte Zeiten alle 5 km (`src/lib/live/splits.ts:47`), obwohl die Aufzeichnung gemessene hätte. Das ist ein eigener Punkt
- Ein Skript, das nach einem Rennen aus der Tabelle `telemetry` eine `replay.json` schreibt. Es gibt nur die Gegenrichtung (`scripts/replay-to-telemetry.ts`) und den Weg über Strava (`scripts/streams-to-replay.ts`)

## Annahmen
- Ein Abschnitt ist 1 km lang. Dann haben Karte und Tabelle in Paket 080 dieselben Werte und die Tabelle bleibt mit 21 oder 42 Zeilen lesbar. Anderer Weg: 250 m, feiner auf der Karte, aber die Pace schwankt dann schon durch das GPS um einige Sekunden und die Tabelle hätte 84 oder 169 Zeilen. `stepKm` ist deshalb ein Parameter
- Ein Rest unter einem halben Abschnitt gehört zum letzten km. Die 97 m bis ins Ziel wären als eigener Abschnitt zu kurz für eine Pace. Anderer Weg: eigener Abschnitt, in der Kernaussage ausgenommen
- Puls als Mittel der Messpunkte, wie `createStats` den Schnitt rechnet. Anderer Weg: nach Zeit gewichtet. Bei einem Punkt alle 4 s ist der Unterschied kleiner als 1 bpm
- Stufen als Fünftel der Rangfolge. Bei Hamburg liegen 19 von 21 Pulswerten zwischen 167 und 176, die Grenzen 170, 172, 174 und 175 lassen deshalb 1 bpm wie einen Stufensprung aussehen. Die Legende nennt die Grenzen, damit das sichtbar bleibt. Anderer Weg: fünf gleich breite Stufen zwischen kleinstem und größtem Wert. Dann drückt der erste km mit 106 bpm (die Uhr findet den Puls erst nach dem Start) alle anderen in die oberste Stufe
- Weniger als zwei Messpunkte heißt nicht gemessen. Anderer Weg: über die Lücke interpolieren, dann stünde auf der Ergebnisseite eine Pace, die niemand gemessen hat
- Die Datei liegt in `src/lib/` und nicht in `src/lib/live/`, weil sie auf einer fertigen Aufzeichnung rechnet
- Abweichung vom Beispiel in `docs/decisions/2026-12-18-agentensystem.md` ("Farbe bei 1:00:00 entspricht 174 bpm"): Bei 1:00:00 steht der Läufer bei km 12,005, der Abschnitt dort hat im Mittel 175 bpm. Geprüft werden beide Zahlen, siehe Prüfpunkt 2

## Rückfragen

## Ergebnis
Stand 23.12.2026, gebaut auf `nacht/ergebnis` zusammen mit Paket 080, eigene Commits.

Erledigt: `src/lib/result.ts` mit den sieben Funktionen aus dem Auftrag, `tests/result.test.ts` mit 22 Tests. Keine bestehende Datei in `src/lib/` geändert.

Geprüft
- Prüfpunkt 4 vor dem Bau gelaufen, alle fünf Zeilen wie erwartet
- Rot zuerst: `npx vitest run tests/result.test.ts` ohne Modul: `Cannot find module '../src/lib/result'`. Danach `Tests 22 passed (22)`
- `tests/stats.test.ts`, `tests/replay.test.ts`, `tests/mixed-source.test.ts` unverändert und grün (mit den neuen Tests zusammen 56)
- `npm run check`: 0 errors, 0 warnings, 1 hint. `npm test`: 59 Dateien, 784 Tests grün
- `grep -rn "lib/result" src/pages src/components` war nach diesem Paket leer. `e2e/bundle.e2e.ts` grün: Hamburg `Laden 28.2 kB gzip`, `nach 3D ohne Supabase 200.5 kB gzip`. `e2e/follow-budget.e2e.ts` lief am Ende von Paket 080, Ergebnis dort. Den ganzen `npm run e2e` habe ich nicht laufen lassen, laut Auftrag nur die betroffenen Dateien

Gegenproben, je einmal, danach zurückgenommen
- `stepOf` gibt für Pace `c` zurück: `counts a faster pace as the higher step` rot, `expected [ 2, 2, 2, +0, 1, +0, 1, 3, 3, …(12) ] to deeply equal [ 2, 2, 2, 4, 3, 4, 3, 1, 1, 2, …(11) ]`
- Rest immer als eigener Abschnitt: 7 Tests rot, darunter `has 21 segments, the last one from 20 km to the finish`, `expected [ Array(22) ] to have a length of 21 but got 22`
- Untere Grenze ausgeschlossen: 3 Tests rot, darunter `counts the point at the boundary to the segment that starts there`, `expected 150 to be 152`

Auslegungen
- "Letzter Messpunkt" in Regel 2 ist der letzte Punkt, der nicht zurückspringt. Das passt zur Regel in `timeAtKm`
- Ein Rennen, das kürzer ist als ein halber Abschnitt, bekommt einen Abschnitt statt keinen. Der Fall steht nicht im Paket

Abweichung: Das Paket nennt den Branch `claude/079-ergebnis-logik` von `phase-2`. Beide Pakete liegen nach Auftrag des Leads auf `nacht/ergebnis`.

## Tore

## Review
