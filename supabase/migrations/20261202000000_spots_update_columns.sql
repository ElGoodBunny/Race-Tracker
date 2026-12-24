-- Spots: the owner may change only name and km (revision 02.12., security review).
-- The update policy "own or admin edits spots" has no column limit. A guest could move a spot to another race
-- (enforce_spot_limit runs only on insert) or backdate created_at (enforce_rate_limit counts the last 10 minutes),
-- and so get around both limits. The client never updates spots, it only inserts and deletes.
-- A trigger and not column privileges: it holds whatever grants the table has. Admins stay free.

create function public.guard_spot_update() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if (new.id, new.race_slug, new.created_by, new.created_at) is distinct from (old.id, old.race_slug, old.created_by, old.created_at)
     and not public.is_admin() then
    raise exception 'only name and km of a spot can change' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger spots_update_columns before update on public.spots
  for each row execute function public.guard_spot_update();

revoke execute on function public.guard_spot_update() from public, anon, authenticated;
