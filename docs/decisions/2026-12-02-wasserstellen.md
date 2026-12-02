# Wasserstellen Barcelona aus dem Streckenplan 2026

Datum: 2026-12-02, Paket 061

## Entscheidung
`waterKm` für `barcelona-2027` sind die 15 Verpflegungsstellen aus dem offiziellen Streckenplan der Ausgabe **2026** (Rennen am 15.03.2026):

5, 7,5, 10, 12,5, 15, 17,5, 20, 22,5, 25, 27,5, 30,8, 32,5, 35, 37,5, 40

Für 2027 gibt es noch keinen eigenen Plan. Die Kursseite für 2027 verlinkt selbst den Plan von 2026. Die Strecke 2026 deckt sich mit unserer Spur (siehe unten), also gilt die Regel aus dem Auftrag: neueste Ausgabe mit gleicher Strecke, ausdrücklich so benannt. Vor dem Rennen mit dem Racebook 2027 abgleichen.

## Quellen (alle abgerufen am 2026-12-02)
1. Streckenplan 2026, PDF des Veranstalters, verlinkt von der Kursseite: https://zurichmaratobarcelona.es/wp-content/uploads/2026/06/6.5-Mapa-Circuit-ZMB26.pdf. Aufdruck "15/03/2026", Start 8:30. Tabelle mit allen Stellen und Legende. **Hauptquelle.**
2. Kursseite: https://zurichmaratobarcelona.es/en/i-am-a-runner/course/. Kopf "March 14th, 2027", verlinkt Quelle 1, keine eigene Liste.
3. FAQ spanisch: https://zurichmaratobarcelona.es/es/soy-corredor/preguntas-frecuentes/. Kopf "14 marzo 2027", Abholzeiten mit den Wochentagen von 2027. Liste mit 15 Stellen bei 5, 7,5 … 40, aber **30 statt 30,8**. Die Liste selbst trägt kein Jahr.
4. FAQ englisch: https://zurichmaratobarcelona.es/en/i-am-a-runner/frequently-asked-questions/. Gleiche Liste wie 3, aber noch mit Abholzeiten von 2025, also teilweise veraltet.
5. Meldung zur Strecke 2025: https://zurichmaratobarcelona.es/en/wp-json/wp/v2/posts/13302 (26.02.2025). Nur allgemein: Stellen alle 2,5 km ab km 5.

Nicht erreichbar (HTTP 404): https://www.zurichmaratobarcelona.es/en/faqs/where-are-the-refreshment-stations-located und das Racebook 2026 https://www.zurichmaratobarcelona.es/wp-content/uploads/2026/03/RACEBOOK-ZMB26-5.pdf.

Nicht verwendet: Blogs, Foren, Laufportale, Zusammenfassungen von Suchmaschinen.

## Warum 30,8 und nicht 30
- Der Plan ist die einzige Quelle mit Datum der Ausgabe. Die FAQ-Liste trägt keins, und die englische Fassung derselben Seite ist nachweislich nicht aktualisiert.
- 30,8 ist kein Rasterwert, das ist bewusst gesetzt. 30 passt zum Raster "alle 2,5 km" und sieht nach Textvorlage aus.
- Lage geprüft: Auf dem Plan steht die Stelle an der Diagonal kurz vor der Plaça de Llevant, zwischen den Marken km 30 und km 31. `latLngAt` auf unserer Strecke: km 30,8 liegt bei 41,41099 / 2,21719 an der Diagonal vor der Plaça de Llevant, km 30,0 bei 41,40672 / 2,21860 auf der Josep Pla. Passt zu 30,8.

## Strecke 2026 gegen unsere Spur
Abgleich der km-Marken auf dem Plan mit `latLngAt` auf `src/content/races/barcelona-2027.json`: Start Passeig de Gràcia, km 5 an der Viladomat, km 10 am Pont de Calatrava, km 14 Sagrada Família (bei uns 13,90), km 20 Ronda de Sant Antoni, km 25 Marquès de l'Argentera, km 27 bis 30 am Meer bis zum Fòrum (bei uns 30,59), Ziel Arc de Triomf. Keine Abweichung gefunden.

## Was es an den Stellen gibt (nur Quelle 1, Legende des Plans)
| km | Art | Getränke | Gel | Obst und Snacks | Sonst |
|---|---|---|---|---|---|
| 5, 7,5, 10, 22,5 | Basis | Wasser, Isotonisch (Becher) | | | WC, Rotes Kreuz |
| 12,5, 17,5, 27,5, 37,5 | Basis | Wasser, Isotonisch (Flasche) | Gel | | WC, Rotes Kreuz |
| 15 | Komplett | Wasser, Isotonisch | | Banane, Nüsse | WC, Rotes Kreuz, Physio |
| 20 | Komplett | Wasser, Isotonisch | | Banane, Trauben, Nüsse | WC, Rotes Kreuz, Physio, eigene Mehrwegflasche |
| 25 | Komplett | Wasser, Isotonisch, Cola | | Banane, Trauben, Nüsse, Gummibärchen | WC, Rotes Kreuz, Physio |
| 30,8 | Komplett | Wasser, Isotonisch, Cola | | Banane, Trauben, Nüsse, Gummibärchen | WC, Rotes Kreuz, Kühlstelle |
| 32,5 | Basis | Wasser, Isotonisch | | | WC, Rotes Kreuz, Physio |
| 35 | Komplett | Wasser, Isotonisch, Cola | | Banane, Trauben, Nüsse, Gummibärchen | WC, Rotes Kreuz, Kühlstelle, eigene Mehrwegflasche |
| 40 | Komplett | Wasser, Isotonisch, Cola | | Banane, Trauben, Nüsse, Gummibärchen | WC, Rotes Kreuz, Physio, Kühlstelle |

Die FAQ (Quelle 3 und 4) nennt Gel auch an anderen Stellen. Die Inhalte sind deshalb nicht gemischt, oben steht nur der Plan.

## Was nicht in die Daten geht
`waterKm` ist im Schema `number[]`. Art der Stelle (Basis, Komplett) und Inhalt (Gel, Obst) passen dort nicht hinein. Eine Schemaänderung ist eine eigene Entscheidung, Rückfrage im Paket.
