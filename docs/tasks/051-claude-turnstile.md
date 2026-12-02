# 051 Turnstile vor der anonymen Gast-Anmeldung
Besitzer: claude
Status: in Arbeit
Branch: claude/051-turnstile-9cb13d (von `phase-2`)
Roadmap: Phase 1, Unterpunkt "CAPTCHA (Cloudflare Turnstile) und Limit für anonyme Anmeldungen pro IP"

## Worum es geht
Anonyme Konten sollen sich nicht massenhaft anlegen lassen. Supabase prüft dafür ein Turnstile-Token bei jeder Anmeldung und begrenzt anonyme Anmeldungen pro IP.

Schon erledigt (Paket 024, `docs/decisions/2026-11-25-turnstile.md`, Dima hat am 25.11. zugestimmt):
- `becomeGuest` gibt das Token als `options.captchaToken` an `signInAnonymously` (`src/lib/live/guest.ts`, Test in `tests/guest.test.ts`)
- Das Skript von `challenges.cloudflare.com` lädt erst, wenn die Namensabfrage aufgeht, nicht beim Seitenaufruf (`loadTurnstile` in `src/components/guest-prompt.ts`)
- Ohne `PUBLIC_TURNSTILE_SITE_KEY` kein Widget, kein Token, Anmeldung wie vorher
- Fehlertexte für `captcha_failed` und `anonymous_provider_disabled`
- Turnstile-Secret im Supabase-Dashboard, Anonymous Sign-in an (25.11.)

## Auftrag
Nur die Lücken:
1. Absenden, bevor das Widget geladen ist, schickt heute ohne Token ab, weil die Prüfung an der Widget-ID hängt und nicht am Site Key. Supabase lehnt dann mit `captcha_failed` ab. Entscheidung als reine Funktion in `guest.ts` mit drei Ausgängen: los, Prüfung lädt noch, unten bestätigen. Test zuerst
2. Scheitert das Laden des Skripts, muss ein zweiter Versuch ohne Neuladen der Seite gehen (heute bleibt die Promise hängen, wenn `window.turnstile` nach `onload` fehlt)
3. Das Limit pro IP meldet Supabase als `over_request_rate_limit`. Dafür ein eigener Text statt "Speichern hat nicht geklappt"
4. Anleitung für Dima: Dashboard-Schritte prüfen und Limit setzen

## Erlaubte Dateien
`src/lib/live/guest.ts`, `src/lib/live/errors.ts`, `src/components/guest-prompt.ts`, `tests/guest.test.ts`, `tests/errors.test.ts`, `e2e/privacy.e2e.ts` (nur der veraltete Kommentar), diese Datei

## Prüfpunkt
- Test: ohne Site Key geht die Anmeldung ohne Token los wie heute
- Test: mit Site Key und ohne Token geht nichts raus, Text je nachdem, ob das Widget schon da ist
- Test: `over_request_rate_limit` ergibt den neuen Text
- `npm run check`, `npm test` grün
- Sichtprüfung der Namensabfrage hell und dunkel, Desktop und Handy, mit einem Test-Site-Key von Cloudflare

## Nicht Teil des Pakets
- Login per Magic Link in `src/components/settings.ts` hat dieselbe Lücke beim Absenden vor dem Widget. Eigenes kleines Paket
- Eine zweite Entscheidung zu Turnstile. Die von 25.11. gilt weiter
- Dashboard-Einstellungen selbst ändern (macht Dima)

## Rückfragen
Keine.

## Ergebnis

## Review
