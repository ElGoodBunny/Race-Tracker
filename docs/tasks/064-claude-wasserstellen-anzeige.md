# 064 Wasserstellen sichtbar
Besitzer: claude
Status: erledigt
Branch: claude/064-wasserstellen-anzeige-836011
Roadmap: Phase 3, Wasserstellen per Konfig (Folge von 035 und 061)

## Worum es geht
Paket 061 hat die 15 Verpflegungsstellen für Barcelona in `waterKm` eingetragen. Die Seite nennt sie bisher nur im FAQ, und dort reiht der Satz Dezimalkommas mit Listenkommas ("bei km 5,0, 7,5, 10,0, …"). Die Stellen sollen in der 2D-Karte und in der 3D-Ansicht zu sehen sein.

## Auftrag
1. FAQ (Entscheidung Lead zu Rückfrage 061/3): Liste mit Semikolon trennen, ganze km ohne ",0": "bei km 5; 7,5; 10; …; 37,5 und 40". Einzelwert ebenso ("bei km 5"). Seestrecken-Satz: gleiche Zahlenregel prüfen. Test zuerst
2. 2D-Karte (Ersatz ohne WebGL): Wasserstellen als kleine Marker an der Strecke, Token-Farben, hell und dunkel
3. 3D: Wasserstellen dezent an der Strecke, passend zu `docs/VISION.md` und den Referenzbildern. Instancing, Folgemodus höchstens 120.000 Dreiecke. Beschriftung nur, wenn sie zur Label-Logik passt (008, 041)
4. Optional: "Als Nächstes" nennt die nächste Wasserstelle, nur ohne neue Felder und wenn klein, sonst Rückfrage

Nur `waterKm` aus den Rennendaten, nichts erfinden.

## Erlaubte Dateien
- `src/lib/live/faq.ts`, `tests/faq.test.ts`
- `src/components/CourseMap.astro`, `src/components/course-map.ts`
- `src/lib/view3d/` (neue Datei für die Wasserstellen, `view.ts` zum Einhängen, `geometry.ts` falls nötig), Tests dazu in `tests/`
- Durchreichen von `waterKm` wie bei `seaKm`: `src/pages/[race].astro`, `src/pages/dev/live.astro`, `src/components/LiveStage.astro`, eine Typzeile in `src/components/live-stage.ts`
- `docs/decisions/<datum>-wasserstellen-anzeige.md` und Ordner mit Screenshots, diese Datei

## Prüfpunkt
- `npm run check`, `npm test`, `npm run e2e` grün
- Sichtprüfung `/barcelona-2027` und `/dev/live`: Screenshots hell und dunkel, Desktop und Handy, JPEG Q80 höchstens 1200 px in `docs/decisions/<datum>-wasserstellen-anzeige/`

## Nicht Teil des Pakets
- Art der Stelle (Basis, Komplett, Gel, Obst): braucht ein Schemafeld (Rückfrage 061/2)
- Änderungen an `waterKm` selbst

## Rückfragen
1. **"Als Nächstes" mit Wasserstelle (Auftrag 4):** nicht gebaut. Die Liste zeigt Spots, "passiert" kommt vom SpotTracker und nie aus einem km-Vergleich (`upcoming.ts`). Für Wasserstellen bräuchte es einen eigenen Tracker oder eine km-Regel, dazu eine neue Zeilenart in `live-stage.ts`, wo andere Pakete parallel arbeiten. Kein neues Feld nötig, aber nicht klein. Soll das ein eigenes Paket werden?

## Ergebnis
Alle Punkte bis auf 4 erledigt. Begründungen in `docs/decisions/2026-12-02-wasserstellen-anzeige.md`.

- **FAQ:** "bei km 5; 7,5; 10; …; 37,5 und 40", Einzelwert "bei km 5". Seestrecken-Satz: gleiche Zahlenregel ("von km 27 bis 30"), Kommas zwischen den Gliedern bleiben, weil dort kein nacktes Dezimalkomma neben einem Listenkomma steht. Test zuerst rot, dann grün (`tests/faq.test.ts`). `fmtKm` unverändert, eigene Formatfunktion in `faq.ts`
- **2D:** Tropfen in `--water` mit Rand `--route`, links der Strecke, neben statt auf den km-Scheiben (7 Stellen liegen auf einer). Beim Build gezeichnet in `CourseMap.astro`, `course-map.ts` brauchte keine Änderung. Live wächst er mit `--k`, höchstens 1,6-fach
- **3D:** neue Ebene `src/lib/view3d/water.ts`, Tisch mit drei Bechern als ein `InstancedMesh`, 84 Dreiecke je Stelle. Links der Laufrichtung (Pins rechts), 0,5 m neben dem Band, am Meer neben den Schienen (`railsOuter` in `scene.ts`, `ribbonWidth` dort exportiert). Nur bis 300 m Kameraabstand. Keine Beschriftung, weil sie bei km 5, 10, … mit der km-Marke um denselben Anker konkurriert. `live-stage.ts`: nur die Typzeile um `waterKm` ergänzt. Durchgereicht über `[race].astro`, `dev/live.astro`, `LiveStage.astro`, `view.ts`
- **Abweichung:** Erster Wurf stellte den Tisch außerhalb der Schienenbreite auf, in der Eixample stand er damit in den Häusern. In der Sichtprüfung gefunden und behoben

Geprüft:
- `npm run check`: 0 errors
- `npm test`: 49 Dateien, 593 Tests grün (neu `tests/water.test.ts`: Seite, Abstand, gegenüber den Pins, Meerabschnitt, Drehung)
- `npm run e2e`: 21 passed
- Budget Folgemodus (`view.stats()`): höchstens 59.383 Dreiecke, Barcelona km 4,9 Desktop
- Sichtprüfung: 16 Bilder in `docs/decisions/2026-12-02-wasserstellen-anzeige/`, 3D auf `/dev/live` (Barcelona km 5, 27,5, 30,8, Hamburg km 7,2), 2D auf `/barcelona-2027` und `/hamburg-2026` ohne WebGL, hell und dunkel, Desktop und Handy
- Nicht geprüft: echtes Gerät, Safari (CSS `scale(min(var(--k),1.6))` in SVG nur in Chrome gesehen)

## Review
Claude, 02.12.: abgenommen. Gemeinsam mit 063 und 065 bis 067 mit echter `.env` geprüft: check 0 Fehler, 611 Tests, e2e 23/23. Rückfrage 1 ("Als Nächstes" mit Wasserstelle): später, eigenes Paket bei Bedarf.
