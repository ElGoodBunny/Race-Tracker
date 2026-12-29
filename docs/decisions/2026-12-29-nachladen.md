# Renndaten ohne einen Kanal, der liefert
Datum: 2026-12-29. Auftrag: Dima (Liste aus der Prüfung für den Renntag, Punkt 1), Entwurf vom Advisor. Ändert den Abschnitt "Verbindung" in `2026-12-23-start-ohne-knopf.md` und den Satz "Lädt die Bibliothek nicht, gilt das wie ein fehlendes Backend" in `2026-12-02-bundle-supabase.md`.

## Problem
Die Seite lud nur, wenn der Realtime-Kanal stand. Sperrt ein Netz WebSockets, fällt Realtime aus oder sind mehr als 200 Verbindungen offen, stand dort "Keine Daten", obwohl die Datenbank antwortete. Stand der Kanal und lieferte nichts, half nur ein Wechsel des Tabs. Blieb eine Anfrage hängen, kam gar nichts mehr. War das Netz beim Öffnen länger als etwa 7 s weg, blieb die Seite leer bis zum Neuladen.

## Entscheidung
- **Der Kanal macht es schnell, ein Timer macht es sicher.** Nach jedem Laden wartet genau ein Timer auf das nächste. Nur seine Länge hängt davon ab, ob der Kanal steht und ob das Laden geklappt hat. Einen eigenen Modus ohne Kanal gibt es nicht (`follow` in `src/lib/live/watch.ts`).
- **Der Status sagt, wie das letzte Laden ausging.** Ein abgebrochener Kanal macht die Seite nicht mehr offline. Er lädt auch nichts sofort, sonst fragen alle offenen Seiten im selben Moment. Das nächste Laden entscheidet.
- **Hängende Anfragen** gelten nach 10 s als gescheitert, dann kommt der nächste Versuch. Eine späte Antwort zählt nicht mehr. Änderungen aus dem Kanal erscheinen auch, während eine Anfrage hängt.
- **Jede Anfrage endet nach 15 s** (`limited` in `src/lib/supabase.ts`). Nötig wegen der Sitzung: Wer schon einmal geschrieben hat, kommt am Renntag mit einer abgelaufenen. supabase-js schickt nichts anderes, bis die neue da ist. Hing diese Anfrage, ging im Test 60 s lang keine Abfrage raus, die 10 s oben halfen nicht. Jetzt kommen die Daten nach etwa 36 s ohne Sitzung. Die Grenze setzt ein eigener `AbortController`. `AbortSignal.timeout` fehlt in Safari vor 16, dort scheiterte damit jede Anfrage. Außerdem schickt supabase-js ein GET, das so endet, bis zu dreimal nach.
- **Lässt sich eine Sitzung gerade nicht erneuern, entsteht kein neues Konto** (`ensureSession` in `src/lib/live/guest.ts`). Es würde das alte ersetzen, und niemand könnte dessen Einträge mehr löschen. Der Eintrag scheitert dann mit dem vorhandenen Text "Speichern hat nicht geklappt. Bitte nochmal versuchen." Dasselbe gilt für "Mit Google anmelden" (`goToGoogle` in `src/lib/live/google.ts`): Ohne die alte Sitzung lässt sich das Gastkonto nicht verknüpfen, also kommt "Die Anmeldung hat nicht geklappt. Bitte nochmal versuchen."
- **Telemetrie** lädt hinter der höchsten `id` weiter, die schon geladen ist, nicht jedes Mal alles. Nach `id` statt nach Zeit, weil die Uhr Punkte nachreicht, die älter sind als der neueste bekannte. Zeilen aus dem Kanal verschieben die Stelle nicht, davor kann eine verloren gegangen sein.
- **Nach einem eigenen Eintrag** lädt das Rennen sofort neu (`written` in `src/lib/live/supabase.ts`). Ohne Kanal käme er sonst erst beim nächsten Laden, und ein Laden von davor brächte Gelöschtes zurück.
- **supabase-js** wird nachgeladen, bis es klappt. Nach drei Versuchen sagen Pinnwand und Spots mit ihren vorhandenen Texten, dass gerade nichts kommt, die Kachel zeigt im Rennen "Keine Daten". Kommt das Netz zurück, geht es sofort weiter.
- **`watch.ts` kommt zusammen mit supabase-js**, nicht beim ersten Laden. Barcelona braucht dort jetzt 27,1 statt 28,2 kB. Scheitert die Datei, ist das ein gescheiterter Versuch wie jeder andere.

## Zeiten
| Wann | Wartezeit | Grund |
|---|---|---|
| Kanal beim Öffnen noch nicht da | 3 s | so lange kann der Aufbau dauern |
| ohne Kanal | 15 s | die Uhr sendet etwa alle 30 s, der neueste Punkt bleibt unter den 90 s, ab denen "geschätzt" dasteht |
| Telemetrie mit Kanal | 45 s | 30 + 45 s bleiben auch darunter |
| Rennen mit Kanal | 120 s | Ziel, Zwischenzeit oder Spot kommen bei stummem Kanal gut 2 min zu spät |
| nach einem Fehler | 3, 10, dann 30 s | wie bisher |
| supabase-js | 2, 5, 15, dann 30 s | |

Alles außer supabase-js dauert zufällig bis zu 20 % länger, damit nicht alle Seiten zugleich laden. Im verdeckten Tab lädt nichts, beim Zurückkommen sofort.

**Datenmenge**, gerechnet und nicht gemessen, für 100 sichtbare Tabs über 4 h und eine volle Pinnwand: ganz ohne Kanal rund 1,3 GB, davon das meiste Nachrichten. Mit Kanal rund 0,2 GB. Das gilt für gepackte Antworten, ungepackt wären es ohne Kanal rund 4 GB. Der Gratis-Tarif erlaubt 5 GB im Monat (Supabase, "Manage Egress usage", nachgeschlagen am 29.12.2026).

## Verworfen
- Laden, sobald der Kanal abbricht: 100 Seiten fragen dann in derselben Sekunde.
- Telemetrie ab der neuesten Zeit mit Überlappung: Die Uhr reicht bis zu 7,5 min nach, jede Überlappung lädt also fast immer Bekanntes und verpasst trotzdem noch Späteres.
- Eigene Zeilen sofort anzeigen, bevor die Datenbank geantwortet hat: zwei Wahrheiten auf einer Seite, und das Neuladen dauert nur einen Moment.

## Bekannte Grenzen
- Schreiben zwei Quellen in derselben Millisekunde und liegt ein Laden genau dazwischen, kann eine Zeile der Telemetrie fehlen, bis jemand die Seite neu lädt. Geänderte und gelöschte Zeilen der Telemetrie merkt eine offene Seite wie bisher nicht.
- Kommen die Daten ohne Sitzung (siehe oben), ist der eigene Spot nicht als eigener markiert, bis zum Neuladen oder bis zum nächsten eigenen Eintrag. Wer dann schreibt, wird nochmal nach dem Namen gefragt, und der Eintrag klappt erst, wenn sich die Sitzung wieder erneuern lässt. supabase-js versucht das nach einem Fehler erst nach einer Minute wieder.
- Dauert ein Eintrag länger als 15 s, meldet die Seite einen Fehler, obwohl er gespeichert sein kann. Wer ihn nochmal schickt, hat ihn dann doppelt.
- Bleibt der Download von supabase-js hängen, statt zu scheitern, wartet die Seite, bis der Browser aufgibt.
- Chrome holt eine Datei nach einem gescheiterten Download neu (geprüft mit Version 159). Safari und echte Handys sind nicht geprüft.
- Solange supabase-js nicht lädt, steht die Karte für Meldungen aufs Handy ohne Knopf da. Vorher verschwand sie nach drei Versuchen.
