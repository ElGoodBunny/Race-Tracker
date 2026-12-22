-- Push messages at milestones (docs/tasks/081-claude-gaeste-push.md).
-- A device subscribes through save_push and leaves through remove_push. The Edge Function "milestones" reads the
-- subscriptions with the service role. Endpoints are secrets: whoever has one may ask for it or remove it, nobody can list them.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  race_slug text not null references public.races (slug) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The server posts to this address, so only the push services of the browsers are allowed: Chrome and Edge on
  -- Android, Safari, Firefox, Edge on Windows. No port, no user info.
  endpoint text not null check (char_length(endpoint) <= 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)/[^\s]+$'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}=?$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}(==)?$'),
  created_at timestamptz not null default now(),
  unique (race_slug, endpoint)
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
-- no policies: only the functions below and the service role

-- One row per device and message. A new start (after a reset) counts as a new race.
create table public.push_sent (
  subscription_id uuid not null references public.push_subscriptions (id) on delete cascade,
  start_at timestamptz not null,
  milestone text not null check (char_length(milestone) <= 12),
  sent_at timestamptz not null default now(),
  primary key (subscription_id, start_at, milestone)
);
alter table public.push_sent enable row level security;
-- no policies

create or replace function public.save_push(slug text, endpoint text, p256dh text, auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'permission denied for push' using errcode = '42501';
  end if;
  -- Same device again, also under another account after a new sign-in: the row moves to the current one.
  if not exists (select 1 from public.push_subscriptions s where s.race_slug = slug and s.endpoint = save_push.endpoint)
     and (select count(*) from public.push_subscriptions s where s.user_id = me) >= 10 then
    raise exception 'push limit reached' using errcode = 'P0001';
  end if;
  insert into public.push_subscriptions as s (race_slug, user_id, endpoint, p256dh, auth)
  values (slug, me, save_push.endpoint, save_push.p256dh, save_push.auth)
  on conflict on constraint push_subscriptions_race_slug_endpoint_key
  do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

create or replace function public.has_push(slug text, endpoint text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.push_subscriptions s where s.race_slug = has_push.slug and s.endpoint = has_push.endpoint);
$$;

create or replace function public.remove_push(slug text, endpoint text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions s where s.race_slug = remove_push.slug and s.endpoint = remove_push.endpoint;
$$;

-- Marks the message as sent for every device that has not had it and returns those devices.
-- Who subscribes after the milestone waits for the next one.
create or replace function public.claim_push(slug text, start_at timestamptz, milestone text, passed_at timestamptz)
returns table (id uuid, endpoint text, p256dh text, auth text)
language sql
security definer
set search_path = ''
as $$
  with claimed as (
    insert into public.push_sent (subscription_id, start_at, milestone)
    select s.id, claim_push.start_at, claim_push.milestone
    from public.push_subscriptions s
    where s.race_slug = claim_push.slug and s.created_at <= claim_push.passed_at
    on conflict do nothing
    returning subscription_id
  )
  select s.id, s.endpoint, s.p256dh, s.auth from public.push_subscriptions s join claimed c on c.subscription_id = s.id;
$$;

-- As before, but a corrected split also gets the time of the correction. The milestones ignore splits entered before
-- the runner could have been there, those are left over from a rehearsal.
create or replace function public.set_official_split(slug text, split_km numeric, split_net_sec integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or public.is_crew(slug)) then
    raise exception 'permission denied for official splits' using errcode = '42501';
  end if;
  insert into public.checkpoints (race_slug, km, src, net_sec, created_by)
  values (slug, split_km, 'official', split_net_sec, (select auth.uid()))
  on conflict (race_slug, km) where src = 'official'
  do update set net_sec = excluded.net_sec, created_at = now();
end;
$$;

revoke execute on function public.save_push(text, text, text, text) from public, anon;
grant execute on function public.save_push(text, text, text, text) to authenticated;
-- Without a session too: a device must be able to switch off after its browser storage was cleared.
revoke execute on function public.has_push(text, text) from public;
revoke execute on function public.remove_push(text, text) from public;
grant execute on function public.has_push(text, text) to anon, authenticated;
grant execute on function public.remove_push(text, text) to anon, authenticated;
revoke execute on function public.claim_push(text, timestamptz, text, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_push(text, timestamptz, text, timestamptz) to service_role;
