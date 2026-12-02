# 055 Vorschaubild pro Rennen
Besitzer: claude
Status: in Arbeit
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
- diese Datei

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build` grün, `npx playwright test e2e/og.e2e.ts` grün
- Bilder angesehen

## Nicht Teil des Pakets
- npm-Skript in `package.json` (gesperrt), Roadmap und Paketliste (macht der Lead)
- Vorschau auf einer echten URL prüfen (geht erst nach dem Merge auf die Production-Domain)

## Rückfragen

## Ergebnis

## Review
