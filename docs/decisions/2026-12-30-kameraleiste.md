# Kameraleiste am Mac waagerecht (30.12.2026)

Anlass: Dima fand die senkrechte Leiste mit Zoom, Zentrieren und 2D am Mac "einfach so random im Bild" und schickte eine Skizze mit einer waagerechten Leiste. Am Handy soll sie bleiben, wie sie ist.

## Entscheidung
- **Mac, PC und Tablet:** Die Leiste liegt waagerecht in der Reihe der Karten Puls, Rennzeit und Wetter, direkt neben dem Panel. Unter 1200 px reicht der Platz für drei Karten und die Leiste nicht, dort steht sie eine Zeile tiefer, weiter rechtsbündig am Panel. Das gilt auch, solange die Wetterkarte noch fehlt, sonst spränge die Leiste beim Laden des Wetters.
- **Handy, hoch und quer:** unverändert, auf den Pixel gleiche Lage und Größe.
- **Fenster von 641 bis 767 px:** ohne die Pulskurve, die Zahlen bleiben. Sonst stünden drei Karten und die Leiste untereinander und drückten den Läufer nach unten.

## Folgen
- Rechts zählt am Mac nur noch das Panel als verdeckt. Die Kamera hat 66 px mehr Breite, der Läufer steht etwas weiter in der Mitte
- In der Tab-Reihenfolge kommen die Knöpfe jetzt vor dem Panel, wie man sie sieht
- Dreiecke im Folgemodus bei 1280 × 800, ganze Strecke alle 40 m und die engsten Stellen alle 10 m: höchstens 119.638 (km 40,45, ganz herausgezoomt), vorher an der engsten Stelle 119.796 (km 40,47). Grenze 120.000
- `e2e/camera-bar.e2e.ts` hält Lage und Abstände von 641 bis 1920 px und am Handy fest

## Verworfen
- Leiste am Mac unter den Karten wie in der Skizze: Dort steht sie wieder frei im Bild, in der Reihe ist oben Platz
- Leiste unten rechts: Dort steht die Quellenangabe, die nie verdeckt sein darf

Bilder in `2026-12-30-kameraleiste/`.
