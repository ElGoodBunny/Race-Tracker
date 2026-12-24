# Sichtungen nur von der Crew (24.12.2026)

## Frage
Sendet die Uhr nicht, verschiebt die letzte Sichtung den Läufer für alle. Melden konnte jeder Gast, auch aus der Ferne. Dima (24.12.) auf die Frage, ob "Ich sehe Dima gerade" nur in der Nähe des eigenen Spots erscheinen soll: "Ja es soll fälschungssicher sein".

## Entscheidung
- Sichtungen schreiben nur Admins und die Crew des Rennens. Das erzwingt die Datenbank (`supabase/migrations/20261224000000_sightings_crew.sql`), wie schon bei offiziellen Zwischenzeiten
- Der Knopf erscheint nur für sie, und nur mit eigenem Spot höchstens 5 km von der Schätzung entfernt. Gemeldet wird immer der km des Spots. Ohne Spot bestätigte ein Tipp nur die Schätzung mit sich selbst

## Warum nicht nur die Nähe zum Spot
Den Spot setzt jeder Gast selbst, an jedem Kilometer. Der Standort des Handys lässt sich im Browser vortäuschen, und die Seite verspricht, ihn nie abzufragen. Beides hält niemanden auf, der fälschen will.

## Warum 5 statt 2,5 km
Eine Sichtung hilft am meisten, wenn die Schätzung danebenliegt. Mit 2,5 km wäre der Knopf gerade dann weg.

## Folgen
- Ohne eingetragene Crew kann nur Dima melden. Wer an der Strecke steht, meldet sich vorher einmal per Magic Link an und wird eingetragen (`docs/ARCHITECTURE.md`)
- Einen Spot, den die Person vorher als Gast gesetzt hat, erkennt die Seite nach der Anmeldung nicht als ihren. Sie setzt ihn danach neu
- Ein ehrlicher Fehltipp der Crew bleibt möglich. Sie löscht ihn auf der Pinnwand
