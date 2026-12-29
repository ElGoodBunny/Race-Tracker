# Notbremse gegen Pinnwand-Spam aus vielen Gastkonten

Datum: 2026-12-23
Status: entschieden, umgesetzt in `supabase/migrations/20261223030000_race_surge.sql`, auf Push-Abos erweitert in `supabase/migrations/20261223040000_push_surge.sql`

## Worum es geht

Der Angriffstest vom 23.12. (`/mnt/project-files/security/2026-12-23-angriffstest.md`) hat eine offene Flanke gezeigt. Die Grenze pro Nutzer (10 Schreibvorgänge pro Tabelle in 10 Minuten, `enforce_rate_limit`) hält je Konto sauber. Sie sieht aber nicht, dass ein Angreifer viele frische Gastkonten anlegt und mit jedem nur wenig schreibt. Gemessen: 300 Konten mal 10 Nachrichten gleich 3000 Nachrichten landeten auf der Pinnwand. Gebremst wird das bis dahin nur davor, durch das Turnstile-CAPTCHA und die Supabase-Grenze für anonyme Anmeldungen pro IP.

## Entscheidung

Eine zweite, gröbere Grenze, die rennenweit über alle Gäste zusammen zählt, als Notbremse gegen einen Ausbruch. Sie steckt in derselben Trigger-Funktion `enforce_rate_limit` und nutzt dieselbe fälschungssichere Tabelle `guest_writes`, die dafür eine Spalte `race_slug` bekommt.

- Fenster: 10 Sekunden.
- Obergrenze: 120 Gast-Schreibvorgänge pro Rennen in diesem Fenster.
- Admins und Crew im eigenen Rennen sind ausgenommen, wie bei der Grenze pro Nutzer, und hinterlassen keine Zeile.

## Warum diese Zahlen

Die Bremse soll im echten Betrieb nie zuschlagen und trotzdem einen Ausbruch sofort abfangen. Zwei Fälle geben den Rahmen.

Echter Betrieb, auch ein lebhafter Zieleinlauf: Jeder Gast kann wegen der Grenze pro Nutzer höchstens alle 60 Sekunden einen Eintrag machen. Um 120 Einträge in 10 Sekunden zusammenzubekommen, bräuchte es also viele Dutzend echte Menschen, die im selben Moment tippen. Auf einem privaten Tracker passiert das nicht. Eine niedrigere Grenze hätte einen Schwarm begeisterter Freunde am Ziel fälschlich ausgebremst.

Angriff: Eine Flut aus hunderten Konten feuert so schnell, wie das Netz es zulässt, also dutzende bis hunderte Einträge pro Sekunde. Die Bremse greift damit in Sekundenbruchteilen. Statt dass die Pinnwand sofort unter tausenden Nachrichten verschwindet, kommen pro 10 Sekunden höchstens 120 durch. Aus einer sofortigen Flut wird ein Rinnsal, das Dima oder die Crew in Ruhe wegräumen können.

## Was die Bremse nicht leistet

Sie ist eine Notbremse gegen den Ausbruch, keine Obergrenze für die Gesamtmenge. Ein langsamer Angriff, der unter 120 pro 10 Sekunden bleibt, läuft weiter durch. Dagegen wirken weiter die Stellen davor: das CAPTCHA und die Anmeldegrenze pro IP machen das Anlegen vieler Konten teuer, und am Renntag bleibt das Löschen durch Dima oder die Crew. Die Zahl 120 steht als benannte Konstante in der Migration und lässt sich in einer Zeile ändern.

## Geprüft

Fall in `tests/rls.test.ts` (describe "race write surge brake"): die Flut wird an der Grenze gestoppt, knapp darunter geht der Eintrag noch durch, ein zweites Rennen bleibt unberührt, nach dem Fenster ist wieder Luft, und Admin wie Crew werden nie gebremst. Fehlertext in `src/lib/live/errors.ts` und `tests/errors.test.ts`.

## Nachtrag 23.12.: Push-Abos dazugenommen

Der Code-Scan vom selben Tag (`/mnt/project-files/security/2026-12-23-code-scan.md`, Hinweis 5) hat eine Ecke gezeigt, die diese Notbremse zunächst ausließ. Push-Abos werden nicht über den Trigger `enforce_rate_limit` geschrieben, sondern über die Funktion `save_push`, und liefen damit an der rennenweiten Zählung vorbei. Pro Konto gelten zwar 10 Abos, aber nichts bremste die Zahl der Konten. Mit vielen Gastkonten ließen sich erfundene Abos anlegen. Angezeigt werden die nirgends, sie könnten aber den Versand der Meilenstein-Meldungen am Renntag ausbremsen, weil die Function an jede Adresse eine Anfrage schickt.

`save_push` trägt jetzt dieselbe Bremse wie der Trigger: ein neues Abo eines Gastes zählt in dasselbe Fenster und dieselbe Obergrenze (120 pro Rennen in 10 Sekunden) und gegen dieselbe Tabelle `guest_writes`. Die Grenze pro Konto (10) bleibt unverändert. Ausgenommen sind wie überall Admin und Crew im eigenen Rennen. Ein Gerät, das sein Abo nur erneuert (gleiche Adresse im selben Rennen), zählt nicht mit, damit ein echtes Wiederanmelden auch auf einem vollen Rennen durchkommt. Fälle dazu in `tests/rls.test.ts` (dieselbe describe): neues Abo an der Grenze, Admin und Crew nie gebremst, Erneuern trotz Flut.

## Nachtrag 29.12.: Ein Konto allein füllt die Bremse nicht mehr

Die Prüfung für den Renntag vom 28.12. hat gezeigt, dass ein einziges Konto diese Notbremse schließen konnte. `save_push` schrieb für jedes neue Abo eine Zeile, die Grenze pro Konto zählte aber nur die Abos, die noch da sind. Wer Meldungen in 10 Sekunden 120 mal an und aus schaltete, sperrte damit alle anderen Gäste aus. Jetzt zählen auch hier die Versuche, höchstens 10 in 10 Minuten pro Konto. Dieselbe Grenze gilt jetzt, wenn jemand den eigenen Spot ändert, das war bisher unbegrenzt.

Ein Konto schafft damit höchstens 30 Einträge in 10 Minuten, bei 120 ist Schluss für alle. Viele Konten zusammen schaffen das weiterhin. Zahlen dazu und die Bremse gegen massenhaft neue Konten stehen in `docs/decisions/2026-12-29-gastkonten-bremse.md`.
