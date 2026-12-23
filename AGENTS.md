# Teamregeln für Agenten

An diesem Repo arbeiten zwei Agenten, beide auf Dimas Mac. Dima vergibt die Pakete und entscheidet bei Rückfragen. Wer merged, steht unter "Ablauf". Lies diese Datei ganz, bevor du etwas tust.

## Wer was macht
- **Claude** (Claude Code): Lead. Plant, schreibt die Pakete in `docs/tasks/`, entscheidet Architektur und Design. Besitzt die Kernmodule in `src/lib/`, Supabase, RLS und Security sowie die schwierigen 3D-Teile. Reviewt jedes Paket, bevor es gemerged wird.
- **Gemini** (Gemini 4 Hydrogen in Antigravity): Sichtprüfungen im Browser, Messungen, Skripte am Mac laufen lassen (OSM, Garmin LiveTrack). Ändert keinen Code in `src/`, außer das Paket erlaubt es ausdrücklich. Zusätzliche Regeln in `GEMINI.md`.
- **Codex** (OpenAI Codex): Tests und Prüfskripte, die Regeln aus der Roadmap festnageln (Datenschutz, Budget, Farben). Schreibt nur Testcode in `tests/` und `e2e/`, ändert keinen Code in `src/`, außer das Paket erlaubt es ausdrücklich.
- Gemini und Codex treffen keine Architektur- oder Designentscheidungen und haben höchstens ein Paket gleichzeitig.
- **Dima**: einziger, der Keys, Logins, das Supabase-Dashboard, GitLab und Zahlungen anfasst. Bei GitHub gibt es eine Ausnahme: Der Integrator pusht `phase-2` zu `origin` (Dima, 18.12.: "claude darf auch in mein github account mergen").

## Wo du arbeitest
- Basis ist der Branch `phase-2`. `main` ist veraltet: nie davon abzweigen, nie dorthin mergen.
- Jeder Agent hat einen eigenen Ordner (Git-Worktree). Alle Ordner teilen dasselbe Repo, Commits in einem Ordner sind in den anderen sofort sichtbar.
  - Claude: `~/Desktop/Dev/Race Tracker` (Hauptordner)
  - Gemini: `~/Desktop/Dev/race-tracker-gemini`
  - Codex: `~/Desktop/Dev/race-tracker-codex`
- Dima legt deinen Ordner an. Den Branch für ein neues Paket legt Claude dort an, auf Basis von `phase-2` und nur, wenn der Ordner keine offenen Änderungen hat. Sonst arbeite nur in deinem Ordner, wechsle dort nicht den Branch und fass die anderen Ordner nicht an.
- `Claude outputs/` und `brag-output/` im Hauptordner gehören nicht zum Projekt. Ignorieren.

## Bevor du anfängst
1. Lies `CLAUDE.md`. Alle Regeln dort gelten für dich genauso (Arbeitsregeln, Design und Texte, Sicherheit). Wo diese Datei abweicht, steht es hier unter "Ablauf".
2. Lies dein Paket in `docs/tasks/`. Arbeite nur an Paketen, bei denen du Besitzer bist und der Status `offen` ist oder der Disponent dir das Paket für eine weitere Runde gibt. Setz den Status auf `in Arbeit` und committe das. Unter "Erlaubte Dateien" steht jeder Pfad einzeln in Backticks, weil `scripts/gate.ts` nur diese liest.
3. Prüf, ob Teile des Pakets im Code schon erledigt sind. Dann nicht nochmal bauen, sondern im Ergebnis vermerken.
4. Einmal `npm ci` in deinem Ordner, dann `npm test`. Alles muss grün sein, bevor du etwas änderst. Ist es das nicht: anhalten und melden.

## Grenzen
- Ändere nur Dateien, die im Paket unter "Erlaubte Dateien" stehen. Brauchst du eine andere: anhalten, unter "Rückfragen" begründen, Status `blockiert`.
- Ohne Freigabe im Paket tabu: bestehende Dateien in `src/lib/`, `supabase/migrations/`, `tests/rls.test.ts`, `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `docs/ARCHITECTURE.md`, `docs/VISION.md`, `docs/ROADMAP.md`, `legacy/`, `package.json`, `package-lock.json`, `.gitlab-ci.yml`, `.github/`, `wrangler.jsonc`, `tsconfig.json`, `scripts/gate.ts`, `scripts/lib/gate.ts`, `vitest.config.ts`, `playwright.config.ts`, `docs/agents/`.
- Keine neuen Abhängigkeiten, auch keine Werkzeuge per `npx` nachladen, außer das Paket sagt es.
- Keine Secrets, Keys oder Logins anfassen oder anfordern. Braucht ein Schritt so etwas: anhalten und Dima fragen.
- Kein `git add -A` oder `git add .`, nur die eigenen Dateien gezielt stagen. Kein Push, kein Force, kein Rebase, kein Merge. Einzige Ausnahme ist der Integrator, siehe "Ablauf ohne Dima".
- Wird ein Test rot, den du nicht angefasst hast: nicht reparieren, sondern melden.
- Nichts erfinden. Kannst du einen Prüfpunkt nicht selbst prüfen, schreib das ins Ergebnis, statt ihn als erfüllt zu melden.

## Auf Dimas Mac
Deine Befehle wirken auf seinen Rechner, nicht auf eine Sandbox.
- Nichts außerhalb deines Ordners anlegen, ändern oder löschen. Löschen in deinem Ordner nur in `.cache/` und nur, wenn das Paket es verlangt.
- Keine globalen Installationen (`npm -g`, `brew`, `pip`).
- Netzwerk nur für `npm ci` und das, was das Paket verlangt. Öffentliche Server wie Overpass: ein Lauf, keine Schleifen.
- Im Browser nur `localhost` und Seiten, die das Paket nennt. Keine Logins, keine Formulare auf fremden Seiten.
- Läuft schon ein Dev-Server (zum Beispiel von Claude), nimmt Astro einen anderen Port. Nimm die Adresse, die `npm run dev` ausgibt.
- Dein Kontingent ist knapp: früh und oft committen, das Ergebnis im Paket laufend nachtragen. Geht das Kontingent mitten im Paket aus, steht dort, wie weit du bist, und der nächste Lauf macht dort weiter.

## Ablauf
1. Kleine Commits auf deinem Branch. Commit-Nachrichten wie im Repo üblich: `feat: …`, `fix: …`, `test: …`, `docs: …`, auf Deutsch. Vor jedem Commit, der Code betrifft, `npm run check` und `npm test`.
2. Am Ende im Paket den Abschnitt "Ergebnis" ausfüllen: was erledigt ist, wie geprüft (Befehle und Ausgabe in Kurzform), was offen ist, wo du vom Auftrag abgewichen bist. Status `review`, committen. Dann Dima Bescheid geben, im Ablauf ohne Dima dem Disponenten.
3. Nicht pushen, keinen Merge Request öffnen. Claude reviewt deinen Branch direkt im gemeinsamen Repo (`git diff phase-2...<dein-branch>`).
4. Änderungswünsche stehen danach im Paket unter "Review". Im selben Branch umsetzen, wieder Status `review`.
5. Dima merged und pusht nur noch, was kein Integrator abgenommen hat (siehe "Ablauf ohne Dima"). Abweichend von `CLAUDE.md`: ein Branch pro Paket, nicht pro Phase. Die Roadmap pflegt Claude.

## Ablauf ohne Dima
Seit dem 18.12.2026 darf ein Paket von Claude ohne Dima bis zum Merge laufen. Jede Rolle ist ein eigener Agent mit frischem Kontext. Er liest seine Datei aus `docs/agents/`, diese Datei, `CLAUDE.md` und das Paket.
- Rollen: Disponent, Planer, Umsetzer, Sichtprüfer, Gegenleser, Integrator, Auswerter. Aufträge in `docs/agents/<rolle>.md`.
- Tore: `scripts/gate.ts` prüft den Branch und schreibt den Abschnitt `## Tore` ins Paket. Der Lauf, der zählt, kommt vom Disponenten. Kein Agent schreibt den Abschnitt von Hand oder lockert ein Tor.
- Rückfragen: Was kein Agent entscheiden darf, trägt der Disponent mit Optionen und Empfehlung in `docs/tasks/DIMA.md` ein. Das Paket wartet mit Status `blockiert`, die anderen laufen weiter.
- Der Planer trägt ein neues Paket unter `## Pakete` ein. Sonst ändert er hier nichts. Auf seinem Branch stehen nur die Paketdatei und diese Zeile.
- Vor dem Bau merged der Integrator diesen Stand nach `phase-2`, ohne Tore und ohne Push. Die Liste "Erlaubte Dateien" gilt so, wie sie auf `phase-2` steht. Erweitert wird sie auf demselben Weg.
- Der Integrator holt `phase-2` in den Branch und merged abgenommene Pakete mit grünen Toren nach `phase-2`. Er hakt in `docs/ROADMAP.md` ab, setzt die Paketzeile hier auf erledigt und pusht mit `git push origin phase-2` (Dima, 18.12.).
- Der Disponent schreibt `docs/tasks/DIMA.md` und `docs/tasks/LOG.md` auf `phase-2`, ohne Push.
- Für alle anderen Rollen gelten "Kein Push, kein Merge" und die Tabu-Liste unter "Grenzen" weiter. `main`, der Remote `gitlab`, Force-Push und das Löschen von Branches oder Worktrees bleiben bei Dima.

## Vorlage für ein Paket
```
# <nr> <Titel>
Besitzer: claude | gemini
Status: offen | in Arbeit | blockiert | review | erledigt
Branch: <agent>/<nr>-<kurzname>
Roadmap: <Phase und Schritt>

## Worum es geht
## Auftrag
## Erlaubte Dateien
## Prüfpunkt
## Nicht Teil des Pakets
## Annahmen
## Rückfragen
## Ergebnis
## Tore
## Review
```

## Pakete
- 001 Liste "Als Nächstes" (Phase 2, Schritt 11): claude, erledigt
- 002 Sichtprüfung Streckenband und Läufer auf `/dev/live` (Phase 2, Schritte 7 und 9): gemini, erledigt
- 003 Budget Barcelona, Detailstufe der Stadt (Phase 2, Schritt 5b): claude, erledigt
- 004 Bäume (Phase 2, Schritt 6): claude, erledigt
- 005 Mischquelle (Phase 2, Schritt 13 ohne Replay-Steuerung): claude, erledigt
- 006 Bedienleiste der Kamera (Phase 2, Schritt 8): claude, erledigt
- 007 HUD und Panel (Phase 2, Schritt 12): claude, erledigt
- 008 Labels (Phase 2, Schritt 10): claude, erledigt
- 009 Läufer vor den Pins (Phase 2, Schritt 9): claude, erledigt
- 010 Pfeile im Streckenband (Phase 2, Schritt 7): claude, erledigt
- 011 Nachprüfung Läufer, Pins und Streckenband auf `/dev/live` (Phase 2, Schritte 7 und 9): claude (von gemini übernommen), erledigt, `docs/tasks/011-gemini-nachpruefung-live.md`
- 012 "Als Nächstes" im Panel (Phase 2, Schritt 11): claude, erledigt
- 013 Ansicht auf die freie Fläche (Phase 2, Schritt 12): claude, erledigt
- 014 Zoom mit zwei Fingern beim Folgen (Phase 2, Schritt 8): claude, erledigt
- 015 Konfetti in der richtigen Größe (Phase 2, Schritt 11): claude, erledigt
- 017 3D-Ansicht in der Rennseite (Phase 2, Schritte 15 und 13): claude, erledigt
- 018 Datenschicht Supabase (Phase 1): claude, erledigt
- 019 Fehlertexte (Phase 1): claude, erledigt
- 021 Funktionsrechte (Phase 1, Supabase): claude, erledigt
- 024 Pinnwand mit Gast-Anmeldung (Phase 1): claude, erledigt
- 025 Cheering Spots aus Supabase (Phase 1): claude, erledigt
- 026 Gesehen-Button (Phase 1): claude, erledigt
- 027 Statuskarte (Phase 1): claude, erledigt
- 028 Zwischenzeiten (Phase 1): claude, erledigt
- 029 Hero mit Phase (Phase 1): claude, erledigt
- 030 Wetter im HUD, Replay (Phase 2, Schritt 12): claude, erledigt
- 031 Wetter live über Supabase (Phase 2, Schritt 12): claude, erledigt
- 032 Einstellungen und Split-Eingabe (Phase 1): claude, erledigt
- 033 Navigation, FAQ, Abschluss (Phase 1): claude, erledigt
- 034 Spot per Tippen, 2D-Karte als Ersatz (Phase 1): claude, erledigt
- 035 Strecke am Meer, Wasserstellen per Konfig, Budget (Phase 3): claude, erledigt
- 036 Feinere Kacheln im Folgemodus (Phase 3, Budget): claude, erledigt
- 037 LiveTrack-Messung bei einem Trainingslauf (Phase 2b): gemini, überholt durch die Messung vom 03.12., `docs/tasks/037-gemini-livetrack-messung.md`
- 038 Spots: Zuschauer, mehrere Konfetti, Name beim Antippen (Phase 2, Schritt 11): claude, erledigt
- 039 Läufer in der Übersicht (Phase 2, Schritt 9): claude, erledigt
- 040 km-Marken im Folgemodus (Phase 2, Schritt 10): claude, erledigt
- 041 Labels am Rand (Phase 2, Schritt 10): claude, erledigt
- 042 Sagrada Família als Wahrzeichen (Phase 2, Schritt 14): claude, erledigt
- 043 Sagrada Família mit Gaudís Formen (Phase 2, Schritt 14): claude, erledigt
- 005 Datenschutz-Wächter (Phase 1 und 4): codex, erledigt, `docs/tasks/005-codex-datenschutz-waechter.md`
- 044 Bundle-Wächter (Phase 2, Schritt 15): codex, erledigt, `docs/tasks/044-codex-bundle-waechter.md`
- 045 Wächter für die Szenendaten (Phase 2, Schritt 4b): codex, erledigt, `docs/tasks/045-codex-szenen-budget.md`
- 046 Themenwechsel in 3D (Phase 2, Schritt 5): codex, erledigt, `docs/tasks/046-codex-themenwechsel-3d.md`
- 047 Kamera am Wahrzeichen (Phase 2, Schritt 14): claude, erledigt
- 048 Live-Client: Telemetrie auf der Rennseite (Phase 2b): claude, erledigt, `docs/tasks/048-claude-live-client.md`
- 051 Turnstile-CAPTCHA für Gäste (Phase 1): claude, erledigt, `docs/tasks/051-claude-turnstile.md`
- 052 Replay-Schreiber nach `telemetry` (Phase 2b): claude, erledigt, `docs/tasks/052-claude-replay-schreiber.md`
- 053 Strecke am Meer als Band in 3D und 2D (Phase 3): claude, erledigt, `docs/tasks/053-claude-meer-band.md`
- 054 Startnummer als Textur (Phase 2, Schritt 9): claude, erledigt, `docs/tasks/054-claude-startnummer.md`
- 055 OG-Bild pro Rennen (Phase 4): claude, erledigt, `docs/tasks/055-claude-og-bild.md`
- 057 Turnstile beim Login per Magic Link (Phase 1): claude, erledigt, `docs/tasks/057-claude-magiclink-captcha.md`
- 058 Checkpoints in 3D, Startnummer im HUD aus Supabase (Phase 2b): claude, erledigt, `docs/tasks/058-claude-live-checkpoints.md`
- 059 Laufanimation passt zum Tempo (Phase 2, Schritt 9): claude, erledigt, `docs/tasks/059-claude-laufanimation.md`
- 060 Telemetrie-Status in den Einstellungen (Phase 2b): claude, erledigt, `docs/tasks/060-claude-telemetrie-status.md`
- 061 Wasserstellen für Barcelona (Phase 3): claude, erledigt, `docs/tasks/061-claude-wasserstellen.md`
- 062 Rennname statt "Dima läuft …" in Navigation und OG-Bild (Phase 4): claude, erledigt
- 063 Supabase nachladen, Bundle-Budget (Phase 2, Schritt 15): claude, erledigt, `docs/tasks/063-claude-supabase-nachladen.md`
- 064 Wasserstellen auf Karte und in 3D, FAQ-Liste (Phase 3): claude, erledigt, `docs/tasks/064-claude-wasserstellen-anzeige.md`
- 065 HUD: Startzeit, letzter Split, Live-Punkt (Phase 2, Schritt 12): claude, erledigt, `docs/tasks/065-claude-hud-rest.md`
- 066 Folgemodus unter 120.000 Dreiecken (Phase 2, Budget): claude, erledigt, `docs/tasks/066-claude-folgemodus-budget.md`
- 067 Elbphilharmonie (Hamburg-Wahrzeichen): claude, erledigt, `docs/tasks/067-claude-elbphilharmonie.md`
- 071 Revision vor der Beta: claude, erledigt, `docs/decisions/2026-12-02-revision.md`
- 072 Handy als Quelle, Backup zu LiveTrack (Phase 2b): claude, erledigt, `docs/tasks/072-claude-handy-quelle.md`
- 073 Connect-IQ-Datenfeld, Uhr als Quelle mit Puls (Phase 2b): claude, blockiert, `docs/tasks/073-claude-connectiq-datenfeld.md`
- 074 Puls und Splits über einen Quellenwechsel behalten (Phase 2b): claude, erledigt, `docs/tasks/074-claude-quellenwahl.md`
- 075 Tor-Skript (Arbeitsweise, `docs/decisions/2026-12-18-agentensystem.md`): claude, erledigt, `docs/tasks/075-claude-tor-skript.md`
- 076 Rollen und Vorlage (Arbeitsweise): claude, erledigt, `docs/tasks/076-claude-rollen.md`
- 077 Probelauf mit drei Paketen (Arbeitsweise): claude, in Arbeit, `docs/tasks/077-claude-probelauf.md`
- 078 Neues Rennen anlegen (Phase 3): claude, gebaut, grüner Basislauf am Mac offen, `docs/tasks/078-claude-neues-rennen.md`
- 079 Ergebnisseite: Abschnitte und Stufen (VISION 5): claude, erledigt, `docs/tasks/079-claude-ergebnis-logik.md`
- 080 Ergebnisseite: eingefärbte Strecke (VISION 5, nach 079): claude, erledigt, `docs/tasks/080-claude-ergebnis-ansicht.md`
- 081 Google-Anmeldung und Meldungen bei Meilensteinen (Phase 4): claude, erledigt, `docs/tasks/081-claude-gaeste-push.md`
- 082 Sagrada Família, Detailmodell aus der Nähe (Phase 2, Schritt 14): claude, erledigt, `docs/tasks/082-claude-sagrada-detail.md`
- 083 Torre Glòries und Arc de Triomf, detaillierter (Phase 2, Schritt 14): claude, erledigt, `docs/tasks/083-claude-glories-arc-detail.md`
- 084 Kamera, Dunst und Licht an den Wahrzeichen (Phase 2, Schritt 14): claude, erledigt, `docs/tasks/084-claude-kamera-dunst-licht.md`
- 085 Arc de Triomf und Torre Glòries nach Fotos (Phase 2, Schritt 14): claude, erledigt, `docs/tasks/085-claude-arc-glories-fotos.md`
- 086 Sagrada Família nach Fotos (Phase 2, Schritt 14): claude, erledigt, `docs/tasks/086-claude-sagrada-fotos.md`
