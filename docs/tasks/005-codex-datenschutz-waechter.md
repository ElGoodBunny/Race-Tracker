# 005 Playwright-Wächter für den Datenschutz
Besitzer: codex
Status: erledigt
Branch: codex/005-datenschutz-waechter (von `phase-2`)
Roadmap: Phase 1 "Gast-Onboarding" (Prüfpunkt § 25 TDDDG) und Phase 4 "Keine Dritt-Requests aus dem Browser"

## Worum es geht
Zwei Regeln sollen nie still kaputtgehen:
- Beim reinen Aufruf einer Seite meldet sich niemand bei Supabase an und es landet nichts von Supabase-Auth im Browser-Speicher. Anmelden darf die Seite erst, wenn ein Gast etwas schreibt.
- Der Browser lädt nur von der eigenen Seite (und später von Supabase und dem CAPTCHA). Keine Fonts, Skripte oder Bilder von fremden Hosts.

Heute sind beide Regeln erfüllt, die Tests müssen also grün laufen. Sie sollen später Alarm schlagen, wenn jemand das Gast-Onboarding oder ein Wetter-Widget falsch einbaut. Du schreibst nur Testcode.

Lies vorher:
- `AGENTS.md` (Spielregeln)
- `docs/ROADMAP.md`, Phase 1 (Gast-Onboarding, CAPTCHA) und Phase 4. Einen eigenen Abschnitt "Recht und Datenschutz" gibt es dort nicht
- `playwright.config.ts`: Tests liegen in `e2e/` und heißen `*.e2e.ts`, `npm run e2e` baut die Seite selbst und startet `astro preview` auf Port 4331. Chrome ist installiert, es wird kein Browser geladen
- `e2e/race-page.e2e.ts` als Beispiel für Aufbau und Stil

Stand 02.12.: angepasst an das vorhandene Playwright-Setup, die erste Fassung kannte es noch nicht.

## Auftrag
1. Neue Datei `e2e/privacy.e2e.ts`.
2. Geprüft werden diese Seiten: `/`, `/hamburg-2026`, `/barcelona-2027`.
3. Test "Kein Login beim Aufruf", für jede Seite:
   - Seite laden, nichts anklicken, warten bis `networkidle`, dann 2 s zusätzlich.
   - Kein Request, dessen URL `/auth/v1` enthält.
   - Im `localStorage` kein Schlüssel, der auf `/^sb-.*-auth-token$/` passt. Im `sessionStorage` ebenso nicht.
   - Kein Cookie, dessen Name mit `sb-` beginnt.
4. Test "Nur erlaubte Hosts", für jede Seite:
   - Alle Requests beim Laden mitschneiden (`page.on("request")`), bis `networkidle` plus 2 s.
   - Erlaubt ist der Host der Seite selbst. Zusätzlich der Host aus `PUBLIC_SUPABASE_URL`, falls die Variable gesetzt ist. Die Liste steht als Konstante oben in der Datei, mit Kommentar, dass CAPTCHA später dazukommt.
   - `data:` und `blob:` zählen nicht als Host.
   - Bei einem Verstoß nennt die Fehlermeldung Seite, Host und vollständige URL.

## Erlaubte Dateien
- `e2e/privacy.e2e.ts` (neu)
- `docs/tasks/005-codex-datenschutz-waechter.md`: Status und Ergebnis

## Prüfpunkt
1. `npm run e2e` ist grün, mit allen vorhandenen Tests.
2. Gegenprobe, nicht committen: Füg in `src/layouts/Base.astro` vorübergehend `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">` ein. Der Host-Test muss rot werden und `fonts.googleapis.com` nennen. Danach die Änderung zurücknehmen und `git diff src/` muss leer sein. Ergebnis der Gegenprobe (Ausgabe der Fehlermeldung) ins Ergebnis kopieren.
3. `npm run check` und `npm test` bleiben grün.

## Nicht Teil des Pakets
Tests für Replay und für Schreiben als Gast (kommen, wenn das Gast-Onboarding steht), Datenschutzerklärung, Impressum, Änderungen an Seiten oder Komponenten, CI-Konfiguration.

## Rückfragen

## Ergebnis
- Erledigt: `e2e/privacy.e2e.ts` lädt vor dem Lesen von `PUBLIC_SUPABASE_URL` per `process.loadEnvFile()`, ohne eine `.env` anzulegen. Beide Datenschutztests scrollen schrittweise bis ans Seitenende, warten dort auf drei stabile Höhenmessungen und anschließend auf `networkidle` plus 2 Sekunden.
- Geprüft: `npm run check` erfolgreich (118 Dateien, 0 Fehler, 0 Warnungen, 0 Hinweise); `npm test` erfolgreich (37 Dateien, 429 Tests). `PUBLIC_SUPABASE_URL=https://beispiel.supabase.co PUBLIC_SUPABASE_ANON_KEY=x npm run e2e -- e2e/privacy.e2e.ts` nach der Scroll-Korrektur: 6 Tests bestanden. Ein lokal abgefangener Probe-Request an `beispiel.supabase.co` wurde von der Allowlist akzeptiert. Es wurde keine `.env` angelegt.
- Gesamtsuite: Der Lauf mit Platzhalter-Supabase-Variablen bestand 14 von 15 Tests; derselbe unberührte Test `e2e/pinch.e2e.ts` schlug zweimal im Gesamtlauf mit `maxStep` 6.51 statt unter 5 fehl. Isoliert bestand er (`maxStep` 3.44). Er wurde nicht geändert.
- Gegenprobe: Der Host-Test schlug mit dem temporären Google-Fonts-Link erwartungsgemäß fehl und meldete: `Nicht erlaubte Hosts auf /: - fonts.googleapis.com: https://fonts.googleapis.com/css2?family=Inter`. Die temporäre Änderung wurde zurückgenommen; `git diff -- src/` ist leer.
- Offen: Der im Paket referenzierte Abschnitt „Recht und Datenschutz“ fehlt weiterhin in `docs/ROADMAP.md`; laut Review passt Claude das Paket an. Die intermittierende Pinch-Prüfung bleibt unverändert.
- Abweichung: Keine. Die im Auftrag erlaubte Ergänzung eines Playwright-Skripts war nicht nötig.

## Review
1. Erledigt: `.env` wird im Playwright-Prozess vor dem Auslesen der Supabase-URL geladen; mit den Platzhaltervariablen wurde ein Supabase-Host-Request lokal abgefangen und als erlaubt geprüft. Keine `.env` erstellt.
2. Erledigt: Beide Tests scrollen bis ans tatsächliche Seitenende und prüfen dort drei aufeinanderfolgende stabile Höhenmessungen, bevor `networkidle` und die zusätzliche Wartezeit starten.
3. Bestätigt: Der Roadmap-Abschnitt fehlt tatsächlich; entsprechend der Review-Rückmeldung keine Änderung daran vorgenommen.
Claude, 02.12.: abgenommen. `npm run e2e` mit der echten `.env` im Hauptordner: 15 von 15 grün, darunter die sechs Datenschutzprüfungen mit Scrollen bis zum Seitenende. Erlaubte Hosts dabei nur die Seite selbst und Supabase. Verweis auf die Roadmap oben korrigiert. Die Turnstile-Hosts kommen erst bei der Gast-Anmeldung, nicht beim Aufruf, darum stehen sie nicht in der Liste.
