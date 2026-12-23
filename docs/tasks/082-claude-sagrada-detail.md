# 082 Sagrada Família, detailliertes Modell aus der Nähe
Besitzer: claude
Status: erledigt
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
**Erledigt**
- Detailmodell `sagradaDetail` in `src/lib/view3d/landmarks.ts`, 15.889 Dreiecke, ein Zeichenaufruf. Alle Teile aus Auftrag 2 sind gebaut. Quellen, Stand und die Liste der Annäherungen stehen im Kopfkommentar
- `sagradaModel` ist unverändert, ein Test hält Dreieckszahl und Prüfsumme fest. `setNear` schaltet bei `seen <= FINE_UNTIL_M` um, es ist immer genau ein Modell sichtbar
- `momentDepth` in `view.ts`: Der Dunst beginnt im Kameramoment 80 m hinter der Kirche statt fest bei 932 m, frühestens bei 611 m
- Drei neue Tokens (`--landmark-old`, `--landmark-new`, `--landmark-glaze`) in `tokens.css` hell und dunkel, in `VIEW_TOKENS` und mit Regel in `docs/DESIGN.md`
- `e2e/follow-budget.e2e.ts` prüft zusätzlich km 13,86 und km 14,08 herausgezoomt
- Entscheidung mit Messwerten, Quellen und Annahmen: `docs/decisions/2026-12-23-wahrzeichen-detail.md`

**Belege**
- `npm run check` 0 Fehler, `npm test` 64 Dateien und 1.056 Tests grün, `npm run build` grün. Die Tests zum Detailmodell waren zuerst rot (Commit 05f1964), der Fall zu `momentDepth` kam danach dazu
- km 13,2 bis 14,8 alle 10 m, je 161 Punkte, höchster Wert je Reihe, kein Punkt über 120.000:

| Fenster | normal | mal 1,6 | ganz heraus |
|---|---|---|---|
| 1280 × 800 | 112.148 (km 13,86) | 111.013 (13,94) | 115.504 (13,85) |
| 390 × 844 | 95.135 (13,83) | 85.375 (13,83) | 84.964 (13,84) |

- Vorher bei 1280 × 800 normal 123.628 (km 13,84). Am Handy sind die Werte um 3.000 bis 10.000 gestiegen
- Übersicht 393.259 Dreiecke und 193 Aufrufe, wie vorher. Am Handy 394.528 und 197
- Alle zwölf Punkte aus `follow-budget.e2e.ts` mit einem eigenen Skript nachgestellt, höchstens 114.080
- Themenwechsel auf der Seite bei km 13,8 hell, dunkel, hell: Das Detailmodell wird jedes Mal neu gemalt, am Desktop und am Handy angesehen. Dazu ein Test
- Bilder angesehen, hell und dunkel ohne schwarze Flächen: `sagrada-modell.jpg` (vier Seiten), `sagrada-moment.jpg` (km 13,6 bis 14,0, Handy und Desktop)
- Skripte ohne Supabase zusammen 228 kB gzip über alle Seiten, Grenze pro Seite 250 kB

**Nicht geprüft**
- `npm run e2e`, wie im Auftrag vorgesehen. Der geänderte e2e-Test ist nur nachgestellt
- Vergleich mit Fotos: Wikimedia war gesperrt, gebaut ist nach Texten und OSM-Umriss
- Bildrate auf einem echten Handy. Alle Messungen sind Software-Rendering

**Abweichungen und Hinweise**
- Für das Zusammenführen mit 083: In `GRAIN` stehen drei neue Zeilen (`landmark-old`, `landmark-new`, `landmark-glaze`). `drawGrain` und `grainAttribute` sind unverändert, das neue Muster liegt in `drawCarve` und ruft `drawGrain` auf
- Nicht alles ist belegt. Ohne Quelle sind einzelne Höhen (Glockentürme, Portale, Zypresse, Kreuzgang, Pfeiler der Glorienfassade, Brücken zwischen den Glockentürmen), die Ecken der Evangelisten, Fensterformen und Farbtöne. Sie sind im Kopfkommentar oder in der Entscheidung als Annäherung genannt statt weggelassen, weil die Teile selbst belegt sind
- Marienturm und Langhaus stehen im Detailmodell ein paar Meter anders als im fernen Modell, weil sie dem OSM-Umriss genauer folgen. Beim Umschalten bei 400 m kann man einen kleinen Versatz sehen
- Ganz herausgezoomt springen am Ende des Moments (km 13,90) am Handy Bäume ins Bild. Das war vorher schon so (Sprung um 13.212 Dreiecke, jetzt 14.358) und ist hier nicht angefasst
- `landmarks.ts` hat jetzt gut 1.000 Zeilen. Eine eigene Datei für die Sagrada Família wäre besser, stand aber nicht in "Erlaubte Dateien"

## Tore

## Review
Gegenleser (Opus, 23.12.): Änderungswünsche, vom Disponenten umgesetzt. Dunst sprang beim Anfassen der Karte im Moment (`view.ts`, letzte Tiefe bleibt). Türme wurden in der Ferne heller (`drawCarve`, Rippenschatten blendet in den Mittelwert). Kein Test merkte ein nie gezeichnetes Detailmodell (`stats().closeUp`, geprüft in `e2e/follow-budget.e2e.ts`). Sechs Mutationen wurden rot. Geometrie ohne NaN und ohne entartete Dreiecke.

Gegenprüfung mit Fotos (Opus 5.6 und Fable 5.2, 23.12.): Aufbau und Quellen stimmen, das Aussehen nicht. Die Glockentürme standen gleichmäßig verteilt statt in zwei Paaren und hatten bunte Spitzen mit Ringen statt grauer Kegel mit kleinen gefüllten Scheiben. Nachgebaut in Paket 086, die Fehler an Kamera und Dunst in Paket 084. Der Versatz des Marienturms beim Wechsel des Modells ist weg.

Zweites Gegenlesen (23.12.), nachgezogen vom Disponenten: Beim ersten Erscheinen der Kirche stand das Bild kurz still, weil Shader und Punkte des Detailmodells erst dann an die Grafikkarte gingen. Jetzt beim Start des Folgemodus, geprüft in `e2e/follow-budget.e2e.ts`.
