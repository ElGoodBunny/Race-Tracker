-- Guest data goes 48 hours after the race, on its own (Dima, 01.01.2027, docs/decisions/2027-01-01-loeschfrist.md).
-- Takes the place of purge_guest_data(slug) from 20261223000000, which somebody had to call by hand and which the real
-- project never got. Cannot be undone. To stop it: select cron.unschedule('purge_guest_data');

drop function if exists public.purge_guest_data(text);

-- The date of the race (date in src/content/races/<slug>.json), and not a second planned start: that one is moved for
-- rehearsals, and a forgotten one would delete everything days before the race. Empty: the planned start decides alone.
alter table public.races add column race_day date;
update public.races set race_day = '2026-10-25' where slug = 'hamburg-2026';
update public.races set race_day = '2027-03-14' where slug = 'barcelona-2027';

-- For every race that is over for 48 hours: messages, spots, sightings and subscriptions, also those of Dima and the
-- crew and of accounts that are already gone. Then the accounts of the guests. Entries from after the deadline stay
-- 48 hours each, so a late "Glückwunsch" does not vanish minutes later. Stays: the race, official splits, telemetry,
-- weather, the invite link and everything of races that are not over yet.
create function public.purge_guest_data(
  out messages integer,
  out spots integer,
  out sightings integer,
  out push_subscriptions integer,
  out accounts integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  keep constant interval := interval '48 hours';
  -- Nobody entered a finish: as long as a race can take, MAX_RACE_MS in supabase/functions/_shared/phone.ts.
  longest constant interval := interval '7 hours';
  race record;
  n integer;
  closed text[] := '{}';
  all_closed boolean := true;
  authors uuid[] := '{}';
  signed_up_before timestamptz;
begin
  messages := 0;
  spots := 0;
  sightings := 0;
  push_subscriptions := 0;
  accounts := 0;

  for race in
    select o.slug, o.over_at + keep as deadline, greatest(o.over_at + keep, now() - keep) as cutoff
    from (
      -- A finish from before the race is left over from a rehearsal. One entered much later than the race can take does
      -- not move the deadline.
      select d.slug, least(
        case when d.finished_at >= greatest(d.planned_start, d.day_start) then d.finished_at end,
        greatest(d.planned_start, d.day_start, d.actual_start) + longest
      ) as over_at
      from (select r.*, r.race_day::timestamp at time zone 'utc' as day_start from public.races r) d
    ) o
  loop
    -- Without any date nothing is known, so nothing is deleted.
    if race.deadline is null or race.deadline > now() then
      all_closed := false;
      continue;
    end if;
    closed := closed || race.slug;
    signed_up_before := greatest(signed_up_before, race.deadline);

    -- Before the rows are gone: whoever wrote or subscribed here, for the accounts below.
    authors := authors || array(
      select m.created_by from public.messages m where m.race_slug = race.slug and m.created_at < race.cutoff
      union select s.created_by from public.spots s where s.race_slug = race.slug and s.created_at < race.cutoff
      union select c.created_by from public.checkpoints c where c.race_slug = race.slug and c.src = 'seen' and c.created_at < race.cutoff
      union select p.user_id from public.push_subscriptions p where p.race_slug = race.slug and p.created_at < race.cutoff
    );

    -- By race and not by author: rows of an account that is already gone still carry the name.
    delete from public.messages m where m.race_slug = race.slug and m.created_at < race.cutoff;
    get diagnostics n = row_count;
    messages := messages + n;
    delete from public.spots s where s.race_slug = race.slug and s.created_at < race.cutoff;
    get diagnostics n = row_count;
    spots := spots + n;
    delete from public.checkpoints c where c.race_slug = race.slug and c.src = 'seen' and c.created_at < race.cutoff;
    get diagnostics n = row_count;
    sightings := sightings + n;
    -- push_sent goes with it
    delete from public.push_subscriptions p where p.race_slug = race.slug and p.created_at < race.cutoff;
    get diagnostics n = row_count;
    push_subscriptions := push_subscriptions + n;
    -- Who came with the invite link. Who is still here joins again with the next visit.
    delete from public.race_guests g using auth.users u where g.race_slug = race.slug and u.id = g.user_id and u.created_at < race.cutoff;
  end loop;

  if closed = '{}' then
    return;
  end if;
  -- An account without any entry belongs to no race. As long as another race is ahead, it may be for that one.
  if all_closed then
    signed_up_before := greatest(signed_up_before, now() - keep);
  end if;

  -- profiles, admins, race_crew and the sessions cascade from auth.users, so this where clause is the only protection of
  -- Dima and the crew. Whatever is left in the tables holds the account: late entries and everything of an open race.
  -- Not limited to is_anonymous, accounts through Google have the same deadline.
  -- Locked first, in a statement of its own: who signs up for the next race at this very moment is waited for, and the
  -- delete then sees the new entry.
  perform 1 from auth.users u where u.created_at < signed_up_before or u.id = any (authors) for update;
  delete from auth.users u
  where (u.created_at < signed_up_before or u.id = any (authors))
    and not exists (select 1 from public.admins a where a.user_id = u.id)
    and not exists (select 1 from public.race_crew c where c.user_id = u.id)
    and not exists (select 1 from public.messages m where m.created_by = u.id)
    and not exists (select 1 from public.spots s where s.created_by = u.id)
    and not exists (select 1 from public.checkpoints c where c.created_by = u.id and (c.src = 'seen' or c.race_slug <> all (closed)))
    and not exists (select 1 from public.push_subscriptions p where p.user_id = u.id)
    and not exists (select 1 from public.race_guests g where g.user_id = u.id);
  get diagnostics accounts = row_count;
end;
$$;

revoke execute on function public.purge_guest_data() from public, anon, authenticated, service_role;

-- Every 15 minutes. The condition leaves out databases without pg_cron.
do $$
begin
  if to_regprocedure('cron.schedule(text, text, text)') is not null then
    perform cron.schedule('purge_guest_data', '*/15 * * * *', 'select * from public.purge_guest_data()');
  end if;
end;
$$;
