// Datenmodell, Bibliothek und Eigenschafts-Schema des Gürtel Studios.
// Alle Maße in Millimetern.

export const FINISHES = {
  silber:       { name: 'Silber poliert',  c: '#d9dade', r: 0.18, m: 1 },
  chrom:        { name: 'Chrom',           c: '#f3f4f6', r: 0.05, m: 1 },
  gebuerstet:   { name: 'Stahl gebürstet', c: '#c3c6cb', r: 0.38, m: 1, aniso: 0.75 },
  gold:         { name: 'Gold',            c: '#e3b65a', r: 0.2,  m: 1 },
  rosegold:     { name: 'Roségold',        c: '#e6ad9b', r: 0.22, m: 1 },
  messing:      { name: 'Messing',         c: '#c9a253', r: 0.32, m: 1 },
  antikmessing: { name: 'Antik-Messing',   c: '#8c6e3e', r: 0.5,  m: 1 },
  kupfer:       { name: 'Kupfer',          c: '#c77a50', r: 0.3,  m: 1 },
  gunmetal:     { name: 'Gunmetal',        c: '#55585e', r: 0.3,  m: 1 },
  schwarzmatt:  { name: 'Schwarz matt',    c: '#1d1d20', r: 0.55, m: 0.75 },
  eigene:       { name: 'Eigene Farbe',    c: null,      r: null, m: null },
};

export const MATERIALS = {
  glatt:      { name: 'Glattleder (Kalb)', grain: 'fine',     rough: 0.42, sheen: 0,    clear: 0.12, scale: 14, strength: 0.55, tint: 0.12 },
  vollnarben: { name: 'Vollnarbenleder',   grain: 'pebble',   rough: 0.58, sheen: 0,    clear: 0.05, scale: 16, strength: 1,    tint: 0.22 },
  saffiano:   { name: 'Saffiano',          grain: 'saffiano', rough: 0.42, sheen: 0,    clear: 0.35, scale: 9,  strength: 0.9,  tint: 0.16 },
  wildleder:  { name: 'Wildleder',         grain: 'suede',    rough: 0.96, sheen: 1,    clear: 0,    scale: 10, strength: 0.5,  tint: 0.25 },
  nubuk:      { name: 'Nubuk',             grain: 'suede',    rough: 0.82, sheen: 0.55, clear: 0,    scale: 6,  strength: 0.3,  tint: 0.12 },
  lack:       { name: 'Lackleder',         grain: 'fine',     rough: 0.07, sheen: 0,    clear: 1,    scale: 20, strength: 0.15, tint: 0.03 },
  kroko:      { name: 'Kroko-Prägung',     grain: 'croco',    rough: 0.38, sheen: 0,    clear: 0.4,  scale: 60, strength: 1.4,  tint: 0.45 },
  strauss:    { name: 'Straußenleder',     grain: 'ostrich',  rough: 0.5,  sheen: 0,    clear: 0.15, scale: 40, strength: 1.2,  tint: 0.3 },
  schlange:   { name: 'Schlangen-Prägung', grain: 'snake',    rough: 0.36, sheen: 0,    clear: 0.3,  scale: 22, strength: 1,    tint: 0.4 },
  canvas:     { name: 'Canvas',            grain: 'weave',    rough: 0.92, sheen: 0.2,  clear: 0,    scale: 6,  strength: 0.9,  tint: 0.2 },
  gurtband:   { name: 'Gurtband (Nylon)',  grain: 'webbing',  rough: 0.6,  sheen: 0.5,  clear: 0,    scale: 8,  strength: 1,    tint: 0.25 },
  denim:      { name: 'Denim',             grain: 'twill',    rough: 0.9,  sheen: 0.1,  clear: 0,    scale: 7,  strength: 0.8,  tint: 0.35 },
  kork:       { name: 'Kork',              grain: 'cork',     rough: 0.85, sheen: 0,    clear: 0,    scale: 30, strength: 0.6,  tint: 0.5 },
  vegan:      { name: 'Veganes Leder (PU)',grain: 'fine',     rough: 0.5,  sheen: 0,    clear: 0.1,  scale: 10, strength: 0.25, tint: 0.06 },
};

export const FONTS = {
  'Cinzel': '"Cinzel", Georgia, serif',
  'Playfair Display': '"Playfair Display", Georgia, serif',
  'Great Vibes': '"Great Vibes", "Brush Script MT", cursive',
  'Montserrat': '"Montserrat", Helvetica, Arial, sans-serif',
  'Bebas Neue': '"Bebas Neue", Impact, sans-serif',
  'Space Mono': '"Space Mono", "Courier New", monospace',
};

export const DEFAULTS = {
  version: 1,
  name: 'Mein Gürtel',
  strap: { size: 950, width: 35, thickness: 3.6, tipBeyond: 150, tipShape: 'rund', tipLength: 35, cornerRadius: 4, flapLength: 55, attach: 'schrauben', crease: true, creaseDist: 2.5,
    style: 'standard', model: null, modelName: '', modelMode: 'pfad', modelMat: 'leder', modelScale: 1, modelRotX: 0, modelRotY: 0, modelRotZ: 0, modelOffX: 0, modelOffY: 0, modelOffZ: 0 },
  leather: { material: 'vollnarben', color: '#7a4426', roughness: 0.58, sheen: 0, clearcoat: 0.05, grainStrength: 1, grainScale: 16, variation: 0.25, wear: 0.1, backStyle: 'wildleder', backColor: '#b98a62', customImage: null, customScale: 35 },
  edge: { style: 'lackiert', color: '#2b1810', radius: 0.8, gloss: 0.5 },
  stitch: { enabled: true, layout: 'kante', aroundTip: true, distance: 3, length: 3.6, thread: 0.7, color: '#e2d3b5', style: 'gerade', start: 6, groove: true },
  holes: { count: 5, spacing: 25, diameter: 4.5, shape: 'rund', rows: 1, rowGap: 14, eyelets: false, eyeletFinish: 'messing' },
  keepers: { count: 1, width: 12, style: 'leder', color: '#7a4426', finish: 'messing', offset: 14, spacing: 8, thickness: 1.6,
    model: null, modelName: '', modelMat: 'finish', modelScale: 1, modelRotX: 0, modelRotY: 0, modelRotZ: 0, modelOffX: 0, modelOffY: 0, modelOffZ: 0 },
  tipCap: { enabled: false, style: 'metall', length: 20, finish: 'messing',
    model: null, modelName: '', modelMat: 'finish', modelScale: 1, modelRotX: 0, modelRotY: 0, modelRotZ: 0, modelOffX: 0, modelOffY: 0, modelOffZ: 0 },
  studs: { enabled: false, shape: 'kuppel', size: 6, spacing: 20, layout: 'mitte', rowGap: 14, start: 90, endMargin: 260, finish: 'messing',
    model: null, modelName: '', modelMat: 'finish', modelScale: 1, modelRotX: 0, modelRotY: 0, modelRotZ: 0, modelOffZ: 0 },
  buckle: { type: 'rahmen', form: 'abgerundet', finish: 'messing', color: '#c9a253', metalness: 1, roughness: 0.32, bar: 4, depth: 3.2, length: 24, clear: 1.5, cornerRadius: 4, prong: true, prongThickness: 2.6, plateWidth: 58, plateHeight: 44, plateText: 'GS', plateFont: 'Cinzel', plateRelief: 'erhaben', plateImage: null, ornament: false, patina: 0.3,
    model: null, modelName: '', modelMat: 'finish', modelScale: 1, modelRotX: 0, modelRotY: 0, modelRotZ: 0, modelOffX: 0, modelOffY: 0, modelOffZ: 0 },
  pattern: { type: 'keins', color2: '#c8a96a', color3: '#2b1d14', scale: 14, angle: 45, opacity: 1, area: 'voll', areaWidth: 50, emboss: 0, text: 'GS', image: null, imageMode: 'kacheln' },
  text: { enabled: false, value: 'Handgefertigt', font: 'Cinzel', size: 6, position: 230, offset: 0, mode: 'gold', color: '#f2e6cf', side: 'aussen', spacing: 1 },
  logo: { image: null, position: 470, size: 16, mode: 'gepraegt', side: 'aussen', rotation: 0 },
  stamp: { enabled: true, text: '' },
  // Innenseite (unabhängig von der Außenseite bearbeitbar)
  back: { mode: 'eigen', material: 'wildleder', color: '#b98a62', roughness: 0.96, sheen: 1, clearcoat: 0, grainStrength: 0.5, grainScale: 10, variation: 0.15, wear: 0,
    patternType: 'keins', patternColor2: '#7a4426', patternColor3: '#2b1d14', patternScale: 14, patternAngle: 45, patternOpacity: 1, patternEmboss: 0, patternArea: 'voll', patternAreaWidth: 50, patternText: 'GS', patternImage: null, patternImageMode: 'kacheln',
    textEnabled: false, textValue: 'Handmade in Germany', textFont: 'Cinzel', textMode: 'gepraegt', textColor: '#f2e6cf', textSize: 5, textSpacing: 1, textPosition: 300, textOffset: 0,
    logoImage: null, logoMode: 'gepraegt', logoSize: 14, logoPosition: 520, logoRotation: 0 },
  reference: { image: null, show: true },
  fullModel: { enabled: false, model: null, modelName: '', mode: 'auto', mat: 'original', scale: 1, rotX: 0, rotY: 0, rotZ: 0, offX: 0, offY: 0, offZ: 0 },
  scene: { view: 'getragen', torso: true, torsoStyle: 'jeans', torsoShape: 'neutral', dims: false, env: 'studio', bg: '#3a3d43', bg2: '#17181b', bgImage: null, exposure: 1, shadows: true, autoRotate: false, rotateSpeed: 1, grid: false, wire: false },
  vis: { strap: true, buckle: true, stitch: true, holes: true, keepers: true, tip: true, studs: true },
  colorways: [{ name: 'Colorway 1', values: null }],
  activeCw: 0,
};

// Diese Werte unterscheiden sich je Colorway (wie im Colorway-Editor von CLO).
export const CW_KEYS = [
  'leather.material', 'leather.color', 'leather.roughness', 'leather.sheen', 'leather.clearcoat', 'leather.grainScale', 'leather.grainStrength',
  'leather.backColor', 'edge.color', 'stitch.color', 'keepers.color', 'keepers.finish', 'buckle.finish', 'buckle.color',
  'pattern.color2', 'pattern.color3', 'text.color', 'studs.finish', 'holes.eyeletFinish', 'tipCap.finish',
  'back.mode', 'back.material', 'back.color', 'back.patternColor2', 'back.patternColor3', 'back.textColor',
];

// ---------- Helfer ----------
export const clone = (o) => JSON.parse(JSON.stringify(o));
export function get(o, path) { return path.split('.').reduce((a, k) => (a == null ? a : a[k]), o); }
export function set(o, path, v) {
  const ks = path.split('.'); let a = o;
  for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null || typeof a[ks[i]] !== 'object') a[ks[i]] = {}; a = a[ks[i]]; }
  a[ks[ks.length - 1]] = v;
}
export function deepMerge(t, s) {
  for (const k in s) {
    const v = s[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) { if (!t[k] || typeof t[k] !== 'object') t[k] = {}; deepMerge(t[k], v); }
    else t[k] = v;
  }
  return t;
}
// Fehlende Felder (z. B. aus älteren Dateien) mit Standardwerten auffüllen.
export function normalize(s) {
  const out = clone(DEFAULTS);
  // Ältere Entwürfe ohne eigenen Innenseiten-Block: aus leather.backStyle/backColor ableiten
  if (s && s.leather && !s.back) {
    const bs = s.leather.backStyle;
    if (bs === 'gleich') out.back.mode = 'gleich';
    else if (bs === 'glatt') { out.back.mode = 'eigen'; applyBackPreset(out, 'glatt'); }
    if (s.leather.backColor) out.back.color = s.leather.backColor;
  }
  deepMerge(out, s || {});
  syncLegacyBack(out);
  if (!Array.isArray(out.colorways) || !out.colorways.length) out.colorways = [{ name: 'Colorway 1', values: null }];
  out.activeCw = Math.min(Math.max(0, out.activeCw | 0), out.colorways.length - 1);
  return out;
}
// Materialvoreinstellung nur für die Innenseite
export function applyBackPreset(s, id) {
  const m = MATERIALS[id]; if (!m) return;
  s.back.material = id;
  s.back.roughness = m.rough; s.back.sheen = m.sheen; s.back.clearcoat = m.clear;
  s.back.grainScale = m.scale; s.back.grainStrength = m.strength;
}
// Alte Felder (leather.backStyle/backColor) für Produktionsblatt, CAD & Kosten synchron halten
export function syncLegacyBack(s) {
  if (!s.back) return;
  s.leather.backStyle = s.back.mode === 'gleich' ? 'gleich' : (['wildleder', 'nubuk'].includes(s.back.material) ? 'wildleder' : 'glatt');
  s.leather.backColor = s.back.color;
}
export function applyMaterialPreset(s, id) {
  const m = MATERIALS[id]; if (!m) return;
  s.leather.material = id;
  s.leather.roughness = m.rough; s.leather.sheen = m.sheen; s.leather.clearcoat = m.clear;
  s.leather.grainScale = m.scale; s.leather.grainStrength = m.strength;
}

// ---------- Vorlagen ----------
export const TEMPLATES = [
  { id: 'cognac', name: 'Cognac Casual', desc: 'Vollnarben, Messing, Kontrastnaht', s: {} },
  { id: 'business', name: 'Business Klassik', desc: 'Schwarz, Silber, 30 mm', mat: 'glatt', s: {
    strap: { width: 30, thickness: 3.2, tipShape: 'rund', crease: true },
    leather: { color: '#141414', backColor: '#2a2420', variation: 0.05, wear: 0 },
    edge: { color: '#0b0b0b' }, stitch: { color: '#1b1b1b', length: 3, distance: 2.5, thread: 0.5 },
    buckle: { type: 'rahmen', form: 'rechteck', finish: 'silber', length: 20, bar: 3.5, depth: 3, cornerRadius: 1.5 },
    keepers: { color: '#141414' }, holes: { count: 5, diameter: 4 } } },
  { id: 'western', name: 'Western', desc: 'Korbprägung, ovale Platte', mat: 'glatt', s: {
    strap: { width: 40, thickness: 4.5, tipShape: 'spitz', tipLength: 45 },
    leather: { color: '#6b3b1f', wear: 0.45, variation: 0.5 },
    pattern: { type: 'korb', scale: 9, emboss: 1, area: 'mitte', areaWidth: 76, opacity: 0.75, color2: '#3b2010' },
    edge: { color: '#3a1f0f' }, stitch: { color: '#d8c39a' },
    buckle: { type: 'platte', form: 'oval', finish: 'antikmessing', plateWidth: 74, plateHeight: 56, plateText: 'W', ornament: true, plateRelief: 'erhaben', patina: 0.75 } } },
  { id: 'canvas', name: 'Canvas Sommer', desc: 'Streifen, D-Ringe, Metallspitze', mat: 'canvas', s: {
    strap: { width: 32, thickness: 2.4, tipShape: 'gerade', cornerRadius: 2, flapLength: 45, attach: 'naht', crease: false },
    leather: { color: '#1e2a44', backStyle: 'gleich', backColor: '#1e2a44', variation: 0.1, wear: 0 },
    edge: { style: 'gleich' }, pattern: { type: 'streifen', color2: '#ece6d6', scale: 3, area: 'voll' },
    stitch: { enabled: false }, holes: { count: 0 }, keepers: { count: 0 },
    tipCap: { enabled: true, finish: 'silber', length: 18 },
    buckle: { type: 'ringe', form: 'd', finish: 'silber', bar: 3, length: 22 } } },
  { id: 'nieten', name: 'Statement Nieten', desc: 'Pyramiden, Gunmetal, Ösen', mat: 'glatt', s: {
    strap: { width: 40, thickness: 4 }, leather: { color: '#101011', backColor: '#2a2522', variation: 0.05 },
    studs: { enabled: true, shape: 'pyramide', size: 7, spacing: 16, layout: 'doppelt', rowGap: 16, start: 80, endMargin: 250, finish: 'silber' },
    buckle: { type: 'rahmen', form: 'rechteck', finish: 'gunmetal', length: 26, bar: 5, depth: 4, cornerRadius: 2 },
    stitch: { enabled: false }, edge: { color: '#000000' }, holes: { eyelets: true, eyeletFinish: 'silber' }, keepers: { color: '#101011' } } },
  { id: 'damen', name: 'Damen schmal', desc: 'Lackleder, runde Goldplatte', mat: 'lack', s: {
    strap: { width: 20, thickness: 2.6, tipShape: 'rund', size: 850, tipBeyond: 120, crease: false },
    leather: { color: '#d9a79b', backColor: '#e8cfc4', backStyle: 'glatt', variation: 0 },
    buckle: { type: 'platte', form: 'kreis', finish: 'gold', plateWidth: 30, plateHeight: 30, plateText: 'GS', plateFont: 'Playfair Display', plateRelief: 'graviert', patina: 0 },
    edge: { color: '#c48d80' }, stitch: { enabled: false }, holes: { count: 5, diameter: 3.2, spacing: 20 },
    keepers: { count: 1, width: 8, style: 'metall', finish: 'gold' } } },
  { id: 'kroko', name: 'Kroko Luxus', desc: 'Dunkelgrün, Goldplatte', mat: 'kroko', s: {
    leather: { color: '#1f3b2d', backColor: '#2b2620', variation: 0.2 },
    buckle: { type: 'platte', form: 'rechteck', finish: 'gold', plateWidth: 46, plateHeight: 40, plateText: 'GS', plateRelief: 'graviert', cornerRadius: 2, patina: 0.1 },
    edge: { color: '#10241a' }, stitch: { enabled: false }, keepers: { color: '#1f3b2d' } } },
  { id: 'geflochten', name: 'Geflochten', desc: 'Flechtoptik ohne Löcher', mat: 'glatt', s: {
    strap: { width: 35, thickness: 4, tipShape: 'gerade', cornerRadius: 1, crease: false },
    leather: { color: '#8a5a33' },
    pattern: { type: 'geflecht', scale: 9, emboss: 1, area: 'voll', opacity: 1, color2: '#4e2e14' },
    holes: { count: 0 }, stitch: { enabled: false }, tipCap: { enabled: true, finish: 'messing', length: 24 },
    buckle: { type: 'rahmen', form: 'abgerundet', finish: 'messing' } } },
  { id: 'monogramm', name: 'Monogramm', desc: 'Saffiano mit Monogramm-Muster', mat: 'saffiano', s: {
    leather: { color: '#3a2418' }, pattern: { type: 'monogramm', color2: '#b58b4c', scale: 16, angle: 0, text: 'GS' },
    buckle: { type: 'platte', form: 'rechteck', finish: 'gold', plateText: 'GS', plateWidth: 50, plateHeight: 42, cornerRadius: 3 },
    edge: { color: '#1d120b' }, stitch: { color: '#3a2418' }, keepers: { color: '#3a2418' } } },
  { id: 'automatik', name: 'Automatik', desc: 'Klemmschnalle ohne Löcher', mat: 'glatt', s: {
    strap: { width: 35, tipShape: 'gerade', cornerRadius: 3 }, leather: { color: '#2a1a12', backColor: '#3a2a20' },
    buckle: { type: 'automatik', form: 'rechteck', finish: 'gunmetal', plateWidth: 44, plateHeight: 42, plateText: '', ornament: false, cornerRadius: 3 },
    holes: { count: 0 }, keepers: { count: 0 }, edge: { color: '#140c08' }, stitch: { color: '#2a1a12' } } },
];

export function templateState(t) {
  const s = clone(DEFAULTS);
  if (t.mat) applyMaterialPreset(s, t.mat);
  deepMerge(s, clone(t.s));
  if (t.s.leather && t.s.leather.color && !(t.s.keepers && t.s.keepers.color)) s.keepers.color = t.s.leather.color;
  const tl = t.s.leather || {};
  if (tl.backStyle === 'gleich') s.back.mode = 'gleich';
  else if (tl.backStyle === 'glatt') applyBackPreset(s, 'glatt');
  if (tl.backColor) s.back.color = tl.backColor;
  syncLegacyBack(s);
  s.name = t.name;
  s.colorways = [{ name: 'Colorway 1', values: null }];
  return s;
}

// Schnallen-Karten in der Bibliothek setzen sinnvolle Pakete.
export const BUCKLE_CARDS = [
  { id: 'klassisch', name: 'Rahmen klassisch', set: { 'buckle.type': 'rahmen', 'buckle.form': 'rechteck', 'buckle.cornerRadius': 1.5, 'buckle.length': 22 } },
  { id: 'abgerundet', name: 'Rahmen abgerundet', set: { 'buckle.type': 'rahmen', 'buckle.form': 'abgerundet', 'buckle.length': 24 } },
  { id: 'oval', name: 'Ovalrahmen', set: { 'buckle.type': 'rahmen', 'buckle.form': 'oval', 'buckle.length': 28 } },
  { id: 'dform', name: 'D-Rahmen', set: { 'buckle.type': 'rahmen', 'buckle.form': 'd', 'buckle.length': 22 } },
  { id: 'ring', name: 'Rundrahmen', set: { 'buckle.type': 'rahmen', 'buckle.form': 'kreis', 'buckle.length': 26 } },
  { id: 'mittelsteg', name: 'Mittelsteg', set: { 'buckle.type': 'mittelsteg', 'buckle.form': 'abgerundet', 'buckle.length': 20 } },
  { id: 'doppeldorn', name: 'Doppeldorn', set: { 'buckle.type': 'doppeldorn', 'buckle.form': 'rechteck', 'holes.rows': 2, 'buckle.length': 26 } },
  { id: 'platte', name: 'Plattenschnalle', set: { 'buckle.type': 'platte', 'buckle.form': 'rechteck', 'buckle.ornament': false } },
  { id: 'western', name: 'Western-Platte', set: { 'buckle.type': 'platte', 'buckle.form': 'oval', 'buckle.ornament': true, 'buckle.plateWidth': 74, 'buckle.plateHeight': 56, 'buckle.patina': 0.7 } },
  { id: 'automatik', name: 'Automatik', set: { 'buckle.type': 'automatik', 'buckle.form': 'rechteck', 'holes.count': 0 } },
  { id: 'ringe', name: 'D-Ringe', set: { 'buckle.type': 'ringe', 'buckle.form': 'd', 'holes.count': 0 } },
];

export const PATTERNS = {
  keins: 'Kein Muster', uni: 'Einfarbig (Farbe 2)', streifen: 'Längsstreifen', diagonal: 'Diagonalstreifen', karo: 'Karo',
  punkte: 'Punkte', monogramm: 'Monogramm', zickzack: 'Zickzack', geflecht: 'Geflecht', korb: 'Korbprägung',
  perforation: 'Perforation', camo: 'Camouflage', leopard: 'Leopard', verlauf: 'Farbverlauf', bild: 'Eigenes Bild',
};

// ---------- Eigenschafts-Schema (Property Editor) ----------
const finishOpts = Object.entries(FINISHES).map(([k, v]) => [k, v.name]);
const fontOpts = Object.keys(FONTS).map((k) => [k, k]);
const on = (p) => (s) => !!get(s, p);
const isEigen = (s) => (s.back?.mode || 'eigen') !== 'gleich';
const is = (p, ...vals) => (s) => vals.includes(get(s, p));

// Felder: [Pfad, Beschriftung, Typ, Optionen]. k = was neu berechnet wird:
// 'all' (Geometrie), 'tex' (Texturen), 'mat' (Materialwerte), 'buckle', 'scene'.
export const PARTS = [
  { id: 'fullModel', name: 'Kompletter 3D-Gürtel', group: 'Bauteile', fields: [
    ['fullModel.enabled', 'Kompletten 3D-Gürtel aktivieren', 'toggle'],
    ['fullModel.model', '3D-Gürtel-Datei', 'model', { slot: 'full', showIf: on('fullModel.enabled') }],
    ['fullModel.mode', 'Anpassung', 'select', { options: [['auto', 'Automatisch erkennen (gerade vs. gebogen)'], ['pfad', 'Am Gürtelpfad biegen (gerader Gürtel)'], ['starr', 'Starr / wie in Blender (bereits gebogen)']], showIf: on('fullModel.enabled') }],
    ['fullModel.mat', 'Oberfläche', 'select', { options: [['original', 'Originalmaterial aus Blender / 3D-Datei'], ['leder', 'Aktuelles Material / Leder übernehmen'], ['metall', 'Aktuelles Metall-Finish übernehmen']], showIf: on('fullModel.enabled') }],
    ['fullModel.scale', 'Größen-Skalierung', 'range', { min: 0.2, max: 3, step: 0.02, unit: '×', showIf: on('fullModel.enabled') }],
    ['fullModel.rotX', 'Drehung X', 'range', { min: -180, max: 180, step: 5, unit: '°', showIf: on('fullModel.enabled') }],
    ['fullModel.rotY', 'Drehung Y', 'range', { min: -180, max: 180, step: 5, unit: '°', showIf: on('fullModel.enabled') }],
    ['fullModel.rotZ', 'Drehung Z', 'range', { min: -180, max: 180, step: 5, unit: '°', showIf: on('fullModel.enabled') }],
    ['fullModel.offX', 'Versatz X', 'range', { min: -150, max: 150, step: 1, unit: 'mm', showIf: on('fullModel.enabled') }],
    ['fullModel.offY', 'Versatz Y', 'range', { min: -100, max: 100, step: 1, unit: 'mm', showIf: on('fullModel.enabled') }],
    ['fullModel.offZ', 'Versatz Z', 'range', { min: -150, max: 150, step: 1, unit: 'mm', showIf: on('fullModel.enabled') }],
  ] },
  { id: 'strap', name: 'Riemen', group: 'Bauteile', chip: 'leather.color', vis: 'strap', fields: [
    ['strap.style', 'Riemen-Typ', 'select', { options: [['standard', 'Standard-Riemen (parametrisch)'], ['modell', 'Eigenes 3D-Modell (Blender)']] }],
    ['strap.model', '3D-Riemen-Datei', 'model', { slot: 'strap', showIf: is('strap.style', 'modell') }],
    ['strap.modelMode', 'Anpassung', 'select', { options: [['pfad', 'Am Gürtelpfad biegen (gerader Riemen)'], ['starr', 'Starr / wie in Blender (bereits gebogen)']], showIf: is('strap.style', 'modell') }],
    ['strap.modelMat', 'Oberfläche', 'select', { options: [['leder', 'Aktuelles Material / Leder'], ['original', 'Originalmaterial der 3D-Datei']], showIf: is('strap.style', 'modell') }],
    ['strap.modelScale', 'Breiten-Skalierung', 'range', { min: 0.3, max: 3, step: 0.02, unit: '×', showIf: is('strap.style', 'modell') }],
    ['strap.modelRotX', 'Drehung X', 'range', { min: -180, max: 180, step: 5, unit: '°', showIf: is('strap.style', 'modell') }],
    ['strap.modelRotY', 'Drehung Y', 'range', { min: -180, max: 180, step: 5, unit: '°', showIf: is('strap.style', 'modell') }],
    ['strap.modelRotZ', 'Drehung Z', 'range', { min: -180, max: 180, step: 5, unit: '°', showIf: is('strap.style', 'modell') }],
    ['strap.modelOffX', 'Versatz längs', 'range', { min: -120, max: 120, step: 1, unit: 'mm', showIf: is('strap.style', 'modell') }],
    ['strap.modelOffY', 'Versatz quer', 'range', { min: -60, max: 60, step: 1, unit: 'mm', showIf: is('strap.style', 'modell') }],
    ['strap.modelOffZ', 'Versatz Tiefe', 'range', { min: -60, max: 60, step: 1, unit: 'mm', showIf: is('strap.style', 'modell') }],
    ['strap.size', 'Gürtelgröße', 'range', { min: 650, max: 1400, step: 5, unit: 'mm', hint: 'Steg bis mittleres Loch' }],
    ['strap.width', 'Breite', 'range', { min: 15, max: 60, step: 0.5, unit: 'mm' }],
    ['strap.thickness', 'Stärke', 'range', { min: 1.5, max: 6, step: 0.1, unit: 'mm' }],
    ['strap.tipBeyond', 'Länge ab Mittelloch', 'range', { min: 60, max: 320, step: 5, unit: 'mm' }],
    ['strap.tipShape', 'Spitzenform', 'select', { options: [['rund', 'Rund'], ['englisch', 'Englische Spitze'], ['spitz', 'Spitz'], ['gerade', 'Gerade'], ['schraeg', 'Schräg']] }],
    ['strap.tipLength', 'Spitzenlänge', 'range', { min: 5, max: 90, step: 1, unit: 'mm', showIf: is('strap.tipShape', 'englisch', 'spitz', 'schraeg') }],
    ['strap.cornerRadius', 'Eckenradius', 'range', { min: 0, max: 15, step: 0.5, unit: 'mm', showIf: is('strap.tipShape', 'gerade') }],
    ['strap.flapLength', 'Umschlaglänge', 'range', { min: 25, max: 120, step: 1, unit: 'mm' }],
    ['strap.attach', 'Schnallenbefestigung', 'select', { options: [['schrauben', 'Chicago-Schrauben'], ['nieten', 'Nieten'], ['naht', 'Quernaht'], ['keine', 'Unsichtbar']] }],
    ['strap.crease', 'Zierrille an der Kante', 'toggle'],
    ['strap.creaseDist', 'Abstand Zierrille', 'range', { min: 1, max: 8, step: 0.5, unit: 'mm', showIf: on('strap.crease'), k: 'tex' }],
  ] },
  { id: 'leather', name: 'Material', group: 'Bauteile', chip: 'leather.color', fields: [
    ['leather.material', 'Materialart', 'select', { options: Object.entries(MATERIALS).map(([k, v]) => [k, v.name]), k: 'tex', preset: true }],
    ['leather.customImage', 'Eigenes Materialbild', 'image', { k: 'tex' }],
    ['leather.customScale', 'Materialbild Größe', 'range', { min: 5, max: 140, step: 1, unit: 'mm', k: 'tex', showIf: (s) => !!s.leather.customImage }],
    ['leather.color', 'Farbe', 'color', { k: 'tex' }],
    ['leather.roughness', 'Rauheit', 'range', { min: 0, max: 1, step: 0.01, k: 'mat' }],
    ['leather.sheen', 'Samtglanz', 'range', { min: 0, max: 1, step: 0.01, k: 'mat' }],
    ['leather.clearcoat', 'Glanzschicht', 'range', { min: 0, max: 1, step: 0.01, k: 'mat' }],
    ['leather.grainStrength', 'Narbung Tiefe', 'range', { min: 0, max: 2.5, step: 0.05, k: 'tex' }],
    ['leather.grainScale', 'Narbung Größe', 'range', { min: 2, max: 120, step: 1, unit: 'mm', k: 'tex' }],
    ['leather.variation', 'Farbvariation', 'range', { min: 0, max: 1, step: 0.01, k: 'tex' }],
    ['leather.wear', 'Patina / Used-Look', 'range', { min: 0, max: 1, step: 0.01, k: 'tex' }],
  ] },
  { id: 'back', name: 'Innenseite', group: 'Bauteile', chip: 'back.color', fields: [
    ['back.mode', 'Ausführung', 'select', { options: [['eigen', 'Eigenes Material (separat)'], ['gleich', 'Wie Außenseite']], k: 'tex' }],
    ['back.material', 'Material innen', 'select', { options: Object.entries(MATERIALS).map(([k, v]) => [k, v.name]), k: 'tex', backPreset: true, showIf: isEigen }],
    ['back.color', 'Farbe innen', 'color', { k: 'tex', showIf: isEigen }],
    ['back.roughness', 'Rauheit', 'range', { min: 0, max: 1, step: 0.01, k: 'mat', showIf: isEigen }],
    ['back.sheen', 'Samtglanz', 'range', { min: 0, max: 1, step: 0.01, k: 'mat', showIf: isEigen }],
    ['back.clearcoat', 'Glanzschicht', 'range', { min: 0, max: 1, step: 0.01, k: 'mat', showIf: isEigen }],
    ['back.grainStrength', 'Narbung Tiefe', 'range', { min: 0, max: 2.5, step: 0.05, k: 'tex', showIf: isEigen }],
    ['back.grainScale', 'Narbung Größe', 'range', { min: 2, max: 120, step: 1, unit: 'mm', k: 'tex', showIf: isEigen }],
    ['back.variation', 'Farbvariation', 'range', { min: 0, max: 1, step: 0.01, k: 'tex', showIf: isEigen }],
    ['back.wear', 'Patina / Used-Look', 'range', { min: 0, max: 1, step: 0.01, k: 'tex', showIf: isEigen }],
    ['back.patternType', 'Muster innen', 'select', { options: Object.entries(PATTERNS), k: 'tex', showIf: isEigen }],
    ['back.patternImage', 'Bild innen', 'image', { k: 'tex', showIf: (s) => isEigen(s) && s.back.patternType === 'bild' }],
    ['back.patternImageMode', 'Bildmodus', 'select', { options: [['kacheln', 'Kacheln'], ['strecken', 'Auf ganze Länge strecken']], k: 'tex', showIf: (s) => isEigen(s) && s.back.patternType === 'bild' }],
    ['back.patternText', 'Monogramm-Text', 'text', { k: 'tex', max: 6, showIf: (s) => isEigen(s) && s.back.patternType === 'monogramm' }],
    ['back.patternColor2', 'Musterfarbe 2', 'color', { k: 'tex', showIf: (s) => isEigen(s) && !['keins', 'bild'].includes(s.back.patternType) }],
    ['back.patternColor3', 'Musterfarbe 3', 'color', { k: 'tex', showIf: (s) => isEigen(s) && ['karo', 'camo', 'leopard'].includes(s.back.patternType) }],
    ['back.patternScale', 'Mustergröße', 'range', { min: 2, max: 90, step: 0.5, unit: 'mm', k: 'tex', showIf: (s) => isEigen(s) && !['keins', 'uni', 'verlauf'].includes(s.back.patternType) }],
    ['back.patternAngle', 'Musterwinkel', 'range', { min: -90, max: 90, step: 1, unit: '°', k: 'tex', showIf: (s) => isEigen(s) && ['diagonal', 'monogramm', 'karo', 'punkte', 'camo', 'leopard', 'bild'].includes(s.back.patternType) }],
    ['back.patternOpacity', 'Deckkraft', 'range', { min: 0, max: 1, step: 0.01, k: 'tex', showIf: (s) => isEigen(s) && s.back.patternType !== 'keins' }],
    ['back.patternEmboss', 'Prägungstiefe', 'range', { min: 0, max: 1.5, step: 0.05, k: 'tex', showIf: (s) => isEigen(s) && s.back.patternType !== 'keins' }],
    ['back.patternArea', 'Bereich', 'select', { options: [['voll', 'Ganze Breite'], ['mitte', 'Mittelband'], ['rand', 'Nur Randbänder']], k: 'tex', showIf: (s) => isEigen(s) && s.back.patternType !== 'keins' }],
    ['back.patternAreaWidth', 'Bandbreite', 'range', { min: 5, max: 95, step: 1, unit: '%', k: 'tex', showIf: (s) => isEigen(s) && s.back.patternType !== 'keins' && s.back.patternArea !== 'voll' }],
    ['back.textEnabled', 'Text innen', 'toggle', { k: 'tex' }],
    ['back.textValue', 'Text', 'text', { k: 'tex', max: 40, showIf: on('back.textEnabled') }],
    ['back.textFont', 'Schrift', 'select', { options: fontOpts, dynamicFonts: true, k: 'tex', showIf: on('back.textEnabled') }],
    ['back.textMode', 'Veredelung', 'select', { options: [['gepraegt', 'Blindprägung (vertieft)'], ['hochgepraegt', 'Hochprägung'], ['gold', 'Heißfolie Gold'], ['silber', 'Heißfolie Silber'], ['druck', 'Druck']], k: 'tex', showIf: on('back.textEnabled') }],
    ['back.textColor', 'Druckfarbe', 'color', { k: 'tex', showIf: (s) => s.back.textEnabled && s.back.textMode === 'druck' }],
    ['back.textSize', 'Schriftgröße', 'range', { min: 2, max: 40, step: 0.5, unit: 'mm', k: 'tex', showIf: on('back.textEnabled') }],
    ['back.textSpacing', 'Laufweite', 'range', { min: 0, max: 6, step: 0.1, unit: 'mm', k: 'tex', showIf: on('back.textEnabled') }],
    ['back.textPosition', 'Position ab Steg', 'range', { min: 0, max: 1500, step: 1, unit: 'mm', k: 'tex', showIf: on('back.textEnabled') }],
    ['back.textOffset', 'Versatz quer', 'range', { min: -25, max: 25, step: 0.5, unit: 'mm', k: 'tex', showIf: on('back.textEnabled') }],
    ['back.logoImage', 'Logo innen', 'image', { k: 'tex' }],
    ['back.logoMode', 'Logo-Veredelung', 'select', { options: [['druck', 'Druck (Originalfarben)'], ['gepraegt', 'Blindprägung'], ['hochgepraegt', 'Hochprägung'], ['gold', 'Heißfolie Gold'], ['silber', 'Heißfolie Silber']], k: 'tex', showIf: (s) => !!s.back.logoImage }],
    ['back.logoSize', 'Logo-Höhe', 'range', { min: 3, max: 60, step: 0.5, unit: 'mm', k: 'tex', showIf: (s) => !!s.back.logoImage }],
    ['back.logoPosition', 'Logo-Position ab Steg', 'range', { min: 0, max: 1500, step: 1, unit: 'mm', k: 'tex', showIf: (s) => !!s.back.logoImage }],
    ['back.logoRotation', 'Logo-Drehung', 'range', { min: -180, max: 180, step: 1, unit: '°', k: 'tex', showIf: (s) => !!s.back.logoImage }],
    ['stamp.enabled', 'Innenstempel (Größe/Material)', 'toggle', { k: 'tex' }],
    ['stamp.text', 'Stempeltext', 'text', { k: 'tex', showIf: on('stamp.enabled'), placeholder: 'automatisch: Größe · Material' }],
  ] },
  { id: 'edge', name: 'Kante', group: 'Bauteile', chip: 'edge.color', fields: [
    ['edge.style', 'Kantenstil', 'select', { options: [['lackiert', 'Lackiert'], ['roh', 'Roh / naturbelassen'], ['gleich', 'Wie Leder']], k: 'mat' }],
    ['edge.color', 'Kantenfarbe', 'color', { k: 'mat', showIf: is('edge.style', 'lackiert') }],
    ['edge.radius', 'Kantenrundung', 'range', { min: 0, max: 2.5, step: 0.1, unit: 'mm' }],
    ['edge.gloss', 'Glanz', 'range', { min: 0, max: 1, step: 0.01, k: 'mat' }],
  ] },
  { id: 'stitch', name: 'Naht', group: 'Bauteile', chip: 'stitch.color', vis: 'stitch', fields: [
    ['stitch.enabled', 'Naht anzeigen', 'toggle'],
    ['stitch.layout', 'Anordnung', 'select', { options: [['kante', 'Beide Kanten'], ['doppelt', 'Doppelnaht'], ['oben', 'Nur obere Kante'], ['mitte', 'Mittelnaht']], showIf: on('stitch.enabled') }],
    ['stitch.style', 'Stichart', 'select', { options: [['gerade', 'Geradstich'], ['sattel', 'Sattelstich (schräg)'], ['zickzack', 'Zickzack']], showIf: on('stitch.enabled') }],
    ['stitch.aroundTip', 'Um die Spitze führen', 'toggle', { showIf: (s) => s.stitch.enabled && s.stitch.layout !== 'mitte' }],
    ['stitch.color', 'Garnfarbe', 'color', { k: 'mat', showIf: on('stitch.enabled') }],
    ['stitch.distance', 'Abstand zur Kante', 'range', { min: 1.5, max: 12, step: 0.1, unit: 'mm', showIf: on('stitch.enabled') }],
    ['stitch.length', 'Stichlänge', 'range', { min: 1.5, max: 8, step: 0.1, unit: 'mm', showIf: on('stitch.enabled') }],
    ['stitch.thread', 'Garnstärke', 'range', { min: 0.3, max: 1.4, step: 0.05, unit: 'mm', showIf: on('stitch.enabled') }],
    ['stitch.start', 'Beginn ab Steg', 'range', { min: 0, max: 300, step: 1, unit: 'mm', showIf: on('stitch.enabled') }],
    ['stitch.groove', 'Nahtrille', 'toggle', { showIf: on('stitch.enabled'), k: 'tex' }],
  ] },
  { id: 'holes', name: 'Löcher', group: 'Bauteile', chip: null, vis: 'holes', fields: [
    ['holes.count', 'Anzahl', 'range', { min: 0, max: 11, step: 1 }],
    ['holes.spacing', 'Abstand', 'range', { min: 10, max: 45, step: 0.5, unit: 'mm' }],
    ['holes.diameter', 'Durchmesser', 'range', { min: 2, max: 9, step: 0.1, unit: 'mm' }],
    ['holes.shape', 'Form', 'select', { options: [['rund', 'Rund'], ['oval', 'Oval'], ['langloch', 'Langloch'], ['raute', 'Raute']] }],
    ['holes.rows', 'Reihen', 'select', { options: [[1, '1 Reihe'], [2, '2 Reihen']], num: true }],
    ['holes.rowGap', 'Reihenabstand', 'range', { min: 5, max: 30, step: 0.5, unit: 'mm', showIf: (s) => +s.holes.rows === 2 }],
    ['holes.eyelets', 'Metallösen', 'toggle'],
    ['holes.eyeletFinish', 'Ösen-Finish', 'select', { options: finishOpts.filter((o) => o[0] !== 'eigene'), showIf: on('holes.eyelets'), k: 'mat' }],
  ] },
  { id: 'keepers', name: 'Schlaufen', group: 'Bauteile', chip: 'keepers.color', vis: 'keepers', fields: [
    ['keepers.count', 'Anzahl', 'range', { min: 0, max: 3, step: 1 }],
    ['keepers.style', 'Ausführung', 'select', { options: [['leder', 'Leder'], ['metall', 'Metall'], ['modell', 'Eigenes 3D-Modell']] }],
    ['keepers.model', '3D-Modell', 'model', { slot: 'keepers', showIf: is('keepers.style', 'modell') }],
    ['keepers.modelMat', 'Oberfläche', 'select', { options: [['finish', 'Metall-Finish anwenden'], ['leder', 'Lederfarbe anwenden'], ['original', 'Originalmaterial des Modells']], showIf: is('keepers.style', 'modell') }],
    ['keepers.color', 'Farbe', 'color', { k: 'mat', showIf: (s) => s.keepers.style === 'leder' || (s.keepers.style === 'modell' && s.keepers.modelMat === 'leder') }],
    ['keepers.finish', 'Finish', 'select', { options: finishOpts.filter((o) => o[0] !== 'eigene'), k: 'mat', showIf: (s) => s.keepers.style === 'metall' || (s.keepers.style === 'modell' && s.keepers.modelMat === 'finish') }],
    ['keepers.width', 'Breite', 'range', { min: 5, max: 30, step: 0.5, unit: 'mm' }],
    ['keepers.thickness', 'Materialstärke', 'range', { min: 0.8, max: 4, step: 0.1, unit: 'mm', showIf: (s) => s.keepers.style !== 'modell' }],
    ['keepers.offset', 'Abstand zur Schnalle', 'range', { min: 4, max: 90, step: 1, unit: 'mm' }],
    ['keepers.spacing', 'Abstand untereinander', 'range', { min: 2, max: 40, step: 1, unit: 'mm', showIf: (s) => s.keepers.count > 1 }],
    ['keepers.modelScale', 'Modell-Größe', 'range', { min: 0.2, max: 4, step: 0.01, unit: '×', showIf: is('keepers.style', 'modell') }],
    ['keepers.modelRotX', 'Drehung X', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: is('keepers.style', 'modell') }],
    ['keepers.modelRotY', 'Drehung Y', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: is('keepers.style', 'modell') }],
    ['keepers.modelRotZ', 'Drehung Z', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: is('keepers.style', 'modell') }],
    ['keepers.modelOffX', 'Versatz längs', 'range', { min: -40, max: 40, step: 0.5, unit: 'mm', showIf: is('keepers.style', 'modell') }],
    ['keepers.modelOffY', 'Versatz quer', 'range', { min: -30, max: 30, step: 0.5, unit: 'mm', showIf: is('keepers.style', 'modell') }],
    ['keepers.modelOffZ', 'Abstand zum Riemen', 'range', { min: -10, max: 15, step: 0.5, unit: 'mm', showIf: is('keepers.style', 'modell') }],
  ] },
  { id: 'tip', name: 'Endkappe', group: 'Bauteile', chip: 'tipCap.finish', vis: 'tip', fields: [
    ['tipCap.enabled', 'Endkappe anzeigen', 'toggle'],
    ['tipCap.style', 'Ausführung', 'select', { options: [['metall', 'Metall-Endkappe'], ['modell', 'Eigenes 3D-Modell']], showIf: on('tipCap.enabled') }],
    ['tipCap.model', '3D-Modell', 'model', { slot: 'tip', showIf: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' }],
    ['tipCap.modelMat', 'Oberfläche', 'select', { options: [['finish', 'Metall-Finish anwenden'], ['original', 'Originalmaterial des Modells']], showIf: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' }],
    ['tipCap.length', 'Länge', 'range', { min: 6, max: 45, step: 0.5, unit: 'mm', showIf: (s) => s.tipCap.enabled && s.tipCap.style !== 'modell' }],
    ['tipCap.finish', 'Finish', 'select', { options: finishOpts.filter((o) => o[0] !== 'eigene'), k: 'mat', showIf: (s) => s.tipCap.enabled && (s.tipCap.style !== 'modell' || s.tipCap.modelMat !== 'original') }],
    ['tipCap.modelScale', 'Modell-Größe', 'range', { min: 0.2, max: 4, step: 0.01, unit: '×', showIf: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' }],
    ['tipCap.modelRotX', 'Drehung X', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' }],
    ['tipCap.modelRotY', 'Drehung Y', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' }],
    ['tipCap.modelRotZ', 'Drehung Z', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' }],
    ['tipCap.modelOffX', 'Versatz längs', 'range', { min: -40, max: 40, step: 0.5, unit: 'mm', showIf: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' }],
    ['tipCap.modelOffY', 'Versatz quer', 'range', { min: -30, max: 30, step: 0.5, unit: 'mm', showIf: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' }],
    ['tipCap.modelOffZ', 'Abstand zum Riemen', 'range', { min: -10, max: 15, step: 0.5, unit: 'mm', showIf: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' }],
  ] },
  { id: 'studs', name: 'Nieten & Deko', group: 'Bauteile', chip: 'studs.finish', vis: 'studs', fields: [
    ['studs.enabled', 'Ziernieten / Conchos', 'toggle'],
    ['studs.shape', 'Form', 'select', { options: [['kuppel', 'Kuppel'], ['pyramide', 'Pyramide'], ['kegel', 'Kegel'], ['flach', 'Flachkopf'], ['quadrat', 'Quadrat'], ['stern', 'Stern'], ['modell', 'Eigenes 3D-Modell (Concho)']], showIf: on('studs.enabled') }],
    ['studs.model', '3D-Modell', 'model', { slot: 'studs', showIf: (s) => s.studs.enabled && s.studs.shape === 'modell' }],
    ['studs.modelMat', 'Oberfläche', 'select', { options: [['finish', 'Metall-Finish anwenden'], ['original', 'Originalmaterial des Modells']], showIf: (s) => s.studs.enabled && s.studs.shape === 'modell' }],
    ['studs.layout', 'Anordnung', 'select', { options: [['mitte', 'Mittig'], ['doppelt', 'Zwei Reihen'], ['zickzack', 'Zickzack']], showIf: on('studs.enabled') }],
    ['studs.size', 'Größe', 'range', { min: 2, max: 28, step: 0.5, unit: 'mm', showIf: on('studs.enabled') }],
    ['studs.spacing', 'Abstand', 'range', { min: 5, max: 100, step: 0.5, unit: 'mm', showIf: on('studs.enabled') }],
    ['studs.rowGap', 'Reihenabstand', 'range', { min: 4, max: 40, step: 0.5, unit: 'mm', showIf: (s) => s.studs.enabled && s.studs.layout !== 'mitte' }],
    ['studs.start', 'Beginn ab Steg', 'range', { min: 0, max: 800, step: 5, unit: 'mm', showIf: on('studs.enabled') }],
    ['studs.endMargin', 'Abstand zur Spitze', 'range', { min: 0, max: 800, step: 5, unit: 'mm', showIf: on('studs.enabled') }],
    ['studs.finish', 'Finish', 'select', { options: finishOpts.filter((o) => o[0] !== 'eigene'), k: 'mat', showIf: (s) => s.studs.enabled && (s.studs.shape !== 'modell' || s.studs.modelMat !== 'original') }],
    ['studs.modelScale', 'Modell-Skalierung', 'range', { min: 0.2, max: 4, step: 0.01, unit: '×', showIf: (s) => s.studs.enabled && s.studs.shape === 'modell' }],
    ['studs.modelRotX', 'Drehung X', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: (s) => s.studs.enabled && s.studs.shape === 'modell' }],
    ['studs.modelRotY', 'Drehung Y', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: (s) => s.studs.enabled && s.studs.shape === 'modell' }],
    ['studs.modelRotZ', 'Drehung Z', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: (s) => s.studs.enabled && s.studs.shape === 'modell' }],
    ['studs.modelOffZ', 'Abstand zum Riemen', 'range', { min: -5, max: 10, step: 0.2, unit: 'mm', showIf: (s) => s.studs.enabled && s.studs.shape === 'modell' }],
  ] },
  { id: 'buckle', name: 'Schnalle', group: 'Beschläge', chip: 'buckle.finish', vis: 'buckle', fields: [
    ['buckle.type', 'Schnallentyp', 'select', { options: [['rahmen', 'Rahmen mit Dorn'], ['mittelsteg', 'Mittelsteg'], ['doppeldorn', 'Doppeldorn'], ['platte', 'Plattenschnalle'], ['automatik', 'Automatik (Klemme)'], ['ringe', 'D-Ringe'], ['modell', 'Eigenes 3D-Modell']] }],
    ['buckle.model', '3D-Modell', 'model', { slot: 'buckle', showIf: is('buckle.type', 'modell') }],
    ['buckle.modelMat', 'Oberfläche', 'select', { options: [['finish', 'Metall-Finish anwenden'], ['original', 'Originalmaterial des Modells']], k: 'buckle', showIf: is('buckle.type', 'modell') }],
    ['buckle.modelScale', 'Größe', 'range', { min: 0.2, max: 4, step: 0.01, unit: '×', showIf: is('buckle.type', 'modell'), hint: '1 = so hoch wie Riemen plus Rahmen' }],
    ['buckle.modelRotX', 'Drehung X', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: is('buckle.type', 'modell') }],
    ['buckle.modelRotY', 'Drehung Y', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: is('buckle.type', 'modell') }],
    ['buckle.modelRotZ', 'Drehung Z', 'range', { min: -180, max: 180, step: 1, unit: '°', showIf: is('buckle.type', 'modell') }],
    ['buckle.modelOffX', 'Versatz längs', 'range', { min: -60, max: 60, step: 0.5, unit: 'mm', showIf: is('buckle.type', 'modell') }],
    ['buckle.modelOffY', 'Versatz quer', 'range', { min: -40, max: 40, step: 0.5, unit: 'mm', showIf: is('buckle.type', 'modell') }],
    ['buckle.modelOffZ', 'Abstand zum Riemen', 'range', { min: -10, max: 20, step: 0.5, unit: 'mm', showIf: is('buckle.type', 'modell') }],
    ['buckle.form', 'Form', 'select', { options: [['rechteck', 'Rechteckig'], ['abgerundet', 'Abgerundet'], ['oval', 'Oval'], ['d', 'D-Form'], ['kreis', 'Rund']], showIf: (s) => !['automatik', 'modell'].includes(s.buckle.type) }],
    ['buckle.finish', 'Finish', 'select', { options: finishOpts, k: 'buckle' }],
    ['buckle.color', 'Eigene Metallfarbe', 'color', { k: 'buckle', showIf: is('buckle.finish', 'eigene') }],
    ['buckle.roughness', 'Rauheit', 'range', { min: 0, max: 1, step: 0.01, k: 'buckle', showIf: is('buckle.finish', 'eigene') }],
    ['buckle.metalness', 'Metallanteil', 'range', { min: 0, max: 1, step: 0.01, k: 'buckle', showIf: is('buckle.finish', 'eigene') }],
    ['buckle.length', 'Innenlänge', 'range', { min: 8, max: 60, step: 0.5, unit: 'mm', showIf: is('buckle.type', 'rahmen', 'mittelsteg', 'doppeldorn', 'ringe') }],
    ['buckle.bar', 'Stegstärke', 'range', { min: 1.5, max: 9, step: 0.1, unit: 'mm' }],
    ['buckle.depth', 'Materialstärke', 'range', { min: 1.5, max: 10, step: 0.1, unit: 'mm', showIf: (s) => s.buckle.type !== 'modell' }],
    ['buckle.clear', 'Spiel zum Riemen', 'range', { min: 0.5, max: 12, step: 0.5, unit: 'mm' }],
    ['buckle.cornerRadius', 'Eckenradius', 'range', { min: 0, max: 20, step: 0.5, unit: 'mm', showIf: (s) => s.buckle.type !== 'modell' && ['rechteck', 'abgerundet'].includes(s.buckle.form) }],
    ['buckle.prong', 'Dorn', 'toggle', { showIf: is('buckle.type', 'rahmen', 'mittelsteg', 'doppeldorn') }],
    ['buckle.prongThickness', 'Dornstärke', 'range', { min: 1.2, max: 5, step: 0.1, unit: 'mm', showIf: (s) => ['rahmen', 'mittelsteg', 'doppeldorn'].includes(s.buckle.type) && s.buckle.prong }],
    ['buckle.plateWidth', 'Plattenbreite', 'range', { min: 20, max: 110, step: 0.5, unit: 'mm', showIf: is('buckle.type', 'platte', 'automatik') }],
    ['buckle.plateHeight', 'Plattenhöhe', 'range', { min: 15, max: 90, step: 0.5, unit: 'mm', showIf: is('buckle.type', 'platte', 'automatik') }],
    ['buckle.plateText', 'Gravur / Monogramm', 'text', { k: 'buckle', showIf: is('buckle.type', 'platte', 'automatik'), max: 14 }],
    ['buckle.plateImage', 'Eigene Platten-Grafik', 'image', { k: 'buckle', showIf: is('buckle.type', 'platte', 'automatik') }],
    ['buckle.plateFont', 'Schrift', 'select', { options: fontOpts, dynamicFonts: true, k: 'buckle', showIf: is('buckle.type', 'platte', 'automatik') }],
    ['buckle.plateRelief', 'Relief', 'select', { options: [['erhaben', 'Erhaben'], ['graviert', 'Graviert']], k: 'buckle', showIf: is('buckle.type', 'platte', 'automatik') }],
    ['buckle.ornament', 'Ornamentrand', 'toggle', { k: 'buckle', showIf: is('buckle.type', 'platte', 'automatik') }],
    ['buckle.patina', 'Patina in Vertiefungen', 'range', { min: 0, max: 1, step: 0.01, k: 'buckle', showIf: is('buckle.type', 'platte', 'automatik') }],
  ] },
  { id: 'pattern', name: 'Muster', group: 'Oberfläche', chip: 'pattern.color2', fields: [
    ['pattern.type', 'Muster', 'select', { options: Object.entries(PATTERNS), k: 'tex' }],
    ['pattern.image', 'Bild hochladen', 'image', { k: 'tex', showIf: is('pattern.type', 'bild') }],
    ['pattern.imageMode', 'Bildmodus', 'select', { options: [['kacheln', 'Kacheln'], ['strecken', 'Auf ganze Länge strecken']], k: 'tex', showIf: is('pattern.type', 'bild') }],
    ['pattern.text', 'Monogramm-Text', 'text', { k: 'tex', showIf: is('pattern.type', 'monogramm'), max: 6 }],
    ['pattern.color2', 'Farbe 2', 'color', { k: 'tex', showIf: (s) => !['keins', 'bild'].includes(s.pattern.type) }],
    ['pattern.color3', 'Farbe 3', 'color', { k: 'tex', showIf: is('pattern.type', 'karo', 'camo', 'leopard') }],
    ['pattern.scale', 'Größe', 'range', { min: 2, max: 90, step: 0.5, unit: 'mm', k: 'tex', showIf: (s) => !['keins', 'uni', 'verlauf'].includes(s.pattern.type) }],
    ['pattern.angle', 'Winkel', 'range', { min: -90, max: 90, step: 1, unit: '°', k: 'tex', showIf: is('pattern.type', 'diagonal', 'monogramm', 'karo', 'punkte', 'camo', 'leopard', 'bild') }],
    ['pattern.opacity', 'Deckkraft', 'range', { min: 0, max: 1, step: 0.01, k: 'tex', showIf: (s) => s.pattern.type !== 'keins' }],
    ['pattern.emboss', 'Prägungstiefe', 'range', { min: 0, max: 1.5, step: 0.05, k: 'tex', showIf: (s) => s.pattern.type !== 'keins' }],
    ['pattern.area', 'Bereich', 'select', { options: [['voll', 'Ganze Breite'], ['mitte', 'Mittelband'], ['rand', 'Nur Randbänder']], k: 'tex', showIf: (s) => s.pattern.type !== 'keins' }],
    ['pattern.areaWidth', 'Bandbreite', 'range', { min: 5, max: 95, step: 1, unit: '%', k: 'tex', showIf: (s) => s.pattern.type !== 'keins' && s.pattern.area !== 'voll' }],
  ] },
  { id: 'text', name: 'Prägung & Text', group: 'Oberfläche', chip: 'text.color', fields: [
    ['text.enabled', 'Text anzeigen', 'toggle', { k: 'tex' }],
    ['text.value', 'Text', 'text', { k: 'tex', showIf: on('text.enabled'), max: 40 }],
    ['text.font', 'Schrift', 'select', { options: fontOpts, dynamicFonts: true, k: 'tex', showIf: on('text.enabled') }],
    ['text.mode', 'Veredelung', 'select', { options: [['gepraegt', 'Blindprägung (vertieft)'], ['hochgepraegt', 'Hochprägung'], ['gold', 'Heißfolie Gold'], ['silber', 'Heißfolie Silber'], ['druck', 'Druck']], k: 'tex', showIf: on('text.enabled') }],
    ['text.color', 'Druckfarbe', 'color', { k: 'tex', showIf: (s) => s.text.enabled && s.text.mode === 'druck' }],
    ['text.side', 'Seite', 'select', { options: [['aussen', 'Außenseite'], ['innen', 'Innenseite']], k: 'tex', showIf: on('text.enabled') }],
    ['text.size', 'Schriftgröße', 'range', { min: 2, max: 40, step: 0.5, unit: 'mm', k: 'tex', showIf: on('text.enabled') }],
    ['text.spacing', 'Laufweite', 'range', { min: 0, max: 6, step: 0.1, unit: 'mm', k: 'tex', showIf: on('text.enabled') }],
    ['text.position', 'Position ab Steg', 'range', { min: 0, max: 1500, step: 1, unit: 'mm', k: 'tex', showIf: on('text.enabled'), hint: 'Getragen liegt die Rückenmitte bei etwa der halben Gürtelgröße' }],
    ['text.offset', 'Versatz quer', 'range', { min: -25, max: 25, step: 0.5, unit: 'mm', k: 'tex', showIf: on('text.enabled') }],
  ] },
  { id: 'logo', name: 'Logo / Grafik', group: 'Oberfläche', chip: null, fields: [
    ['logo.image', 'Grafik hochladen', 'image', { k: 'tex' }],
    ['logo.mode', 'Veredelung', 'select', { options: [['druck', 'Druck (Originalfarben)'], ['gepraegt', 'Blindprägung'], ['hochgepraegt', 'Hochprägung'], ['gold', 'Heißfolie Gold'], ['silber', 'Heißfolie Silber']], k: 'tex', showIf: (s) => !!s.logo.image }],
    ['logo.side', 'Seite', 'select', { options: [['aussen', 'Außenseite'], ['innen', 'Innenseite']], k: 'tex', showIf: (s) => !!s.logo.image }],
    ['logo.size', 'Höhe', 'range', { min: 3, max: 60, step: 0.5, unit: 'mm', k: 'tex', showIf: (s) => !!s.logo.image }],
    ['logo.position', 'Position ab Steg', 'range', { min: 0, max: 1500, step: 1, unit: 'mm', k: 'tex', showIf: (s) => !!s.logo.image, hint: 'Getragen liegt die Rückenmitte bei etwa der halben Gürtelgröße' }],
    ['logo.rotation', 'Drehung', 'range', { min: -180, max: 180, step: 1, unit: '°', k: 'tex', showIf: (s) => !!s.logo.image }],
  ] },
  { id: 'scene', name: 'Szene & Licht', group: 'Szene', chip: null, fields: [
    ['reference.show', 'Referenzfoto anzeigen', 'toggle', { k: 'none', showIf: (s) => !!s.reference.image }],
    ['scene.view', 'Darstellung', 'select', { options: [['getragen', 'Getragen'], ['flach', 'Flach ausgelegt'], ['aufgerollt', 'Aufgerollt']] }],
    ['scene.torso', 'Avatar anzeigen', 'toggle', { k: 'scene', showIf: is('scene.view', 'getragen') }],
    ['scene.torsoStyle', 'Avatar-Kleidung', 'select', { options: [['jeans', 'Jeans & T-Shirt'], ['anzug', 'Anzughose & Hemd'], ['mannequin', 'Schneiderpuppe'], ['minimal', 'Neutral (grau)']], showIf: (s) => s.scene.view === 'getragen' && s.scene.torso }],
    ['scene.torsoShape', 'Silhouette', 'select', { options: [['neutral', 'Neutral'], ['maskulin', 'Maskulin'], ['feminin', 'Feminin']], showIf: (s) => s.scene.view === 'getragen' && s.scene.torso }],
    ['scene.dims', '3D-Maße einblenden', 'toggle'],
    ['scene.env', 'Lichtstimmung', 'select', { options: [['studio', 'Studio'], ['warm', 'Warm'], ['kuehl', 'Kühl'], ['abend', 'Abend'], ['tag', 'Tageslicht']], k: 'scene' }],
    ['scene.bg', 'Hintergrund oben', 'color', { k: 'scene' }],
    ['scene.bg2', 'Hintergrund unten', 'color', { k: 'scene' }],
    ['scene.bgImage', 'Eigenes Hintergrundbild', 'image', { k: 'scene' }],
    ['scene.exposure', 'Belichtung', 'range', { min: 0.3, max: 2, step: 0.01, k: 'scene' }],
    ['scene.shadows', 'Schatten', 'toggle', { k: 'scene' }],
    ['scene.grid', 'Raster', 'toggle', { k: 'scene' }],
    ['scene.wire', 'Drahtgitter', 'toggle', { k: 'scene' }],
    ['scene.autoRotate', 'Drehteller', 'toggle', { k: 'scene' }],
    ['scene.rotateSpeed', 'Drehgeschwindigkeit', 'range', { min: 0.1, max: 6, step: 0.1, k: 'scene', showIf: on('scene.autoRotate') }],
  ] },
];

export function fieldDef(path) {
  for (const p of PARTS) for (const f of p.fields) if (f[0] === path) return f;
  return null;
}
