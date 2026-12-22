# Meldungen per Push, Anmeldung über Google
Datum: 2026-12-22. Entscheidung: Dima ("Versuchen wir C, wenn es blöd aussieht dann machen wir A im Februar"). C ist Push im Browser, A ist Mail über Brevo mit eigener Domain. Umsetzung in Paket 081.

## Warum Push
- Supabase verschickt ohne eigenen Maildienst nur an Mitglieder des Teams. Ein Maildienst braucht eine eigene Domain, die Seite läuft auf `workers.dev`
- Push kostet nichts, braucht keine Domain und keine Mailadresse der Gäste
- Nachteil: Auf dem iPhone geht es nur, wenn die Seite auf dem Home-Bildschirm liegt. Deshalb steht die Anleitung direkt am Schalter. Ob das reicht, zeigt die Probe

## Warum nur Google
Apple ID setzt eine App im App Store voraus. Mail bräuchte wieder den Maildienst. Die Anmeldung bringt nur eins: Einträge auch von einem anderen Gerät aus löschen. Meldungen und Pinnwand gehen ohne.

## Regeln
- **Nur gemessene Daten lösen aus**: Uhr, Handy, offizielle Zwischenzeiten, Start- und Zielknopf. Die Schätzung nicht, sie läuft auch weiter, wenn Dima steht. Sichtungen auch nicht, jeder Gast kann sie eintragen
- **Fällt die Uhr aus, zählt das Handy** in jeder Lücke über 90 s, wie auf der Seite
- **Zwischenzeiten von früher zählen nicht**: Wurde eine eingetragen, bevor Dima dort gewesen sein kann, stammt sie aus einer Probe. Zeiten außerhalb von 2:40 bis 10:00 pro km gelten als Tippfehler
- **Nie doppelt**: Vor dem Senden wird die Meldung je Gerät in `push_sent` belegt. Schlägt das Senden fehl, wird sie wieder frei. Nach einem neuen Start zählt alles neu

## Sicherheit
- Die Adresse eines Geräts beim Push-Dienst ist ein Geheimnis. Niemand kann die Tabelle lesen, Funktionen nehmen nur eine Adresse an, die man schon kennt
- Der Server schickt nur an die Push-Dienste von Google, Apple, Mozilla und Microsoft und folgt keinen Weiterleitungen. Sonst könnte ein Gast ihn beliebige Adressen aufrufen lassen
- Höchstens 10 Einträge je Konto, die Anmeldung als Gast läuft durch Turnstile

## Datenschutz
Vorschlag für `/datenschutz` (PR 7), keine Rechtsberatung. Er muss dort stehen, bevor eine der Variablen gesetzt wird.

> **Meldungen aufs Handy**
> Schaltest du die Meldungen ein, legt die Seite ein Gastkonto ohne Namen und ohne E-Mail-Adresse an. Gespeichert werden die Adresse deines Browsers beim Push-Dienst, zwei Schlüssel zum Verschlüsseln und welche Meldung wann an dich ging. Nichts davon ist öffentlich. Zugestellt werden die Meldungen vom Dienst deines Browsers, je nach Gerät Apple, Google, Mozilla oder Microsoft. Der Inhalt ist verschlüsselt, der Dienst erfährt aber, dass und wann du eine bekommst. In deinem Browser liegt dafür ein kleines Programm, das die Meldungen anzeigt. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 Buchst. a DSGVO, § 25 Abs. 1 TDDDG). Du kannst sie jederzeit widerrufen, indem du die Meldungen auf der Seite ausschaltest.
>
> **Anmeldung mit Google**
> Die Anmeldung ist freiwillig, alles geht auch ohne. Erst wenn du auf den Knopf tippst, wechselst du zu Google. Google teilt Supabase dann deinen Namen, deine E-Mail-Adresse und die Adresse deines Profilbilds mit. Sie sind nicht öffentlich, auf der Pinnwand steht weiter nur der Name, den du selbst eingibst. Google erfährt, dass du dich hier anmeldest. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 Buchst. a DSGVO). Zum Widerruf reicht eine E-Mail an mich, dann lösche ich das Konto.

Dazu anpassen: "Speicher in deinem Browser" (das kleine Programm kommt dazu), "Wer die Daten bekommt" (Google und die Push-Dienste) und "Wie lange Daten bleiben" (Push-Adressen löschen wie die Gastkonten, sie hängen daran).

## Wann zurück zu Mail
Klappt die Probe auf dem iPhone nicht sauber oder ist der Weg über den Home-Bildschirm den Leuten zu umständlich, kommt im Februar 2027 Brevo mit eigener Domain. Die Berechnung der Meilensteine bleibt dann, nur der Versand wird getauscht.
