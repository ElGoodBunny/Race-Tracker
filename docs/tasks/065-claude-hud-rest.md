# 065 HUD vervollständigen
Besitzer: claude
Status: erledigt
Branch: claude/065-hud-rest-d7d0b0 (von `phase-2`)
Roadmap: Phase 2, Schritt 12, Unterpunkt "Wetter, Live-Indikator, Avatar, Startzeit und letzter offizieller Split"

## Worum es geht
Das Wetter im HUD ist da (Pakete 030, 031), Telemetrie live seit 048, Checkpoints in 3D seit 058. Es fehlen aus `docs/VISION.md` Abschnitt 4 noch Startzeit, letzter offizieller Split, Live-Indikator und Avatar. Vorbild ist das Panel in `frame-05.jpg` ("BIB · BLOCK · Uhrzeit", "Official split KM 35 · 3:00:57", grüner Punkt "Live" oben).

## Auftrag
1. Reines Modul `src/lib/live/hud.ts` mit Vitest-Tests zuerst: welche Startzeit (tatsächlich aus `actual_start`, sonst geplant), welcher Split (neuester mit `src = 'official'` und Netto-Zeit), Live ja oder nein (nur gemessen, Rennen läuft, nicht im Replay oder in der Demo). Texte dazu.
2. Startzeit in der Zeile unter dem Namen im Panel, Uhrzeit in Ortszeit des Rennens (`timezone` aus der Rennendatei).
3. Zeile "Offizieller Split" in den Werten des Panels, nur wenn es einen gibt.
4. Live-Punkt in der Karte "Rennzeit" der oberen Leiste. Pulsiert langsam nur über opacity, eine Easing-Kurve, ohne Puls bei `prefers-reduced-motion`.
5. Avatar nur mit echter Quelle (Datei im Repo oder Feld in Supabase), sonst nicht bauen und unter Rückfragen.
6. Mobil im Bottom Sheet dieselben Angaben. Zahlen in Geist Mono.
7. `npm run check`, `npm test`, `npm run e2e`, Sichtprüfung hell und dunkel, Desktop und Handy, Live-Fall über `__live.telemetry(...)`, Screenshots in `docs/decisions/2026-12-02-hud-rest/`.

## Erlaubte Dateien
`docs/tasks/065-claude-hud-rest.md` (neu), `src/lib/live/hud.ts` (neu), `tests/hud.test.ts` (neu), `src/components/LiveStage.astro`, `src/components/live-stage.ts`, `src/pages/[race].astro` und `src/pages/dev/live.astro` (nur Zeitzone an die Bühne geben), `e2e/hud.e2e.ts` (neu), `docs/decisions/2026-12-02-hud-rest/` (neu)

## Prüfpunkt
- Test: ohne `actual_start` die geplante Zeit aus der Zeile, sonst aus der Rennendatei, mit `actual_start` die tatsächliche. Uhrzeit in der Zeitzone des Rennens
- Test: nur offizielle Checkpoints mit Netto-Zeit zählen, Sichtungen nicht, ohne offiziellen keine Zeile
- Test: Live nur bei laufendem Rennen und Qualität "gemessen", nicht im Replay, nicht nach dem Ziel, nicht bei "geschätzt"
- e2e: im Live-Fall mit gefälschten Zeilen Punkt sichtbar, Split und Startzeit im Panel, ohne Live kein Punkt
- Sichtprüfung gegen `frame-01.jpg` und `frame-05.jpg`, hell und dunkel, Desktop und Handy

## Nicht Teil des Pakets
Avatar ohne Quelle, Avatare der Freunde am Spot, Änderungen an `src/lib/live/telemetry.ts`, `supabase.ts`, Migrationen, Roadmap.

## Rückfragen
- Avatar: keine echte Quelle gefunden. Gesucht in `src/`, `public/`, `supabase/` (Migrationen, Spalten von `races`), `src/content/races/*.json` und `src/content.config.ts` nach avatar, portrait, photo, foto. Nur `legacy/hamburg-2026.html` kennt `avatarUrl`, und zwar für Profile auf der Pinnwand, nicht für den Läufer. Nicht gebaut. Für einen Avatar braucht es eine Entscheidung: Bilddatei pro Rennen im Repo (z. B. `public/data/<slug>/avatar.webp`, DSGVO: nur mit Dimas Einverständnis) oder eine Spalte `avatar_url` an `races` mit RLS-Fall. Lesart offen: Foto oder gezeichnete Figur wie im Video

## Ergebnis
Erledigt:
- `src/lib/live/hud.ts`: reines Modul. `startText` (tatsächlicher Start, sonst "geplanter Start" aus der Race-Zeile oder der Rennendatei, Uhrzeit in der Zeitzone des Rennens), `headLine` (Startnummer, Block, Start), `lastOfficialSplit` und `splitText` ("km 15 · 1:14:00"), `liveDot`
- Panel: Zeile unter dem Namen jetzt "Startnummer 4127, Block 3, Start 15:42", Zahlen in Geist Mono. Neue Wertezeile "Offizieller Split", nur wenn es einen gibt und nur live (in Replay und Demo stünde er neben fremden km). Auf dem Handy im offenen Sheet
- Obere Leiste: "● Live" in der Karte "Rennzeit", pulsiert langsam über opacity, ohne Puls bei `prefers-reduced-motion`. Nur live nach dem Start, vor dem Ziel und bei "gemessen"; nie im Replay oder in der Demo
- Zeitzone kommt über `LiveRace.timezone` aus der Rennendatei, gesetzt in `[race].astro` und `dev/live.astro`
- Avatar: nicht gebaut, keine Quelle (siehe Rückfragen)
- Begründungen und Screenshots: `docs/decisions/2026-12-02-hud-rest/`

Annahmen und Lesarten:
- "Neuester offizieller Split" = am weitesten auf der Strecke, nicht zuletzt eingetragen. Gleicher km: die neuere Zeile gewinnt
- Startzeit live aus `live.startMs` (setzt auch `__live.telemetry`), geplant aus `planned_start` der Zeile, sonst Rennendatei, wie `raceInputs`
- Läuft das Rennen, aber die Daten sind geschätzt: kein Live-Punkt
- Vor dem Start und im Replay steht "geplanter Start", damit Plan und Messung nicht gleich aussehen. Auch im Replay eines fertigen Rennens ohne Supabase (Hamburg), dort liest es sich etwas schief, ist aber nicht falsch
- Mit Startnummer und Block bricht die Zeile vor dem Start auf dem Handy um, das zugeklappte Sheet wird 18 px höher, der Läufer bleibt frei

Geprüft:
- `npm run check`: 0 Fehler, 0 Warnungen
- `npm test`: 49 Dateien, 598 Tests grün (11 neu in `tests/hud.test.ts`, zuerst rot)
- `npm run e2e`: 22 grün, neu `e2e/hud.e2e.ts` (Replay ohne Punkt und mit geplantem Start in Madrider Zeit, Split in der Demo versteckt, live mit Punkt, Startzeit und Split, reduzierte Bewegung ohne Animation, geschätzt und nach dem Ziel ohne Punkt, Zeile weg ohne Split)
- Ein voller e2e-Lauf hatte 5 Fehler, während Nachbar-Sessions parallel ihre e2e-Läufe auf Port 4331 starteten (Port wechselte zwischen den Läufen). Der Lauf danach allein: 22 von 22 grün. Welche 5 es waren, zeigt die Ausgabe nicht mehr; als Konkurrenz um Port und GPU vermutet, nicht bewiesen
- Sichtprüfung `/barcelona-2027` mit den Hooks, mit Wetterkarte wie am Renntag: hell und dunkel, Desktop 1200 px und Handy 375 px, Sheet offen und zu, live und Grundzustand. Gegen `frame-01.jpg` und `frame-05.jpg`: Live-Angabe oben, Startzeit hinter Startnummer und Block, offizieller Split als letzte Wertezeile. Kein waagrechtes Scrollen. Zwei Korrekturen nach der Sichtprüfung: Puls-Tief 0,3 auf 0,4 (Punkt im Dunkelmodus zu matt) und "Rennzeit ● Live" auf dem Handy ohne Umbruch (sonst Leiste 16 px höher). Messung obere Leiste Handy: 98 px mit und ohne Live
- Schon vorher da, nicht aus diesem Paket: auf dem Handy brechen bei drei Karten "Ø 152, max 156" und "Ziel etwa 3:24:50" um, die Temperatur stößt an den Kartenrand

Offen:
- Avatar (Rückfrage)
- Mit echtem Supabase nicht geprüft, nur über die Hooks
- Roadmap-Haken macht der Lead

## Review
Claude, 02.12.: abgenommen. Avatar offen, Entscheidung Dima (Foto im Repo oder Spalte avatar_url).
