-- Deletes the guest data of a finished race, as src/pages/datenschutz.astro promises
-- (docs/decisions/2026-12-22-rechtliches.md, "Löschen nach dem Rennen").
-- By hand in the SQL editor only: select * from public.purge_guest_data('hamburg-2026');
-- Cannot be undone, back up first. Nothing in the project calls or schedules it.

create function public.purge_guest_data(
  slug text,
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
  finish timestamptz;
begin
  select r.finished_at into finish from public.races r where r.slug = purge_guest_data.slug;
  if not found then
    raise exception 'Rennen % gibt es nicht', slug;
  end if;
  if finish is null or finish > now() then
    raise exception 'Rennen % ist nicht im Ziel, finished_at ist %', slug, coalesce(finish::text, 'leer');
  end if;

  -- By race and not by author: rows of an account that is already gone still carry the name.
  delete from public.messages m where m.race_slug = purge_guest_data.slug;
  get diagnostics messages = row_count;
  delete from public.spots s where s.race_slug = purge_guest_data.slug;
  get diagnostics spots = row_count;
  delete from public.checkpoints c where c.race_slug = purge_guest_data.slug and c.src = 'seen';
  get diagnostics sightings = row_count;
  -- push_sent goes with it
  delete from public.push_subscriptions p where p.race_slug = purge_guest_data.slug;
  get diagnostics push_subscriptions = row_count;

  -- profiles, admins and race_crew cascade from auth.users, so this where clause is the only protection of Dima and
  -- the crew. Accounts without any entry belong to no race, the finish decides: older ones go, newer ones may be for
  -- the next race. Not limited to is_anonymous, accounts through Google have the same deadline.
  delete from auth.users u
  where u.created_at < finish
    and not exists (select 1 from public.admins a where a.user_id = u.id)
    and not exists (select 1 from public.race_crew c where c.user_id = u.id)
    and not exists (select 1 from public.messages m where m.created_by = u.id and m.race_slug <> purge_guest_data.slug)
    and not exists (select 1 from public.spots s where s.created_by = u.id and s.race_slug <> purge_guest_data.slug)
    and not exists (select 1 from public.checkpoints c where c.created_by = u.id and c.race_slug <> purge_guest_data.slug)
    and not exists (select 1 from public.push_subscriptions p where p.user_id = u.id and p.race_slug <> purge_guest_data.slug);
  get diagnostics accounts = row_count;
end;
$$;

revoke execute on function public.purge_guest_data(text) from public, anon, authenticated, service_role;
