# 082 Sagrada Família, detailliertes Modell aus der Nähe
Besitzer: claude
Status: in Arbeit
Branch: claude/082-sagrada-detail
Roadmap: Phase 2, Schritt 14 (Wahrzeichen)
Klasse: Oberfläche
Risiko: normal

## Worum es geht
Dima am 23.12. nach dem zweiten Test: "Der Nachbau der Wahrzeichen war schon in Ordnung bis ok. Ich hätte es gerne noch realistischer bzw. detaillierter." Die Sagrada Família ist das wichtigste Wahrzeichen an der Strecke (km 13,8) und hat einen eigenen Kameramoment (Paket 047). Das Modell aus Paket 043 besteht aus glatten Drehkörpern auf Kästen. Aus der Nähe soll man die Kirche an ihren echten Merkmalen erkennen.

## Auftrag
1. Zwei Detailstufen. Das heutige Modell (`sagradaModel`) bleibt für die Übersicht und für große Abstände, unverändert. Neu ist ein Detailmodell, das nur gezeichnet wird, wenn die Kamera nah ist (gleiche Schwelle wie die Wahrzeichen aus `sights.ts`, `seen <= FINE_UNTIL_M` in `view.ts`). Es ist immer genau eines der beiden sichtbar
2. Das Detailmodell zeigt, was am echten Bau Stand Ende 2026 steht. Maße und Stand belegst du mit Quellen im Kopfkommentar, wie in `sights.ts`. Was du nicht belegen kannst, baust du nicht. Erwartet werden mindestens:
   - Türme mit Gaudís Kontur und den Reihen der Schallöffnungen (als Muster im Shader, siehe `drawGrain`, kein Dreieck pro Öffnung)
   - Apostelspitzen als eigene Form mit farbigem Mosaik, Evangelistentürme mit ihren Figuren als einfache Körper, Marienturm mit Krone und Stern, Jesusturm mit dem Kreuz
   - Geburtsfassade (Nordost) mit drei Portalen und der Zypresse, Passionsfassade (Südwest) mit den schrägen Säulen und der Galerie darüber
   - Langhaus mit niedrigeren Seitenschiffen, Fensterreihen mit Giebeln und den Fruchtkörben als farbigen Punkten, Dach nicht als ein glatter Giebel
   - Apsis mit Kapellenkranz, Sakristei, Kreuzgang als niedriger Ring
   - Glorienfassade nur so weit, wie sie Ende 2026 steht
3. Rechenlast: Das Detailmodell hat höchstens 30.000 Dreiecke und bleibt ein Zeichenaufruf. Im Folgemodus darf die Karte zwischen km 13,2 und 14,8 an keinem Punkt mehr als 120.000 Dreiecke zeichnen: gemessen alle 10 m, normal, Abstand mal 1,6 und ganz herausgezoomt (`view.zoom(4)`), bei 1280 × 800 und 390 × 844. Heute sind es bei km 13,84 schon 123.498 (normal, 1280 × 800), der e2e-Punkt 13,83 zeigt 118.918. Den Platz schaffst du über die Sichttiefe während des Moments (`MOMENT_DEPTH_M` in `view.ts`) oder eine andere Stelle in `view.ts`, nicht über weniger Stadt außerhalb des Moments. Übersicht höchstens 400.000 Dreiecke und 200 Aufrufe (heute 393.259 und 193)
4. Farben nur aus Tokens. Neue Tokens nur, wenn nötig, dann in `tokens.css` hell und dunkel, in der Token-Liste und mit Regel in `docs/DESIGN.md`
5. Tests zuerst rot: Detailmodell hat die genannten Teile (Namen in `ranges`), höchste Stelle 172,5 m, höchstens 30.000 Dreiecke, alle Farben stehen in der Token-Liste der Ansicht, das ferne Modell ist unverändert, es ist immer genau ein Modell sichtbar
6. Sichtprüfung: Bilder des Modells allein von vier Seiten und im Kameramoment bei km 13,6 bis 14,0 am Handy (390 × 844) und am Desktop, hell und dunkel, als JPEG in `docs/decisions/2026-12-23-wahrzeichen-detail/`. Schau die Bilder selbst an und bessere nach, bis die Kirche stimmig aussieht

## Erlaubte Dateien
- `src/lib/view3d/landmarks.ts`
- `src/lib/view3d/view.ts`
- `src/lib/view3d/scene.ts`
- `src/styles/tokens.css`
- `tests/sagrada.test.ts`
- `e2e/follow-budget.e2e.ts`
- `docs/DESIGN.md`
- `docs/decisions/2026-12-23-wahrzeichen-detail.md`
- `docs/decisions/2026-12-23-wahrzeichen-detail/sagrada-modell.jpg`
- `docs/decisions/2026-12-23-wahrzeichen-detail/sagrada-moment.jpg`
- `docs/tasks/082-claude-sagrada-detail.md`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build` grün
- Messung aus Auftrag 3 mit Zahlen im Ergebnis
- Bilder aus Auftrag 6, hell und dunkel ohne schwarze Flächen
- Themenwechsel malt das Detailmodell neu

## Nicht Teil des Pakets
Die Wahrzeichen in `sights.ts` (Paket 083 läuft parallel und ändert in `landmarks.ts` nur den Shader `GRAIN`, `grainAttribute`, `drawGrain`: dort nur ergänzen, nichts umbauen). Kamerafahrt des Moments, Licht in der Nacht, Elbphilharmonie.

## Annahmen
- Dima will mehr Wiedererkennung, kein fotorealistisches Modell. Der flache, helle Stil der Karte bleibt
- `npm run e2e` läuft nicht im Paket (Port wird geteilt), der Disponent lässt es nach dem Zusammenführen laufen

## Rückfragen

## Ergebnis

## Tore

## Review
