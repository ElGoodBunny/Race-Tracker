# 085 Arc de Triomf und Torre Glòries nach Fotos
Besitzer: claude
Status: in Arbeit
Branch: claude/085-arc-glories-fotos
Roadmap: Phase 2, Schritt 14 (Wahrzeichen)
Klasse: Oberfläche
Risiko: normal

## Worum es geht
Dima will die Wahrzeichen "noch realistischer bzw. detaillierter" und hat eine Gegenprüfung bestellt. Paket 083 hat nach Texten gebaut, ohne ein Foto. Jetzt gibt es Fotos, und der Vergleich zeigt klare Fehler: Am Arc de Triomf sind Sockelbänder, Kuppeln, Kronen und die Höhe der Öffnung falsch, das Band um die Pfeiler fehlt. Die Torre Glòries ist zu bunt, ihr fehlen die waagerechten Ringe, und die helle Gitterkuppel gibt es so nicht.

## Material
- Fotos `/tmp/ref/arc/` und `/tmp/ref/glories/`, zuerst `/tmp/ref/README.md` lesen (Google Landmarks Dataset v2, Fotos aus Wikimedia Commons). Nummer = Platz in der sortierten Dateiliste. Nur ansehen und messen. Kein Foto ins Repo, keins ins Netz
- Werkzeug `/tmp/kit2/README.md`. Vergleichsbilder des Sichtprüfers: `/tmp/sp2/v1-arc-front.jpg`, `v2-arc-schraeg.jpg`, `v3-glories.jpg`, `z-splitter.jpg`
- Die Zahlen unten hat der Sichtprüfer gemessen. Prüf jede, bevor du danach baust, an den genannten Fotos. Weicht deine Messung ab, nimm deine und schreib sie ins Ergebnis

## Auftrag
### Arc de Triomf (`arc` in `sights.ts`)
Höhen bei 29,8 m Gesamthöhe, gemessen an den Fotos 73 und 119, dazu 29, 55, 37, 51. Der Bau ist rundum Ziegel, Stein ist nur, was unten so steht. Grün, Gold und Weiß als Flächen gibt es nicht.

| Teil | Soll |
|---|---|
| Fuß | 0 bis 0,6 m Stein, darüber bis 2,4 m ein ausgestellter Ziegelfuß, 3,1 bis 3,9 m eine Reihe rechteckiger Ziegelringe als Muster, Kante bei 4,3 m. Die grüne Bande und die gelb-roten Streifen fallen weg |
| Untere Pfeiler | je Feld fünf hellere Streifen, 0,3 m hoch, Abstand 0,83 m, zwischen 4,6 und 8,3 m, Mittel `#B68A67` |
| Kämpferband | 8,9 bis 10,4 m, um Pfeiler und Türme, steht 0,2 m vor. Cremegelbe Sterne auf dunklem Grün in Ziegelrahmen, Mittel `#AB845F` |
| Öffnung | halbe Breite 5,75 m, Kämpfer 11,05 m, Scheitel 16,8 m (56 % der Höhe). Bleibt frei, man läuft hindurch |
| Bogenkranz | 1,9 m breit, ganz in einem Steingrau `#B3A899`, Wappen nur als Relief, außen Blattzacken |
| Zwickel | je Seite drei auf die Spitze gestellte Quadrate aus Ziegel |
| Fries | Konsolenreihe 19,5 bis 20,5 m, Relief 20,5 bis 23,0 m, 15,86 m breit |
| Gesims | Konsolen 23 bis 24 m, Sternreihe 24,4 bis 25 m, Oberkante 25,5 m |
| Türme | bei u = ±13,1 und ±9,3, achteckig mit senkrechten Kanten, vom Boden bis zum Kranz. Mit Kranz 29,9 m breit (belegt 29,8 m) |
| Konsolenkranz | achteckig, Durchmesser 2,3 m bei 23,4 m auf 3,65 m, dann gerade von 24,4 bis 26,0 m mit einer Sternreihe |
| Kuppel | Durchmesser 3,05 m, 26,0 bis 28,1 m, Ziegelrippen mit schmalen dunklen Glasfeldern |
| Krone | ziegelrot, Hals 0,85 m dick und 0,6 m hoch, Krone 1,65 m, 28,7 bis 29,8 m |
| Famen | Fuß 20,8 m, 2,7 m hoch, Flügel nach oben, Stein `#B2967D`, Trompete kaum zu sehen |
| Mittelwappen | Stein `#C3AF91`, 3,9 m breit, 24,3 bis 27,5 m, Löwen direkt am Schild |
| Durchgang | Ziegel, keine Kachelbänder |

- Fehler im heutigen Modell: Die äußeren Schäfte sind oben offen und ragen über das Gesims, bei km 42,15 scheint der Boden durch (`z-splitter.jpg`)
- Ziegelfarbe: auf Fotos in der Sonne `#CF9875`, im Schatten `#9A7155`. Dima sieht den Bogen von Nordwesten, also im Schatten, dort wird aus `--landmark-red` heute `#804730`. Eigener Token nur für den Arc, gerechnet `#E0A684` (hell) und etwa `#9A6E58` (dunkel), am Bild nachstellen. `--landmark-red` bleibt für die anderen Ziegelbauten, wie es ist. `--landmark-green` entfällt, wenn nichts es mehr braucht
- Höchstens 6.900 Dreiecke, ein Zeichenaufruf. Bei km 25,29 ganz herausgezoomt steht der Bogen im engsten Bild der Strecke (117.394 von 120.000). Ringe, Streifen und Sterne dürfen Muster sein

### Torre Glòries (`glories` in `sights.ts`, `TOWER` in `landmarks.ts`)
Die Silhouette stimmt auf 2 % und bleibt. Nur die Farbe, das Muster und die Kuppel ändern sich.
- **Ton:** entsättigtes Blaugrau mit silbernem Glanz, kein Königsblau. Mittlere Farbe auf Fotos: 1 bis 32 m `#594F4A` bis `#655C5C`, 32 bis 45 m `#656667`, 45 bis 60 m `#656F73`, 75 bis 113 m `#5E717C` bis `#647884`, Kuppel `#5E6B75`. Eigene Token für Rot und Blau des Turms, gerechnet `#C08779` und `#89AFC2`, dazu dunkel. `--flag-1` und `--flag-3` fallen aus `SHEETS`, sie leuchten im Dunkelmodus
- **Rot:** bis 32 m sind 25 bis 35 % der Fläche rot (heute 87 bis 96 %), 32 bis 45 m 14 %, 45 bis 60 m 3 %, darüber nur einzelne Flecken von 4 bis 6 m zwischen 70 und 110 m. Zwei bis drei schmale Flammen reichen bis etwa 60 m (Fotos 6, 47, 77, 81, 86). Kein weicher Farbverlauf wie eine Lavalampe: Das Bild entsteht aus einzelnen Platten
- **Ringe:** alle 4,4 m eine dunkle Linie, rund 0,5 m hoch, bis in die Kuppel. Zwei dunklere Fensterreihen bei etwa 31 und 72 m. Das prägt den Turm auf jedem Foto, auch klein. Im Schwenk am Handy ist ein Ring rund 10 Gerätepixel hoch, eine Platte von 92,5 cm nur 2. Leg deshalb eine Lage größerer Platten (rund 1,2 × 2,2 m) darüber, die dort noch zu sehen ist
- **Kuppel:** gleiche Lamellen und Ringe wie die Wand, etwa 10 % dunkler, Übergang über 8 bis 10 m statt einer harten Kante. Waagerechte Linien stärker als senkrechte, kein weißes Gitter
- Der Wasserring am Fuß fällt weg, auf den Fotos sind dort Rasen, Mauer und Eingang
- **Zufall ohne Sinus:** `fract(sin(dot(…)) * 43758.5453)` rechnet auf Handy-Grafikchips ungenau. Eine Funktion ohne `sin` für `TOWER` und `drawGrain`. Das Muster der anderen Bauten darf sich dabei verschieben, Stärke und Größe bleiben
- Jedes Muster blendet in seinen Mittelwert, bevor es kleiner als ein Bildpunkt wird

### Für beide
1. Tests zuerst rot in `tests/sights.test.ts`: Teile und Höhen aus der Tabelle, Scheitel der Öffnung, keine offenen Schäfte über dem Gesims, Dreiecke, höchster Punkt 29,8 m. Die Mitte des Turms in `grain` stimmt mit der Mitte des Umrisses überein. Der Shader: `onBeforeCompile` mit `ShaderLib.lambert` aufrufen und prüfen, dass jede Ersetzung gegriffen hat und `setColors` die Farben der Bleche setzt. Heute bleibt alles grün, wenn man `paintSheets` löscht oder das Vorzeichen der Mitte dreht
2. Kopfkommentar von `sights.ts`: Was aus Fotos gemessen ist, steht dort mit Quelle (Google Landmarks Dataset v2, Wikimedia Commons, gelesen am 23.12.2026). Überholte Angaben raus
3. Rechenlast wie in Auftrag Arc, dazu Torre Glòries höchstens 3.500 Dreiecke. Messen mit `/tmp/kit2/sweep.cjs`: km 25,1 bis 25,5, 32,5 bis 33,3, 41,7 bis 42,19, Desktop und Handy, normal und ganz herausgezoomt, kein Punkt über 120.000
4. Sichtprüfung in mehreren Runden: Modell neben Foto aus derselben Richtung, dann die Rennseite bei km 32,75, 32,85, 32,92, 41,95, 42,05, 42,1, 42,15, Handy und Desktop, hell und dunkel. Nachbessern, bis man beide auf den ersten Blick erkennt und nichts flimmert (Bilder mit 2 m Abstand vergleichen). Neue Bilder an die Stelle der alten

## Erlaubte Dateien
- `src/lib/view3d/sights.ts`
- `src/lib/view3d/landmarks.ts`
- `src/styles/tokens.css`
- `src/lib/view3d/view.ts`
- `tests/sights.test.ts`
- `tests/landmarks.test.ts`
- `docs/DESIGN.md`
- `docs/decisions/2026-12-23-wahrzeichen-detail/glories-arc-modell.jpg`
- `docs/decisions/2026-12-23-wahrzeichen-detail/glories-arc-schwenk.jpg`
- `docs/tasks/085-claude-arc-glories-fotos.md`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build` grün
- Messung und Bilder wie oben, mit Zahlen im Ergebnis
- Die anderen zwölf Wahrzeichen in Form und Farbe wie vorher
- Vergleich Foto neben Modell nach `/tmp/<dein Ordner>/`, Pfade im Ergebnis

## Nicht Teil des Pakets
- Sagrada Família (Paket 086 läuft parallel und ändert in `landmarks.ts` die Funktionen der Sagrada, `drawCarve`, `paintModel` und `ColorRange`). Du fasst dort nur `TOWER`, `SHEETS`, `GRAIN`, `MOSAIC`, `grainAttribute` und `drawGrain` an
- Kamera, Dunst, Schwenks (Paket 084 läuft parallel). In `view.ts` nur die Tokenliste, falls nötig. In `tests/sights.test.ts` nicht die Fälle zum Schwenk
- Licht: Die Sonne steht seit heute im Südsüdosten, das ist deine Basis

## Annahmen
- Der flache, helle Stil der Karte bleibt. Form, Proportion und Farbe sollen stimmen
- Vom Dach des Arc gibt es kein Foto, es bleibt schlicht
- `docs/decisions/2026-12-23-wahrzeichen-detail.md` schreibt der Disponent nach dem Zusammenführen

## Rückfragen

## Ergebnis

## Tore

## Review
