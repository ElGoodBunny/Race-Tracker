# Sagrada Família aus der Nähe (23.12.2026)

## Problem
Dima nach dem zweiten Test: "Der Nachbau der Wahrzeichen war schon in Ordnung bis ok. Ich hätte es gerne noch realistischer bzw. detaillierter." Das Modell aus Paket 043 besteht aus glatten Drehkörpern auf Kästen. Im Kameramoment bei km 13,8 ist die Kirche das größte Ding im Bild, man erkannte sie am Umriss und sonst an wenig.

## Entscheidung
- **Zwei Modelle.** Das bisherige (6.224 Dreiecke) bleibt für die Übersicht. Bis 400 m Abstand steht dort das neue mit 15.889 Dreiecken, dieselbe Schwelle wie bei den Bauten in `sights.ts`. Es ist immer genau eines sichtbar, beide kommen mit einem Zeichenaufruf aus
- **Stand Ende 2026.** Gebaut ist, was steht: Jesusturm mit Kreuz, Marienturm mit Krone und Stern, vier Evangelisten mit Figuren, acht Glockentürme, Geburtsfassade und Passionsfassade, Apsis, westliche Sakristei, Teile des Kreuzgangs. Von der Glorienfassade stehen nur die Pfeiler am Boden, deshalb sieht man dort die Stirnwand des Langhauses. Nördliche Sakristei, Dachlaternen und die Kapelle Mariä Himmelfahrt fehlen, weil sie noch nicht fertig sind
- **Öffnungen als Muster.** Schallöffnungen, Rauten, runde Fenster und Maßwerk zeichnet der Shader (`drawCarve`), kein Dreieck pro Öffnung. Aus der Ferne blendet das Muster in seine mittlere Helligkeit über, sonst flimmert es
- **Drei neue Farben.** Mit `--landmark` allein sieht die Kirche aus wie aus einem Guss. Die ältesten Teile, Geburtsfassade und Apsis, bekommen deshalb einen dunkleren Stein, die neuen Türme einen hellen, und Kreuz, Stern und Figuren weiße Keramik. Dafür gibt es `--landmark-old`, `--landmark-new` und `--landmark-glaze`, hell und dunkel. Alles andere nimmt vorhandene Farben, die Farbtöne sind Gestaltung
- **Der Dunst beginnt früher.** Im Moment fing er fest bei 932 m an, dahinter lag viel Stadt, die man kaum sah. Jetzt fängt er 80 m hinter der Kirche an, frühestens bei 611 m (`momentDepth` in `view.ts`). Das schafft am Desktop den Platz für das neue Modell: Der höchste Wert sinkt, obwohl die Kirche 9.665 Dreiecke mehr hat. Außerhalb des Moments ist nichts anders

## Gemessen
Software-Rendering, km 13,2 bis 14,8 alle 10 m, 161 Punkte je Reihe. Grenze 120.000 Dreiecke. In Klammern der km mit dem höchsten Wert.

| Fenster | Abstand | vorher | jetzt |
|---|---|---|---|
| 1280 × 800 | normal | 123.628 (13,84) | 112.148 (13,86) |
| 1280 × 800 | mal 1,6 | 111.597 (13,85) | 111.013 (13,94) |
| 1280 × 800 | ganz heraus | 110.954 (13,85) | 115.504 (13,85) |
| 390 × 844 | normal | 92.139 (13,83) | 95.135 (13,83) |
| 390 × 844 | mal 1,6 | 75.710 | 85.375 (13,83) |
| 390 × 844 | ganz heraus | 75.299 (13,84) | 84.964 (13,84) |

Höchstens 82 Zeichenaufrufe. Übersicht am Desktop unverändert 393.259 Dreiecke und 193 Aufrufe, am Handy 394.528 und 197 (dort vorher nicht gemessen).

## Schwenk zu Türmen (Disponent, nach dem Zusammenführen)
Am Handy zeigte der Schwenk von der Torre Glòries und den Türmen am Port Olímpic nur den Sockel, der Rest lag über dem Bildrand. Ab 50 m Höhe schaut die Kamera jetzt flacher und höher, voll bei 140 m: 12° statt 16°, Blickpunkt 44 m statt höchstens 35 m über dem Boden (`glance.ts`). Flacher als 12° geht nicht, sonst steht bei km 32,9 ein Haus zwischen Kamera und Läufer und der Schwenk entfällt. Höher als 44 m rutscht der Läufer am Handy hinter das Panel.

Der Arc de Triomf hat 4.650 Dreiecke mehr und steht bei km 25,3 mit im Bild. Ganz herausgezoomt waren es dort 122.074. Ab 300 m Abstand stehen deshalb nur noch die 300 nächsten Bäume je Art (vorher 480), damit sind es 117.394. Alle Schwenks alle 10 m gemessen (1280 × 800): höchstens 111.814 normal (km 32,73), 117.394 ganz herausgezoomt (km 25,29).

## Quellen
Gelesen am 23.12.2026. Welche Zahl woher kommt, steht oben in `src/lib/view3d/landmarks.ts`.
- sagradafamilia.org: Hefte 4 bis 9 zu Aufbau, Apsis, Fassaden und Schiffen, Heft 10 zu den Türmen (Stand 27.02.2026), dazu die Seiten zu Kreuz, Marienstern und Evangelisten
- blog.sagradafamilia.org: Reihenfolge der Früchte (`?p=3945`), Zypresse mit Tauben (`?p=5464`)
- en.ara.cat, Juni 2026, und domusweb.it, 15.07.2026: was noch nicht steht
- Englische Wikipedia: Brücke mit der Himmelfahrt Christi, Außenmaße. bluffton.edu: das Tau auf der Zypresse ist rot
- OpenStreetMap-Mitwirkende: Umriss, daraus die Lage von Langhaus, Apsis, Sakristei und Kreuzgang

## Annahmen
Diese Punkte geben die Quellen nicht her, sie sind Annäherungen:
- Höhe jedes einzelnen Glockenturms. Belegt ist nur die Spanne von 98,5 bis 120 m, gebaut sind 98,5 und 107 m an der Geburtsfassade, 107 und 112 m an der Passionsfassade
- Welcher Evangelist an welcher Ecke steht
- Höhe von Portalen, Zypresse, Giebeln, Galerie, Kreuzgang und der Pfeiler an der Glorienfassade, auch deren Zahl
- Höhe der Brücken zwischen den Glockentürmen
- Genaue Kurven der Türme, Zahl und Form der Fenster, Zahl der Reihen im Muster
- Lage des Marienturms über der Mitte der Apsis
- Farbtöne und welche Farbe welche Frucht oder Turmspitze bekommt

## Nicht geprüft
- Vergleich mit Fotos. Wikimedia war aus der Arbeitsumgebung nicht erreichbar, gebaut ist nach Texten und Umriss
- Bildrate auf einem echten Handy

## Bilder
Das Modell allein von der Geburtsfassade, der Glorienfassade, der Passionsfassade und der Apsis, hell und dunkel:

![Modell von vier Seiten](2026-12-23-wahrzeichen-detail/sagrada-modell.jpg)

Im Kameramoment. Oben Desktop bei km 13,75 und 13,85, darunter Handy bei km 13,6, 13,75, 13,85 und 14,0:

![Kameramoment](2026-12-23-wahrzeichen-detail/sagrada-moment.jpg)
