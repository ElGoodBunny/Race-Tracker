# Seite je Rennphase (24.12.2026)

## Frage
Dima (24.12.): Kann man mit der Taste Engine noch etwas verbessern? Vergleichbare Seiten ansehen und das Agentensystem urteilen lassen, gerne mit Opus 5.6 und Fable 5.2.

## Urteil
Zwei Gutachter mit Opus 5.6 (Gestaltung, Nutzen am Renntag) und einer mit Fable 5.2 (Gesamtblick) haben unabhängig dieselben Bilder gesehen: vor dem Start, live und im Ziel, Handy und Desktop, hell und dunkel. Noten von 0 bis 10:

| | Gestaltung | Renntag | Gesamtblick |
|---|---|---|---|
| Hierarchie | 6 | 6 | 6 |
| Typografie | 7 | 8 | 8 |
| Farbe | 8 | 8 | 8 |
| Layout | 6 | 6 | 7 |
| Nutzen am Renntag | 6 | 5 | 5 |
| Vertrauen in die Daten | 7 | 7 | 6 |
| Eigenständigkeit | 5 | 7 | 6 |

Alle drei: Der Look bleibt. Die Seite zeigte aber in jeder Phase dasselbe Gerüst. Live begann die blaue Kachel am Handy erst bei 578 von 844 Pixeln, und wann Dima am eigenen Spot ist, stand nach rund 1500 Pixeln Scrollen.

## Referenzen
Taste Engine (fünf Suchen, keine Extraktion) und Web:
- A Better Route Planner: Streckenbalken mit Start, Stopps und Ziel unter der großen Zahl
- Apple Maps: Dauer groß, Ankunft klein, genau eine blaue Fläche für die Antwort
- [Flighty](https://developer.apple.com/news/?id=970ncww4): der Inhalt wechselt mit der Phase
- [Race Roster](https://raceroster.com/go/live-predictive-tracking): "Up Next", der nächste Punkt mit Zeit
- [Athlinks](https://chronotrack.com/athlinks-map-tracking-re-engineered/) und [RTRT.me](https://apps.apple.com/us/app/rtrt-me/id799017226): Nutzer ärgert, wenn Geschätztes wie gemessen aussieht
- Sportseiten (Performr, Copenhagen Half, BeatPerMinute, day one) leben von großen Lauffotos. Nicht übernommen, es gibt keine

## Entscheidung
- Blaue Kachel: unter der großen Zahl der Streckenbalken mit Läufer, Spots als Punkten und dem eigenen Spot als Ring, darunter die nächste Ankunft. Reihenfolge: eigener Spot, sonst der nächste Spot, sonst das Ziel. Ohne Daten und nach überschrittener Prognose keine Zeile (`src/lib/live/next-stop.ts`). Auf dem Balken nur Spots, die noch kommen, im Ziel kein Balken. Alles weiß, die Fahnenfarben wären auf Blau unruhig. Spots dichter als 3 % der Strecke werden ein Punkt
- Die große Zahl bleibt km. Sie ist gemessen, die Ankunft geschätzt
- Handy live: Titel klein, Knopf, Hinweis und Phasenzeile weg, sie standen in der Kachel noch einmal. Eckdaten live überall weg: Die geplante Zielzeit stand neben der Prognose
- Im Ziel: "Dimas Ergebnis" statt "Wo ist Dima?", kein Formular für Spots. Am Handy stehen Netto und Pace nur in der Kachel
- Probelauf und Aufzeichnung heißen in der 3D-Ansicht auch so, statt "läuft" und "gemessen, vor 1 s"
- Zwischenzeiten: Prognose grau, Gelaufenes schwarz. Die Spalte "Quelle" bleibt

## Zweite Runde
Opus 5.6 hat den Code gegengelesen, Fable 5.2 die neuen Bilder beurteilt: Hierarchie 6 auf 8, Nutzen am Renntag 5 auf 8, Layout 6 auf 7, Eigenständigkeit 6 auf 7. Typografie (8), Farbe (8) und Vertrauen (6) blieben gleich. Danach behoben: "etwa" vor der Ankunft, passierte Spots vom Balken genommen, Balken im Ziel weg, lange Namen auf schmalen Handys, "jetzt" nach überschrittener Prognose, kein Springen beim Laden am Renntag.

## Bewusst nicht gemacht
- Knopf "Ich sehe Dima gerade" nur in der Nähe des eigenen Spots zeigen: ändert, wer melden darf. Entscheidet Dima
- Form der Strecke als Zeichen im Hero, Zwischenzeiten im Ziel weiter nach oben: möglich, aber nicht einstimmig
- Klebende Statusleiste am Handy: Glas über die volle Breite vor der 3D-Ansicht ist teuer

## Folgen
- "Alle Rennen" steht am Handy live nur im Menü, dort ist es neu
- Den eigenen Spot erkennt die Seite an der Anmeldung im Browser. Auf einem anderen Gerät steht dort der nächste Spot
- Bilder mit Testdaten: `2026-12-24-taste-engine/`, links vorher, rechts nachher
