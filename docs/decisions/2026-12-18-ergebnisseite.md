# Ergebnis: Strecke nach Puls und Pace (geplant 18.12.2026, gebaut 23.12.2026)

## Entscheidung
Nach dem Ziel zeigt die Rennseite im Abschnitt "Zwischenzeiten" unter der Tabelle die Strecke, pro km eingefärbt nach Puls oder Pace. Rechnung in `src/lib/result.ts` (Paket 079), Ansicht in `src/components/ResultCourse.astro` (Paket 080).
- Ort: Die Hauptaktion im Ziel heißt "Zeiten ansehen" und führt dorthin. Deshalb erst die Tabelle, dann die Karte
- Statisch: Das SVG entsteht beim Build aus `replay.json`. Kein Backend, kein Nachladen, ohne JavaScript lesbar. Nur der Umschalter braucht ein kleines Skript, es steht direkt in der Seite
- Nur echte Ergebnisse: Die Karte erscheint nur, wenn das Rennen ein `result` und eine eigene Aufzeichnung hat. Barcelona spielt in 3D die Hamburger Daten als Probelauf, als Ergebnis dürfen sie dort nie stehen
- Puls ist vorgewählt, weil `docs/VISION.md` ihn zuerst nennt
- Nicht nur Farbe: Die Legende nennt die Grenzen in Zahlen, ein Satz nennt die Kernaussage, eine eingeklappte Tabelle hat alle Werte. Ein km ohne Messung ist gestrichelt
- Die Grundkarte ist hier ein zweites Mal gezeichnet, `CourseMap.astro` bleibt unberührt

## Farbskala
Dima hat am 18.12. A gewählt: Routenblau in fünf Stufen. Das Paket rechnete noch mit dem alten Blau. Seit dem 22.12. ist `--route` hell `#1238E8` und dunkel `#5B82FF`, die Stufen sind daraus neu gerechnet. Ein Farbton (OKLCH, hell 265 Grad, dunkel 268 Grad), `--heat-3` ist genau `--route`. Hell wird die Skala mit jeder Stufe dunkler, dunkel heller, die höchste Stufe hebt sich also immer am stärksten vom Grund ab.

Gemessen am 23.12. mit einem kleinen Skript (WCAG 2, OKLCH):

| Token | hell | Helligkeit | gegen `--land` | gegen die Kachel `#FFFFFF` | dunkel | Helligkeit | gegen `--land` | gegen die Kachel `#000000` |
|---|---|---|---|---|---|---|---|---|
| `--heat-1` | `#5B8AFE` | 0,658 | 3,09 | 3,23 | `#5268A5` | 0,528 | 3,11 | 3,88 |
| `--heat-2` | `#2E62FF` | 0,564 | 4,67 | 4,88 | `#5575D4` | 0,585 | 3,91 | 4,88 |
| `--heat-3` | `#1238E8` | 0,467 | 7,29 | 7,62 | `#5B82FF` | 0,642 | 4,87 | 6,08 |
| `--heat-4` | `#0924AF` | 0,373 | 10,68 | 11,15 | `#7A9DFF` | 0,713 | 6,49 | 8,09 |
| `--heat-5` | `#051971` | 0,280 | 14,53 | 15,17 | `#99B6FF` | 0,783 | 8,41 | 10,49 |

- Hell sind die Schritte gleich groß (0,093 bis 0,097)
- Dunkel sind sie kleiner und nicht ganz gleich: 0,058 und 0,057 unter der Route, 0,071 und 0,070 darüber. Nach unten geht nicht mehr, unter etwa 0,522 fällt die schwächste Stufe unter 3:1 gegen `--land`. Nach oben ist Platz, deshalb dort etwas größere Schritte. Damit die beiden unteren Stufen trotzdem auseinanderzuhalten sind, nimmt neben der Helligkeit auch die Sättigung ab (0,190, 0,150, 0,100)
- Gegen `--water` hätte die schwächste Stufe nur 2,27 (hell) und 2,56 (dunkel). Unter der Linie liegt deshalb eine Unterlage in `--land`
- Festgenagelt in `tests/result-tokens.test.ts`

## Was die Sichtprüfung geändert hat
- Nah beieinander: An Lombards- und Kennedybrücke liefen auf dem Handy drei km zu einem Fleck zusammen. Jeder Abschnitt hat jetzt zusätzlich seine eigene Unterlage, sie trennt ihn von früheren Abschnitten. Hin- und Rückweg über die Brücken liegen beide in km 11 und berühren sich auf dem Handy weiter
- An den Stößen schien der Grund als feine Linie durch. Jeder Abschnitt läuft 20 m unter den nächsten
- Beschriftung: "Start Reeperbahn" lag auf dem Handy auf der Marke von km 10, dort steht jetzt nur "Start". "Schöne Aussicht" passt neben der Überschrift nicht in die Karte und fehlt. Welche Namen stehen, hängt an der Breite der Karte (600 px) und nicht am Fenster, weil die Karte auch auf einem schmalen Desktop klein ist
- Der Kontrastmodus von Windows zeigte die gewählte Taste nicht

## Bilder
In `2026-12-18-ergebnisseite/`, der ganze Abschnitt bei 1280 × 900 und 390 × 844, je `hell` und `dunkel`: `puls-1280-…`, `puls-390-…`, `pace-1280-…`, `pace-390-…`. Navigation und Sprunglink sind für die Aufnahme ausgeblendet, sie lägen sonst quer über dem Bild.

## Nachtrag 23.12.: Zwischenzeiten aus derselben Aufzeichnung
Die Tabelle über der Karte zeigte alle 5 km "geschätzt" mit gleichmäßig 5:05, die Karte darunter die gemessene Pace. Jetzt kommen beide aus `replay.json`, unter derselben Bedingung (`result` und eigene Aufzeichnung, `src/lib/recording.ts`).
- Vorrang: offizieller Split, dann "gemessen", dann "geschätzt". Das Ziel bleibt die offizielle Nettozeit. Vor dem Zieleinlauf ändert sich nichts
- Gerechnet beim Build (`splitTimes` in `src/lib/result.ts`), der Browser bekommt eine Zahl pro Punkt und lädt nichts nach. Bei einem Rennen mit Ergebnis stehen die Zeilen schon in der Seite, auch ohne JavaScript. Vorher standen dort Punkte
- Liegt im Umkreis von 100 m um einen Punkt keine Messung oder endet die Aufzeichnung mehr als 50 m vor dem Ziel, bleibt es bei "geschätzt"

**Uhr gegen offizielle Zeit:** Die Uhr lief 6429 s, offiziell sind es 6425 s netto. Ungeändert neben der offiziellen Zielzeit bekäme die letzte Teilstrecke die ganzen 4 s gutgeschrieben und zeigte 5:14, die Karte für dasselbe Stück (km 21) 5:18. Ob die 4 s am Start oder im Ziel liegen, sagt die Aufzeichnung nicht. Deshalb werden alle Zeiten mit demselben Faktor (6425 / 6429) an die offizielle Zeit angepasst, so wie die km schon an die offizielle Distanz angepasst sind. Keine Zeit verschiebt sich um mehr als 4 s, keine Pace um mehr als 0,2 s pro km, und die letzte Teilstrecke hat 5:18 wie auf der Karte.
- Die 3D-Ansicht läuft weiter auf der Zeit der Uhr und steht bei km 20 deshalb knapp 4 s später als die Tabelle
- Das passt nur bei wenigen Sekunden Unterschied. `tests/result.test.ts` wird rot, wenn Uhr und offizielle Zeit bei einem Rennen mehr als 10 s auseinanderliegen. Dann neu entscheiden
