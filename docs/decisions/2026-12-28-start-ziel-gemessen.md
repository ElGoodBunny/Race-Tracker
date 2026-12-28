# Start und Ziel aus den Messdaten
Datum: 2026-12-28. Anlass: Prüfung vor dem Renntag, drei schwere Funde. Ergänzt `2026-12-23-start-ohne-knopf.md`.

## Problem
- **Späte Startwelle:** Die Seite rechnet ab dem geplanten Start. Geht Dimas Welle 50 min später los, stand die 3D-Ansicht nach dem ersten Punkt der Uhr noch gut anderthalb Stunden bis zu 9,4 km zu weit vorn. Sie blendete von der Schätzung zur Messung über wie nach einem kurzen Loch.
- **Startknopf:** Ohne Druck kam keine einzige Meldung aufs Handy. Ein Druck erst bei km 5 setzte den Start auf diesen Moment, danach hing die Position bis ins Ziel fest.
- **Zielknopf:** Er trug den Moment des Tippens ein. Zwölf Minuten nach der Linie wurden aus 3:43:38 so 3:55:38. Fehlte das letzte Datenpaket der Uhr, lief die Zielzeit mit der Uhrzeit weiter.

## Entscheidung
Startmatte und Ziellinie liegen fest, und die Uhr misst, wann Dima dort ist. Diese Zeiten zählen vor dem Moment, in dem jemand tippt.

- **Startmatte** (`startPass` in `supabase/functions/_shared/start.ts`, für Seite und Function): die Zeit, zu der Dima auf dem ersten Stück der Strecke km 0 passiert hat, zurückgerechnet aus Uhr oder Handy, nie aus einem Replay. Geprüft werden nur die ersten 2,5 km, höchstens 50 m neben der Strecke und schneller als 10:00 pro km. Das hält den Startblock neben km 19 heraus. Punkte zählen ab 10 min vor dem geplanten Start. Wer mehrmals losläuft, für den gilt das letzte Mal.
- **Ohne Druck** setzt die Function `milestones` den Start, sobald 1 km gemessen ist. Er steht dann in `races` wie ein gedrückter, also stimmen auch Laufzeit und Prognose auf der Seite, und die Meldungen laufen los. Ein Druck oder ein Ziel dazwischen gewinnt.
- **Startknopf:** übernimmt die gemessene Matte, wenn schon 100 m gelaufen sind, sonst den Moment des Tippens. Steht in der Datenbank schon ein Start, bleibt er.
- **Zielknopf:** fragt nach, wie das Zurücksetzen, und zeigt dabei die gemessene Ankunft. Der zweite Tipp trägt sie ein. Gibt es keine, zählt der Moment des Tippens. Fehlen nur die letzten 500 m, wird die Ankunft mit dem gemessenen Tempo hochgerechnet. Fehlt der Start, kommt die gemessene Matte dazu.
- **"Ziel zurücknehmen"** löscht nur das Ziel. Bisher ging das nur zusammen mit dem Start.
- **3D-Ansicht:** Der erste Punkt zählt sofort, wenn davor nur aus dem geplanten Start geschätzt wurde. Nach Sichtungen, offiziellen Zeiten und Löchern blendet sie weiter über.
- **Knöpfe lesen vorher nach:** `set_race_times` ersetzt Start und Ziel zusammen. Kennt eine offene Seite den Start vom Server noch nicht, hätte der Zielknopf ihn gelöscht.

Verworfen: den Start schon nach 100 m vom Server setzen. Dann reicht ein lockeres Warmlaufen über die Linie. Am Knopf sind 100 m richtig, weil Dima dort selbst sagt, dass er gestartet ist.

## Reihenfolge beim Einspielen
Erst die Function `milestones` und der neue Zeitplan, dann die Seite. SQL in `docs/tasks/081-claude-gaeste-push.md`, Eintrag in `docs/tasks/DIMA.md`. Migration braucht es keine.

## Grenzen
- Bis zum ersten Punkt der Uhr hilft nur der geplante Start. Steht dort der erste Start des Rennens statt der eigenen Welle, zeigt die Seite bis dahin Kilometer, die niemand läuft. Unter dem Feld steht jetzt, welche Zeit gemeint ist.
- Läuft sich Dima mit laufender Uhr über 1 km auf der Strecke warm, gilt das als Start. "Start und Ziel zurücksetzen" behebt es: Eine Minute später setzt der Server den richtigen.
- Startet die Uhr erst nach km 1, gibt es keine gemessene Matte. Ein später Druck setzt dann weiter den Moment des Tippens.
- Kommt die Matte erst nach einem Druck in die Daten, bleibt der gedrückte Start.
- Fehlt das letzte Datenpaket und drückt Dima erst über 30 min nach der Ankunft, kommt keine Zielmeldung mehr. Die hochgerechnete Ankunft ist dann keine Neuigkeit.
