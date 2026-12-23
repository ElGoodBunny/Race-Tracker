-- Server time for everything guests enter. enforce_rate_limit counts rows by created_at, and the insert policies let a
-- guest send that column along: with created_at '2000-01-01' 30 messages in a row went through, with a date in the future
-- a message would stay on top of the pinboard.
-- Everybody with a session gets now(), the default the page relies on anyway, also crew and admin and set_official_split.
-- Without a session (SQL editor, service role) the time stays, so a backup can be restored.
-- Triggers fire in the order of their names. None of the others reads created_at of the new row, so the order does not matter.
-- Not on profiles: nothing reads created_at there. An update cannot backdate a row either: messages and checkpoints have no
-- update policy, spots are guarded by guard_spot_update.

create function public.stamp_created_at() returns trigger
  language plpgsql
  set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    new.created_at := now();
  end if;
  return new;
end;
$$;

create trigger spots_created_at before insert on public.spots
  for each row execute function public.stamp_created_at();
create trigger messages_created_at before insert on public.messages
  for each row execute function public.stamp_created_at();
create trigger checkpoints_created_at before insert on public.checkpoints
  for each row execute function public.stamp_created_at();

revoke execute on function public.stamp_created_at() from public, anon, authenticated;
