# 057 Turnstile beim Login per Magic Link
Besitzer: claude
Status: in Arbeit
Branch: claude/057-magiclink-captcha-165ca0 (von `phase-2`)
Roadmap: Phase 1, Unterpunkt "CAPTCHA (Cloudflare Turnstile) und Limit für anonyme Anmeldungen pro IP"

## Worum es geht
Ist Captcha in Supabase Auth an, prüft Supabase das Turnstile-Token bei jeder Anmeldung, auch bei `signInWithOtp`. Paket 051 hat die Lücke bei der Gast-Anmeldung geschlossen und den Login per Magic Link als eigenes Paket offen gelassen.

Schon erledigt (Paket 032 und 051):
- `sendMagicLink` in `src/lib/live/admin.ts` gibt ein Token als `options.captchaToken` an `signInWithOtp`, Test in `tests/admin.test.ts`
- `src/components/settings.ts` nutzt `loadTurnstile` aus `guest-prompt.ts` und rendert ein eigenes Widget in `#login-captcha`
- `captcha_failed` hat einen Text, den `sendMagicLink` anzeigt

Lücken:
1. Die Prüfung beim Absenden hängt an der Widget-ID (`captchaId && !captchaToken`). Absenden, bevor das Widget da ist, schickt ohne Token ab, Supabase lehnt ab
2. Der Widget-Code (Rendern, Token merken, Fehler, Zurücksetzen) steht doppelt in `guest-prompt.ts` und `settings.ts`
3. Das Skript lädt schon, wenn der Abschnitt aufgeht, nicht erst beim Fokus ins Feld oder beim Absenden

## Auftrag
1. Widget-Code in ein geteiltes Modul `src/components/turnstile.ts` (mit `loadTurnstile`), Gast-Anmeldung und Login nutzen es. Testbar ohne Browser, Test zuerst
2. Login entscheidet mit `captchaHint` aus `src/lib/live/guest.ts`, ob abgeschickt wird. Ein Login per Magic Link ist immer eine neue Anmeldung (`signedIn: false`)
3. Skript lädt beim Fokus ins Feld oder beim Absenden. Ohne Site Key bleibt alles wie heute
4. `Settings.astro` nur, wenn das Widget es braucht

## Erlaubte Dateien
`src/components/turnstile.ts` (neu), `src/components/guest-prompt.ts`, `src/components/settings.ts`, `src/components/Settings.astro` (nur für das Widget), `tests/turnstile.test.ts` (neu), `tests/guest.test.ts`, diese Datei

## Prüfpunkt
- Test: Widget-Steuerung merkt Token, vergisst es nach Ablauf und Zurücksetzen, meldet Fehler, lädt nach gescheitertem Laden neu, macht ohne Site Key nichts
- Login: mit Site Key und ohne Token geht nichts raus, Hinweis am Feld
- `npm run check`, `npm test`, `npm run e2e` grün (`e2e/privacy.e2e.ts`: kein Turnstile beim Seitenaufruf)
- Sichtprüfung des Login-Formulars hell und dunkel, Desktop und Handy, mit dem Test-Site-Key `1x00000000000000000000AA`

## Nicht Teil des Pakets
- Eigener Text für `over_request_rate_limit` oder `over_email_send_rate_limit` beim Login. `sendMagicLink` verschweigt absichtlich alle Fehler außer Netz und Captcha, damit niemand prüfen kann, welche Adresse freigeschaltet ist
- Dashboard-Einstellungen (macht Dima)
- `src/lib/live/admin.ts` (Token-Übergabe ist schon da)

## Rückfragen
Keine.

## Ergebnis

## Review
