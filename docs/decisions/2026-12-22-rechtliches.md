# Impressum und Datenschutz (22.12.2026)

## Frage
Die Seite ist öffentlich erreichbar und nimmt Namen und Nachrichten von Gästen an. Bisher fehlten beide Pflichtseiten, `docs/DESIGN.md` hatte sie bewusst weggelassen.

## Entscheidung
- `/impressum` und `/datenschutz`, verlinkt im Footer jeder Seite. Am Namensformular steht ein Hinweis mit Link, weil dort zum ersten Mal Daten von Gästen gespeichert werden
- Kein Cookie-Banner: keine eigenen Cookies, keine Messung. Sitzung und Vermerk zur 3D-Ansicht liegen im Browserspeicher, für die Sitzung gilt § 25 Abs. 2 Nr. 2 TDDDG
- Name, Adresse, Kontakt, Behörde und Löschfrist kommen aus den Variablen `LEGAL_*` beim Bauen, nicht aus dem Repo. Das Repo ist öffentlich, eine Adresse bliebe dort für immer in der Historie. Fehlt ein Wert, zeigen die Seiten einen markierten Platzhalter und den Hinweis "Entwurf"

## Worauf die Texte beruhen
- Hosting: `wrangler.jsonc`. Datenbank: Supabase, Region `eu-central-1` (Frankfurt), abgefragt am 22.12.
- Gastkonto, öffentlich lesbare Tabellen, Löschen: `supabase/migrations/`, `src/lib/live/guest.ts`
- Turnstile erst beim Schreiben oder Anmelden: `docs/decisions/2026-11-25-turnstile.md`, `e2e/privacy.e2e.ts`
- Browserspeicher: Sitzung von supabase-js, `live-opened` in `src/components/live-stage.ts`
- Werte der Uhr: Paket 073, dort gefiltert auf Rennfenster und Strecke
- Turnstile, Rolle von Cloudflare: https://www.cloudflare.com/de-de/turnstile-privacy-policy/
- Auftragsverarbeitung und Übermittlung: https://www.cloudflare.com/trust-hub/gdpr/, https://supabase.com/legal/customer-resources/data-processing-addendum, https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq
- Impressum: https://lfk.de/impressumspflicht. Rein private Seiten brauchen keines. Diese ist für alle offen und nimmt Beiträge an, deshalb vorsichtshalber mit allen Angaben

## Meldungen und Google (Paket 081)
- Die Texte aus `2026-12-22-gaeste-push.md` stehen auf `/datenschutz`, sobald `PUBLIC_VAPID_KEY` oder `PUBLIC_GOOGLE_LOGIN` gesetzt ist. Dieselben Variablen schalten den Abschnitt auf der Rennseite ein, Text und Funktion können also nicht auseinanderlaufen
- Gegen den Code geprüft und ergänzt: Google übermittelt auch die Kennung des Kontos. Ausschalten löscht die Zeile in `push_subscriptions` samt `push_sent`, das kleine Programm bleibt im Browser. Turnstile läuft auch vor dem Einschalten
- Konten über Google fallen unter dieselbe Löschfrist wie Gastkonten

## Gegengelesen
Fable 5.2 hat Texte und Code am 22.12. abgeglichen. Danach ergänzt: IP-Adresse und Browserkennung der Sitzung (`auth.sessions`), Turnstile und § 25 TDDDG, Löschen der Crewkonten, genauere Angabe zu Supabase. Die Telefonnummer ist freiwillig.

## Offen
- `live-opened` ist Komfort und für die Funktion nicht unbedingt nötig. Sauberer wäre, den Vermerk auszubauen
- Ob Turnstile ohne Einwilligung laden darf, ist umstritten
- Ohne Telefonnummer fehlt neben der E-Mail ein zweiter schneller Kontaktweg, den § 5 DDG für geschäftliche Seiten verlangt
- Rechtlich hat das niemand mit Zulassung geprüft
- Das Löschen nach dem Rennen läuft nicht von selbst. Dima muss es tun, oder es braucht ein eigenes Paket. Beim Löschen eines Gastkontos bleiben Einträge mit Namen stehen (`on delete set null`), beides muss weg
- Die Function `phone` (Overland) ist nicht deployt. Wird sie genutzt, muss im Abschnitt "Meine eigenen Daten" auch das Handy stehen
- Läufer außer Dima: Puls ist dann ein Gesundheitsdatum anderer und braucht eine ausdrückliche Einwilligung
