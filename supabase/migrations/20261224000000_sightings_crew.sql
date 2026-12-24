-- Only admins and the crew of the race report sightings (docs/decisions/2026-12-24-sichtungen-crew.md).
-- Without fresh telemetry the last sighting moves the runner for everybody. Guests place their spots themselves, so
-- "close to the own spot" would prove nothing. Official splits had this rule already.

drop policy "guests add sightings, admin and crew add splits" on public.checkpoints;
create policy "admin and crew add checkpoints" on public.checkpoints
  for insert to authenticated
  with check (created_by = (select auth.uid()) and ((select public.is_admin()) or (select public.is_crew(race_slug))));
