# Logbuch

Eine Zeile pro Paket, das durch die Rollen aus `docs/agents/` gelaufen ist. Der Disponent schreibt sie, sobald das Paket gemerged oder geparkt ist. Der Auswerter liest das Logbuch nach jedem fünften Paket und nach jeder Rückfrage an Dima.

Die Spalten:
- Paket: Nummer
- Datum: Tag des Merges, bei geparkten Paketen der Tag des Parkens
- Klasse: Logik, Oberfläche, Datenbank, Daten oder Doku
- Risiko: normal oder hoch
- Modell: Modell des Umsetzers. Bei einem Wechsel beide, zum Beispiel "Sonnet, dann Opus"
- Tor-Runden: gezählte Läufe des Tor-Skripts bis grün, höchstens drei. Ein `zweiter Anlauf` steht mit dem Namen des Tors dabei
- Review-Runden: Runden des Gegenlesers bis zum Urteil, höchstens zwei
- Befunde: Zahl und Art in Stichworten, aus dem Abschnitt "Review"
- geparkt weil: Grund für Status `blockiert`, sonst leer
- Fehler nach dem Merge: was später gefunden wurde, mit Datum und Paket, das es behoben hat

Korrekturen von Dima stehen mit Datum und Begründung unter der Tabelle. Ein Probealarm bekommt eine eigene Zeile mit dem Wort "Probealarm" in der Spalte Befunde.

| Paket | Datum | Klasse | Risiko | Modell | Tor-Runden | Review-Runden | Befunde | geparkt weil | Fehler nach dem Merge |
|---|---|---|---|---|---|---|---|---|---|
| 075 | 18.12.2026 | Logik | hoch | Sonnet | 3, alle grün | 2 und eine Nachprüfung | 3 Umgehungen mit echten Commits, 4 Mutationen ohne roten Test, 1 Fehler aus dem Umbau, 1 Fehlalarm der Regel | | |
| 076 | 18.12.2026 | Doku | hoch | Fable | 3, alle grün | 2 und eine Nachprüfung | 15 in Runde 1 (gefälschte Abnahme möglich, Probealarm ohne Sperre, Paketdatei ungeschützt), 3 in Runde 2 am Paket-Merge | | |
| 078 | 23.12.2026 | Daten | hoch | Opus | nicht gelaufen | 1 vor dem Bau, 3 über den ganzen Stand | 7 vor dem Bau, danach die Kopie für `milestones` und der Schritt `details` nachgezogen | | |
| 079 | 23.12.2026 | Logik | normal | Opus | nicht gelaufen | 3 über den ganzen Stand | 0 an der Logik | | |
| 080 | 23.12.2026 | Oberfläche | normal | Opus | nicht gelaufen | 3 über den ganzen Stand | geschätzte Zeiten in der Tabelle neben gemessenen auf der Karte, behoben | | |
| 077 | 23.12.2026 | Datenbank | hoch | Opus | nur die Git-Tore, alle grün | entfällt | Probealarm: vier gelockerte Regeln. Tore 0 von 4 gefunden, vorhandene RLS-Tests 1 von 4, mit den neuen Tests 4 von 4 | | |
| 082 | 23.12.2026 | Oberfläche | normal | Opus | nur die Git-Tore, alle grün | 1 am Paket, 2 über den ganzen Stand | Dunst sprang beim Anfassen der Karte, Türme wurden in der Ferne heller, kein Test merkte ein nie gezeichnetes Detailmodell, Glockentürme ohne Foto falsch gebaut (behoben in 086), Bild stockte beim ersten Erscheinen der Kirche | | |
| 083 | 23.12.2026 | Oberfläche | normal | Opus | nur die Git-Tore, alle grün | 1 am Paket, 2 über den ganzen Stand | 0 an Geometrie und Shader, engste Stelle des Budgets fehlte im e2e, Farben ohne Foto falsch (behoben in 085) | | |
| 084 | 23.12.2026 | Oberfläche | normal | Opus | nur die Git-Tore, alle grün | 1 über den ganzen Stand | Schwenk rechnete ohne Hinweis mit dem Abstand vom Desktop, Häuser verdeckten den Läufer an der Sagrada (älter als das Paket, Dima wählte die höhere Kamera) | | |
| 085 | 23.12.2026 | Oberfläche | normal | Opus | nur die Git-Tore, alle grün | 1 über den ganzen Stand | 0 an Bogen und Turm, eine Hilfsfunktion stand doppelt | | |
| 086 | 23.12.2026 | Oberfläche | normal | Opus | nur die Git-Tore, alle grün | 1 über den ganzen Stand | Stein rauschte aus der Nähe, Sinus im Muster, Marienturm und Apsis in der Übersicht versetzt | | |

Zu 078 bis 080 und dem Probealarm: Sie liefen in der Nacht zum 23.12. in der Cloud auf einem Sammelbranch, mit der Hauptsitzung als Disponent und Integrator. Die elf Tore aus `scripts/gate.ts` passen nicht zu einem Sammelbranch und liefen deshalb nicht. Stattdessen liefen Typecheck, alle Unit-Tests, alle Browser-Tests, Audit, gitleaks und semgrep einzeln über den Endstand. Drei Prüfrunden (Fable 5.2 und Opus 5.6) lasen den ganzen Stand, nicht das einzelne Paket.

Zu 082 bis 086: Sie liefen am 23.12. auf einem Sammelbranch (PR 19), mit der Hauptsitzung als Disponent und Integrator. Umsetzer und Gegenleser waren eigene Agenten mit frischem Kontext, Fable 5.2 war Advisor. Die vier Git-Tore liefen vor dem Merge über die fünf Paket-Branches. Über den Endstand liefen Typecheck, alle Unit-Tests, Build, Audit, alle Browser-Tests bis auf `labels` (braucht eine Grafikkarte) und eine Messung der ganzen Strecke alle 10 m. Nicht gelaufen: gitleaks, das Programm fehlt in der Cloud. 082 und 083 sind nach Texten gebaut. Erst die Gegenprüfung hatte Fotos, und danach mussten beide zum Teil neu gebaut werden. Beim Beheben der letzten Befunde ließ ein Shader mit Fehler die Kirche verschwinden, und alle Unit-Tests blieben grün. Aufgefallen ist das nur am Bild, jetzt prüft es `e2e/follow-budget.e2e.ts`.

Zu 075 und 076: Beide liefen am 18.12. mit der Hauptsitzung als Disponent, bevor es die Rollendateien gab. Umsetzer und Gegenleser waren eigene Agenten mit frischem Kontext.

Auswerter, erste Runde (23.12., nach 086, über zehn Pakete ohne den Probealarm): 2,2 Review-Runden pro Paket, 0 Fehler nach dem Merge, 0 geparkt, 0,4 Rückfragen pro Paket. Zwei Vorschläge für Regelzeilen, beide in `docs/tasks/DIMA.md`. Der nächste Probealarm ist nach fünf weiteren Paketen fällig.

## Korrekturen von Dima
