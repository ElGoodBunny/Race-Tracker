-- Weather before the start and on race day (docs/tasks/031-claude-wetter-live.md).
-- The Edge Function "weather" fetches Open-Meteo every 15 min and writes here with the service role, which bypasses RLS.
-- Viewers read from here, their browser never talks to the provider. Model values, not measurements.

-- The point the weather is fetched for: centre of the course bounds (src/content/races/<slug>.json). Set by the admin.
alter table public.races
  add column weather_lat double precision check (weather_lat is null or weather_lat between -90 and 90),
  add column weather_lng double precision check (weather_lng is null or weather_lng between -180 and 180);

create table public.weather (
  race_slug text not null references public.races (slug) on delete cascade,
  -- Start of the 15 min step the values belong to
  valid_at timestamptz not null,
  model text not null check (char_length(model) <= 40),
  temp real check (temp is null or temp between -60 and 60),
  feels real check (feels is null or feels between -80 and 70),
  precip real check (precip is null or precip between 0 and 200),
  wind real check (wind is null or wind between 0 and 400),
  dir smallint check (dir is null or dir between 0 and 360),
  code smallint check (code is null or code between 0 and 99),
  is_day boolean,
  fetched_at timestamptz not null default now(),
  primary key (race_slug, valid_at)
);
alter table public.weather enable row level security;

create policy "weather is public" on public.weather
  for select to anon, authenticated using (true);
-- No insert, update or delete policy: only the service role writes.
