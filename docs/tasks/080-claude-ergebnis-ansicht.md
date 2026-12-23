# 080 Ergebnisseite: eingefärbte Strecke im Abschnitt Zeiten
Besitzer: claude
Status: erledigt
Branch: claude/080-ergebnis-ansicht (von `phase-2`)
Roadmap: VISION 5, Ergebnisseite. Klasse Oberfläche, Risiko normal

## Worum es geht
Nach dem Ziel zeigt die Rennseite heute "Im Ziel", die Tabelle der Zwischenzeiten und das Replay in 3D (Fundstellen in Paket 079). Was fehlt, ist die Strecke, eingefärbt nach Puls oder Pace (`docs/VISION.md`, Abschnitt 5). Dieses Paket baut die Ansicht dafür: eine Karte im Abschnitt `#ergebnis` mit Umschalter, Legende, einem Satz mit der Kernaussage und einer Tabelle mit denselben Werten.

Voraussetzung: Paket 079 ist nach `phase-2` gemerged. Ohne `src/lib/result.ts` auf `phase-2` anhalten und Status `blockiert` setzen.

Die Ansicht entsteht beim Build aus `public/data/<slug>/replay.json` und wird als fertiges SVG ausgeliefert. So braucht sie kein Backend (`docs/decisions/2026-11-12-architektur.md`, "Telemetrie wird nach dem Rennen statisch"), lädt nichts nach und ist ohne JavaScript lesbar. Nur der Umschalter braucht ein kleines Skript.

Sie erscheint nur bei einem Rennen mit eigener Aufzeichnung. Heute ist das Hamburg. Barcelona hat keine `replay.json`, die 3D-Ansicht spielt dort die Hamburger Daten als Probelauf ab (`src/pages/[race].astro:37`). Als Ergebnis von Barcelona dürfen diese Daten nie erscheinen.

Lies vorher:
- Paket 079 und `src/lib/result.ts`: Abschnitte, Stufen, Legende und Kernaussage kommen fertig von dort
- `docs/DESIGN.md`, vor allem "Diagramme", "Barrierefreiheit" und "Karte"
- `src/components/CourseMap.astro`: Grundkarte (Land, Parks, Wasser, Kanäle, Beschriftung), Projektion und Pfade
- `src/components/course-map.ts:31`: so bleibt Beschriftung auf dem Handy lesbar (`--k`)
- `src/components/Splits.astro` und `src/components/Status.astro`: Aufbau einer Karte mit `h3` im selben Abschnitt
- `tests/scene.test.ts:64`: so lesen Tests die drei Themenblöcke aus `tokens.css`

## Auftrag
### 1. Fünf Tokens für die Skala
In `src/styles/tokens.css`, in allen drei Blöcken (hell, dunkel per Media Query, dunkel per `data-theme`):

| Token | hell | dunkel |
|---|---|---|
| `--heat-1` | `#5B8AFE` | `#5268A5` |
| `--heat-2` | `#2E62FF` | `#5575D4` |
| `--heat-3` | `#1238E8` | `#5B82FF` |
| `--heat-4` | `#0924AF` | `#7A9DFF` |
| `--heat-5` | `#051971` | `#99B6FF` |

Am 23.12. neu gerechnet, weil `--route` seit dem 22.12. ein anderes Blau ist (`docs/decisions/2026-12-22-apple-look.md`). Herleitung in `docs/decisions/2026-12-18-ergebnisseite.md`.

Stufe 0 aus Paket 079 bekommt `--heat-1`, Stufe 4 bekommt `--heat-5`.

Begründung gegen `docs/DESIGN.md`:
- "Akzente: Blau für die Route". Die Skala ist das Routenblau in fünf Helligkeiten, `--heat-3` ist in beiden Themen genau `--route`. Es kommt kein neuer Farbton auf die Seite, Orange bleibt Signal
- Eine Messgröße von wenig nach viel bekommt einen Farbton mit steigender Helligkeit. Hell läuft die Skala von hell nach dunkel, dunkel umgekehrt, damit die höchste Stufe sich in beiden Themen am stärksten vom Kartengrund abhebt
- "3:1 für Icons und Linien": Die schwächste Stufe hat gegen `--land` 3,09:1 (hell) und 3,11:1 (dunkel), gegen die Kachel unter der Legende (`--bg` auf dem grauen Streifen) 3,23:1 und 3,88:1. Gemessen am 23.12. Gegen `--water` wären es nur 2,27:1 und 2,56:1, deshalb liegt unter der Linie eine Unterlage in `--land` (Schritt 2)
- Die Skala ist keine Fläche der Oberfläche, die Regel für dunkle Flächen gilt wie beim 3D-Band nicht
- Abstand der Stufen: OKLCH-Helligkeit hell 0,66 0,56 0,47 0,37 0,28, dunkel 0,53 0,59 0,64 0,71 0,78, bei gleichem Farbton. Kleinster Abstand hell 0,093, dunkel 0,057

Dazu eine Zeile in `docs/DESIGN.md` unter "Regeln", direkt nach der Zeile zu `--sea`:
`- Blau in fünf Helligkeiten (--heat-1 bis --heat-5) nur für die eingefärbte Strecke im Ergebnis und ihre Legende. Nie als Fläche, nie für Text. Begründung: docs/decisions/2026-12-18-ergebnisseite.md`
In der Datei stehen die Tokens und der Pfad wie in den Nachbarzeilen in Backticks.

### 2. Komponente `src/components/ResultCourse.astro`
Props: `race` (die Rennendaten wie bei `CourseMap.astro`). Im Frontmatter:
- Gibt es `public/data/<slug>/replay.json` nicht oder hat das Rennen kein `result` in der Rennendatei, rendert die Komponente nichts. Eine Aufzeichnung aus dem Training im Ordner eines Rennens, das noch aussteht, ist kein Ergebnis
- Sonst: `replaySamples`, `resultSegments(points, race.distanceKm)`, daraus pro Abschnitt die Stufe für Puls und Pace mit `stepBounds` und `stepOf`, die Legenden mit `resultLegend`, die Sätze mit `resultSummary`
- Hat kein Abschnitt eine Pace, rendert die Komponente nichts. Hat kein Abschnitt Puls, gibt es keinen Umschalter und nur die Ansicht für Pace

Aufbau, von oben nach unten, alles in einer Karte (`class="card"`, sie bekommt im Abschnitt `.live-sec` das Aussehen der anderen Karten) mit `data-result` und `data-metric="hr"`:
1. Kopfzeile: `h3` mit Klasse `title-1` und rechts der Umschalter. Auf dem Handy untereinander
2. Karte als `figure` mit SVG
3. Legende
4. Kernaussage als `p`
5. Hinweis zur Quelle als `p` in `caption-4 muted`
6. Tabelle in einem `details`

Das SVG:
- `viewBox` und Projektion aus `makeProjection(race.course.bounds)`, Pfade wie in `CourseMap.astro`
- Grundkarte wie dort: Land, Parks, Wasser, Kanäle, Beschriftung der Landmarks mit derselben Regel für das Handy. Ohne die Säume am Meer und ohne die Tropfen der Wasserstellen, die Farbe gehört hier der Skala
- Unterlage: die ganze Route einmal in `--land`, 10 px breit, runde Enden
- Darüber ein `path` pro Abschnitt aus `routeBetween` (`src/lib/live/map.ts`), 6 px breit, stumpfe Enden, damit keine Stufe in die nächste ragt. Beide Linien mit `vector-effect: non-scaling-stroke`, die Breite gilt also auf dem Bildschirm und nicht in Karteneinheiten
- Jeder Abschnitt trägt `class="seg"`, `data-hr` und `data-pace` mit der Stufe 0 bis 4 oder `none`. Die Farbe kommt nur aus CSS: `[data-metric="hr"] .seg[data-hr="0"]` bekommt `stroke: var(--heat-1)` und so weiter, für `pace` entsprechend. Es gibt die Pfade also einmal, der Umschalter ändert nur `data-metric` an der Karte
- Abschnitt ohne Wert: `--route-todo` und gestrichelt, damit er sich nicht nur durch die Farbe unterscheidet
- In jedem `path` ein `title`: `km 13: 4:57 /km, 175 bpm`. Ohne Puls `km 13: 4:57 /km`, ohne Wert `km 13: keine Messung`
- km-Marken alle 5 km: Scheibe in `--surface` mit Rand in `--line`, Zahl in `--ink` und Geist Mono. Nicht in `--route`, das wäre eine Farbe der Skala
- Start als Punkt in `--signal`, Ziel in `--ink`, wie in `CourseMap.astro`
- km-Marken, Start, Ziel und Beschriftung wachsen auf schmalen Bildschirmen mit `--k` wie auf der Live-Karte. Ohne Skript ist `--k` gleich 1
- `role="img"` und `aria-label`: `Strecke {Titel des Rennens}, pro km eingefärbt nach Puls oder Pace. Die Werte stehen in der Tabelle darunter.`

Texte, wörtlich:
- `h3`: `Die Strecke nach Puls` und `Die Strecke nach Pace`, je nach Auswahl
- Umschalter: Gruppe mit `aria-label="Einfärbung"`, zwei `button` mit `Puls` und `Pace` und `aria-pressed`. Höhe `--s600`, damit die Tippfläche 44 px erreicht
- Über der Legende in `caption-4 muted`: `Puls in bpm` und `Pace pro km`
- Legende: die Einträge aus `resultLegend` in aufsteigender Stufe, je ein Stück Linie in der Farbe der Stufe (Breite `--s300`, Höhe `--s75`) und der Text in Geist Mono. Gibt es Abschnitte ohne Wert, dazu ein gestricheltes Stück mit `keine Messung`
- Kernaussage: der Satz aus `resultSummary` für die gewählte Messgröße
- Quelle: `Gemessen mit {Dimas} Uhr, ein Wert pro km.` Der Genitiv des Namens wie in `src/pages/[race].astro:59`
- `summary` des `details`: `Alle km als Tabelle`
- Tabelle: Kopf `km`, `Pace pro km`, `Puls in bpm` als `th`. Eine Zeile pro Abschnitt mit seiner Nummer, der Pace aus `fmtPace` und dem Puls, Zahlen in Geist Mono. Ohne Wert steht `k. A.`

Was nicht auf die Seite kommt: eine Gesamtzeit aus der Aufzeichnung. Die Uhr lief in Hamburg 6429 s, offiziell sind es 6425 s netto (`src/content/races/hamburg-2026.json`). Die Zeit im Ziel steht schon im Hero und in der Tabelle der Zwischenzeiten und kommt dort aus dem offiziellen Ergebnis.

Aussehen nach `docs/DESIGN.md`: Abstände nur aus den Tokens, Radius der Karte 24, Umschalter rund, höchstes Gewicht 600, keine Kursive. Der Umschalter sieht aus wie die Gruppe unter der 3D-Ansicht (`src/components/LiveStage.astro:169`): Grund `--surface-2`, die gewählte Taste `--surface` mit `--ink`. Beim Umschalten höchstens die Farbüberblendung der Tasten mit `--t-color` und `--ease`, die Linien wechseln ohne Animation.

### 3. Skript in der Komponente
Ein `script` in `ResultCourse.astro`, ohne Import aus `src/lib/`:
- Klick auf eine Taste setzt `data-metric` an der Karte und `aria-pressed` an beiden Tasten. Überschrift, Legende und Kernaussage gibt es für beide Messgrößen im Markup, sichtbar ist per CSS die gewählte
- Ein `ResizeObserver` setzt `--k` am SVG wie `scale()` in `src/components/course-map.ts:31`
- Skript und Styles der Komponente können auch auf Seiten landen, auf denen sie nichts rendert. Ohne `[data-result]` auf der Seite tut das Skript nichts
- Nutzereingaben gibt es hier keine, `innerHTML` wird nicht gebraucht

### 4. Einbau
- `src/components/Splits.astro`: ein `<slot />` nach der Karte mit der Tabelle, innerhalb des Abschnitts `#ergebnis`
- `src/pages/[race].astro`: `ResultCourse` importieren und als Kind von `<Splits>` einsetzen, mit `race`
- Abstand zwischen den beiden Karten `--s300`, dieselbe größte Breite wie die Tabelle (760 px)

### 5. Notiz
`docs/decisions/2026-12-18-ergebnisseite.md`: die Entscheidungen aus "Annahmen" und zur Skala in wenigen Sätzen, die Messwerte der Kontraste, die Bilder der Sichtprüfung.

## Erlaubte Dateien
- `src/components/ResultCourse.astro`
- `src/components/Splits.astro`
- `src/pages/[race].astro`
- `src/styles/tokens.css`
- `tests/result-tokens.test.ts`
- `e2e/result.e2e.ts`
- `docs/DESIGN.md`
- `docs/decisions/2026-12-18-ergebnisseite.md`
- `docs/decisions/2026-12-18-ergebnisseite/`
- `docs/tasks/080-claude-ergebnis-ansicht.md`

Keine Datei in src/lib wird geändert, auch nicht die aus Paket 079. Die Grundkarte wird in der neuen Komponente noch einmal gezeichnet, die Datei CourseMap.astro bleibt, wie sie ist.

## Prüfpunkt
1. Erst rote Tests, dann der Code. `tests/result-tokens.test.ts` liest `src/styles/tokens.css`:
   - `--heat-1` bis `--heat-5` stehen in allen drei Blöcken, beide dunklen Blöcke sind gleich
   - `--heat-3` ist in jedem Thema gleich `--route`
   - Die Helligkeit (relative Leuchtdichte nach WCAG) fällt hell von `--heat-1` nach `--heat-5` streng, dunkel steigt sie streng
   - `--heat-1` hat gegen `--land` und gegen `--surface` mindestens 3:1, hell und dunkel
2. `e2e/result.e2e.ts` gegen den gebauten Stand, Thema über `data-theme` am `html`:
   - `/hamburg-2026`, 1280 × 900, hell: In `#ergebnis` gibt es genau ein `[data-result]` mit 21 `.seg`. Der 13. hat `data-hr="4"` und die berechnete Farbe `rgb(5, 25, 113)`. Der 1. hat `data-hr="0"` und `rgb(91, 138, 254)`. Dunkel hat der 13. `rgb(153, 182, 255)`
   - Überschrift `Die Strecke nach Puls`, Legende mit den fünf Texten `unter 170`, `170 bis 171`, `172 bis 173`, `174`, `ab 175`, Kernaussage `Im Schnitt 170 bpm. Am höchsten lag der Puls auf km 21, dort im Mittel bei 181 bpm.`
   - Nach Klick auf `Pace`: `aria-pressed` wechselt, Überschrift `Die Strecke nach Pace`, der 6. Abschnitt hat `rgb(5, 25, 113)`, der 20. `rgb(91, 138, 254)`, Legende `ab 5:10`, `5:07 bis 5:09`, `5:02 bis 5:06`, `4:57 bis 5:01`, `unter 4:57`, Kernaussage `Am schnellsten war km 6 mit 4:48 /km, am langsamsten km 20 mit 5:27 /km.`
   - Tabelle: 21 Zeilen, die 13. enthält `13`, `4:57` und `175`
   - `/barcelona-2027`: kein `[data-result]` und kein `.seg` im DOM
   - 390 × 844: Die Zahl einer km-Marke ist auf dem Bildschirm mindestens 10 px hoch, die Linie eines Abschnitts hat `stroke-width` 6 px, `document.documentElement.scrollWidth` ist höchstens 390
   - Ohne JavaScript (`javaScriptEnabled: false`): 21 `.seg`, die Legende für Puls und die Tabelle sind da
3. Wächter bleiben grün und unverändert: `e2e/bundle.e2e.ts` für beide Rennen (erstes Laden höchstens 30 kB gzip, nach 3D ohne Supabase höchstens 250 kB), `e2e/race-page.e2e.ts` (Layout-Verschiebung 0), `e2e/privacy.e2e.ts`, `e2e/theme.e2e.ts`, `e2e/follow-budget.e2e.ts` (höchstens 120.000 Dreiecke), `tests/scene-budget.test.ts`, `tests/scene.test.ts`. Die Zeile `Laden … kB gzip` aus `e2e/bundle.e2e.ts` für Hamburg vor und nach dem Paket ins Ergebnis
4. Gewicht der Seite: `npm run build`, dann `gzip -c dist/hamburg-2026/index.html | wc -c` auf `phase-2` und auf dem Branch. Der Zuwachs ist höchstens 6144 Bytes. Die Grenze ist eine Schätzung des Planers (21 Pfade über 186 Routenpunkte, Grundkarte, Legende, Tabelle mit 21 Zeilen), gemessen ist sie nicht. Liegt der Wert darüber: Zahl und Grund ins Ergebnis, Status `blockiert`. Dass Barcelona nichts davon zeigt, prüft der Check im Browser aus Prüfpunkt 2
5. `npm run check` meldet 0 Fehler, `npm test` und `npm run e2e` sind grün
6. Sichtprüfung nach `CLAUDE.md`: gebauten Stand lokal starten, den Abschnitt `#ergebnis` von `/hamburg-2026` aufnehmen, je einmal mit Puls und mit Pace, bei 1280 × 900 und 390 × 844, hell und dunkel. Das sind acht Bilder, als JPEG mit Qualität 80 und höchstens 1200 px Breite in `docs/decisions/2026-12-18-ergebnisseite/`. Die Referenzbilder aus München zeigen keine Ergebnisseite, verglichen wird deshalb mit `docs/DESIGN.md` und mit der Karte der Zwischenzeiten direkt darüber. Pro Bild die Abweichung oder "keine" ins Ergebnis, zu diesen Punkten:
   - Die fünf Stufen sind auf der Karte und in der Legende auseinanderzuhalten, auch dort, wo die Strecke an der Alster über Wasser und Park läuft
   - Wo die Strecke nah an sich selbst vorbeiläuft (km 19,5 bis 19,7 neben km 10,6 bis 10,8, auf dem Handy auch km 4,0 bis 4,3 und km 10,9 bis 11,2), bleibt erkennbar, welche Linie wohin führt
   - km-Marken und Beschriftung überdecken sich nicht und sind auf dem Handy lesbar
   - Karte der Strecke und Karte der Tabelle haben dieselbe Breite, denselben Radius und denselben Innenabstand
   - Zahlen in Geist Mono, kein Gewicht über 600, keine Kursive
   - Kopfzeile und Legende brechen auf dem Handy sauber um, nichts ragt aus der Karte
   - Fokusrahmen an beiden Tasten sichtbar, Bedienung mit Tab und Leertaste
7. Gegenprobe, je einmal und danach zurücknehmen, `git status --short` ist am Ende leer. Die roten Ausgaben ins Ergebnis:
   - `--heat-1` im hellen Block auf `#B4C8D6` setzen: `tests/result-tokens.test.ts` wird rot (Kontrast 1,65:1)
   - In `ResultCourse.astro` die Aufzeichnung fest aus `public/data/hamburg-2026/replay.json` lesen: Der Check für `/barcelona-2027` wird rot
   - Im CSS die Farben für `data-hr` und `data-pace` vertauschen oder `--heat-5` an Stufe 0 hängen: Der Check der Farben wird rot

## Nicht Teil des Pakets
- Das 3D-Band einfärben. Dort sitzt die Farbe in zwei Texturen für gelaufen und offen (`src/lib/view3d/scene.ts:217` und `:277`), die Scheitelpunkte benachbarter Stücke sind geteilt. Stufen pro km brauchen Änderungen in `scene.ts`, `geometry.ts`, `view.ts` und `live-stage.ts` und eine eigene Messung der Zeichenaufrufe, die mit Spots schon bei 81 bis 89 liegen (`docs/ROADMAP.md`, Schritte 11 und 14). Das ist ein eigenes Paket
- Replay nach einem live gelaufenen Rennen. Dafür fehlen drei Dinge: ein Skript von `telemetry` nach `replay.json`, die feste Aufzeichnung `hamburg-2026` in `src/pages/[race].astro:37` und die Regel `showsLive` in `src/lib/live/telemetry.ts:135`, die nach dem Ziel beim Live-Stand bleibt, solange Zeilen oder Checkpoints da sind. Für Hamburg läuft das Replay schon
- Die Tabelle der Zwischenzeiten auf gemessene Zeiten umstellen. Sie zeigt für Hamburg alle 5 km geschätzte Zeiten aus gleichmäßiger Pace (`src/lib/live/splits.ts:47`), die Aufzeichnung hätte gemessene
- Tooltip beim Überfahren oder Antippen eines Abschnitts über das `title` hinaus, Kadenz und Höhe, ein Höhenprofil
- Die Stufe 30× im Replay, die `docs/VISION.md` nennt und die es nicht gibt (`src/components/LiveStage.astro:100`)
- Änderungen an `src/components/CourseMap.astro`, an der Navigation und am Hero

## Annahmen
- Ort: im Abschnitt `#ergebnis` der Rennseite, unter der Tabelle. Abgeleitet aus `docs/DESIGN.md` (Seitenaufbau Punkt 7 "Zwischenzeiten und Strecke", Hauptaktion im Ziel führt nach `#ergebnis`) und aus `CLAUDE.md` ("Eine Seite pro Rennen"). Andere Wege: eine eigene Seite `/<slug>/ergebnis` oder die Karte ersetzt nach dem Ziel den Bereich "Die Strecke". Die Komponente steht für sich, ein Umzug wäre eine Zeile
- Erst die Tabelle, dann die Karte, weil die Hauptaktion "Zeiten ansehen" heißt. Anderer Weg: Karte zuerst
- Statisch beim Build. Anderer Weg: `replay.json` im Browser laden und zeichnen, das wären 64 kB mehr beim Öffnen des Abschnitts und ein Skript mehr im Bundle
- Eigenes SVG in der neuen Komponente statt einer Option in `CourseMap.astro`. Die Grundkarte steht damit zweimal im Code, dafür bleibt die Karte unter der 3D-Ansicht unberührt. Anderer Weg: `CourseMap.astro` bekommt eine Option für eingefärbte Abschnitte
- Liegen zwei Abschnitte auf der Karte übereinander, deckt der spätere den früheren. Gemessen am 18.12. für Hamburg: Näher als 65 m (6 px am Desktop) kommt sich die Strecke auf 0,33 km, näher als 140 m (6 px auf dem Handy) auf 0,89 km. Die Wende bei km 17 gehört nicht dazu, Hin- und Rückweg liegen dort weiter auseinander. Anderer Weg für eine Strecke mit langem gemeinsamem Hin- und Rückweg: die Linie quer zur Laufrichtung versetzen wie die Wasserstellen in `src/components/CourseMap.astro:31`
- Puls ist vorgewählt, weil `docs/VISION.md` ihn zuerst nennt. Anderer Weg: Pace zuerst, dann passt die Karte zur Spalte Pace in der Tabelle darüber
- Nicht nur Farbe: Die Legende nennt die Grenzen in Zahlen, die Tabelle hat dieselben Werte, jeder Abschnitt hat ein `title`. Anderer Weg zusätzlich: Linie in höheren Stufen breiter zeichnen
- Die Tabelle ist eingeklappt, damit der Abschnitt bei einem Marathon mit 42 Zeilen nicht die Seite füllt. Anderer Weg: immer offen, dann sind die Werte ohne Klick da
- Ohne JavaScript bleiben die beiden Tasten sichtbar und tun nichts. Zu sehen ist dann Puls, die Tabelle hat beide Werte. Anderer Weg: zwei Radio-Felder und `:has()` im CSS, das schaltet ohne Skript um, braucht aber eigene Arbeit für Fokus und Aussehen

## Rückfragen
1. **Farbskala.** Das lässt sich aus `docs/DESIGN.md` nur zum Teil ableiten. Das Paket ist auf A geschnitten. Bei B oder C ändern sich nur die Werte der fünf Tokens, die erwarteten Farben in Prüfpunkt 2 und die Zeile in `docs/DESIGN.md`.
   - **A, empfohlen:** Routenblau in fünf Helligkeiten, die Werte aus dem Auftrag. Ein Farbton, mittlere Stufe gleich `--route`, schwächste Stufe mit 3:1 gegen den Kartengrund, hell und dunkel gemessen. Wirkt ruhig und passt zur Regel "Blau für die Route"
   - **B:** Von Blau nach Orange über ein neutrales Grau, also beide Akzente der Seite. Liest sich als kühl und heiß und trennt die Enden stärker. Dagegen: Orange ist auf der Karte schon der Start und im Rest der Seite das Signal
   - **C:** Keine neuen Tokens, fünf Mischungen aus `--route-todo` und `--route`. Dagegen: Das helle Ende hat gegen `--land` nur 1,65:1 (hell) und 1,49:1 (dunkel) und verfehlt die Regel für Linien
   - **D:** Fünf Farbtöne wie die Pulszonen einer Sportuhr (grau, blau, grün, orange, rot). Vertraut für Läufer. Dagegen: drei neue Farbtöne gegen die Regel mit zwei Akzenten. Zonen bräuchten außerdem Dimas Maximalpuls, der nicht in den Daten steht

## Ergebnis
Stand 23.12.2026, gebaut auf `nacht/ergebnis` nach Paket 079, eigene Commits. Alle Teile des Auftrags sind gebaut. Begründungen und Messwerte in `docs/decisions/2026-12-18-ergebnisseite.md`.

Geprüft
- Rot zuerst: `tests/result-tokens.test.ts` 4 von 4 rot, `e2e/result.e2e.ts` 4 von 5 rot (der Check für Barcelona ist ohne die Komponente schon grün). Danach 4 und 6 grün, ein Check für die Beschriftung kam dazu
- Wächter unverändert und grün: `e2e/bundle.e2e.ts`, `e2e/race-page.e2e.ts`, `e2e/privacy.e2e.ts`, `e2e/theme.e2e.ts`, `e2e/follow-budget.e2e.ts` (höchstens 95.545 Dreiecke), mit `e2e/result.e2e.ts` zusammen `23 passed`
- Bundle Hamburg vorher und nachher gleich: `Laden 28.2 kB gzip; Supabase 55.4 kB gzip; nach 3D ohne Supabase 200.5 kB gzip`. Das Skript steht direkt im HTML
- Gewicht von `dist/hamburg-2026/index.html` (gzip): vorher 16473, nachher 20817 Bytes, Zuwachs 4344 (Grenze 6144). Barcelona 15563 und 15829, nur Styles und Skript
- `npm run check` 0 errors, 0 warnings. `npm test` 60 Dateien, 788 Tests grün
- Nicht gelaufen: der ganze `npm run e2e`. Laut Auftrag nur die betroffenen Dateien

Gegenproben, je einmal, danach zurückgenommen
- `--heat-1` hell auf `#B4C8D6`: `keeps the weakest step at 3:1 …` rot, `land: expected 1.65… to be greater than or equal to 3`
- Aufzeichnung fest aus `hamburg-2026`: Der Check für `/barcelona-2027` bleibt grün, weil das Rennen kein `result` hat und die zweite Bedingung greift. Erst wenn auch die fehlt, wird er rot: `Expected: 0, Received: 1`. Die erste Bedingung habe ich einzeln geprüft: Barcelona mit einem `result` zur Probe und ohne eigene Aufzeichnung baut keine Karte
- `--heat-5` an Stufe 0: Check der Farben rot, `Expected: "rgb(91, 138, 254)", Received: "rgb(5, 25, 113)"`. `data-hr` und `data-pace` vertauscht: rot, `Expected: "rgb(5, 25, 113)", Received: "rgb(9, 36, 175)"`

Sichtprüfung, acht Bilder in `docs/decisions/2026-12-18-ergebnisseite/`
- `puls-1280-hell`, `pace-1280-hell`: keine
- `puls-1280-dunkel`, `pace-1280-dunkel`: Stufe 0 und 1 liegen dunkel enger beieinander als hell. Auf der Karte ist der Wechsel zu sehen (Westufer der Alster, km 18 zu 19 bei Pace), eine einzelne Stufe ohne Nachbarn liest man aber eher aus der Tabelle ab
- `puls-390-hell`, `puls-390-dunkel`, `pace-390-hell`, `pace-390-dunkel`: Die beiden Brücken in km 11 berühren sich. Der Rückweg (km 20) und km 12 sind durch die eigene Unterlage getrennt
- Behoben nach dem ersten Durchgang: Name am rechten Rand abgeschnitten, Name auf der Marke von km 10, Name auf der Linie an den Landungsbrücken, feine Linien an den Stößen, km 20 und km 11 zu einem Fleck verschmolzen. Bei 320 px war "Landungsbrücken" unten abgeschnitten
- Fokusrahmen an beiden Tasten gesehen, Tab und Leertaste laufen im Test. Dazu angesehen: offene Tabelle, 1010, 760 und 320 px, km ohne Messung (von Hand gesetzt, in den Daten gibt es keinen), Kontrastmodus

Abweichungen vom Paket
- Farben neu gerechnet, siehe oben. Die Schritte sind dunkel nicht ganz gleich (0,057 bis 0,071), weil 3:1 gegen `--land` nach unten begrenzt
- Stand vom 22.12. statt der Angaben im Paket: Zahlen in `.mono` und nicht in Geist Mono, gewählte Taste in `--thumb`, Tasten 44 px hoch in einer Gruppe von 48 px. Die Tabelle der Zwischenzeiten ist keine Kachel mehr. Die neue Karte hat dieselbe Breite wie die Tabelle, Radius 24 und Innenabstand wie die anderen Kacheln der Seite. Die Breite von 760 px gibt es nicht mehr, der Abschnitt hat Überschrift links und Inhalt rechts
- Zur Unterlage unter der ganzen Route kommt eine pro Abschnitt, und jeder Abschnitt läuft 20 m unter den nächsten
- "Schöne Aussicht" fehlt, auf kleinen Karten steht "Start" statt "Start Reeperbahn". Die Handyregel für Namen gilt ab einer Kartenbreite unter 600 px statt unter 640 px Fensterbreite
- Der Check für Barcelona sucht `path.seg` und `#ergebnis .seg`. `.seg` allein trifft auch die Tastengruppen unter der 3D-Ansicht

Offen
- Ein km ohne Messung ist gestrichelt in `--route-todo`, wie im Paket. Der Ton liegt gegen `--land` unter 3:1 und ist dunkel kaum zu sehen. In Hamburg kommt der Fall nicht vor
- Die Tabelle darüber zeigt weiter überall 5:05 aus der Schätzung, die Karte darunter gemessene Werte. Das steht im Paket unter "Nicht Teil des Pakets", fällt jetzt aber auf

## Tore

## Review
