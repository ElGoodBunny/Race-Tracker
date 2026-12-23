# Rennseite im Stil von apple.com (22.12.2026)

## Frage
Dima (22.12.): Die Seite soll moderner und mehr wie eine Apple-Seite aussehen. Bisher wirkt sie wie von einer KI gebaut, vor allem durch Orange auf Schwarz.

## Woran es lag
- Orange als Signal auf fast schwarzem Grund, dazu weiße Pillen als Buttons
- Verlauf im Titel, kleine Rubrikzeile über jeder Überschrift, Schreibmaschinenziffern
- Jede Fläche mit Rahmen, dazu gestrichelte Kästen für leere Listen und bunte Pillen für "Plan"
- Karten links ausgerichtet, rechts blieb ein Drittel der Seite leer

## Entscheidung
- Weiß und Hellgrau (dunkel: Schwarz und Dunkelgrau) wechseln sich in breiten Streifen ab. Kacheln ohne Rahmen und Schatten
- Eine Aktionsfarbe: Blau. Rot gibt es nur für den Läufer, Live und Puls
- San Francisco auf Apple-Geräten, sonst Geist. Die Schrift kommt vom Gerät, es wird nichts nachgeladen
- Zentrierter Hero mit großem Titel, die 3D-Ansicht folgt direkt darunter
- Navigation als schmale Leiste statt schwebender Pille. Auf dem Handy deckend, weil Unschärfe über die volle Breite vor der 3D-Ansicht teuer ist
- Pinnwand, Zeiten und FAQ mit Überschrift links und Inhalt rechts

## Nachtrag: 60/30/10
Dima (22.12.) schlägt 60 % Hauptfarbe, 30 % Zweitfarbe, 10 % Akzent vor, Beispiel apple.com/de/iphone-18-pro.
- Auf der Apple-Seite sind die Flächen Schwarz (#000000), Dunkelgrau (#1D1D1F) und gegen Ende Hellgrau (#F5F5F7). Blau tragen dort nur Links und Buttons, die kräftige Farbe kommt vom Produkt
- Gemessen im ersten Entwurf, Anteil an allen Pixeln am Desktop, hell: 49 % Weiß, 37 % Hellgrau, 1 % Blau. Dunkel: 40/42/1, die beiden dunklen Flächen waren kaum zu unterscheiden
- Jetzt sind die Kachel "Wo ist Dima?" und der Abschluss blau, und der dunkle Streifen ist #1D1D1F wie bei Apple. Gemessen hell 49/25/12, dunkel 45/26/12. Der Rest sind 3D-Ansicht und Text
- Bewusst nur zwei blaue Flächen: die wichtigste Auskunft und die letzte Aufforderung

## Nachtrag: Referenzen aus der Taste Engine
Dima (22.12.): Apple ist nur ein Beispiel, Anregungen sollen aus der Taste Engine kommen. Angesehen wurden performr.ai, getstrobe.app, geniussports.com und molecula.agency.
- Von Performr (Läufer als randloses Bild): Die 3D-Ansicht geht über die volle Fensterbreite, vorher war sie eine Kachel. Panel und HUD-Karten stehen in der Flucht der Seitenspalte
- Von Genius Sports (Ultramarin als Markenfarbe): eigenes Blau #1238E8 statt Apples Standardblau #0071E3. Weiß darauf hat 7,6:1 statt 4,7:1. Im Dunkeln Links #7391FF, Strecke #5B82FF
- Von STROBE (Verzeichnis mit feinen Linien und Werten am rechten Rand): Start, Pace und Ziel stehen als Zeilen untereinander, die Zwischenzeiten sind rechtsbündig
- Molecula wechselt zwischen hellen und dunklen Flächen. Das macht die Seite mit den Streifen schon
- Nicht übernommen: Schreibmaschinenschrift und Rubrikzeilen (STROBE, Molecula), Gelb oder Orangerot auf Schwarz (Performr, Oval). Genau das wirkte vorher nach KI

## Nachtrag: Prüfung vor dem Merge
Dima (22.12.) wollte vor dem Übernehmen alles noch einmal geprüft haben. Vier unabhängige Prüfer (Code, Optik, Bedienbarkeit, Live-Zustände) haben den Stand 4a81f32 gelesen und gemessen. Behoben:
- Grauer Text auf den Glaskarten lag hell bei 3,1:1 bis 3,9:1. Eigener Ton `--glass-muted`, auch in der Navigation. Der Kartenhinweis hat eine deckende Fläche
- Handy: Menüknopf bei 320 px unsichtbar, Menü im Querformat nicht scrollbar, 3D-Ansicht im Querformat höher als der Bildschirm, Knöpfe und Felder unter 44 px
- Countdown brach auf dem Handy um, die Kachel sprang. Die Einheit steht dort jetzt immer in einer eigenen Zeile
- Schon vorher da, aber wichtig für den Renntag: Im echten Rennen verschwanden Folgen, Übersicht und Zentrieren, und im Panel stand weiter "Probelauf". Jetzt gehen nur Uhr und Hinweis weg (`e2e/hud.e2e.ts` hält das fest)
- Ein Ladefehler sah aus wie eine leere Pinnwand oder Spotliste. Beide sagen jetzt, dass sie nicht erreichbar sind
- Zweite Runde (Fable als Berater, Opus 5.6 auf die Änderungen): Das Mausrad blieb in der 3D-Ansicht hängen und zoomte, seit die Ansicht randlos ist, kam man kaum daran vorbei. Auf der Rennseite scrollt es jetzt die Seite, Zoom geht über die Knöpfe, zwei Finger und Strg oder Cmd mit dem Rad (`e2e/race-page.e2e.ts`). Im Querformat war der Läufer verdeckt
- Skip-Link, Fokus hinter dem offenen Menü, weiches Scrollen trotz reduzierter Bewegung, Kontrastmodus von Windows

## Nachtrag: Zentrieren sitzt auf der Karte
Dima (22.12.): Zentrieren funktioniert am iPhone nicht. Drei Ursachen, nachgestellt in Chrome mit Handygröße und Touch, nicht auf einem echten iPhone:
- Aus der Übersicht führte der Knopf nur zurück in die Übersicht. Jetzt führt er immer zum Läufer, die Übersicht hat ihren eigenen Knopf
- Er stand unter der Karte. Die ist am Handy höher als der Bildschirm, und ein Finger auf der Karte verschiebt sie, statt die Seite zu scrollen. Jetzt sitzt er als Icon (Phosphor `gps`) in der Kameraleiste, wie im 3D-Konzept vorgesehen (`2026-11-13-3d-konzept.md`, "Bedienung"). `e2e/center.e2e.ts` hält alles fest
- War die Seite gescrollt, sprang die Karte beim Ziehen um den Scrollweg weiter (gemessen 119 m bei einem kurzen Wisch). Wer nach dem Zentrieren die Karte berührte, verlor den Läufer sofort wieder. Der nachgereichte `pointerdown` in `view.ts` kennt jetzt das Fenster und damit den Scrollweg

## Was gleich bleibt
- Der Tracker folgt weiter dem Hell- oder Dunkelmodus des Geräts
- Reihenfolge der Abschnitte, Schätzung und Live-Daten. In `src/lib/` hat sich nichts geändert
- Keine Apple-Logos, -Bilder oder -Icons

## Folgen
- Die Pins der Spots behalten ihre sechs Farben, darunter Orange. Sie unterscheiden Personen
- `CLAUDE.md` nennt in der Kurzfassung noch Geist und Geist Mono. Die Datei ist ohne Freigabe tabu, die Zeile muss beim Merge angepasst werden
- `docs/tasks/080-claude-ergebnis-ansicht.md` rechnet noch mit dem alten Blau der Strecke (`--heat-3` gleich `--route`). Vor dem Bau neu rechnen
- Bilder: `2026-12-22-apple-look/`, vorher und nachher
