# Schreiben nur mit Einladungslink (28.12.2026)

## Frage
Dima (28.12.): "Es sollen quasi nur die Leute kommentieren können die den Link am Race Tag haben". Bisher konnte jeder schreiben, der die Seite findet. Adresse und Quellcode sind öffentlich.

## Lesart
- "Kommentieren" heißt Pinnwand und Cheering Spots. Beides ist für alle sichtbar, und beides tragen Gäste ein
- Der Link ist ein eigener Einladungslink, den Dima verschickt, nicht die normale Adresse. Lesen bleibt für alle offen
- Kein Zeitfenster für den Renntag: Der Link gilt ab dem Moment, in dem Dima ihn verschickt

## Entscheidung
- Der Admin erstellt in den Einstellungen einen Link mit Zufallscode: `/<rennen>#einladung=<code>`. Der Code steht hinter `#`, geht also nicht an den Webserver
- Wer ihn öffnet, tritt mit seinem Gastkonto dem Rennen bei (`race_guests`). Danach zählt das Konto. Prüfen tut die Datenbank (`supabase/migrations/20261228000000_invite.sql`), die Seite blendet nur Felder aus
- Ein Rennen ohne Link bleibt offen wie bisher. Die Migration allein ändert also nichts, erst der Knopf
- Ein neuer Link beendet den alten samt allen, die damit gekommen sind. Einträge bleiben, Eigenes löschen geht weiter
- Admin und Crew brauchen keinen Link

## Grenzen
- Wer den Link hat, kann ihn weitergeben. Dann hilft nur ein neuer Link, den alle neu bekommen
- Der Code liegt im Browser. Liegt die Seite auf dem Home-Bildschirm des iPhones, hat sie dort einen eigenen Speicher und kennt ihn nicht. Schreiben geht dann im Browser, Meldungen kommen trotzdem an
- Eine Seite, die beim Wechsel des Links offen ist, zeigt die Felder noch. Der Eintrag wird mit einem Hinweis abgewiesen
