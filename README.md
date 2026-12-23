# Race Tracker

Live-Tracker für meine Rennen: wo ich gerade bin, wann ich bei dir vorbeikomme, Cheering Spots, Pinnwand und eine 3D-Strecke.

Astro 7, TypeScript, three.js, Supabase.

## Lokal starten
```sh
npm install
npm test
npm run dev
```
Ohne `.env` läuft die Seite statisch (Strecke, Karte). Für Live-Daten `.env.example` nach `.env` kopieren und die Supabase-Werte eintragen.

## Supabase einrichten
1. Projekt anlegen, Region Frankfurt (eu-central-1). "Grant API access to new tables automatically" anhaken, die Migrationen vergeben keine Tabellenrechte, ohne das liest die Seite nichts
2. Alle Dateien aus `supabase/migrations/` in der Reihenfolge ihrer Namen im SQL Editor ausführen, jede in einem leeren Tab. Der Editor führt alles als einen Block aus, ein Rest alten Textes rollt die ganze Datei zurück
3. Jedes Rennen außer Hamburg als Zeile in `public.races` anlegen (siehe "Neues Rennen")
4. Authentication: Anonymous Sign-ins und E-Mail (Magic Link) aktivieren, CAPTCHA einschalten
5. Dima unter Authentication › Users › Add user › Create new user anlegen ("Auto Confirm User"), dann als Admin eintragen (SQL in `docs/ARCHITECTURE.md`). Eine Login-Seite gibt es dafür noch nicht
6. `.env` aus `.env.example`: Project URL und der publishable Key (`sb_publishable_…`) oder der alte anon Key. Nie den secret oder service_role Key
7. Kostenlose Projekte pausieren nach 7 Tagen ohne Zugriff. Vor einem Rennen prüfen

## Neues Rennen
1. GPX nach `.cache/courses/` legen, sie bleibt außerhalb des Repos
2. Konfig `scripts/races/<slug>.json` nach dem Muster von `scripts/races/barcelona-2027.json` schreiben. Landmarks aus OpenStreetMap, Wasserstellen nur aus einer Quelle des Veranstalters
3. `node scripts/add-race.ts scripts/races/<slug>.json --fetch` erzeugt Strecke, Szene, Kartendetails, die Kopien der Strecke für das Handy und die Meldungen und das Vorschaubild und prüft die Budgets. `--fetch` fragt die öffentlichen Overpass-Server, das braucht es einmal pro Rennen
4. Liegt die Strecke am Meer, ist der Schritt `meer` beim ersten Mal rot und nennt die Zeile `seaKm`. Zeile in die Konfig eintragen
5. Noch einmal ohne `--fetch` laufen lassen, Szene und Kartendetails kommen dann aus `.cache/osm/`
6. `npm run check`, `npm test`, `npm run build`, `npm run e2e`

Der Bericht am Ende enthält das SQL, mit dem Dima die Zeile in `public.races` anlegt, und was danach noch von Hand zu tun ist. Der Lauf darf beliebig oft wiederholt werden. Eine `details.json`, die zu ihrer `scene.json` passt, bleibt dabei unverändert, auch mit `--fetch`. Wer sie neu holen will, startet `node scripts/fetch-details.ts <slug>`. Der Ablauf läuft nie zweimal gleichzeitig, weil `scripts/og-images.ts` fest Port 4339 nimmt und nach `dist/` baut.

## Doku
- `CLAUDE.md` Regeln für Claude Code
- `docs/ROADMAP.md` Phasen und Stand
- `docs/ARCHITECTURE.md` Aufbau und Entscheidungen
- `docs/DESIGN.md` Designsystem
- `docs/ADVISOR.md` Review-Checkpoints mit Fable 5.2

Kartendaten: © OpenStreetMap-Mitwirkende, ODbL.
