# 037 LiveTrack-Messung bei einem Trainingslauf
Besitzer: gemini
Status: erledigt (überholt, die Messung vom 03.12. steht in `docs/decisions/2026-12-03-livetrack-messung.md`)
Branch: gemini/037-livetrack-messung (von `phase-2`)
Roadmap: Phase 2b, erster Punkt ("Auf dem Mac prüfen, was ein geteilter Garmin-LiveTrack-Link liefert"). Die Zahlen sind auch die Grundlage für die Schwelle "geschätzt" in Phase 2, Schritt 13

## Worum es geht
Am Renntag soll ein Poller Dimas Garmin-LiveTrack abrufen und in die Tabelle `telemetry` schreiben (`supabase/migrations/20261112010000_telemetry.sql`). Bevor Claude den Poller baut, muss klar sein, was so ein Link wirklich liefert: welche Felder, in welchem Takt, mit wie viel Verzögerung, und ob ein Abruf ohne Browser überhaupt geht. Das misst du bei einem echten Trainingslauf von Dima. Du änderst keinen Code im Repo, du beobachtest, zeichnest auf und berichtest mit Zahlen.

Die Messung geht nur, während Dima läuft. Verpasst du den Lauf, gibt es keine zweite Chance an diesem Tag. Lies das Paket deshalb ganz, bevor Dima losläuft.

Lies vorher:
- `AGENTS.md` (Spielregeln) und `GEMINI.md`
- `docs/decisions/2026-11-12-architektur.md`, Abschnitt "Reihenfolge für Phase 2b" und die Entscheidungen zum LiveTrack-Link
- `supabase/migrations/20261112010000_telemetry.sql`: Diese Felder will der Poller füllen (`recorded_at`, `lat`, `lng`, `km`, `hr`, `cadence`, `altitude`)

## Der Link ist ein Geheimnis
Der Link zeigt Dimas echte Position, beim Trainingslauf also auch, wo er wohnt. Deshalb gilt:
- Dima legt den Link in deinem Ordner in `.cache/livetrack/link.txt` ab. `.cache/` ist in `.gitignore`, die Datei landet nie in einem Commit.
- Der Link, die Session-ID, Tokens, Namen und E-Mail-Adressen aus den Antworten stehen nirgends im Repo: nicht im Bericht, nicht in Commit-Nachrichten, nicht in Dateinamen. Im Bericht schreibst du `<session>` statt der ID.
- Koordinaten stehen nicht im Bericht. Wo du ein Beispiel brauchst, schreib `<lat>` und `<lng>`.
- Rohdaten bleiben in `.cache/livetrack/`. Fixtures für Tests wählt Claude später selbst daraus aus.
- Den Link nirgends hochladen oder in einen Dienst außer `livetrack.garmin.com` eingeben.

## Vor dem Lauf (Dima)
1. Mac am Netzteil, Ruhezustand aus (zum Beispiel `caffeinate -dimsu` in einem Terminal laufen lassen).
2. Auf der Uhr die Aktivität starten, LiveTrack teilen, den Link in `.cache/livetrack/link.txt` in Geminis Ordner speichern.
3. Gemini mit diesem Paket starten, erst dann loslaufen.
4. Während des Laufs notieren: Startzeit, jede Pause mit Uhrzeit und Dauer, Ende, Distanz laut Uhr am Ende. Lief das Handy mit? Gab es Stellen ohne Netz (Tunnel, Unterführung)?
5. Nach dem Lauf diese Notizen unter "Rückfragen" eintragen oder Gemini sagen.

## Auftrag
1. **Seite ansehen (gleich nach dem Start, höchstens 15 Minuten).** Den Link im Browser öffnen, keine Anmeldung, nichts anklicken außer Cookie-Banner ablehnen. Die Netzwerkanfragen der Seite mitschneiden und festhalten:
   - Welche Anfragen holen die Trackdaten (Pfad mit `<session>` statt ID, Methode)?
   - Wie oft fragt die Seite neu? Abstand zwischen zwei Abrufen in Sekunden.
   - Braucht die Anfrage Cookies, besondere Header oder ein Token aus einer anderen Anfrage?
   - Liefert der erste Abruf den ganzen bisherigen Lauf oder nur die letzten Punkte? Gibt es einen Parameter wie "seit"?
   - Zwei oder drei vollständige Antworten als Datei nach `.cache/livetrack/raw/` speichern.

   **Stopp-Regel:** Verlangt die Seite eine Anmeldung, zeigt sie ein CAPTCHA oder kommt kein Track: anhalten, unter "Rückfragen" beschreiben, was du siehst, Dima Bescheid geben. Nichts umgehen.
2. **Mitschreiben bis zum Ende.** Ein kleines Node-Skript nur in `.cache/livetrack/probe.mjs`, ohne neue Abhängigkeiten (eingebautes `fetch`). Es liest den Link aus `link.txt`, ruft genau die Anfrage aus Schritt 1 auf und speichert jede Antwort mit der lokalen Empfangszeit als eigene Datei in `.cache/livetrack/raw/`.
   - Takt: so oft wie die Seite selbst, aber nie öfter als alle 15 Sekunden.
   - Header nur so viel wie nötig. Klappt der Abruf aus Node nicht, obwohl er im Browser klappt: notieren, was fehlt, und mit dem Browser weitermessen (Seite offen lassen, Antworten aus dem Mitschnitt sichern).
   - Laufen lassen bis 15 Minuten nach dem Ende der Aktivität. Bei Fehlern (Status, Zeitüberschreitung) weitermachen und den Fehler mit Uhrzeit loggen.
   - Läuft der Mac in den Ruhezustand, fehlen Daten. Dima soll das vorher verhindern, du notierst Lücken in deiner Aufzeichnung.
3. **Nach dem Ende.** Den Link einmal direkt nach dem Ende, einmal nach etwa 1 Stunde und, falls du dann noch läufst, am nächsten Tag abrufen. Was liefert er jeweils (alles, nichts, Fehlerstatus)?
4. **Auswerten.** Aus den Rohdaten ein Auswertungsskript nur in `.cache/livetrack/`. Ergebnisse in den Bericht:
   - **Felder:** Tabelle aller Felder eines Trackpunkts mit Name, Typ, Einheit, Beispielwert (Koordinaten als `<lat>`/`<lng>`) und welches Feld von `telemetry` es füllen könnte. Fehlt etwas (Puls, Kadenz, Höhe, Distanz), ausdrücklich nennen.
   - **Zeit:** Format der Zeitstempel, Zeitzone, Genauigkeit (Sekunden, Millisekunden).
   - **Takt:** Abstand zwischen aufeinanderfolgenden Trackpunkten laut Zeitstempel: Median, 90. Perzentil, Maximum, Anzahl Punkte.
   - **Verzögerung:** Empfangszeit minus Zeitstempel des neuesten Punkts in jeder Antwort: Median, 90. Perzentil, Maximum.
   - **Lücken:** jede Lücke über 60 Sekunden mit Uhrzeit und Dauer, abgeglichen mit Dimas Notizen (Pause, kein Netz, Mac schlief).
   - **Distanz:** Gibt es ein Distanzfeld? Wert am Ende gegen die Distanz laut Uhr.
   - **Status:** Gibt es Felder für "läuft", "pausiert", "beendet"? Wie sieht man in der Antwort, dass die Aktivität vorbei ist?
   - **Abruf ohne Browser:** geht, geht mit diesen Headern, oder geht nicht.
   - **Lebensdauer:** Ergebnis aus Schritt 3.
5. Unter "Ergebnis" in diesem Paket die Kurzfassung und eine Liste "Offene Fragen", ohne Lösungsvorschläge.

## Erlaubte Dateien
- `docs/decisions/<datum>-livetrack-messung.md` (neu, Datum des Lauftags, Format `2026-12-03`)
- `docs/tasks/037-gemini-livetrack-messung.md`: Status, Rückfragen, Ergebnis
- Alles unter `.cache/livetrack/` (wird nicht committet)

## Prüfpunkt
- Der Bericht beantwortet jeden Punkt aus Schritt 4 mit Zahlen, oder es steht dort, warum es keine gibt
- `git grep -n "livetrack.garmin.com/session"` und eine Suche nach der echten Session-ID finden nichts in deinen Commits
- Im Bericht stehen keine Koordinaten (Suche nach Zahlen mit mehr als drei Nachkommastellen bringt nichts, was eine Position ist)
- `git status` vor dem letzten Commit zeigt nur die erlaubten Dateien
- Was du nicht prüfen konntest, steht ausdrücklich als "nicht geprüft" im Bericht

## Nicht Teil des Pakets
Poller, Parser, Edge Function, Änderungen an `src/`, `supabase/`, `scripts/` oder `tests/`, Fixtures ins Repo, Abrufe aus der Cloud oder von einem anderen Rechner, Schwelle für "geschätzt" festlegen (entscheidet Claude aus deinen Zahlen), Fragen zu den Nutzungsbedingungen von Garmin (klärt Dima).

## Rückfragen

## Ergebnis

## Review
