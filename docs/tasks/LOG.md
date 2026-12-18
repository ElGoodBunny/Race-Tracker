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

## Korrekturen von Dima
