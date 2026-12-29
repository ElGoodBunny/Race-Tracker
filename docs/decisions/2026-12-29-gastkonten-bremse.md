# Bremse gegen massenhaft neue Gastkonten (29.12.2026)

## Frage
Gastkonten lassen sich in Massen anlegen. Davor stehen nur Turnstile und die Grenze von Supabase, 30 anonyme Anmeldungen pro Stunde und IP. Beide sehen den einzelnen Besucher, niemand sieht die Summe. Jedes Konto bringt eigene Versuche zum Schreiben mit und zählt in die 50.000 aktiven Nutzer, die der Gratisplan im Monat erlaubt.

Dazu zwei Lücken aus der Prüfung für den Renntag vom 28.12.: Ein einziges Konto, das Meldungen schnell an und aus schaltet, sperrt alle anderen Gäste aus. Und der eigene Spot ließ sich beliebig oft ändern.

## Entscheidung
Alles in `supabase/migrations/20261229000000_guest_account_surge.sql`, geprüft wird nur in der Datenbank.
- Höchstens 300 neue Gastkonten pro Stunde und 1000 pro Tag, alle zusammen, gezählt in gleitenden Fenstern. Danach lehnt ein Trigger auf `auth.users` ab. Google, Magic Link und alle bestehenden Gäste berührt er nicht
- Meldungen einschalten zählt pro Konto als Versuch, höchstens 10 in 10 Minuten. Bisher zählten nur die Geräte, die gerade eingetragen sind. Ein Gerät erneuern bleibt frei
- Einen Spot ändern zählt wie einen setzen, zusammen 10 in 10 Minuten. Die Seite ändert Spots nie, das geht nur an ihr vorbei. Im Dashboard zählt nichts: Dort lässt sich der Spot eines Gastes auch mitten in einer Flut umbenennen oder löschen
- Wer abgewiesen wird, liest: "Gerade kommen keine neuen Gäste rein. Versuch es später nochmal." Supabase verschweigt den Grund, deshalb nennt der Text keinen

## Warum diese Zahlen
- 300 pro Stunde ist dreimal so viel, wie wenn alle 100 erwarteten Zuschauer in derselben Stunde kommen, und zehnmal so viel, wie eine IP schafft
- 1000 pro Tag sind höchstens 31.000 im Monat. Eine IP, die den ganzen Tag Konten anlegt, kommt auf 720, daneben passen 280 echte Gäste
- Zwei Fenster, damit ein kurzer Stoß eine Stunde kostet und nicht einen Tag

## Vorher und nachher
Simulation in PGlite mit den echten Migrationen, die Zeit läuft über gealterte Zeilen. Turnstile gilt als gelöst.

| Fall | vorher | nachher |
| --- | --- | --- |
| 1000 Anmeldungen auf einmal | 1000 Konten | 300 Konten |
| Nachrichten dieser Konten in 10 Minuten | 7200 | 3000 |
| Alter Gast will dabei schreiben, 60 Fenster von je 10 Sekunden | in 60 abgewiesen | in 25 abgewiesen |
| Ein Konto schaltet Meldungen 2 Minuten lang 1440 mal an und aus | alle anderen Gäste ausgesperrt | niemand ausgesperrt, 10 zählen |
| Den eigenen Spot nach dem Setzen 300 mal ändern | 300 gehen durch | 9 gehen durch |
| 2 IPs legen einen Tag lang Konten an | 1440 Konten | 1000 Konten, zu nach knapp 17 Stunden |
| 10 IPs legen einen Tag lang Konten an | 7200 Konten | 1000 Konten, zu nach knapp einer Stunde |
| Lebhafter Rennmorgen | niemand abgewiesen | niemand abgewiesen |

Der Rennmorgen: 150 echte Gäste, 100 davon in einer Stunde, 722 Nachrichten, 150 Spots, 110 Nachrichten im selben Moment beim Zieleinlauf, alle schalten Meldungen ein und einmal aus und wieder an. Davor legt eine IP 20 Stunden lang Konten an, in der vollen Stunde sind es 6 IPs. Zusammen 280 neue Konten in dieser Stunde.

## Grenzen
- **Der Preis:** Ist die Bremse zu, kommt auch kein echter neuer Gast rein. Hört der Angriff auf, dauert das nach einem Stoß eine Stunde, im schlimmsten Fall 21 Stunden. Hört er nicht auf, reichen 2 IPs mit gelöstem Turnstile, um neue Gäste so lange auszusperren, wie der Angriff läuft. Dagegen hilft: Zuschauer tragen sich in den Tagen vor dem Rennen einmal ein, bestehende Gäste sind nicht betroffen. Viel früher hilft auf dem iPhone nicht sicher: Safari löscht nach sieben Tagen ohne Besuch, was die Seite gespeichert hat. Und der Ausschalter unten
- **Eine kleinere Armee reicht weiter:** 240 Konten, die alles ausnutzen, halten die rennenweite Notbremse (120 Einträge in 10 Sekunden) dauerhaft zu, vorher wie nachher. Eine IP legt so viele in 8 Stunden an. Gilt ein Einladungslink, bleiben Fremden nur die Meldungen, dann braucht es rechnerisch 720 Konten. Das ist offen
- Gegen eine volle Pinnwand hilft der Einladungslink (`docs/decisions/2026-12-28-einladungslink.md`), nicht diese Bremse
- Anmeldungen im selben Augenblick können die Grenze um ein paar überschreiten. Eine Sperre dagegen hieße, dass eine hängende Anmeldung alle anderen aufhält

## Warum nicht anders
- **Auth Hook von Supabase:** sähe die IP und könnte einen eigenen Text schicken. Er muss aber von Hand im Dashboard eingeschaltet werden, läuft bei jeder Anmeldung, ein Fehler träfe also auch Google und Magic Link, und lässt sich hier nicht testen
- **Bremse erst beim Namen (`profiles`):** Meldungen brauchen keinen Namen, und die Konten wären trotzdem da

## Ausschalten
Im SQL Editor von Supabase, wirkt sofort:
```sql
create or replace function public.enforce_guest_account_surge() returns trigger language plpgsql as $$ begin return new; end $$;
```
Wieder einschalten: die Funktion aus der Migration nochmal ausführen, von `create or replace function public.enforce_guest_account_surge()` bis `$$;`. Die beiden anderen Regeln laufen davon unabhängig weiter.

Wie voll es gerade ist (Grenzen 300 und 1000):
```sql
select count(*) filter (where created_at > now() - interval '1 hour') as stunde, count(*) as tag from auth.users where is_anonymous and created_at > now() - interval '1 day';
```

## Geprüft
Fälle in `tests/rls.test.ts` ("guest account surge brake" und "push and spot updates count per account") und `tests/errors.test.ts`. Jede neue Regel einmal gelockert, jedes Mal wurde ein Test rot. Ausschalten und wieder einschalten in PGlite durchgespielt.

Offen, erst am echten Projekt zu sehen:
- Nach dem Einspielen muss eine echte Anmeldung als Gast klappen. Das allein reicht nicht: Auf `auth.users` ist bei Supabase RLS an. Gehört die Funktion einer Rolle, für die RLS gilt, zählt sie immer 0. Dann klappt jede Anmeldung, nirgends steht ein Fehler, und die Bremse geht nie zu
- Deshalb danach im SQL Editor beides prüfen. Die Abfrage oben muss die neue Anmeldung zählen, bei 0 stimmt etwas nicht. Sie läuft aber als `postgres`, nicht als Besitzer der Funktion, und zählt auch dann richtig, wenn die Bremse blind ist. Den Ausschlag gibt die zweite Abfrage, erwartet ist `postgres` und `true`:
  ```sql
  select r.rolname as besitzer, r.rolbypassrls as an_rls_vorbei from pg_proc p join pg_roles r on r.oid = p.proowner where p.proname = 'enforce_guest_account_surge';
  ```
- Der Text bei voller Bremse stützt sich auf den Quellcode von Supabase Auth, nicht auf eine echte Ablehnung. Ändert Supabase die Meldung, erscheint "Speichern hat nicht geklappt. Bitte nochmal versuchen."
