# Kachel und Spots rechnen mit den Live-Daten
Datum: 2026-12-22. Auftrag: Dima (Nachtrag aus der Prüfung von PR 5). Ändert Paket 058, dort nahm die Statuskarte bewusst keine Telemetrie auf.

## Problem
Die 3D-Ansicht folgte der Uhr, die Kachel "Wo ist Dima?" und die Zeiten an den Spots schätzten weiter aus Zielzeit und Checkpoints. Läuft Dima 5:00 statt 5:20 /km, steht am Spot bei km 30 eine Zeit, die 10 Minuten zu spät ist.

## Entscheidung
Alles auf der Rennseite, was eine Position oder Ankunft zeigt, fragt dieselbe Schätzung (`src/lib/live/live-estimate.ts`): Kachel, Spots, Hero, Zwischenzeiten, "Ich sehe Dima gerade" und die 2D-Karte. Nur Kachel und Spots umzustellen hätte neue Widersprüche auf derselben Seite erzeugt, und eine Sichtung wäre beim falschen km gespeichert worden.

- **Position**: dieselben Punkte, dieselbe Mischquelle und dieselben 30 s Verzögerung wie in 3D. Beide zeigen denselben km. Nach einer Lücke oder einem späten Start der Uhr blendet 3D über einige Minuten weich über. Die Kachel nimmt dann sofort den gemessenen km, sonst wären Ankunftszeiten falsch und Spots zu früh "vorbei".
- **Ankunft**: gezeigte Messung plus Reststrecke mal Prognosepace (`forecastPace`), dieselbe wie "Als Nächstes" und "Ziel etwa" im Panel. Gerechnet ab der echten Zeit der Messung, die 30 s stecken also nicht in der Ankunftszeit. Bis km 1 zählt die Zielpace, ab km 5 die gemessene Durchschnittspace ab der Startmatte, dazwischen geht sie über. Der reine Durchschnitt würde 30 s Gedränge im ersten Kilometer für km 30 auf über 10 Minuten hochrechnen.
- **Ausfall**: Nach 90 s ohne neue Daten steht "geschätzt" und der km der letzten Messung in der Kachel. Ein neuerer Checkpoint übernimmt, wie in 3D.
- **Ohne Telemetrie, vor dem Start, ohne gedrückten Start**: Kachel und Zeiten bleiben, wie sie waren. `estimate.ts` ist unverändert.
- **Ziel**: Die erste Messung an der Ziellinie zählt, bis der Zieleinlauf eingetragen ist.

## Verbindung
Kachel, Spots und 3D teilen sich einen Kanal für die Telemetrie (`watchRows` in `src/lib/live/page.ts`). Neue Zeilen kommen alle paar Sekunden und zeichnen nichts neu, die Teile lesen sie bei ihrem eigenen Takt (Kachel 1 s, Spots 15 s).

## Annahme
Die Durchschnittspace sagt den Rest voraus. Wird Dima hinten raus langsamer, rutschen die Zeiten nach und nach später.

## Bekannte Grenzen
- Sind die Daten älter als 30 s, übernimmt eine neuere Sichtung (Regel aus Paket 058, auch in 3D). Tippt jemand zu früh "Ich sehe Dima gerade", springen die Zeiten bis zu den nächsten Daten.
- Wechselt die Quelle von der Uhr zum Handy, kann der km in der Kachel um den Abstand der beiden Geräte zurückgehen. 3D blendet über.
- Wird der Zieleinlauf nie eingetragen, bleibt "Gleich im Ziel" stehen.
