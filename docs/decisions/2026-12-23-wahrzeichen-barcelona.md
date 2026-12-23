# Wahrzeichen an der Strecke in Barcelona, keine dunklen Flecken mehr (23.12.2026)

## Problem
Dima hat PR 12 am iPhone getestet und zwei Dinge gemeldet:
- Auf der Karte sind "ab und an schwarze bzw dunkle Stellen", manche zu groß
- Er wünscht sich mehr Details nach den echten Gebäuden und Wahrzeichen, auf der ganzen Karte und nicht nur am Strand, "vielleicht aus Google Maps"

## Dunkle Stellen
Es waren keine Schatten, die 3D-Ansicht rechnet keine. Im Dunkelmodus war der Boden (`--ground`) mit #050505 fast schwarz und lag als Fleck zwischen Straßen, Grün und Sand. Im hellen Modus waren die Hauswände auf der Rückseite der Sonne zu dunkel.
- Dunkel: Boden #2A2A2E, Straße #3B3B41, Häuser #5C5C61, Zebrastreifen #77777C. Die Säume am Meer halten zum Boden weiter 3:1
- Hell und dunkel: mehr Licht von unten. Dächer behalten ihre Farbe, Wände im Gegenlicht werden heller

## Google Maps geht nicht
- Die fotorealistischen 3D-Kacheln gibt es für Kunden aus dem Europäischen Wirtschaftsraum nicht: https://developers.google.com/maps/comms/eea/map-tiles
- Die Regeln verbieten auch das Speichern und das Abzeichnen von Objekten aus den Kacheln: https://developers.google.com/maps/documentation/tile/policies

Stattdessen stehen die Modelle auf den Umrissen aus OpenStreetMap und haben die Maße aus öffentlichen Quellen. Welche Zahl woher kommt, steht oben in `src/lib/view3d/sights.ts`.

## Entscheidung
- **14 Modelle** in `src/lib/view3d/sights.ts`: Monumental (km 1,7), Casa Batlló (3,6), Casa de les Punxes (14,9), Casa Milà (15,3), Tres Xemeneies (23,1), Kolumbus-Denkmal (23,7), Santa Maria del Mar (24,7), Castell dels Tres Dragons (25,5), Hotel Arts und Peix (27,1), Torre Mapfre (27,2), Edifici Fòrum (30,6), Torre Glòries (33,1), Arc de Triomf (42,1). Die Sagrada Família hatte ihr Modell schon
- **Umrisse in `details.json`** (`sights`). Aus der Nähe ersetzen die Modelle ihre Blöcke, ab 400 m Kameraabstand stehen dort wieder die Blöcke aus `scene.json`. So bleibt die Übersicht im Budget
- **Kurzer Schwenk** (`src/lib/view3d/glance.ts`): Die Kamera im Folgemodus schaut steil nach unten, am Handy lägen die Wahrzeichen sonst außerhalb des Bilds. Kurz vor Monumental, Casa Batlló, Kolumbus, Castell dels Tres Dragons, Hotel Arts und Torre Glòries dreht sie sich dorthin und senkt sich auf 16°. Nur wenn kein Haus den Läufer oder das Wahrzeichen verdeckt, nur bis 170 m neben der Strecke. Sonst bleibt es bei 230 m und 36°
- **Fenster an allen Häusern** als Muster im Shader, ohne ein Dreieck mehr. Eine Reihe je 3,2 m Höhe

## Annahmen
- Maße und Umrisse sind belegt. Kurven der Türme, Zahl der Fenster, Balkone, Kronen, Verstrebungen und Farbtöne sind Annäherungen
- Das Fenstermuster ist Gestaltung. OSM kennt hier bei den meisten Häusern die Stockwerke, aber keine Fenster und nur bei 22 von rund 40.000 Häusern eine Fassadenfarbe
- Der Kopf des Peix zeigt zum Meer, abgeleitet aus dem Umriss und der Beschreibung

## Nicht dabei
- W Hotel: 1,3 km von der Strecke entfernt, außerhalb der geladenen Karte
- Camp Nou, Park Güell, MNAC, Plaça d'Espanya, Sant Pau: nicht an der Strecke

## Gemessen
Software-Rendering, Desktop 1280 × 800, Grenze im Folgemodus 120.000 Dreiecke.
- Rund um die Schwenks alle 30 m: höchstens 114.719 (km 32,74), ganz herausgezoomt 119.364 (km 25,29)
- Über die ganze Strecke in 201 Punkten: 112.999 am Desktop, 89.603 am Handy (390 × 844)
- Übersicht unverändert 392.633 Dreiecke und 193 Aufrufe
- Bei den Schwenks endet die Sicht nach 1,1 km im Dunst, sonst waren es bei km 32,98 mehr als 150.000 Dreiecke
- Bildrate auf einem echten Handy: **nicht gemessen**

## Bilder
In `2026-12-23-wahrzeichen-barcelona/`: `modelle.jpg` (alle 14), `schwenks-handy.jpg` (sechs Schwenks am Handy, hell und dunkel).
