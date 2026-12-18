# 052 Replay-Schreiber: Aufzeichnung in Echtzeit nach `telemetry`
Besitzer: claude
Status: erledigt
Branch: claude/052-replay-schreiber-e9eb86 (von `phase-2`)
Roadmap: Phase 2b, Generalprobe mit Abbruch ("Ohne Lauf testen", `docs/decisions/2026-11-12-architektur.md`, Abschnitt 5)

## Worum es geht
Die Live-Kette (Zeilen in `public.telemetry`, Realtime, `rowsToPoints`, Live-Quelle, HUD) lässt sich bisher nur mit Testzeilen von Hand prüfen. Ein Skript soll eine Aufzeichnung so schreiben, wie es später der Poller tut: Takt für Takt, mit `source = 'replay'`, mit Ausfall auf Wunsch. Dann lässt sich die ganze Kette samt Abbruch proben, ohne dass Dima läuft.

## Auftrag
1. Reines Modul mit Vitest-Tests: aus Aufzeichnung, Zielstrecke und Optionen einen Plan aus Takten mit Zeilen machen.
2. `scripts/replay-to-telemetry.ts`: Optionen Rennen, Aufzeichnung, Startzeit (Standard jetzt), Beschleunigung, Takt (Standard 5 s), Ausfall von a bis b mit oder ohne Nachlieferung, `--dry-run`, `--set-start`, `--cleanup`.
3. Upsert auf `(race_slug, source, recorded_at)`. Rohwerte wie ein Poller: `lat`, `lng`, `hr`, `cadence`, `altitude`, `distance_m`, `km` bleibt leer.
4. Zugang nur über `SUPABASE_URL` und `SUPABASE_SERVICE_ROLE_KEY` aus der Umgebung. Ohne Key Abbruch mit klarem Text. Der Key wird nie ausgegeben.
5. Nicht gegen das echte Projekt ausführen, nur `--dry-run` und Tests. Befehl für die Generalprobe ins Ergebnis.

## Erlaubte Dateien
`docs/tasks/052-claude-replay-schreiber.md` (neu), `scripts/lib/replay-telemetry.ts` (neu), `scripts/replay-to-telemetry.ts` (neu), `tests/replay-telemetry.test.ts` (neu)

## Prüfpunkt
- Test: Rundweg über `rowsToPoints` mit der Barcelona-Strecke bei 1×, 10× und 60×. km steigt und passt zur Aufzeichnung
- Test: Zeilen erfüllen die Checks der Tabelle (`hr` 30 bis 240, `cadence` 0 bis 260, `km` leer)
- Test: Ausfall ohne Nachlieferung lässt die Zeilen weg, mit Nachlieferung kommen sie gesammelt im ersten Takt danach
- Test: Gleicher Start ergibt dieselben Schlüssel, ein doppelter Lauf schreibt also nichts doppelt
- `--dry-run` für Barcelona läuft ohne Key

## Nicht Teil des Pakets
Poller, Edge Function, Ausführen gegen das echte Projekt, `races.finished_at` setzen, Eintrag in `package.json`.

## Rückfragen
- **km ab 10×** (an den Lead): Rohwerte ohne km lassen sich nur bei 1× proben, weil `projectOnCourse` den Läufer bei 8 m/s kappt. Das Skript schreibt deshalb ab `--speed` über 1 auch `km`, die Generalprobe bei 10× prüft die Projektion also nicht. Alternative: die Kappung in `src/lib/replay.ts` an die Beschleunigung koppeln (eigenes Paket, Kernmodul). So lassen oder ändern?

## Ergebnis
Erledigt:
- `scripts/lib/replay-telemetry.ts`: reines Modul. `parseRecording` liest `replay.json`, `replayRows` macht daraus Zeilen, `planTicks` verteilt sie auf Takte, `parseOutage` liest `a-b`
- `scripts/replay-to-telemetry.ts`: dünnes Skript drumherum (Optionen, Umgebung, Warten, Supabase). Upsert auf `race_slug,source,recorded_at`. Schlägt ein Schreiben fehl, kommen die Zeilen mit dem nächsten Takt wieder, wie beim Poller
- `tests/replay-telemetry.test.ts`: 18 Tests, davon zwei Proben der Rennseite bei 10× (Takte über die Wandzeit, `createLiveSource` mit `LIVE_STALE_S` und `liveTime`)
- Ohne `SUPABASE_URL` und `SUPABASE_SERVICE_ROLE_KEY` bricht das Skript vor allem anderen ab, nur `--dry-run` läuft ohne. Der Key wird nirgends ausgegeben, Fehler zeigen nur `error.message`. Client ohne Session und ohne Token-Erneuerung

Annahmen und Lesarten:
- **Takt und Ausfall in Wandzeit** seit dem Start, nicht in Sekunden der Aufzeichnung. So verhält sich ein Poller: alle `--tick` Sekunden schreibt er, was fällig ist, im Ausfall gar nichts. Die andere Lesart (Ausfall in Rennzeit der Aufzeichnung) unterscheidet sich nur bei `--speed` über 1
- **Beschleunigung staucht die Zeit**: `recorded_at = Start + t / speed`. Der Client sieht also einen 10-mal schnelleren Läufer in echter Zeit
- **Barcelona hat keine Aufzeichnung**, nur Hamburg (Halbmarathon, 21,1 km in 6429 s). Für ein anderes Rennen kommt die Position aus dem km der Aufzeichnung auf der Zielstrecke (`latLngAt`), damit der Läufer auf der Strecke bleibt. Gleiches Rennen: Originalkoordinaten. Höhe bleibt die aus Hamburg, auch in Barcelona. Punkte hinter dem Ziel der Zielstrecke fallen weg
- **`distance_m`** = km der Aufzeichnung mal 1000. Die echte Uhr misst anders, die Aufzeichnung hat keine eigene Distanz
- **`hr` und `cadence`** werden gerundet, Werte außerhalb der Checks der Tabelle werden leer. Kadenz steht in `replay.json` schon in Schritten pro Minute (116 bis 176) und wird nicht verdoppelt
- **`--set-start`** setzt `actual_start` direkt per Service Role. `set_race_times` geht nicht, es prüft Admin oder Crew
- **Doppelter Lauf** ist nur mit derselben Startzeit harmlos. Ohne `--start` nimmt das Skript jetzt, ein zweiter Lauf schreibt dann eine zweite Spur mit derselben Quelle, und `rowsToPoints` mischt beide. Das Skript gibt die Startzeit aus und sagt das. Also `--start` wiederverwenden oder vorher `--cleanup`

Abweichung vom Auftrag:
- **Ab `--speed` über 1 schreibt das Skript auch `km`.** Mit leerem km verliert der Client den Läufer: `projectOnCourse` kappt bei 8 m/s, in gestauchter Zeit läuft der Läufer 33 m/s, und die Projektion hängt am Ende 20 km zurück (Test "loses the runner …"). Mit km in jeder Zeile nimmt `rowsToPoints` ihn direkt. Bei 1× bleibt km leer, dort prüft der Lauf auch die Projektion. Wer bei 10× Rohwerte will, müsste die Kappung in `src/lib/replay.ts` an die Beschleunigung koppeln, das gehört nicht in dieses Paket
- `--cleanup` setzt nur `actual_start` zurück, und nur wenn das Rennen kein Ziel hat und es keine Zeilen aus anderen Quellen gibt. Sonst bliebe der echte Start eines Rennens weg (Hamburg hat ein Ziel und keine Telemetrie). `finished_at` fasst `--cleanup` nie an. Trotzdem: `--cleanup` am Renntag nicht laufen lassen
- `--set-start` setzt `finished_at` auf leer, sonst stünde die Ansicht nach einem früheren Ziel still. Für Barcelona vor dem Rennen harmlos, für ein beendetes Rennen nicht: dort nicht benutzen

Geprüft:
- Vorher `npm test`: 41 Dateien, 501 Tests grün
- `npm run check`: 0 Fehler, 0 Warnungen, 1 Hinweis (nicht in den neuen Dateien)
- `npm test`: 42 Dateien, 519 Tests grün
- Rundweg in den Tests: Zeilen durch `rowsToPoints` mit der Barcelona-Strecke, bei 1× roh und bei 1×, 10×, 60× mit km. Abweichung zum km der Aufzeichnung unter 50 m, km steigt
- Ausfall: ohne Nachlieferung fehlen die Zeilen, mit Nachlieferung kommen sie im ersten Takt danach (300 bis 480 s bei 10×: 437 Zeilen auf einmal). Auch ein Ausfall über das Ende hinaus liefert nach
- Gleicher Start ergibt dieselben Schlüssel
- `--dry-run` des Befehls unten ohne Key: 1500 Zeilen in 118 Takten, Ende nach 645 s, 157 Zeilen im ersten Takt nach dem Ausfall (360 s). Ohne Key und ohne `--dry-run` (auch mit `--cleanup`): Abbruch mit Exit 1 und dem Hinweis auf die Umgebung. `--race ../x` wird abgelehnt
- Nicht gegen Supabase ausgeführt. Upsert, `--set-start` und `--cleanup` sind damit ungeprüft

**Generalprobe** (Barcelona, 10×, 60 s Ausfall mit Nachlieferung, dauert rund 11 Minuten). Mit `--dry-run` statt `--set-start` vorher ansehen. Die Startzeit einmal festlegen und für Wiederholung und Aufräumen behalten:
```
export SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=…   # von Dima, nicht ins Repo
START=$(date -u +%Y-%m-%dT%H:%M:%SZ)
node scripts/replay-to-telemetry.ts --race barcelona-2027 --start "$START" --speed 10 --outage 300-360 --backfill --set-start
node scripts/replay-to-telemetry.ts --race barcelona-2027 --cleanup
```

Wichtig für die Probe: **60 s Ausfall zeigen im HUD nie "geschätzt".** Die Ansicht läuft 30 s hinter der Uhr (`LIVE_DELAY_S`), "geschätzt" kommt erst 60 s (`LIVE_STALE_S`) hinter dem neuesten Punkt, zusammen 90 s Wandzeit. Bei 60 s Ausfall kommen die Zeilen vorher zurück. Zu sehen ist nur: ab etwa 325 s wird der Läufer langsamer (Zieltempo statt 10×), nach der Nachlieferung bei 360 s holt er ohne Sprung auf, ab etwa 420 s stimmt der km wieder. Um den Rückfall zu sehen, den Ausfall auf mindestens 120 s setzen, zum Beispiel `--outage 300-480`: dann "geschätzt" ab etwa 390 s, ab 480 s wieder "gemessen". Beides ist in `tests/replay-telemetry.test.ts` nachgestellt, im Browser nicht geprüft.

Offen:
- Lauf gegen Supabase (braucht den Service-Role-Key von Dima)
- Bei 10× schätzt die Ansicht im Ausfall mit dem Tempo der Zielzeit, also zehnmal langsamer als der Läufer der Probe. Nach der Nachlieferung ist der Abstand deshalb größer als in echt (60 s Ausfall: über 0,5 km bei 360 s). Bei 1× fällt das weg
- Nach dem letzten Punkt setzt das Skript kein Ziel. Die Ansicht schätzt danach weiter, bis jemand `finished_at` setzt oder `--cleanup` läuft

## Review

Generalprobe 02.12. (Lead, Dima am Terminal mit eigenem Secret Key):
- Befehl wie oben mit `--outage 300-480 --backfill --set-start`, Start 15:17:34 UTC, danach `--cleanup`. Supabase danach per REST geprüft: kein Start, 0 Zeilen
- `/barcelona-2027` lokal, HUD alle 2 s aufgezeichnet, 293 Werte: km nie rückwärts. Bis 300 s "gemessen, vor 3 bis 6 s" mit echtem Puls. "geschätzt" ab 386 s, Puls "k. A.". Ab 482 s wieder "gemessen, vor 2 s", ohne Sprung
- Wie vorhergesagt holt die Anzeige nach dem Ausfall bei 10× nur langsam auf (Schätzung mit Zieltempo): am Ende km 20,0 statt 21,1. Bei 1× entfällt das
- Erster Versuch scheiterte mit `fetch failed`: Tippfehler in `SUPABASE_URL` und ein doppelt eingefügter Key. Der Key stand dabei im Chat und wurde von Dima gelöscht und ersetzt
