# Live-Client: Verzögerung, Schwelle, eigener Channel (02.12.2026)

**Feste Verzögerung von 30 s.** Live liegt die Rennzeit immer hinter dem letzten Punkt. Ohne Verzögerung wäre jeder Wert fortgeschrieben, Puls und Kadenz stünden auf "k. A." (Grenze aus `2026-11-13-3d-konzept.md`, Abschnitt "Grenze im Live-Betrieb"). Mit 30 s Verzögerung zeigt die Ansicht meist interpolierte echte Werte. Der Wert ist vorläufig und wird nach der LiveTrack-Messung (Paket 037) an die echte Verzögerung angepasst.

**Schwelle 60 s auf der angezeigten Zeit.** Zusammen mit der Verzögerung heißt das: "geschätzt" nach 90 s ohne neue Daten, wie in der Architektur-Notiz vorgeschlagen. Das HUD zeigt das echte Alter (jetzt minus neuester Punkt), nicht das Alter des angezeigten Punkts.

**Kein Rücksprung bei Nachlieferung.** Kommt nach einem Ausfall die ganze Lücke auf einmal (Handy wieder im Netz), hat die Lücke für `mixedSource` nie bestanden und der km würde auf den gemessenen springen. `createLiveSource` merkt sich den angezeigten km beim Wechsel und blendet den Unterschied nach derselben Regel aus wie `mixedSource`: über die doppelte Strecke, nie zurück, höchstens 1,5-mal so schnell wie der Läufer.

**Eigener Channel `telemetry:<slug>`.** Die Architektur-Notiz sah den Channel von `watchRace` vor. Jede Änderung dort erzeugt einen neuen Zustand für Pinnwand und Spots. Bei einer Zeile alle paar Sekunden wäre das unnötige Arbeit, deshalb ein eigener Channel nur für INSERT.

**Eine Quelle.** Schreiben mehrere Quellen (Replay-Probe und Uhr), zählt die mit der neuesten Zeile. So mischen sich Probe und echter Lauf nie.
