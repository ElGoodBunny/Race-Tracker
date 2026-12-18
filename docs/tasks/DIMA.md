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
- Antwort:

### 18.12.2026 Echter Login und je ein Schreibzugriff
- Was: Redirect-URLs im Supabase-Dashboard ergänzen, dich per Magic Link anmelden und je einmal schreiben: Einstellungen speichern, einen Split eintragen und wieder löschen, LiveTrack-Link setzen. Die Schritte stehen in `docs/tasks/032-claude-einstellungen.md` unter "Für Dima am echten Projekt"
- Warum: Logins und das Dashboard fasst nur du an. Daran hängen drei Vermerke in Phase 1 der Roadmap: Redirect-URLs und echter Login (Paket 032), Split-Eingabe mit deiner Anmeldung (Paket 028), einmal echt eintragen (Paket 032)
- Optionen mit Empfehlung: Keine Wahl, ein Handgriff. Start und Ziel nicht am echten Barcelona-Rennen testen oder danach zurücksetzen. Laut Nachtrag in Paket 032 hast du dich am 25.11. schon einmal angemeldet. Ob die Schreibzugriffe danach liefen, steht weder dort noch in der Roadmap.
- Hängt an Paket: keins. Roadmap, Phase 1, "Zwischenzeiten-Tabelle und Split-Eingabe" und "Einstellungen"
- Antwort:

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
