# Gürtel Studio – Übergabe-Dokument

Stand: 19.12.2026. Dieses Dokument erklärt das Projekt so, dass eine andere Person oder KI ohne den ursprünglichen Chat weiterarbeiten kann.

## 1. Worum es geht

Gürtel Studio ist eine 3D-Designsoftware für Gürtel im Browser, angelehnt an CLO 3D (Modedesign-Software).

Ziel des Auftraggebers:
- Gürtel als 3D-Modell frei drehen und jedes Bauteil wie in einer Sandbox ändern: Material, Farbe, Schnalle, Muster, Maße.
- Vorerst geht es nur ums Designen. Produktionsskizzen (Fertigungsunterlagen) sind ein späterer Schritt.
- Foto eines vorhandenen Gürtels importieren und daran weiterarbeiten.
- Eigene Schnallen als 3D-Modelle (aus Blender oder Higgsfield) einbinden, z. B. eine Schnalle in Form einer Flagge.

Sprache der Oberfläche: Deutsch. Alle Maße in Millimetern.

## 2. Starten

Reine statische Web-App ohne Build-Schritt. Three.js r170 wird per Import-Map von cdn.jsdelivr.net geladen.

```
cd guertel-studio
python3 -m http.server 8000
# dann http://localhost:8000 öffnen
```

Wichtig: Nicht per Doppelklick als file:// öffnen, sonst blockiert der Browser die ES-Module und das Laden der Modelle.

## 3. Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Oberfläche (HTML + CSS), Import-Map für Three.js, Google Fonts |
| `js/state.js` | Datenmodell: Standardwerte, Lederarten, Metall-Finishes, Schriften, Vorlagen, Schnallen-Karten, Muster-Liste und das Eigenschafts-Schema `PARTS` |
| `js/belt.js` | Parametrische 3D-Geometrie: Layout, Pfad, Riemen-Mesh, Naht, Löcher, Schlaufen, Nieten, Endkappe, alle Schnallentypen, Torso, eigene 3D-Modelle |
| `js/textures.js` | Prozedurale Texturen: Narbungen als nahtlose Kacheln, Riemen-Texturen in echten mm (Farbe, Höhe zu Normalen, Ausschnitte, Glanz/Metall), Muster, Text, Logo, Innenstempel, Schnallenplatten-Gravur |
| `js/view2d.js` | Technische 2D-Draufsicht mit Maßketten und Schriftfeld (auch für PNG-Export) |
| `js/techpack.js` | Reiner JS-Vektor-PDF-Generator (1:1 Produktionsblatt & Loch-/Umschlagschablone inkl. 50-mm-Kontrollmaßstab) sowie Größentabelle (PDF & Excel-CSV) |
| `js/phototex.js` | Perspektivische 4-Punkt-Foto-zu-Textur-Entzerrung (Homographie, Lichtausgleich, nahtlose Kachelung) + lokale CV-Farb-/Oberflächenanalyse & optionale Gemini-Vision-Analyse |
| `js/cadexport.js` | 1:1 DXF (AutoCAD R12) & 1:1 SVG für Lasercutter/Plotter, Material- & Stückkosten-Kalkulator (EUR) sowie vergrößerte Riemen-Querschnitt-Ansicht |
| `js/videoexport.js` | 360°-Turntable-Produktvideo-Export (MP4/WebM via MediaRecorder in 720p, 1080p oder 1:1 Quadrat) |
| `js/app.js` | Hauptprogramm: Szene, Kamera (inkl. Innenseite), Auswahl, Bedienfelder, Verlauf (Undo/Redo), Colorways, Speichern, Export, Foto-Import, Multi-Slot-3D-Modelle & 3D-Thumbnails |
| `tools/make_hardware_models.py` | Abhängigkeitsfreies Python-Skript, das die 4 zusätzlichen 3D-Beschlagmodelle (GLB) erzeugt |
| `libs/draco/draco_decoder.js` | Draco-Decoder (JS-Variante) für komprimierte GLB-Dateien |
| `models/library.json` | Liste der mitgelieferten 3D-Modelle (Bibliothek) |
| `models/flaggen-schnalle.json` | Beispielmodell als GLB in Base64, verpackt in JSON |
| `models/flaggen-schnalle.glb` | Dasselbe Modell als normale GLB-Datei (nur zur Weiterverwendung, die App lädt die .json) |
| `tools/make_flag_buckle.py` | Python-Skript, das die Flaggen-Schnalle erzeugt |

## 4. Architektur

### 4.1 Datenfluss

1. Der gesamte Entwurf ist ein JSON-Objekt `st` (siehe `DEFAULTS` in `state.js`).
2. Jede Änderung läuft über `setVal(pfad, wert, art)` in `app.js`.
3. `art` bestimmt, was neu berechnet wird (über `schedule()` → `process()`):
   - `all`: Layout, Pfad, Geometrie, Texturen, Materialien
   - `tex`: nur Texturen
   - `mat`: nur Materialwerte (Rauheit, Farben der Kanten, Metalle)
   - `buckle`: Geometrie inklusive Schnallenplatte
   - `scene`: Licht, Hintergrund, Schatten, Raster
   - `none`: nichts neu berechnen
4. Welche Art ein Feld auslöst, steht im Schema (`k: 'tex'` usw.). Ohne Angabe gilt `all`.
5. Abgeschlossene Änderungen erzeugen mit `commit(label)` einen Verlaufseintrag (Snapshot als JSON-String).

### 4.2 Eigenschafts-Schema (`PARTS` in state.js)

Jedes Bauteil hat eine Liste von Feldern `[pfad, beschriftung, typ, optionen]`.
- Typen: `range`, `select`, `color`, `toggle`, `text`, `image`, `model`
- Optionen: `min`, `max`, `step`, `unit`, `options`, `showIf(st)`, `k` (Neuberechnung), `hint`, `preset` (Lederart-Voreinstellung), `num` (Select-Wert als Zahl)
- Der Property-Editor (`renderPE` / `fieldEl` in app.js) wird komplett aus diesem Schema gebaut. Ein neues Feld braucht also nur einen Eintrag im Schema, einen Standardwert in `DEFAULTS` und die Verwendung in Geometrie oder Textur.
- Die Foto-Analyse nutzt dasselbe Schema als Parameterkatalog für Claude und zum Prüfen der Antwort (`paramCatalog`, `coerce`).

### 4.3 Geometrie (belt.js)

Koordinatensystem: Millimeter, Y nach oben.

Der Riemen folgt einem Pfad mit der Laufvariablen σ:
- σ von 0 bis F: Umschlag (Lasche unter der Schnalle, liegt innen)
- σ von F bis S0: Halbkreis um den Schnallensteg (Radius r)
- σ ab S0: eigentlicher Riemen, s = σ − S0 (s = 0 am Steg, s = L an der Spitze)

`computeLayout(st)` berechnet alle abgeleiteten Maße: Dicke, Breite, Umschlag, Länge, Lochpositionen, Spitzenprofil, Schnallenmaße, Neigung der Schnalle und im getragenen Modus die Ellipse.

`makePath(lay)` liefert `main(s)` und `at(σ)`, jeweils mit Position und Rahmen T (Laufrichtung), W (Breitenrichtung), N (Außennormale, N = W × T).

Ansichten (`st.scene.view`):
- `getragen`: elliptische Schlaufe (Verhältnis 1,22) mit dem Umfang „Größe + Dornversatz“. Die Spitze läuft über den Anfang und wird ab der Schnalle um 1,15 × Dicke nach außen versetzt. Optional mit Torso als Avatar.
- `flach`: gerade ausgelegt
- `aufgerollt`: archimedische Spirale, Schnalle außen

Riemen-Mesh (`buildStrip`): Querschnitt als Rechteck mit gerundeten Kanten, Materialgruppen 0 = Oberseite, 1 = Rückseite, 2 = Kanten. UV: u = σ / Gesamtlänge, v über die Breite.

Spitzenformen: rund, englisch, spitz, gerade (mit Eckenradius), schräg (`profileFn`).

Schnallen (`buildBuckle`), lokales System: x zeigt vom Riemen weg (−T), y = W, z = N, Ursprung am Steg im Umschlag.
- `rahmen`, `doppeldorn`: extrudierter Rahmen mit gerundetem Profil, Dorn als Röhre, im getragenen Zustand geneigt, damit die Spitze darunter durchläuft
- `mittelsteg`: Rahmen mit zwei Öffnungen
- `ringe`: zwei D-Ringe als Röhren
- `platte`, `automatik`: Platte mit Gravur oder Relief per Textur (`buildPlateTextures`)
- `modell`: eigenes 3D-Modell, siehe 4.6
- Formen: rechteck, abgerundet, oval, d, kreis

Löcher: echte Ausschnitte über die Alpha-Textur plus Lochwände und optionale Ösen als Instanzen. Naht: Kapsel-Instanzen entlang versetzter Konturen (`stitchPaths`).

### 4.4 Texturen (textures.js)

- Narbungen werden als nahtlose 512er-Kacheln prozedural erzeugt (Value Noise, Worley): fine, pebble, saffiano, suede, croco, ostrich, snake, weave, webbing, twill, cork.
- Pro Riemen entstehen eindeutige Canvas-Texturen über die ganze Länge: albedo, Höhe (daraus normal), alpha (Löcher, Perforation, Dornschlitz), spec (G = Rauheit, B = Metall für Heißfolie) und back (Rückseite).
- Beim Ziehen eines Reglers wird mit 2048 px Breite gerechnet, nach 80 bis 420 ms Pause mit 8192 px (`buildTextures` / `queueHQ` in app.js).
- Muster: uni, streifen, diagonal, karo, punkte, monogramm, zickzack, geflecht, korb, perforation, camo, leopard, verlauf, bild (eigenes Bild). Optional geprägt und auf ein Band begrenzt.

### 4.5 Foto-Import (app.js, Abschnitt „Import: Foto & 3D-Modelle“)

1. Das Foto wird auf maximal 1600 px verkleinert, als Referenzbild gespeichert (`st.reference.image`) und unten rechts im 3D-Fenster angezeigt.
2. `analyzePhoto` schickt Foto und Parameterkatalog an Claude und erwartet JSON:
   `{"values": {"pfad": wert}, "hinweise": "...", "unsicher": ["pfad"]}`
3. `showAnalysis` prüft jeden Wert gegen das Schema (Bereich, erlaubte Optionen, Hex-Farbe), zeigt alt → neu mit Häkchen und übernimmt die ausgewählten Werte.

Die Analyse nutzt die Claude-Plattformfunktion `window.claude.use('sample')`. Außerhalb von Claude gibt es sie nicht, dann wird nur das Referenzfoto angezeigt. Siehe Abschnitt 6.

### 4.6 Eigene 3D-Modelle als Schnalle

- Formate: GLB, glTF (eingebettet), OBJ, STL. GLB wird empfohlen. Draco- und Meshopt-Kompression werden unterstützt.
- Konvention: Y nach oben, Vorderseite zeigt nach +Z (Standard beim glTF-Export aus Blender). STL wird beim Laden um −90° um X gedreht (Z-up).
- `fitModel` in belt.js skaliert das Modell so, dass seine Höhe der Riemenbreite plus Rahmen entspricht, mal `buckle.modelScale`. Dazu kommen Drehung (`modelRotX/Y/Z`) und Versatz (`modelOffX/Y/Z`).
- `buckle.modelMat`: `finish` ersetzt das Material durch das gewählte Metall-Finish, `original` behält das Material des Modells.
- Referenzen in `st.buckle.model`:
  - `lib:<datei>` = mitgeliefert im Ordner `models/` (in library.json gelistet)
  - `asset:<id>` = in der Claude-Plattform hochgeladen (JSON mit Base64)
  - `idb:<key>` = lokal im Browser (IndexedDB), Ausweichlösung
- Ein neues mitgeliefertes Modell: Datei nach `models/` legen und in `models/library.json` eintragen (`file`, `name`, `desc`, optional `scale`). Format .glb geht bei eigenem Hosting direkt. Auf der Claude-Plattform musste es als .json mit Base64 verpackt werden, weil .glb dort nicht ausgeliefert wird.

### 4.7 Weitere Funktionen

- Colorways: Farb- und Materialwerte (`CW_KEYS`) je Colorway, Vergleichsansicht aller Colorways
- Verlauf: Undo/Redo, Verlaufsliste in der Bibliothek
- Speichern: Entwürfe mit Vorschaubild; Autosicherung des aktuellen Stands in localStorage (`gs.current`)
- Export: Render-PNG (auch transparent), technische Zeichnung als PNG, Design-Datei (.json), 3D-Modell des ganzen Gürtels (GLB in ZIP, ZIP-Writer ohne Bibliothek)
- Tastenkürzel: Strg/⌘+Z, Strg/⌘+⇧+Z, Strg/⌘+S, Strg/⌘+E, 1 bis 6 Kameras, T Layout, R Drehteller, W Drahtgitter, G Raster, D Zufall, F Fokus, Esc

## 5. Datenformat einer Design-Datei

```json
{ "app": "Gürtel Studio", "st": { ...Entwurf... }, "images": { "img_xxx": "data:image/..." } }
```

Bilder (Muster, Logo, Referenzfoto) liegen nicht im Entwurf selbst, sondern in `images` und werden über ihre ID referenziert. `normalize()` in state.js füllt fehlende Felder älterer Dateien mit Standardwerten auf.

## 6. Abhängigkeiten von der Claude-Plattform

Die App lief als Claude-Artifact und nutzt dort optional `window.claude.use(...)`. Jede Funktion hat eine Ausweichlösung, die App läuft also auch ohne:

| Funktion | Auf Claude | Ohne Claude (Ausweichlösung) |
|---|---|---|
| `db` + `user` | Entwürfe privat im Konto | localStorage (`gs.designs`, `gs.models`) |
| `downloads` | Datei-Download mit Bestätigung | Bild im Dialog bzw. JSON zum Kopieren |
| `sample` (mit Bildern) | Foto-Analyse durch Claude | nur Referenzfoto, Hinweis im Dialog |
| `assets` | 3D-Modelle dauerhaft gespeichert | IndexedDB im Browser |
| `claude.hot` | Zustand bleibt bei Updates erhalten | entfällt |

Bei eigenem Hosting empfiehlt sich:
- **Downloads:** In `deliver()` einfach `<a download>` mit `URL.createObjectURL(blob)` verwenden.
- **Foto-Analyse:** `sampleCap()` und `analyzePhoto()` durch einen Aufruf an ein eigenes Backend ersetzen, das ein Vision-Modell (z. B. die Anthropic API) mit Prompt und Bild aufruft. Prompt und JSON-Format können unverändert bleiben; `showAnalysis(res)` erwartet das oben beschriebene Objekt.
- **Speichern:** `listSaved`, `putSaved`, `delSaved` und die Modell-Funktionen gegen eine eigene Datenbank tauschen.

## 7. Bekannte Grenzen

- Keine Stoff- oder Lederphysik wie in CLO. Der Gürtel wird aus Parametern aufgebaut und folgt festen Pfaden.
- Die Foto-Analyse überträgt einen Gürtel auf die Bauteile der App. Sie ist kein 3D-Scan; Maße sind Schätzungen aus Proportionen.
- Text und Logo werden in mm ab dem Steg positioniert. Getragen liegt die Rückenmitte bei etwa der halben Gürtelgröße, vorne liegt der Bereich um die Schnalle teils unter der Spitze.
- Die technische Zeichnung ist eine Entwurfsgrundlage, keine fertige Fertigungsvorgabe.
- Die Neigung des Dorns und die Lochposition im getragenen Zustand sind vereinfacht berechnet.

## 8. Arbeitsweise für neue Schnallen

- **Blender (empfohlen für Schnallen):** Modell per Python/MCP in Millimetern bauen, als GLB exportieren (Y nach oben, Vorderseite +Z), in der App unter Schnallen → „3D-Datei importieren“ laden. Vorteile: maßgenau, saubere Geometrie, kostenlos, später änderbar.
- **Higgsfield (für organische Formen):** Bild- oder Text-zu-3D für Tierköpfe, Ornamente, Skulpturales. GLB herunterladen und importieren. Nachteile: ungefähre Maße, dichtes Netz, kostet Credits.
- Die App selbst kann keine Dateien von fremden Servern laden; generierte Modelle kommen also immer über den Datei-Import oder als mitgelieferte Datei in `models/`.

## 9. Umgesetzte & nächste Schritte

### Bereits umgesetzt (Update 20.12.2026)
- **Menschlicherer 3D-Avatar (`js/belt.js`):** Anatomisch modellierter Torso mit Taille, Hüfte und getrennten Oberschenkeln, 4 Kleidungs-Stilen (*Jeans & T-Shirt*, *Anzughose & Hemd*, *Schneiderpuppe*, *Neutral grau*) und 3 Silhouetten (*Neutral*, *Maskulin*, *Feminin*).
- **Vollwertige separate Innenseiten-Bearbeitung (`js/state.js`, `js/textures.js`, `js/app.js`):** Eigenes Material, Farbe, Narbung, Rauheit/Glanz, Patina, eigenes Muster, eigener Innen-Text, eigenes Innen-Logo inkl. eigener Normal- & Specular-Maps (`backNormal`, `backSpec`) sowie Schnellansicht *Innen*.
- **1:1 DXF & SVG für Lasercutter/Plotter (`js/cadexport.js`):** Echte mm-Ausgabe mit Ebenen (`CUT_OUTER`, `CUT_ALLOWANCE`, `CUT_HOLES`, `FOLD_CREASE`, `STITCH_MARK`, `REF_RULER`), optionalen Laser-Stechlöchern (Ø 0,8 mm) und 50-mm-Kalibrierfeld.
- **Interaktive 3D-Maße & Riemen-Querschnitt (`js/belt.js`, `js/cadexport.js`):** Einblendbare 3D-Maßlinien (`M`) direkt im Viewport sowie vergrößerte Querschnitt-Ansicht (Oberleder, Futter, Kantenradius/-lack, Zierrille, Nahtrille & Garn) mit PNG-Export.
- **Material- & Stückkosten-Kalkulator (`js/cadexport.js`):** Live-Berechnung von Leder-/Futterfläche (dm² inkl. Verschnitt), Garnlänge (m), Beschlagkosten, Arbeitszeit, Herstellkosten, Großhandel und UVP (netto/brutto) inkl. CSV-Export.
- **4 neue 3D-Beschlagmodelle (`tools/make_hardware_models.py`, `models/library.json`):** *Designer-Schnalle (Oktagon)*, *Gravur-Endkappe*, *Zierschlaufe* und *Western-Concho* mit automatischer Slot-Zuweisung und 3D-Thumbnails.
- **360°-Produktvideo-Export (`js/videoexport.js`):** Flüssige 360°-Drehteller-Aufnahme als MP4/WebM (720p, 1080p, 1:1 Quadrat).
- **Direkte Browser-Downloads, 1:1-Produktionsblatt-PDF, Größentabelle/Mehrfach-Export, Foto-Entzerrer & Responsive UI** (Update 19.12.2026).

### Mögliche nächste Schritte
1. **Cloud-Sync / Projektordner-Anbindung (File System Access API):** Entwürfe und 3D-Modelle direkt in einem lokalen Projektordner speichern.
2. **Interaktive Loch- & Nieten-Einzelbearbeitung:** Einzelne Nieten/Conchos oder Sonderlöcher direkt per Klick auf dem Riemen platzieren/verschieben.
3. **Echtzeit-AR / Lookbook-Studio:** Mehrere Gürtel oder Colorways nebeneinander im Studio-Render inszenieren.

## 10. Prompt zum Weitermachen in einer anderen KI

> Ich entwickle „Gürtel Studio“, eine 3D-Gürtel-Designsoftware im Browser (Three.js r170, reines JavaScript ohne Build, Oberfläche auf Deutsch, Maße in mm), angelehnt an CLO 3D. Lies zuerst HANDOFF.md, dann state.js (Datenmodell und Schema), belt.js (Geometrie) und app.js (Oberfläche und Logik). Behalte die Struktur bei: neue Eigenschaften kommen ins Schema `PARTS` und in `DEFAULTS`, Änderungen laufen über `setVal` und `commit`. Meine nächste Aufgabe: [hier eintragen]
