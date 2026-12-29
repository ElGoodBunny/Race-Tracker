# 073 Connect-IQ-Datenfeld, Uhr als Quelle mit Puls
Besitzer: claude
Status: erledigt
Branch: claude/073-connectiq-datenfeld (von `claude/072-handy-quelle`, nutzt dessen Filter in `supabase/functions/_shared/phone.ts`)
Roadmap: Phase 2b, Uhr als Quelle

## Worum es geht
LiveTrack lässt sich von außen nicht abrufen (`docs/decisions/2026-12-03-livetrack-messung.md`). Puls soll aber live auf die Seite. Ein Datenfeld auf Dimas Forerunner 970 schickt Position, Puls, Kadenz und Höhe über die Connect-App auf dem iPhone an eine eigene Edge Function, die nach `telemetry` schreibt (`source = 'connectiq'`). Die Rangfolge im Client kennt `connectiq` schon (Paket 072).

## Auftrag
1. **Parser** `supabase/functions/_shared/connectiq.ts`: Body `{ "points": [{ "t", "lat", "lng", "q", "hr", "cad", "alt" }] }`, `t` in Unix-Sekunden. Kaputte Punkte einzeln verwerfen. Puls, Kadenz und Höhe außerhalb der Tabellenprüfungen werden `null`. GPS-Qualität ab 3 ("usable") gilt als genau, schlechtere fallen wie ungenaue Handy-Punkte raus.
2. **Edge Function** `supabase/functions/connectiq/index.ts` wie `phone/`: Secret `CONNECTIQ_TOKEN` (eigenes, nicht `PHONE_TOKEN`), Bearer, Vergleich in konstanter Zeit, `?race=<slug>`, `keepPublic` und `thin` aus `phone.ts`, Upsert mit `ignoreDuplicates`. Antwort JSON `{ "result": "ok", "in": n, "stored": m }`. Log nur Zahlen: Punkte, Alter des neuesten Punkts, wie viele mit Puls und guter Position, gespeichert. Nie Koordinaten oder Token loggen.
3. **Datenfeld** in `watch/`: nur bei laufendem Timer alle 5 s ein Punkt, höchstens alle 15 s eine Anfrage, nie zwei gleichzeitig. Fehlgeschlagene Punkte zurück in den Puffer, Puffer höchstens 90 Punkte, je Anfrage höchstens 30. 400, 401, 404 und 413 verwerfen den Batch, alles andere (auch 408, 429, 5xx, kein Bluetooth) wird später nochmal geschickt. Wirft der Aufruf oder kommt nach 90 s keine Antwort, gehen die Punkte zurück in den Puffer, späte Antworten werden über `:context` erkannt und ignoriert. Berechtigungen `Communications`, `Positioning` (sonst ist die Position immer leer) und `Background` (laut Berechtigungstabelle der Doku für `Communications` in Datenfeldern, widerspricht der Seite zu `Communications`). Anzeige `<ok>/<Versuche>` oder `E<Code> <wartend>`. URL und Token in `watch/secrets/Config.mc`, nicht in git.

## Erlaubte Dateien
`docs/tasks/073-claude-connectiq-datenfeld.md` (neu), `supabase/functions/_shared/connectiq.ts` (neu), `supabase/functions/connectiq/index.ts` (neu), `tests/connectiq-ingest.test.ts` (neu), alles unter `watch/` (neu, ohne `watch/secrets/Config.mc` und `watch/bin/`), `.gitignore`, `docs/decisions/2026-12-03-livetrack-messung.md` (neu), `docs/ROADMAP.md` (Phase 2b), `AGENTS.md` (Paketliste)

## Was nur Dima kann
1. Connect IQ SDK Manager von developer.garmin.com installieren, mit Garmin-Konto anmelden, Lizenz annehmen, aktuelles SDK und das Gerät "Forerunner 970" laden.
2. Entwicklerschlüssel erzeugen, außerhalb des Repos ablegen (zum Beispiel `~/.garmin/developer_key.der`).
3. Token erzeugen und als Secret setzen, in deinem eigenen Terminal: `openssl rand -hex 32`, dann `supabase secrets set CONNECTIQ_TOKEN=<token>`. Denselben Token in `watch/secrets/Config.mc` eintragen.
4. Prüfen, wie die Uhr am Mac erscheint. Neuere Forerunner zeigen sich womöglich nicht im Finder (MTP statt USB-Laufwerk). Dann braucht es zum Kopieren ein Werkzeug wie OpenMTP oder Garmin Express.
5. Entscheiden, ob Overland als Ersatz für die Position bleibt.

## Testlauf (spätestens Do 10.12.)
Ein normaler Trainingslauf mit dem Datenfeld im Laufprofil, iPhone gesperrt in der Tasche, Connect-App nicht beendet. `?race=barcelona-2027` bleibt: Abseits der Strecke speichert die Function absichtlich nichts, die Zahlen im Log zeigen trotzdem, ob der Weg trägt. Keine Trainingsstrecke als Testrennen anlegen, `telemetry` ist öffentlich.

**Bestanden, wenn**
- Anfragen kommen an, Median des Abstands zwischen zwei Anfragen im Log höchstens 30 s
- höchstens 10 % der Versuche fehlgeschlagen (Anzeige `<ok>/<Versuche>` am Ende, Foto davon)
- Alter des neuesten Punkts bei Ankunft im Median höchstens 30 s
- in mindestens 90 % der Anfragen haben alle Punkte Puls (`hr` im Log gleich `in`)
- mindestens 10 Minuten am Stück mit gesperrtem iPhone ohne Fehler
- Akku Uhr und iPhone vor und nach dem Lauf notiert, Verbrauch nicht spürbar höher als bei einem Lauf mit LiveTrack allein
- Kadenz laut Log gegen Garmin Connect verglichen: Schritte pro Minute oder halber Wert

## Prüfpunkt
- `npm test`, `npm run check` grün
- Function per `deno check` geprüft, sobald Deno da ist. **Nicht deployen** vor dem Review, dann per Connector
- Datenfeld mit `monkeyc` für `fr970` gebaut und im Simulator gegen die lokale oder deployte Function gesendet
- `git grep` findet keinen Token und keine Koordinaten außer den Testdaten

## Nicht Teil des Pakets
Anzeige des Pulses auf der Seite (liest `hr` schon, Paket 048), Änderungen an `phone.ts`, Migrationen, Veröffentlichung im Connect IQ Store, LiveTrack-Poller.

## Rückfragen
- Dima, bis spätestens Mo 07.12.: Punkte 1 bis 4 aus "Was nur Dima kann". Ohne SDK lässt sich das Datenfeld nicht bauen.
- Dima: OK zum Deploy der Function `connectiq` ins Projekt `race-tracker`? Sie baut auf Paket 072 auf, das noch im Review ist.
- Dima: Bleibt Overland als Ersatz (Punkt 5)? Antwort 29.12.: nein, die Uhr allein reicht.
- Paket 037 (Gemini) ist durch die Messung vom 03.12. erledigt und kann geschlossen werden.

## Ergebnis
Stand 03.12., Commit auf `claude/073-connectiq-datenfeld`.

**Erledigt**
- Parser `supabase/functions/_shared/connectiq.ts` mit 9 Tests in `tests/connectiq-ingest.test.ts`, `npm test` (655) und `npm run check` grün.
- Function `supabase/functions/connectiq/index.ts`, loggt nur Zahlen, dazu die Zähler der Uhr (`watch <ok>/<Versuche>`).
- Datenfeld in `watch/` nach der Doku von `Communications` (Fehlercodes, `:headers`, JSON-Antwort) und `Activity.Info`.
- `barcelona-2027` existiert in `races`. Das Rennfenster des Replay-Tests vom 02.12. ist geschlossen, beim Testlauf wird also nichts gespeichert, nur geloggt.

**Review 03.12. (code-reviewer)**
- Kritisch behoben: Berechtigung `Positioning` fehlte, das Feld hätte nie eine Position gesendet. Schreibweise in der Doku "Manifest and Permissions" nachgesehen.
- Behoben: Absturz von `makeWebRequest` oder ausbleibende Antwort blockierte das Senden für den Rest des Laufs. 408 und 429 werden jetzt nochmal geschickt.
- Tests ergänzt: ohne GPS-Qualität, Zeit nicht positiv, Höhe, Runden, Zahlen als Text, genau `MAX_BATCH`.
- Offen: `connectiq/index.ts` importiert `../phone/routes.ts`. Beim Deploy per Connector muss die Datei mitgeschickt werden. Für die Function selbst gibt es keine Tests, nur für das Modul.

**Nicht geprüft**
- Datenfeld nie kompiliert (kein SDK), nie im Simulator gelaufen.
- Function ohne `deno check` (kein Deno), nicht deployt.
- Ob die Uhr am Mac als Laufwerk erscheint.

**Vor dem Testlauf**
1. Im Simulator gegen die deployte Function senden.
2. Zwei Minuten draußen mit GPS-Empfang testen. Drinnen gibt es keine Position, das Feld bleibt dann auf "bereit".
3. Logs der Function am Abend nach dem Lauf sichern, sie werden nicht lange aufbewahrt.

**Nachtrag 22.12.**
- Der Branch lag nur auf Dimas Mac. Inhalt auf `claude/project-thread-rct2wq` übernommen und `phase-2` hineingeholt, einziger Konflikt war die Paketliste in `AGENTS.md`.
- Der Testlauf vom 10.12. ist nirgends vermerkt, der Punkt bleibt offen.
- Erster Build auf Dimas Mac: SDK 9.3.1, `fr970` mit API-Level 6.0.3. Ein Fehler, `onResponse` brauchte Typen für `makeWebRequest`. Danach `BUILD SUCCESSFUL`, 16,5 kB ohne Debug-Infos bei 128 kB Limit für Datenfelder.
- Berechtigung `Background` entfernt: Der Compiler lud damit das ganze Feld als Hintergrundprozess, ein Probe-Build ohne sie läuft durch. Im Simulator klappt das Senden ohne sie.
- `actual_start` von Barcelona ist zurückgesetzt (Dima, 22.12.), Dimas Login auf der Vorschau geht.
- Function `connectiq` in Supabase deployt, ohne JWT-Prüfung, mit eigenem Token. `deno check` ohne Fehler. Die deployte `phone/routes.ts` enthält nur die Strecke von Barcelona.
- Simulator gegen die deployte Function, simulierte Daten: 10 Anfragen im Abstand von 15 s, alle 200, neuester Punkt 1 bis 2 s alt, alle Punkte mit Puls. `fix` zählt erst ab GPS-Güte "Usable", bei "Poor" bleibt es bei 0. Gespeichert wurde wie gewollt nichts.
- **Absturz gefunden und behoben:** Ohne Verbindung zum Handy ruft `makeWebRequest` den Callback sofort und ohne `context` auf, das Feld brach mit "Not Enough Arguments" ab. Die Nummer der Anfrage merkt sich jetzt `LiveRequest`.
- Nachgeprüft mit derselben Trennung, gut 9 Minuten lang: Anzeige `E-104 90`, Speicher mit vollem Puffer 49,1 von 124,4 kB. Nach dem Verbinden kamen die 90 Punkte in drei Anfragen nach, nach rund einer Minute war der neueste Punkt wieder 0 s alt.
- Für den Testlauf: Die Anzeige `<ok>/<Versuche>` zählt auch Versuche ohne Handy (hier 8/46), obwohl die gepufferten Punkte ankommen. Die Grenze von 10 % Fehlversuchen passt also nur, solange das Handy in Reichweite ist.

**Nachtrag 23.12., erster Versuch mit der echten Uhr**
- Datenfeld per OpenMTP nach `GARMIN/Apps` kopiert, im Profil "Laufen". Gesendet während einer Autofahrt, iPhone mit Garmin Connect im Hintergrund.
- Protokoll über 9 Minuten: 37 Anfragen, alle angekommen, Zähler der Uhr zuletzt 36/37 (die laufende zählt erst danach). Abstand höchstens 15,4 s, neuester Punkt 1 bis 5 s alt, alle Punkte mit Puls und `fix`. Gespeichert wurde wie gewollt nichts. Ohne Berechtigung `Background` sendet also auch die echte Uhr.
- Zweiter Versuch am selben Tag, knapp 15 Minuten zu Fuß, iPhone durchgehend gesperrt (Dima): 60 Versuche, 58 angekommen, beide Fehlversuche 15 s später nachgeholt. Abstand im Median 15 s, höchstens 30 s, neuester Punkt meist höchstens 1 s alt. 176 Punkte, alle mit Puls, 169 mit `fix`, die sieben ohne kurz vor Schluss. Längste Strecke ohne Fehlversuch gut 8 Minuten.
- Die Kadenz fehlte im Log, der Vergleich mit Garmin Connect ging so nicht. `batchStats` liefert jetzt den Median als `cad`. Mit Dimas Ja am 23.12. deployt (Version 7), Stand `phase-2` plus dieser Branch, nur mit der Strecke von Barcelona. `connectiq` lädt `supabase-js` jetzt in fester Version, sonst wäre `tests/edge-functions.test.ts` nach dem Merge rot.
- Offen bleibt der Trainingslauf nach den Kriterien oben: Akku, Kadenz gegen Garmin Connect, 10 Minuten am Stück ohne Fehlversuch.

**Nachtrag 29.12., Trainingslauf**
Log der Function (Version 7) von 11:13:57 bis 12:17:16 Uhr, dazu Dimas Foto der Uhr mit 237/247. Zahlen je Kriterium:
- Abstand zwischen zwei Anfragen im Median 15 s, erlaubt sind 30 s. Nach einem Fehlversuch 30 s. Dreimal 41 bis 53 s ohne Fehlversuch: Der erste Punkt danach hat Kadenz 0, da stand die Zeit (das Feld sammelt nur bei laufendem Timer). Das passt zur Laufzeit: 721 Punkte alle 5 s sind gut 60 Minuten, die Uhr zeigte 59:53 (Dima). Verloren ging also nichts.
- 238 von 248 Versuchen angekommen, 4 % fehlgeschlagen, erlaubt sind 10 %. Nach jedem der zehn Fehlversuche kamen die Punkte mit der nächsten Anfrage nach.
- Neuester Punkt bei Ankunft im Median 5 s alt, höchstens 12 s, erlaubt sind 30 s im Median.
- Alle 721 Punkte mit Puls, 719 mit `fix`, die zwei ohne nach dem Lauf in einem Gebäude.
- Längste Strecke ohne Fehlversuch knapp 23 Minuten (11:22:11 bis 11:44:55), verlangt sind 10. Das iPhone war den ganzen Lauf über gesperrt (Dima).
- Kadenz im Median 164, also Schritte pro Minute und nicht der halbe Wert. So erwartet es auch `src/lib/view3d/actors.ts`. Mit Garmin Connect nicht verglichen, der halbe Wert läge bei etwa 82.
- Akku laut Dima: Uhr von 95 auf 93 %, iPhone 17 Pro Max vorher und nachher 80 %. Für vier Stunden wären das grob 8 % bei der Uhr, hochgerechnet aus nur zwei Prozentpunkten.
- Gespeichert wurde wie gewollt nichts, `actual_start` ist weiter leer.

**Verzögerung und Schwelle bleiben bei 30 s und 60 s** (`LIVE_DELAY_S`, `LIVE_STALE_S` in `src/lib/live/telemetry.ts`). Kurz vor der nächsten Anfrage ist der neueste Punkt etwa 20 s alt, die Ansicht läuft also zwischen echten Punkten. Nach einem Fehlversuch sind es etwa 35 s, dann schreibt sie rund 5 s fort und bleibt "gemessen". "Geschätzt" käme erst nach 90 s ohne Punkt, das gab es im ganzen Lauf nicht.

## Review
