-- Notbremse gegen eine Flut aus vielen frischen Gastkonten (Angriffstest 23.12., docs/decisions/2026-12-23-notbremse-spam.md).
-- Die Grenze pro Nutzer (10 pro Tabelle in 10 Minuten) hält je Konto, sieht aber nicht, wenn ein Angreifer hunderte
-- Konten anlegt und mit jedem nur wenig schreibt: im Test kamen so 300 Konten mal 10 gleich 3000 Nachrichten durch.
-- Diese Bremse zählt die Gast-Schreibvorgänge rennenweit über alle Gäste zusammen in einem kurzen Fenster und stoppt den
-- Ausbruch. Admins und Crew im eigenen Rennen bleiben außen vor, wie bei der Grenze pro Nutzer. Sie greift erst weit über
-- jedem echten Zuschauerbetrieb (jeder Gast kann wegen der Grenze pro Nutzer höchstens alle 60 s einen Eintrag machen, es
-- bräuchte also dutzende echte Menschen im selben Augenblick). Normalbetrieb merkt davon nichts, eine Flut bricht sofort ab.

-- guest_writes merkt sich jetzt auch das Rennen, damit die Bremse pro Rennen zählen kann. Alte Zeilen haben keins, sie
-- fallen ohnehin binnen Sekunden aus dem Fenster.
alter table public.guest_writes add column race_slug text;

create or replace function public.enforce_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Fenster und Obergrenze der rennenweiten Notbremse. Großzügig gewählt, siehe Kopf der Migration.
  surge_window constant interval := interval '10 seconds';
  surge_max constant integer := 120;
begin
  if public.is_admin() or public.is_crew(new.race_slug) then
    return new;
  end if;
  delete from public.guest_writes w where w.user_id = new.created_by and w.at <= now() - interval '10 minutes';
  if (select count(*) from public.guest_writes w where w.user_id = new.created_by and w.tbl = tg_table_name) >= 10 then
    raise exception 'rate limit exceeded' using errcode = 'P0001', hint = 'Kurz warten und nochmal versuchen.';
  end if;
  if (select count(*) from public.guest_writes w where w.race_slug = new.race_slug and w.at > now() - surge_window) >= surge_max then
    raise exception 'race write surge' using errcode = 'P0001', hint = 'Gerade kommen sehr viele Einträge rein. Warte einen Moment und versuch es nochmal.';
  end if;
  insert into public.guest_writes (user_id, tbl, race_slug) values (new.created_by, tg_table_name, new.race_slug);
  return new;
end;
$$;
