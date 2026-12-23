# Mehr Kartendetails und das Meer in 3D (22.12.2026)

## Problem
Dima wollte mehr Details aus der Karte, so wie im Beispielvideo aus München. Der Vergleich mit `docs/reference/munich-video/` zeigt, was gefehlt hat: Straßen, Zebrastreifen, Innenhöfe und gestufte Dächer, dazu eine Kamera, die mehr Stadt zeigt. Später kam dazu: Die Passagen am Meer sollen schön aussehen, weil das Meer in Barcelona einen besonderen Flair hat. Bis dahin war das Meer eine graublaue Fläche, die an der Kante der geladenen Karte aufhörte, und die Kamera schaute an ihm vorbei.

## Entscheidung
- **Neue Datei `public/data/<slug>/details.json`** neben `scene.json`: Straßen mit Breite, Zebrastreifen, Strand, Sportplätze, weiteres Grün, Gebäudeteile nah an der Strecke und Palmen. Fehlt sie oder passt sie nicht zu `scene.json`, kommt die Stadt ohne sie. Nach jeder neuen `scene.json` muss `node scripts/fetch-details.ts <slug>` laufen, denn die Gebäudeteile ersetzen Häuser nach ihrer Nummer
- **Kamera im Folgemodus** 230 m weg und 36° flach. Dima hat diese Einstellung am 22.12. aus zwei Bildern gewählt
- **Meer**: eigene Farbe, feine Wellen, Brandung an den Stränden, Horizont. Auf den Abschnitten aus `seaKm` dreht die Kamera bis zu 45° zum Wasser und senkt sich auf 19°. Stehen dort Häuser zwischen Kamera und Läufer (km 23,9 bis 24,4 und km 38,6 bis 39,1), bleibt sie hinter dem Läufer
- **Freie Kamera** (nach Dimas Test am iPhone): höchstens 15 % weiter weg als die Übersicht statt 30 km, je weiter weg, desto steiler von oben, und der Blickpunkt bleibt im Bereich der Strecke. Vorher schrumpfte die Stadt zu einem Fleck auf leerem, im Dunkelmodus schwarzem Boden
- **Häuser** sind in leicht verschiedenen Grautönen gehalten, damit sich Blöcke voneinander lösen

## Farben
Neue Tokens in `tokens.css`, hell und dunkel: `--street`, `--crossing`, `--sand`, `--pitch`, `--ocean`, `--ocean-wave`, `--surf`. Sie gelten nur für die 3D-Karte. `--sea` bleibt allein den Säumen neben dem Streckenband vorbehalten.

## Woher die Daten kommen
Overpass war aus der Arbeitsumgebung nicht erreichbar. Die beiden Dateien stammen deshalb aus Overture Maps, Release 2026-12-16.0, und nur aus Datensätzen, die dort als OpenStreetMap gekennzeichnet sind. Straßen von TomTom sind aussortiert. Lizenz bleibt ODbL, die Quellenangabe auf der Karte stimmt weiter. `scripts/fetch-details.ts` holt dieselben Dinge über Overpass, ist aber **noch nie gegen den echten Server gelaufen**.

## Annahmen
- Das Meer reicht 30 km über die geladene Karte hinaus. Seine Küste ist dort eine gerade Verlängerung, keine Kartendaten. Zu sehen ist das nur in der Übersicht
- Straßen ohne Breite in OSM bekommen eine Breite nach ihrer Klasse
- Zebrastreifen gibt es nur, wo OSM einen Streifen nennt. Ampelübergänge ohne diese Angabe bleiben leer
- Wellen und Brandung sind Gestaltung und zeigen nicht den Seegang

## Gemessen
Software-Rendering, 1280 × 800, Grenze im Folgemodus 120.000 Dreiecke, in der Übersicht 400.000 Dreiecke und 200 Aufrufe.

| Stelle in Barcelona | vorher | jetzt |
|---|---|---|
| km 21 | 85.677 | 92.851 |
| Übersicht | 387.744 | 392.633 |

- Höchster Wert in den gemessenen Punkten des Folgemodus: 117.607 bei km 13,83 an der Sagrada Família. Dafür endet die Sicht dort jetzt nach 1.450 statt 1.800 m, der Dunst davor verdeckt die Kante
- 201 Punkte über die ganze Strecke: Barcelona am Desktop höchstens 109.997 (km 40,37), am Handy 89.603, Hamburg 70.637. Ganz herausgezoomt (400 m) 116.277, 79.608 und 74.117
- Zeichenaufrufe im Folgemodus bis 83, ganz herausgezoomt bis 107 (km 24,45). Das Ziel von 60 ist an dichten Stellen überschritten
- Bäume und Wasserstellen bleiben jetzt auch beim Herauszoomen stehen, ab 300 m nur die 300 nächsten Bäume je Art. Sicht und Dunst bleiben dabei auf dem Stand von 230 m, sonst waren es bei km 23,7 mehr als 155.000 Dreiecke
- `details.json` gepackt: Barcelona 193 kB, Hamburg 64 kB. Grenze im Test: 260 kB
- Längster Block beim Laden mit vierfach gedrosseltem Prozessor: 2,1 bis 2,7 s, ohne Details 1,6 bis 1,8 s
- Bildrate auf einem echten Handy: **nicht gemessen**

## Beratung und Alternative
Fable 5.2 hat den Stand als Berater geprüft. Übernommen: kein Grün über Teichen, keine schwebenden Gebäudeteile, Abgleich mit `scene.json` per Prüfsumme, Zebrastreifen nur mit Beleg. Nicht übernommen: weiterer Blickwinkel, seitlicher Blick in der Stadt und näherer Nebel, weil Dima die gezeigte Kamera gewählt hat.

Opus 5.6 hat danach den ganzen Stand geprüft. Behoben: eine defekte `details.json` hätte die 3D-Ansicht abgeschaltet, beim Herauszoomen verschwanden alle Bäume, die Suche nach verdeckenden Häusern lief über die ganze Stadt.
- Verworfen: Details in `scene.json`. Die Datei hat ihr eigenes Budget, und ohne Details soll die Ansicht weiter laufen

## Bilder
In `2026-12-22-kartendetails/`: `meer-hell.jpg`, `meer-dunkel.jpg` (km 27,6), `stadt-hell.jpg` (km 21), `uebersicht-dunkel.jpg`, `handy.jpg`.
