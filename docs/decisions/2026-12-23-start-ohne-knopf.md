# Vergessener oder später Start
Datum: 2026-12-23. Auftrag: Lead, mit dem Advisor entschieden. Ergänzt `2026-12-22-live-kachel-spots.md` und `2026-12-02-handy-quelle.md`.

## Problem
Drückt am Renntag niemand "Start", rechnete die Kachel ab dem geplanten Start, die 3D-Ansicht zeigte weiter den Probelauf aus Hamburg. Telemetrie zählte gar nicht, und der Server verwarf ab 10 Minuten nach dem geplanten Start jeden Punkt.

## Entscheidung
- **Eine Startzeit für die ganze Seite:** der gedrückte Start, sonst der geplante, so wie `estimate()` es schon rechnet. `estimate.ts` ist unverändert.
- **3D-Ansicht** (`liveRun` in `src/lib/live/spots.ts`): Mit gedrücktem Start wie bisher. Ohne ist sie live, solange die Schätzung läuft oder kurz vor dem Ziel steht. Vor dem Start und in der Phase "Keine Daten" läuft der Probelauf. Geprüft wird jede Sekunde, weil sich um 8:30 keine Zeile ändert. Im HUD steht dann "geplanter Start".
- **Ziel:** Drückt Dima "Ich bin im Ziel" oder trägt die Crew die offizielle Zielzeit ein, steht 3D im Ziel, mit und ohne gedrückten Start und mit der Zeit der Kachel. Auch dann, wenn die Uhr zu dieser Zeit noch vor der Linie war (Nettozeit ab der Matte, Laufzeit ab dem geplanten Start). Ein Rennen mit Ergebnis in der Rennkonfiguration (Hamburg) bleibt bei der Aufzeichnung.
- **Telemetrie** zählt ohne gedrückten Start ab dem geplanten, genau so lange, wie 3D live ist.
- **Später Druck:** Kachel, Spots, Zeiten und 3D springen zusammen auf den gedrückten Start. Spots vor dem Läufer sind wieder offen, der Sprung löst kein Konfetti aus.
- **"Keine Daten":** Die Kachel zeigt nur noch, was feststeht: Tag und Zeit des Starts und die Zielzeit. Keine km, keine Laufzeit, keine Prognose. Die Spots zeigen "k. A.", die Zwischenzeiten nur, was offiziell eingetragen ist.
- **Ohne Verbindung oder Rennzeile** bleibt 3D beim Probelauf. Nach dem geplanten Start sagen Kachel und Hero dann "Keine Daten", statt daneben km zu zählen. Während des Ladens steht dort weiter die Schätzung, sonst würde der Text bei jedem Öffnen springen.
- **Einstellungen:** Ist ein Start ohne Ziel älter als 7 h oder liegt das Ziel vor dem geplanten Start, steht dort, dass der Server alle Punkte verwirft und Start und Ziel zurückgesetzt werden müssen. Das trifft eine vergessene Probe vom Vortag.
- **"Ich bin im Ziel"** geht ab dem geplanten Start auch ohne gedrückten Start, solange der Server Punkte annimmt (7 h). So lässt sich das öffentliche Zeitfenster schließen. Danach nicht mehr, ein Tipp Wochen später hätte Hamburg eine Laufzeit von über 1000 Stunden gegeben. Ist ein Ziel eingetragen, ist auch der Startknopf gesperrt.
- Das Feld für den LiveTrack-Link ist weg, LiveTrack ist als Quelle verworfen (`2026-12-03-livetrack-messung.md`). Tabelle, Datenbankfunktionen und RLS-Tests bleiben.

## Zeitfenster auf dem Server
`raceWindow` nimmt ohne gedrückten Start jetzt Punkte von 10 min vor bis 7 h nach dem geplanten Start an, vorher 10 min in beide Richtungen. Ein eingetragenes Ziel schließt das Fenster früher.

**Damit werden mehr Positionen öffentlich**, denn `telemetry` kann jeder lesen. Das ist vertretbar:
- Verworfene Punkte sind für immer weg. Ein vergessener Knopf hätte die Live-Daten des ganzen Rennens gekostet.
- Länger als mit gedrücktem Start ist das Fenster nicht, dort gelten schon 7 h.
- 300 m Abstand zur Strecke, Genauigkeit bis 100 m und das Verbot von Zukunftszeiten bleiben.
- Es geht nur um Dimas eigene Position am Renntag. Der Datenschutztext nennt das Fenster und als Quelle Uhr und Handy.

Rest: Startet Dima nicht und läuft das Handy trotzdem an der Strecke, ist die Position bis zu 7 h öffentlich. Dann Overland und Datenfeld aus lassen, den geplanten Start ändern oder "Ich bin im Ziel" drücken.

**Deploy macht Dima:** Das neue Fenster gilt erst, wenn die Function `phone` neu deployt ist. `connectiq` (PR 4) nutzt dieselbe Funktion aus `_shared/phone.ts` und muss mit diesem Stand deployt werden.

## Nachtrag aus der Prüfung (23.12.)
- **Startblock:** Wer gut 200 m hinter der Linie steht, ist in Barcelona näher an km 19 als am Start. Die Projektion setzte ihn dorthin, und km zählt nur vorwärts. Jetzt gilt für Live-Punkte: an der Linie frühestens 10 min vor Rennzeit 0 (`LIVE_LINE_S` in `_shared/course.ts`), ab da höchstens 8 m/s. Nicht ab 0, sonst müsste die Anzeige nach einem späten Druck erst minutenlang aufholen. Seite und Function `milestones` rechnen gleich. Eine Uhr, die mitten im Rennen einsteigt, landet weiter richtig.
- **Wenden:** Lagen die GPS-Punkte einige Meter neben der Linie, blieb der km an einer Wende stehen, oft bis ins Ziel (Hamburger Spur um 3 m versetzt: 7 von 16 Richtungen). Ein Treffer hinter dem letzten km kostet jetzt so viel wie einer zu weit voraus. Findet sich unter 100 m gar keiner, zählt die Zeit seit dem letzten Treffer, höchstens das Doppelte der Luftlinie. In 6600 simulierten Läufen mit 5 bis 40 m Rauschen blieb danach keiner hängen.
- **Prognose nach spätem Druck:** Der Weg zählte ab 0 km bei 0 s, obwohl der erste Punkt schon bei km 0,5 bis 1 lag. Die Ankunft stand in der ersten Stunde 20 bis 34 min zu früh. Ist der erste Punkt weiter, als jemand mit 2:40 pro km sein kann, zählt der Weg ab diesem Punkt. Steigt die Uhr erst mitten im Rennen ein, zählt er weiter ab dem Start.
- **Prognose bei später Welle:** Umgekehrt ohne Druck, oder mit Druck zum geplanten Start: Geht die Welle Minuten später los und schreibt die Uhr erst ab der Matte, zählte die Wartezeit als Laufzeit, die Ankunft stand bei 7 min Verspätung bis zu 51 min zu spät, bei 20 min über 2 h. Ist der erste Punkt näher, als jemand mit 10:00 pro km wäre, zählt der Weg ab diesem Punkt.
- **Wer das Rennen beenden darf:** Nur der Knopf und die offizielle Zielzeit. Eine Sichtung ab 50 m vor dem Ziel ist kein Anker mehr (`countedCheckpoints` in `src/lib/live/spots.ts`). Die Seite selbst bietet diese km nicht an, über die API ging es.
- **Offizielle Zeiten einer Probe** zählen nicht, wenn sie vor dem geplanten Start eingetragen wurden. Das Zurücksetzen löscht nur Start und Ziel. Die strengere Regel der Function `milestones` (höchstens 5 min vor der errechneten Durchgangszeit) passt hier nicht: Wer mehr als 5 min zu spät drückt, verlöre auf der Seite alle offiziellen Zeiten. Rennen mit Ergebnis behalten alle.
- **Zwischenzeiten** aus Uhr oder Handy heißen "gemessen", wenn kurz vor und nach dem Punkt gemessen wurde (höchstens 60 s auseinander), sonst weiter "geschätzt". Eine Sichtung während eines Ausfalls ändert die gemessenen davor nicht mehr.
- **Meldungen aufs Handy** brauchen weiter den gedrückten Start. Das steht jetzt an der Karte für Gäste und in den Einstellungen neben dem Knopf.

## Verbindung
Schließt der Server den Kanal der Telemetrie, öffnet nach 10 s ein neuer, wie bei `subscribeRace`. Meldet sich der alte danach noch einmal, zählt das nicht. Wird der Tab wieder sichtbar oder das Gerät wieder online, laden beide einmal nach. Steht der Kanal gerade nicht, lädt stattdessen das nächste Abonnieren.

## Bekannte Grenzen
- Nach einer Wende kann die Anzeige bei schlechtem GPS (25 m Rauschen) bis zu 400 m zurückliegen, bis sie aufholt. Wer mitten im Rennen 90 m oder mehr neben der Strecke steht, kann bis zu 400 m nach vorn rutschen, ab 200 m und neben einem anderen Stück der Strecke auch weiter.
- Ein später Druck setzt den Start auf den Moment des Drucks, nicht auf die Startmatte. Wer 5 min zu spät drückt, verschiebt die Laufzeit um 5 min, ohne Uhrdaten auch die Ankunftszeiten.
- Meldungen aufs Handy (Function `milestones`) brauchen weiter den gedrückten Start.
- Ohne gedrückten Start zählt die Laufzeit nach "Ich bin im Ziel" ab dem geplanten Start, nicht ab der Matte. Die offizielle Zielzeit ersetzt sie.
- Kommt der erste Punkt überhaupt erst über eine halbe Stunde nach dem Start und noch aus dem Block, kann er weiter bei km 19 landen. Drückt Dima an der Matte, beginnt alles neu.
- Kommt nach einem späten Druck auch der erste Punkt spät (später, als der Druck zu spät war), fällt das nicht auf, und die Prognose bleibt zu früh.
- Ohne frische Uhrdaten folgt die Seite der letzten Sichtung, für alle. Ein Gast kann den Läufer so an jeden km davor oder dahinter setzen, nur nicht ins Ziel. Als Admin löschst du eine falsche Sichtung in den Einstellungen unter den Zwischenzeiten. Die Crew darf das nicht, für sie steht sie dort auch nicht.
- In den ersten 30 s nach dem Start steht 3D schon bei etwa 0,1 km, weil die Ansicht 30 s hinter der Uhr läuft. Danach sind beide gleich.
