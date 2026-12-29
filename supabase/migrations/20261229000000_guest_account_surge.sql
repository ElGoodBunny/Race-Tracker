-- Brake against mass guest accounts (docs/decisions/2026-12-29-gastkonten-bremse.md). The limits per account and per race
-- do not limit how many accounts there are, and every account brings its own tries and counts in the monthly quota of users.
-- In front stand only Turnstile and the 30 sign-ups per hour and IP of Supabase Auth, both per visitor, neither looks at the sum.
-- Same migration: two ways past the limit per account, push on and off, and changing the own spot (race day audit of 28.12.).

-- ---------- sign-ups of all guests together ----------
-- 300 an hour is three times all expected viewers at once, ten times what one IP can do. 1000 a day keeps a month below the
-- 50,000 active users of the free plan. Two windows, so that a short burst costs an hour and not a day.
-- Without a lock: sign-ups at the same moment can go a few over. With one, a single stuck sign-up would block all others.
-- "or replace", so that running it again undoes the off switch in the decision.
create or replace function public.enforce_guest_account_surge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  hour_max constant integer := 300;
  day_max constant integer := 1000;
  in_hour integer;
  in_day integer;
begin
  select count(*) filter (where u.created_at > now() - interval '1 hour'), count(*)
    into in_hour, in_day
    from auth.users u
    where u.is_anonymous and u.created_at > now() - interval '1 day';
  if in_hour >= hour_max or in_day >= day_max then
    -- Supabase Auth replaces this message with its own, the page matches that one (src/lib/live/errors.ts).
    raise exception 'guest account surge' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_guest_account_surge() from public, anon, authenticated, service_role;

-- The condition keeps the function away from Google and magic link: whatever goes wrong in it, Dima still gets in.
create trigger guest_account_surge before insert on auth.users
  for each row when (new.is_anonymous) execute function public.enforce_guest_account_surge();

-- ---------- push: the limit per account counts tries, not devices ----------
-- Unchanged from 20261223040000 except for the check marked "new". Only the devices that are still there counted, so
-- switching on and off gave new tries for ever, and 120 of them within 10 seconds locked every other guest out of the race.
create or replace function public.save_push(slug text, endpoint text, p256dh text, auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  -- Window and cap as in enforce_rate_limit: one shared brake per race.
  surge_window constant interval := interval '10 seconds';
  surge_max constant integer := 120;
  is_new boolean;
  exempt boolean;
begin
  if me is null then
    raise exception 'permission denied for push' using errcode = '42501';
  end if;
  -- Same device again, also under another account after a new sign-in: the row moves to the current one.
  is_new := not exists (select 1 from public.push_subscriptions s where s.race_slug = slug and s.endpoint = save_push.endpoint);
  if is_new and (select count(*) from public.push_subscriptions s where s.user_id = me) >= 10 then
    raise exception 'push limit reached' using errcode = 'P0001';
  end if;
  -- Only a new subscription of a guest counts. Admin and crew in their own race are exempt.
  exempt := public.is_admin() or public.is_crew(slug);
  if is_new and not exempt then
    delete from public.guest_writes w where w.user_id = me and w.at <= now() - interval '10 minutes';
    -- new: 10 tries in 10 minutes, as in enforce_rate_limit. Before the race-wide check, so the
    -- account hears that the limit is its own.
    if (select count(*) from public.guest_writes w where w.user_id = me and w.tbl = 'push_subscriptions') >= 10 then
      raise exception 'rate limit exceeded' using errcode = 'P0001', hint = 'Kurz warten und nochmal versuchen.';
    end if;
    if (select count(*) from public.guest_writes w where w.race_slug = slug and w.at > now() - surge_window) >= surge_max then
      raise exception 'race write surge' using errcode = 'P0001', hint = 'Gerade kommen sehr viele Einträge rein. Warte einen Moment und versuch es nochmal.';
    end if;
  end if;
  insert into public.push_subscriptions as s (race_slug, user_id, endpoint, p256dh, auth)
  values (slug, me, save_push.endpoint, save_push.p256dh, save_push.auth)
  on conflict on constraint push_subscriptions_race_slug_endpoint_key
  do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  if is_new and not exempt then
    insert into public.guest_writes (user_id, tbl, race_slug) values (me, 'push_subscriptions', slug);
  end if;
end;
$$;

-- ---------- spots: a change counts like a new one ----------
-- The page never updates a spot, but the API lets the owner change name and km, and every change goes out to all viewers.
-- The condition leaves out two updates that a flooded race must not refuse. When an account is deleted, created_by becomes
-- null, there is no author to count for. And in the dashboard nobody is signed in (auth.uid() is null), there Dima cleans up.
-- No way past the limit: without a user the update policy lets nobody change a row.
create trigger spots_update_rate_limit before update on public.spots
  for each row when (new.created_by is not null and auth.uid() is not null) execute function public.enforce_rate_limit();
