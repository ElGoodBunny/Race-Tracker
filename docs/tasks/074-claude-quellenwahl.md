# 074 Puls und Splits über einen Quellenwechsel behalten
Besitzer: claude
Status: erledigt
Branch: claude/074-quellenwahl (von `phase-2`)
Roadmap: Phase 2b, Quellenwahl nach dem Ziel (Fund aus dem Review von Paket 072)

## Worum es geht
Die 3D-Ansicht folgt immer genau einer Quelle (`pickNewest`, Paket 072). Die Statistik (Ø und höchster Puls, Pulsverlauf, Splits) bekam dieselben Punkte und verlor bei jedem Wechsel alles davor. Am deutlichsten nach dem Ziel: Die Uhr stoppt, das Handy sendet weiter, bis Dima "Im Ziel" drückt. Wer die Seite danach neu lädt, sah keinen Puls mehr.

## Auftrag
1. Neue Funktion `statsPoints` in `src/lib/live/telemetry.ts`: alle Quellen des Rennens in der Rangfolge `SOURCE_RANK`. Die schwächere Quelle füllt nur Lücken der besseren, die länger sind als `LIVE_DELAY_S + LIVE_STALE_S` (90 s), dieselbe Grenze, ab der die Ansicht die Quelle wechselt.
2. Testdaten (`replay`) mischen sich nie mit dem Rennen. Ist `replay` gewählt, steht es allein.
3. `live-stage.ts` gibt diese Punkte an `createStats`. Ansicht, Überblenden und Telemetrie-Status bleiben unverändert.

## Erlaubte Dateien
`docs/tasks/074-claude-quellenwahl.md` (neu), `src/lib/live/telemetry.ts`, `src/components/live-stage.ts`, `tests/live-telemetry.test.ts`, `docs/decisions/2026-12-02-handy-quelle.md`, `docs/ROADMAP.md`, `AGENTS.md`

## Warum nicht die Quellenwahl selbst ändern
Würde auch die Ansicht die Quellen mischen, läge an jeder Nahtstelle ein Sprung zwischen zwei GPS-Spuren (im Test 40 m). Das Überblenden aus Paket 048 greift nur beim Wechsel der ganzen Punktliste. Die Statistik verträgt die Nahtstelle, sie überspringt Rückschritte.

## Prüfpunkt
- Erst rote Tests: eine Stunde nach dem Ziel geladen, Uhr mitten im Rennen weg, Handy zuerst und Uhr ab km 5
- Füllen erst ab mehr als 90 s Lücke, eine Quelle allein ergibt dieselben Punkte wie die Ansicht, `replay` bleibt draußen
- `npm test`, `npm run check`, `npm run e2e` grün, Sichtprüfung auf `/dev/live` mit Testzeilen

## Ergebnis
Stand 15.12.

- `statsPoints` in `src/lib/live/telemetry.ts`, in `live-stage.ts` an `createStats` gehängt. `pickNewest`, Überblenden und Status unverändert.
- Rot vor dem Fix: Mit den alten Punkten lieferte die Statistik nach dem Ziel und nach dem Ausfall der Uhr keinen Puls. Danach grün, 8 neue Tests.
- `npm test` 655 grün, `npm run check` 0 Fehler, `npm run e2e` 23 grün.
- Im Browser auf `/barcelona-2027` mit Testzeilen (gebauter Stand, 800 × 600, dunkel): eine Stunde nach dem Ziel, Uhr seit 3000 s weg und beide Quellen gleichzeitig, jeweils "Ø 152, max 170".
- Rechenzeit: 7 ms pro neuer Zeile zusätzlich zu 5 ms für die Ansicht (M1 Pro, 4 h mit zwei Quellen alle 5 s). Auf dem Handy mehr, bei der Messung zu Schritt 15 mit ansehen.

**So gewollt**
- Der aktuelle Puls zeigt "k. A.", solange die Ansicht dem Handy folgt. Das Handy misst keinen.
- Liegt das Handy an der Nahtstelle 50 m vor der Uhr, verschieben sich zwei Splits um je etwa 15 s gegeneinander. Die Summe stimmt.

**Nicht geprüft:** echte Daten von Uhr und Handy gleichzeitig (braucht Paket 073 und den Deploy von `phone`), Handybreite und helles Thema (keine Änderung am Aussehen).

## Review
Zweites Review ohne Vorwissen am 15.12.: kein Fehler gefunden. Eine Testlücke (Begrenzung durch `nowMs` am Ende) geschlossen, per Mutation geprüft.
