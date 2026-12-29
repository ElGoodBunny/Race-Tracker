# Designprüfung der öffentlichen Seite (28.12.2026)

Auftrag von Dima: die Seite bei 320, 375, 414, 768, 1024, 1280, 1440 und 1920 px prüfen, alle Mängel sortiert auflisten, die fünf gravierendsten beheben und den Rest lassen, wie er ist. Geprüft wurden Startseite, Barcelona und Hamburg auf der öffentlichen Adresse (Stand `main`, 8503c2e) mit dem Modul `ui-ux-pro-max` der Design-Suite.

## Behoben
1. **Startseite wirkte unfertig.** Ab 768 px hing die Fußzeile mitten im Fenster, darunter war es leer. Die Karten waren reiner Text und bei 768 px verschieden hoch. Jetzt zeigt jede Karte ihre Strecke, alle sind gleich hoch, die Fußzeile steht unten.
2. **"Pause" und "10×" sahen beide ausgewählt aus.** Pause ist eine Aktion, das Tempo eine Auswahl. Pause hat jetzt einen eigenen Knopf, `aria-pressed` ist dort weg.
3. **Schieberegler im Rohzustand des Browsers.** Grauer Rahmen, Griff von 16 px, die Spur nicht in der Flucht des Feldes darüber. Jetzt gleich in allen Browsern, Griff 24 px, Tippfläche 44 px.
4. **Doppelter Abstand zwischen Pinnwand und Meldungen.** 192 px am Desktop und 128 px am Handy, weil beide auf Weiß stehen und jeder seinen Abstand mitbringt. Jetzt 96 und 64 px wie überall.
5. **Puls höher als sein Höchstwert** ("88 bpm, max 86"). Der gezeigte Puls läuft zwischen zwei Messungen, der Höchstwert kannte nur die letzte. Jetzt zählt der gezeigte Wert mit.

Bilder in `2026-12-28-designmaengel/`.

## Auf `phase-2` schon erledigt, öffentlich noch zu sehen
6. Der Probelauf liest sich wie ein echtes Rennen ("läuft", "gemessen, vor 6 s"), 75 Tage vor dem Start.
7. Hamburg bei 768 px: Die Pace steht allein in einer zweiten Zeile.
8. Blaue Kachel bis 768 px: "Tage" rutscht unter die Zahl, der Balken darunter ist leer.

## Weitere Mängel, vom auffälligsten zum unauffälligsten
9 bis 18 sind mit dem Nachtrag unten erledigt, 19 bleibt mit Absicht.

9. Hamburg: Der Abschnitt "So findest du mich unterwegs" steht nach dem Rennen noch da und enthält nur "Niemand eingetragen."
10. Desktop: Die Kachel "Cheering Spots" ist halb so hoch wie das Formular daneben, darunter bleibt ein Loch.
11. Der Countdown steht dreimal auf der Seite: im Hero, in der Kachel als Zeile und als große Zahl.
12. Handy: "2027" und "2026" stehen allein in der dritten Zeile des Titels (Barcelona bei 375 px, Hamburg bei 320 bis 414 px).
13. Barcelona: "Höhe k. A." steht dauerhaft im Panel, die Zeile sagt nichts.
14. 320 px: Der Name in der Navigation ist abgeschnitten ("hella hamburg halbmaratho…").
15. Meldungen: Der Erklärtext ist schwarz und kräftig, in den anderen Kacheln grau und normal.
16. Handy: "Datenschutz" steht in der Fußzeile allein in einer zweiten Zeile.
17. "Alle km als Tabelle" klappt mit dem Dreieck des Browsers auf, die FAQ mit einem Plus.
18. Kleine Klickflächen: Knopf in der Navigation 28 px hoch, Links zur Wetterquelle 15 px.
19. Außerhalb von Apple erscheint in Chrome nicht Geist, sondern die Systemschrift: Chrome löst `-apple-system` und `BlinkMacSystemFont` als solche auf. Gemessen unter Linux, für Android und Windows nur vermutet.

## Nicht geändert
Farben, Schriftgrößen, Reihenfolge der Abschnitte, 3D-Ansicht, Kacheln und Texte.

## Nachtrag: zweite Prüfung am selben Tag
Dima ließ `phase-2` noch einmal mit `unslop-audit` und `impeccable` prüfen, sah sich den Entwurf mit allen 22 Funden an und wählte "Alle außer der Schrift". Umgesetzt sind 21 Funde, darunter 9 bis 18 von oben. Entscheidungen dahinter:
- **Nach dem Rennen ohne Spots** verschwinden Abschnitt, Menüpunkt und die Frage zum Eintragen. Kommt doch ein Spot dazu, holt `spots.ts` Abschnitt und Menüpunkt zurück. Wer die Seite beim Zieleinlauf schon offen hat, behält den Abschnitt, sonst springt in dem Moment der Inhalt.
- **Erzähler:** Fließtexte sagen "ich", Fragen im FAQ "Dima", weil dort die Gäste fragen. Vorher war beides gemischt.
- **Pinnwand nach dem Rennen** bietet eigene Schnellnachrichten an ("Glückwunsch, Dima!", "Stark gelaufen!", "Was für ein Rennen!"). "Lauf, Dima!" passt dann nicht mehr.
- **Quelle der Zielzeit** heißt "Ergebnis" statt "Ziel", sonst steht in der Zeile zweimal Ziel.
- **320 px:** Startnummer und geplanter Start stehen nur im offenen Panel, damit das Panel den Läufer nicht verdeckt.
- **Navigation neben dem neuen Logo:** Der Rennname ist bis 400 px kleiner und steht bei 320 px in zwei Zeilen, sonst wäre er abgeschnitten.
- **Fußzeile Barcelona:** Der Hinweis, die Strecke noch abzugleichen, war eine Notiz an uns. Die Aufgabe steht in `docs/ROADMAP.md`.
- **Schrift (19):** bleibt, weil Schriften laut Dima nicht geändert werden sollen.

Am 29.12. erledigt: In der Pulskarte stand bei einem dreistelligen "max 110" die Zahl allein in der zweiten Zeile. Das passiert nur neben der Wetterkarte, je nach Schrift bis etwa 400 px Breite. Für eine Zeile ist die Karte dort zu schmal, deshalb bricht sie jetzt zwischen Schnitt und Höchstwert um. Während des Rennens wird die Reihe dadurch nicht höher, weil "Ziel etwa 3:30:59" daneben bei diesen Breiten auch zwei Zeilen braucht. Im Ziel, am Ende des Replays und im Replay vor km 1 fehlt diese Prognose, dann bleibt die Reihe wie bisher eine Zeile (16 px) höher.
