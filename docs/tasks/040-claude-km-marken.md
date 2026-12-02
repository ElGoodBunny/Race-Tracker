# 040 km-Marken im Folgemodus
Besitzer: claude
Status: erledigt
Branch: claude/040-km-marken (von `phase-2`)
Roadmap: Phase 2, Schritt 10 (Labels), offener Punkt "km-Marken (gehört zu Schritt 7)"

## Worum es geht
Laut `docs/decisions/2026-11-13-3d-konzept.md` (Tabelle Folgemodus und Übersicht) zeigt der Folgemodus Labels für Läufer, Spots und km-Marken. Läufer und Spots stehen, die km-Marken fehlen. Wer zuschaut, sieht so nicht, wo auf der Strecke der Läufer gerade ist, außer über das Label des Läufers.

## Entscheidungen
- **Nur ganze Kilometer, nur im Folgemodus.** In der Übersicht wären es 42 Labels über der ganzen Stadt, dort zeigt das Konzept nur Läufer und angetippte Spots
- **Nur in der Nähe:** ganze km höchstens 600 m vor oder hinter dem Läufer, wie bei den Zuschauern (`CROWD_NEAR_KM`). Weiter weg liegen sie ohnehin außerhalb des Bildes, es entstehen keine Elemente für die ganze Strecke
- **Anker auf der Strecke am Boden**, nicht in der Luft: die Marke gehört zu einem Punkt der Straße
- **Niedrigste Priorität:** hinter Läufer und allen Spots. Überdeckt eine km-Marke ein anderes Label, fällt die Marke weg
- **Aussehen:** gleiche Pille wie die Spot-Namen, Text in `--muted`, Zahl in Geist Mono, zum Beispiel "22 km". So bleiben Namen von Freunden vorn

## Auftrag
1. Test zuerst, rot: welche km-Marken bei welchem Stand des Läufers (Nähe, ganze km, nicht 0, nicht über das Ziel hinaus)
2. `kmMarks` in `labels.ts`, Einbau in `createLabels`
3. Stil in `LiveStage.astro`
4. Sichtprüfung hell und dunkel, Desktop und Handy, Folgemodus und Übersicht

## Erlaubte Dateien
- `src/lib/view3d/labels.ts`, `src/components/LiveStage.astro`, `src/components/live-stage.ts` (Länge der Strecke an die Labels)
- `tests/labels.test.ts`
- diese Datei, `docs/ROADMAP.md`, `docs/decisions/2026-11-13-3d-konzept.md` (Nachtrag), `docs/decisions/2026-12-02-km-marken/`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build`, `npm run e2e` grün (e2e enthält "Labels kleben")
- Sichtprüfung mit Bildern: km-Marke im Folgemodus an der Strecke, keine in der Übersicht, kein Label überdeckt ein anderes

## Nicht Teil des Pakets
km-Schilder als 3D-Objekte, km-Marken in der Übersicht, das abgeschnittene Läufer-Label am Rand (Befund aus Paket 039).

## Rückfragen

## Ergebnis
Umgesetzt:
- `kmMarks(runnerKm, distanceKm)` in `labels.ts`: ganze km höchstens 600 m vom Läufer, nicht km 0, nicht das Ziel. Im Folgemodus als Label "22 km" am Boden auf der Strecke, Priorität unter allen Spots. Labels von Marken außer Reichweite werden entfernt
- `createLabels` bekommt die Länge der Strecke (`distanceKm`), `live-stage.ts` gibt sie mit. Stil `.label-km` mit `--muted` in `LiveStage.astro`

Geprüft:
- Test zuerst rot (2 Fälle), dann grün. `npm run check` 0 Fehler, `npm test` 447 grün, `npm run build` grün, `npm run e2e` 9 grün (mit "Labels kleben")
- Sichtprüfung in `docs/decisions/2026-12-02-km-marken/`: Barcelona km 21,93 mit Spot "Emil" bei 22,02, Folgemodus und Übersicht, hell und dunkel, Desktop 1200 × 900 und Handy 390 × 844. "22 km" steht auf der Strecke vor dem Läufer, Emil und die Marke überdecken sich nicht, in der Übersicht keine Marke
- Erster Versuch bei km 21,75: die Marke lag am oberen Rand unter dem HUD. Bei normalem Lauf wandert sie von dort nach unten ins Bild

Offen:
- Am Handy liegt das Label von Emil bei km 21,93 unter dem HUD (Befund aus Paket 011, wie in Paket 038)

## Review
