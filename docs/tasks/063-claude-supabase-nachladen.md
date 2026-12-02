# 063 Supabase nachladen
Besitzer: claude
Status: in Arbeit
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

## Ergebnis

## Review
