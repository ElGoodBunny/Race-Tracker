-- Only people with the invite link write on the pinboard and set spots (docs/decisions/2026-12-28-einladungslink.md).
-- The link carries a random code. Who opens it joins the race with the guest account, after that the account counts.
-- A race without a code stays open for every guest, as before: nothing changes until the admin creates the link.
-- Reading stays public. Deleting the own entries needs no invite.

create table public.race_invites (
  race_slug text primary key references public.races (slug) on delete cascade,
  code text not null check (char_length(code) >= 20)
);
create table public.race_guests (
  race_slug text not null references public.races (slug) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (race_slug, user_id)
);
create index race_guests_user_idx on public.race_guests (user_id);
alter table public.race_invites enable row level security;
alter table public.race_guests enable row level security;
-- no policies, and no rights either: only the functions below read and write here
revoke all on public.race_invites, public.race_guests from anon, authenticated;

create or replace function public.is_invited(slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.race_invites i where i.race_slug = slug)
    or public.is_admin() or public.is_crew(slug)
    or exists (select 1 from public.race_guests g where g.race_slug = slug and g.user_id = (select auth.uid()));
$$;
revoke execute on function public.is_invited(text) from public, anon;
grant execute on function public.is_invited(text) to authenticated;

-- May this visitor write here? With the right code a signed-in guest joins. Without a session it only answers, so the
-- page shows the forms before the first entry creates the account. The code has 122 random bits, guessing is hopeless.
create or replace function public.redeem_invite(slug text, invite text default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_invited(slug) then
    return true;
  end if;
  if not exists (select 1 from public.race_invites i where i.race_slug = slug and i.code = invite) then
    return false;
  end if;
  if (select auth.uid()) is not null then
    insert into public.race_guests (race_slug, user_id) values (slug, (select auth.uid())) on conflict do nothing;
  end if;
  return true;
end;
$$;
revoke execute on function public.redeem_invite(text, text) from public;
grant execute on function public.redeem_invite(text, text) to anon, authenticated;

create or replace function public.invite_code(slug text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'permission denied for invites' using errcode = '42501';
  end if;
  return (select i.code from public.race_invites i where i.race_slug = slug);
end;
$$;
revoke execute on function public.invite_code(text) from public, anon;
grant execute on function public.invite_code(text) to authenticated;

-- A new code also ends what the old one allowed: everybody needs the new link. Entries stay.
create or replace function public.new_invite(slug text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  fresh text := replace(gen_random_uuid()::text, '-', '');
begin
  if not public.is_admin() then
    raise exception 'permission denied for invites' using errcode = '42501';
  end if;
  insert into public.race_invites (race_slug, code) values (slug, fresh)
    on conflict (race_slug) do update set code = excluded.code;
  delete from public.race_guests g where g.race_slug = slug;
  return fresh;
end;
$$;
revoke execute on function public.new_invite(text) from public, anon;
grant execute on function public.new_invite(text) to authenticated;

-- Restrictive: on top of the existing rules, whatever a later migration adds to them.
create policy "only invited guests post" on public.messages
  as restrictive for insert to authenticated with check ((select public.is_invited(race_slug)));
create policy "only invited guests add spots" on public.spots
  as restrictive for insert to authenticated with check ((select public.is_invited(race_slug)));
