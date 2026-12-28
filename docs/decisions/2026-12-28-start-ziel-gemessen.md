# Start und Ziel aus den Messdaten
Datum: 2026-12-28. Anlass: Prüfung vor dem Renntag, drei schwere Funde. Ergänzt `2026-12-23-start-ohne-knopf.md`.

## Problem
- **Späte Startwelle:** Die Seite rechnet ab dem geplanten Start. Geht Dimas Welle 50 min später los, stand die 3D-Ansicht nach dem ersten Punkt der Uhr noch gut anderthalb Stunden bis zu 9,4 km zu weit vorn. Sie blendete von der Schätzung zur Messung über wie nach einem kurzen Loch.
- **Startknopf:** Ohne Druck kam keine einzige Meldung aufs Handy. Ein Druck erst bei km 5 setzte den Start auf diesen Moment, danach hing die Position bis ins Ziel fest.
- **Zielknopf:** Er trug den Moment des Tippens ein. Zwölf Minuten nach der Linie wurden aus 3:43:38 so 3:55:38. Fehlte das letzte Datenpaket der Uhr, lief die Zielzeit mit der Uhrzeit weiter.

## Entscheidung
Startmatte und Ziellinie liegen fest, und die Uhr misst, wann Dima dort ist. Diese Zeiten zählen vor dem Moment, in dem jemand tippt.

- **Startmatte** (`startPass` in `supabase/functions/_shared/start.ts`, für Seite und Function): die Zeit, zu der Dima auf dem ersten Stück der Strecke km 0 passiert hat, zurückgerechnet aus Uhr oder Handy, nie aus einem Replay. Geprüft werden nur die ersten 2,5 km, höchstens 50 m neben der Strecke und schneller als 10:00 pro km. Das hält den Startblock neben km 19 heraus. Punkte zählen ab 10 min vor dem geplanten Start. Wer zurück an der Linie ist, für den beginnt alles neu, das war dann Warmlaufen.
- **Ohne Druck** setzt die Function `milestones` den Start, sobald 1 km gemessen ist. Er steht dann in `races` wie ein gedrückter, also stimmen auch Laufzeit und Prognose auf der Seite, und die Meldungen laufen los. Ein Druck oder ein Ziel dazwischen gewinnt. Ist der neueste Punkt älter als 2 min, setzt sie nichts, damit ein Zurücksetzen nach dem Lauf hält, sobald Uhr und Handy nichts mehr senden.
- **Startknopf:** übernimmt die gemessene Matte, wenn schon 100 m gelaufen sind, sonst den Moment des Tippens. Steht in der Datenbank schon ein Start, bleibt er.
- **Zielknopf:** fragt nach, wie das Zurücksetzen, und zeigt dabei die gemessene Ankunft. Der zweite Tipp trägt sie ein. Gibt es keine, zählt der Moment des Tippens. Fehlen nur die letzten 500 m, wird die Ankunft mit dem gemessenen Tempo hochgerechnet. Fehlt der Start, kommt die gemessene Matte dazu. Steht in der Datenbank schon ein Ziel, bleibt es. Kommen die Messdaten erst nach dem ersten Tipp an, fragt der Knopf noch einmal.
- **Ankunft:** Uhr und Handy zählen jeweils für sich. Es gilt die beste Quelle, die ohne Loch über die Linie kam, sonst die Hochrechnung der Quelle, die auf den letzten 500 m am weitesten war. Wacht das Handy erst Minuten nach dem Ziel auf oder kommt danach noch eine Sichtung, bleibt es bei der Zeit der Uhr. Wer hinter der Linie steht, dessen Standzeit zählt nicht mit.
- **"Ziel zurücknehmen"** löscht nur das Ziel. Bisher ging das nur zusammen mit dem Start. Die Zielmeldung wird dabei wieder frei, sonst käme beim echten Ziel keine.
- **3D-Ansicht:** Der erste Punkt zählt sofort, wenn davor nur aus dem geplanten Start geschätzt wurde. Mit gedrücktem Start, nach Sichtungen, offiziellen Zeiten und Löchern blendet sie weiter über. Übernimmt die Uhr vom Handy, tragen die Punkte des Handys die Ansicht, bis der erste Punkt der Uhr dran ist.
- **Knöpfe lesen vorher nach:** `set_race_times` ersetzt Start und Ziel zusammen. Kennt eine offene Seite den Start vom Server noch nicht, hätte der Zielknopf ihn gelöscht.

Verworfen: den Start schon nach 100 m vom Server setzen. Dann reicht ein lockeres Warmlaufen über die Linie. Am Knopf sind 100 m richtig, weil Dima dort selbst sagt, dass er gestartet ist.

## Reihenfolge beim Einspielen
Erst die Function `milestones` und der neue Zeitplan, dann die Seite. SQL in `docs/tasks/081-claude-gaeste-push.md`, Eintrag in `docs/tasks/DIMA.md`. Migration braucht es keine.

## Grenzen
- Bis zum ersten Punkt der Uhr hilft nur der geplante Start. Steht dort der erste Start des Rennens statt der eigenen Welle, zeigt die Seite bis dahin Kilometer, die niemand läuft. Unter dem Feld steht jetzt, welche Zeit gemeint ist. Kommt der erste Punkt über eine halbe Stunde nach dem geplanten Start noch aus dem Block, steht er in der 3D-Ansicht sogar bei km 19, bis der Start steht (in 4 von 120 nachgestellten Rennen, höchstens 7 min). Mit der eigenen Welle im Feld passiert das nicht.
- Läuft sich Dima mit Uhr oder Handy über 1 km am Stück auf der Strecke warm, gilt das als Start, und die Startmeldung geht raus. Zurücksetzen hilft, sobald er wieder an der Linie ist. Den richtigen Start setzt dann der Knopf oder der Server nach dem ersten Kilometer des Rennens.
- Geht Dima die ersten 200 m und tippt in den ersten vier Minuten, zählt der Moment des Tippens. Ohne Tipp setzt der Server den richtigen Start.
- Tippt jemand auf Start oder Ziel, während die Seite nach dem Aufwachen noch lädt, kann der Moment des Tippens zählen. Dann zurücksetzen oder das Ziel zurücknehmen und noch einmal tippen.
- Endet die Aufzeichnung beim Warmlaufen draußen auf der Strecke und beginnt an der Matte neu, sieht der Knopf in den ersten Sekunden noch das Warmlaufen. Nach etwa 25 s stimmt er.
- **Nach einer Probe auf der Strecke zuerst den geplanten Start zurückstellen, dann Start und Ziel zurücksetzen.** Andersherum setzt der Server den Start der Probe womöglich gleich wieder, und am Renntag verwirft er dann alle Punkte.
- Wurde der Start gedrückt und wird mitten im Rennen oder bis 30 min nach dem Ziel zurückgesetzt, während Uhr oder Handy noch senden, kommt die letzte Meldung ein zweites Mal. Der gemessene Start weicht um ein paar Sekunden ab und zählt als neuer.
- Startet die Uhr erst nach km 1, gibt es keine gemessene Matte. Ein später Druck setzt dann weiter den Moment des Tippens. Startet sie kurz nach der Matte und Dima geht die ersten Meter, liegt der Start bis zu gut einer Minute zu spät.
- Steht er auf den ersten 2,5 km länger als etwa 9 min, erkennt der Server keinen Start. Dann hilft nur der Knopf.
- Kommt die Matte erst nach einem Druck in die Daten, bleibt der gedrückte Start.
- Fehlt das letzte Datenpaket und drückt Dima erst über 30 min nach der Ankunft, kommt keine Zielmeldung mehr. Die hochgerechnete Ankunft ist dann keine Neuigkeit.
- Fehlt das letzte Datenpaket der Uhr und wacht das Handy erst Minuten nach dem Ziel auf, stimmt die Zeit am Zielknopf. Die Zielmeldung kommt dann aber mit einer zu späten Zeit, und die Statuskarte zeigt eine zu späte, wenn das Handy abseits der Linie aufwacht.
- Sind Uhr und Handy über 30 min tot und wurde das Ziel vorher versehentlich eingetragen und zurückgenommen, kommt beim echten Ziel keine Meldung.
- Wechselt die Seite vom Handy zur Uhr, bevor jemand den Start gedrückt hat, zeigt die Statuskarte bis zu 15 s lang die Schätzung aus dem geplanten Start.
