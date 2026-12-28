# 081 Google-Anmeldung und Meldungen bei Meilensteinen
Besitzer: claude
Status: erledigt
Branch: claude/project-thread-fudwf3 (von `phase-2`)
Roadmap: Phase 4

## Worum es geht
Am Renntag steht nur Alejandra an der Strecke, die anderen schauen aus Deutschland zu. Sie sollen aufs Handy gemeldet bekommen, wenn Dima einen Meilenstein erreicht, und ab dem schweren Teil etwas auf die Pinnwand schreiben. Dazu eine freiwillige Anmeldung. Dimas Wahl vom 22.12.: Push statt Mail, Anmeldung nur über Google. Gründe in `docs/decisions/2026-12-22-gaeste-push.md`.

## Auftrag
1. Meldung beim Start, alle 5 km, bei der Hälfte (im Marathon statt km 20) und im Ziel. Ab km 30 ruft sie zum Schreiben auf und öffnet die Pinnwand
2. Schalter auf der Rennseite, ohne Konto nutzbar. Auf dem iPhone steht dort der Weg über den Home-Bildschirm
3. Anmeldung mit Google, freiwillig. Zuschauen und Schreiben gehen ohne
4. Ohne Einrichtung bleibt alles unsichtbar: Der Abschnitt erscheint nur mit den Build-Variablen

## Erlaubte Dateien
`supabase/migrations/20261222000000_push.sql` (neu), `supabase/functions/milestones/index.ts` (neu), `supabase/functions/milestones/races.ts` (neu), `supabase/functions/_shared/milestones.ts` (neu), `supabase/functions/_shared/course.ts` (neu), `src/components/Follow.astro` (neu), `src/components/follow.ts` (neu), `src/lib/live/push.ts` (neu), `src/lib/live/google.ts` (neu), `src/pages/[race]/app.webmanifest.ts` (neu), `public/sw.js` (neu), `public/icon-512.png` (neu), `src/lib/live/guest.ts`, `src/lib/live/errors.ts`, `src/lib/live/live-estimate.ts`, `src/lib/replay.ts`, `src/lib/view3d/world.ts`, `src/components/settings.ts`, `src/layouts/Base.astro`, `src/pages/[race].astro`, `.env.example`, `tests/rls.test.ts`, `tests/milestones.test.ts` (neu), `tests/follow.test.ts` (neu), `docs/tasks/081-claude-gaeste-push.md` (neu), `docs/decisions/2026-12-22-gaeste-push.md` (neu), `docs/ROADMAP.md`, `docs/DESIGN.md`, `AGENTS.md`

## Prüfpunkt
- Aufzeichnung aus Hamburg, jede Minute abgefragt: jeder Meilenstein genau einmal, in der richtigen Reihenfolge, zur aufgezeichneten Zeit
- Gäste können keine Adressen anderer Geräte lesen und keine Meldung auslösen (RLS-Tests)
- Sichtprüfung hell und dunkel, Desktop und Handy

## Nicht Teil des Pakets
Einspielen und Deployen im echten Projekt, Mails, Apple ID, die Datenschutzseite (PR 7).

## Annahmen
- "Ab km 30 wird es schwer": Dima hat die Zahl nicht genannt. Steht als `HARD_KM` in `supabase/functions/_shared/milestones.ts`
- Eine Meldung, die mehr als 30 Minuten zu spät käme, entfällt
- Nach einer Lücke kommt nur der neueste Meilenstein, die verpassten nicht
- "Ich sehe Dima gerade" löst nichts aus. Jeder Gast kann das tippen, ein Irrtum ginge an alle

## Rückfragen

## Ergebnis
**Geprüft**
- `npm test`, `npm run check`, sechs Browser-Specs (`privacy`, `bundle`, `race-page`, `og`, `live-card`, `telemetry-status`) grün. Die übrigen Specs für die 3D-Ansicht liefen nicht
- Function in echtem Deno gegen eine nachgebaute Datenbank und einen nachgebauten Push-Dienst: ohne Geheimnis 403, Nachricht kommt entschlüsselbar an, abgemeldete Geräte werden gelöscht, Fehlversuche in der nächsten Minute wiederholt
- Ablauf in Chromium: einschalten, neu laden, ausschalten, gesperrte Meldungen, Rückweg von Google. Eine Meldung erscheint mit Titel, Text und Bild
- Gegenprüfung durch einen zweiten Agenten, Funde behoben. Die wichtigsten: Fiel die Uhr aus, kamen keine Meldungen mehr, obwohl das Handy weiter sendete. Ein ungenauer erster Standort konnte den ersten Meilenstein auf km 15 setzen. Übrig gebliebene Zwischenzeiten aus einer Probe hätten falsche Meldungen ausgelöst

**Nicht geprüft**
- Echtes iPhone, echtes Android, echter Push-Dienst, Tippen auf eine Meldung
- Google-Anmeldung mit echtem Konto, vor allem der Rückweg in der Seite auf dem Home-Bildschirm des iPhones

**Abweichungen**
- `projectOnCourse`, `makeLocal` und `forecastPace` stehen jetzt in `supabase/functions/_shared/course.ts`, damit Function und Seite gleich rechnen. Verhalten unverändert
- `set_official_split` setzt bei einer Korrektur auch die Zeit des Eintrags neu
- Der Link im Fußbereich heißt "Für die Crew" statt "Anmelden", sonst gäbe es zwei Anmeldungen

## Einrichten
Erst wenn PR 7 (Datenschutz) gemergt und um den Text aus der Entscheidung ergänzt ist. Keys und Dashboards fasst nur Dima an.

Stand 23.12.2026: Meldungen 1 bis 7 sind erledigt. Die Startmeldung ging an drei angemeldete Geräte raus, danach ist der Start zurückgesetzt. Die Meldungen für Kilometer und Ziel sind im echten Betrieb noch nicht ausgelöst worden. Google 1 bis 4 sind eingetragen, die Anmeldung ist auf dem iPhone geprobt: Das Gastkonto wurde mit Google verknüpft und behielt seine Meldungen.

### Meldungen
1. Migration `20261222000000_push.sql` einspielen (Claude, nach Dimas Go)
2. Schlüsselpaar erzeugen, im eigenen Terminal: `npx web-push@4.0.0 generate-vapid-keys`. Der private Schlüssel kommt nirgendwo hin außer in Schritt 3
3. Supabase, Edge Functions, Secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (Adresse der Seite mit `https://`), `MILESTONE_CRON_SECRET` (aus `openssl rand -hex 32`)
4. Function deployen (Claude, nach Dimas Go), ohne JWT-Prüfung: `supabase functions deploy milestones --no-verify-jwt`
5. Dasselbe Geheimnis im Vault als `MILESTONE_CRON_SECRET` ablegen, dann im SQL-Editor. Aufgerufen wird die Function nur, während ein Rennen läuft:
   ```
   select cron.schedule('milestones', '* * * * *', $$
     select net.http_get(
       url := 'https://msgwsxheifvxxatepxeo.supabase.co/functions/v1/milestones',
       headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'MILESTONE_CRON_SECRET')),
       timeout_milliseconds := 30000
     )
     where exists (
       select 1 from public.races
       where actual_start between now() - interval '7 hours 30 minutes' and now()
          or (actual_start is null and finished_at is null
              and planned_start between now() - interval '7 hours 30 minutes' and now() + interval '10 minutes')
     )
   $$);
   ```
   Der zweite Teil der Bedingung kam am 28.12. dazu: Hat niemand den Start gedrückt, setzt ihn die Function aus den Messdaten (`docs/decisions/2026-12-28-start-ziel-gemessen.md`). Derselbe Name überschreibt den alten Zeitplan
6. Cloudflare, Build-Variable `PUBLIC_VAPID_KEY` mit dem öffentlichen Schlüssel, neu bauen. Jede Vorschau hat bei Cloudflare eine eigene Kopie der Build-Variablen, spätere Änderungen an den allgemeinen Einstellungen gelten nur für neue Vorschauen. Für `phase-2` die Variable deshalb auch direkt bei dieser Vorschau eintragen
7. Probe auf dem iPhone: Seite auf den Home-Bildschirm, Meldungen einschalten, in den Einstellungen Start drücken. Die Meldung zum Start kommt binnen einer Minute. Danach Start zurücksetzen. Wurde für die Probe der geplante Start geändert, den zuerst zurückstellen

**Vorsicht:** Jeder gedrückte Start schickt eine echte Meldung an alle, die eingeschaltet haben. Dasselbe gilt für einen Lauf von über einem Kilometer auf der Strecke rund um den geplanten Start. Proben also, bevor der Link herumgeht.

### Google
1. In der Google Cloud Console einen OAuth-Client vom Typ Webanwendung anlegen, Weiterleitungs-URI `https://msgwsxheifvxxatepxeo.supabase.co/auth/v1/callback`
2. Supabase, Authentication: Google einschalten, Client-ID und Secret eintragen, "Allow manual linking" einschalten. Sonst scheitert die Anmeldung für alle, die schon als Gast geschrieben haben
3. Google Auth Platform: unter Branding Startseite, Datenschutz-Link und Domain eintragen (kein Logo, das löst eine Prüfung aus), dann unter Zielgruppe die App veröffentlichen. Im Testmodus kommen nur eingetragene Testnutzer rein. Zieht die Seite um, die Adressen dort nachziehen. Prüfen, dass die Adressen der Rennseiten unter Redirect URLs stehen
4. Cloudflare, Build-Variable `PUBLIC_GOOGLE_LOGIN` auf `1`, auch direkt bei der Vorschau `phase-2`, neu bauen

## Tore

## Review
Dima am 22.12.: "Passt für mich". Danach im Zusammenhang der ganzen Seite geprüft, hell und dunkel, Desktop und Handy: Abstände, Kacheln, Knöpfe und Schrift wie bei der Pinnwand darüber. Eine Änderung: Auf dem iPhone steht jetzt auch, wann Meldungen kommen. Eingerichtet ist noch nichts, siehe "Einrichten"
