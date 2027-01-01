# Gästedaten gehen 48 Stunden nach dem Rennen (01.01.2027)

## Frage
Die Datenschutzseite verspricht, dass Einträge und Konten der Gäste nach dem Rennen gelöscht werden. Bisher fehlte die Frist, und gelöscht hätte Dima von Hand. Dima (01.01.): "Löschfrist ist 48 Stunden".

## Entscheidung
Die Datenbank löscht von selbst. `purge_guest_data()` aus `supabase/migrations/20270101000000_guest_data_48h.sql` läuft alle 15 Minuten über `pg_cron` und sieht nach, welches Rennen seit 48 Stunden vorbei ist. Über die API kommt niemand heran, auch Admin und service_role nicht.

- **Gelöscht:** alle Nachrichten, Spots, Sichtungen und Push-Abos dieses Rennens, auch die von Dima und der Crew und die von schon gelöschten Konten. Dazu der Vermerk, wer über den Einladungslink kam, und die Konten der Gäste samt Namen, Sitzungen und IP-Adressen
- **Bleibt immer:** Admins, Crew (auch die eines anderen Rennens), das Rennen, offizielle Zwischenzeiten, Uhrdaten, Wetter, der Einladungslink und alles aus Rennen, die noch nicht vorbei sind
- **Konten, die schon zu einem anderen Rennen gehören** (Eintrag, Abo oder Einladungslink), bleiben bis 48 Stunden nach diesem
- **Wer erst nach der Frist schreibt**, dessen Eintrag bleibt 48 Stunden. Sonst verschwände ein später Glückwunsch nach ein paar Minuten. Das gilt auch auf der Hamburg-Seite, deren Frist längst vorbei ist
- **Konten ohne jeden Eintrag** gehören zu keinem Rennen. Sind sie vor der Frist entstanden, gehen sie mit. Spätere warten auf das nächste Rennen, weil sie dafür sein können. Steht keins an, gehen sie nach 48 Stunden

Die Frist steht jetzt fest im Text. Die Variable `LEGAL_RETENTION` entfällt, sonst könnten Seite und Datenbank Verschiedenes sagen.

## Wann das Rennen vorbei ist
- Mit dem eingetragenen Ziel. Fehlt es, 7 Stunden nach dem Start. So lange nimmt der Server auch Punkte der Uhr an (`MAX_RACE_MS`). Ein Ziel, das später eingetragen wird, verschiebt die Frist nicht
- Ein Start oder Ziel von vor dem Rennen stammt aus einer Probe und zählt nicht
- **Nie vor dem Renntag.** Für Proben wird der geplante Start verstellt, so auch im März in Barcelona. Vergisst jemand, ihn zurückzustellen, wären Einträge, Konten und Push-Abos sonst Tage vor dem Rennen weg, und am Renntag käme keine Meldung an. Deshalb steht der Renntag jetzt fest in `races.race_day`. Die Seite zeigt und ändert ihn nicht. `scripts/add-race.ts` trägt ihn für neue Rennen ein
- Verschiebt der Veranstalter das Rennen nach hinten, reicht der neue geplante Start. Nach vorn braucht es auch einen neuen `race_day`
- Ein Rennen ganz ohne Datum wird nie gelöscht

Für Barcelona heißt das: Kommt Dima am 14.03.2027 gegen 12 Uhr ins Ziel, ist am 16.03. gegen 12 Uhr alles weg.

## Grenzen
- **Das lässt sich nicht umkehren.** Wer die Pinnwand als Erinnerung behalten will, sichert sie vorher, zum Beispiel mit Bildschirmfotos
- Wer nicht in `admins` oder `race_crew` steht, zählt als Gast, auch mit Google-Anmeldung. Wer aus der Crew genommen wurde, auch. Die offiziellen Zeiten so einer Person bleiben mit Namen stehen
- Ohne eingetragenes Ziel läuft die Frist ab der siebten Stunde nach dem Start, das ist ein paar Stunden später als ab dem echten Ziel
- War jemand in der letzten Stunde vor dem Löschen auf der Seite, kennt sein Browser das alte Konto noch bis zu einer Stunde. Ein Eintrag scheitert dann mit "Speichern hat nicht geklappt", danach klappt es mit einem neuen Konto
- Was Supabase und Cloudflare selbst protokollieren, löschen sie nach eigenen Fristen. Das Anmeldeprotokoll in der Datenbank (`auth.audit_log_entries`) ist leer, nachgesehen am 01.01.

## Anhalten und nachsehen
Im SQL Editor:
```sql
-- anhalten, zum Beispiel wenn das Rennen ausfällt
select cron.unschedule('purge_guest_data');
-- wieder einschalten
select cron.schedule('purge_guest_data', '*/15 * * * *', 'select * from public.purge_guest_data()');
-- lief es?
select status, return_message, start_time from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'purge_guest_data') order by start_time desc limit 5;
```

## Einspielen
Nur `20270101000000_guest_data_48h.sql`. Die Migration `20261223000000_purge_guest_data.sql` war nie eingespielt und wird übersprungen. Erst die Datenbank, dann die Seite: Der neue Satz auf `/datenschutz` stimmt erst, wenn die Löschung läuft.

## Warum nicht anders
- **Pinnwand nach 48 Stunden schließen:** bräuchte neue Regeln, neue Texte und einen eigenen Zustand der Seite. Danach gefragt hat niemand
- **Einmal löschen und das Rennen als erledigt merken:** Späte Einträge blieben für immer
- **Löschen über eine Edge Function:** ein weiteres Geheimnis und ein Deploy für etwas, das die Datenbank allein kann
