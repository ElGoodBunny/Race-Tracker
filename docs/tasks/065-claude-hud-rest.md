# 065 HUD vervollständigen
Besitzer: claude
Status: in Arbeit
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

## Review
