# 057 Turnstile beim Login per Magic Link
Besitzer: claude
Status: erledigt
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
- Test: Widget-Steuerung merkt Token, vergisst es nach Ablauf und Zurücksetzen, meldet Fehler, versucht nach gescheitertem Laden beim nächsten Mal neu, macht ohne Site Key nichts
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
- Neues Modul `src/components/turnstile.ts`: `loadTurnstile` (aus `guest-prompt.ts` verschoben, unverändert) und `turnstileWidget(box, siteKey, onError)` mit `mount`, `mounted`, `token`, `reset`. Gast-Anmeldung und Login nutzen beide diese Steuerung, der doppelte Widget-Code ist weg. 5 Tests in `tests/turnstile.test.ts` (Lader per Parameter, kein Browser nötig)
- Login in `settings.ts` fragt `captchaHint` mit `signedIn: false`. Mit Site Key und ohne Token geht nichts raus, am Feld steht "Die Prüfung gegen Bots lädt noch. Tipp gleich nochmal." oder "Bestätig kurz unten, dass du kein Bot bist.", der nächste Tipp versucht ein gescheitertes Laden neu. Ohne Site Key wie vorher
- Skript lädt beim Fokus ins E-Mail-Feld oder beim Absenden, nicht mehr beim Aufgehen des Abschnitts. Annahme: Wer die Seite direkt mit `#einstellungen` aufruft, bekommt den Fokus ins Feld gesetzt, dann lädt das Skript sofort. Das ist gewollt, wer dort landet, will sich anmelden
- Gast-Anmeldung verhält sich wie vorher (Token nur bei Fehler zurückgesetzt, Laden beim Öffnen der Namensabfrage)
- `Settings.astro` unverändert, `#login-captcha` gab es schon. `src/lib/live/admin.ts` unverändert, `sendMagicLink` gab das Token schon weiter

Geprüft:
- `npm run check`: 0 Fehler (1 Hinweis in `src/lib/figures.ts`, schon vorher da). `npm test`: 46 Dateien, 555 Tests grün (vorher 550)
- `npm run e2e` ohne `.env`: 20 von 20 grün
- `npm run e2e` mit eigener `.env` im Worktree (Supabase-Adresse ohne Server, Dummy-Key, Test-Site-Key `1x00000000000000000000AA`, danach gelöscht): `e2e/privacy.e2e.ts` grün, also kein Turnstile beim Aufruf von `/`, `/hamburg-2026`, `/barcelona-2027`. Rot nur `e2e/bundle.e2e.ts` (73,8 KB statt höchstens 30 KB gzip beim ersten Laden), weil mit Supabase-Adresse der `supabase`-Chunk sofort lädt. Auf `phase-2` mit derselben `.env` gebaut ist der Chunk gleich groß (58 KB gzip), das ist also nicht von diesem Paket
- Im Browser mit derselben `.env` und einem lokalen Server, der Anfragen mitschreibt: Beim Aufruf von `/barcelona-2027` kein Skript von `challenges.cloudflare.com`. Absenden sofort nach dem Öffnen zeigt den Ladehinweis am Feld, nichts geht raus. Danach geht `/auth/v1/otp` mit `gotrue_meta_security.captcha_token` raus, die Erfolgsmeldung erscheint. Gast-Anmeldung über "Lauf, Dima!": gleicher Ladehinweis, danach `/auth/v1/signup` mit Token
- Echter Klick auf "Anmelden" im Footer: Fokus im E-Mail-Feld, Skript geladen und Widget gerendert, ohne Absenden. Hat das Fenster selbst keinen Fokus (`document.hasFocus()` false, im Test per Skript gesehen), kommt kein Fokus-Ereignis, dann lädt erst der Tipp auf Absenden
- Sichtprüfung des Login-Formulars mit Ladehinweis hell und dunkel, Desktop und Handy (375 px): Fehler rot direkt unter dem Feld, Umbruch auf dem Handy sauber. Das Widget selbst ist beim Test-Key nicht zu sehen (`appearance: interaction-only`)

Nicht geprüft:
- Echter Login gegen Supabase mit eingeschaltetem Captcha (kein Zugang aus dem Worktree)

Aufgefallen, nicht geändert: Der leere `#login-captcha` steht zwischen Feld und Knopf und vergrößert dort den Abstand um eine Lücke. War vorher schon so, bei der Namensabfrage gleich

## Review
Claude, 02.12.: abgenommen. Gemeinsam mit 058 bis 062 auf phase-2 geprüft: check 0 Fehler, 587 Tests grün, e2e bis auf den Bundle-Wächter grün. Der Bundle-Wächter ist auf phase-2 schon vorher rot (Supabase-Chunk beim ersten Laden), dafür Paket 063.
