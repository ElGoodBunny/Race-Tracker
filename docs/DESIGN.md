# Designsystem

Übernommen aus dem Artifact (Stand 03.11.2026). Grundlage ist der Skill landing-page-design (github.com/elayadesign/ai-design-skills, MIT), Teil A (Struktur) und Teil B (Regeln). Die Tokens stehen in `src/styles/tokens.css`. Seit dem 22.12.2026 gilt der ruhige Look nach dem Vorbild von apple.com: Weiß und Hellgrau, eine Aktionsfarbe, große Schrift, Flächen statt Rahmen. Begründung: `docs/decisions/2026-12-22-apple-look.md`.

Lehre aus dem 02.11.: Nur Regeln auf ein altes Layout legen reicht nicht. Neues Design muss sichtbar neu sein.

## Seitenaufbau einer Rennseite
1. Schmale Navigationsleiste über die volle Breite mit Abschnittsmarkierung, Vollbildmenü auf dem Handy
2. Hero, zentriert: Status, H1, ein Satz, eine Hauptaktion, Hinweis zur Schätzung, Eckdaten. Live ohne Eckdaten, am Handy nur Titel und Satz, damit die blaue Kachel im ersten Bildschirm steht (`docs/decisions/2026-12-24-taste-engine.md`)
3. Live-Bereich: 3D-Ansicht randlos über die volle Fensterbreite, ihre Karten stehen in der Flucht der Seitenspalte. Darunter zwei Statuskacheln, mobil Status zuerst
4. Tagline mit Wort-für-Wort-Einfärbung
5. "So findest du mich unterwegs": 3 Schritte, Simulation, Spot, Cheering Spots
6. Pinnwand, darunter Meldungen und Anmeldung (nur wenn eingerichtet)
7. Zwischenzeiten und Strecke
8. FAQ (7 Fragen)
9. Abschluss mit derselben Hauptaktion
10. Einstellungen (nur Dima)
11. Footer mit Quellen, Impressum, Datenschutz und der Wahl des Logos

Hauptaktion je Phase: vor dem Start "Spot setzen" (#spots), live "Live verfolgen" (#live), im Ziel "Zeiten ansehen" (#ergebnis).

## Regeln
- Schrift: San Francisco auf Apple-Geräten (`-apple-system`, in Chrome am Mac `BlinkMacSystemFont`), überall sonst Geist. Zahlen in derselben Schrift mit gleich breiten Ziffern (`.mono`), Geist Mono nur noch auf der Startnummer in 3D. Max. Gewicht 600, keine Kursive
- Größen nur aus der Tailwind-Skala, jede Textart als benannter Stil (`heading-1` bis `caption-5`)
- Abstände nur 2/4/8/12/16/24/32/40/48/64/80/96 px (`--s25` bis `--s900`), Radien nur Tailwind-Werte (Karten 24, Buttons rund)
- Dunkelmodus: Flächen nur #000000, #1D1D1F, #2C2C2E, #424245, #636366
- Abschnitte trennen sich durch Flächen: `.band` legt einen grauen Streifen über die volle Breite, Kacheln (`--tile`) und Felder (`--field`) tauschen darauf ihre Farbe. Kacheln ohne Rahmen und ohne Schatten, Linien nur in Tabellen, FAQ und Formularen. Eingabefelder haben einen Rand in `--field-line` (mindestens 3:1)
- Überschrift links, Inhalt rechts (`.aside`) bei Pinnwand, Meldungen, Zeiten, FAQ und Einstellungen. Keine kleinen Rubrikzeilen über den Überschriften, keine Pillen für reinen Text
- Die Flächenregel gilt für UI-Flächen, nicht für 3D-Figuren und die 3D-Stadt. Haut und Haare der Figuren haben eine eigene Palette in `tokens.css` (`--figure-skin-1` bis `-3`, `--figure-hair-1` bis `-3`, hell und dunkel), Boden, Gebäude und Bäume der Stadt ebenso (`--ground`, `--building`, `--tree`, `--trunk`). Wahrzeichen in Stein `--landmark`, die Sagrada Família dazu in `--landmark-old` (dunkler, brauner Stein der ältesten Teile, Geburtsfassade und Apsis), `--landmark-new` (heller Stein der neuen Türme) und `--landmark-glaze` (weiße Keramik an Kreuz, Stern und Figuren, auch im Dunkelmodus hell). Zwischentöne mischt das Modell aus zwei dieser Tokens (`mix` an `ColorRange`) statt neue anzulegen: Langhaus, helle Kegel und ruhige Scheiben der Glockentürme, in beiden Modellen gleich. `--flag-1`, `--flag-2` und `--flag-4` bis `--flag-6` kommen an der Kirche nur gedämpft vor, am Obst auf den Giebeln und am roten Kreuz über der Zypresse. Das Verhältnis der Helligkeiten folgt Fotos: Geburtsfassade dunkel, Apsis höchstens ein Viertel dunkler, Langhaus deutlich heller, obere Giebel fast weiß. Die Elbphilharmonie in Backstein `--landmark-brick` und Glas `--landmark-glass`. Barcelonas Bauten an der Strecke dazu in `--landmark-red` (Backstein), `--landmark-gold`, `--landmark-iron`, `--landmark-blue` und `--landmark-tile`, der hellere Ziegel des Arc de Triomf in `--landmark-arc`. Die Bleche der Torre Glòries mischt der Shader aus `--landmark-sheet-red`, `--landmark-sheet-blue` und `--landmark-glass`. Der Boden der 3D-Stadt ist auch im Dunkelmodus nie schwarz
- Farbverteilung etwa 60/30/10, 3D-Ansicht nicht mitgezählt: 60 % Grundfläche (`--bg`), 30 % zweite Fläche (`--band`, `--tile`), 10 % Blau. Als Fläche gibt es Blau (`.on-accent`) nur in der Kachel "Wo ist Dima?" und im Abschluss, Text darauf immer weiß
- Startseite: jede Rennkarte zeigt ihre Strecke als eine Linie in `--route`, aus den Punkten der Rennseite. Die Fußzeile steht auf kurzen Seiten unten am Fenster
- Stehen zwei Abschnitte auf derselben Fläche hintereinander, gibt es den Abschnittsabstand nur einmal
- Regler: 44 px hoch, Spur 8 px in `--line`, Griff 24 px in `--route` (`global.css`). In einer Knopfgruppe steht nur eine Auswahl, Aktionen wie "Pause" bekommen einen eigenen Knopf
- Datenzeilen (Statuskachel, Zwischenzeiten): Name links, Wert rechtsbündig, dazwischen feine Linien. Prognosen in der Tabelle in `--muted`
- Streckenbalken in der blauen Kachel: alles in Weiß. Läufer als großer Punkt, Spots als kleine Punkte, der eigene als Ring, Ziel als Strich. Darunter die nächste Ankunft
- Akzente: Ultramarin `--accent` für Aktionen, `--link` für Text und Links, `--route` für die Strecke. `--signal` (Rot) nur für den Läufer, Live und Puls, in der 2D-Karte und im Vorschaubild auch für den Startpunkt und den Ring um Spots. Nie für Buttons oder Text
- Türkis `--sea` nur für die Säume neben dem Streckenband auf den Abschnitten am Meer, in 3D und in der 2D-Karte. Nie als Fläche, nie für Text. Begründung: `docs/decisions/2026-12-02-meer-band.md`
- Blau in fünf Helligkeiten (`--heat-1` bis `--heat-5`) nur für die eingefärbte Strecke im Ergebnis und ihre Legende. Nie als Fläche, nie für Text. Begründung: `docs/decisions/2026-12-18-ergebnisseite.md`
- Boden der 3D-Karte: Straßen `--street`, Zebrastreifen `--crossing`, Strand `--sand`, Sportplätze `--pitch`. Offenes Meer `--ocean` mit Wellen `--ocean-wave` und Brandung `--surf`. Nur in der 3D-Karte, nie für UI-Flächen. Alle bleiben blasser als die Strecke. Begründung: `docs/decisions/2026-12-22-kartendetails.md`
- Hintergründe flach, keine Verläufe, auch nicht im Text
- Bewegung: cubic-bezier(0.22,1,0.36,1), 500 ms für Position, 300 ms für Farbe, nur transform und opacity
- Icons: Phosphor als Inline-SVG
- Logo: das R aus Laufbahnen (`Logo.astro`), immer als Kachel mit 22 % Radius. Ab 48 px drei Bahnen, darunter zwei. Farben nur über `--logo-bg` und `--logo-fg` in Blau, Hell oder Schwarz, Blau ist Standard. Es steht in der Navigation, über der H1 der Startseite und in der Auswahl im Footer, nie in der 3D-Ansicht. Begründung: `docs/decisions/2026-12-28-logo.md`
- Texte ohne Bindestriche als Satzzeichen, Systemmeldungen ohne Ausrufezeichen, Formularfehler direkt am Feld

## Ergänzung 12.11.: Video als Zielbild
Für Overlays auf der Karte (HUD-Karten, Panel, Kartenbuttons, Meldungen) gilt der Look aus dem Video: halbtransparente Flächen mit Hintergrundunschärfe, wie die Navigation sie schon hat. Alle anderen Regeln bleiben. Referenz: `docs/VISION.md` und `docs/reference/munich-video/`.

## Ergänzung 25.11.: Regeln aus Apples HIG
Ausgewählt aus dem Skill apple-design (github.com/dickwu/apple-design-skill), Seiten Liquid Glass, Materials, Accessibility, Dark Mode, Motion, Maps, Charts und Charting Data. In eigenen Worten, nur was für eine Webseite mit Karte passt. Bei Widerspruch gelten die Regeln oben. Begründung: `docs/decisions/2026-11-25-apple-hig.md`.

### Glas (Overlays auf der Karte)
- Zwei Ebenen: Inhalt (Karte, 3D-Szene, Abschnitte der Seite) ist nie Glas. Glas gibt es nur für Bedienelemente, die über der Karte schweben: Navigation, HUD-Karten, Panel, Kartenbuttons, Meldungen
- Sparsam: höchstens drei Glasflächen gleichzeitig sichtbar, nie Glas auf Glas
- Zwei Stärken. Normal für alles mit Text (HUD, Panel, Meldungen): Unschärfe 24 px, Füllung 72 % (`--glass`), die Navigation 80 % (`--nav-bg`). Klar nur für reine Icon-Buttons über der Karte: Unschärfe 12 px, Füllung 40 %. Liegt helles Kartenmaterial darunter, bekommt klares Glas eine dunkle Abdunklung von 35 %
- Rand: 1 px in `--line` mit 50 % Deckkraft, damit die Fläche sich vom Kartengrund löst. Keine zusätzlichen Schatten im Dunkelmodus
- Farbe auf Glas sparsam: Text und Icons in `--ink`, Grau nur als `--glass-muted`. Das normale `--muted` fällt über Strecke und Hauswänden unter 4,5:1. Farbig nur Status (Live, geschätzt) und höchstens eine Hauptaktion je Ansicht, dann farbiger Hintergrund statt farbiger Schrift
- Kontrast gilt an der ungünstigsten Stelle: Text auf Glas muss auch über Wasser, Parks und der Route 4,5:1 schaffen. Prüfen mit der Karte in der Ruhelage und beim Mitfahren
- Fallbacks: bei `prefers-reduced-transparency: reduce` und bei `prefers-contrast: more` werden Glasflächen deckend (`--surface`), der Rand wird voll `--line`. Safari kennt `prefers-reduced-transparency` nicht, deshalb muss die Fläche auch ohne diese Abfrage lesbar sein
- Performance: `backdrop-filter` über der laufenden 3D-Szene ist teuer. Glasflächen klein halten, keine Glasfläche über die ganze Breite auf dem Handy

### Barrierefreiheit
- Kontrast mindestens 4,5:1 für Text, 3:1 für Icons und Linien, in hell und dunkel
- Nie nur über Farbe: Route erledigt und offen, Live und geschätzt, Fahnen der Spots haben zusätzlich Form, Muster oder Text
- Tippflächen mindestens 44 × 44 px, auch wenn das Icon kleiner ist. Abstand zwischen Kartenbuttons mindestens `--s100`
- Alles, was per Geste geht (Karte ziehen, zoomen, Kamera wechseln), hat auch einen Button und geht per Tastatur
- Keine Meldungen, die von selbst verschwinden, bevor man sie lesen kann. Wichtige Meldungen bleiben, bis man sie schließt
- Karte und 3D-Szene haben eine Textalternative: wo Dima gerade ist, als Satz mit km und Uhrzeit

### Dunkelmodus
- Kein eigener Hell/Dunkel-Schalter auf der Seite, der Tracker folgt dem System. `data-theme` bleibt nur für Tests und Screenshots
- Beide Modi gleich gut. Abnahme auch mit erhöhtem Kontrast und reduzierter Transparenz, einzeln und zusammen
- Bilder mit weißem Grund (Fotos auf der Pinnwand) im Dunkelmodus leicht abdunkeln, damit sie nicht leuchten

### Bewegung
- Bewegung nur mit Zweck: Position des Läufers, Kamerawechsel, Zustandswechsel. Nichts animiert nur zur Zierde
- Häufige Bedienung (Buttons, Tabs, Panel auf und zu) bekommt höchstens die Farbüberblendung von 300 ms, keine Wege
- Jede Animation lässt sich unterbrechen. Niemand wartet auf eine Animation, bevor er weiterklicken kann
- Bei `prefers-reduced-motion: reduce`: Kameraflüge werden Schnitte, der Läufer springt statt zu gleiten, keine Einblendungen beim Scrollen. Information darf nie nur in Bewegung stecken
- Nichts blinkt. Der Live-Punkt pulsiert höchstens langsam und nur über opacity

### Karte
- Die Karte bleibt bedienbar. Overlays verdecken nie dauerhaft die Mitte und nie die Quellenangabe der Kartendaten
- Ausgewählte Elemente (Spot, Landmark, Läufer) bekommen Umriss und Farbwechsel, nicht nur Farbe
- Spots, die sich überlappen, werden zu einer Markierung mit Zahl zusammengefasst und lösen sich beim Hineinzoomen auf
- Details nach Zoomstufe: weit weg nur Route, Start, Ziel und Läufer, nah dran Landmarks und Spots mit Namen
- Umgebung neben der Strecke gedämpft, damit die Route führt
- Eigene Buttons auf der Karte heben sich durch Glas oder Rand ab, nie durch kräftige Farbe
- 3D-Karte am Handy: Ein Finger hoch oder runter scrollt die Seite, seitlich angesetzt bewegt er die Karte, zwei Finger zoomen. Begründung: `docs/decisions/2027-01-01-scrollen-auf-der-karte.md`
- Kameraleiste (Zoom, Zentrieren, 2D): am Mac und Tablet waagerecht unter dem Panel "Dima", genauso breit. Am Handy senkrecht, hoch am rechten Rand, quer unten neben dem Panel. Begründung: `docs/decisions/2026-12-30-kameraleiste.md`

### Diagramme (Zwischenzeiten, Pace, Puls, Höhe)
- Bekannte Formen: Linie für Verlauf über die Strecke, Balken für Abschnitte. Keine neuen Diagrammtypen
- Jedes Diagramm hat einen Titel, der sagt, was man sieht, und einen Satz mit der Kernaussage in echten Zahlen
- Alle Diagramme gleich aufgebaut: gleiche Achse für km, gleiche Farben, gleiche Schrift (Zahlen mit gleich breiten Ziffern)
- Balken starten bei null. Achsen mit runden Schritten (0, 5, 10 km), wenige Gitterlinien
- Wichtiges ist ohne Hover oder Antippen sichtbar. Antippen zeigt nur Details
- Barrierefrei: Text oder Tabelle mit denselben Werten als Alternative. Beschreibungen mit echten Werten statt "schnell" oder "fast", Datum und Einheiten ausgeschrieben

## Ergänzung 25.11.: Umsetzung im Browser
Ausgewählt aus ui-skills (github.com/ibelick/ui-skills, MIT): fixing-motion-performance, fixing-accessibility, Teile von baseline-ui und fixing-metadata. Ergänzt den HIG-Abschnitt um das Wie im Code. Bei Widerspruch gelten die Regeln oben. Begründung: `docs/decisions/2026-11-25-ui-skills.md`.

### Bewegung und Leistung (3D-Szene, HUD)
- Jede `requestAnimationFrame`-Schleife hat eine Abbruchbedingung. Ist die Szene nicht sichtbar (IntersectionObserver) oder der Tab im Hintergrund (`visibilitychange`), steht die Schleife
- Nie auf Scroll-Events animieren. Für Einblendungen beim Scrollen `animation-timeline: view()` oder IntersectionObserver
- Erst alle Maße lesen, dann schreiben. Nie Layout lesen und schreiben im selben Frame, nie während einer Animation messen
- Wege, die nach Layout aussehen (Panel auf und zu, Karten umsortieren), laufen über transform, bei Bedarf als FLIP
- `will-change` nur während der Animation setzen und danach entfernen
- Unschärfe nie animieren. Glasflächen blenden über opacity und transform ein, `backdrop-filter` bleibt dabei fest
- CSS-Variablen nicht für Position, transform oder opacity animieren
- View Transitions nur für Seitenwechsel, nicht für das HUD

### Barrierefreiheit im Code
- Native Elemente zuerst: `button`, `a`, `input`. ARIA nur, wenn HTML es nicht schon löst
- Icon-Buttons haben `aria-label`, Icons darin `aria-hidden="true"`
- Formularfehler: Feld mit `aria-invalid="true"` und `aria-describedby` auf den Fehlertext direkt darunter
- Wechsel der Datenquelle (live, geschätzt) und neue Zwischenzeiten im HUD werden über `aria-live="polite"` angesagt. Laden zeigt `aria-busy` oder einen Statustext
- Panel und Vollbildmenü: Fokus beim Öffnen hinein, beim Schließen zurück auf den Auslöser, Escape schließt, solange offen bleibt der Fokus drin
- Aufklappbares hat `aria-expanded` und `aria-controls`
- Hover allein reicht nie, jede Hover-Info ist auch per Tastatur und Antippen erreichbar
- Kein `tabindex` größer als 0, Fokusrahmen nie ohne sichtbaren Ersatz entfernen
- Überschriften ohne Sprung in der Ebene, Listen als `ul` oder `ol`, Tabellen mit `th`

### Layout
- Volle Höhe mit `100dvh`, nie `100vh`
- Alles mit `position: fixed` (Navigation, HUD, Kartenbuttons) hält `env(safe-area-inset-*)` ein
- Feste Ebenen für z-index statt freier Werte: Karte, HUD, Navigation, Panel, Meldung. Die Werte stehen als Tokens in `tokens.css`, sobald das HUD gebaut wird
- Quadratische Elemente mit `aspect-ratio: 1` oder gleicher Breite und Höhe aus einem Token

### Metadaten (geteilte Rennseite)
- Rennseiten haben `og:title`, `og:description`, `og:image` und `og:url` mit absoluter URL, `twitter:card` ist `summary_large_image`
- Titel überall im gleichen Format, Beschreibung als einfacher Text
- `theme-color` passend zu `--bg`, hell und dunkel getrennt
- `noindex` bleibt Standard in `Base.astro`. Ob Rennseiten indexiert werden, entscheidet Checkpoint C
- Keine erfundenen strukturierten Daten. JSON-LD nur, wenn es genau dem sichtbaren Inhalt entspricht
- Vorschau auf einer echten URL prüfen, nicht auf localhost

## Bewusst nicht übernommen
404, Cookie-Banner: für einen privaten Tracker ohne Tracking nicht passend. Bei öffentlicher Domain neu prüfen (Fable-Checkpoint C). Impressum und Datenschutz gibt es seit dem 22.12.2026 (`docs/decisions/2026-12-22-rechtliches.md`).
