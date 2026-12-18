# HUD: Startzeit, offizieller Split, Live-Punkt (Paket 065)

Stand 02.12.2026. Screenshots auf `/barcelona-2027` über die Hooks: `__live.telemetry(...)` und `__live.race(...)` (Start vor 95 min, eine Zeile alle 5 s, offizielle Splits bei km 10 und 15, Startnummer und Block gefälscht), `__live.weatherRows(...)` für die Wetterkarte wie am Renntag. Desktop 1136 px Bühne, Handy 375 px (Bild mit Faktor 2). Alle nach dem Puls-Tief 0,4 aufgenommen.

- `desktop-hell.jpg`, `desktop-dunkel.jpg`: live, Panel rechts, drei Karten oben
- `handy-hell.jpg`: live, Bottom Sheet offen
- `handy-dunkel.jpg`: live, Bottom Sheet zu, drei Karten oben
- `handy-vor-start-hell.jpg`, `handy-vor-start-dunkel.jpg`: Grundzustand ohne Hooks für Telemetrie (Demo), "geplanter Start 08:30"
- `handy-vor-start-startnummer.jpg`: Grundzustand mit Startnummer und Block

## Entscheidungen
- **Live-Punkt in der Karte "Rennzeit"**, nicht als eigene Karte wie im Video (`frame-05.jpg`). Auf dem Handy passen keine vier Karten nebeneinander, und die Rennzeit ist die Zahl, zu der "Live" gehört. Farbe `--signal` wie die Pill der Statuskarte, daneben das Wort "Live", damit es nicht nur über Farbe geht.
- **Auf dem Handy bleibt "Rennzeit ● Live" einzeilig** (`nowrap`, engerer Abstand). Mit Umbruch wurde die obere Leiste bei drei Karten 16 px höher (114 statt 98 px).
- **Puls** nur über opacity, 2,4 s, `--ease`, Tief bei 0,4 (bei 0,3 war der Punkt im Dunkelmodus kaum zu sehen). Ohne Puls bei `prefers-reduced-motion`.
- **Kein Punkt bei "geschätzt"**, auch wenn das Rennen läuft. "Live" über einer Schätzung widerspricht der ehrlichen Datenquelle (`docs/VISION.md`, Abschnitt 5). Kein Punkt im Replay und in der Demo, die auch "gemessen" melden.
- **Startzeit in der Zeile unter dem Namen**, wie "BIB · BLOCK · 09:16" im Video, aber mit Komma wie die Zeile bisher. Vor dem Start und im Replay steht "geplanter Start", damit die geplante Zeit nicht wie eine gemessene aussieht.
- **Offizieller Split als letzte Zeile der Werte**, wie im Video. Auf dem Handy nur im offenen Sheet (`.more`), sonst würde das zugeklappte Sheet höher und deckt den Läufer ab. Nur live sichtbar: in Replay und Demo stünde ein echter Split neben fremden km.
- **Zeile mit Startnummer, Block und "geplanter Start"** bricht auf dem Handy unter den Namen um, das zugeklappte Sheet wird 18 px höher (232 auf 250 px). Der Läufer bleibt frei, die Kamera rechnet mit der Höhe des Sheets (Paket 013). Hingenommen, weil die Zeile nur vor dem Start so lang ist.
- **"Neuester" Split heißt: am weitesten auf der Strecke.** Trägt Dima einen früheren Split später nach, verdrängt er den neueren nicht. Bei zwei Zeilen am selben km gewinnt die neuere als Korrektur.
