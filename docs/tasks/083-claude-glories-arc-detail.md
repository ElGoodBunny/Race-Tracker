# 083 Torre Glòries und Arc de Triomf, detaillierter
Besitzer: claude
Status: in Arbeit
Branch: claude/083-glories-arc-detail
Roadmap: Phase 2, Schritt 14 (Wahrzeichen)
Klasse: Oberfläche
Risiko: normal

## Worum es geht
Dima am 23.12. nach dem zweiten Test: "Der Nachbau der Wahrzeichen war schon in Ordnung bis ok. Ich hätte es gerne noch realistischer bzw. detaillierter." Torre Glòries (km 33) und Arc de Triomf (Start und Ziel, km 42,1) sind nach der Sagrada Família die auffälligsten Bauten an der Strecke. Beide Modelle stehen in `src/lib/view3d/sights.ts` (`glories`, `arc`).

## Auftrag
1. Torre Glòries: Heute 46 × 40 Facetten mit einer Farbe pro Facette. Am echten Turm sieht man eine glatte Hülle aus Glaslamellen über farbigem Blech (unten Rottöne, nach oben Blau, oben Glas) mit unregelmäßig verteilten quadratischen Fenstern. Bau das nach: glatter Körper, das Farbraster, die Fenster und die waagerechten Lamellen als Muster im Shader (`drawGrain` in `landmarks.ts`), oben die Glaskuppel mit ihrem Tragwerk, unten der Sockel, so wie er wirklich ist
2. Arc de Triomf: Heute ein Ziegelkörper mit Steinbändern, Pfeilern und Kronen. Bau die echten Merkmale nach: Ziegel im Mudéjar-Stil mit Steingliederung, der Bogen mit dem Kranz der Wappen, die Friese auf beiden Seiten als eigene Flächen, die Figuren an den Pfeilern als einfache Körper, die Pfeiler mit ihren Kronen, das Wappen oben. Die Öffnung bleibt frei, man läuft hindurch
3. Maße und Merkmale belegst du mit Quellen im Kopfkommentar von `sights.ts`. Was du nicht belegen kannst, baust du nicht
4. Rechenlast: Torre Glòries höchstens 9.000 Dreiecke, Arc de Triomf höchstens 7.000, je ein Zeichenaufruf wie bisher. Im Folgemodus an keinem Punkt mehr als 118.000 Dreiecke: gemessen alle 10 m zwischen km 0 und 0,5, km 32,5 und 33,4, km 41,7 und 42,19, normal und ganz herausgezoomt (`view.zoom(4)`), bei 1280 × 800 und 390 × 844. Heute höchstens 110.269 (km 0,06 herausgezoomt) und 108.905 (km 33,01)
5. Farben nur aus Tokens. Neue Tokens nur, wenn nötig, dann in `tokens.css` hell und dunkel, in `SIGHT_TOKENS` und mit Regel in `docs/DESIGN.md`
6. Tests zuerst rot in `tests/sights.test.ts`: Teile der Modelle (Namen in `ranges`), Höhe, Dreiecke, freie Öffnung des Bogens
7. Sichtprüfung: Bilder beider Modelle allein von zwei Seiten und auf der Rennseite beim Schwenk (Torre Glòries km 32,7 bis 33,0, Arc de Triomf km 0,05 und 42,1) am Handy (390 × 844), hell und dunkel, als JPEG in `docs/decisions/2026-12-23-wahrzeichen-detail/`. Schau die Bilder selbst an und bessere nach, bis beide stimmig aussehen

## Erlaubte Dateien
- `src/lib/view3d/sights.ts`
- `src/lib/view3d/landmarks.ts`
- `src/styles/tokens.css`
- `tests/sights.test.ts`
- `docs/DESIGN.md`
- `docs/decisions/2026-12-23-wahrzeichen-detail/glories-arc-modell.jpg`
- `docs/decisions/2026-12-23-wahrzeichen-detail/glories-arc-schwenk.jpg`
- `docs/tasks/083-claude-glories-arc-detail.md`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build` grün
- Messung aus Auftrag 4 mit Zahlen im Ergebnis
- Bilder aus Auftrag 7, hell und dunkel ohne schwarze Flächen
- Die anderen zwölf Wahrzeichen und die Sagrada Família sehen aus wie vorher

## Nicht Teil des Pakets
Sagrada Família (Paket 082 läuft parallel und ändert in `landmarks.ts` die Funktionen der Sagrada: in `landmarks.ts` fasst du nur `GRAIN`, `grainAttribute` und `drawGrain` an). Die anderen zwölf Wahrzeichen, die Schwenks der Kamera.

## Annahmen
- Dima will mehr Wiedererkennung, kein fotorealistisches Modell. Der flache, helle Stil der Karte bleibt
- `npm run e2e` läuft nicht im Paket (Port wird geteilt), der Disponent lässt es nach dem Zusammenführen laufen

## Rückfragen

## Ergebnis

## Tore

## Review
