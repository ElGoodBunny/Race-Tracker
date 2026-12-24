# Supabase nachladen, Bundle in drei Posten

Datum: 02.12.2026, Paket 063

## Ausgangslage
Mit `.env` gebaut zeigte `e2e/bundle.e2e.ts` beim ersten Laden 75,8 kB gzip statt höchstens 30 kB, nach der 3D-Ansicht 248,6 kB von 250 kB. Grund: `src/lib/supabase.ts` importierte `@supabase/supabase-js` statisch, jede Komponente rief `getSupabase()` beim Start. Der Chunk mit supabase-js ist rund 55 kB gzip.

Paket 044 hatte 19,3 kB gemessen, weil ohne `.env` gebaut. Vite setzt `import.meta.env.PUBLIC_SUPABASE_URL` beim Build ein. Fehlt der Wert, wird `url && key ? createClient(url, key) : null` zu `null`, `createClient` ist toter Code und fliegt samt Bibliothek raus. Nachgeprüft: ohne env ist `dist/_astro/supabase.*.js` 1,2 kB groß, mit env 217 kB (ungepackt). Gemessen wurde also eine Seite ohne Backend.

## Entscheidung
- `loadSupabase()` in `src/lib/supabase.ts` gibt einen Promise zurück, einmal pro Seite. supabase-js kommt per `import()` nach dem `load`-Event und dem nächsten `requestIdleCallback` (höchstens 2 s, sonst `setTimeout`). Alle Komponenten hängen an diesem Promise, es gibt einen Client
- Statischer Inhalt, Uhr und Schätzung laufen sofort. Nur der Teil, der Daten braucht, wartet. Pinnwand und Spots zeigen bis dahin ihren Ladetext aus dem HTML, die Formulare sind bis dahin versteckt. Lädt die Bibliothek nicht, gilt das wie ein fehlendes Backend
- Der Bundle-Wächter misst drei Posten:
  - **Laden:** alle Skripte, deren Abruf laut Resource Timing vor dem `load`-Event begann. Höchstens 30 kB. Darin darf kein Supabase-Code stecken
  - **Supabase:** Skripte mit dem Text `rest/v1` (Pfad der REST-API, bleibt beim Minifizieren erhalten). Höchstens 60 kB, mehr als 0
  - **3D:** alles nach dem Laden der 3D-Ansicht ohne den Supabase-Posten. Höchstens 250 kB wie in der Roadmap

## Warum so
- Trennung über das `load`-Event statt über die Uhr: der Chunk kommt im Test etwa 100 ms nach dem Laden, also lange vor networkidle + 1 s. Ein statischer Import muss dagegen vor dem Ausführen des Moduls geholt werden und liegt damit immer vor dem `load`-Event. So wird der Test sicher rot, wenn jemand Supabase wieder statisch importiert
- Erkennung über Inhalt statt Dateiname: Vite benennt den Chunk nach dem Modul, aus `supabase.*.js` wurde beim Umbau `dist.*.js`
- Mit und ohne `.env`: ohne Supabase-URL fehlt der Posten ganz. Der Test scheitert dann mit "kein Supabase-Chunk geladen. Build ohne PUBLIC_SUPABASE_URL (.env fehlt)?" statt eine zu leichte Seite grün zu melden
- 60 kB lassen rund 4,6 kB Luft für Updates von supabase-js. Wächst die Bibliothek darüber, soll das auffallen
- Supabase zählt nicht zu den 250 kB der 3D-Ansicht. Die Grenze der Roadmap war für three.js, Szene und Live-Client gedacht. Zusammen sind es nach dem Umbau rund 250 kB, der Spielraum für die 3D-Ansicht bleibt bei rund 55 kB

## Folgen
- Neue Komponenten holen den Client nur über `loadSupabase()`, nie über einen eigenen `createClient`
- Gast-Anmeldung, Pinnwand, Spots und Einstellungen sind etwa eine Leerlaufpause nach dem Laden bedienbar statt sofort. Die Formulare erscheinen erst dann, wie vorher nach der Sitzungsprüfung
- `npm run e2e` braucht beim Build eine Supabase-URL. Ohne Schlüssel: `PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 PUBLIC_SUPABASE_ANON_KEY=x npm run e2e`, die Größe ist dieselbe
- Live-Daten warten auf das `load`-Event, also auf die langsamste Ressource der Seite. Im Moment blockiert nichts von Dritten (Turnstile lädt erst beim Bedarf). Kommt so etwas dazu, verschiebt es auch die Live-Daten
- Der Magic-Link-Rücksprung liest den Token aus dem Hash, bevor supabase-js lädt (`Settings.astro`)
- Nachtrag 23.12.2026: Auch `settings.ts` lädt erst nach dem `load`-Event, wie `follow.ts`. Vorher lag Barcelona mit 30,4 kB über der Grenze, und kaum ein Besucher meldet sich an
