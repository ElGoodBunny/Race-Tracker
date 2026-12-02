# 061 Wasserstellen für Barcelona
Besitzer: claude
Status: erledigt
Branch: claude/061-wasserstellen-d84d8e
Roadmap: Phase 3, "Offen: Wasserstellen für Barcelona, im Repo gibt es dafür keine Quelle"

## Worum es geht
`waterKm` ist für Barcelona leer, weil Paket 035 keine Quelle hatte. Die Verpflegungsstellen der Zurich Marató Barcelona sollen aus einer offiziellen Quelle des Veranstalters in die Konfig und von dort in die Rennen-JSON kommen. Heute zeigt die Seite sie nur im FAQ ("Wo sind die Erfrischungspunkte?").

## Auftrag
1. Recherche nur in offiziellen Quellen des Veranstalters (Website, Läuferguide, Streckenplan). Zuerst die Ausgabe 2027, sonst die neueste mit gleicher Strecke, dann mit URL und Abrufdatum in einer Entscheidung unter `docs/decisions/`
2. Getränke, Isotonisch, Gel und Obst unterscheiden, wenn die Quelle es tut
3. Keine offizielle Quelle: nichts eintragen, Status `blockiert`, Rückfrage
4. `waterKm` in `scripts/races/barcelona-2027.json`, dann `node scripts/new-race.ts`. In der erzeugten JSON darf sich nur `waterKm` ändern
5. Prüfen, wo die Stellen auf der Seite erscheinen, und sichtbar machen

## Erlaubte Dateien
- `scripts/new-race.ts` (nachträglich, siehe Abweichung)
- `scripts/races/barcelona-2027.json`, `src/content/races/barcelona-2027.json`
- `docs/decisions/<neu>-wasserstellen.md`, diese Datei
- Falls die Anzeige mehr braucht als den FAQ-Eintrag: `src/lib/live/faq.ts`, `tests/faq.test.ts`, Komponenten in `src/components/`, die `waterKm` zeigen

## Prüfpunkt
- Jede eingetragene Stelle ist mit offizieller Quelle belegt (URL, Abrufdatum, Ausgabe)
- `git diff` der Rennen-JSON zeigt nur `waterKm`
- `npm run check`, `npm test`, `npm run e2e` grün
- Sichtprüfung auf `/barcelona-2027`, hell und dunkel, Desktop und Handy

## Nicht Teil des Pakets
- Wasserstellen in 3D oder auf der 2D-Karte als neue Funktion (nur Rückfrage, falls sinnvoll)
- Schemaänderung für Verpflegungsarten ohne Rückfrage
- `AGENTS.md`, `docs/ROADMAP.md` (pflegt der Lead)

## Rückfragen
1. **km 30 oder 30,8:** Der Streckenplan 2026 nennt 30,8, die FAQ unter dem Kopf 2027 nennt 30. Eingetragen ist 30,8 (Begründung in `docs/decisions/2026-12-02-wasserstellen.md`). Mit dem Racebook 2027 abgleichen, sobald es erscheint
2. **Art der Stellen:** Basis oder Komplett, Gel an 12,5, 17,5, 27,5 und 37,5, Obst an den Komplett-Stellen. Das Schema hat nur `waterKm: number[]`. Soll die Seite das zeigen (etwa "Gel bei km …" im FAQ), braucht es ein Schemafeld. Nicht gebaut
3. **FAQ-Satz mit 15 Werten:** "bei km 5,0, 7,5, 10,0, …" reiht Dezimalkommas mit Listenkommas, auf dem Handy bricht die Zeile nach "5,0,". Lesbar, aber nicht schön. Das Format ist in `tests/faq.test.ts` festgenagelt, deshalb nicht geändert. Vorschlag: ganze km ohne ",0" oder Semikolon als Trenner

## Ergebnis
Umgesetzt:
- Quelle: offizieller Streckenplan der Ausgabe **2026** (15.03.2026), https://zurichmaratobarcelona.es/wp-content/uploads/2026/06/6.5-Mapa-Circuit-ZMB26.pdf, abgerufen 2026-12-02. Die Kursseite für 2027 verlinkt genau diesen Plan, einen eigenen für 2027 gibt es noch nicht. Gegenprobe: FAQ spanisch (Kopf 2027) und englisch, gleiche 15 Stellen bis auf 30 statt 30,8. Alle Quellen mit URL in `docs/decisions/2026-12-02-wasserstellen.md`, dort auch die Tabelle Wasser, Isotonisch, Cola, Gel, Obst je Stelle
- Strecke 2026 gegen unsere Spur abgeglichen (km 5, 10, 14 Sagrada, 20, 25, 27 bis 30 am Meer, Fòrum, Ziel): deckungsgleich
- `waterKm`: 5, 7,5, 10, 12,5, 15, 17,5, 20, 22,5, 25, 27,5, 30,8, 32,5, 35, 37,5, 40 in `scripts/races/barcelona-2027.json`, Rennen-JSON mit `node scripts/new-race.ts` erzeugt. `git diff` der Rennen-JSON zeigt nur `waterKm`
- Auf der Seite erscheinen die Stellen nur im FAQ ("Wo sind die Erfrischungspunkte?"). Karte und 3D zeigen `waterKm` bisher nicht, nichts Neues gebaut

Abweichung:
- `scripts/new-race.ts` geändert, stand nicht unter "Erlaubte Dateien". Der Basislauf mit unveränderter Konfig hätte `course.features.landmark3d` (Sagrada, Paket 042, von Hand in die JSON gekommen) gelöscht. Jetzt reicht `new-race.ts` `features` aus der Konfig durch, die Konfig hat den Eintrag. Danach Basislauf bytegleich. Eigener Commit
- Die GPX liegt nur im Hauptordner, für den Lauf nach `.cache/courses/` im Worktree kopiert (ignoriert, nicht im Commit)

Geprüft:
- `npm run check` 0 Fehler, `npm test` 550 grün in 45 Dateien, `npm run e2e` 20 grün
- Sichtprüfung des FAQ-Eintrags auf `/barcelona-2027`: hell und dunkel, Handy 375 px und Desktop 1280 px
- Nicht geprüft: ob die Stellen 2027 gleich bleiben (Racebook 2027 noch nicht veröffentlicht, Racebook 2026 liefert HTTP 404)

## Review
Claude, 02.12.: abgenommen. Rückfragen: 1. km 30,8 aus dem Plan 2026 bleibt, Abgleich mit dem Racebook 2027, sobald es da ist. 2. Gel und Obst später, kein Feld im Schema. 3. FAQ-Liste mit Semikolon und ganzen km ohne ",0", umgesetzt in Paket 064. Abweichung in `scripts/new-race.ts` angenommen.
