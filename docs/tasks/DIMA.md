# Für Dima

Hier steht, was ohne dich nicht weitergeht. Der Disponent trägt ein, was kein Agent entscheiden oder anfassen darf: Keys, Logins, das Supabase-Dashboard, Handgriffe am echten Projekt, `main`, neue Abhängigkeiten, Regeldateien, Messungen auf echten Geräten und Fragen, die sich nicht zurücknehmen lassen.

So gehst du damit um:
- Schreib deine Antwort hinter "Antwort" und speicher die Datei. Den Commit macht der nächste Lauf
- Bei einem Handgriff reicht "erledigt" mit Datum
- Einträge bleiben stehen, auch beantwortete. Neue kommen oben dazu
- Pro Lauf bekommst du eine Mitteilung aufs Handy. Was nicht an dir hängt, läuft in der Zeit weiter

## Vorlage
```
### <Datum> <Titel>
- Was: <was fehlt oder entschieden werden muss>
- Warum: <warum das bei dir liegt>
- Optionen mit Empfehlung: <A oder B, Empfehlung mit Grund. Bei einem Handgriff: die Schritte oder wo sie stehen>
- Hängt an Paket: <Nummer, sonst die Stelle in der Roadmap>
- Antwort:
```

## Einträge
Die fünf Einträge ab "Avatar im HUD" stammen aus den Vermerken "Offen: …" in `docs/ROADMAP.md`, Stand 18.12.2026. Ist einer davon längst erledigt, reicht "erledigt" mit Datum.

### 01.01.2027 Automatisches Löschen nach 48 Stunden einschalten
- Was: Dein Go für die Migration `20270101000000_guest_data_48h.sql` am echten Supabase-Projekt
- Warum: Das ändert das echte Projekt, und was gelöscht ist, kommt nicht zurück. Der erste Lauf kommt spätestens 15 Minuten nach dem Einspielen und leert, was von Hamburg übrig ist. Das ist nichts, nachgesehen am 01.01., und direkt davor wird noch einmal gezählt. Für Barcelona löscht sie zum ersten Mal am 16.03.2027
- Optionen mit Empfehlung: A, Claude spielt sie nach deinem Go ein und prüft sie. B, du führst das SQL im SQL-Editor aus. Empfehlung: A. Anhalten geht jederzeit, das SQL dafür steht in `docs/decisions/2027-01-01-loeschfrist.md`
- Hängt an Paket: keins, `docs/decisions/2027-01-01-loeschfrist.md`
- Antwort: Ja, 01.01.2027 auf der Karte im Chat. Eingespielt und geprüft, der erste Lauf um 15:45 Uhr hat nichts gelöscht

### 29.12.2026 Bremse gegen viele neue Gastkonten einspielen
- Was: Dein Go für die Migration `20261229000000_guest_account_surge.sql` am echten Supabase-Projekt
- Warum: Das ändert das echte Projekt. Ohne sie wirkt die Bremse nicht, die Seite läuft aber unverändert weiter
- Optionen mit Empfehlung: A, Claude spielt sie nach deinem Go ein und prüft sie mit einer echten Gast-Anmeldung. B, du führst das SQL im SQL-Editor aus. Empfehlung: A. Abschalten geht jederzeit, das SQL dafür steht in `docs/decisions/2026-12-29-gastkonten-bremse.md`
- Hängt an Paket: keins, `docs/decisions/2026-12-29-gastkonten-bremse.md`
- Antwort: Ja, 29.12.2026 im Chat. Am selben Abend eingespielt und geprüft

### 29.12.2026 Zehn Minuten an einem Android-Handy
- Was: Acht kurze Punkte auf der Vorschau von `phase-2`, die Liste steht in `docs/decisions/2026-12-29-android.md`
- Warum: Geprüft ist bisher nur simuliert. Ein Android-Gerät gibt es in der Cloud nicht
- Optionen mit Empfehlung: Du oder jemand mit Android-Handy. Am wichtigsten sind Punkt 1 (Scrollen über die Karte) und Punkt 3 (Karte nach einem Wechsel in eine andere App)
- Hängt an Paket: keins
- Antwort:

### 28.12.2026 Start aus den Messdaten: Function und Zeitplan
- Was: Dein Go für zwei Schritte am echten Supabase-Projekt, in dieser Reihenfolge
  1. Function `milestones` mit dem neuen Stand deployen: `supabase functions deploy milestones --no-verify-jwt`
  2. Den Zeitplan im SQL-Editor neu setzen. Das SQL steht in `docs/tasks/081-claude-gaeste-push.md`, Abschnitt "Meldungen", Schritt 5
- Warum: Das ändert das echte Projekt. Ohne beides kommen ohne gedrückten Start weiter keine Meldungen, und der Hinweis neben dem Startknopf stimmt nicht. Deshalb vor dem Merge nach `main`
- Optionen mit Empfehlung: A, Claude macht beides nach deinem Go und prüft es. B, du machst es im Dashboard. Empfehlung: A
- Dazu ein Handgriff, sobald deine Startwelle feststeht: "Geplanter Start" in den Einstellungen auf ihre Uhrzeit stellen. Bis die Uhr die ersten Punkte schickt, rechnet die Seite damit
- Hängt an Paket: keins, `docs/decisions/2026-12-28-start-ziel-gemessen.md`
- Antwort: Ja, 28.12.2026 im Chat. Function `milestones` und Zeitplan sind am selben Abend eingespielt und geprüft. Offen ist nur dein Handgriff mit der Startwelle

### 23.12.2026 Regel: Fotos vor dem Nachbau
- Was: Eine Zeile für `CLAUDE.md`, Abschnitt "Arbeitsregeln": "Baut ein Paket ein echtes Bauwerk nach, liegen vor dem Bau Fotos davon vor, und das Paket nennt ihre Quelle. Ohne Fotos wird nicht gebaut, sondern gefragt."
- Warum: Regeldateien gibst du frei. Die Pakete 082 und 083 sind nach Texten gebaut und mussten nach der Gegenprüfung mit Fotos zum Teil neu gebaut werden (085 und 086)
- Optionen mit Empfehlung: A, Zeile aufnehmen. B, bleibt so. Empfehlung: A, das spart beim nächsten Wahrzeichen eine ganze Runde
- Hängt an Paket: keins
- Antwort:

### 23.12.2026 Regel: Git-Tore auch bei einem Sammelbranch
- Was: Eine Zeile für `AGENTS.md`, Abschnitt "Ablauf ohne Dima": "Auch auf einem Sammelbranch hat jedes Paket einen eigenen Branch. Vor dem Zusammenführen läuft in seinem Ordner `node scripts/gate.ts <paketdatei> --base <Sammelbranch> --only-git`. Rot geht zurück an den Umsetzer. Die übrigen Tore laufen über den Endstand."
- Warum: Regeldateien gibst du frei. Bei 078 bis 080 lief das Tor-Skript gar nicht, bei 082 bis 086 erst kurz vor dem Merge. Es prüft unter anderem, ob ein Agent nur erlaubte Dateien geändert hat
- Optionen mit Empfehlung: A, Zeile aufnehmen. B, bleibt so. Empfehlung: A, der Lauf dauert Sekunden
- Hängt an Paket: 077
- Antwort:

### 23.12.2026 Migrationen einspielen und Functions deployen
- Was: Dein Go für diese Reihenfolge am echten Supabase-Projekt
  1. Migrationen `20261222000000_push.sql`, `20261223000000_purge_guest_data.sql`, `20261223010000_guest_created_at.sql`, `20261223020000_guest_writes.sql`
  2. Functions `connectiq` und `milestones` mit dem Stand von `phase-2` deployen. `phone` kommt mit dem Einrichten von Overland. Der Code von `connectiq` liegt bis zum Merge in PR 4
- Warum: Das ändert das echte Projekt. Die neue Seite rechnet mit der ersten Migration, und die Regel gegen Spam wirkt erst mit den letzten beiden
- Optionen mit Empfehlung: A, Claude spielt nach deinem Go alles ein und prüft es. B, du machst es im Dashboard. Empfehlung: A. Vorher einmal `select count(*) from public.messages where created_at > now();` ansehen, dasselbe für `spots` und `checkpoints`: Einträge mit falschem Datum bleiben sonst stehen
- Hängt an Paket: 081, Merge nach `main`
- Antwort: Ja, 23.12.2026 im Chat. Eingespielt sind push, guest_created_at und guest_writes, deployt sind `connectiq` und `milestones`. `20261223000000_purge_guest_data.sql` ist durch die Migration vom 01.01.2027 ersetzt

### 23.12.2026 Wer löscht am Renntag eine falsche Sichtung?
- Was: Fehlen Daten der Uhr, versetzt eine falsche Sichtung den Läufer für alle. Löschen kann sie bisher nur ein Admin, und der läuft
- Warum: Rechte vergibst du
- Optionen mit Empfehlung: A, die Crew darf Sichtungen in ihrem Rennen löschen (kleine Migration und eine Zeile in den Einstellungen). B, eine zweite Person wird Admin. C, bleibt so. Empfehlung: A, ein Admin darf deutlich mehr als nur das
- Hängt an Paket: noch keins
- Antwort:

### 23.12.2026 Impressum, Datenschutz und Löschfrist
- Was: Die Angaben als Build-Variablen `LEGAL_*` bei Cloudflare eintragen, Namen und Bedeutung in `docs/decisions/2026-12-22-rechtliches.md`. Dazu festlegen, wann Gastdaten nach dem Rennen gelöscht werden
- Warum: Deine Adresse gehört nicht ins öffentliche Repo. Bis dahin zeigen beide Seiten Platzhalter und "Entwurf"
- Optionen mit Empfehlung: Frist nach deinem Wunsch, die Function `purge_guest_data` löscht auf Zuruf
- Hängt an Paket: Roadmap, Phase 4
- Antwort: "Löschfrist ist 48 Stunden" (Dima, 01.01.2027 im Chat), gebaut siehe `docs/decisions/2027-01-01-loeschfrist.md`. Die Angaben sind noch offen

### 23.12.2026 Ansehen auf dem iPhone
- Was: Auf der Vorschau von `phase-2` prüfen: Zentrieren, ob die Karte flüssig läuft, und die Fahrt an der Sagrada Família bei 10×. Dort steht der Boden rund 7 s fast still
- Warum: Das geht nur auf deinem Gerät. In der Cloud gibt es weder iPhone noch Grafikkarte
- Optionen mit Empfehlung: Zwei Fragen dazu. Soll ein Finger auf der Karte die Seite scrollen statt die Karte zu bewegen? Bleibt die flache Kamera an der Sagrada? Empfehlung: erst ansehen
- Hängt an Paket: Roadmap, Phase 2, Schritt 15
- Antwort: Zur Kamera an der Sagrada "Höher, Läufer bleibt sichtbar" (Dima, 23.12.2026, auf der Karte im Chat), eingebaut mit PR 19. Zum Scrollen "scrollen kann gerne erlaubt werden" (Dima, 01.01.2027, im Chat), Begründung in `docs/decisions/2027-01-01-scrollen-auf-der-karte.md`. Das Übrige ist noch offen

### 23.12.2026 Grüner Basislauf für neue Rennen
- Was: Den Befehl aus `docs/tasks/078-claude-neues-rennen.md`, Abschnitt "Ergebnis", am Mac laufen lassen
- Warum: Er braucht den OSM-Cache, der nur auf dem Mac liegt
- Optionen mit Empfehlung: Keine Wahl, ein Handgriff. Eilt nicht, Barcelona braucht ihn nicht
- Hängt an Paket: 078
- Antwort:

### 23.12.2026 PR 2 schließen
- Was: PR 2 (`experiment/karten-vorschau`) baut auf der alten 2D-Karte auf und zielt auf `main`
- Warum: Schließen und Branches löschen liegt bei dir
- Optionen mit Empfehlung: A, schließen. B, liegen lassen. Empfehlung: A, die 3D-Karte hat das Experiment ersetzt
- Hängt an Paket: keins
- Antwort:

### 18.12.2026 `phase-2` zu GitLab pushen
- Was: im Hauptordner `git push gitlab phase-2`, nach jedem Merge. Solange dieser Eintrag offen ist, kommt kein zweiter
- Warum: Der Schlüssel für GitLab fehlt in der Shell der Agenten (`Permission denied (publickey)`, am 18.12. geprüft). Zu GitHub pusht der Integrator selbst
- Optionen mit Empfehlung: A, du pushst von Hand. B, du stellst den Remote `gitlab` auf HTTPS mit einem Token im Schlüsselbund, dann pusht der Integrator beide. Empfehlung: B, wenn die CI dort nach jedem Paket laufen soll. Das Token legst du an
- Hängt an Paket: jedes
- Antwort:

### 18.12.2026 Farbskala für die eingefärbte Strecke
- Was: Welche Farben bekommt die Strecke auf der Ergebnisseite, eingefärbt nach Puls oder Pace in fünf Stufen
- Warum: Geschmack. Aus `docs/DESIGN.md` lässt es sich nur zum Teil ableiten
- Optionen mit Empfehlung: A, Routenblau in fünf Helligkeiten. B, von Blau nach Orange. C, Mischungen ohne neue Tokens. D, fünf Farbtöne wie die Pulszonen einer Sportuhr. Empfehlung: A. Ein Farbton, die mittlere Stufe ist das Blau der Route, die schwächste Stufe hält 3:1 gegen den Kartengrund. Die Begründungen stehen in `docs/tasks/080-claude-ergebnis-ansicht.md` unter "Rückfragen"
- Hängt an Paket: 080
- Antwort: A, "Routenblau, fünf Stufen" (Dima, 18.12.2026)

### 18.12.2026 GPX der Strecke im Repo
- Was: `Zurich Marató Barcelona1792749708470.gpx` ist eingecheckt, mit eigener Ausnahme in `.gitignore`. `scripts/new-race.ts` sagt, GPX bleiben draußen
- Warum: Die Rechte an Strecken der Veranstalter sind ungeklärt. Eine Datei aus dem Repo nehmen ist Löschen, das bleibt bei dir
- Optionen mit Empfehlung: A, GPX bleiben draußen und die eine Datei kommt aus dem Repo. B, GPX gehören ins Repo neben die Konfig. Empfehlung: A, die Regel steht schon im Code
- Hängt an Paket: 078, hält es nicht auf
- Antwort:

### 18.12.2026 OSM-Cache für das nächste Rennen
- Was: Darf ein Rennen-Paket mit `OSM_CACHE` in den Cache des Hauptordners schreiben (`.cache/osm/`, heute 42 und 37 MB für Barcelona und Hamburg)
- Warum: Laut `AGENTS.md` legt ein Agent außerhalb seines Ordners nichts an. Die Ausnahme musst du geben
- Optionen mit Empfehlung: A, ja, als Ausnahme im jeweiligen Rennen-Paket. Ein Abruf pro Rennen, danach entsteht die Szene ohne Netz neu. B, der Cache bleibt im Worktree und geht mit ihm verloren. Empfehlung: A
- Hängt an Paket: das Paket des nächsten Rennens, 078 hält es nicht auf
- Antwort:

### 18.12.2026 Avatar im HUD
- Was: Bekommt der Läufer im HUD ein Bild? Wenn ja, woher kommt es?
- Warum: Eine Spalte braucht eine Migration, ein Foto im Repo dein Einverständnis (DSGVO). Offen ist auch, ob ein Foto gemeint ist oder eine gezeichnete Figur wie im Video. Paket 065 hat keine echte Quelle gefunden und den Avatar nicht gebaut
- Optionen mit Empfehlung: A) Bilddatei pro Rennen im Repo, zum Beispiel `public/data/<slug>/avatar.webp`. B) Spalte `avatar_url` an `races` mit RLS-Fall. C) Kein Avatar. Empfehlung: A, wenn du ein Bild willst. Das braucht keine Migration und keinen Handgriff im echten Projekt. Dann fehlt nur noch die Datei von dir
- Hängt an Paket: noch keins. Roadmap, Phase 2, Schritt 12, Unterpunkt zu Paket 065
- Antwort:

### 18.12.2026 Wetter live: Migration, Edge Function und Zeitplan einspielen
- Was: Die acht Schritte aus `docs/tasks/031-claude-wetter-live.md`, Abschnitt "Ergebnis", ab "Für Dima, in dieser Reihenfolge": Migration `20261125000000_weather.sql` im SQL Editor, Punkt für Barcelona setzen, Edge Function `weather` mit Geheimnis deployen, Zeitplan alle 15 Minuten
- Warum: Migrationen im echten Projekt, Secrets und Deploys macht kein Agent. Ohne die Schritte bleibt die Wetterkarte auf der Rennseite leer. Echte Zeilen kommen erst ab 12.03.2027
- Optionen mit Empfehlung: Keine Wahl, ein Handgriff. Die Edge Function lief noch nie, auch nicht lokal. Plan deshalb die Probe aus Schritt 6 mit ein
- Hängt an Paket: keins. Roadmap, Phase 2, Schritt 12, Unterpunkt zu Paket 031
- Antwort: erledigt, läuft seit 25.11.2026. Am 23.12. im Projekt nachgesehen: Migration, Zeitplan und Function `weather` sind da

### 18.12.2026 Echter Login und je ein Schreibzugriff
- Was: Redirect-URLs im Supabase-Dashboard ergänzen, dich per Magic Link anmelden und je einmal schreiben: Einstellungen speichern, einen Split eintragen und wieder löschen, LiveTrack-Link setzen. Die Schritte stehen in `docs/tasks/032-claude-einstellungen.md` unter "Für Dima am echten Projekt"
- Warum: Logins und das Dashboard fasst nur du an. Daran hängen drei Vermerke in Phase 1 der Roadmap: Redirect-URLs und echter Login (Paket 032), Split-Eingabe mit deiner Anmeldung (Paket 028), einmal echt eintragen (Paket 032)
- Optionen mit Empfehlung: Keine Wahl, ein Handgriff. Start und Ziel nicht am echten Barcelona-Rennen testen oder danach zurücksetzen. Laut Nachtrag in Paket 032 hast du dich am 25.11. schon einmal angemeldet. Ob die Schreibzugriffe danach liefen, steht weder dort noch in der Roadmap.
- Hängt an Paket: keins. Roadmap, Phase 1, "Zwischenzeiten-Tabelle und Split-Eingabe" und "Einstellungen"
- Antwort: Login erledigt (22.12.2026). Der LiveTrack-Link entfällt. Offen: Einstellungen speichern, einen Split eintragen und wieder löschen

### 18.12.2026 Limit pro IP für anonyme Anmeldungen
- Was: Im Supabase-Dashboard unter Authentication, Rate Limits den Wert für anonyme Anmeldungen pro Stunde und IP ansehen
- Warum: Das Dashboard fasst nur du an
- Optionen mit Empfehlung: Keine Wahl, ein Handgriff. Aus Paket 051: nicht unter den Standard senken, weil sich am Renntag viele Zuschauer im Mobilfunknetz eine IP teilen. Eher erhöhen, zum Beispiel auf 100 pro Stunde. Anleitung in `docs/tasks/051-claude-turnstile.md`, Schritt 3
- Hängt an Paket: keins. Roadmap, Phase 1, Unterpunkt zu Paket 024
- Antwort:

### 18.12.2026 OG-Bild in WhatsApp prüfen
- Was: Nach dem Deploy auf `main` den Link zu einer Rennseite in WhatsApp teilen und nachsehen, ob Bild und Titel erscheinen
- Warum: `main` und Production fasst kein Agent an. `og:image` zeigt auf die Production-Domain, vorher lädt das Bild nicht
- Optionen mit Empfehlung: Keine Wahl, ein Handgriff. Erst möglich, wenn `phase-2` nach `main` gemerged ist
- Hängt an Paket: keins. Roadmap, Phase 4, Zeile zu Paket 055
- Antwort:
