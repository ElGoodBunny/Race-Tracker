# Drei Wahrzeichen im Detail, nach Fotos (23.12.2026)

## Problem
Dima nach dem zweiten Test: "Der Nachbau der Wahrzeichen war schon in Ordnung bis ok. Ich hätte es gerne noch realistischer bzw. detaillierter." Das Modell der Sagrada Família aus Paket 043 bestand aus glatten Drehkörpern auf Kästen, die Torre Glòries sah aus wie ein Würfelmosaik, der Arc de Triomf hatte nur Kästen als Türme.

Es gab zwei Runden. In der ersten (Pakete 082 und 083) sind die drei Bauten nach Textquellen und OSM neu gebaut. Danach wollte Dima eine Gegenprüfung: "gerne mit opus 5.6 gegenprüen und Fable als Advisor". Erst dafür gab es echte Fotos, und die zeigten, was an den Modellen nicht stimmte. In der zweiten Runde (Pakete 084 bis 086) ist das nachgebaut. Den zusammengeführten Stand haben zwei frische Gegenleser geprüft, Opus 5.6 und Fable 5.2, ihre Befunde sind eingebaut (siehe "Zweites Gegenlesen"). Diese Seite beschreibt den Stand danach.

## Fotos als Maß
Wikimedia ist aus der Arbeitsumgebung nicht erreichbar. Dieselben Bilder stehen im Google Landmarks Dataset v2, das frei auf S3 liegt. Daraus kommen rund 350 Fotos der drei Bauten. Sie dienen nur zum Ansehen und Messen: kein Foto und kein Ausschnitt liegt im Repo, auf der Seite ist keines als Textur. Gemessen sind Höhen, Breiten, Abstände, Farben und Helligkeiten, die Zahlen stehen in den Paketen und in den Kopfkommentaren von `landmarks.ts` und `sights.ts`. Die Fotos sind von vor 2019, die neuen Türme der Sagrada zeigen sie nicht.

## Licht
Die Sonne stand im Südwesten. Dima läuft an allen drei Bauten so vorbei, dass er ihre Schattenseite sah, und in der Stadt bekam von vier Hausseiten nur eine Licht. Jetzt steht sie im Südsüdosten (Azimut 170°, Höhe 50°), im Straßenraster sind damit zwei Seiten hell, jede in einem eigenen Ton. Am 14. März steht sie in Barcelona gegen 12:30 Uhr in dieser Richtung, rund 5° tiefer. Die Höhe ist unverändert, damit Dächer und Boden ihren Ton behalten. An zehn Stellen verglichen, hell und dunkel: Die Stadt behält ihren Charakter, die runden Türme bekommen eine helle Kante. Die Geburtsfassade der Sagrada schaut nach Nordosten und bekommt auch so keine Sonne, das ist mittags auch in Wirklichkeit so. Der Shader hellt sie deshalb nach der Richtung der Flächen etwas auf, sonst sieht man kein Relief.

## Sagrada Família
- **Zwei Modelle.** Eines mit 6.224 Dreiecken für die Übersicht, eines mit 15.921 für die Nähe. Es ist immer genau eines sichtbar, beide kommen mit einem Zeichenaufruf aus und haben dieselben Türme an derselben Stelle, damit beim Wechsel nichts springt
- **Stand Ende 2026.** Gebaut ist, was steht: Jesusturm mit Kreuz, Marienturm mit Krone und Stern, vier Evangelisten mit Figuren, acht Glockentürme, Geburtsfassade und Passionsfassade, Apsis, westliche Sakristei, Teile des Kreuzgangs. Von der Glorienfassade stehen nur die Pfeiler am Boden. Nördliche Sakristei, Dachlaternen und die Kapelle Mariä Himmelfahrt fehlen, weil sie noch nicht fertig sind
- **Woran man sie erkennt.** Zwei Paare dunkler Glockentürme mit einer Lücke, darauf hellgraue Kegel mit kleinen gefüllten Scheiben, die raue dunkle Geburtsfassade mit steilen Portalgiebeln, daneben das helle Langhaus mit weißen offenen Giebeln, dahinter die hellen neuen Türme. In der ersten Runde standen die Türme gleichmäßig verteilt und hatten bunte Spitzen mit Ringen, das war falsch
- **Drei Steine statt einem.** `--landmark-old` für die ältesten Teile, `--landmark-new` für die neuen Türme, `--landmark-glaze` für weiße Keramik. Zwischentöne mischt das Modell aus zwei Tokens (`mix` an `ColorRange`), statt neue anzulegen. Das Verhältnis der Helligkeiten folgt den Fotos

## Arc de Triomf
Acht achteckige Ziegeltürme vom Boden bis zum Kranz, Fuß mit Schräge und Ringen, Band mit Sternen, grauer Kranz aus Wappen, vier Friese, zwölf Famen, Königswappen, Kuppeln aus Ziegel mit roten Kronen. 6.764 Dreiecke, ein Zeichenaufruf. Eigener Ziegelton `--landmark-arc`, weil `--landmark-red` im Schatten braun wirkte. Die grünen Kacheln der ersten Runde waren falsch und sind mit ihrem Token weg.

## Torre Glòries
Ein glatter Körper mit 2.576 Dreiecken. Der Shader setzt ihn aus einzelnen Blechen zusammen, gedämpftes Blau und Rot (`--landmark-sheet-blue`, `--landmark-sheet-red`), das Rot als Flammen vom Fuß bis etwa 60 m und in einzelnen Flecken. Alle 4,4 m ein dunkler Ring, dazu Lamellen und ein Silberstreif auf der Sonnenseite. Die erste Runde war unten fast ganz rot, auf den Fotos ist es ein Viertel bis ein Drittel.

## Muster statt Dreiecke
Schallöffnungen, Rauten, Fenster, Bleche, Ziegel, Sterne und Friese zeichnet der Shader (`drawCarve`, `drawGrain`). Wird ein Muster kleiner als ein Bildpunkt, geht es in seinen Mittelwert über, sonst flimmert es. Der Zufall darin rechnet ohne Sinus, weil Handys den verschieden genau rechnen. Jedes Gebäude steht als Mesh an seiner Mitte, und die Muster zählen von dort. Vom Nullpunkt der Szene aus, bis zu 1,7 km entfernt, reichen die Stellen nicht, aus der Nähe rauschte der Stein.

Ein Shader, den die Grafikkarte nicht übersetzt, lässt das Gebäude einfach verschwinden, ohne dass ein Test am Modell rot wird. Das ist beim Beheben der letzten Befunde passiert. Seitdem prüft es `e2e/follow-budget.e2e.ts`.

## Kamera und Dunst
- **Die Tiefe gehört zur Kamerapose** (`depth` an `Pose`, gelesen mit `depthOf`). Dunst, Kacheln, Bäume und die Wahl des Modells richten sich danach. Vorher waren das Sonderfälle in `view.ts`, und an deren Grenzen saßen die Fehler, die die Gegenprüfung gefunden hat: Beim Herauszoomen verschwand die Kirche im Nebel, beim Anfassen sprang der Dunst, auf dem Flug in die Übersicht war die Karte rund eine Sekunde leer. Der letzte Fehler war älter als diese Arbeit
- **An der Sagrada Família steht die Kamera höher.** Seit Paket 047 kippte sie dort auf 2°. Dann standen Häuser vor dem Läufer, sein Schild lag auf der Kirche, und wer die Karte dort anfasste, dem sprang sie auf 10°, weil die freie Kamera nicht flacher darf. Jetzt sind es 16° wie bei den anderen Wahrzeichen (`LOOK_TILT` in `camera.ts`), der Blickpunkt liegt 105 m statt 70 m hoch und die Kamera steht 15 % weiter weg (`moment.ts`). Fable hat vier Varianten verglichen und diese empfohlen, Dima hat sie am 23.12. am Bildvergleich gewählt ("Höher, Läufer bleibt sichtbar"). Der Preis steht in der letzten Spalte: Die Kirche ist rund ein Zehntel kleiner

  | km 13,59 bis 13,75, alle 10 m | Läufer frei, im Mittel | am schlechtesten | ganz verdeckt | Kirche im Bild |
  |---|---|---|---|---|
  | Handy vorher | 30 % | 0 % | an 6 von 17 Punkten | 216 bis 261 px |
  | Handy jetzt | 83 % | 45 % | nie | 193 bis 226 px |
  | Desktop vorher | 36 % | 0 % | an 5 von 17 Punkten | 258 bis 333 px |
  | Desktop jetzt | 87 % | 45 % | nie | 236 bis 291 px |

- **Am Wahrzeichen** fängt der Dunst 80 m dahinter an, frühestens bei 611 m, spätestens bei 932 m (`momentDepth` in `camera.ts`). Das schafft den Platz für das Detailmodell
- **Schwenk zu Türmen.** Die Torre Glòries und die beiden Türme am Hafen passen jetzt ganz ins Bild, in der Mitte des Schwenks auch am Handy zwischen Karten und Panel. Beim Hin- und Zurückschwenken streift die Spitze dort kurz die Karten. Dafür geht die Kamera weiter zurück und schaut höher (Anteil 1,1 am Abstand des Moments, Blickpunkt 90 m), mit denselben 16° wie bei allen anderen. Die erste Runde hatte es mit einem flacheren Blick versucht, da blieb die Spitze hinter den Karten. Ob ein Haus im Weg steht, prüft der Schwenk mit dem Abstand, den die Kamera auf diesem Gerät wirklich hat
- **Bäume.** Zwischen 230 und 300 m Abstand gehen die fernen nach und nach, ab 300 m stehen die 300 nächsten je Art

## Gemessen
Software-Rendering, Grenze im Folgemodus 120.000 Dreiecke. Ganze Strecke alle 10 m, 4.220 Punkte je Zeile, höchster Wert:

| Fenster | Abstand | Dreiecke | Stelle |
|---|---|---|---|
| 1280 × 800 | normal | 116.591 | km 40,42 |
| 1280 × 800 | ganz heraus | 119.782 | km 40,47 |
| 390 × 844 | normal | 92.959 | km 13,89 |
| 390 × 844 | ganz heraus | 91.372 | km 13,83 |

Bei km 40,4 steht keines der drei Wahrzeichen im Bild, dort war es vorher genauso eng. Fahrt Bild für Bild durch den Moment und vier Schwenks: höchstens 114.675. Übersicht: 393.259 Dreiecke und 193 Aufrufe am Desktop, 394.528 und 197 am Handy (Grenzen 400.000 und 200). Hamburg: höchstens 70.473 im Folgemodus, 208.450 in der Übersicht.

Zwei Ausnahmen, beide dauern nur ein bis zwei Bilder und bleiben so. Auf dem Flug zwischen 3D und 2D liegt der Desktop, ganz herausgezoomt, knapp darüber, höchstens 124.326 bei km 32,92. Und das erste Bild im Folgemodus zeichnet das Detailmodell der Kirche mit, egal wo der Läufer ist (siehe "Zweites Gegenlesen").

## Zweites Gegenlesen
Opus 5.6 und Fable 5.2 haben mit frischem Kontext den zusammengeführten Stand geprüft. Beide waren für das Zusammenführen, behoben ist trotzdem alles, was auf der Seite zu sehen war:
- Kamera an der Sagrada Família, siehe oben
- Verrauschter Stein aus der Nähe, siehe "Muster statt Dreiecke". Der fleckige Stein der Geburtsfassade rechnete außerdem noch mit einem Sinus und füllte einen Vektor in einer Schleife, beides rechnen ältere Handys falsch
- Marienturm und Apsis standen in der Übersicht 7,5 m weiter hinten und schmaler als im Detailmodell
- Shader und Punkte des Detailmodells gingen erst an die Grafikkarte, wenn die Kirche ins Bild kam, mitten im Lauf. Im Software-Rendering stand das Bild dort 504 ms still. Jetzt passiert das beim Start des Folgemodus, an der Kirche bleiben 43 ms. Wie lang es auf einem Handy war, ist nicht gemessen

Geblieben ist: Von 45 absichtlich eingebauten Fehlern fielen 21 keinem Test auf, fast alle betrafen nur das Aussehen. Muster und Farben prüft weiter das Auge, nicht der Test.

## Wo Modell und Foto noch auseinanderliegen
- Sagrada: Die Geburtsfassade ist in Wirklichkeit voller Figuren und tiefer Schatten, im Modell bleibt sie eine fleckige Wand mit Giebeln. Der niedrige Gang vor dem Langhaus fehlt, weil ihn der OSM-Umriss nicht hat. Auch an der Passionsfassade fehlen die Figuren
- Torre Glòries: Wo die Flammen und Flecken rund um den Turm sitzen, ist geraten, kein Foto zeigt ihn sicher aus Dimas Richtung. Auf manchen Fotos ist der Turm dunkler und blauer
- Arc de Triomf: Figuren im Fries und Famen sind vereinfacht, der Ziegel ist glatter

## Quellen
Gelesen am 23.12.2026. Welche Zahl woher kommt, steht oben in `src/lib/view3d/landmarks.ts`.
- sagradafamilia.org: Hefte 4 bis 9 zu Aufbau, Apsis, Fassaden und Schiffen, Heft 10 zu den Türmen (Stand 27.02.2026), dazu die Seiten zu Kreuz, Marienstern und Evangelisten
- blog.sagradafamilia.org: Reihenfolge der Früchte (`?p=3945`), Zypresse mit Tauben (`?p=5464`)
- en.ara.cat, Juni 2026, und domusweb.it, 15.07.2026: was noch nicht steht
- Englische Wikipedia: Brücke mit der Himmelfahrt Christi, Außenmaße. bluffton.edu: das Tau auf der Zypresse ist rot
- OpenStreetMap-Mitwirkende: Umriss, daraus die Lage von Langhaus, Apsis, Sakristei und Kreuzgang
- Google Landmarks Dataset v2 (Bilder von Wikimedia Commons, vor 2019): Maße und Farben aller drei Bauten, siehe oben

## Annahmen
Diese Punkte geben Texte und Fotos nicht her, sie sind Annäherungen:
- Welcher Evangelist an welcher Ecke steht
- Höhe der Galerie an der Passionsfassade, des Kreuzgangs und der Pfeiler an der Glorienfassade, auch deren Zahl, dazu die untere Hälfte der Apsis
- Genaue Kurven und Farben der mittleren Türme, Lage des Marienturms über der Mitte der Apsis, Zahl der Fenster
- Farbe jeder einzelnen Frucht
- Am Arc de Triomf Zahl und Haltung der Figuren und die Felder der Wappen

## Nicht geprüft
- Bildrate auf einem echten Handy. Die Muster rechnen je Bildpunkt mehr als die glatten Flächen vorher
- Zebrastreifen und Wassertische richten sich weiter nach dem Abstand der Kamera und fehlen am Handy im Moment und im Schwenk zu Türmen. Aus dieser Entfernung wären sie kleiner als ein Bildpunkt

## Bilder
Sagrada Família, das Modell allein, hell und dunkel:

![Modell von vier Seiten](2026-12-23-wahrzeichen-detail/sagrada-modell.jpg)

Im Kameramoment:

![Kameramoment](2026-12-23-wahrzeichen-detail/sagrada-moment.jpg)

Torre Glòries und Arc de Triomf:

![Beide Modelle](2026-12-23-wahrzeichen-detail/glories-arc-modell.jpg)

Am Handy:

![Schwenk und Ziel](2026-12-23-wahrzeichen-detail/glories-arc-schwenk.jpg)
