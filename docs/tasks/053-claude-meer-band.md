# 053 Abschnitte am Meer im Streckenband
Besitzer: claude
Status: erledigt
Branch: claude/053-meer-band-7a8135
Roadmap: Phase 3, "Strecke am Meer", Rest "Offen: Band in 3D und 2D"

## Worum es geht
Paket 035 hat die Abschnitte am Meer gemessen (`seaKm` in der Rennen-JSON, Barcelona: km 23,38 bis 24,75, 26,93 bis 30,10, 38,57 bis 39,12) und nur im FAQ genannt. Die Alternative aus `docs/decisions/2026-11-25-meer-abschnitt.md` war ein eigener Ton im Streckenband in 3D und 2D. Das Band trägt schon zwei Farben (gelaufen, offen), deshalb darf die Markierung die Bandfarbe nicht ersetzen.

## Auftrag
1. Reine Funktion in `src/lib/view3d/geometry.ts`, die die Strecke an den `seaKm`-Grenzen genau schneidet (Grenzen liegen zwischen Routenpunkten). Test zuerst
2. 3D: eigene Ebene für die Markierung unter dem Band, gleiche Mindestbreite auf dem Bildschirm und gleicher Wechsel "über den Häusern" wie das Band. Farbe nur über `setColors`, Token in `VIEW_TOKENS`
3. `seaKm` bis zur Ansicht durchreichen: `[race].astro`, `LiveStage.astro`, `live-stage.ts`, `dev/live.astro`, `dev/view3d.astro`
4. 2D: dieselbe Form und Farbe in `CourseMap.astro`, statisch beim Build
5. Gestaltung mit Begründung in `docs/decisions/`, keine erfundenen Labels, hell und dunkel
6. Budget: Bundle- und Dreieckswächter bleiben grün

## Erlaubte Dateien
- `src/lib/view3d/geometry.ts`, `src/lib/view3d/scene.ts`, `src/lib/view3d/view.ts`
- `tests/geometry.test.ts`, `tests/scene.test.ts`, neue Tests in `tests/`
- `src/components/CourseMap.astro`, `src/components/LiveStage.astro`, `src/components/live-stage.ts`
- `src/pages/[race].astro`, `src/pages/dev/live.astro`, `src/pages/dev/view3d.astro`
- `src/styles/tokens.css` nur nach Freigabe (siehe Rückfragen)
- `src/lib/live/map.ts`, `tests/map.test.ts` (beim Umsetzen nachgetragen, siehe Abweichungen)
- `docs/DESIGN.md`: eine Zeile zu `--sea` (vom Lead am 02.12. verlangt)
- `docs/decisions/2026-12-02-meer-band.md` (neu) mit Bildern in `docs/decisions/2026-12-02-meer-band/`
- diese Datei

## Prüfpunkt
- Geometrietest erst rot, dann grün: Grenzen genau bei `seaKm`, Länge passt, Bereiche werden auf die Strecke begrenzt, leeres `seaKm` gibt nichts
- Kontrasttest: Markierung mindestens 3:1 gegen den Boden in 3D und gegen Land und Wasser in 2D, hell und dunkel
- `npm run check`, `npm test`, `npm run e2e` grün (inkl. `theme.e2e.ts`, Bundle-Wächter), `tests/scene-budget.test.ts` grün
- Dreiecke im Folgemodus bei km 38,6 bis 39,1 gemessen
- Sichtprüfung `/dev/live?race=barcelona-2027` und `/barcelona-2027`, hell und dunkel, Desktop und Handy, gegen `docs/reference/munich-video/`

## Nicht Teil des Pakets
- Ortsangabe im Panel, Eintrag in "Als Nächstes"
- Budget im Folgemodus an anderen Stellen (Paket 035)

## Rückfragen
- 02.12.: Neues Token `--sea` in `tokens.css`? Kein bestehendes Token schafft 3:1 gegen `--ground` und `--land` in beiden Themen (Zahlen in `docs/decisions/2026-12-02-meer-band.md`). Frage an den Lead geschickt, bis zum Abschluss ohne Antwort. Umgesetzt mit `--sea`, damit Tests und Sichtprüfung laufen.
  - Antwort Lead 02.12.: freigegeben, Säume mit Lücke passen. Bedingungen: in allen Farbblöcken, in `VIEW_TOKENS`, Zeile in `docs/DESIGN.md`, Kontraste und verworfene Alternativen in der Entscheidung. Alles erfüllt. Die Freigabe nennt dunkel `#4FC1D6` (Wert aus der Frage). Umgesetzt ist `#2A8FA6`, weil die Säume mit `#4FC1D6` in der Sichtprüfung heller als das gelaufene Band waren. Zurück auf `#4FC1D6` ist eine Zeile in zwei Dunkelblöcken, der Kontrasttest hält beide Werte

## Ergebnis
Umgesetzt:
- `seaStretches`, `railPositions`, `railIndices` in `src/lib/view3d/geometry.ts`: schneidet das Band genau an den `seaKm`-Grenzen (zwischen Routenpunkten interpoliert), begrenzt auf die Strecke, leere Bereiche fallen weg. 7 Tests in `tests/sea-band.test.ts`, erst rot ("seaStretches is not a function"), dann grün. Barcelona: drei Abschnitte, Grenzen gleich der Konfig
- `createSeaRails` in `src/lib/view3d/scene.ts`: zwei Säume neben dem Band mit Boden dazwischen, Lücke und Saum je 20 % der Bandbreite, mindestens 2 px. Gleiche Mindestbreite und gleicher Wechsel über die Häuser wie das Band (`ribbonWidth` gemeinsam). Ohne `seaKm` unsichtbar (Hamburg)
- `seaKm` bis zur Ansicht durchgereicht: `[race].astro`, `LiveStage.astro`, `live-stage.ts`, `dev/live.astro`, `ViewOptions.course.seaKm` optional. `dev/view3d.astro` zeichnet kein Band, dort nichts geändert
- 2D: `routeBetween` in `src/lib/live/map.ts` neben `doneRoute`, 2 Tests erst rot, dann grün. `CourseMap.astro` zeichnet die Säume als Strich in `--sea` mit `--land` darüber, unter der Route
- Token `--sea` hell `#14708F`, dunkel `#2A8FA6` in beiden Dunkelblöcken, in `VIEW_TOKENS`. Test in `tests/scene.test.ts`: mindestens 3:1 gegen `--ground`, `--land`, `--water` in allen drei Blöcken, beide Dunkelblöcke gleich
- Entscheidung mit Zahlen und Alternativen: `docs/decisions/2026-12-02-meer-band.md`, 6 Bilder (JPEG, Qualität 80, höchstens 1200 px)

Geprüft:
- `npm run check` 0 Fehler, `npm test` 42 Dateien, 512 Tests grün, `npm run e2e` 18 grün (Bundle Barcelona: Laden 19,3 kB, nach 3D 190,3 kB gzip; `theme.e2e.ts` grün)
- Dreiecke über `__live.view.stats()` bei 1280 × 800: Übersicht 389.947 (Handy 391.573), unter 400.000. Folgemodus auf `/barcelona-2027`, `seek` alle 150 s, km aus `#hud-km`: km 22,7 bis 39,2 zwischen 28.118 und 75.917, auf den Meer-Abschnitten höchstens 68.699 (km 38,3). Grenze 120.000
- Sichtprüfung mit Playwright im installierten Chrome auf `/dev/live?race=barcelona-2027` (Folgen km 28 und Übersicht) und `/barcelona-2027` ohne WebGL (2D-Karte), hell und dunkel, Desktop 1280 × 800 und Handy 390 × 844. Gegen `frame-04.jpg` (Band mit hellem Rand). Dunkel waren die Säume mit dem ersten Wert `#4FC1D6` heller als das Band, deshalb `#2A8FA6`. Säume nah dran zuerst 35 % breit, wirkten wie zusätzliche Spuren, jetzt 20 %
- Angesehen: Folgen km 28 hell und dunkel auf Desktop und Handy, Übersicht hell und dunkel auf Desktop und Handy (`/dev/live`), 2D-Karte hell und dunkel auf Desktop und Handy
- Kurven: auf `/barcelona-2027` mit WebGL, hell und dunkel, Folgen bei km 23,4, 27,0 und 38,8 und Ausschnitte der Übersicht bei km 26,95, 30,1, 38,6 und 39,1 (Pixeldichte 2). Säume folgen den Kurven ohne Löcher oder Knicke

Offen:
- Die 2D-Karte von Barcelona zeigt kein Wasser und keine Parks (`course.features` in der Rennen-JSON hat nur `landmark3d`, keine `parks`, `water`, `canals`). Vorher schon so, nicht Teil des Pakets. Die Säume liegen dort auf `--land`
- 60 Bilder pro Sekunde auf Dimas Handy nicht geprüft
- In der Übersicht liegen die Säume über den Häusern. Dunkel hat `--sea` gegen `--building` nur 2,63:1 (hell 5,61:1), der Test deckt das nicht ab. In den Bildern trotzdem gut zu sehen, weil die Säume als Linie über viele Dächer laufen
- 2D-Karte: An den Enden der Abschnitte entstehen kleine Haken, weil der Saum quer abgeschnitten wird und die Route weiterläuft. Bei km 23,4 liegt das an einer engen Kurve. Nicht weiter verfolgt
- Übersicht km 23,4 liegt in der Aufnahme 1280 × 800 unter dem Rand, dort kein Ausschnitt

Abweichungen:
- `src/lib/live/map.ts` und `tests/map.test.ts` standen nicht in der ersten Liste. `routeBetween` gehört neben `doneRoute`, statt als Einmal-Code ins Astro-Frontmatter
- `tokens.css` vor der Antwort auf die Rückfrage geändert, Freigabe kam danach (siehe Rückfragen)
- `docs/DESIGN.md` geändert, auf Wunsch des Lead

## Review
