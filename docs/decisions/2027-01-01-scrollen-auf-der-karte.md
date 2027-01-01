# Scrollen auf der 3D-Karte (01.01.2027)

Anlass: Ein Finger auf der Karte bewegte nur die Karte, die Seite stand still. Am Handy ist die Karte höher als der Bildschirm, wer durch die Seite wollte, blieb daran hängen. Die Frage lag seit dem 23.12. bei Dima, seine Antwort am 01.01.: "scrollen kann gerne erlaubt werden". Geplant war es schon im 3D-Konzept (`2026-11-13-3d-konzept.md`, "Handy"), `MapControls` aus three.js schaltet das Scrollen aber beim Start ab und hat die Regel im CSS überschrieben.

## Entscheidung
- **Ein Finger hoch oder runter** scrollt die Seite. Die Kamera bleibt, wo sie ist, auch beim Folgen, in der Übersicht und beim Startflug
- **Ein Finger seitlich angesetzt** bewegt die Karte, danach in jede Richtung. Entschieden wird einmal, nach 8 px: Mehr seitlich als senkrecht gehört der Karte
- **Zwei Finger** zoomen wie bisher, die Seite steht still
- **Antippen** wie bisher. Ein Finger, der die gleitende Seite anhält, zählt nicht als Antippen

Geprüft und verworfen: Karte nur mit zwei Fingern bewegen, wie eingebettete Karten von Google. Dafür bräuchte es einen Hinweis auf der Karte, und zwei Finger drehen und neigen hier schon.

## Folgen
- `src/lib/view3d/gesture.ts` entscheidet jetzt für jede Berührung, nicht nur beim Folgen. `MapControls` bekommt einen Finger erst, wenn die Karte ihn hat. Sonst wäre die Kamera nach jedem Scrollen über die Übersicht frei, und der Startflug zum Läufer fiele aus
- Wer die Karte nach oben oder unten schieben will, setzt seitlich an und zieht dann weiter. Ein Hinweis dazu steht nicht auf der Seite. Findet das am echten Handy niemand heraus, braucht es einen
- Safari scrollt auch dann mit, wenn der Finger seitlich angesetzt hat ([WebKit 232545](https://bugs.webkit.org/show_bug.cgi?id=232545), seit 2021 offen). Dagegen hilft nur, `touchmove` zu verhindern, sobald die Karte den Finger hat. Ab etwa 150 % Seitenzoom in Safari scrollt iOS vermutlich, bevor die 8 px erreicht sind. Dann bewegen nur noch zwei Finger und die Knöpfe die Karte
- Maus und Trackpad wie vorher

## Geprüft
`e2e/scroll.e2e.ts` mit echten Touch-Ereignissen in Chrome bei Handygröße: Folgen, Übersicht, freie Kamera, Startflug, zwei Finger. Dazu ein Fall, in dem der Browser wie Safari überall scrollen dürfte. Ohne das Verhindern von `touchmove` wandert die Seite dort beim Ziehen um 105 px mit, mit ihm um 0.

Nicht geprüft: ein echtes iPhone und ein echtes Android-Handy.
