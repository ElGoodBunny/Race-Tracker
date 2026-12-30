# Kameraleiste am Mac waagerecht (30.12.2026)

Anlass: Dima fand die senkrechte Leiste mit Zoom, Zentrieren und 2D am Mac "einfach so random im Bild" und schickte eine Skizze mit einer waagerechten Leiste. Am Handy soll sie bleiben, wie sie ist.

## Entscheidung
- **Mac, PC und Tablet:** Die Leiste liegt waagerecht unter dem Block "Dima" und ist genauso breit. Ein erster Entwurf hatte sie oben in der Reihe mit Puls, Rennzeit und Wetter. Dima wollte sie unter dem Block (30.12.)
- **Volle Breite des Blocks** statt einer kurzen Leiste: Block und Leiste haben dieselben Kanten, und die Knöpfe sind breiter
- **Handy, hoch und quer:** unverändert, gleiche Lage und Größe

## Folgen
- Der Block wächst im Rennen bis zum achten Split, die Leiste rutscht dabei mit nach unten. In niedrigen Fenstern scrollt der Block, damit die Leiste immer auf der Karte bleibt
- Rechts verdeckt am Mac nur noch die Spalte mit Block und Leiste die Karte. Die Kamera hat 66 px mehr Breite, der Läufer steht etwas weiter in der Mitte
- Dreiecke im Folgemodus bei 1280 × 800, ganze Strecke alle 40 m und die engsten Stellen alle 10 m: höchstens 119.638 (km 40,45, ganz herausgezoomt), vorher an der engsten Stelle 119.796 (km 40,47). Grenze 120.000. Gemessen am ersten Entwurf, der dieselbe freie Fläche hatte
- `e2e/camera-bar.e2e.ts` hält Lage und Abstände von 641 bis 1920 px, bei km 30 und am Handy fest

Bilder in `2026-12-30-kameraleiste/`.
