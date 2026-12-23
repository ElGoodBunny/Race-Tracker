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
- Zeitpunkte der letzten Einträge für das Schreiblimit: `guest_writes` in `supabase/migrations/20261223020000_guest_writes.sql`, höchstens 10 je Tabelle, weg mit dem Konto. Der Satz auf der Seite stimmt erst, wenn die Migration eingespielt ist
- Turnstile erst beim Schreiben oder Anmelden: `docs/decisions/2026-11-25-turnstile.md`, `e2e/privacy.e2e.ts`
- Browserspeicher: Sitzung von supabase-js, `live-opened` in `src/components/live-stage.ts`
- Werte von Uhr und Handy: Pakete 073 und 072, dort gefiltert auf Rennfenster und Strecke. Das Fenster beginnt mit dem gedrückten Start, ohne ihn 10 min vor dem geplanten, und endet mit dem Ziel, spätestens 7 h nach dem Start (`raceWindow` in `supabase/functions/_shared/phone.ts`)
- Turnstile, Rolle von Cloudflare: https://www.cloudflare.com/de-de/turnstile-privacy-policy/
- Auftragsverarbeitung und Übermittlung: https://www.cloudflare.com/trust-hub/gdpr/, https://supabase.com/legal/customer-resources/data-processing-addendum, https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq
- Impressum: https://lfk.de/impressumspflicht. Rein private Seiten brauchen keines. Diese ist für alle offen und nimmt Beiträge an, deshalb vorsichtshalber mit allen Angaben

## Meldungen und Google (Paket 081)
- Die Texte aus `2026-12-22-gaeste-push.md` stehen auf `/datenschutz`, sobald `PUBLIC_VAPID_KEY` oder `PUBLIC_GOOGLE_LOGIN` gesetzt ist. Dieselben Variablen schalten den Abschnitt auf der Rennseite ein, Text und Funktion können also nicht auseinanderlaufen
- Gegen den Code geprüft und ergänzt: Google übermittelt auch die Kennung des Kontos. Ausschalten löscht die Zeile in `push_subscriptions` samt `push_sent`, das kleine Programm bleibt im Browser. Turnstile läuft auch vor dem Einschalten
- Konten über Google fallen unter dieselbe Löschfrist wie Gastkonten

## Löschen nach dem Rennen (23.12.)
`supabase/migrations/20261223000000_purge_guest_data.sql` legt `public.purge_guest_data(slug)` an. Sie löst das Versprechen aus "Wie lange Daten bleiben" ein. Stand heute ist sie nur Code: nicht eingespielt, nirgends aufgerufen, kein Zeitplan.

Aufruf nach dem Rennen und vor Ablauf von `LEGAL_RETENTION`, nur im SQL Editor. Über die API kommt niemand heran, auch Admin und service_role nicht:
```sql
-- Nur vor dem ersten Lauf für Hamburg: das Ziel ist dort leer.
update public.races set finished_at = '2026-10-25T10:32:05Z' where slug = 'hamburg-2026' and finished_at is null;
select * from public.purge_guest_data('hamburg-2026');
```
Zurück kommt, wie viele Nachrichten, Spots, Sichtungen, Abos und Konten weg sind. Ein zweiter Lauf schadet nicht.

- **Gelöscht:** alle Nachrichten, Spots, Sichtungen und Abos dieses Rennens, auch die von Dima und der Crew und die von schon gelöschten Konten. Dazu die Konten der Gäste samt Namen
- **Bleibt immer:** Admins, Crew (auch die eines anderen Rennens), das Rennen, offizielle Zwischenzeiten, Uhrdaten, Wetter, LiveTrack-Link und alles aus anderen Rennen
- **Konten mit Einträgen oder Abo** nur in diesem Rennen gehen mit, auch wenn sie erst nach dem Zieleinlauf entstanden sind, zum Beispiel zum Gratulieren
- **Konten ohne Eintrag** gehören zu keinem Rennen, ihr Name ist aber öffentlich. Sind sie vor dem Zieleinlauf entstanden, gehen sie mit. Wer sich nur schon einen Namen fürs nächste Rennen gegeben hat, gibt ihn dann neu ein
- **Zwei Rennen kurz hintereinander:** Für jedes Rennen einmal aufrufen, die Reihenfolge ist egal. Wer in beiden etwas eingetragen hat, behält das Konto bis zum zweiten Aufruf

Vorsicht:
- Das lässt sich nicht umkehren. Erst eine Sicherung der Datenbank ziehen. Darin stehen dieselben Daten, sie muss also bis zum Ende der Frist auch weg
- `admins` und `race_crew` sind der einzige Schutz für Dima und die Crew. Vorher nachsehen, ob beide stimmen, auch die Crew fürs nächste Rennen. Wer nicht mehr in `race_crew` steht, zählt als Gast. Seine offiziellen Zeiten bleiben mit Namen stehen
- Ohne `finished_at` verweigert die Funktion. Ein falsches `finished_at` verschiebt die Grenze für die Konten
- **Hamburg:** `2026-10-25T10:32:05Z` ist der geplante Start plus die Nettozeit (08:45:00 UTC + 6425 s, `src/content/races/hamburg-2026.json`). Auf keinen Fall `now()`, die Seite zeigt sonst eine Laufzeit von über 1400 Stunden. Das Schema der Datenbank ist vom 12.11. und damit jünger, für Hamburg gehen also nur Konten mit, die dort etwas eingetragen haben

## Gegengelesen
Fable 5.2 hat Texte und Code am 22.12. abgeglichen. Danach ergänzt: IP-Adresse und Browserkennung der Sitzung (`auth.sessions`), Turnstile und § 25 TDDDG, Löschen der Crewkonten, genauere Angabe zu Supabase. Die Telefonnummer ist freiwillig.

## Offen
- `live-opened` ist Komfort und für die Funktion nicht unbedingt nötig. Sauberer wäre, den Vermerk auszubauen
- Ob Turnstile ohne Einwilligung laden darf, ist umstritten
- Ohne Telefonnummer fehlt neben der E-Mail ein zweiter schneller Kontaktweg, den § 5 DDG für geschäftliche Seiten verlangt
- Rechtlich hat das niemand mit Zulassung geprüft
- Das Löschen nach dem Rennen läuft nicht von selbst. Die Funktion oben muss Dima erst einspielen und dann nach jedem Rennen aufrufen
- Wer erst nach dem Zieleinlauf dazukommt und beim Aufruf keinen Eintrag hat (nur einen Namen gesetzt oder alles selbst gelöscht), behält das Konto samt Namen bis zum Löschen nach dem nächsten Rennen. Ob so jemand schon zum nächsten Rennen gehört, lässt sich nicht erkennen
- Läufer außer Dima: Puls ist dann ein Gesundheitsdatum anderer und braucht eine ausdrückliche Einwilligung
