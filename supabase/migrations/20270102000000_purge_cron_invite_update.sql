-- Follow-up to 20270101000000_guest_data_48h.sql and 20261228000000_invite.sql.
-- 1. Guest deletion must not stay silent when pg_cron is missing: without the job the 48 hour promise never runs.
-- 2. After a new invite link, former guests could still change name and km of their spots. Inserts were already blocked.

do $$
begin
  if to_regprocedure('cron.schedule(text, text, text)') is null then
    raise exception 'pg_cron fehlt: purge_guest_data würde sonst nie laufen. Erweiterung einschalten und die Migration erneut ausführen.';
  end if;
  if to_regclass('cron.job') is null or not exists (select 1 from cron.job where jobname = 'purge_guest_data') then
    perform cron.schedule('purge_guest_data', '*/15 * * * *', 'select * from public.purge_guest_data()');
  end if;
end;
$$;

-- Restrictive, like the insert policies: a race without a link stays open, admin and crew need none.
create policy "only invited guests edit spots" on public.spots
  as restrictive for update to authenticated
  using ((select public.is_invited(race_slug)))
  with check ((select public.is_invited(race_slug)));
