-- The write limit counts what a guest entered, not what is still there. enforce_rate_limit counted the rows in the table, and
-- everybody may delete their own: entering and deleting in turns went through 200 times out of 200.
-- Now every write leaves a line in guest_writes. The limit stays at 10 per user and table within 10 minutes, admins and
-- crew in their own race stay exempt and leave no line. A refused write is rolled back together with its line.
-- Each write clears the user's lines older than that, so nobody has more than 10 per table. The rest goes with the
-- account, also in purge_guest_data.

create table public.guest_writes (
  user_id uuid not null references auth.users (id) on delete cascade,
  tbl text not null,
  at timestamptz not null default now()
);
create index guest_writes_user_idx on public.guest_writes (user_id);
alter table public.guest_writes enable row level security;
-- no policies, and no rights either: only enforce_rate_limit reads and writes here
revoke all on public.guest_writes from anon, authenticated;

create or replace function public.enforce_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_admin() or public.is_crew(new.race_slug) then
    return new;
  end if;
  delete from public.guest_writes w where w.user_id = new.created_by and w.at <= now() - interval '10 minutes';
  if (select count(*) from public.guest_writes w where w.user_id = new.created_by and w.tbl = tg_table_name) >= 10 then
    raise exception 'rate limit exceeded' using errcode = 'P0001', hint = 'Kurz warten und nochmal versuchen.';
  end if;
  insert into public.guest_writes (user_id, tbl) values (new.created_by, tg_table_name);
  return new;
end;
$$;
