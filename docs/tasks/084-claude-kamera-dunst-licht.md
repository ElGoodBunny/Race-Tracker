# 084 Kamera, Dunst und Licht an den Wahrzeichen
Besitzer: claude
Status: in Arbeit
Branch: claude/084-kamera-dunst
Roadmap: Phase 2, Schritt 14 (Wahrzeichen)
Klasse: Oberfläche
Risiko: normal

## Worum es geht
Dima am 23.12.: "gerne mit opus 5.6 gegenprüen und Fable als Advisor". Der Gegenleser hat den Stand von GitHub-PR 19 im Browser gemessen und Fehler rund um Dunst und Kamera gefunden. Der Advisor hat gezeigt, wie die Torre Glòries am Handy ganz ins Bild passt. Dieses Paket behebt beides. Die Sonne (`scene.ts`) ist schon umgestellt und gehört zur Basis.

Belegte Fehler, alle in der Zeile `const depth = …` in `view.ts`:
1. Kameramoment an der Sagrada (km 13,7), Karte kurz angefasst, dann herausgezoomt: Die Kirche verschwindet im Dunst. Die freie Kamera hält `heldDepth` fest, egal wie weit man danach herauszoomt
2. Schwenk (km 32,9), Karte angefasst: Der Dunst springt in einem Bild von 643 auf 932 m, nach einem Lauf an der Sagrada vorbei auf 611 m. Im Schwenk wird die Tiefe nie gemerkt
3. Ganz herausgezoomt (400 m), Karte angefasst und gedreht: Kirchenmodell, Kacheln und Bäume wechseln durch Rundung um 400 m hin und her
4. Aus Moment oder Schwenk auf "Übersicht" tippen: Die Karte ist rund eine Sekunde leer (52 von 72 Bildern), auf dem Rückweg rund 0,2 Sekunden. Das ist älter als PR 19
5. `closeUp` in `stats()` ist nur die Entscheidung, nicht was gezeichnet wird. Löscht man `landmarks.setNear(closeUp)`, bleiben alle Tests grün

## Auftrag
1. **Tiefe gehört zur Pose.** `Pose` in `camera.ts` bekommt ein Feld für den Abstand, nach dem Dunst, Sichttiefe und Kacheln gehen (ohne Angabe: `dist`). Das Rig rechnet es, `view.ts` wendet es nur an, die Sonderfälle dort fallen weg:
   - Übersicht: `dist`. Folgen: höchstens `FOLLOW_DIST_M`, wie heute
   - Moment und Schwenk: von der Tiefe beim Folgen zu `momentDepth(far, dist)`, erreicht bei einem Viertel des Gewichts (heute so beim Schwenk). `momentDepth` und seine Konstanten ziehen nach `camera.ts` um, `GLANCE_DEPTH_M` entfällt, wenn eine Regel für beide reicht (messen)
   - Flug: `mixPose` mischt die Tiefe wie den Abstand auf dem Logarithmus. Damit ist die Karte auf keinem Bild eines Flugs leer
   - Freie Kamera: `min(dist, tiefe * max(1, dist / abstand))` mit Tiefe und Abstand im Augenblick des Anfassens. Beim Anfassen springt nichts, beim Herauszoomen wächst die Tiefe mit
   Weicht deine Lösung davon ab, weil etwas nicht passt, begründe es im Ergebnis
2. **Bäume** richten sich nach derselben Tiefe statt nach `pose.dist`. Sonst verschwinden sie am Handy mitten in der Fahrt, sobald die Kamera weiter als 400 m weg ist, und flackern bei 400 m. Wie viele es höchstens sind (`FAR_M`, `FAR_MAX`), bleibt
3. **`closeUp` in `stats()`** kommt aus den sichtbaren Meshes (zum Beispiel ein Getter an `createLandmarks`), nicht aus der Entscheidung
4. **Schwenk zu Türmen aus größerer Entfernung.** Heute steht die Kamera bei 0,55 des Abstands vom Moment (`GLANCE_NEARER`), am Handy liegt die Spitze der Torre Glòries hinter den Karten für Puls und Rennzeit. Für Türme (`TALL_M` bis `TOWER_M`) geht der Anteil auf 1, der Blickpunkt von 44 auf rund 70 m. Versuch des Advisors: am Handy Turm ganz im Bild (168 px hoch, Spitze 12 px unter den Karten), Läufer 40 px groß und 47 px über dem Panel. Prüf, ob 16° (`GLANCE_TILT`) aus der Entfernung reicht, dann entfällt `TOWER_TILT` und weniger Häuser stehen im Weg. Der Anteil kommt aus `glance.ts` mit in `look`
   - Die Prüfung auf Häuser im Weg muss mit dem Abstand rechnen, den die Kamera wirklich hat, am Handy (rund 530 bis 670 m) und am Desktop. Der Umkreis `AROUND_M` muss dazu passen
   - Bei vollem Gewicht liegen Turmspitze und Läufer in der freien Fläche, am Handy (390 × 844) und am Desktop (1280 × 800). Test wie in `tests/moment.test.ts` mit `viewFrame` und `projector`
   - Die niedrigen Bauten (Arc de Triomf, Casa Batlló, Monumental und so weiter) bleiben, wie sie sind
5. **Rechenlast:** im Folgemodus an keinem Punkt mehr als 120.000 Dreiecke. Gemessen alle 10 m über alle Schwenks und den Moment (km 0 bis 0,6, 1,0 bis 2,2, 12,8 bis 14,6, 24,9 bis 25,6, 27,5 bis 31, 32,3 bis 33,5, 41,5 bis 42,19), 1280 × 800 und 390 × 844, normal und ganz herausgezoomt. Achtung beim Ausblenden des Schwenks um km 33,0: Dort kam der Versuch des Advisors auf 128.558, weil die Tiefe nicht mit dem Gewicht mitlief. Freie Kamera nach dem Anfassen und bis zu dreimal Herauszoomen: höchstens 400.000 wie in der Übersicht
6. **Tests zuerst rot**, in `tests/camera.test.ts`, `tests/moment.test.ts` und den Schwenk-Fällen in `tests/sights.test.ts`:
   - Anfassen im Moment und im Schwenk ändert die Tiefe nicht, auch nach einem vorherigen Moment
   - Herauszoomen der freien Kamera lässt die Tiefe mitwachsen, Hineinzoomen macht sie nicht kleiner als beim Anfassen, außer der Abstand selbst ist kleiner
   - Flug Moment zu Übersicht und zurück: Auf jedem Bild liegt der Blickpunkt vor dem Dunst (`depthRange` in `scene.ts`)
   - Ganz herausgezoomt anfassen und drehen: Die Tiefe bleibt klar unter der Schwelle der Kacheln
   - Nimm die Fälle zu `momentDepth` aus `tests/sagrada.test.ts` mit um, ohne einen zu verlieren
7. **e2e** in `e2e/follow-budget.e2e.ts`: `closeUp` prüft jetzt das Gezeichnete. Dazu ein Fall am Handy (390 × 844) mit dem Schwenk zur Torre Glòries und dem Moment, und einer: aus dem Moment in die Übersicht, kein Bild mit weniger als 10 Zeichenaufrufen. Du lässt das e2e selbst laufen: eigene Datei `pw.tmp.config.ts` nach dem Muster von `/tmp/w/pw.check.ts`, Port 4331 gehört dir. Die Datei committest du nicht

## Erlaubte Dateien
- `src/lib/view3d/camera.ts`
- `src/lib/view3d/view.ts`
- `src/lib/view3d/glance.ts`
- `src/lib/view3d/moment.ts`
- `src/lib/view3d/scene.ts`
- `src/lib/view3d/trees.ts`
- `src/lib/view3d/landmarks.ts`
- `tests/camera.test.ts`
- `tests/moment.test.ts`
- `tests/sagrada.test.ts`
- `tests/sights.test.ts`
- `tests/trees.test.ts`
- `e2e/follow-budget.e2e.ts`
- `docs/tasks/084-claude-kamera-dunst-licht.md`

## Prüfpunkt
- `npm run check`, `npm test`, `npm run build` grün, `e2e/follow-budget`, `e2e/race-page`, `e2e/pinch`, `e2e/center`, `e2e/free-area`, `e2e/scrub` grün
- Messung aus Auftrag 5 mit Zahlen im Ergebnis, vorher und nachher
- Die fünf Fehler oben im Browser nachgestellt, vorher und nachher (Skripte des Gegenlesers in `/tmp/gl2/`)
- Bilder vom Schwenk zur Torre Glòries am Handy und Desktop, hell und dunkel, bei km 32,75, 32,85, 32,92 und 33,0. Selbst angesehen: Turm ganz im Bild, Läufer sichtbar, Bäume springen nicht weg
- Wie viele der Messpunkte (alle 10 m) volle Sicht auf den Turm haben, vorher und nachher

## Nicht Teil des Pakets
- Aussehen der Bauten (Pakete 085 und 086 laufen parallel). In `landmarks.ts` fasst du nur `createLandmarks` an, in `tests/sights.test.ts` nur die Fälle zum Schwenk, in `tests/sagrada.test.ts` nur die zu `momentDepth` und zum sichtbaren Modell
- Fahrt des Moments an der Sagrada (Winkel, Dauer). Dass der Läufer dort am Handy hinter Häusern liegt, ist bekannt und wird Dima vorgelegt
- Bildrate anzeigen, Pixelverhältnis nachregeln

## Annahmen
- Ein kleinerer Läufer im Schwenk (40 px) passt zu Dimas Wahl "Weiter weg" vom 22.12.
- `docs/decisions/2026-12-23-wahrzeichen-detail.md` schreibt der Disponent nach dem Zusammenführen

## Rückfragen

## Ergebnis

## Tore

## Review
