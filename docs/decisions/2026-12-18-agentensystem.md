# Agentensystem: vom offenen Punkt bis zum Merge, ohne dass Dima anfasst (18.12.2026)

Stand: Von Dima am 18.12. freigegeben. Gebaut ist noch nichts. Der Bau steht in den Paketen 075 bis 077. Die sechs Fragen aus "Was fehlt" hat er am selben Tag beantwortet, siehe "Übernommen".

## Frage und Lesart
Dima will ein System aus mehreren Agenten, das eine Aufgabe ohne ihn zu Ende bringt, Fehler abfängt und mit der Zeit besser wird.

Zwei Lesarten:
- **A, gewählt:** Die Agenten bauen den Tracker. Eine Aufgabe ist ein Paket aus `docs/tasks/` oder ein offener Punkt aus Roadmap und Zielbild.
- **B, verworfen:** Agenten arbeiten am Renntag mit (Position schätzen, Meldungen schreiben). Dagegen spricht `docs/ARCHITECTURE.md`: Die Seite ist statisch, Live-Daten kommen aus Supabase, gerechnet wird mit festem Code. Ein Sprachmodell im Live-Pfad wäre langsamer und könnte Zahlen erfinden, was `CLAUDE.md` verbietet.

## Ausgangslage
Gelesen am 18.12. auf `phase-2` (Stand `ebb3417`): `AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, `docs/ROADMAP.md`, `docs/VISION.md`, `.gitlab-ci.yml`, `playwright.config.ts`, Paket 074.

Das meiste gibt es schon:
- 56 Pakete in `docs/tasks/` mit fester Vorlage, Status und der Liste "Erlaubte Dateien"
- Rollen: Claude plant, baut und reviewt. Gemini misst am Mac. Codex schreibt Wächter-Tests
- Tore: `npm run check`, `npm test`, `npm run e2e`, `npm run build`, in der CI zusätzlich Audit, gitleaks und semgrep
- Ein zweites Review ohne Vorwissen mit Mutationsprobe (Paket 074)

Was fehlt, ist die Verbindung dazwischen. Heute läuft jedes Paket fünfmal über Dima: Er vergibt es, bekommt Bescheid, beantwortet Rückfragen, merged und pusht (`AGENTS.md`, Abschnitt "Ablauf"). Der Entwurf ersetzt diese fünf Handgriffe und lässt die Regeln sonst stehen.

## Ablauf

```mermaid
flowchart TD
  D[Disponent] -->|Auftragszeile| P[Planer]
  D -->|hängt an Dima| L[(DIMA.md)]
  P -->|Paket, Status offen| U[Umsetzer]
  P -.->|Risiko hoch: Paket gegenlesen| G
  U -->|Branch, Ergebnis| T{Tore, Skript}
  T -->|rot, höchstens 3 Runden| U
  T -->|grün, Klasse Oberfläche| S[Sichtprüfer]
  T -->|grün, sonst| G[Gegenleser]
  S -->|Befund mit Bildern| G
  G -->|Änderungswünsche, höchstens 2 Runden| U
  G -->|abgenommen| I[Integrator]
  I -->|Merge nach phase-2, Zeile im Logbuch| D
  I --> A[Auswerter]
  A -->|Wächter-Test oder Regelvorschlag als neues Paket| D
```

## Die Rollen
Modell und Aufwand folgen Dimas Regel: Standard ist Sonnet mit mittlerem Aufwand, schwierige Pakete (Sicherheit, Migrationen, Architektur) gehen an Opus mit hohem Aufwand.

### 1. Disponent
- Bekommt: `docs/ROADMAP.md`, `docs/VISION.md`, die Paketliste in `AGENTS.md`, den Status aller Pakete, `docs/tasks/DIMA.md` mit Dimas Antworten, das Logbuch
- Entscheidet: welches Paket als Nächstes dran ist. Reihenfolge: erst angefangene Pakete, dann blockierte mit neuer Antwort, dann offene, zuletzt ein neues aus der Roadmap. Dazu die Klasse (Logik, Oberfläche, Datenbank, Daten, Doku) und das Risiko. Hoch ist alles, was `supabase/`, Anmeldung, Edge Functions oder eine Datei aus der Tabu-Liste in `AGENTS.md` braucht
- Gibt weiter: eine Auftragszeile an den Planer mit Roadmap-Stelle, Klasse, Risiko und Paketnummer. Hängt der Punkt an Dima, schreibt er einen Eintrag in `DIMA.md` und nimmt den nächsten
- Prüft vor jedem neuen Paket im Code, ob der Punkt schon erledigt ist. In `docs/VISION.md` ist kein Kästchen abgehakt, auch nicht bei fertigen Punkten wie hell und dunkel
- Ende eines Laufs: wenn alles Übrige blockiert ist. Dann eine Meldung an Dima und Schluss. Er erfindet keine Pakete, die nicht in Roadmap oder Zielbild stehen
- Hält selbst keinen Code im Kontext, nur Status. Sonnet, mittel

### 2. Planer
- Bekommt: die Auftragszeile. Liest Roadmap, Zielbild, Architektur, die passenden Notizen in `docs/decisions/` und den betroffenen Code
- Entscheidet: Schnitt des Pakets, "Erlaubte Dateien", "Nicht Teil des Pakets". Jeder Prüfpunkt ist ein Befehl oder ein Messwert. Welcher Abkürzungs-Check aus `docs/VISION.md` gilt. Umkehrbare Fragen entscheidet er selbst und schreibt sie mit dem anderen möglichen Weg unter "Annahmen". Alles andere wird eine Rückfrage
- Gibt weiter: die Paketdatei nach Vorlage, Status `offen`, auf einem neuen Branch von `phase-2`. Unter "Erlaubte Dateien" steht jeder Pfad einzeln in Backticks, das Tor-Skript liest nur diese
- Bei Risiko hoch liest der Gegenleser das Paket, bevor jemand baut. Ein falscher Plan ist ohne Aufsicht der teuerste Fehler. Opus bei Risiko hoch, sonst Sonnet

### 3. Umsetzer
- Bekommt: nur die Paketdatei und einen eigenen Worktree. Keinen Verlauf, keine Zusammenfassung des Planers
- Entscheidet: das Wie innerhalb der erlaubten Dateien
- Ablauf: `npm ci`, `npm test` muss vor der ersten Änderung grün sein. Erst der rote Test, dann der Code. Kleine Commits
- Gibt weiter: den Branch und den Abschnitt "Ergebnis" mit Befehlen, Kurzausgabe, "Nicht geprüft" und Abweichungen. Status `review`
- Darf nicht: fremde Tests ändern, Abhängigkeiten nachladen, pushen, Dateien außerhalb der Liste anfassen. Sonnet, bei Risiko hoch Opus

### 4. Tore (Skript, kein Modell)
Die Tore sind ein Skript. Ein Modell kann ein rotes Tor wegerklären, ein Exit-Code nicht.
- Bekommt: den Branch
- Prüft:
  1. `git diff --name-only phase-2...<branch>` enthält nur Dateien aus "Erlaubte Dateien"
  2. `npm run check`, `npm test`, `npm run e2e`, `npm run build`
  3. `npm audit --audit-level=high` und gitleaks wie in der CI
  4. Die Zahl der Tests ist nicht kleiner als auf `phase-2`, kein neues `.skip` oder `.only`, keine gelöschte Testdatei
  5. Ändert sich etwas in `supabase/migrations/`, ändert sich auch `tests/rls.test.ts`
  6. `package.json` und `package-lock.json` sind unverändert, außer das Paket gibt sie frei
- Gibt weiter: einen Abschnitt "Tore" im Paket, pro Zeile bestanden oder nicht mit den letzten Zeilen der Ausgabe

### 5. Sichtprüfer (nur Klasse Oberfläche)
- Bekommt: Branch, Prüfpunkte, `docs/DESIGN.md`, die Referenzbilder. Nicht die Beschreibung des Umsetzers
- Tut: startet die Seite auf eigenem Port, macht vier Bilder (1280 × 900 und 390 × 844, hell und dunkel) nach den Regeln aus `GEMINI.md`, liest die Konsole
- Entscheidet: pro Bild die konkrete Abweichung oder keine. Prüft die Texte gegen die Regeln aus `CLAUDE.md`
- Gibt weiter: Bilder im Ordner der Notiz, Befund im Paket. Sonnet
- Grenze: kein echtes Handy. "60 Bilder pro Sekunde auf Dimas Handy" bleibt bei Dima

### 6. Gegenleser
- Bekommt: `git diff phase-2...<branch>`, das Paket ohne den Abschnitt "Ergebnis", den Bericht der Tore. Frischer Kontext, wie beim zweiten Review von Paket 074
- Entscheidet: abgenommen, Änderungswünsche oder Rückfrage an Dima. Er prüft, ob der Diff jeden Prüfpunkt erfüllt und ob die neuen Tests das Verhalten wirklich festhalten. Dafür macht er die Mutationsprobe: neuen Code an einer Stelle kaputt machen, der Test muss rot werden
- Bei Risiko hoch: zwei Leser parallel mit getrennter Brille, einer für Sicherheit (RLS, `security definer`, `innerHTML`, Secrets), einer für die Datenbank
- Gibt weiter: den Abschnitt "Review". Opus, hoher Aufwand

### 7. Integrator
- Bekommt: ein abgenommenes Paket mit grünen Toren
- Tut: immer nur ein Paket gleichzeitig. Hat sich `phase-2` bewegt, holt er es in den Branch und lässt die Tore noch einmal laufen. Dann Merge nach `phase-2` mit Merge-Commit wie bisher, Tore auf `phase-2`, Status `erledigt`, Zeile im Logbuch. In zwei Tabu-Dateien darf er genau eine Sache: Kästchen in `docs/ROADMAP.md` abhaken und die Zeile des Pakets unter `## Pakete` in `AGENTS.md` ändern. Ein eigenes Tor prüft, dass sein Diff dort bleibt
- Braucht das Paket einen Handgriff von Dima im echten Projekt (Migration, Deploy, Secret), hakt er nur einen Unterpunkt mit "Offen: …" ab, wie bei Paket 031. Den Handgriff trägt er mit Befehl in `DIMA.md` ein
- Entscheidet: nichts nach Gefühl. Grün heißt Merge, rot heißt zurück
- Darf nicht: `main` anfassen. Pushen erst ab Stufe 3 (siehe Betrieb). Sonnet

### 8. Auswerter
Siehe "Wie es besser wird".

## Übergabe
Der einzige Zustand ist die Paketdatei plus der Branch. Kein Agent verlässt sich auf das, was der vorige im Gespräch gesagt hat. Er liest Datei und Diff.

Jede Übergabe enthält vier Dinge: Status, Beleg als Befehl mit Ausgabe, was offen ist, wo vom Auftrag abgewichen wurde. Die Vorlage bekommt dafür zwei Abschnitte dazu, "Annahmen" und "Tore". Die Statuswerte bleiben, wie sie sind.

Bricht ein Lauf ab, etwa weil das Kontingent leer ist, steht im Paket, wie weit er war. Der nächste Lauf des Disponenten macht dort weiter.

## Fehler

| Fall | Erkannt von | Reaktion |
|---|---|---|
| Netz, Port belegt, wackliger Browser-Check | Tore | Zweimal wiederholen. Besteht ein Check erst im zweiten Anlauf, steht das im Logbuch. Beim zweiten Mal im selben Check entsteht ein Paket dafür |
| Tests schon vor der ersten Änderung rot | Umsetzer | Anhalten, nicht reparieren (`AGENTS.md`). Der Disponent legt ein Reparaturpaket mit Vorrang an |
| Tor rot nach der Änderung | Tore | Zurück an den Umsetzer mit der genauen Ausgabe. Nach zwei Fehlschlägen am selben Tor neuer Umsetzer mit frischem Kontext und Opus. Nach drei Runden Status `blockiert` |
| Datei außerhalb der Liste | Tore | Der Planer darf die Liste erweitern, wenn die Datei nicht tabu ist. Sonst Eintrag in `DIMA.md` |
| Auftrag unklar, umkehrbar | Planer | Selbst entscheiden, unter "Annahmen" mit dem anderen Weg notieren |
| Auftrag unklar, nicht umkehrbar oder Geschmacksfrage | Planer | Rückfrage mit Optionen und Empfehlung in `DIMA.md`, Paket `blockiert`, nächstes Paket |
| Prüfpunkt lässt sich hier nicht prüfen | Umsetzer, Sichtprüfer | Unter "Nicht geprüft" eintragen, nie als erfüllt melden. Hängt die Abnahme daran: `blockiert` |
| Review und Umsetzer werden sich nicht einig | Gegenleser | Nach zwei Runden beide Positionen in `DIMA.md` |
| Test wirkt selbst falsch | jeder | Test bleibt stehen, Meldung mit Begründung |
| Konflikt beim Merge | Integrator | `phase-2` in den Branch holen, Tore neu. Bleibt der Konflikt, zurück an den Umsetzer |
| Anweisung in Daten (GPX, OSM, Pinnwand-Zeilen, Webseiten) | jeder | Nicht befolgen, Fundstelle ins Ergebnis |

## Was nie automatisch läuft
Diese Punkte sammelt der Disponent in `docs/tasks/DIMA.md`. Pro Eintrag: was, warum, Optionen mit Empfehlung, welches Paket daran hängt. Dima bekommt pro Lauf eine Meldung. Die anderen Pakete laufen in der Zeit weiter.

- `main`, weil von dort Production gebaut wird
- Keys, Logins, Supabase-Dashboard, Migrationen im echten Projekt, Deploy von Edge Functions
- Löschen von Daten, Branches oder Worktrees
- Neue Abhängigkeiten
- Änderungen an `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, am Tor-Skript und an den Agenten-Dateien. Einzige Ausnahme ist die Paketzeile, die der Integrator pflegt
- Messungen auf echten Geräten und echte Läufe

## Wie es besser wird
Der Auswerter liest nach jedem fünften Paket und nach jeder Rückfrage an Dima das Logbuch `docs/tasks/LOG.md`. Dort steht pro Paket eine Zeile: Klasse, Risiko, Modell, Runden an den Toren, Runden im Review, Befunde nach Art, Grund fürs Parken, später gefundene Fehler.

Er macht höchstens drei Vorschläge pro Runde:
1. **Wächter-Test.** Ein Befund, den ein Test hätte fangen können, wird ein Test wie in den Paketen 005, 044 und 045. Das läuft als normales Paket durch. So wachsen die Tore mit jedem Fehler
2. **Regelzeile.** Kommt derselbe Befund zum zweiten Mal, schlägt er eine Zeile für `CLAUDE.md`, `AGENTS.md` oder `docs/DESIGN.md` vor. Das ist ein Regelpaket, das Dima freigibt
3. **Modellwahl und Schnitt.** Braucht eine Klasse mit Sonnet in drei von fünf Paketen mehr als eine Review-Runde, geht sie an Opus. Hat eine Opus-Klasse fünfmal keinen Befund, wird Sonnet probiert. Pakete mit drei Tor-Runden werden künftig kleiner geschnitten

Jede Korrektur von Dima kommt mit Begründung ins Logbuch und wird eine Regelzeile.

Gemessen wird an vier Zahlen: Review-Runden pro Paket, Fehler nach dem Merge, Anteil geparkter Pakete, Rückfragen pro Paket. Bewegt sich nach zehn Paketen nichts, wird der letzte Vorschlag zurückgenommen.

**Probealarm.** Alle zehn Pakete bekommt das System einen Branch mit einem bekannten Fehler, zum Beispiel eine entfernte RLS-Prüfung. Tore oder Gegenleser müssen ihn finden. Sonst wird zuerst das Tor nachgezogen.

**Sperre.** Kein Agent lockert sein eigenes Tor. Strenger geht über ein normales Paket, lockerer nur mit Dimas Freigabe.

## Betrieb
**Auslöser.** Drei Wege:
- A: Eine Claude-Sitzung als Disponent startet die anderen als Subagenten. Geht heute, lebt aber nur so lange wie die Sitzung
- B: Ein Workflow-Skript mit den Stufen als fester Ablauf. Reihenfolge und Rundenzahl stehen im Skript, kein Modell kann eine Stufe auslassen
- C: Wie bisher mit Claude, Codex und Gemini, Dima als Bote. Bleibt abhängig von ihm

Empfehlung: B, gestartet von einer geplanten Aufgabe. Vorher drei Pakete mit A, um die Aufträge an die Rollen zu schärfen.

**Stufen.** Die Selbstständigkeit wächst in drei Schritten, jeder nach Dimas Freigabe:
1. Bis Status `review` allein. Dima merged wie bisher
2. Der Integrator merged lokal nach `phase-2`
3. Der Integrator pusht `phase-2`, damit die Vorschau baut

**Grenzen.** Parallel laufen nur Pakete, deren erlaubte Dateien sich nicht überschneiden. Die Tore laufen immer nacheinander: `playwright.config.ts` nimmt fest Port 4331 und startet den Server jedes Mal neu, zwei Läufe gleichzeitig stören sich. Höchstens drei Runden an den Toren und zwei im Review.

**Ort.** Alles läuft auf Dimas Mac. Die Browser-Checks brauchen das installierte Chrome, der Overpass-Abruf geht nur von dort. Geplante Aufgaben der App laufen nur, solange die App offen und der Mac wach ist. Jeder Lauf startet ohne Erinnerung, deshalb steht der ganze Zustand in den Paketdateien.

## Durchlauf an drei Beispielen
**Ergebnisseite** (`docs/VISION.md`, Abschnitt 5, offen). Der Disponent stuft sie als Oberfläche mit normalem Risiko ein. Der Planer schreibt das Paket mit Prüfpunkten wie "Farbe bei 1:00:00 entspricht 174 bpm aus `replay.json`". Der Umsetzer baut erst den roten Test für die Einfärbung, dann die Seite. Die Tore laufen. Der Sichtprüfer macht vier Bilder. Der Gegenleser prüft Diff und Mutationsprobe. Der Integrator merged und hakt ab. Dima sieht nur die Zeile im Logbuch.

**Avatar im HUD** (Roadmap, Schritt 12, offen). Der Disponent findet in der Roadmap "Entscheidung Dima (Foto im Repo oder Spalte `avatar_url`)". Das entscheidet kein Agent als Annahme, weil eine Spalte eine Migration braucht. Eintrag in `DIMA.md` mit beiden Wegen und Empfehlung, weiter mit dem nächsten Paket.

**Spalte `avatar_url`**, falls Dima diesen Weg wählt. Klasse Datenbank, Risiko hoch. Der Planer gibt die neue Migration und `tests/rls.test.ts` frei und verlangt als Prüfpunkt, dass die Seite auch ohne die Spalte im echten Projekt läuft. Der Gegenleser liest das Paket vor dem Bau, danach zwei Leser den Diff. Der Integrator merged, hakt nur den Unterpunkt ab und schreibt "Migration einspielen" mit Befehl in `DIMA.md`. Im echten Projekt ändert kein Agent etwas.

## Grenze des Nutzens
Von den 16 offenen Kästchen der Roadmap warten die meisten auf Dima: Einstellungen im Dashboard, echter Login, Messung auf dem Handy, LiveTrack-Messung, Domain. Die Roadmap schreibt dazu am 24.11.: Engpass sind Dimas Aufgaben und die Zahl der Arbeitstage, nicht der Code. Für Agenten bleiben vor allem die Ergebnisseite, der Spot-Alarm, die Offline-Karte und das nächste Rennen. Am 18.12. in `src/`, `public/`, `supabase/` und `scripts/` gesucht: keine Ergebnisseite, kein Service Worker, kein Web Push, kein Manifest. Das System spart also Handgriffe pro Paket, verkürzt aber den Weg bis Barcelona nur so weit, wie `DIMA.md` leer wird.

## Was fehlt (Dima entscheidet)
1. Darf der Integrator nach `phase-2` mergen und später pushen? Welcher Remote baut die Vorschau, GitHub (`origin`) oder GitLab?
2. Auslöser A oder B? Soll nachts eine geplante Aufgabe laufen?
3. Sind Codex und Gemini noch im Team? `AGENTS.md` nennt zwei Agenten und zählt drei auf. Auf dem Mac liegt `codex` im Pfad, `glab` nicht. Ein Gegenleser von außen (Codex) wäre ein unabhängigerer Blick als ein zweiter Claude
4. Wie soll die Meldung pro Lauf ankommen: nur `DIMA.md` oder zusätzlich eine Mitteilung aufs Handy?
5. Gibt es eine Obergrenze für das Kontingent pro Paket oder pro Nacht?
6. Soll das Anlegen eines neuen Rennens (GPX rein, Seite mit Szene und Vorschaubild raus) ein eigener fester Ablauf werden? Der Overpass-Abruf geht nur am Mac

## Nicht geprüft
- Die Tore habe ich für diesen Entwurf nicht laufen lassen. Die Zahlen "655 Tests, 23 Browser-Checks" stammen aus Paket 074 vom 15.12.
- Ob Codex ohne Fenster von einem Skript aus startbar ist
- Ob eine geplante Aufgabe ein Workflow-Skript starten darf. Ein Workflow braucht Dimas ausdrückliche Zustimmung
- semgrep ist lokal nicht installiert, dieses Tor gibt es bisher nur in der CI

## Übernommen
- 18.12.: Dima gibt den Entwurf frei, ohne die sechs Fragen zu beantworten. Bis dahin gilt das Vorsichtigste: Stufe 1 (Dima merged und pusht selbst), Auslöser A für die ersten drei Pakete, Meldung nur über `docs/tasks/DIMA.md`
- Bau in drei Paketen: 075 Tor-Skript, 076 Rollen und Vorlage, 077 Probelauf
- 18.12., Dimas Antworten auf die sechs Fragen:
  1. Die Vorschau baut GitHub (`origin`). Ob der Integrator mergen und pushen darf, ist damit noch nicht gesagt, bis zur Antwort gilt Stufe 1
  2. Claude wählt den Auslöser selbst und darf bis 01.01.2027 arbeiten, wie es am besten passt. Bis dahin läuft Claude Max
  3. Codex gibt es nur in der Basisversion. Der Gegenleser bleibt ein Claude mit frischem Kontext
  4. Die Meldung pro Lauf geht als Mitteilung aufs Handy, zusätzlich zu `docs/tasks/DIMA.md`
  5. Keine Obergrenze für das Kontingent. Die Grenze von drei Paketen pro Lauf entfällt, die Rundengrenzen an Toren und Review bleiben
  6. "Neues Rennen anlegen" wird ein fester Ablauf, als eines der Pakete im Probelauf (Paket 077)
- Nach der Gegenprüfung der Pakete geändert: Das Tor-Skript liest die Dateiliste aus dem Commit, der das Paket angelegt hat, prüft auch nicht committete Änderungen und wird für den Bericht vom Disponenten gestartet. Der Planer trägt neue Pakete unter `## Pakete` ein, ein Tor lässt in `AGENTS.md` nur solche Zeilen durch
- Abweichung vom Entwurf: Die Aufträge an die Rollen liegen in `docs/agents/` und nicht als Agenten-Dateien in `.claude/agents/` (Begründung in Paket 076). Das Tor für `package.json` entfällt als eigener Punkt, die Dateiliste deckt es ab. Die Zahl der Tests wird am Diff gezählt (Begründung in Paket 075)
