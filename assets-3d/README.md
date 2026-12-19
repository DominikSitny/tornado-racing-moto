# 3D-Teilefinder – Quelldateien

Das Modell auf der Website (`public/models/gm500-teilefinder.glb`) wird aus diesen Dateien erzeugt.

| Datei | Inhalt |
|---|---|
| `speedway_bike.blend` | Blender-Datei des Speedway-Motorrads mit GM-500-Motor |
| `build_bike.py` | Skript, das das Motorrad in Blender aufbaut und als GLB exportiert |
| `teile-mapping.json` | Ursprüngliche Zuordnung 3D-Teil → Produkte (die gültige Fassung steht in `lib/part-finder-3d.ts`) |

## Wichtig beim Bearbeiten in Blender

- Jedes Teil ist ein **eigenes Objekt mit festem Namen** (z. B. `nockenwelle`, `ventilfedern`). Über diesen Namen findet die Website das Teil – **Namen nicht ändern**.
- Jedes Teil hat zwei benutzerdefinierte Eigenschaften: `label` (deutscher Name) und `group` (`innen`, `gehaeuse`, `anbau`, `antrieb` oder `fahrwerk`). Ohne `label` ist ein Teil auf der Website nicht anklickbar.
- Neues Teil: Objekt anlegen, Name + `label` + `group` setzen, danach in `lib/part-finder-3d.ts` den Namen in `PART_LABELS` (Englisch/Polnisch) und ggf. in `PRODUCTS_BY_PART` (Teil-IDs aus dem Katalog) eintragen.

## Neues Modell für die Website erzeugen

1. In Blender exportieren: *Datei → Exportieren → glTF 2.0 (.glb)*, dabei **„Benutzerdefinierte Eigenschaften“ (Custom Properties / extras)** einschalten und **+Y oben** lassen.
   Alternativ: `blender --background --python build_bike.py` (erzeugt `speedway_bike.glb`).
2. Datei verkleinern (aus ca. 5 MB werden ca. 1,2 MB):
   `npx gltfpack -i speedway_bike.glb -o gm500-teilefinder.glb -cc -kn -km -ke`
   (`-kn`, `-km`, `-ke` behalten Objektnamen, Materialien und die Eigenschaften `label`/`group`.)
3. Die neue Datei nach `public/models/gm500-teilefinder.glb` kopieren und auf der Seite `/de/teilefinder` prüfen.
