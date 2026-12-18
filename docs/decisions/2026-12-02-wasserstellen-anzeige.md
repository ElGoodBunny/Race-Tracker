# Wasserstellen sichtbar

Datum: 2026-12-02, Paket 064

Grundlage ist nur `waterKm` aus den Rennendaten (Barcelona: 15 Stellen aus Paket 061, Hamburg: 7). Art und Inhalt der Stellen stehen nicht im Schema und werden nicht gezeigt.

## FAQ
- Liste mit Semikolon, ganze km ohne ",0": "bei km 5; 7,5; 10; …; 37,5 und 40". Ein Wert ebenso ("bei km 5"). Entscheidung des Leads zu Rückfrage 061/3.
- Der Seestrecken-Satz übernimmt nur die Zahlenregel. Seine Glieder ("von km 26,9 bis 30,1") enthalten kein nacktes Dezimalkomma neben einem Listenkomma, deshalb bleiben dort Kommas zwischen den Gliedern.
- Eigene Formatfunktion in `faq.ts`. `fmtKm` bleibt, wie es ist: Label, Statuskarte und Panel zeigen km immer mit einer Stelle.

## 2D-Karte
- Kleiner Tropfen in `--water` mit Rand in `--route`, links der Strecke in Laufrichtung, 20 Karteneinheiten neben der Linie. Sieben der 15 Barcelona-Stellen liegen genau auf einer km-Scheibe (5, 10, 15, 20, 25, 35, 40). Ein Marker auf der Linie würde Zahl oder Stelle verdecken.
- Hell und dunkel nur über Tokens. Im Dunkeln trägt der Rand in `--route` die Form, die Füllung `--water` allein wäre auf `--land` kaum zu sehen.
- Gezeichnet beim Build in `CourseMap.astro`, geht also auch ohne JavaScript. Mit der Live-Ebene wächst der Tropfen mit `--k` wie die Schrift, aber höchstens auf das 1,6-Fache: sonst wäre er auf dem Handy größer als die km-Scheiben, die nicht mitwachsen.
- Keine Beschriftung, die Karte hat dafür keinen Platz. Was die Tropfen sind, sagt das FAQ.

## 3D
- Ein Tisch mit drei Bechern pro Stelle, alle Stellen als ein `InstancedMesh` (84 Dreiecke je Stelle, 1.260 für Barcelona, ein Zeichenaufruf). Gemessen im Folgemodus mit `view.stats()`: höchstens 59.383 Dreiecke (Barcelona km 4,9, Desktop), Budget 120.000.
- Größe in Figureneinheiten wie Läufer und Zuschauer, er wächst also mit `figureScale`. So passt er zur Comicwelt von `frame-04.jpg`, wo Figuren und Dinge an der Strecke im selben Maßstab stehen.
- Links in Laufrichtung, die Pins der Spots stehen rechts. Abstand 0,5 m von der Bandkante, auf Abschnitten am Meer von den Schienen. Der erste Versuch stand außerhalb der Schienenbreite auch dort, wo keine Schienen sind: in den engen Straßen der Eixample stand der Tisch dann in den Häusern.
- Farben: Tisch in `--route-todo`, Becher in `--route`. Wasser blau wie die Strecke, ruhig genug, um nicht mit Pins und Läufer zu konkurrieren. `--water` scheidet aus, im Dunkeln ist es auf dem Boden fast unsichtbar. `--sea` ist schon für die Schienen am Meer vergeben, und km 27,5 liegt in einem Meerabschnitt.
- Nur bis 300 m Kameraabstand, wie die Bäume. In der Übersicht wären es Punkte ohne Aussage.
- Keine Beschriftung. Ein Label "Wasser" hätte bei km 5, 10, 15 … denselben Anker wie die km-Marke, und `placeLabels` blendet dann eines von beiden aus. Tisch und Becher erklären sich ohne Text.

## "Als Nächstes"
Nicht gebaut, Rückfrage im Paket. Die Liste zeigt Spots, und "passiert" kommt dort vom SpotTracker, nie aus einem km-Vergleich (`upcoming.ts`). Wasserstellen hätten keinen Tracker, und die Zeile würde in `live-stage.ts` gebaut, wo andere Pakete parallel arbeiten.

## Sichtprüfung
Aufnahme mit Playwright im installierten Chrome gegen `astro preview`, Farbschema über `colorScheme`, Handy 390 × 844 mit Touch. 3D auf `/dev/live`: Sprung 40 bis 80 m vor die Stelle, Folgemodus, Pause, 3,5 s warten, Ausschnitt `#stage`. 2D auf der Rennseite mit abgeschaltetem WebGL (`--disable-webgl`), Bühne ins Bild gescrollt, damit die Live-Ebene startet.

Bilder in `2026-12-02-wasserstellen-anzeige/`:
- `3d-km5-*`: km 5, Stelle und km-Marke an derselben Stelle, hell und dunkel, Desktop und Handy
- `3d-km27-5-meer-*`: Tisch außerhalb der Meerschienen
- `3d-km30-8-*`: Stelle an der Diagonal
- `3d-hamburg-km7-2-*`: Hamburg
- `2d-barcelona-*`, `2d-hamburg-*`: Ersatzkarte

Befund: Tische und Becher in allen Aufnahmen neben dem Band, nicht in Häusern, nicht auf dem Band. Dass sie gegenüber den Pins stehen, prüft `tests/water.test.ts`. In der Handy-Aufnahme bei km 5 dunkel steht der Tisch klein oben rechts, weil die Strecke dort abbiegt. Auf dem Handy ist er 80 m voraus vom HUD verdeckt, 40 m voraus frei.
