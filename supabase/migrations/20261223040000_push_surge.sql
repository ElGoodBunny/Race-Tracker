-- Push-Abos in die rennenweite Notbremse aufnehmen (Code-Scan 23.12., /mnt/project-files/security/2026-12-23-code-scan.md,
-- Hinweis 5; docs/decisions/2026-12-23-notbremse-spam.md). Die Notbremse aus 20261223030000_race_surge.sql zählt bisher nur
-- Nachrichten, Spots und Zwischenzeiten. save_push lief daran vorbei: pro Konto gelten 10 Abos, aber nichts bremste die Zahl
-- der Konten. Mit vielen Gastkonten ließen sich erfundene Abos anlegen, die den Versand der Meilenstein-Meldungen am Renntag
-- ausbremsen. Jetzt zählt auch ein neues Abo in dieselbe rennenweite Grenze und gegen dieselbe fälschungssichere Tabelle
-- guest_writes. Admin und Crew im eigenen Rennen bleiben außen vor, die Grenze pro Konto (10) bleibt unverändert, und ein
-- Gerät, das sein Abo erneuert (gleiche Adresse im selben Rennen), zählt nicht mit.

create or replace function public.save_push(slug text, endpoint text, p256dh text, auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  -- Fenster und Obergrenze wie in enforce_rate_limit: eine gemeinsame Bremse pro Rennen.
  surge_window constant interval := interval '10 seconds';
  surge_max constant integer := 120;
  is_new boolean;
  exempt boolean;
begin
  if me is null then
    raise exception 'permission denied for push' using errcode = '42501';
  end if;
  -- Dasselbe Gerät erneut, auch unter einem anderen Konto nach neuer Anmeldung: die Zeile wandert zum aktuellen.
  is_new := not exists (select 1 from public.push_subscriptions s where s.race_slug = slug and s.endpoint = save_push.endpoint);
  -- Grenze pro Konto wie bisher, für alle.
  if is_new and (select count(*) from public.push_subscriptions s where s.user_id = me) >= 10 then
    raise exception 'push limit reached' using errcode = 'P0001';
  end if;
  -- Rennenweite Notbremse nur für ein neues Abo eines Gastes, Admin und Crew im eigenen Rennen außen vor.
  exempt := public.is_admin() or public.is_crew(slug);
  if is_new and not exempt then
    delete from public.guest_writes w where w.user_id = me and w.at <= now() - interval '10 minutes';
    if (select count(*) from public.guest_writes w where w.race_slug = slug and w.at > now() - surge_window) >= surge_max then
      raise exception 'race write surge' using errcode = 'P0001', hint = 'Gerade kommen sehr viele Einträge rein. Warte einen Moment und versuch es nochmal.';
    end if;
  end if;
  insert into public.push_subscriptions as s (race_slug, user_id, endpoint, p256dh, auth)
  values (slug, me, save_push.endpoint, save_push.p256dh, save_push.auth)
  on conflict on constraint push_subscriptions_race_slug_endpoint_key
  do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  -- Ein neues Abo zählt in dieselbe rennenweite Bremse wie Nachrichten, Spots und Zwischenzeiten.
  if is_new and not exempt then
    insert into public.guest_writes (user_id, tbl, race_slug) values (me, 'push_subscriptions', slug);
  end if;
end;
$$;
