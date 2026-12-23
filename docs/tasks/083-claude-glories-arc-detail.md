# 083 Torre Glòries und Arc de Triomf, detaillierter
Besitzer: claude
Status: erledigt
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
Stand 23.12.2026, gebaut in der Cloud-Umgebung (ohne Grafikkarte), Basis `origin/phase-2`.

### Erledigt
- **Torre Glòries**, 2.752 Dreiecke (vorher 3.640, Grenze 9.000), ein Mesh. Glatter Körper mit weichen Normalen: Oval 39,4 × 35,4 m, gerade bis 76 m, dann eine Viertelellipse bis 144,4 m. Bei 115 m ist er 32,4 × 29,1 m breit, belegt sind 32 × 28 m. Aus dem Shader kommen das Raster von 92,5 cm (unten Rot, oben Blau, dazwischen Zungen und einzelne Bleche), rund 4.400 Fenster ohne Ordnung mit mehr im Norden, die Lamellen von 120 × 30 cm mit verschieden klarem Glas, ein Glanzstreifen zur Sonne, die Kuppel mit 26 Meridianen und Ringen alle 1,85 m. Unten der Wasserring des Kraters
- **Arc de Triomf**, 6.940 Dreiecke (vorher 2.292, Grenze 7.000), ein Mesh. Acht runde Halbsäulen statt eckiger Pfeiler, Sockel auf dem OSM-Umriss mit gelben und roten Ziegelbändern und grünem Kachelfries, Kranz mit 48 Provinzwappen und dem Wappen Barcelonas auf dem Schlussstein, vier Friese mit Figuren, zwölf Famen mit Trompeten, vier Fledermäuse, königliches Wappen zwischen zwei Löwen auf beiden Seiten, Sterne im Gesims, acht Kuppeln mit Kronen. Die Öffnung ist frei
- Quellen zu jedem Maß und Merkmal stehen im Kopf von `sights.ts`, die Annahmen auch
- Ein neuer Token `--landmark-green` (hell #5C9A6C, dunkel #3F7A55) für die belegten grünen Kacheln. `--landmark-tile` ist türkis, `--flag-4` leuchtet im Dunkelmodus. Regel in `docs/DESIGN.md`
- `landmarks.ts`: `ColorRange` darf eine eigene Oberfläche `grain` tragen, `drawGrain` hat drei neue Arten (`TOWER_WALL`, `TOWER_DOME`, `STEADY`) und gibt eine Funktion zurück, die in `setColors` die Farben des Turms setzt. Die Funktionen der Sagrada sind nicht angefasst

### Belege
- Tests zuerst rot (4 von 6 neuen Fällen), danach `npm test`: 64 Dateien, 1.050 Tests grün (vorher 1.044). `npm run check`: 0 Fehler. `npm run build`: 11 Seiten
- Dreiecke im Folgemodus an der gebauten Seite, alle 10 m, je Reihe 192 Punkte, Grenze 118.000:

| Größe | Zoom | km 0 bis 0,5 | km 32,5 bis 33,4 | km 41,7 bis 42,19 |
|---|---|---|---|---|
| 1280 × 800 | normal | 95.625 (km 0,10) | 110.890 (km 33,00) | 104.614 (km 42,09) |
| 1280 × 800 | `zoom(4)` | 110.968 (km 0,48) | 98.928 (km 33,01) | 102.874 (km 42,12) |
| 390 × 844 | normal | 75.237 (km 0,15) | 90.700 (km 32,98) | 78.001 (km 42,11) |
| 390 × 844 | `zoom(4)` | 70.379 (km 0,36) | 59.244 (km 33,29) | 72.735 (km 41,92) |

- Andere Wahrzeichen: Alle 14 Bauten, die Sagrada Família und die Elbphilharmonie vorher und nachher gerendert, hell und dunkel, Pixel für Pixel verglichen. Unterschiede nur bei Torre Glòries und Arc de Triomf, alle anderen sind identisch
- Flimmern: Kamera in acht kleinen Schritten um das Modell, mittlere Änderung je Bildpunkt und Farbkanal (0 bis 255). Turm bei 400 m vorher 2,94, jetzt 0,60. Bogen bei 230 m vorher 1,30, jetzt 1,07
- Bilder: `docs/decisions/2026-12-23-wahrzeichen-detail/glories-arc-modell.jpg` und `glories-arc-schwenk.jpg` (km 32,8, 32,9, 32,96, 0,05 und 42,1), hell und dunkel angesehen, keine schwarzen Flächen an den Modellen

### Abweichungen vom Auftrag
- Bei km 0,05 ist der Arc de Triomf nicht zu sehen: Der Start liegt laut Strecke 1.009 m entfernt, der Bogen steht nur am Ziel. Das Bild zeigt die Stelle trotzdem
- Das Tragwerk der Kuppel ist ein Muster im Shader, keine eigenen Dreiecke. So flimmert es in der Ferne nicht
- Der Krater liegt nicht tiefer, weil der Boden der Karte flach ist. Gezeigt wird nur das Wasser, seine Breite ist eine Annahme
- Steinbänder an den Pfeilern des alten Modells sind weg, dafür fand sich kein Beleg

### Nicht geprüft
- Echtes Handy: Bildrate und Aussehen auf dem iPhone. Der Turm rechnet je Bildpunkt mehr als vorher
- `npm run e2e` und `scripts/gate.ts` (so vorgesehen)
- Fotos der Bauten: Wikimedia Commons war aus der Umgebung nicht erreichbar. Die Formen folgen den Beschreibungen der Quellen, kein Abgleich mit einem Foto

### Aufgefallen
- Am Handy zeigt der Schwenk nur etwa die untere Hälfte des Turms, der Rest liegt hinter den Karten oben oder außerhalb des Bilds. Die Schwenks gehören nicht zum Paket
- Das Ziegelmuster zittert an schrägen Wänden der anderen Wahrzeichen, weil die Richtung der Wand je Bildpunkt leicht schwankt. `STEADY` behebt das am Arc de Triomf. Für die anderen blieb es, weil sie unverändert aussehen sollten

## Tore

## Review
Gegenleser (Opus, 23.12.): kein Fehler an Geometrie und Shader. Änderungswünsche zum Stand nach dem Zusammenführen, vom Disponenten umgesetzt: km 25,29 ganz herausgezoomt im e2e, Bilder neu und in `docs/decisions/2026-12-23-wahrzeichen-detail.md` verlinkt, Gestaltung dort begründet. Die Änderung an `glance.ts` und `trees.ts` stand in keinem Paket und ist dort als Entscheidung des Disponenten beschrieben. Offen: Am Handy liegt die Turmspitze beim Schwenk weiter hinter den HUD-Karten.

Gegenprüfung mit Fotos (Opus 5.6 und Fable 5.2, 23.12.): Der Turm war unten fast ganz rot statt zu einem Viertel bis einem Drittel, der Bogen hatte grüne Kacheln, die es nicht gibt. Am Handy lag die Turmspitze hinter den Karten. Nachgebaut in Paket 085, der Schwenk in Paket 084.
