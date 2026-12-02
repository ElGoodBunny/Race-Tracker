# 061 Wasserstellen für Barcelona
Besitzer: claude
Status: in Arbeit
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

## Ergebnis

## Review
