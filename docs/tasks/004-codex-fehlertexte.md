# 004 Fehlertexte aus dem Legacy
Besitzer: codex
Status: offen
Branch: codex/004-fehlertexte (von `phase-2`)
Roadmap: Phase 1, Punkt "Fehlertexte aus dem Legacy übernehmen (Rate Limit, keine Rechte, offline)"

## Worum es geht
Die alte Seite `legacy/hamburg-2026.html` zeigt bei Fehlern verständliche Texte auf Deutsch. Die neue Seite braucht dieselben Texte an einer Stelle, damit die Datenschicht später nur einen Fehlercode liefert und die Oberfläche den Text holt. Du baust nur das Modul mit Tests, keine Anzeige.

Lies vorher:
- `AGENTS.md` (Spielregeln)
- `legacy/hamburg-2026.html`: such nach den Fehlertexten (Stichworte: Limit, zu viele, Rechte, berechtigt, offline, Verbindung, Netz)
- `supabase/migrations/`: such die Stelle, an der das Rate Limit eine Exception wirft (`raise exception`), und notiere Meldung und Fehlercode. Nichts daran ändern.

## Auftrag
1. Neues Modul `src/lib/messages.ts` mit:
   - `type ErrorCode = "rate_limit" | "forbidden" | "offline" | "unknown"`
   - `errorText(code: ErrorCode): string` liefert den Text. Wortlaut aus dem Legacy übernehmen, nur offensichtliche Tippfehler korrigieren. Für `unknown` gibt es im Legacy vermutlich keinen Text, dann: "Das hat nicht geklappt. Versuch es gleich noch mal."
   - `classifyError(err: unknown, online: boolean): ErrorCode` ordnet einen Fehler zu:
     - `online` ist `false` → `offline`
     - Fehlerobjekt mit `code === "42501"` oder Meldung mit "row-level security" → `forbidden`
     - Fehlerobjekt mit Code oder Meldung aus der Rate-Limit-Exception der Migration → `rate_limit`
     - `TypeError` mit "fetch" in der Meldung → `offline`
     - alles andere, auch `null`, `undefined` und Strings → `unknown`
2. Keine Abhängigkeit zu Supabase importieren. Die Funktion arbeitet nur mit dem, was im Objekt steht (`code`, `message`).
3. Im Kopf von `messages.ts` ein Kommentar mit der Zeile im Legacy, aus der jeder Text stammt.

## Erlaubte Dateien
- `src/lib/messages.ts` (neu)
- `tests/messages.test.ts` (neu)
- `docs/tasks/004-codex-fehlertexte.md`: Status und Ergebnis

## Prüfpunkt
Tests in `tests/messages.test.ts`, jeder Punkt ein eigener Fall:
1. Jeder `ErrorCode` liefert einen nicht leeren Text, und keine zwei Codes liefern denselben Text.
2. Die Texte für `rate_limit`, `forbidden` und `offline` stehen wörtlich so im Legacy (Test liest `legacy/hamburg-2026.html` ein und prüft mit `includes`). Falls du einen Tippfehler korrigiert hast: diesen Fall ausnehmen und im Ergebnis begründen.
3. `classifyError(x, false)` gibt `offline` für jedes `x`, auch für einen RLS-Fehler.
4. `{ code: "42501", message: "..." }` gibt `forbidden`, ebenso `{ message: "new row violates row-level security policy for table \"spots\"" }`.
5. Die echte Rate-Limit-Meldung aus der Migration (als Fehlerobjekt nachgebaut) gibt `rate_limit`.
6. `new TypeError("Failed to fetch")` gibt `offline`.
7. `null`, `undefined`, `"kaputt"` und `{}` geben `unknown`.

Dazu grün: `npm run check` und `npm test` (alle Tests, nicht nur die neuen).

## Nicht Teil des Pakets
Anzeige der Texte in Komponenten, Toasts, Übersetzungen, Änderungen an Migrationen, an `src/lib/supabase.ts` oder an der Datenschicht.

## Rückfragen

## Ergebnis

## Review
