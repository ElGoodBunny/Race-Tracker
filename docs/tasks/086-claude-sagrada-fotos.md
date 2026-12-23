# 086 Sagrada Família nach Fotos
Besitzer: claude
Status: in Arbeit
Branch: claude/086-sagrada-fotos
Roadmap: Phase 2, Schritt 14 (Wahrzeichen)
Klasse: Oberfläche
Risiko: normal

## Worum es geht
Dima will die Wahrzeichen "noch realistischer bzw. detaillierter" und hat eine Gegenprüfung bestellt. Paket 082 hat nach Texten gebaut, ohne ein Foto. Jetzt gibt es Fotos. Der Vergleich zeigt: Umriss und Höhen stimmen, aber die Glockentürme stehen falsch verteilt, ihre Spitzen sehen anders aus und sind viel zu bunt, das Obst ist doppelt so groß wie echt, und Langhaus und Geburtsfassade haben fast denselben Ton.

## Material
- Fotos `/tmp/ref/gaudi_placa/` (Geburtsfassade, gute: 28, 18, 22, 27, 4, 7, 10, 29) und `/tmp/ref/sagrada/` (Passionsfassade: 44, 22, 1, 51), zuerst `/tmp/ref/README.md` lesen (Google Landmarks Dataset v2, Fotos aus Wikimedia Commons). Nummer = Platz in der sortierten Dateiliste. Nur ansehen und messen. Kein Foto ins Repo, keins ins Netz
- Die Fotos sind von vor 2019. Kräne, Gerüste und das unfertige Langhausdach gehören nicht ins Modell. Von Jesus, Maria und den Evangelisten gibt es kein Foto, dort bleibt es bei den Quellen im Kopfkommentar
- Werkzeug `/tmp/kit2/README.md`. Vergleichsbilder des Sichtprüfers: `/tmp/sp2/v4-sagrada-geburt.jpg`, `v5-sagrada-passion.jpg`, `v6-spitzen.jpg`, `v7-langhaus.jpg`
- Die Zahlen unten hat der Sichtprüfer gemessen, Maßstab ist der belegte innere Turm mit 107 m. Prüf jede, bevor du danach baust, an den genannten Fotos. Weicht deine Messung ab, nimm deine und schreib sie ins Ergebnis

## Auftrag
In der Reihenfolge der Wirkung im Kameramoment. Dort steht die Kamera im Ostnordosten (56° bis 73°), die Kirche ist am Handy 150 × 250 px groß, und das Schild des Läufers liegt auf den Portalen. Man sieht also vor allem Türme, Spitzen, Langhaus und die obere Hälfte der Geburtsfassade.

| Teil | Soll nach Foto |
|---|---|
| Abstand der Glockentürme | zwei Paare mit großer Lücke: 8,7 / 15,8 / 8,5 m. Also z = ±7,6 und ±15,5 statt ±4,4 und ±12,6, Außenkante 19,4 m, das passt zum OSM-Umriss. Portale auf 0 und ±11,6, Fassadenkörper, Brücke und Passionsgiebel ziehen mit. In der Lücke sieht man die mittleren Türme |
| Schäfte der Glockentürme | drei Zonen. Ab 62 m bis zum Kegel dichte Reihen von Schalllamellen (1,2 bis 2 m hoch) zwischen senkrechten Rippen, deutlich dunkler als der Stein darunter. Darunter 3,6 m geschlossenes Band. Dann schmale hohe Schlitze von 49 bis 58,6 m. Darunter fast geschlossen. Heute ein gleichmäßiges Karo |
| Ende des Schafts | Durchmesser 4,6 bis 4,7 m, heute 3,4 m |
| Spitzen | alle vier einer Fassade gleich, von unten: hellgrauer Steinkegel 8,7 m hoch (4,7 auf 2,7 m Durchmesser, `#9E948E`), rot und weiß 2,4 m, Knauf mit Loch und heller Schaft 4,5 m (Durchmesser 2,4 m, `#948276`), gefüllte Scheibe 3,6 m mit rotem Kern und hellen Kugeln am Rand. Kein Kreuz darüber, kein offener Ring, kein Grün. Passion wärmer: Kegel `#A2927C`, Scheibe `#B28F7A`. Der helle Kegel über dem dunklen Schaft ist das, woran man die Türme aus der Ferne erkennt |
| Langhaus | deutlich heller als die Geburtsfassade, `#B8A78C`, obere Giebel fast weiß `#EBECEE` |
| Obere Giebel | offene A-Form aus zwei Streben, dahinter dunkel, oben ein kleiner Fruchtkorb, unten ein ovales Fenster in einer hellen Wand |
| Seitenschiff | je Joch eine große Rose (Durchmesser 5 m, Mitte 17 m), darüber drei schmale Fenster von 22 bis 27 m, Giebel von 27,5 bis 41 m |
| Obst | halb so breit (2,0 m, 2,3 bis 3,3 m hoch) und gedämpft: `#A2867D`, `#918B6E`, `#956F75`, `#91937E`. Mit Stein mischen statt neuer Tokens, zum Beispiel über ein Feld an `ColorRange` |
| Geburtsfassade | dunkler, rauer Stein `#8F725A` (Farbton 28°), drei tiefe Portale unter steilen, spitzen Giebeln, der mittlere am höchsten. Unruhige Oberfläche mit hellen und dunklen Flecken statt glatter Wand. Portale dunkelbraun und tief, nicht graublau wie ein Tor |
| Zypresse | graugrün `#887F6C` mit weißen Tauben, etwa 53 bis 68 m (±4 m, geschätzt), nicht sattes Grün |
| Apsis | deutlich dunkler, `#423E3C` und `#5C4832` auf Fotos im Schatten, Fialen als kräftige gestufte Steintürme (rund 4 m breit, bis 44 bis 50 m), keine bunten Kugeln. "Keine schwarzen Stellen" gilt weiter: höchstens 25 % dunkler als die Geburtsfassade |
| Mittlere Türme | ohne Foto. Kontrast der Rauten um ein Drittel senken, sonst nichts |

1. Das Modell für die Übersicht (`sagradaModel`) zieht mit: gleicher Abstand der Glockentürme, Spitzen in denselben ruhigen Farben, hellgrauer Kegel. Sonst springt die Kirche beim Flug in die Übersicht. Höchstens 6.500 Dreiecke. Der Test, der Dreieckszahl und Prüfsumme festhält, bekommt den neuen Stand
2. Farben nur aus Tokens. Zuerst Werte und Zuordnung der vorhandenen Tokens `--landmark-old` und `--landmark-new` ändern (gerechnet etwa `#BC987C` für den alten Stein), neue nur, wenn es nicht reicht. Hell und dunkel, mit Regel in `docs/DESIGN.md`
3. Tests zuerst rot in `tests/sagrada.test.ts`: Lücke zwischen den Paaren mindestens 1,8 mal der Abstand im Paar, in beiden Modellen. Teile und Höhen der Spitzen. Die Kirche steht mittig auf ihrem Umriss, Jesusturm über der Vierung (heute bleibt alles grün, wenn man das Detailmodell um 10 m verschiebt). Langhaus heller als Geburtsfassade, Apsis dunkler. Der Shader: `onBeforeCompile` mit `ShaderLib.lambert` aufrufen und prüfen, dass jede Ersetzung gegriffen hat und `vCarve` gesetzt wird. Heute bleibt alles grün, wenn `vCarve` nie gesetzt wird
4. Kapellen der Apsis und ihre Fenster sind heute nach innen gewunden und nur wegen `DoubleSide` zu sehen (`.reverse()` in `apseAndSacristy`). Richtig herum bauen
5. Kopfkommentar: Was aus Fotos gemessen ist, steht dort mit Quelle (Google Landmarks Dataset v2, Wikimedia Commons, gelesen am 23.12.2026). Überholte Angaben raus
6. Rechenlast: Detailmodell höchstens 17.500 Dreiecke (heute 15.889), ein Zeichenaufruf. Messen mit `/tmp/kit2/sweep.cjs`: km 13,2 bis 14,8, Desktop und Handy, normal und ganz herausgezoomt, kein Punkt über 119.000 (heute höchstens 115.504 bei km 13,85 ganz herausgezoomt)
7. Sichtprüfung in mehreren Runden: Modell neben Foto aus derselben Richtung (Geburtsfassade, Passionsfassade, Langhaus, Apsis), dann die Rennseite bei km 13,5, 13,65, 13,75, 13,86, 14,0, Handy und Desktop, hell und dunkel, und die Übersicht. Nachbessern, bis man die Kirche auf den ersten Blick erkennt und nichts flimmert (Bilder mit 2 m Abstand vergleichen). Neue Bilder an die Stelle der alten

## Erlaubte Dateien
- `src/lib/view3d/landmarks.ts`
- `src/styles/tokens.css`
- `src/lib/view3d/view.ts`
- `tests/sagrada.test.ts`
- `tests/landmarks.test.ts`
- `docs/DESIGN.md`
- `docs/decisions/2026-12-23-wahrzeichen-detail/sagrada-modell.jpg`
- `docs/decisions/2026-12-23-wahrzeichen-detail/sagrada-moment.jpg`
- `docs/tasks/086-claude-sagrada-fotos.md`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build` grün
- Messung und Bilder wie oben, mit Zahlen im Ergebnis
- Vergleich Foto neben Modell nach `/tmp/<dein Ordner>/`, Pfade im Ergebnis
- Hell und dunkel keine schwarzen Flächen, Themenwechsel malt beide Modelle neu

## Nicht Teil des Pakets
- Arc de Triomf und Torre Glòries (Paket 085 läuft parallel und ändert in `landmarks.ts` nur `TOWER`, `SHEETS`, `GRAIN`, `MOSAIC`, `grainAttribute` und `drawGrain`). Du fasst dort die Funktionen der Sagrada, `drawCarve`, `paintModel` und `ColorRange` an
- `createLandmarks`, Kamera, Dunst (Paket 084 läuft parallel). In `view.ts` nur die Tokenliste, falls nötig. In `tests/sagrada.test.ts` nicht die Fälle zu `momentDepth` und zum sichtbaren Modell
- Elbphilharmonie
- Licht: Die Sonne steht seit heute im Südsüdosten, das ist deine Basis

## Annahmen
- Der flache, helle Stil der Karte bleibt. Form, Proportion und Farbe sollen stimmen
- `docs/decisions/2026-12-23-wahrzeichen-detail.md` schreibt der Disponent nach dem Zusammenführen

## Rückfragen

## Ergebnis

## Tore

## Review
