-- Fix of 20261202000000_spots_update_columns.sql (revision 02.12.): deleting an account sets spots.created_by to null
-- (foreign key on delete set null, phase1). That update runs without an admin, so the guard blocked deleting any guest
-- who had a spot. Now created_by may go to null when nothing else changes. A guest cannot do that by hand:
-- the policy "own or admin edits spots" checks created_by = auth.uid() on the new row.

create or replace function public.guard_spot_update() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if (new.id, new.race_slug, new.created_at) is not distinct from (old.id, old.race_slug, old.created_at)
     and (new.created_by is not distinct from old.created_by or new.created_by is null) then
    return new;
  end if;
  if not public.is_admin() then
    raise exception 'only name and km of a spot can change' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_spot_update() from public, anon, authenticated;
