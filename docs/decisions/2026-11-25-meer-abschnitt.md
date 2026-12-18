# Strecke am Meer (25.11.2026)

## Problem
Phase 3 der Roadmap verlangt, die Strecke am Meer "hervorzuheben", gemessen gegen die OSM-Küstenlinie mit einer Grenze von 300 m. Was hervorheben heißt, stand nirgends.

## Messung
- `kmNearLines` in `src/lib/course.ts` tastet die Strecke alle 10 m ab und misst den Abstand zu den rohen `natural=coastline`-Wegen aus dem OSM-Cache. Nicht zur Meerfläche in `scene.json`: Die ist am Rand des Ladebereichs geschlossen, und dieser Rand ist keine Küste.
- `scripts/sea-km.ts <slug>` gibt die Abschnitte aus, sie gehören in `seaKm` der Konfig in `scripts/races/`. `new-race.ts` schreibt sie in die Rennen-JSON.
- Barcelona bei 300 m, 29 Küstenwege:
  - km 23,38 bis 24,75: Kaimauern im Port Vell (Moll de Barcelona, Moll de Sant Bertran)
  - km 26,93 bis 30,10: Barceloneta bis Fòrum, der Abschnitt aus der Roadmap
  - km 38,57 bis 39,12: Rückweg am Port Olímpic, dieselben Küstenwege wie bei km 27
- Die Grenze bleibt bei 300 m. Auch die beiden kurzen Abschnitte liegen in OSM an der Küste, sie wegzulassen hieße die Daten zu biegen.

## Entscheidung
Kleinste Lesart: Das FAQ nennt die Abschnitte, wie es die Wasserstellen nennt ("Wo läuft die Strecke am Meer?"). Keine Änderung an 3D oder 2D-Karte, weil der Feinschliff der 3D-Ansicht bis zum Live-Einsatz zurückgestellt ist (`docs/ROADMAP.md`, Plan vom 24.11.).

## Alternativen für später
- Streckenband in 3D und 2D auf den Abschnitten in einem eigenen Ton. Braucht einen Token in `docs/DESIGN.md` und eine Sichtprüfung gegen die Referenzbilder, weil das Band schon für gelaufen und offen zwei Farben trägt.
- Ortsangabe im Panel ("läuft, am Meer") wie "hinter <Landmark>".
- Eintrag in "Als Nächstes", sobald der Läufer sich einem Abschnitt nähert.
