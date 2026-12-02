# Laufanimation: Kadenz in Echtzeit, Rutschen bleibt

Paket 059, Roadmap Phase 2, Schritt 9.

## Entscheidung
Die Beine laufen mit der gemessenen Kadenz in Wanduhrzeit, bei jeder Replay-Geschwindigkeit. Dass die Füße bei 1× über den Boden rutschen und bei 60× gleiten, nehmen wir hin.

## Warum
Die Figur ist im Folgemodus rund 21 m groß (40 Figureinheiten × 0,55), etwa zwölfmal so groß wie ein Mensch. Ein Schritt der Figur bei vollem Schwung schiebt den Fuß 16,8 Einheiten nach hinten, also 9,2 m. Der echte Schritt bei 4:45 /km und 164 Schritten pro Minute ist 1,2 m lang.

| Wiedergabe | Weg über den Boden pro Schritt | Schritt der Figur | Verhältnis |
|---|---|---|---|
| 1× | 1,2 m | 9,2 m | 0,13 (Füße rutschen nach hinten) |
| 10× | 13,2 m | 9,2 m | 1,4 (fast passend) |
| 60× | 74 m | 9,2 m | 8,1 (Figur gleitet) |

Kein Takt passt bei allen drei Stufen:
- **Takt nach dem Weg über den Boden** (kein Rutschen): bei 1× nur 21 Schritte pro Minute, Zeitlupe. Bei 60× rund 1.300 pro Minute, bei 60 Bildern pro Sekunde knapp 3 Bilder pro Schritt, die Beine flimmern
- **Figur kleiner**: widerspricht Schritt 9 (Läufer fällt zuerst auf) und dem Referenzvideo
- **Kadenz in Echtzeit** (so bleibt es): der Takt stimmt mit dem, was die Uhr misst und das Panel als Kadenz zeigt. Tempo sieht man an der Schwungweite (volle Weite ab 5:30 /km) und am Takt der Kadenz

Wenn das Gleiten bei 60× in der Sichtprüfung mit Dima stört, wäre der kleinste Eingriff ein Takt, der mit der Geschwindigkeit steigt und bei etwa dem Doppelten der Kadenz endet. Das ist eine Designfrage und nicht Teil von Paket 059.

## Was sich geändert hat
- Ohne Pace (Stand, Gehen unter 10 m in 30 s, die ersten Meter nach dem Start) steht die Figur, statt mit vollem Schwung zu laufen
- Zwischen Stehen und Laufen 500 ms auf der einen Kurve aus `docs/DESIGN.md` (`ease` aus `camera.ts`), vorher sprang die Pose in einem Bild
- Mit reduzierter Bewegung hält die Figur eine Laufpose und bewegt die Beine nicht, auch nicht beim Anhalten: `view.ts` zeichnet dann kein neues Bild, eine Standpose käme nicht an. Vorher liefen die Beine mit 164 Schritten pro Minute weiter
- Kadenz 0 bei laufendem Läufer zählt wie keine Kadenz (170)
