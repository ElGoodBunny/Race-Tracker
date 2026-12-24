# 063 Supabase nachladen
Besitzer: claude
Status: review
Branch: claude/063-supabase-nachladen-1813b9 (von `phase-2`)
Roadmap: Phase 2, Schritt 15 (Bundle unter 250 kB gzip)

## Worum es geht
`e2e/bundle.e2e.ts` ist auf `phase-2` rot, wenn mit `.env` gebaut wird: beim ersten Laden 75,9 kB gzip statt höchstens 30 kB, nach 3D 248,6 kB von 250 kB. Der Supabase-Chunk (`dist/_astro/supabase.*.js`, rund 55 kB gzip) kommt sofort mit, weil `src/lib/supabase.ts` `@supabase/supabase-js` statisch importiert und jede Komponente `getSupabase()` beim Start aufruft. Paket 044 hatte 19,3 kB gemessen, vermutlich ohne `.env`.

## Auftrag
1. `@supabase/supabase-js` per dynamischem `import()` laden, nachdem die Seite steht. Alle Komponenten teilen sich einen Lade-Promise, ein Client pro Seite
2. Realtime, Gast-Anmeldung, Turnstile und Magic Link verhalten sich wie vorher
3. Bundle-Wächter neu fassen: Laden ohne Supabase höchstens 30 kB, Supabase als eigener Posten, 3D wie in der Roadmap höchstens 250 kB. Der Test wird rot, wenn Supabase wieder statisch importiert wird (Gegenprobe). Mit und ohne `.env` dasselbe messen oder klar scheitern
4. Klären, warum 044 ohne `.env` 19 kB sah
5. Begründung in `docs/decisions/2026-12-02-bundle-supabase.md`

## Erlaubte Dateien
- `src/lib/supabase.ts` (dort sitzt der statische Import; der Auftrag nannte `src/lib/live/supabase.ts`, das hat nur Typ-Importe)
- `src/lib/live/supabase.ts`, `src/lib/live/page.ts`
- `src/components/*.ts`, Skripte in `src/pages/[race].astro`
- `e2e/bundle.e2e.ts`, neue Tests
- `docs/decisions/2026-12-02-bundle-supabase.md`, diese Datei

## Prüfpunkt
- `npm run check`, `npm test`, `npm run e2e` grün (mit `.env`)
- Gegenprobe: statischer Import macht den Bundle-Wächter rot
- Sichtprüfung `/barcelona-2027` lokal: Pinnwand, Spots, Status laden weiter, keine Layout-Verschiebung
- Messwerte vorher und nachher im Ergebnis

## Nicht Teil des Pakets
- `package.json`, Vite-Konfiguration, andere Abhängigkeiten
- Bundle-Größe der 3D-Ansicht selbst

## Rückfragen
- `src/lib/supabase.ts` stand nicht im Auftrag (dort `src/lib/live/supabase.ts`). Der statische Import sitzt aber in `src/lib/supabase.ts`, deshalb dort umgebaut. Bitte im Review bestätigen
- Erste Messungen mit Platzhaltern (`PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 PUBLIC_SUPABASE_ANON_KEY=x`), weil der Symlink auf `.env` zuerst nicht erlaubt war. Die Baseline damit traf die 75,9 kB des Leads (75,8). Danach mit echter `.env` nachgeprüft, siehe Ergebnis
- `e2e/telemetry-status.e2e.ts` stand nicht im Auftrag. Eine Zeile geändert (siehe Abweichungen), bitte bestätigen
- `npm run e2e` braucht jetzt eine Supabase-URL beim Build. Ohne Schlüssel reichen die Platzhalter oben. Alternative für den Lead: Platzhalter als Vorgabe in `playwright.config.ts` (nicht meine Datei). `.gitlab-ci.yml` führt kein e2e aus, dort bricht nichts

## Ergebnis
**Umbau**
- `src/lib/supabase.ts`: `getSupabase()` wird `loadSupabase()`, ein Promise pro Seite. `import("@supabase/supabase-js")` nach `load`-Event und `requestIdleCallback` (Fallback `setTimeout`). Fehlt die URL oder scheitert der Import: `null`, wie ohne Backend
- `status.ts`, `splits.ts`, `hero.ts`, `course-map.ts`, `live-stage.ts`: nur `watchRace`/Telemetrie/Wetter hängen am Promise, statisches Rendern und Intervalle bleiben sofort
- `pinboard.ts`, `spots.ts`, `seen.ts`, `settings.ts`: Start-Funktion `async`, `await loadSupabase()` an der Stelle des alten Aufrufs. Ladetext aus dem HTML bleibt bis dahin, Formulare sind bis dahin `hidden` wie vorher
- `settings.ts`: Magic-Link-Erkennung (`fromLink`) liest den Hash jetzt vor dem Laden, sonst hätte supabase-js ihn schon entfernt
- `telemetry-status.ts`: Client kommt später, die erste Abfrage läuft nach, wenn der Block schon sichtbar ist. Test-Hook bleibt synchron
- `watchRace` und `guestStore` unverändert, sie hängen am selben Client, also weiter ein Kanal und ein Gast pro Seite. Konsole ohne "Multiple GoTrueClient instances"

**Warum 044 19 kB sah:** ohne `.env` wird `url && key ? createClient(...) : null` beim Build zu `null`, supabase-js fliegt raus. Nachgeprüft: `dist/_astro/supabase.*.js` ohne env 1,2 kB, mit env 217 kB. Details in `docs/decisions/2026-12-02-bundle-supabase.md`

**Bundle-Wächter** (`e2e/bundle.e2e.ts`): Laden = Skripte mit Abrufbeginn vor `loadEventStart` (Resource Timing), ≤30 kB, ohne Supabase-Code. Supabase = Skripte mit `rest/v1`, ≤60 kB und >0. 3D = alles nach der 3D-Ansicht ohne Supabase, ≤250 kB

**Messwerte** (gzip, beide Rennen gleich)
| | vorher (phase-2) | nachher |
|---|---|---|
| Laden | 75,8 kB (rot) | 22,4 kB |
| Supabase | im Laden enthalten | 55,4 kB, Abruf etwa 100 ms nach `load` |
| nach 3D | 248,6 kB laut Lead (nicht selbst gemessen, der Test brach vorher ab), alles zusammen | 195,1 kB ohne Supabase, mit Supabase 250,5 kB |

**Gegenproben**
- Statischer Import (`import * as supabaseJs from "@supabase/supabase-js"` in `src/lib/supabase.ts`): rot, "barcelona-2027: Supabase wurde vor dem load-Event geladen, also statisch importiert", Liste `[".../_astro/supabase.DyIhpal8.js"]`, ebenso hamburg-2026. Danach zurückgesetzt
- Ohne env gebaut: rot, "kein Supabase-Chunk geladen. Build ohne PUBLIC_SUPABASE_URL (.env fehlt)?"

**Prüfung** (mit Platzhalter-env): `npm run check` 0 Fehler, `npm test` 587 grün, `npm run e2e` 21 grün
- Sichtprüfung `/barcelona-2027` per Playwright, Handy und Desktop, hell und dunkel: Pinnwand, Spots, Status rendern wie vorher. Layout-Verschiebung Desktop 0,0004. Handy 0,037, aber identisch auf phase-2 (0,037): eine Verschiebung im Hero bei etwa 90 ms, vor Supabase, nicht aus diesem Paket

**Mit echter `.env`** (nach Freigabe des Symlinks)
- `npm run e2e`: 21 grün. Laden 22,5 kB, Supabase 55,4 kB, nach 3D ohne Supabase 195,2 kB
- Dev-Server `/barcelona-2027` und `/hamburg-2026`: supabase-js abgerufen 21 ms nach `loadEventStart` (245 ms, 266 ms). Abfragen an `races`, `spots`, `messages`, `checkpoints`, `telemetry`, `weather` alle 200. Sie starten erst nach `SUBSCRIBED`, Realtime steht also. Pinnwand und Spots zeigen ihren Leertext, weil die Datenbank für beide Rennen keine Zeilen hat

**Abweichungen**
- `e2e/telemetry-status.e2e.ts`: wartet vor dem Hook auf `networkidle`. Vorher lief die Sitzungsprüfung der Einstellungen vor dem Hook, jetzt danach und versteckte `#signed-in` wieder. 3 Läufe mit, 1 ohne env grün. Restrisiko: `networkidle` ist nur ein Stellvertreter für "Sitzungsprüfung gelaufen". Eine sichere DOM-Spur gibt es nur mit Backend (`#login-form` verliert `hidden`), der Test läuft aber auch ohne
- Gast, Pinnwand, Spots und Einstellungen sind eine Leerlaufpause nach `load` bedienbar statt sofort

**Offen**
- Pinnwand und Spots mit vorhandenen Zeilen, Gast-Anmeldung mit Turnstile und Magic-Link-Rücksprung nicht im Browser durchgespielt. Dafür müsste öffentlich geschrieben und ein CAPTCHA gelöst werden. Bitte einmal von Hand prüfen
- Hero-Verschiebung auf dem Handy (0,037, besteht schon auf phase-2)

## Review
Claude, 02.12.: abgenommen, mit echter .env geprüft (e2e 23/23, Laden 22,5 kB).

Nacharbeit `playwright.config.ts`: Platzhalter `PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` und `PUBLIC_SUPABASE_ANON_KEY=x` nur, wenn Shell und `.env` den Wert nicht haben. Gesetzt in `process.env` des Runners statt in `webServer.env`: Vite zieht `process.env` der `.env` vor, und `e2e/privacy.e2e.ts` liest den erlaubten Host in den Test-Workern, die `webServer.env` nicht sehen. Mit `webServer.env` war der Datenschutz-Wächter ohne `.env` rot ("Nicht erlaubte Hosts auf /barcelona-2027"). Geprüft: ohne `.env` (Symlink kurz umbenannt) `npm run e2e` 21 grün. Mit `.env` 21 grün, im Build steht die echte URL, kein Platzhalter

Claude, 02.12., Revision: `playwright.config.ts` setzt die Platzhalter jetzt immer, auch mit echter `.env`. Grund: Ein Spot vom Handy im echten Projekt machte "Als Nächstes" sichtbar und `e2e/race-page.e2e.ts` rot. Die Bundle-Messung bleibt gleich, Supabase lädt auch mit der Platzhalter-Adresse (`docs/decisions/2026-12-02-revision.md`).
