# 055 Vorschaubild pro Rennen
Besitzer: claude
Status: erledigt
Branch: claude/055-og-bild-773855 (von `phase-2`)
Roadmap: Phase 4, "OG-Bild pro Rennen"

## Worum es geht
Wer den Link zu einer Rennseite in WhatsApp, Instagram oder Signal teilt, soll ein Bild und einen Titel sehen. `Base.astro` kann `og:image` schon ausgeben (Prop `image`, absolute URL über `site`, `twitter:card` wird dann `summary_large_image`), `[race].astro` gibt aber kein Bild mit.

## Entscheidungen
- **Statische Dateien statt Laufzeit:** keine neue Abhängigkeit. Eine interne Vorlage `/dev/og/<slug>` zeigt die Karte in 1200 × 630, das Skript `scripts/og-images.ts` baut die Seite, startet `astro preview` und macht mit dem vorhandenen Playwright (installiertes Chrome) einen Screenshot pro Rennen nach `public/og/<slug>.png`. Die Bilder liegen im Repo
- **Inhalt nur aus echten Daten:** Läufername, Stadt, Titel, Datum, Distanz, im Ziel die Nettozeit, die Strecke als Linie aus `course.route`. Keine Zielzeit, keine Logos, keine Sponsoren
- **Hell gestaltet,** Tokens aus `tokens.css`, Geist, Zahlen in Geist Mono
- **Bild nur, wenn die Datei da ist:** `[race].astro` gibt `image` nur weiter, wenn `public/og/<slug>.png` existiert. Dass für jedes Rennen eins existiert, prüft ein Test

## Auftrag
1. Vorlage `src/pages/dev/og/[race].astro`
2. Skript `scripts/og-images.ts`, Aufruf `node scripts/og-images.ts`
3. Bilder erzeugen und ansehen
4. `[race].astro` gibt `image` an `Base` weiter
5. Test (vitest): für jedes Rennen in `src/content/races/` gibt es `public/og/<slug>.png` mit 1200 × 630
6. Test (e2e): im Build stehen `og:title`, `og:description`, `og:image` (absolut, über `site`), Breite, Höhe und `twitter:card`, das Bild lädt

## Erlaubte Dateien
- neu `src/pages/dev/og/[race].astro`, `scripts/og-images.ts`, `public/og/*.png`, `tests/og.test.ts`, `e2e/og.e2e.ts`
- `src/pages/[race].astro`, `src/layouts/Base.astro` (nur Kommentar zum Bildpfad)
- neu `docs/decisions/2026-12-02-og-bild.md`
- diese Datei

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build` grün, `npx playwright test e2e/og.e2e.ts` grün
- Bilder angesehen

## Nicht Teil des Pakets
- npm-Skript in `package.json` (gesperrt), Roadmap und Paketliste (macht der Lead)
- Vorschau auf einer echten URL prüfen (geht erst nach dem Merge auf die Production-Domain)

## Rückfragen

## Ergebnis
Erledigt am 02.12.
- Vorlage `src/pages/dev/og/[race].astro`: links "Race Tracker", H1 "<Läufer> läuft <Stadt>" mit dem Verlauf wie auf der Seite, darunter der Titel des Rennens, dann Datum, Distanz und im Ziel die Nettozeit. Rechts die Strecke aus `course.route` auf `--land`, Start in `--signal`, Ziel in `--ink`. Die Route ist auf ihre eigene Ausdehnung eingepasst, nicht auf `course.bounds`. Keine Zielzeit, keine Logos
- Skript `scripts/og-images.ts`: `npx astro build`, dann `astro preview` auf Port 4339, Screenshot von `#og` mit dem installierten Chrome (1200 × 630, `deviceScaleFactor` 1, hell, wartet auf `document.fonts.ready`), Server wird danach beendet. Aufruf `node scripts/og-images.ts`, kein npm-Skript, weil `package.json` gesperrt ist
- Bilder `public/og/barcelona-2027.png` (53 kB) und `public/og/hamburg-2026.png` (54 kB), beide angesehen
- `[race].astro` gibt `image` an `Base` weiter, wenn `public/og/<slug>.png` existiert. Dadurch stehen `og:image` (absolut über `site`), `og:image:width`, `og:image:height` und `twitter:card` = `summary_large_image` im Build. `og:title` und `og:description` gab es schon, Texte unverändert. In `Base.astro` nur der Kommentar zum Bildpfad
- `tests/og.test.ts`: für jedes Rennen in `src/content/races/` gibt es das PNG, 1200 × 630 laut IHDR, unter 300 kB
- `e2e/og.e2e.ts`: pro Rennen stehen die Meta-Tags im gebauten HTML, `og:image` ist genau `<site>/og/<slug>.png`, das Bild lädt aus dem Build mit `image/png`

Geprüft:
- `npm test`: 42 Dateien, 503 Tests grün
- `npm run check`: 0 Fehler, 0 Warnungen, 1 Hinweis (vorbestehend, `src/lib/figures.ts`)
- `npm run build` (im Skript und im e2e-Lauf): grün
- `npx playwright test e2e/og.e2e.ts`: 2 grün

Offen und Hinweise:
- Die Meta-Tags prüft nur der e2e-Test, nicht `npm test` und nicht die CI. `npm test` prüft nur, dass die Bilder da sind
- Die Bilder veralten, wenn sich Läufer, Titel, Datum, Distanz, Ergebnis oder Strecke eines Rennens ändern. Dann `node scripts/og-images.ts` und neu bauen. Ein neues Rennen aus `new-race.ts` braucht das auch, sonst wird `npm test` rot
- `og:image` zeigt auf die Production-Domain. Auf einer Preview-URL lädt das Bild erst nach dem Merge nach `main`. Die Vorschau in WhatsApp auf einer echten URL ist nicht geprüft (DESIGN.md verlangt das), das geht erst nach dem Deploy. Mit eigener Domain (Phase 4) die Bilder nicht neu erzeugen, nur `site` ändern
- Die Vorlage liegt wie die anderen Seiten unter `/dev/` mit im Build
- Bewusst: Die Überschrift im Bild ist auch nach dem Rennen "<Läufer> läuft <Stadt>" wie in der Navigation, der `og:title` sagt dann schon "im Ziel". Das Bild zeigt im Ziel die Nettozeit. Bitte entscheiden, ob das so bleiben soll. Begründung in `docs/decisions/2026-12-02-og-bild.md`
- Die Grenze von 300 kB im Test ist ein eigenes Budget, keine geprüfte Grenze von WhatsApp
- Abweichung: Schriftgrößen der Vorlage (72, 30, 18 px) sind Werte der Tailwind-Skala, aber keine benannten Stile aus `tokens.css`, weil Chats das Bild stark verkleinern

## Review
