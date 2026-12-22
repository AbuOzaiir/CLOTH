# Gürtel Studio

3D-Design- und Produktionssoftware für Gürtel im Browser (Three.js r170, reines ES-Modul-JavaScript ohne Build-Schritt, alle Maße in Millimetern).

## Schnellstart (lokal)

```bash
python3 tools/dev_server.py 8000
```
Danach **http://localhost:8000** im Browser öffnen (nicht per Doppelklick als `file://`).

> Der Dev-Server (`tools/dev_server.py`) deaktiviert Browser-Caching für sofortige Änderungen und bietet zusätzlich automatische `.blend` → `.glb` Konvertierung über `/api/convert-blend`, sobald Blender lokal installiert ist.

## Highlights
- **3D-Editor & menschlicher Avatar:** Getragen (mit 4 Kleidungs-Stilen & 3 Silhouetten), Flach, Aufgerollt, 3D-Maße (`M`), Querschnitt-Ansicht (Schnitt A-A).
- **Separate Außenseite & Innenseite:** Unabhängiges Material, Farbe, Narbung, Muster, Text & Logo (inkl. eigener Normal- & Specular-Maps).
- **Eigene Uploads für jedes Bauteil:** Materialbilder (mit automatischem 3D-Relief), Muster-Entzerrung, Platten-Grafiken, eigene Schriftarten (`.ttf/.otf/.woff2`), Hintergrundbilder, Farbübernahme aus Fotos sowie eigene 3D-/Blender-Modelle (`.glb/.gltf/.obj/.stl/.blend`) für Schnalle, Endkappe, Schlaufen und Conchos.
- **Foto-Detail-Extraktion:** Automatische & interaktive 3D-Schnallen-Extraktion (inkl. Durchbrüchen) sowie automatische Muster-/Druck-Übernahme aus Gürtelfotos.
- **Produktion & Export:** Hersteller-Dossier als Vektor-PDF (2D-Zeichnung, 3D-Ansichten, Querschnitt, 6-Schritte-Bauanleitung, 1:1-Schablonen mit 50-mm-Kontrollmaßstab & Größentabelle), 1:1 DXF/SVG für Lasercutter, Größensatz-ZIP, Stückkosten-Kalkulator, GLB-Export und 360°-Produktvideo.

## Architektur & Weiterentwicklung
Alle Details zur Architektur, dem Eigenschafts-Schema (`PARTS` in `js/state.js`) und den Modulen stehen in **[HANDOFF.md](HANDOFF.md)**.
