# Impressum und Datenschutz (22.12.2026)

## Frage
Die Seite ist öffentlich erreichbar und nimmt Namen und Nachrichten von Gästen an. Bisher fehlten beide Pflichtseiten, `docs/DESIGN.md` hatte sie bewusst weggelassen.

## Entscheidung
- `/impressum` und `/datenschutz`, verlinkt im Footer jeder Seite. Am Namensformular steht ein Hinweis mit Link, weil dort zum ersten Mal Daten von Gästen gespeichert werden
- Kein Cookie-Banner: keine eigenen Cookies, keine Messung. Sitzung und Vermerk zur 3D-Ansicht liegen im Browserspeicher, für die Sitzung gilt § 25 Abs. 2 Nr. 2 TDDDG
- Name, Adresse, Kontakt und Behörde kommen aus den Variablen `LEGAL_*` beim Bauen, nicht aus dem Repo. Das Repo ist öffentlich, eine Adresse bliebe dort für immer in der Historie. Fehlt ein Wert, zeigen die Seiten einen markierten Platzhalter und den Hinweis "Entwurf"

## Worauf die Texte beruhen
- Hosting: `wrangler.jsonc`. Datenbank: Supabase, Region `eu-central-1` (Frankfurt), abgefragt am 22.12.
- Gastkonto, öffentlich lesbare Tabellen, Löschen: `supabase/migrations/`, `src/lib/live/guest.ts`
- Zeitpunkte der letzten Einträge für das Schreiblimit: `guest_writes` in `supabase/migrations/20261223020000_guest_writes.sql`, höchstens 10 je Tabelle, weg mit dem Konto. Der Satz auf der Seite stimmt erst, wenn die Migration eingespielt ist
- Turnstile erst beim Schreiben oder Anmelden: `docs/decisions/2026-11-25-turnstile.md`, `e2e/privacy.e2e.ts`
- Browserspeicher: Sitzung von supabase-js, `live-opened` in `src/components/live-stage.ts`
- Werte von Uhr und Handy: Pakete 073 und 072, dort gefiltert auf Rennfenster und Strecke. Das Fenster beginnt mit dem gedrückten Start, ohne ihn 10 min vor dem geplanten, und endet mit dem Ziel, spätestens 7 h nach dem Start (`raceWindow` in `supabase/functions/_shared/phone.ts`)
- Turnstile, Rolle von Cloudflare: https://www.cloudflare.com/de-de/turnstile-privacy-policy/
- Löschen 48 Stunden nach dem Rennen: `supabase/migrations/20270101000000_guest_data_48h.sql`, Gründe in `2027-01-01-loeschfrist.md`. Der Satz auf der Seite stimmt erst, wenn die Migration eingespielt ist
- Auftragsverarbeitung und Übermittlung: https://www.cloudflare.com/trust-hub/gdpr/, https://supabase.com/legal/customer-resources/data-processing-addendum, https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq
- Impressum: https://lfk.de/impressumspflicht. Rein private Seiten brauchen keines. Diese ist für alle offen und nimmt Beiträge an, deshalb vorsichtshalber mit allen Angaben

## Meldungen und Google (Paket 081)
- Die Texte aus `2026-12-22-gaeste-push.md` stehen auf `/datenschutz`, sobald `PUBLIC_VAPID_KEY` oder `PUBLIC_GOOGLE_LOGIN` gesetzt ist. Dieselben Variablen schalten den Abschnitt auf der Rennseite ein, Text und Funktion können also nicht auseinanderlaufen
- Gegen den Code geprüft und ergänzt: Google übermittelt auch die Kennung des Kontos. Ausschalten löscht die Zeile in `push_subscriptions` samt `push_sent`, das kleine Programm bleibt im Browser. Turnstile läuft auch vor dem Einschalten
- Konten über Google fallen unter dieselbe Löschfrist wie Gastkonten

## Löschen nach dem Rennen
Seit dem 01.01.2027 gilt `2027-01-01-loeschfrist.md`: 48 Stunden nach dem Rennen, von selbst. Die Funktion vom 23.12., die Dima nach jedem Rennen von Hand aufgerufen hätte (`purge_guest_data(slug)`), war nie eingespielt und ist ersetzt.

## Gegengelesen
Fable 5.2 hat Texte und Code am 22.12. abgeglichen. Danach ergänzt: IP-Adresse und Browserkennung der Sitzung (`auth.sessions`), Turnstile und § 25 TDDDG, Löschen der Crewkonten, genauere Angabe zu Supabase. Die Telefonnummer ist freiwillig.

## Offen
- `live-opened` ist Komfort und für die Funktion nicht unbedingt nötig. Sauberer wäre, den Vermerk auszubauen
- Ob Turnstile ohne Einwilligung laden darf, ist umstritten
- Ohne Telefonnummer fehlt neben der E-Mail ein zweiter schneller Kontaktweg, den § 5 DDG für geschäftliche Seiten verlangt
- Rechtlich hat das niemand mit Zulassung geprüft
- Läufer außer Dima: Puls ist dann ein Gesundheitsdatum anderer und braucht eine ausdrückliche Einwilligung
