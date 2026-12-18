# 051 Turnstile vor der anonymen Gast-Anmeldung
Besitzer: claude
Status: erledigt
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

## Anleitung für Dima (Supabase-Dashboard)
Menünamen nach Stand des Supabase-Dashboards, wie ich sie kenne. Nicht am echten Dashboard geprüft, kann leicht abweichen.
1. Supabase-Projekt öffnen, links Authentication, dann Sign In / Providers: "Allow anonymous sign-ins" muss an sein (seit 25.11., nur prüfen)
2. Authentication, Attack Protection: "Enable Captcha protection" an, Anbieter Cloudflare Turnstile, Secret Key aus dem Cloudflare-Widget `race-tracker` (seit 25.11., nur prüfen). Ist das aus, kommt jede anonyme Anmeldung ohne Token durch
3. Authentication, Rate Limits: den Wert für anonyme Anmeldungen pro Stunde und IP ansehen (Supabase nennt ihn sinngemäß "Anonymous users"). Nicht unter den Standard senken: Am Renntag stehen viele Zuschauer im selben Mobilfunknetz und teilen sich oft eine IP (Carrier-NAT). Eher erhöhen, wenn am Rennmorgen viele neue Gäste erwartet werden, zum Beispiel auf 100 pro Stunde
4. Speichern. Danach einmal in Chrome auf der Vorschau als Gast eine Nachricht schreiben und wieder löschen
5. Im Cloudflare-Dashboard unter Turnstile, Widget `race-tracker`: Bei einer eigenen Domain diese unter Hostnames ergänzen, sonst schlägt das Widget dort fehl

## Ergebnis
- `captchaHint` in `src/lib/live/guest.ts`: Mit Site Key und ohne Sitzung geht keine Anmeldung ohne Token raus. Lädt das Widget noch, steht am Feld "Die Prüfung gegen Bots lädt noch. Tipp gleich nochmal.", ist es da, "Bestätig kurz unten, dass du kein Bot bist." Ohne Site Key bleibt alles wie vorher. 5 Tests
- `loadTurnstile`: Scheitert das Laden (auch wenn `window.turnstile` nach `onload` fehlt), wird das Skript entfernt und der nächste Tipp auf Absenden lädt neu
- `over_request_rate_limit` (Code aus `@supabase/auth-js`, `error-codes.d.ts`) ergibt "Zu viele Anmeldungen aus deinem Netz. Versuch es später nochmal." 1 Test
- `e2e/privacy.e2e.ts`: veralteten Kommentar ersetzt. Der Test "Nur erlaubte Hosts" hält fest, dass Turnstile beim Seitenaufruf nicht lädt
- Keine neue Entscheidung: `docs/decisions/2026-11-25-turnstile.md` gilt weiter

Geprüft:
- `npm run check`: 0 Fehler. `npm test`: 41 Dateien, 507 Tests grün (vorher 501)
- Sichtprüfung lokal mit dem Test-Site-Key `1x00000000000000000000AA` von Cloudflare (besteht immer) und einer Supabase-Adresse ohne Server: Beim Aufruf von `/barcelona-2027` keine Anfrage an `challenges.cloudflare.com`. Erst die Namensabfrage lädt das Skript. Sofortiges Absenden zeigt den Ladehinweis am Feld, nichts geht raus. Danach geht das Token als `gotrue_meta_security.captcha_token` an `/auth/v1/signup`. Fehler am Feld hell und dunkel, Desktop und Handy (375 px) passen
- Das Widget selbst ist bei diesem Test-Key nicht zu sehen (`appearance: interaction-only`, keine Rückfrage nötig)

Nicht geprüft:
- Echte Anmeldung gegen Supabase mit echtem Token und das echte Limit pro IP (kein Zugang aus dem Worktree, keine `.env`)
- `npm run e2e`: Port 4331 war von einer anderen Session belegt. Ohne `.env` würde der Privacy-Test Turnstile ohnehin nicht berühren
- Ob der Text bei `over_request_rate_limit` auch beim Magic-Link-Login passt: dort greift derselbe Code, "Anmeldungen" passt auch da

Offen, eigenes Paket: Login per Magic Link in `src/components/settings.ts` schickt beim Absenden vor dem Widget ebenfalls ohne Token ab. `captchaHint` lässt sich dort wiederverwenden.

## Review
