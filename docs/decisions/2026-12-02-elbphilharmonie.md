# Elbphilharmonie als Modell (Paket 067)

Stand 02.12.2026. Screenshots in `2026-12-02-elbphilharmonie/`.

## Entscheidung
Hamburg bekommt die Elbphilharmonie aus dem Legacy als eigenes Modell in `src/lib/view3d/landmarks.ts` (`elphiModel`), nach dem Muster der Sagrada Família. Der OSM-Klotz (Weg 24981342, 110 m) fällt aus der Szene, sein Umriss wird Grundriss des Modells (`LANDMARK_OSM` in `osm.ts`).

## Form
- Aus dem Legacy übernommen: Backsteinsockel 37 m, darauf der Glasaufbau mit dem Wellendach aus neun Punkten zwischen 84 und 108 m (`ELPHI_WAVE`), die Spitze östlich der Mitte
- Abweichung: Das Legacy stellte einen Quader von 120 × 40 m an den Mittelpunkt und drehte ihn um 0,38 rad. Der echte Kaispeicher ist ein Trapez von etwa 108 × 83 m, an der Westspitze schmal. Das Modell steht jetzt auf dem OSM-Umriss, die Welle läuft entlang der Längsseite des kleinsten umschließenden Rechtecks (4,4° gegen Ost). So steht nichts im Wasser und nichts neben dem gelöschten Klotz
- Abweichung: Im Legacy saß das Glas 2 m hinter der Backsteinwand. Auf dem Trapez bündig, der Farbwechsel trennt Sockel und Glas
- Höchster Punkt bleibt 108 m wie im Legacy. OSM nennt 110 m (`height=110`)
- Das Dach ist zwischen den Knicken der Welle eben, die Wände sind an den Knicken geteilt. 113 Dreiecke

## Farben
Eigene Tokens, weil Backstein und Glas sich mit `--landmark` (Sandstein der Sagrada) nicht darstellen lassen.
- Hell aus der Mischung des Legacy: `--landmark-brick` Signal mit 55 % Ink (#6F2D16), `--landmark-glass` Wasser mit 35 % Fläche (#DAE8F0)
- Dunkel nicht nach der Legacy-Formel: Sie ergäbe hellen Lachs als Backstein (#F5B299) und Glas fast in Wasserfarbe (#132831). Der Sockel leuchtete heller als jedes Gebäude, das Glas verschwände vor dem Hafenwasser. Stattdessen dunkler wie `--landmark` und `--building` im dunklen Thema: #5E2E1D und #4E6774

## Kamera
Die Kamera am Wahrzeichen (Paket 047) gilt für jedes Modell. Die Elbphilharmonie steht 345 m neben der Strecke, ihr km ist 7,45. Von km 7,0 bis 7,45 dreht die Kamera zu ihr. Bei km 7,23 sind Läufer und Glasdach am Desktop und am Handy in der freien Fläche, am Handy kleiner und im Dunst.
