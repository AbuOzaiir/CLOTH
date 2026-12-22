// Fertigungsunterlagen (Tech Pack), 1:1-Schablonen (PDF 1.4 Vektor) und Größentabellen (CSV/PDF).
// Reines, abhängigkeitsfreies ES-Modul (läuft im Browser und in Node.js ohne externe Bibliotheken).
// Alle Maße in Millimetern (1 mm = 72 / 25.4 pt = 2.8346456693 pt).

const PT_PER_MM = 72 / 25.4;
const A4_W = 297;
const A4_H = 210;
const KAPPA = 0.552284749831;

// ---------- Stammdaten & Anzeigenamen (synchron mit state.js / view2d.js) ----------
const FINISHES = {
  silber:       { name: 'Silber poliert',  c: '#d9dade' },
  chrom:        { name: 'Chrom',           c: '#f3f4f6' },
  gebuerstet:   { name: 'Stahl gebürstet', c: '#c3c6cb' },
  gold:         { name: 'Gold',            c: '#e3b65a' },
  rosegold:     { name: 'Roségold',        c: '#e6ad9b' },
  messing:      { name: 'Messing',         c: '#c9a253' },
  antikmessing: { name: 'Antik-Messing',   c: '#8c6e3e' },
  kupfer:       { name: 'Kupfer',          c: '#c77a50' },
  gunmetal:     { name: 'Gunmetal',        c: '#55585e' },
  schwarzmatt:  { name: 'Schwarz matt',    c: '#1d1d20' },
  eigene:       { name: 'Eigene Farbe',    c: null },
};

const MATERIALS = {
  glatt:      { name: 'Glattleder (Kalb)',  grain: 'Feinnarbung' },
  vollnarben: { name: 'Vollnarbenleder',    grain: 'Naturnarbung (Pebble)' },
  saffiano:   { name: 'Saffiano',           grain: 'Kreuzschraffur-Prägung' },
  wildleder:  { name: 'Wildleder',          grain: 'Velours / Rauleder' },
  nubuk:      { name: 'Nubuk',              grain: 'Feinschliff-Velours' },
  lack:       { name: 'Lackleder',          grain: 'Hochglanz-Lack' },
  kroko:      { name: 'Kroko-Prägung',      grain: 'Krokodil-Relief' },
  strauss:    { name: 'Straußenleder',      grain: 'Federkiel-Noppen' },
  schlange:   { name: 'Schlangen-Prägung',  grain: 'Schuppen-Relief' },
  canvas:     { name: 'Canvas',             grain: 'Leinwandbindung' },
  gurtband:   { name: 'Gurtband (Nylon)',   grain: 'Ripsgewebe' },
  denim:      { name: 'Denim',              grain: 'Köperbindung (Twill)' },
  kork:       { name: 'Kork',               grain: 'Naturkork-Struktur' },
  vegan:      { name: 'Veganes Leder (PU)', grain: 'Feinnarbung synthetisch' },
};

const PATTERNS = {
  keins: 'Kein Muster', uni: 'Einfarbig (Farbe 2)', streifen: 'Längsstreifen',
  diagonal: 'Diagonalstreifen', karo: 'Karo', punkte: 'Punkte', monogramm: 'Monogramm',
  zickzack: 'Zickzack', geflecht: 'Geflecht', korb: 'Korbprägung',
  perforation: 'Perforation', camo: 'Camouflage', leopard: 'Leopard',
  verlauf: 'Farbverlauf', bild: 'Eigenes Bild',
};

const TIP_NAMES = {
  rund: 'Rund', englisch: 'Englische Spitze', spitz: 'Spitz', gerade: 'Gerade', schraeg: 'Schräg',
};
const BUCKLE_NAMES = {
  rahmen: 'Rahmen mit Dorn', mittelsteg: 'Mittelsteg', doppeldorn: 'Doppeldorn',
  platte: 'Plattenschnalle', automatik: 'Automatik (Klemme)', ringe: 'D-Ringe', modell: 'Eigenes 3D-Modell',
};
const BUCKLE_FORMS = {
  rechteck: 'Rechteckig', abgerundet: 'Abgerundet', oval: 'Oval', d: 'D-Form', kreis: 'Rund',
};
const BACK_NAMES = {
  wildleder: 'Velours (Fleischseite)', glatt: 'Glattes Futterleder', gleich: 'Wie Außenseite',
};
const EDGE_NAMES = {
  lackiert: 'Lackiert (Kantenfarbe)', roh: 'Roh / naturbelassen', gleich: 'Wie Obermaterial',
};
const STITCH_LAYOUTS = {
  kante: 'Beide Kanten', doppelt: 'Doppelnaht', oben: 'Nur obere Kante', mitte: 'Mittelnaht',
};
const STITCH_STYLES = {
  gerade: 'Geradstich', sattel: 'Sattelstich (schräg)', zickzack: 'Zickzack',
};
const HOLE_SHAPES = {
  rund: 'Rund', oval: 'Oval', langloch: 'Langloch', raute: 'Raute',
};
const STUD_SHAPES = {
  kuppel: 'Kuppel', pyramide: 'Pyramide', kegel: 'Kegel', flach: 'Flachkopf',
  quadrat: 'Quadrat', stern: 'Stern', modell: 'Eigenes 3D-Modell',
};
const STUD_LAYOUTS = {
  mitte: 'Mittig (1 Reihe)', doppelt: 'Zwei Reihen', zickzack: 'Zickzack',
};
const TEXT_MODES = {
  gepraegt: 'Blindprägung', hochgepraegt: 'Hochprägung', gold: 'Heißfolie Gold',
  silber: 'Heißfolie Silber', druck: 'Farbdruck',
};

const DEFAULTS = {
  version: 1,
  name: 'Mein Gürtel',
  strap: { size: 950, width: 35, thickness: 3.6, tipBeyond: 150, tipShape: 'rund', tipLength: 35, cornerRadius: 4, flapLength: 55, attach: 'schrauben', crease: true, creaseDist: 2.5 },
  leather: { material: 'vollnarben', color: '#7a4426', roughness: 0.58, sheen: 0, clearcoat: 0.05, grainStrength: 1, grainScale: 16, variation: 0.25, wear: 0.1, backStyle: 'wildleder', backColor: '#b98a62' },
  edge: { style: 'lackiert', color: '#2b1810', radius: 0.8, gloss: 0.5 },
  stitch: { enabled: true, layout: 'kante', aroundTip: true, distance: 3, length: 3.6, thread: 0.7, color: '#e2d3b5', style: 'gerade', start: 6, groove: true },
  holes: { count: 5, spacing: 25, diameter: 4.5, shape: 'rund', rows: 1, rowGap: 14, eyelets: false, eyeletFinish: 'messing' },
  keepers: { count: 1, width: 12, style: 'leder', color: '#7a4426', finish: 'messing', offset: 14, spacing: 8, thickness: 1.6 },
  tipCap: { enabled: false, length: 20, finish: 'messing' },
  studs: { enabled: false, shape: 'kuppel', size: 6, spacing: 20, layout: 'mitte', rowGap: 14, start: 90, endMargin: 260, finish: 'messing' },
  buckle: { type: 'rahmen', form: 'abgerundet', finish: 'messing', color: '#c9a253', metalness: 1, roughness: 0.32, bar: 4, depth: 3.2, length: 24, clear: 1.5, cornerRadius: 4, prong: true, prongThickness: 2.6, plateWidth: 58, plateHeight: 44, plateText: 'GS', plateFont: 'Cinzel', plateRelief: 'erhaben', ornament: false, patina: 0.3, model: null, modelName: '', modelMat: 'finish', modelScale: 1, modelOffX: 0 },
  pattern: { type: 'keins', color2: '#c8a96a', color3: '#2b1d14', scale: 14, angle: 45, opacity: 1, area: 'voll', areaWidth: 50, emboss: 0, text: 'GS', image: null },
  text: { enabled: false, value: 'Handgefertigt', font: 'Cinzel', size: 6, position: 230, offset: 0, mode: 'gold', color: '#f2e6cf', side: 'aussen', spacing: 1 },
  logo: { image: null, position: 470, size: 16, mode: 'gepraegt', side: 'aussen', rotation: 0 },
  stamp: { enabled: true, text: '' },
  back: { mode: 'eigen', material: 'wildleder', color: '#b98a62', patternType: 'keins', patternColor2: '#7a4426', textEnabled: false, textValue: '', textFont: 'Cinzel', textMode: 'gepraegt', textSize: 5, textPosition: 300, logoImage: null, logoMode: 'gepraegt', logoSize: 14, logoPosition: 520 },
  colorways: [{ name: 'Colorway 1', values: null }],
  activeCw: 0,
};

// ---------- Allgemeine Helfer ----------
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const round1 = (x) => Math.round(x * 10) / 10;
const round2 = (x) => Math.round(x * 100) / 100;

function fmt(x, digits = 1) {
  if (x == null || !Number.isFinite(+x)) return '–';
  const f = 10 ** digits;
  const r = Math.round(+x * f) / f;
  if (digits === 0 || Math.abs(r - Math.round(r)) < 1e-6) return String(Math.round(r));
  return r.toFixed(digits).replace('.', ',');
}

function fmtExact1(x) {
  if (x == null || !Number.isFinite(+x)) return '–';
  return (Math.round(+x * 10) / 10).toFixed(1).replace('.', ',');
}

function formatDateDE(d) {
  if (typeof d === 'string' && d.trim()) return d.trim();
  const dt = d instanceof Date && !Number.isNaN(d.getTime()) ? d : new Date();
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function deepMerge(target, src) {
  if (!src || typeof src !== 'object') return target;
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if (!target[k] || typeof target[k] !== 'object' || Array.isArray(target[k])) target[k] = {};
      deepMerge(target[k], v);
    } else if (v !== undefined) {
      target[k] = Array.isArray(v) ? JSON.parse(JSON.stringify(v)) : v;
    }
  }
  return target;
}

function normalizeState(st) {
  const out = JSON.parse(JSON.stringify(DEFAULTS));
  deepMerge(out, st || {});
  if (!Array.isArray(out.colorways) || !out.colorways.length) {
    out.colorways = [{ name: 'Colorway 1', values: null }];
  }
  out.activeCw = clamp(out.activeCw | 0, 0, out.colorways.length - 1);
  return out;
}

function finishInfo(finishKey, fallbackHex = '#c9a253') {
  const f = FINISHES[finishKey];
  if (!f || finishKey === 'eigene') {
    return { name: f ? f.name : (finishKey || 'Metall'), hex: (fallbackHex || '#c9a253').toUpperCase() };
  }
  return { name: f.name, hex: f.c.toUpperCase() };
}

function customModelLabel(part) {
  if (!part || typeof part !== 'object') return '';
  if (part.modelName && String(part.modelName).trim()) return String(part.modelName).trim();
  if (part.model && String(part.model).trim()) {
    return String(part.model).trim().replace(/^(lib|asset|idb):/, '');
  }
  return '';
}

function hexToRgb01(hex, fallback = [0.1, 0.1, 0.12]) {
  if (typeof hex !== 'string') return fallback;
  const s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return [
      parseInt(s[0] + s[0], 16) / 255,
      parseInt(s[1] + s[1], 16) / 255,
      parseInt(s[2] + s[2], 16) / 255,
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(s)) {
    return [
      parseInt(s.slice(0, 2), 16) / 255,
      parseInt(s.slice(2, 4), 16) / 255,
      parseInt(s.slice(4, 6), 16) / 255,
    ];
  }
  return fallback;
}

function mixHexWithWhite(hex, amount = 0.14) {
  const [r, g, b] = hexToRgb01(hex, [0.5, 0.35, 0.2]);
  const mix = (c) => Math.round(clamp((1 - amount) * 0.97 + amount * c, 0, 1) * 255);
  const h = (n) => n.toString(16).padStart(2, '0');
  return `#${h(mix(r))}${h(mix(g))}${h(mix(b))}`;
}

function ensureContrastColor(hex, fallback = '#7a5218') {
  const [r, g, b] = hexToRgb01(hex, [0.5, 0.35, 0.1]);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  if (lum > 0.82) return '#6e5c3e';
  return hex || fallback;
}

// ---------- Geometrie-Layout & Pfade (exakt synchron mit belt.js) ----------
function profileFn(st, W, L) {
  const h = W / 2;
  const shape = st.strap.tipShape;
  const tl = clamp(+st.strap.tipLength || 35, 2, L * 0.4);
  const rc = clamp(+st.strap.cornerRadius || 0, 0, h);
  const fn = (s) => {
    if (s <= 0) return [-h, h];
    switch (shape) {
      case 'rund': {
        const s0 = L - h;
        if (s <= s0) return [-h, h];
        const x = Math.min(1, (s - s0) / Math.max(1e-6, h));
        const q = h * Math.sqrt(Math.max(0, 1 - x * x));
        return [-q, q];
      }
      case 'spitz': {
        const s0 = L - tl;
        if (s <= s0) return [-h, h];
        const x = Math.min(1, (s - s0) / tl);
        const q = h * (1 - x);
        return [-q, q];
      }
      case 'englisch': {
        const s0 = L - tl;
        if (s <= s0) return [-h, h];
        const x = Math.min(1, (s - s0) / tl);
        const q = h * (1 - x * x);
        return [-q, q];
      }
      case 'schraeg': {
        const s0 = L - tl;
        if (s <= s0) return [-h, h];
        const x = Math.min(1, (s - s0) / tl);
        return [-h + 2 * h * x * 0.999, h];
      }
      default: {
        if (rc <= 0.01) return [-h, h];
        const s0 = L - rc;
        if (s <= s0) return [-h, h];
        const dx = Math.min(rc, s - s0);
        const q = h - rc + Math.sqrt(Math.max(0, rc * rc - dx * dx));
        return [-q, q];
      }
    }
  };
  const tipLen = shape === 'rund' ? h : shape === 'gerade' ? rc : tl;
  return { fn, tipStart: L - tipLen };
}

function computeLayout2D(st) {
  const t = +st.strap.thickness || 3.6;
  const W = +st.strap.width || 35;
  const h = W / 2;
  const b = st.buckle;
  const bar = +b.bar || 4;
  const dz = +b.depth || 3.2;
  const r = (Math.max(bar, Math.min(dz, bar * 1.4)) + t) / 2 + 0.25;
  const F = +st.strap.flapLength || 55;
  const foldLen = Math.PI * r;
  const S0 = F + foldLen;
  const sC = +st.strap.size || 950;
  const L = sC + (+st.strap.tipBeyond || 150);
  const Ltot = S0 + L;
  const { fn: prof, tipStart } = profileFn(st, W, L);
  const holeD = +st.holes.diameter || 4.5;
  const holes = [];
  const n = st.holes.count | 0;
  const rows = +st.holes.rows === 2 ? [-st.holes.rowGap / 2, st.holes.rowGap / 2] : [0];
  for (let k = 0; k < n; k++) {
    const s = sC + (k - (n - 1) / 2) * st.holes.spacing;
    if (s > F + 5 && s < tipStart - holeD) {
      for (const w of rows) {
        if (Math.abs(w) + holeD / 2 < h - 1) holes.push({ s, w, col: k });
      }
    }
  }
  const Li = +b.length || 24;
  const Hi = W + 2 * (+b.clear || 1.5);
  const pr = (+b.prongThickness || 2.6) / 2;
  const type = b.type;
  const frameLike = type === 'rahmen' || type === 'doppeldorn' || type === 'ringe';
  let innerRight = bar / 2 + Li;
  if (b.form === 'kreis' && frameLike) innerRight = bar / 2 + Math.max(Li, Hi);
  const xFar = innerRight + bar / 2;
  let plateX1 = 0;
  if (type === 'modell') {
    const wm = (+b.plateWidth || (Hi + 2 * bar)) * (+b.modelScale || 1);
    plateX1 = Math.max(14, wm * 0.75 + (+b.modelOffX || 0));
  } else if (!frameLike && type !== 'mittelsteg') {
    plateX1 = (+b.plateWidth || 58) * 0.75;
  }
  const buckleExtent = frameLike || type === 'mittelsteg' ? xFar + bar : plateX1;
  const hasProng = (type === 'rahmen' || type === 'mittelsteg' || type === 'doppeldorn') && !!b.prong;
  const prongSlotWidth = hasProng ? round1((+b.prongThickness || 2.6) + 1.5) : 0;
  return {
    t, W, h, r, F, foldLen, S0, L, Ltot, sC, prof, tipStart,
    holes, holeD, bar, dz, Li, Hi, pr, xFar, innerRight, buckleExtent,
    type, frameLike, hasProng, prongSlotWidth,
  };
}

function computeStitchPaths2D(st, lay) {
  const S = st.stitch;
  const paths = [];
  if (!S || !S.enabled) return paths;
  const prof = (s) => lay.prof(s);
  const start = Math.max(0.5, +S.start || 0);
  const end = lay.L;
  const dist = +S.distance || 3;
  const thr = +S.thread || 0.7;
  const rowsD = S.layout === 'doppelt' ? [dist, dist + Math.max(2.2, thr * 3.4)] : [dist];
  const offsetPath = (pts, d) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const c = pts[Math.min(pts.length - 1, i + 1)];
      let ts = c[0] - a[0], tw = c[1] - a[1];
      const l = Math.hypot(ts, tw) || 1;
      ts /= l; tw /= l;
      out.push([pts[i][0] - tw * d, pts[i][1] + ts * d]);
    }
    return out.filter(([s, w]) => {
      const [lo, hi] = prof(s);
      return s < lay.L - d * 0.55 && w > lo + d * 0.5 && w < hi - d * 0.5;
    });
  };
  const sampleEdge = (which) => {
    const pts = [];
    const tipS = Math.max(start, lay.tipStart - 4);
    for (let s = start; s < tipS; s += 4) pts.push([s, prof(s)[which]]);
    for (let s = tipS; s <= end; s += 0.35) pts.push([s, prof(s)[which]]);
    return pts;
  };
  if (S.layout === 'mitte') {
    const e = lay.tipStart - dist - 4;
    if (e > start) paths.push([[start, 0], [e, 0]]);
  } else {
    for (const d of rowsD) {
      if (S.layout !== 'oben' && S.aroundTip) {
        const lo = sampleEdge(0);
        const hi = sampleEdge(1).reverse();
        const op = offsetPath(lo.concat(hi), d);
        if (op.length > 1) paths.push(op);
      } else {
        const e = lay.tipStart - d - 2;
        if (e > start) {
          paths.push([[start, -lay.h + d], [e, -lay.h + d]]);
          if (S.layout !== 'oben') paths.push([[start, lay.h - d], [e, lay.h - d]]);
        }
      }
    }
  }
  if (st.strap.attach === 'naht' && lay.F > 10) {
    paths.push([[lay.F - 7, -lay.h + dist], [lay.F - 7, lay.h - dist]]);
  }
  return paths;
}

// Exakte Nieten-Platzierung identisch zu belt.js (Zeilen 550–558).
export function computeStudPositions(st, lay) {
  const S = st && st.strap && st.studs ? st : normalizeState(st);
  const L = lay || computeLayout2D(S);
  const SD = S.studs;
  if (!SD || !SD.enabled) return [];
  const r = (+SD.size || 6) / 2;
  const step = Math.max(0.5, +SD.spacing || 20);
  const end = L.L - (+SD.endMargin || 0);
  const pos = [];
  let k = 0;
  for (let s = Math.max(L.F + 4, +SD.start || 0); s <= end + 1e-6; s += step, k++) {
    const ws = SD.layout === 'doppelt'
      ? [-SD.rowGap / 2, SD.rowGap / 2]
      : SD.layout === 'zickzack'
        ? [k % 2 ? SD.rowGap / 2 : -SD.rowGap / 2]
        : [0];
    for (const w of ws) {
      const [lo, hi] = L.prof(s);
      if (w - r < lo + 0.5 || w + r > hi - 0.5) continue;
      if (L.holes.some((h) => Math.hypot(h.s - s, h.w - w) < r + L.holeD)) continue;
      pos.push([s, w]);
    }
  }
  return pos;
}

export function computeStudCount(st, lay) {
  return computeStudPositions(st, lay).length;
}

// Kontur eines Riemenabschnitts [s0, s1] als geschlossenes Polygon (im Uhrzeigersinn in Top-Down-Koordinaten)
function buildStrapPolygon(lay, s0, s1, stepStraight = 4, stepTip = 0.4) {
  const xs = [s0];
  const tipZone = Math.max(s0, lay.tipStart - 3);
  for (let s = s0 + stepStraight; s < Math.min(s1, tipZone); s += stepStraight) xs.push(s);
  if (tipZone > s0 && tipZone < s1) xs.push(tipZone);
  for (let s = Math.max(s0, tipZone) + stepTip; s < s1 - 0.05; s += stepTip) xs.push(s);
  if (s1 > s0) xs.push(s1);

  const raw = [];
  for (let i = 0; i < xs.length; i++) raw.push([xs[i], lay.prof(xs[i])[0]]);
  for (let i = xs.length - 1; i >= 0; i--) raw.push([xs[i], lay.prof(xs[i])[1]]);

  const pts = [];
  for (const p of raw) {
    if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 0.04) {
      pts.push(p);
    }
  }
  if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) <= 0.04) {
    pts.pop();
  }
  return pts;
}

// Außenversatz eines geschlossenen CW-Polygons um dist mm (mit sauberer Eckenrundung an scharfen Spitzen)
function offsetClosedPolygonOutward(pts, dist) {
  if (!pts || pts.length < 3 || dist <= 0) return pts || [];
  const n = pts.length;
  // In Top-Down-Koordinaten (x rechts, y unten) zeigt für ein CW-Polygon (oben links->rechts, unten rechts->links)
  // die Außennormale einer Kante (dx, dy) nach (dy / len, -dx / len).
  const normals = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    normals.push([dy / l, -dx / l]);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const nPrev = normals[(i - 1 + n) % n];
    const nNext = normals[i];
    const p = pts[i];
    const dot = clamp(nPrev[0] * nNext[0] + nPrev[1] * nNext[1], -1, 1);
    const cross = nPrev[0] * nNext[1] - nPrev[1] * nNext[0];
    const ang = Math.acos(dot);
    if (cross > 0 && ang > 0.45) {
      // Konvexe Ecke > ~26°: kurzer Kreisbogen für gleichmäßige Naht-/Zuschnittzugabe
      const steps = Math.max(2, Math.ceil(ang / 0.4));
      const a0 = Math.atan2(nPrev[1], nPrev[0]);
      let a1 = Math.atan2(nNext[1], nNext[0]);
      while (a1 < a0) a1 += Math.PI * 2;
      for (let k = 0; k <= steps; k++) {
        const a = a0 + ((a1 - a0) * k) / steps;
        out.push([p[0] + Math.cos(a) * dist, p[1] + Math.sin(a) * dist]);
      }
    } else {
      let mx = nPrev[0] + nNext[0], my = nPrev[1] + nNext[1];
      const ml = Math.hypot(mx, my);
      if (ml < 1e-4) {
        out.push([p[0] + nNext[0] * dist, p[1] + nNext[1] * dist]);
      } else {
        mx /= ml; my /= ml;
        const miter = clamp(1 / Math.max(0.35, mx * nNext[0] + my * nNext[1]), 0.7, 1.45);
        out.push([p[0] + mx * dist * miter, p[1] + my * dist * miter]);
      }
    }
  }
  return out;
}

// ---------- WinAnsiEncoding & Helvetica-Metriken für PDF 1.4 ----------
const UNICODE_TO_WINANSI = new Map([
  [0x20AC, 0x80], // €
  [0x201A, 0x82], // ‚
  [0x0192, 0x83], // ƒ
  [0x201E, 0x84], // „
  [0x2026, 0x85], // …
  [0x2020, 0x86], // †
  [0x2021, 0x87], // ‡
  [0x02C6, 0x88], // ˆ
  [0x2030, 0x89], // ‰
  [0x0160, 0x8A], // Š
  [0x2039, 0x8B], // ‹
  [0x0152, 0x8C], // Œ
  [0x017D, 0x8E], // Ž
  [0x2018, 0x91], // ‘
  [0x2019, 0x92], // ’
  [0x201C, 0x93], // “
  [0x201D, 0x94], // ”
  [0x2022, 0x95], // •
  [0x2013, 0x96], // – (Gedankenstrich / En-Dash)
  [0x2014, 0x97], // — (Em-Dash)
  [0x02DC, 0x98], // ˜
  [0x2122, 0x99], // ™
  [0x0161, 0x9A], // š
  [0x203A, 0x9B], // ›
  [0x0153, 0x9C], // œ
  [0x017E, 0x9E], // ž
  [0x0178, 0x9F], // Ÿ
  [0x2212, 0x96], // − (Minus) -> –
  [0x2300, 0xD8], // ⌀ -> Ø
]);

const UNICODE_ASCII_FALLBACK = {
  '\u2192': '->',
  '\u2190': '<-',
  '\u2194': '<->',
  '\u2264': '<=',
  '\u2265': '>=',
  '\u2248': '~',
  '\u2713': 'Ja',
  '\u2714': 'Ja',
  '\u2715': 'x',
};

function sanitizeForWinAnsi(str) {
  let s = String(str ?? '').replace(/\r\n?/g, '\n');
  for (const [k, v] of Object.entries(UNICODE_ASCII_FALLBACK)) {
    if (s.includes(k)) s = s.split(k).join(v);
  }
  return s;
}

// Kodiert einen String als PDF-Literal (...) mit 3-stelligen Oktal-Escapes \NNN für Bytes 128..255 in WinAnsiEncoding.
function pdfWinAnsiLiteral(str) {
  const s = sanitizeForWinAnsi(str);
  let out = '(';
  for (let i = 0; i < s.length; i++) {
    const cp = s.codePointAt(i);
    if (cp > 0xFFFF) i++;
    if (cp === 0x5C) { out += '\\\\'; continue; }
    if (cp === 0x28) { out += '\\('; continue; }
    if (cp === 0x29) { out += '\\)'; continue; }
    if (cp === 0x0A) { out += '\\n'; continue; }
    if (cp === 0x09) { out += ' '; continue; }
    if (cp >= 0x20 && cp <= 0x7E) {
      out += String.fromCharCode(cp);
      continue;
    }
    let byte = UNICODE_TO_WINANSI.get(cp);
    if (byte === undefined && cp >= 0xA0 && cp <= 0xFF) byte = cp;
    if (byte !== undefined) {
      out += '\\' + byte.toString(8).padStart(3, '0');
    } else {
      out += '?';
    }
  }
  out += ')';
  return out;
}

// Kompakte Adobe-AFM-Zeichenbreiten (in 1/1000 em) für Helvetica & Helvetica-Bold
const HELV_W_REG = {
  ' ': 278, '!': 278, '"': 355, '#': 556, '$': 556, '%': 889, '&': 667, "'": 191,
  '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
  ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556, '@': 1015,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500,
  K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611,
  U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  '[': 278, '\\': 278, ']': 278, '_': 556,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222,
  k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278,
  u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  'Ä': 667, 'Ö': 778, 'Ü': 722, 'ß': 611, 'ä': 556, 'ö': 556, 'ü': 556, 'é': 556,
  'Ø': 778, 'ø': 611, '·': 278, '•': 350, '×': 584, '±': 584, '°': 400, '–': 556,
  '—': 1000, '€': 556, '…': 1000, '„': 333, '“': 333, '”': 333,
};
const HELV_W_BOLD = {
  ...HELV_W_REG,
  '!': 333, '"': 474, '&': 722, "'": 238, ':': 333, ';': 333, '?': 611,
  A: 722, B: 722, J: 556, K: 722, L: 611,
  b: 611, c: 556, d: 611, f: 333, g: 611, h: 611, i: 278, j: 278, k: 556, l: 278,
  m: 889, n: 611, o: 611, p: 611, q: 611, r: 389, s: 556, t: 333, u: 611, v: 556,
  w: 778, x: 556, y: 556,
  'Ä': 722, 'ö': 611, 'ü': 611,
};

function measureTextMm(str, sizePt, bold = false) {
  const s = sanitizeForWinAnsi(str);
  const tbl = bold ? HELV_W_BOLD : HELV_W_REG;
  let units = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch >= '0' && ch <= '9') units += 556;
    else units += tbl[ch] ?? 556;
  }
  return ((units / 1000) * sizePt) / PT_PER_MM;
}

function fitTextToWidth(str, maxWidthMm, sizePt, bold = false) {
  const s = sanitizeForWinAnsi(str);
  if (!maxWidthMm || measureTextMm(s, sizePt, bold) <= maxWidthMm) return s;
  const ell = '…';
  const ellW = measureTextMm(ell, sizePt, bold);
  let lo = 0, hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (measureTextMm(s.slice(0, mid), sizePt, bold) + ellW <= maxWidthMm) lo = mid;
    else hi = mid - 1;
  }
  return s.slice(0, Math.max(1, lo)).trimEnd() + ell;
}

function wrapTextToLines(str, maxWidthMm, sizePt, maxLines = 4, bold = false) {
  const paragraphs = sanitizeForWinAnsi(str).split('\n').map((p) => p.trim()).filter(Boolean);
  if (!paragraphs.length) return [];
  const lines = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let cur = '';
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (!cur || measureTextMm(cand, sizePt, bold) <= maxWidthMm) {
        cur = cand;
      } else {
        lines.push(cur);
        cur = w;
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length >= maxLines) {
      lines[maxLines - 1] = fitTextToWidth(lines[maxLines - 1] + (cur ? ' ' + cur : ''), maxWidthMm, sizePt, bold);
      return lines;
    }
    if (cur) lines.push(fitTextToWidth(cur, maxWidthMm, sizePt, bold));
    if (lines.length >= maxLines) return lines.slice(0, maxLines);
  }
  return lines;
}

// ---------- PDF 1.4 Vektor-Seitenklasse (Top-Down-Millimeter -> exakte PDF-Punkte) ----------
const n4 = (v) => {
  const r = Math.round(v * 10000) / 10000;
  return Object.is(r, -0) ? '0' : String(r);
};
const px = (xMm) => xMm * PT_PER_MM;
const py = (yMm) => (A4_H - yMm) * PT_PER_MM;

class PdfPage {
  constructor() {
    this.ops = [];
    this.images = [];
    this.push('1 J 1 j'); // Runde Linienenden & Linienverbindungen als Standard
  }
  drawJpeg(imgObj, x, yTop, wMm, hMm) {
    if (!imgObj || !imgObj.bytes || !imgObj.width || !imgObj.height) return;
    const idx = this.images.length + 1;
    this.images.push(imgObj);
    const name = `/Im${idx}`;
    this.push(`q ${n4(wMm * PT_PER_MM)} 0 0 ${n4(hMm * PT_PER_MM)} ${n4(px(x))} ${n4(py(yTop + hMm))} cm ${name} Do Q`);
  }
  push(cmd) { this.ops.push(cmd); }
  save() { this.push('q'); }
  restore() { this.push('Q'); }

  setStrokeColor(hex) {
    const [r, g, b] = hexToRgb01(hex, [0.07, 0.08, 0.1]);
    this.push(`${n4(r)} ${n4(g)} ${n4(b)} RG`);
  }
  setFillColor(hex) {
    const [r, g, b] = hexToRgb01(hex, [0.07, 0.08, 0.1]);
    this.push(`${n4(r)} ${n4(g)} ${n4(b)} rg`);
  }
  setLineWidth(wMm) {
    this.push(`${n4(Math.max(0.02, wMm) * PT_PER_MM)} w`);
  }
  setDash(arrMm = [], phaseMm = 0) {
    if (!arrMm || !arrMm.length) {
      this.push('[] 0 d');
    } else {
      this.push(`[${arrMm.map((v) => n4(v * PT_PER_MM)).join(' ')}] ${n4(phaseMm * PT_PER_MM)} d`);
    }
  }
  clipRect(x, y, w, h) {
    this.push(`${n4(px(x))} ${n4(py(y + h))} ${n4(w * PT_PER_MM)} ${n4(h * PT_PER_MM)} re W n`);
  }
  line(x1, y1, x2, y2) {
    this.push(`${n4(px(x1))} ${n4(py(y1))} m ${n4(px(x2))} ${n4(py(y2))} l S`);
  }
  polyline(pts, close = false, mode = 'S') {
    if (!pts || pts.length < 2) return;
    const segs = [`${n4(px(pts[0][0]))} ${n4(py(pts[0][1]))} m`];
    for (let i = 1; i < pts.length; i++) {
      segs.push(`${n4(px(pts[i][0]))} ${n4(py(pts[i][1]))} l`);
    }
    if (close) segs.push('h');
    segs.push(mode);
    this.push(segs.join(' '));
  }
  rect(x, y, w, h, mode = 'S') {
    this.push(`${n4(px(x))} ${n4(py(y + h))} ${n4(w * PT_PER_MM)} ${n4(h * PT_PER_MM)} re ${mode}`);
  }
  roundRect(x, y, w, h, r, mode = 'S') {
    const rr = Math.max(0, Math.min(r, w / 2, h / 2));
    if (rr < 0.05) { this.rect(x, y, w, h, mode); return; }
    const k = rr * KAPPA;
    const x0 = x, y0 = y, x1 = x + w, y1 = y + h;
    const p = [
      `${n4(px(x0 + rr))} ${n4(py(y0))} m`,
      `${n4(px(x1 - rr))} ${n4(py(y0))} l`,
      `${n4(px(x1 - rr + k))} ${n4(py(y0))} ${n4(px(x1))} ${n4(py(y0 + rr - k))} ${n4(px(x1))} ${n4(py(y0 + rr))} c`,
      `${n4(px(x1))} ${n4(py(y1 - rr))} l`,
      `${n4(px(x1))} ${n4(py(y1 - rr + k))} ${n4(px(x1 - rr + k))} ${n4(py(y1))} ${n4(px(x1 - rr))} ${n4(py(y1))} c`,
      `${n4(px(x0 + rr))} ${n4(py(y1))} l`,
      `${n4(px(x0 + rr - k))} ${n4(py(y1))} ${n4(px(x0))} ${n4(py(y1 - rr + k))} ${n4(px(x0))} ${n4(py(y1 - rr))} c`,
      `${n4(px(x0))} ${n4(py(y0 + rr))} l`,
      `${n4(px(x0))} ${n4(py(y0 + rr - k))} ${n4(px(x0 + rr - k))} ${n4(py(y0))} ${n4(px(x0 + rr))} ${n4(py(y0))} c`,
      'h', mode,
    ];
    this.push(p.join(' '));
  }
  ellipse(cx, cy, rx, ry, mode = 'S') {
    const kx = rx * KAPPA, ky = ry * KAPPA;
    const p = [
      `${n4(px(cx + rx))} ${n4(py(cy))} m`,
      `${n4(px(cx + rx))} ${n4(py(cy + ky))} ${n4(px(cx + kx))} ${n4(py(cy + ry))} ${n4(px(cx))} ${n4(py(cy + ry))} c`,
      `${n4(px(cx - kx))} ${n4(py(cy + ry))} ${n4(px(cx - rx))} ${n4(py(cy + ky))} ${n4(px(cx - rx))} ${n4(py(cy))} c`,
      `${n4(px(cx - rx))} ${n4(py(cy - ky))} ${n4(px(cx - kx))} ${n4(py(cy - ry))} ${n4(px(cx))} ${n4(py(cy - ry))} c`,
      `${n4(px(cx + kx))} ${n4(py(cy - ry))} ${n4(px(cx + rx))} ${n4(py(cy - ky))} ${n4(px(cx + rx))} ${n4(py(cy))} c`,
      'h', mode,
    ];
    this.push(p.join(' '));
  }
  circle(cx, cy, r, mode = 'S') {
    this.ellipse(cx, cy, r, r, mode);
  }
  // Langloch / Dornschlitz (Stadionform mit Gesamtlänge totalW und Gesamthöhe totalH)
  stadium(cx, cy, totalW, totalH, mode = 'S') {
    const r = totalH / 2;
    const halfStraight = Math.max(0, totalW / 2 - r);
    if (halfStraight < 0.02) { this.circle(cx, cy, r, mode); return; }
    const k = r * KAPPA;
    const xL = cx - halfStraight, xR = cx + halfStraight;
    const p = [
      `${n4(px(xL))} ${n4(py(cy - r))} m`,
      `${n4(px(xR))} ${n4(py(cy - r))} l`,
      `${n4(px(xR + k))} ${n4(py(cy - r))} ${n4(px(xR + r))} ${n4(py(cy - k))} ${n4(px(xR + r))} ${n4(py(cy))} c`,
      `${n4(px(xR + r))} ${n4(py(cy + k))} ${n4(px(xR + k))} ${n4(py(cy + r))} ${n4(px(xR))} ${n4(py(cy + r))} c`,
      `${n4(px(xL))} ${n4(py(cy + r))} l`,
      `${n4(px(xL - k))} ${n4(py(cy + r))} ${n4(px(xL - r))} ${n4(py(cy + k))} ${n4(px(xL - r))} ${n4(py(cy))} c`,
      `${n4(px(xL - r))} ${n4(py(cy - k))} ${n4(px(xL - k))} ${n4(py(cy - r))} ${n4(px(xL))} ${n4(py(cy - r))} c`,
      'h', mode,
    ];
    this.push(p.join(' '));
  }
  diamond(cx, cy, rx, ry, mode = 'S') {
    this.polyline([[cx - rx, cy], [cx, cy - ry], [cx + rx, cy], [cx, cy + ry]], true, mode);
  }
  text(str, x, yBaseline, sizePt = 7.5, opts = {}) {
    if (str == null || str === '') return;
    const bold = !!opts.bold;
    const font = bold ? '/F2' : '/F1';
    let s = String(str);
    if (opts.maxWidthMm) s = fitTextToWidth(s, opts.maxWidthMm, sizePt, bold);
    const wMm = measureTextMm(s, sizePt, bold);
    const align = opts.align || 'left';
    let tx = x;
    if (align === 'center') tx -= wMm / 2;
    else if (align === 'right') tx -= wMm;

    this.save();
    if (opts.color) this.setFillColor(opts.color);
    const lit = pdfWinAnsiLiteral(s);
    if (opts.angleDeg) {
      const rad = (opts.angleDeg * Math.PI) / 180;
      const c = Math.cos(rad), sn = Math.sin(rad);
      // Bei gedrehtem Text um (x, yBaseline) zentrieren falls align === 'center'
      const off = align === 'center' ? -wMm / 2 : align === 'right' ? -wMm : 0;
      const rx = x + off * Math.cos(-rad);
      const ry = yBaseline + off * Math.sin(-rad);
      this.push(`BT ${font} ${n4(sizePt)} Tf ${n4(c)} ${n4(sn)} ${n4(-sn)} ${n4(c)} ${n4(px(rx))} ${n4(py(ry))} Tm ${lit} Tj ET`);
    } else {
      this.push(`BT ${font} ${n4(sizePt)} Tf 1 0 0 1 ${n4(px(tx))} ${n4(py(yBaseline))} Tm ${lit} Tj ET`);
    }
    this.restore();
  }
  swatch(x, yTop, sizeMm, hexColor) {
    this.save();
    this.setFillColor(hexColor || '#cccccc');
    this.setStrokeColor('#454c59');
    this.setLineWidth(0.18);
    this.setDash([]);
    this.roundRect(x, yTop, sizeMm, sizeMm, 0.55, 'B');
    this.restore();
  }
  crosshair(cx, cy, armMm = 2.2, color = '#1f5fd6', lw = 0.16) {
    this.save();
    this.setStrokeColor(color);
    this.setLineWidth(lw);
    this.setDash([]);
    this.line(cx - armMm, cy, cx + armMm, cy);
    this.line(cx, cy - armMm, cx, cy + armMm);
    this.restore();
  }
  passmark(cx, cy, label = 'Passmarke A', side = 'left') {
    this.save();
    this.setStrokeColor('#111318');
    this.setFillColor('#ffffff');
    this.setLineWidth(0.22);
    this.setDash([]);
    this.circle(cx, cy, 2.0, 'B');
    this.circle(cx, cy, 0.8, 'S');
    this.line(cx - 3.1, cy, cx + 3.1, cy);
    this.line(cx, cy - 3.1, cx, cy + 3.1);
    if (side === 'above') {
      this.text(label, cx, cy - 3.6, 5.6, { bold: true, align: 'center', color: '#111318' });
    } else if (side === 'right') {
      this.text(label, cx + 3.8, cy + 0.7, 5.6, { bold: true, align: 'left', color: '#111318' });
    } else {
      this.text(label, cx - 3.8, cy + 0.7, 5.6, { bold: true, align: 'right', color: '#111318' });
    }
    this.restore();
  }
  breakLineV(x, yTop, yBot) {
    const ym = (yTop + yBot) / 2;
    const amp = 1.4;
    const dz = Math.min(2.4, (yBot - yTop) * 0.16);
    const pts = [
      [x, yTop - 1.5],
      [x, ym - dz],
      [x - amp, ym - dz * 0.35],
      [x + amp, ym + dz * 0.35],
      [x, ym + dz],
      [x, yBot + 1.5],
    ];
    this.save();
    this.setStrokeColor('#5c6470');
    this.setLineWidth(0.22);
    this.setDash([1.6, 0.9]);
    this.polyline(pts, false, 'S');
    this.restore();
  }
  // Horizontale technische Maßkette (alle Koordinaten in Seiten-mm)
  dimH(x1, x2, yDim, label, refY1 = yDim, refY2 = refY1, opts = {}) {
    const xa = Math.min(x1, x2), xb = Math.max(x1, x2);
    const span = xb - xa;
    if (span < 0.2) return;
    const col = opts.color || '#394150';
    const textCol = opts.textColor || '#111318';
    const fs = opts.fontSize || 5.8;
    const bold = !!opts.bold;
    this.save();
    this.setStrokeColor(col);
    this.setFillColor(col);
    this.setDash([]);
    this.setLineWidth(0.14);
    const extA = yDim < refY1 ? yDim - 1.0 : yDim + 1.0;
    const extB = yDim < refY2 ? yDim - 1.0 : yDim + 1.0;
    this.line(xa, refY1, xa, extA);
    this.line(xb, refY2, xb, extB);

    this.setLineWidth(0.20);
    const aw = 1.55, ah = 0.48;
    if (span >= 5.2) {
      this.line(xa, yDim, xb, yDim);
      this.polyline([[xa, yDim], [xa + aw, yDim - ah], [xa + aw, yDim + ah]], true, 'f');
      this.polyline([[xb, yDim], [xb - aw, yDim - ah], [xb - aw, yDim + ah]], true, 'f');
    } else {
      this.line(xa - 2.6, yDim, xb + 2.6, yDim);
      this.polyline([[xa, yDim], [xa - aw, yDim - ah], [xa - aw, yDim + ah]], true, 'f');
      this.polyline([[xb, yDim], [xb + aw, yDim - ah], [xb + aw, yDim + ah]], true, 'f');
    }

    if (label) {
      const tw = measureTextMm(label, fs, bold);
      const th = (fs / PT_PER_MM) * 1.05;
      const cx = opts.labelX ?? (xa + xb) / 2;
      const ly = opts.belowLine ? yDim + th + 0.9 : yDim - 0.65;
      this.setFillColor(opts.haloColor || '#ffffff');
      this.rect(cx - tw / 2 - 0.7, ly - th + 0.25, tw + 1.4, th + 0.35, 'f');
      this.text(label, cx, ly, fs, { align: 'center', color: textCol, bold });
    }
    this.restore();
  }
  // Vertikale technische Maßkette
  dimV(xDim, y1, y2, label, refX1 = xDim, refX2 = refX1, opts = {}) {
    const ya = Math.min(y1, y2), yb = Math.max(y1, y2);
    const span = yb - ya;
    if (span < 0.2) return;
    const col = opts.color || '#394150';
    const textCol = opts.textColor || '#111318';
    const fs = opts.fontSize || 5.8;
    this.save();
    this.setStrokeColor(col);
    this.setFillColor(col);
    this.setDash([]);
    this.setLineWidth(0.14);
    const extA = xDim > refX1 ? xDim + 1.0 : xDim - 1.0;
    const extB = xDim > refX2 ? xDim + 1.0 : xDim - 1.0;
    this.line(refX1, ya, extA, ya);
    this.line(refX2, yb, extB, yb);

    this.setLineWidth(0.20);
    const aw = 1.55, ah = 0.48;
    if (span >= 5.0) {
      this.line(xDim, ya, xDim, yb);
      this.polyline([[xDim, ya], [xDim - ah, ya + aw], [xDim + ah, ya + aw]], true, 'f');
      this.polyline([[xDim, yb], [xDim - ah, yb - aw], [xDim + ah, yb - aw]], true, 'f');
    } else {
      this.line(xDim, ya - 2.5, xDim, yb + 2.5);
      this.polyline([[xDim, ya], [xDim - ah, ya - aw], [xDim + ah, ya - aw]], true, 'f');
      this.polyline([[xDim, yb], [xDim - ah, yb + aw], [xDim + ah, yb + aw]], true, 'f');
    }

    if (label) {
      const lx = opts.leftOfLine ? xDim - 1.2 : xDim + 2.5;
      this.text(label, lx, (ya + yb) / 2, fs, { align: 'center', angleDeg: 90, color: textCol, bold: !!opts.bold });
    }
    this.restore();
  }
  toStream() {
    return this.ops.join('\n') + '\n';
  }
}

// ---------- JPEG-Parser für PDF /DCTDecode XObjects ----------
function parseJpegDataUrl(input) {
  if (!input) return null;
  if (input instanceof Uint8Array) return extractJpegDims(input);
  if (typeof input === 'object' && input.bytes instanceof Uint8Array && input.width && input.height) return input;
  if (typeof input !== 'string') return null;
  const m = input.match(/^data:image\/jpe?g;base64,(.+)$/i);
  if (!m) return null;
  const b64 = m[1];
  let bytes;
  if (typeof atob === 'function') {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else if (typeof Buffer !== 'undefined') {
    bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  } else {
    return null;
  }
  return extractJpegDims(bytes);
}

function extractJpegDims(bytes) {
  if (!bytes || bytes.length < 4 || bytes[0] !== 0xFF || bytes[1] !== 0xD8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xFF) { i++; continue; }
    while (i < bytes.length && bytes[i] === 0xFF) i++;
    if (i >= bytes.length) break;
    const marker = bytes[i++];
    if (marker === 0xD9 || marker === 0xDA) break;
    if (i + 1 >= bytes.length) break;
    const segLen = (bytes[i] << 8) | bytes[i + 1];
    if (segLen < 2 || i + segLen > bytes.length) break;
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    if ((marker >= 0xC0 && marker <= 0xC3) || (marker >= 0xC5 && marker <= 0xC7) || (marker >= 0xC9 && marker <= 0xCB) || (marker >= 0xCD && marker <= 0xCF)) {
      const height = (bytes[i + 3] << 8) | bytes[i + 4];
      const width = (bytes[i + 5] << 8) | bytes[i + 6];
      if (width > 0 && height > 0) return { bytes, width, height };
      return null;
    }
    i += segLen;
  }
  return null;
}

// ---------- Binärer PDF-1.4-Assembler mit Byte-exaktem XRef ----------
function assemblePDF14(pages, meta = {}) {
  const enc = new TextEncoder();
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length; // 1-basierte Objekt-ID
  };

  // 1: Catalog, 2: Pages, 3: Font Helvetica (WinAnsi), 4: Font Helvetica-Bold (WinAnsi), 5: Info
  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontRegId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const titleLit = pdfWinAnsiLiteral(meta.title || 'Gürtel Studio – Produktionsblatt');
  const creatorLit = pdfWinAnsiLiteral('Gürtel Studio TechPack Generator');
  const infoId = addObj(`<< /Title ${titleLit} /Creator ${creatorLit} /Producer ${creatorLit} >>`);

  const wPt = n4(A4_W * PT_PER_MM);
  const hPt = n4(A4_H * PT_PER_MM);
  const pageIds = [];

  for (const pg of pages) {
    const xObjEntries = [];
    if (pg.images && pg.images.length) {
      for (let idx = 0; idx < pg.images.length; idx++) {
        const im = pg.images[idx];
        const imId = addObj({
          prefix: `<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.byteLength} >>\nstream\n`,
          bin: im.bytes,
          suffix: '\nendstream',
        });
        xObjEntries.push(`/Im${idx + 1} ${imId} 0 R`);
      }
    }
    const streamStr = pg.toStream();
    const streamBytesLen = enc.encode(streamStr).byteLength;
    const contentId = addObj(`<< /Length ${streamBytesLen} >>\nstream\n${streamStr}endstream`);
    const xObjDict = xObjEntries.length ? ` /XObject << ${xObjEntries.join(' ')} >>` : '';
    const procSet = xObjEntries.length ? '[/PDF /Text /ImageC]' : '[/PDF /Text]';
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${wPt} ${hPt}] ` +
      `/Resources << /ProcSet ${procSet} /Font << /F1 ${fontRegId} 0 R /F2 ${fontBoldId} 0 R >>${xObjDict} >> ` +
      `/Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  // /PrintScaling /None wählt im Druckdialog moderner PDF-Viewer automatisch 100 % Originalgröße vor
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R /ViewerPreferences << /PrintScaling /None >> >>`;

  const chunks = [];
  let byteOffset = 0;
  const pushBytes = (u8) => { chunks.push(u8); byteOffset += u8.byteLength; };
  const pushAscii = (s) => pushBytes(enc.encode(s));

  // PDF-1.4-Header mit binärer 4-Byte-Markierung
  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2D, 0x31, 0x2E, 0x34, 0x0A, 0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));

  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(byteOffset);
    const obj = objects[i];
    if (obj && typeof obj === 'object' && obj.bin instanceof Uint8Array) {
      pushAscii(`${i + 1} 0 obj\n${obj.prefix}`);
      pushBytes(obj.bin);
      pushAscii(`${obj.suffix}\nendobj\n`);
    } else {
      pushAscii(`${i + 1} 0 obj\n${obj}\nendobj\n`);
    }
  }

  const xrefPos = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  pushAscii(xref);

  const out = new Uint8Array(byteOffset);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}

// ---------- Gemeinsame Zeichenbausteine für Loch-, Nieten- & Schnallenformen ----------
function drawHoleShape(pg, cx, cy, rMm, shape, scale = 1, mode = 'B') {
  const r = rMm * scale;
  if (shape === 'oval') pg.ellipse(cx, cy, r * 1.5, r, mode);
  else if (shape === 'langloch') pg.stadium(cx, cy, r * 4.8, r * 2, mode);
  else if (shape === 'raute') pg.diamond(cx, cy, r * 1.25, r * 1.25, mode);
  else pg.circle(cx, cy, r, mode);
}

function drawStudSymbol(pg, cx, cy, rMm, shape, fillHex) {
  pg.save();
  pg.setFillColor(fillHex || '#c9a253');
  pg.setStrokeColor('#1f232b');
  pg.setLineWidth(Math.min(0.18, Math.max(0.08, rMm * 0.14)));
  pg.setDash([]);
  if (shape === 'pyramide') {
    const s = rMm * 1.7;
    pg.rect(cx - s / 2, cy - s / 2, s, s, 'B');
    pg.line(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2);
    pg.line(cx + s / 2, cy - s / 2, cx - s / 2, cy + s / 2);
  } else if (shape === 'quadrat') {
    const s = rMm * 1.6;
    pg.rect(cx - s / 2, cy - s / 2, s, s, 'B');
  } else if (shape === 'stern') {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 ? rMm * 0.45 : rMm;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    pg.polyline(pts, true, 'B');
  } else {
    pg.circle(cx, cy, rMm, 'B');
    if (shape === 'kegel') pg.circle(cx, cy, rMm * 0.25, 'S');
  }
  pg.restore();
}

function drawHeaderBar(pg, st, lay, subtitle, dateStr, pageIndex, totalPages) {
  const x = 10, y = 8, w = 277, h = 12;
  const cwName = (st.colorways && st.colorways[st.activeCw] && st.colorways[st.activeCw].name) || 'Colorway 1';
  const sizeCm = +(lay.sC / 10).toFixed(1);

  pg.save();
  pg.setFillColor('#f4f6f9');
  pg.setStrokeColor('#161920');
  pg.setLineWidth(0.32);
  pg.rect(x, y, w, h, 'B');

  // Dunkles Markenfeld links
  const brandW = 84;
  pg.setFillColor('#161920');
  pg.rect(x, y, brandW, h, 'f');
  pg.text('GÜRTEL STUDIO · PRODUKTIONSBLATT', x + 3.2, y + 5.0, 7.6, { bold: true, color: '#ffffff' });
  pg.text(subtitle, x + 3.2, y + 9.4, 6.3, { bold: true, color: '#8ab4ff' });

  // Metadaten-Zellen
  const cols = [
    { x: x + 84,  w: 64, label: 'MODELL / ENTWURF',    val: st.name || 'Mein Gürtel' },
    { x: x + 148, w: 47, label: 'GRÖSSE (STEG–MITTE)', val: `Größe ${fmt(sizeCm)} · ${fmt(lay.sC)} mm` },
    { x: x + 195, w: 39, label: 'COLORWAY',            val: cwName },
    { x: x + 234, w: 25, label: 'DATUM',               val: dateStr },
    { x: x + 259, w: 18, label: 'BLATT',               val: `${pageIndex} / ${totalPages}`, center: true },
  ];
  pg.setStrokeColor('#c5ccd6');
  pg.setLineWidth(0.20);
  for (const c of cols) {
    pg.line(c.x, y, c.x, y + h);
    if (c.center) {
      pg.text(c.label, c.x + c.w / 2, y + 4.3, 5.3, { bold: true, align: 'center', color: '#5c6470' });
      pg.text(c.val, c.x + c.w / 2, y + 9.3, 8.0, { bold: true, align: 'center', color: '#111318' });
    } else {
      pg.text(c.label, c.x + 2.4, y + 4.3, 5.3, { bold: true, color: '#5c6470' });
      pg.text(c.val, c.x + 2.4, y + 9.3, 7.8, { bold: true, color: '#111318', maxWidthMm: c.w - 4.5 });
    }
  }
  pg.setStrokeColor('#161920');
  pg.setLineWidth(0.32);
  pg.rect(x, y, w, h, 'S');
  pg.restore();
}

function drawCardShell(pg, x, y, w, h, title, rightHint = '') {
  pg.save();
  pg.setFillColor('#ffffff');
  pg.setStrokeColor('#c4cbd6');
  pg.setLineWidth(0.25);
  pg.rect(x, y, w, h, 'B');

  const th = 5.4;
  pg.setFillColor('#eef1f6');
  pg.rect(x, y, w, th, 'f');
  pg.setStrokeColor('#c4cbd6');
  pg.setLineWidth(0.20);
  pg.line(x, y + th, x + w, y + th);

  // Kleiner Akzentbalken links im Kartentitel
  pg.setFillColor('#161920');
  pg.rect(x, y, 1.4, th, 'f');

  pg.text(title, x + 3.2, y + 3.85, 6.7, { bold: true, color: '#111318' });
  if (rightHint) {
    pg.text(rightHint, x + w - 2.4, y + 3.8, 5.8, { align: 'right', color: '#4f5663' });
  }
  pg.restore();
  return y + th;
}

// ---------- SEITE 1: Produktionsblatt (Übersicht, Zuschnitt, BOM, Beschläge, Toleranzen) ----------
function renderPage1Overview(pg, st, lay, opts, dateStr, pageIndex, totalPages) {
  const sa = opts.seamAllowance;
  const studPos = computeStudPositions(st, lay);
  const studCount = studPos.length;
  const stitchPaths = computeStitchPaths2D(st, lay);

  drawHeaderBar(pg, st, lay, 'ÜBERSICHT · ZUSCHNITT · BOM · BESCHLÄGE', dateStr, pageIndex, totalPages);

  // --- 1. Obere Karte: Skalierte technische Gesamtzeichnung ---
  const cardX = 10, cardY = 22, cardW = 277, cardH = 68;
  const bodyY = drawCardShell(
    pg, cardX, cardY, cardW, cardH,
    'TECHNISCHE GESAMTZEICHNUNG · DRAUFSICHT ABGEWICKELT',
    ''
  );

  // Maßstab der Gesamtzeichnung berechnen
  const leftSpan = Math.max(lay.buckleExtent + 6, lay.F + sa + 4);
  const rightSpan = lay.L + sa;
  const totalGeomW = leftSpan + rightSpan;
  const buckleOuterH = ['platte', 'automatik'].includes(st.buckle.type)
    ? Math.max(st.buckle.plateHeight || 44, lay.Hi * 0.6)
    : lay.Hi + 2 * lay.bar;
  const totalGeomH = Math.max(lay.W + 2 * sa, buckleOuterH) + 3.2;

  const availW = 244;
  const availH = 19.5;
  const k = Math.min(availW / Math.max(100, totalGeomW), availH / Math.max(16, totalGeomH));
  const scaleRatio = Math.round((1 / k) * 10) / 10;

  pg.text(
    `Maßstab ca. 1 : ${fmt(scaleRatio)} · Alle Maße in mm · Zuschnittzugabe ${fmt(sa)} mm`,
    cardX + cardW - 2.4, cardY + 3.8, 5.8, { align: 'right', color: '#4f5663' }
  );

  const ox = cardX + 12 + leftSpan * k;
  const oy = bodyY + 32.5; // Vertikale Mitte des Riemens auf dem Papier
  const mx = (s) => ox + s * k;
  const my = (w) => oy + w * k;

  const beltVisualHalf = Math.max(lay.h + sa, buckleOuterH / 2) * k;

  // Abgewickelter Umschlag links (-F .. 0) als feine Konstruktionskontur
  pg.save();
  pg.setFillColor('#f7f8fa');
  pg.setStrokeColor('#9ba3b0');
  pg.setLineWidth(0.18);
  pg.setDash([1.4, 1.0]);
  pg.rect(mx(-lay.F), my(-lay.h), lay.F * k, lay.W * k, 'B');
  pg.restore();

  // Brutto-Zuschnittkontur (inkl. Naht-/Zuschnittzugabe rundum: -F-sa .. L+sa)
  if (sa > 0) {
    const grossStrap = buildStrapPolygon(lay, 0, lay.L, 6, 0.6);
    // Linke Kante des Brutto-Zuschnitts bis -F ausdehnen
    const grossBase = [[-lay.F, -lay.h], ...grossStrap.filter(([s]) => s > 0.05), [-lay.F, lay.h]];
    const offPts = offsetClosedPolygonOutward(grossBase, sa).map(([s, w]) => [mx(s), my(w)]);
    pg.save();
    pg.setStrokeColor('#7c8594');
    pg.setLineWidth(0.18);
    pg.setDash([1.8, 1.1]);
    pg.polyline(offPts, true, 'S');
    pg.restore();
  }

  // Hauptriemen-Kontur (0 .. L) mit dezenter Leder-Tönung
  const strapPts = buildStrapPolygon(lay, 0, lay.L, 5, 0.5).map(([s, w]) => [mx(s), my(w)]);
  pg.save();
  pg.setFillColor(mixHexWithWhite(st.leather.color, 0.16));
  pg.setStrokeColor('#111318');
  pg.setLineWidth(0.35);
  pg.setDash([]);
  pg.polyline(strapPts, true, 'B');
  pg.restore();

  // Endkappe (falls aktiv)
  if (st.tipCap.enabled) {
    const cl = Math.min(+st.tipCap.length || 20, lay.L * 0.3);
    const capPts = buildStrapPolygon(lay, Math.max(0, lay.L - cl), lay.L, 2, 0.4).map(([s, w]) => [mx(s), my(w)]);
    const capFin = finishInfo(st.tipCap.finish, st.buckle.color);
    pg.save();
    pg.setFillColor(mixHexWithWhite(capFin.hex, 0.45));
    pg.setStrokeColor('#111318');
    pg.setLineWidth(0.30);
    pg.polyline(capPts, true, 'B');
    pg.restore();
  }

  // Zierrille (falls aktiv)
  if (st.strap.crease && lay.tipStart > 4) {
    const cd = +st.strap.creaseDist || 2.5;
    pg.save();
    pg.setStrokeColor('#7b828f');
    pg.setLineWidth(0.13);
    pg.setDash([]);
    pg.line(mx(2), my(-lay.h + cd), mx(lay.tipStart - 2), my(-lay.h + cd));
    pg.line(mx(2), my(lay.h - cd), mx(lay.tipStart - 2), my(lay.h - cd));
    pg.restore();
  }

  // Verdeckte Umschlagkante bei s = F + Befestigungssymbole
  pg.save();
  pg.setStrokeColor('#5c6470');
  pg.setLineWidth(0.20);
  pg.setDash([1.5, 1.0]);
  pg.line(mx(lay.F), my(-lay.h), mx(lay.F), my(lay.h));
  pg.restore();

  if ((st.strap.attach === 'schrauben' || st.strap.attach === 'nieten') && lay.F >= 22) {
    const sF = Math.max(11, lay.F - 11);
    const ws = lay.W >= 30 ? [-Math.round(lay.W * 0.22 * 2) / 2, Math.round(lay.W * 0.22 * 2) / 2] : [0, 0];
    const sFs = lay.W >= 30 ? [sF, sF] : [Math.max(10, lay.F - 22), Math.max(16, lay.F - 9)];
    const fin = finishInfo(st.buckle.finish, st.buckle.color);
    for (let i = 0; i < 2; i++) {
      pg.save();
      pg.setFillColor(fin.hex);
      pg.setStrokeColor('#111318');
      pg.setLineWidth(0.18);
      pg.circle(mx(sFs[i]), my(ws[i]), Math.max(0.45, 2.2 * k), 'B');
      pg.restore();
    }
  }

  // Nahtpfade
  if (stitchPaths.length) {
    pg.save();
    pg.setStrokeColor(ensureContrastColor(st.stitch.color, '#8a5a14'));
    pg.setLineWidth(Math.max(0.16, st.stitch.thread * k * 0.7));
    pg.setDash([Math.max(0.7, st.stitch.length * k * 0.72), Math.max(0.35, st.stitch.length * k * 0.32)]);
    for (const p of stitchPaths) {
      pg.polyline(p.map(([s, w]) => [mx(s), my(w)]), false, 'S');
    }
    pg.restore();
  }

  // Ziernieten
  if (studPos.length) {
    const sFin = finishInfo(st.studs.finish, st.buckle.color);
    const sr = Math.max(0.38, (st.studs.size / 2) * k);
    for (const [s, w] of studPos) {
      drawStudSymbol(pg, mx(s), my(w), sr, st.studs.shape, sFin.hex);
    }
  }

  // Löcher (inkl. optionaler Ösen)
  const eyeletFin = finishInfo(st.holes.eyeletFinish, st.buckle.color);
  for (const ho of lay.holes) {
    if (st.holes.eyelets) {
      pg.save();
      pg.setFillColor(eyeletFin.hex);
      pg.setStrokeColor('#22262e');
      pg.setLineWidth(0.14);
      drawHoleShape(pg, mx(ho.s), my(ho.w), ((lay.holeD + 1.5) / 2) * k, st.holes.shape, 1, 'B');
      pg.restore();
    }
    pg.save();
    pg.setFillColor('#ffffff');
    pg.setStrokeColor('#111318');
    pg.setLineWidth(0.20);
    drawHoleShape(pg, mx(ho.s), my(ho.w), (lay.holeD / 2) * k, st.holes.shape, 1, 'B');
    pg.restore();
  }

  // Schlaufen
  const K = st.keepers;
  const keeperPositions = [];
  for (let i = 0; i < (K.count | 0); i++) {
    const sk = K.offset + i * (K.width + K.spacing);
    if (sk > lay.L - 20) break;
    keeperPositions.push(sk);
    const isMetal = K.style === 'metall';
    const kCol = isMetal ? finishInfo(K.finish, st.buckle.color).hex : K.color;
    pg.save();
    pg.setFillColor(mixHexWithWhite(kCol, 0.55));
    pg.setStrokeColor('#1f5fd6');
    pg.setLineWidth(0.24);
    pg.setDash([]);
    pg.rect(mx(sk), my(-lay.h - 1.6), Math.max(0.7, K.width * k), (lay.W + 3.2) * k, 'B');
    pg.restore();
  }

  // Schematische Schnalle (Draufsicht links von s = 0)
  {
    const b = st.buckle;
    const bFin = finishInfo(b.finish, b.color);
    pg.save();
    pg.setFillColor(mixHexWithWhite(bFin.hex, 0.55));
    pg.setStrokeColor('#111318');
    pg.setLineWidth(0.28);
    pg.setDash([]);
    const bar = lay.bar, Hi = lay.Hi;
    if (['rahmen', 'doppeldorn', 'ringe', 'mittelsteg'].includes(b.type)) {
      const back = b.type === 'mittelsteg' ? lay.Li * 0.6 + bar : 0;
      const x0 = -(lay.innerRight + bar);
      const bw = lay.innerRight + bar * 1.5 + back;
      const cr = (b.form === 'rechteck' ? b.cornerRadius : Hi / 2) * k;
      pg.roundRect(mx(x0), my(-Hi / 2 - bar), bw * k, (Hi + 2 * bar) * k, cr, 'B');
      pg.setFillColor('#ffffff');
      pg.roundRect(mx(-lay.innerRight), my(-Hi / 2), lay.Li * k, Hi * k, cr * 0.65, 'B');
      if (back > 0) {
        pg.roundRect(mx(bar / 2), my(-Hi / 2), lay.Li * 0.6 * k, Hi * k, 0.6, 'B');
      }
      if (b.prong && b.type !== 'ringe') {
        pg.setFillColor(bFin.hex);
        const ys = b.type === 'doppeldorn'
          ? (+st.holes.rows === 2 ? [-st.holes.rowGap / 2, st.holes.rowGap / 2] : [-Hi * 0.22, Hi * 0.22])
          : [0];
        for (const yw of ys) {
          pg.rect(mx(-(lay.innerRight + bar * 0.45)), my(yw - lay.pr), (lay.innerRight + bar * 0.5) * k, Math.max(0.35, lay.pr * 2 * k), 'B');
        }
      }
    } else {
      const PW = b.type === 'modell' ? Math.max(24, (b.plateWidth || 52) * (b.modelScale || 1)) : (b.plateWidth || 58);
      const PH = Math.max(b.plateHeight || 44, Hi * 0.65);
      if (b.form === 'oval' || b.form === 'kreis') {
        pg.ellipse(mx(-PW * 0.38), oy, (PW / 2) * k, (PH / 2) * k, 'B');
      } else {
        pg.roundRect(mx(-lay.buckleExtent), my(-PH / 2), PW * k, PH * k, (b.cornerRadius || 3) * k, 'B');
      }
    }
    pg.restore();
  }

  // Falzlinie s = 0 markieren
  pg.save();
  pg.setStrokeColor('#1f5fd6');
  pg.setLineWidth(0.22);
  pg.setDash([1.6, 0.7, 0.35, 0.7]);
  pg.line(mx(0), oy - beltVisualHalf - 1.5, mx(0), oy + beltVisualHalf + 1.5);
  pg.restore();

  // --- Maßketten in Seiten-mm (garantiert überlappungsfrei für jede Gürtellänge/-breite) ---
  const topEdgeY = oy - beltVisualHalf;
  const botEdgeY = oy + beltVisualHalf;
  const cutNet = lay.L + lay.F;
  const cutGross = cutNet + 2 * sa;
  const sizeCm = +(lay.sC / 10).toFixed(1);

  // Oben (3 gestaffelte Hauptmaße + Lochabstand)
  const holeXs = [...new Set(lay.holes.map((h) => round2(h.s)))].sort((a, b) => a - b);
  if (holeXs.length > 1) {
    pg.dimH(mx(holeXs[0]), mx(holeXs[1]), topEdgeY - 3.8, `Lochabstand ${fmt(holeXs[1] - holeXs[0])}`, my(-lay.h), my(-lay.h), { fontSize: 5.4 });
  }
  pg.dimH(mx(0), mx(lay.sC), topEdgeY - 8.6, `Gürtelgröße ${fmt(lay.sC)} mm (Größe ${fmt(sizeCm)})`, my(-lay.h), my(-lay.h), { fontSize: 5.7, bold: true });
  pg.dimH(mx(0), mx(lay.L), topEdgeY - 13.4, `Gesamtlänge ab Steg ${fmt(lay.L)} mm`, my(-lay.h), my(-lay.h), { fontSize: 5.7 });
  pg.dimH(
    mx(-lay.F - sa), mx(lay.L + sa), topEdgeY - 18.2,
    `Zuschnittlänge Netto ${fmt(cutNet)} mm · Brutto inkl. Umschlag & Zugabe ${fmt(cutGross)} mm`,
    my(-lay.h), my(-lay.h), { fontSize: 5.7, bold: true, color: '#1f5fd6' }
  );

  // Unten (Umschlag, Spitze auf Ebene 1; Schnalle links & Schlaufe rechts auf Ebene 2 — komplett überlappungsfrei)
  pg.dimH(mx(0), mx(lay.F), botEdgeY + 4.6, `Umschlag ${fmt(lay.F)} mm`, my(lay.h), my(lay.h), {
    fontSize: 5.5, belowLine: true, labelX: Math.max(mx(lay.F / 2), mx(0) + 9),
  });
  if (lay.L - lay.tipStart > 1.5) {
    pg.dimH(mx(lay.tipStart), mx(lay.L), botEdgeY + 4.6, `Spitze ${fmt(lay.L - lay.tipStart)} mm`, my(lay.h), oy, { fontSize: 5.5, belowLine: true });
  }
  if (lay.buckleExtent > 1) {
    pg.dimH(mx(-lay.buckleExtent), mx(0), botEdgeY + 10.6, `Schnalle ${fmt(lay.buckleExtent)} mm`, botEdgeY - 0.5, my(lay.h), {
      fontSize: 5.3, belowLine: true, labelX: Math.min(mx(-lay.buckleExtent / 2), mx(0) - 9),
    });
  }
  if (keeperPositions.length) {
    pg.dimH(mx(0), mx(keeperPositions[0]), botEdgeY + 10.6, `Schlaufe ${fmt(keeperPositions[0])} mm`, my(lay.h), my(lay.h), {
      fontSize: 5.3, belowLine: true, labelX: Math.max(mx(keeperPositions[0] / 2), mx(0) + 11),
    });
  }

  // Rechts: Vertikale Riemenbreite
  const dimXRight = mx(lay.L + sa) + 5.5;
  pg.dimV(
    dimXRight, my(-lay.h), my(lay.h),
    `Breite ${fmt(lay.W)} mm${sa > 0 ? ' (Brutto ' + fmt(lay.W + 2 * sa) + ')' : ''}`,
    mx(Math.max(0, lay.tipStart)), mx(Math.max(0, lay.tipStart)),
    { fontSize: 5.6, bold: true }
  );

  // --- 2. Untere 4 Spezifikationskarten (2 Spalten: 136.5 + 4.0 + 136.5 = 277 mm) ---
  const colW = 136.5;
  const leftX = 10;
  const rightX = 10 + colW + 4.0;

  // === KARTE A (Links oben): ZUSCHNITTTEILE ===
  const c1Y = 92.5, c1H = 42.0;
  const c1Body = drawCardShell(pg, leftX, c1Y, colW, c1H, '1 · ZUSCHNITTTEILE', `Zugabe: ${fmt(sa)} mm umlaufend`);
  {
    const tx = leftX + 2.5, tw = colW - 5.0;
    const colsX = [tx, tx + 55, tx + 67, tx + 99];
    const headY = c1Body + 3.8;
    pg.text('BAUTEIL', colsX[0], headY, 5.5, { bold: true, color: '#5c6470' });
    pg.text('STK', colsX[1], headY, 5.5, { bold: true, color: '#5c6470' });
    pg.text('NETTO (L × B)', colsX[2], headY, 5.5, { bold: true, color: '#5c6470' });
    pg.text('BRUTTO INKL. ZUGABE', colsX[3], headY, 5.5, { bold: true, color: '#1f5fd6' });
    pg.setStrokeColor('#dfe3ea');
    pg.setLineWidth(0.18);
    pg.line(tx, headY + 1.4, tx + tw, headY + 1.4);

    const cutRows = [];
    cutRows.push({
      part: `Hauptriemen (inkl. ${fmt(lay.F)} mm Umschlag)`,
      qty: '1×',
      net: `${fmt(cutNet)} × ${fmt(lay.W)} mm`,
      gross: `${fmt(cutGross)} × ${fmt(lay.W + 2 * sa)} mm`,
    });
    if (st.leather.backStyle !== 'gleich') {
      const bLabel = st.leather.backStyle === 'glatt' ? 'Futterleder glatt' : 'Futter / Velours';
      cutRows.push({
        part: `Rückseite (${bLabel})`,
        qty: '1×',
        net: `${fmt(cutNet)} × ${fmt(lay.W)} mm`,
        gross: `${fmt(cutGross)} × ${fmt(lay.W + 2 * sa)} mm`,
      });
    } else {
      cutRows.push({
        part: 'Futter / Rückseite',
        qty: '–',
        net: 'Einlagig (wie Außen)',
        gross: 'kein separater Zuschnitt',
        muted: true,
      });
    }
    if ((K.count | 0) > 0 && K.style === 'leder') {
      const keeperBlank = Math.round(2 * lay.W + 4 * lay.t + 18);
      cutRows.push({
        part: `Lederschlaufe (Stärke ${fmt(K.thickness)} mm)`,
        qty: `${K.count | 0}×`,
        net: `${keeperBlank} × ${fmt(K.width)} mm`,
        gross: `${fmt(keeperBlank + 2 * sa)} × ${fmt(K.width)} mm`,
        sub: `Abwicklung ${keeperBlank} mm inkl. 18 mm Überlappung zum Schärfen (Rohstreifenbreite opt. ${fmt(K.width + 2 * sa)} mm)`,
      });
    } else if ((K.count | 0) > 0) {
      cutRows.push({
        part: 'Schlaufe (Fertigbeschlag)',
        qty: `${K.count | 0}×`,
        net: `Breite ${fmt(K.width)} mm`,
        gross: 'siehe Beschlagliste',
        muted: true,
      });
    }

    let ry = headY + 5.6;
    for (const r of cutRows) {
      const c = r.muted ? '#6b7280' : '#111318';
      pg.text(r.part, colsX[0], ry, 6.2, { bold: !r.muted, color: c, maxWidthMm: 53.5 });
      pg.text(r.qty, colsX[1], ry, 6.2, { bold: !r.muted, color: c });
      pg.text(r.net, colsX[2], ry, 6.2, { color: c, maxWidthMm: 30.5 });
      pg.text(r.gross, colsX[3], ry, 6.2, { bold: !r.muted, color: r.muted ? c : '#1f5fd6', maxWidthMm: 33 });
      if (r.sub) {
        ry += 3.6;
        pg.text(r.sub, colsX[0], ry, 5.2, { color: '#5c6470', maxWidthMm: tw });
      }
      ry += 5.4;
    }

    pg.setStrokeColor('#e6e9ef');
    pg.line(tx, c1Y + c1H - 6.0, tx + tw, c1Y + c1H - 6.0);
    pg.text(
      `Netto L + F = ${fmt(lay.L)} + ${fmt(lay.F)} = ${fmt(cutNet)} mm · Biegezugabe Steg ca. ${fmt(lay.foldLen)} mm (t = ${fmt(lay.t)} mm) · Spitze: ${TIP_NAMES[st.strap.tipShape] || st.strap.tipShape}`,
      tx, c1Y + c1H - 2.3, 5.3, { color: '#5c6470', maxWidthMm: tw }
    );
  }

  // === KARTE B (Links unten): MATERIALLISTE (BOM) & KANTENFINISH ===
  const c2Y = 136.8, c2H = 65.2;
  const c2Body = drawCardShell(pg, leftX, c2Y, colW, c2H, '2 · MATERIALLISTE (BOM), KANTENFINISH & NAHT');
  {
    const mat = MATERIALS[st.leather.material] || { name: st.leather.material || 'Leder', grain: 'Standard' };
    const patName = PATTERNS[st.pattern.type] || st.pattern.type;
    const bk = st.back || {};
    const bkSame = bk.mode === 'gleich' || (!st.back && st.leather.backStyle === 'gleich');
    const bkMat = MATERIALS[bk.material] || { name: BACK_NAMES[st.leather.backStyle] || 'Velours' };
    const bkCol = bkSame ? st.leather.color : (bk.color || st.leather.backColor);
    const decoParts = [];
    if (st.pattern.type && st.pattern.type !== 'keins') decoParts.push(`Muster außen: ${patName}`);
    if (!bkSame && bk.patternType && bk.patternType !== 'keins') decoParts.push(`Muster innen: ${PATTERNS[bk.patternType] || bk.patternType}`);
    if (st.text && st.text.enabled && st.text.value) decoParts.push(`Text (${TEXT_MODES[st.text.mode] || st.text.mode}, ${st.text.side === 'innen' ? 'innen' : 'außen'}): "${st.text.value}"`);
    if (bk.textEnabled && bk.textValue) decoParts.push(`Text innen (${TEXT_MODES[bk.textMode] || bk.textMode}): "${bk.textValue}"`);
    if (st.logo && st.logo.image) decoParts.push(`Logo außen (${TEXT_MODES[st.logo.mode] || st.logo.mode})`);
    if (bk.logoImage) decoParts.push(`Logo innen (${TEXT_MODES[bk.logoMode] || bk.logoMode})`);
    if (st.stamp && st.stamp.enabled) decoParts.push(`Innenstempel: ${st.stamp.text || 'Größe · Breite · Material'}`);

    const bomRows = [
      {
        label: 'Obermaterial',
        swatch: st.leather.color,
        val: `${mat.name} · ${(st.leather.color || '').toUpperCase()} · Stärke ${fmt(lay.t)} mm`,
      },
      {
        label: 'Narbung',
        val: `${mat.grain} · Größe ${fmt(st.leather.grainScale)} mm · Tiefe ${Math.round((st.leather.grainStrength || 0) * 100)} % · Rauheit ${Math.round((st.leather.roughness || 0) * 100)} %`,
      },
      {
        label: 'Innenseite',
        swatch: bkCol,
        val: bkSame
          ? `Wie Außenseite (${(st.leather.color || '').toUpperCase()})`
          : `${bkMat.name} · ${(bkCol || '').toUpperCase()}${bk.patternType && bk.patternType !== 'keins' ? ' · Muster: ' + (PATTERNS[bk.patternType] || bk.patternType) : ''}`,
      },
      {
        label: 'Kantenfinish',
        swatch: st.edge.style === 'lackiert' ? st.edge.color : st.leather.color,
        val: `${EDGE_NAMES[st.edge.style] || st.edge.style}${st.edge.style === 'lackiert' ? ' · ' + (st.edge.color || '').toUpperCase() : ''} · R ${fmt(st.edge.radius)} mm · Glanz ${Math.round((st.edge.gloss || 0) * 100)} %`,
      },
      {
        label: 'Zierrille',
        val: st.strap.crease ? `Aktiv · Abstand ${fmt(st.strap.creaseDist)} mm zur Außenkante` : 'Keine Zierrille',
      },
      {
        label: 'Naht & Garn',
        swatch: st.stitch.enabled ? st.stitch.color : null,
        val: st.stitch.enabled
          ? `${STITCH_LAYOUTS[st.stitch.layout] || st.stitch.layout} · ${STITCH_STYLES[st.stitch.style] || st.stitch.style} · ${(st.stitch.color || '').toUpperCase()} · Ø ${fmt(st.stitch.thread)} mm`
          : 'Keine Naht (nahtlos verarbeitet)',
      },
      {
        label: 'Nahtparameter',
        val: st.stitch.enabled
          ? `Stichlänge ${fmt(st.stitch.length)} mm · Rand ${fmt(st.stitch.distance)} mm · Nahtrille: ${st.stitch.groove ? 'Ja' : 'Nein'} · Um Spitze: ${st.stitch.aroundTip && st.stitch.layout !== 'mitte' ? 'Ja' : 'Nein'}`
          : '–',
      },
      {
        label: 'Veredelung',
        val: decoParts.length ? decoParts.join(' · ') : 'Keine Zusatzprägung',
      },
    ];

    drawSpecRows(pg, leftX + 2.5, c2Body + 4.3, colW - 5.0, 25.5, 6.85, bomRows);
  }

  // === KARTE C (Rechts oben): BESCHLAGLISTE ===
  const c3Y = 92.5, c3H = 65.2;
  const c3Body = drawCardShell(pg, rightX, c3Y, colW, c3H, '3 · BESCHLAGLISTE (HARDWARE)');
  {
    const b = st.buckle;
    const bFin = finishInfo(b.finish, b.color);
    const bModel = customModelLabel(b);
    const bFormLabel = !['automatik', 'modell'].includes(b.type) ? ` (${BUCKLE_FORMS[b.form] || b.form})` : '';
    const attachMap = {
      schrauben: `2× Chicago-Schraube (Schraubniete Ø 3,5 mm), ${bFin.name}`,
      nieten: `2× Hohlniete / Doppelkopfniete (Ø 3,0 mm), ${bFin.name}`,
      naht: `Quernaht am Umschlag (s = ${fmt(Math.max(5, lay.F - 7))} mm ab Steg)`,
      keine: 'Keine sichtbaren Verbinder (verdeckt / verklebt)',
    };

    const eyeFin = finishInfo(st.holes.eyeletFinish, b.color);
    const tipFin = finishInfo(st.tipCap.finish, b.color);
    const studFin = finishInfo(st.studs.finish, b.color);
    const keepFin = finishInfo(K.finish, b.color);
    const tipModel = customModelLabel(st.tipCap);
    const studModel = customModelLabel(st.studs);
    const keepModel = customModelLabel(K);

    const hwRows = [
      {
        label: 'Schnalle',
        swatch: bFin.hex,
        val: `${BUCKLE_NAMES[b.type] || b.type}${bFormLabel} · ${bFin.name} (${bFin.hex})`,
      },
      {
        label: 'Schnallenmaße',
        val: ['platte', 'automatik'].includes(b.type)
          ? `Innenweite ${fmt(lay.Hi)} mm · Platte ${fmt(b.plateWidth)} × ${fmt(b.plateHeight)} mm · Steg Ø ${fmt(b.bar)} mm${b.plateText ? ' · Gravur "' + b.plateText + '"' : ''}`
          : `Innenweite ${fmt(lay.Hi)} mm · Innenlänge ${fmt(b.length)} mm · Steg Ø ${fmt(b.bar)} mm${lay.hasProng ? ' · Dorn Ø ' + fmt(b.prongThickness) + ' mm' : ''}`,
      },
      {
        label: b.type === 'modell' || bModel ? '3D-Modell' : 'Befestigung',
        val: b.type === 'modell' || bModel
          ? `${bModel || 'Eigenes 3D-Modell'} (Skala ${fmt(b.modelScale, 2)}×) · ${attachMap[st.strap.attach] || st.strap.attach}`
          : (attachMap[st.strap.attach] || st.strap.attach),
      },
    ];

    if (b.type === 'modell' || bModel) {
      hwRows.push({
        label: 'Befestigung',
        val: attachMap[st.strap.attach] || st.strap.attach,
      });
    }

    hwRows.push({
      label: 'Lochung / Ösen',
      swatch: st.holes.eyelets && lay.holes.length ? eyeFin.hex : null,
      val: lay.holes.length
        ? `${lay.holes.length}× ${HOLE_SHAPES[st.holes.shape] || st.holes.shape} Ø ${fmt(lay.holeD)} mm (Abstand ${fmt(st.holes.spacing)} mm)${st.holes.eyelets ? ' · ' + lay.holes.length + '× Öse ' + eyeFin.name : ' · ohne Ösen'}`
        : 'Keine Dornlöcher',
    });

    hwRows.push({
      label: 'Schlaufen',
      swatch: (K.count | 0) > 0 ? (K.style === 'metall' ? keepFin.hex : K.color) : null,
      val: (K.count | 0) > 0
        ? (K.style === 'metall'
          ? `${K.count | 0}× Metallschlaufe · Breite ${fmt(K.width)} mm · ${keepFin.name} (${keepFin.hex})${keepModel ? ' · 3D: ' + keepModel : ''}`
          : `${K.count | 0}× Lederschlaufe · Breite ${fmt(K.width)} mm · Position ab Steg ${fmt(K.offset)} mm${keepModel ? ' · 3D: ' + keepModel : ''}`)
        : 'Keine Schlaufen',
    });

    hwRows.push({
      label: 'Endkappe',
      swatch: st.tipCap.enabled ? tipFin.hex : null,
      val: st.tipCap.enabled
        ? `1× Metall-Endkappe · Länge ${fmt(st.tipCap.length)} mm · ${tipFin.name} (${tipFin.hex})${tipModel ? ' · 3D: ' + tipModel : ''}`
        : 'Keine Endkappe',
    });

    hwRows.push({
      label: 'Ziernieten',
      swatch: st.studs.enabled ? studFin.hex : null,
      val: st.studs.enabled
        ? `${studCount}× Zierniete · ${STUD_SHAPES[st.studs.shape] || st.studs.shape} ${fmt(st.studs.size)} mm · ${STUD_LAYOUTS[st.studs.layout] || st.studs.layout} · ${studFin.name}${studModel ? ' · 3D: ' + studModel : ''}`
        : 'Keine Ziernieten',
    });

    drawSpecRows(pg, rightX + 2.5, c3Body + 4.3, colW - 5.0, 24.5, hwRows.length > 7 ? 6.85 : 7.6, hwRows);
  }

  // === KARTE D (Rechts unten): FERTIGUNGSTOLERANZEN & HINWEISE ===
  const c4Y = 160.0, c4H = 42.0;
  const c4Body = drawCardShell(pg, rightX, c4Y, colW, c4H, '4 · FERTIGUNGSTOLERANZEN & HINWEISE', 'DIN / Werkstattstandard');
  {
    const tx = rightX + 2.5, tw = colW - 5.0;
    const tols = [
      ['Gesamtlänge / Größe', `±${fmtExact1(opts.tolLen)} mm`],
      ['Riemenbreite',        `±${fmtExact1(opts.tolWidth)} mm`],
      ['Materialstärke',      `±${fmtExact1(opts.tolThick)} mm`],
      ['Lochposition / Abst.',`±${fmtExact1(opts.tolHole)} mm`],
      ['Loch-Ø / Schlitz',    `±${fmtExact1(opts.tolHoleDia)} mm`],
      ['Nahtrandabstand',     '±0,3 mm'],
    ];
    const cellW = (tw - 4) / 3;
    const cellH = 6.8;
    for (let i = 0; i < tols.length; i++) {
      const col = i % 3, row = Math.floor(i / 3);
      const cx = tx + col * (cellW + 2);
      const cy = c4Body + 1.8 + row * (cellH + 1.5);
      pg.save();
      pg.setFillColor('#f6f8fb');
      pg.setStrokeColor('#dcdfe6');
      pg.setLineWidth(0.18);
      pg.roundRect(cx, cy, cellW, cellH, 0.8, 'B');
      pg.text(tols[i][0], cx + 1.8, cy + 2.6, 5.0, { color: '#5c6470', maxWidthMm: cellW - 3.2 });
      pg.text(tols[i][1], cx + 1.8, cy + 5.7, 6.4, { bold: true, color: '#111318' });
      pg.restore();
    }

    const noteY = c4Body + 21.8;
    pg.text('HINWEISE:', tx, noteY, 5.5, { bold: true, color: '#5c6470' });
    const defaultNote = 'Vor dem Zuschnitt Haut auf Narbenfehler prüfen. 1:1-Schablonen auf Blatt 2 mit 100 % Originalgröße drucken und am 50,0-mm-Kontrollbalken prüfen.';
    const noteText = opts.notes ? opts.notes : defaultNote;
    const lines = wrapTextToLines(noteText, tw - 17, 5.8, 3, false);
    lines.forEach((ln, idx) => {
      pg.text(ln, tx + 16.5, noteY + idx * 3.8, 5.8, { color: opts.notes ? '#111318' : '#4f5663' });
    });
  }
}

function drawSpecRows(pg, x, yStart, totalW, labelW, stepY, rows) {
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const y = yStart + i * stepY;
    if (i > 0) {
      pg.save();
      pg.setStrokeColor('#eceff4');
      pg.setLineWidth(0.15);
      pg.line(x, y - stepY * 0.58, x + totalW, y - stepY * 0.58);
      pg.restore();
    }
    pg.text(r.label, x, y, 5.8, { bold: true, color: '#5c6470', maxWidthMm: labelW - 1.5 });
    let vx = x + labelW;
    let avail = totalW - labelW;
    if (r.swatch) {
      pg.swatch(vx, y - 2.6, 3.1, r.swatch);
      vx += 4.5;
      avail -= 4.5;
    }
    pg.text(r.val, vx, y, 6.0, { color: '#111318', maxWidthMm: avail });
  }
}

// ---------- SEITE 2 (und ggf. SEITE 3): Exakte 1:1-Schablonen ----------
function draw1to1ScaleBannerAndRuler(pg, yTop = 22) {
  const h = 16.0;
  // Links: Maßstab-1:1-Warnbox
  const bx = 10, bw = 145;
  pg.save();
  pg.setFillColor('#fff8e6');
  pg.setStrokeColor('#c98200');
  pg.setLineWidth(0.32);
  pg.roundRect(bx, yTop, bw, h, 1.0, 'B');

  pg.setFillColor('#161920');
  pg.roundRect(bx + 2.5, yTop + 2.2, 27.5, 5.2, 0.8, 'f');
  pg.text('MASSSTAB 1:1', bx + 16.25, yTop + 5.9, 6.6, { bold: true, align: 'center', color: '#ffffff' });

  pg.text(
    'Drucken mit 100 % / Tatsächliche Größe (keine Seitenanpassung)',
    bx + 32.5, yTop + 6.0, 6.8, { bold: true, color: '#111318', maxWidthMm: bw - 34.5 }
  );
  pg.text(
    'Im Druckdialog „Skalierung: 100 %“ wählen! Vor Verwendung den 50,0-mm-Kontrollbalken und das 100-mm-Prüflineal rechts nachmessen.',
    bx + 2.8, yTop + 12.6, 5.5, { color: '#5e4300', maxWidthMm: bw - 5.5 }
  );
  pg.restore();

  // Rechts: Exakter 1:1-Kontrollmaßstab (0 – 100 mm) + hervorgehobener 50,0-mm-Kontrollbalken
  const rxBox = 158, rwBox = 129;
  pg.save();
  pg.setFillColor('#ffffff');
  pg.setStrokeColor('#161920');
  pg.setLineWidth(0.30);
  pg.roundRect(rxBox, yTop, rwBox, h, 1.0, 'B');

  const r0 = rxBox + 9.0; // Exakt 167,0 mm bis 267,0 mm -> 100,0000 mm
  const baseLineY = yTop + 4.4;
  pg.setStrokeColor('#111318');
  pg.setLineWidth(0.22);
  pg.line(r0, baseLineY, r0 + 100, baseLineY);

  for (let mm = 0; mm <= 100; mm++) {
    const x = r0 + mm;
    const is10 = mm % 10 === 0;
    const is5 = mm % 5 === 0;
    const tickH = is10 ? 3.2 : is5 ? 2.2 : 1.25;
    pg.setLineWidth(is10 ? 0.26 : is5 ? 0.18 : 0.10);
    pg.line(x, baseLineY, x, baseLineY + tickH);
    if (is10) {
      const lbl = mm === 100 ? '100 mm' : String(mm);
      pg.text(lbl, x, baseLineY + 6.0, 5.3, { bold: mm === 0 || mm === 50 || mm === 100, align: 'center', color: '#111318' });
    }
  }

  // Hervorgehobener 50,0-mm-Kontrollbalken (exakt r0 .. r0 + 50.0000 mm)
  const barY = yTop + 11.4, barH = 3.4;
  pg.setFillColor('#161920');
  pg.rect(r0, barY, 50.0, barH, 'f');
  pg.setStrokeColor('#161920');
  pg.setLineWidth(0.26);
  pg.line(r0, barY - 0.7, r0, barY + barH + 0.7);
  pg.line(r0 + 50.0, barY - 0.7, r0 + 50.0, barY + barH + 0.7);
  pg.text('50,0 mm KONTROLLBALKEN', r0 + 25.0, barY + 2.45, 5.4, { bold: true, align: 'center', color: '#ffffff' });
  pg.text('<- Sollmaß exakt 50,0 mm (Linealprüfung)', r0 + 52.5, barY + 2.4, 5.4, { bold: true, color: '#1f5fd6' });
  pg.restore();
}

function computeTipSegments1to1(lay, sa) {
  const holeCols = [...new Set(lay.holes.map((h) => round2(h.s)))].sort((a, b) => a - b);
  const sStart = holeCols.length
    ? Math.max(0, Math.min(holeCols[0] - 25, lay.tipStart - 16))
    : Math.max(0, Math.min(lay.tipStart - 35, lay.L - 165));
  const sEnd = lay.L;
  const maxSingleSpan = Math.min(265, 268 - sa);
  if (sEnd - sStart <= maxSingleSpan) {
    return [{ s0: round1(sStart), s1: sEnd, passLeft: null, passRight: null }];
  }
  // Bei extrem langen Lochreihen (> 265 mm) in 2 exakt passmarkierte 1:1-Segmente teilen
  let sSplit = round1((sStart + sEnd) / 2);
  for (let delta = 0; delta <= 25; delta += 1.5) {
    for (const cand of [sSplit + delta, sSplit - delta]) {
      if (holeCols.every((hs) => Math.abs(hs - cand) >= lay.holeD + 3)) {
        sSplit = round1(cand);
        delta = 999;
        break;
      }
    }
  }
  return [
    { s0: round1(sStart), s1: Math.min(sEnd, sSplit + 7), passLeft: null, passRight: sSplit },
    { s0: Math.max(0, sSplit - 7), s1: sEnd, passLeft: sSplit, passRight: null },
  ];
}

// Zeichnet ein 1:1-Segment der Spitzen- & Lochschablone (1,0000 mm = 1,0000 mm ohne Skalierungsfaktor!)
function drawTipSegment1to1(pg, st, lay, seg, xBox, yBox, wBox, hBox, title, sa) {
  const saHint = sa > 0 ? ` · Zugabe +${fmt(sa)} mm (gestrichelt)` : '';
  const bodyTop = drawCardShell(
    pg, xBox, yBox, wBox, hBox,
    title,
    `MASSSTAB 1:1 · s = ${fmt(seg.s0)} – ${fmt(seg.s1)} mm ab Steg${saHint}`
  );

  const segLen = seg.s1 - seg.s0;
  const rightExtra = seg.s1 >= lay.L - 0.01 ? sa : 0;
  const xOrigin = xBox + Math.max(7, (wBox - (segLen + rightExtra)) / 2);
  const bodyH = hBox - (bodyTop - yBox);
  const yCenter = bodyTop + (bodyH - 4.0) / 2 + 0.6;

  // 1:1-Koordinatenabbildung (Faktor = exakt 1.0!)
  const X1 = (s) => xOrigin + (s - seg.s0);
  const Y1 = (w) => yCenter + w;

  const stitchPaths = computeStitchPaths2D(st, lay);
  const studPos = computeStudPositions(st, lay);

  // Naht-/Zuschnittzugabe (gestrichelt, exakt +sa mm Normalenabstand)
  if (sa > 0) {
    const basePoly = buildStrapPolygon(lay, seg.s0, seg.s1, 3, 0.35);
    const offPoly = offsetClosedPolygonOutward(basePoly, sa)
      .filter(([s]) => (seg.s0 > 0 ? s >= seg.s0 - 0.05 : true) && (seg.s1 < lay.L - 0.05 ? s <= seg.s1 + 0.05 : true))
      .map(([s, w]) => [X1(s), Y1(w)]);
    if (offPoly.length > 2) {
      pg.save();
      pg.setStrokeColor('#7b8390');
      pg.setLineWidth(0.20);
      pg.setDash([2.4, 1.4]);
      pg.polyline(offPoly, seg.s0 <= 0.01 && seg.s1 >= lay.L - 0.01, 'S');
      pg.restore();
    }
  }

  // Netto-Schnittkontur 1:1
  const netPoly = buildStrapPolygon(lay, seg.s0, seg.s1, 3, 0.3).map(([s, w]) => [X1(s), Y1(w)]);
  pg.save();
  pg.setFillColor('#ffffff');
  pg.setStrokeColor('#111318');
  pg.setLineWidth(0.42);
  pg.setDash([]);
  pg.polyline(netPoly, true, 'B');
  pg.restore();

  // Bruchkanten an abgeschnittenen Enden
  if (seg.s0 > 0.05) pg.breakLineV(X1(seg.s0), Y1(-lay.h - sa), Y1(lay.h + sa));
  if (seg.s1 < lay.L - 0.05) pg.breakLineV(X1(seg.s1), Y1(-lay.h - sa), Y1(lay.h + sa));

  // Mittelachse (w = 0)
  pg.save();
  pg.setStrokeColor('#98a1ae');
  pg.setLineWidth(0.14);
  pg.setDash([5.0, 1.4, 0.8, 1.4]);
  pg.line(X1(seg.s0) - 3, Y1(0), X1(seg.s1) + rightExtra + 3, Y1(0));
  pg.restore();

  // Zierrille 1:1
  if (st.strap.crease) {
    const cd = +st.strap.creaseDist || 2.5;
    const cs0 = Math.max(seg.s0, 2);
    const cs1 = Math.min(seg.s1, lay.tipStart - 2);
    if (cs1 > cs0) {
      pg.save();
      pg.setStrokeColor('#7c8594');
      pg.setLineWidth(0.16);
      pg.setDash([]);
      pg.line(X1(cs0), Y1(-lay.h + cd), X1(cs1), Y1(-lay.h + cd));
      pg.line(X1(cs0), Y1(lay.h - cd), X1(cs1), Y1(lay.h - cd));
      pg.restore();
    }
  }

  // Nahtlinie 1:1 (geclippt auf Segment)
  if (stitchPaths.length) {
    pg.save();
    pg.clipRect(X1(seg.s0), Y1(-lay.h - 1), segLen + 0.5, lay.W + 2);
    pg.setStrokeColor('#8f5d16');
    pg.setLineWidth(0.22);
    pg.setDash([Math.max(1.2, st.stitch.length * 0.7), Math.max(0.6, st.stitch.length * 0.3)]);
    for (const p of stitchPaths) {
      pg.polyline(p.map(([s, w]) => [X1(s), Y1(w)]), false, 'S');
    }
    pg.restore();
  }

  // Spitzenbeginn & ggf. Endkappe markieren
  if (lay.tipStart >= seg.s0 + 2 && lay.tipStart <= seg.s1 - 1.5) {
    pg.save();
    pg.setStrokeColor('#8a93a2');
    pg.setLineWidth(0.16);
    pg.setDash([1.2, 1.0]);
    pg.line(X1(lay.tipStart), Y1(-lay.h), X1(lay.tipStart), Y1(lay.h));
    pg.restore();
  }
  if (st.tipCap.enabled) {
    const sCap = lay.L - Math.min(+st.tipCap.length || 20, lay.L * 0.3);
    if (sCap >= seg.s0 && sCap <= seg.s1) {
      pg.save();
      pg.setStrokeColor('#1f5fd6');
      pg.setLineWidth(0.24);
      pg.setDash([2.0, 1.0]);
      const [lo, hi] = lay.prof(sCap);
      pg.line(X1(sCap), Y1(lo - 0.5), X1(sCap), Y1(hi + 0.5));
      pg.text(`Endkappe (${fmt(lay.L - sCap)} mm)`, X1(sCap) - 1, Y1(hi + sa) + 4.4, 5.1, { align: 'right', color: '#1f5fd6' });
      pg.restore();
    }
  }

  // Ziernieten im Segmentbereich 1:1 mit Fadenkreuz
  for (const [s, w] of studPos) {
    if (s < seg.s0 || s > seg.s1) continue;
    pg.save();
    pg.setStrokeColor('#5c6470');
    pg.setLineWidth(0.18);
    pg.setDash([1.0, 0.8]);
    pg.circle(X1(s), Y1(w), st.studs.size / 2, 'S');
    pg.restore();
    pg.crosshair(X1(s), Y1(w), 1.6, '#5c6470', 0.14);
  }

  // Alle Gürtellöcher 1:1 in exakter Größe, Form, mit Fadenkreuz und Koordinaten ab Steg & ab Spitze
  const segHoles = lay.holes.filter((h) => h.s >= seg.s0 - 0.1 && h.s <= seg.s1 + 0.1);
  const allCols = [...new Set(lay.holes.map((h) => round2(h.s)))].sort((a, b) => a - b);
  const segCols = [...new Set(segHoles.map((h) => round2(h.s)))].sort((a, b) => a - b);
  const tightSpacing = st.holes.spacing < 22;

  for (const ho of segHoles) {
    const hx = X1(ho.s), hy = Y1(ho.w);
    if (st.holes.eyelets) {
      pg.save();
      pg.setStrokeColor('#6b7280');
      pg.setLineWidth(0.16);
      pg.setDash([1.0, 0.8]);
      drawHoleShape(pg, hx, hy, (lay.holeD + 1.4) / 2, st.holes.shape, 1, 'S');
      pg.restore();
    }
    pg.save();
    pg.setFillColor('#ffffff');
    pg.setStrokeColor('#111318');
    pg.setLineWidth(0.36);
    pg.setDash([]);
    drawHoleShape(pg, hx, hy, lay.holeD / 2, st.holes.shape, 1, 'B');
    pg.restore();
    pg.crosshair(hx, hy, lay.holeD / 2 + 1.8, '#1f5fd6', 0.16);
  }

  for (let idx = 0; idx < segCols.length; idx++) {
    const hs = segCols[idx];
    const globalIdx = allCols.findIndex((c) => Math.abs(c - hs) < 0.05);
    const isCenter = Math.abs(hs - lay.sC) < 0.25;
    const hx = X1(hs);
    const stagger = tightSpacing && (idx % 2 === 1) ? 3.8 : 0;

    const topTickEnd = Y1(-lay.h - sa) - 2.2 - stagger;
    const botTickEnd = Y1(lay.h + sa) + 2.2 + stagger;

    pg.save();
    pg.setStrokeColor(isCenter ? '#1f5fd6' : '#8c94a0');
    pg.setLineWidth(isCenter ? 0.22 : 0.14);
    pg.setDash([]);
    pg.line(hx, Y1(-lay.h) - 0.8, hx, topTickEnd);
    pg.line(hx, Y1(lay.h) + 0.8, hx, botTickEnd);
    pg.restore();

    const holeTag = isCenter ? `L${globalIdx + 1} [M]` : `L${globalIdx + 1}`;
    pg.text(holeTag, hx, topTickEnd - 3.6, 5.4, { bold: true, align: 'center', color: isCenter ? '#1f5fd6' : '#111318' });
    pg.text(`${fmt(hs)}`, hx, topTickEnd - 0.6, 5.2, { bold: isCenter, align: 'center', color: '#394150' });
    pg.text(`${fmt(lay.L - hs)}`, hx, botTickEnd + 3.2, 5.2, { bold: isCenter, align: 'center', color: '#111318' });
  }

  // Legende für Koordinatenzeilen links neben den Lochmarken
  if (segCols.length) {
    const minLeft = seg.passLeft != null ? X1(seg.passLeft) - 22 : X1(segCols[0]) - 12;
    if (minLeft >= xBox + 18) {
      pg.text('ab Steg (mm):', minLeft, Y1(-lay.h - sa) - 2.8, 5.0, { align: 'right', color: '#5c6470' });
      pg.text('ab Spitze (mm):', minLeft, Y1(lay.h + sa) + 5.4, 5.0, { align: 'right', color: '#5c6470' });
    } else {
      pg.text('Oben: mm ab Steg · Unten: mm ab Spitze', xBox + wBox - 3.0, yBox + hBox - 1.8, 5.0, { align: 'right', color: '#5c6470' });
    }
  }

  // Spitzen-Nullpunkt rechts beschriften
  if (seg.s1 >= lay.L - 0.01) {
    const tipX = X1(lay.L);
    pg.save();
    pg.setStrokeColor('#111318');
    pg.setLineWidth(0.16);
    pg.line(tipX, Y1(-lay.h - sa) - 1.5, tipX, Y1(lay.h + sa) + 1.5);
    pg.restore();
    pg.text(`Spitze 0,0`, tipX, Y1(-lay.h - sa) - 2.4, 5.2, { bold: true, align: 'center', color: '#111318' });
    pg.text(`(${fmt(lay.L)} ab Steg)`, tipX, Y1(lay.h + sa) + 5.2, 4.9, { align: 'center', color: '#5c6470' });
  }

  // Passmarken A bei geteilter Schablone (jeweils zur freien Außenseite beschriftet -> null Konflikt mit Löchern oder Kopfzeile)
  if (seg.passRight != null) {
    pg.passmark(X1(seg.passRight), Y1(-lay.h - sa - 3.2), 'Passmarke A', 'right');
    pg.passmark(X1(seg.passRight), Y1(lay.h + sa + 3.2), 'Passmarke A', 'right');
  }
  if (seg.passLeft != null) {
    pg.passmark(X1(seg.passLeft), Y1(-lay.h - sa - 3.2), 'Passmarke A', 'left');
    pg.passmark(X1(seg.passLeft), Y1(lay.h + sa + 3.2), 'Passmarke A', 'left');
  }

  // Fußzeile der Schablonenkarte mit Lochspezifikation
  const holeSummary = lay.holes.length
    ? `Lochbild: ${allCols.length} Pos.${+st.holes.rows === 2 ? ' × 2 Reihen (Abst. ' + fmt(st.holes.rowGap) + ' mm)' : ''} · ${HOLE_SHAPES[st.holes.shape] || st.holes.shape} Ø ${fmt(lay.holeD)} mm · Abstand ${fmt(st.holes.spacing)} mm · Mittelloch [M] = ${fmt(lay.sC)} mm (${fmt(lay.L - lay.sC)} mm ab Spitze)`
    : `Ausführung ohne Dornlöcher · Spitzenform: ${TIP_NAMES[st.strap.tipShape] || st.strap.tipShape} · Nettobreite ${fmt(lay.W)} mm`;
  pg.text(holeSummary, xBox + 3.0, yBox + hBox - 1.8, 5.2, { color: '#4f5663', maxWidthMm: wBox - 6 });
}

// Zeichnet die 1:1-Schablone für Schnallen-Umschlag, Falzlinie (s = 0), Dornschlitz, Befestigungen & Schlaufen
function drawBuckleFlap1to1(pg, st, lay, xBox, yBox, wBox, hBox, sa) {
  const K = st.keepers;
  const keeperEnd = (K.count | 0) > 0
    ? K.offset + (K.count | 0) * K.width + ((K.count | 0) - 1) * K.spacing
    : 0;
  const maxStrapRight = Math.max(40, 256 - lay.F - sa);
  const strapRight = Math.min(maxStrapRight, Math.max(lay.F + 40, keeperEnd + 16, 65));

  const bodyTop = drawCardShell(
    pg, xBox, yBox, wBox, hBox,
    '1:1 SCHABLONE B · SCHNALLEN-UMSCHLAG, DORNSCHLITZ & BEFESTIGUNG',
    `ECHTER MASSSTAB 1:1 · Umschlag -${fmt(lay.F)} mm bis Riemen +${fmt(strapRight)} mm (Falz bei s = 0)`
  );

  const totalLen = lay.F + strapRight;
  const xFold = xBox + Math.max(12 + lay.F + sa, (wBox - totalLen) / 2 + lay.F);
  const yCenter = bodyTop + (hBox - (bodyTop - yBox)) / 2 + 0.5;

  // Exakt 1:1 um s = 0 (Falzlinie / Stegmitte)
  const X1 = (s) => xFold + s;
  const Y1 = (w) => yCenter + w;

  // Gestrichelte Zuschnittzugabe (+sa mm an Umschlagende, Ober- und Unterkante)
  if (sa > 0) {
    pg.save();
    pg.setStrokeColor('#7b8390');
    pg.setLineWidth(0.20);
    pg.setDash([2.4, 1.4]);
    pg.polyline([
      [X1(strapRight), Y1(-lay.h - sa)],
      [X1(-lay.F - sa), Y1(-lay.h - sa)],
      [X1(-lay.F - sa), Y1(lay.h + sa)],
      [X1(strapRight), Y1(lay.h + sa)],
    ], false, 'S');
    pg.restore();
  }

  // Netto-Riemenumriss 1:1 (-F .. +strapRight)
  pg.save();
  pg.setFillColor('#ffffff');
  pg.setStrokeColor('#111318');
  pg.setLineWidth(0.42);
  pg.setDash([]);
  pg.rect(X1(-lay.F), Y1(-lay.h), totalLen, lay.W, 'B');
  pg.restore();

  // Bruchkante rechts Richtung Riemenmitte
  pg.breakLineV(X1(strapRight), Y1(-lay.h - sa), Y1(lay.h + sa));

  // Mittelachse (w = 0)
  pg.save();
  pg.setStrokeColor('#98a1ae');
  pg.setLineWidth(0.14);
  pg.setDash([5.0, 1.4, 0.8, 1.4]);
  pg.line(X1(-lay.F - sa - 3), Y1(0), X1(strapRight + 3), Y1(0));
  pg.restore();

  // Falzlinie bei s = 0 (Strichpunktlinie)
  pg.save();
  pg.setStrokeColor('#1f5fd6');
  pg.setLineWidth(0.30);
  pg.setDash([4.0, 1.2, 0.7, 1.2]);
  pg.line(X1(0), Y1(-lay.h - sa - 3.5), X1(0), Y1(lay.h + sa + 3.5));
  pg.restore();
  pg.text('s = 0 · FALZLINIE / STEG', X1(0), Y1(-lay.h - sa) - 4.4, 5.4, { bold: true, align: 'center', color: '#1f5fd6' });

  // Gefaltetes Umschlag-Ende auf der Riemenseite (+F)
  if (lay.F <= strapRight) {
    pg.save();
    pg.setStrokeColor('#6b7280');
    pg.setLineWidth(0.20);
    pg.setDash([2.0, 1.2]);
    pg.line(X1(lay.F), Y1(-lay.h), X1(lay.F), Y1(lay.h));
    pg.restore();
    const nearKeeper = Math.abs(keeperEnd - lay.F) < 18;
    pg.text(
      `Umschlag-Ende (+${fmt(lay.F)})`,
      X1(lay.F) + (nearKeeper ? 1.5 : 0),
      Y1(-lay.h - sa) - (nearKeeper ? 4.4 : 1.5),
      5.0,
      { align: nearKeeper ? 'left' : 'center', color: '#5c6470' }
    );
  }

  // Dornschlitz zentriert auf s = 0 (Länge ~16 mm, Breite prongThickness + 1,5 mm)
  if (lay.hasProng) {
    const slotL = 16.0;
    const slotW = round1((+st.buckle.prongThickness || 2.6) + 1.5);
    const ys = st.buckle.type === 'doppeldorn'
      ? (+st.holes.rows === 2 ? [-st.holes.rowGap / 2, st.holes.rowGap / 2] : [-lay.Hi * 0.22, lay.Hi * 0.22])
      : [0];
    for (const yw of ys) {
      pg.save();
      pg.setFillColor('#ffffff');
      pg.setStrokeColor('#111318');
      pg.setLineWidth(0.38);
      pg.setDash([]);
      pg.stadium(X1(0), Y1(yw), slotL, slotW, 'B');
      pg.restore();
      pg.crosshair(X1(-slotL / 2 + slotW / 2), Y1(yw), 1.4, '#1f5fd6', 0.14);
      pg.crosshair(X1(slotL / 2 - slotW / 2), Y1(yw), 1.4, '#1f5fd6', 0.14);
    }
    pg.text(
      `Dornschlitz ${ys.length > 1 ? '2× ' : ''}${fmtExact1(slotL)} × ${fmtExact1(slotW)} mm`,
      X1(0), Y1(lay.h + sa) + 3.4, 5.2, { bold: true, align: 'center', color: '#111318' }
    );
  } else {
    pg.text(
      `Kein Dornschlitz (${BUCKLE_NAMES[st.buckle.type] || st.buckle.type})`,
      X1(0), Y1(lay.h + sa) + 3.4, 5.1, { align: 'center', color: '#6b7280' }
    );
  }

  // Schlaufen-Sitzmarkierungen (auf Riemenseite s > 0)
  for (let i = 0; i < (K.count | 0); i++) {
    const sk0 = K.offset + i * (K.width + K.spacing);
    const sk1 = sk0 + K.width;
    if (sk0 >= strapRight) break;
    const xk0 = X1(sk0), xk1 = X1(Math.min(strapRight, sk1));
    pg.save();
    pg.setStrokeColor('#1f5fd6');
    pg.setLineWidth(0.24);
    pg.setDash([1.8, 1.0]);
    pg.rect(xk0, Y1(-lay.h - 1.5), xk1 - xk0, lay.W + 3.0, 'S');
    pg.restore();
    pg.text(`Schlaufe ${i + 1} (${fmt(sk0)}–${fmt(sk1)})`, (xk0 + xk1) / 2, Y1(-lay.h - sa) - 1.5, 5.0, { align: 'center', color: '#1f5fd6' });
  }

  // Befestigungs-Stanzmarken (2× Chicago-Schraube / Hohlniete oder Quernaht) auf Umschlag UND Riemen
  if (st.strap.attach === 'schrauben' || st.strap.attach === 'nieten') {
    const isScrew = st.strap.attach === 'schrauben';
    const punchD = isScrew ? 3.5 : 3.0;
    const headD = isScrew ? 8.5 : 6.5;
    let centers;
    if (lay.W >= 30) {
      const sF = Math.max(12, lay.F - 11);
      const wOff = Math.round(lay.W * 0.22 * 2) / 2;
      centers = [[sF, -wOff], [sF, wOff]];
    } else {
      const s1 = Math.max(11, lay.F - 22);
      const s2 = Math.max(s1 + 7, lay.F - 9);
      centers = [[s1, 0], [s2, 0]];
    }
    for (const sign of [-1, 1]) {
      for (const [sF, wF] of centers) {
        if (sign > 0 && sF > strapRight - 2) continue;
        const cx = X1(sign * sF), cy = Y1(wF);
        pg.save();
        pg.setStrokeColor('#8a93a2');
        pg.setLineWidth(0.14);
        pg.setDash([1.0, 0.8]);
        pg.circle(cx, cy, headD / 2, 'S');
        pg.setFillColor('#ffffff');
        pg.setStrokeColor('#111318');
        pg.setLineWidth(0.34);
        pg.setDash([]);
        pg.circle(cx, cy, punchD / 2, 'B');
        pg.restore();
        pg.crosshair(cx, cy, punchD / 2 + 1.5, '#d9480f', 0.16);
      }
    }
    const sLabel = centers[0][0] === centers[1][0]
      ? `s = ±${fmt(centers[0][0])} mm, w = ±${fmt(Math.abs(centers[0][1]))} mm`
      : `s = ±${fmt(centers[0][0])} / ±${fmt(centers[1][0])} mm`;
    pg.text(
      `Stanzung: 2× ${isScrew ? 'Chicago-Schraube' : 'Hohlniete'} Ø ${fmtExact1(punchD)} mm (${sLabel})`,
      xBox + 3.0, yBox + hBox - 2.0, 5.3, { color: '#4f5663' }
    );
  } else if (st.strap.attach === 'naht') {
    const sN = Math.max(6, lay.F - 7);
    const d = st.stitch.enabled ? st.stitch.distance : 3;
    for (const sign of [-1, 1]) {
      pg.save();
      pg.setStrokeColor('#8f5d16');
      pg.setLineWidth(0.28);
      pg.setDash([2.0, 1.0]);
      pg.line(X1(sign * sN), Y1(-lay.h + d), X1(sign * sN), Y1(lay.h - d));
      pg.restore();
    }
    pg.text(`Quernaht bei s = ±${fmt(sN)} mm ab Falzlinie`, xBox + 3.0, yBox + hBox - 2.0, 5.3, { color: '#4f5663' });
  } else {
    pg.text('Schnallenbefestigung verdeckt / geklebt (keine Stanzlöcher im Umschlag)', xBox + 3.0, yBox + hBox - 2.0, 5.3, { color: '#4f5663' });
  }

  // 1:1-Maßkette Umschlag links (-F .. 0) und Überdeckung rechts (0 .. +F) mit sauberem Abstand unter Dornschlitz-Label
  const dimFlapY = Y1(lay.h + sa) + 6.4;
  pg.dimH(X1(-lay.F), X1(0), dimFlapY, `Umschlag ${fmt(lay.F)} mm`, Y1(lay.h), Y1(lay.h), { fontSize: 5.3, belowLine: true });
  if (lay.F <= strapRight) {
    pg.dimH(X1(0), X1(lay.F), dimFlapY, `Überdeckung ${fmt(lay.F)} mm`, Y1(lay.h), Y1(lay.h), { fontSize: 5.3, belowLine: true });
  }
}

// ---------- Optionale Zusatzseite: Größentabelle (Size Grading Sheet) im PDF ----------
function renderSizeGradingPages(st, baseLay, rows, opts, dateStr, startPageIdx, totalPages) {
  const sa = opts.seamAllowance;
  const maxPerPage = 13;
  const chunks = [];
  for (let i = 0; i < rows.length; i += maxPerPage) chunks.push(rows.slice(i, i + maxPerPage));
  if (!chunks.length) chunks.push([]);

  return chunks.map((chunk, cIdx) => {
    const pg = new PdfPage();
    drawHeaderBar(pg, st, baseLay, 'GRÖSSENTABELLE · SIZE GRADING', dateStr, startPageIdx + cIdx, totalPages);

    // Stammdaten-Streifen
    const infoY = 22, infoH = 12.5;
    pg.save();
    pg.setFillColor('#f6f8fb');
    pg.setStrokeColor('#c4cbd6');
    pg.setLineWidth(0.24);
    pg.rect(10, infoY, 277, infoH, 'B');
    const summaryItems = [
      ['Riemenbreite Netto / Brutto', `${fmt(baseLay.W)} / ${fmt(baseLay.W + 2 * sa)} mm`],
      ['Materialstärke', `${fmt(baseLay.t)} mm`],
      ['Umschlag F', `${fmt(baseLay.F)} mm`],
      ['Spitzenüberstand / Form', `${fmt(st.strap.tipBeyond)} mm (${TIP_NAMES[st.strap.tipShape] || st.strap.tipShape})`],
      ['Naht-/Zuschnittzugabe', `${fmt(sa)} mm umlaufend`],
      ['Lochbild', st.holes.count > 0 ? `${st.holes.count}× Ø ${fmt(baseLay.holeD)} mm @ ${fmt(st.holes.spacing)} mm` : 'Ohne Löcher'],
    ];
    const sw = 277 / summaryItems.length;
    summaryItems.forEach(([lbl, val], idx) => {
      const sx = 10 + idx * sw;
      if (idx > 0) {
        pg.setStrokeColor('#dcdfe6');
        pg.setLineWidth(0.18);
        pg.line(sx, infoY + 1.5, sx, infoY + infoH - 1.5);
      }
      pg.text(lbl, sx + 2.5, infoY + 4.4, 5.2, { bold: true, color: '#5c6470', maxWidthMm: sw - 4 });
      pg.text(val, sx + 2.5, infoY + 9.4, 6.4, { bold: true, color: '#111318', maxWidthMm: sw - 4 });
    });
    pg.restore();

    // Größentabelle
    const tblH = Math.min(112, 16 + chunk.length * 7.2);
    const tblBody = drawCardShell(
      pg, 10, 37, 277, tblH,
      `GRADIERUNGSTABELLE (${rows.length} GRÖSSEN)`,
      'Alle Längen- und Positionsmaße in Millimetern (mm)'
    );

    const cols = [
      { label: 'GRÖSSE',           w: 22, align: 'left' },
      { label: 'BUNDMASS sC',      w: 24, align: 'right' },
      { label: 'GESAMT L AB STEG', w: 28, align: 'right' },
      { label: 'ZUSCHNITT NETTO',  w: 28, align: 'right' },
      { label: 'ZUSCHNITT BRUTTO', w: 30, align: 'right', accent: true },
      { label: 'BREITE BRUTTO',    w: 24, align: 'right' },
      { label: '1. LOCH',          w: 21, align: 'right' },
      { label: 'MITTELLOCH',       w: 23, align: 'right' },
      { label: 'LETZTES LOCH',     w: 23, align: 'right' },
      { label: 'SPITZENBEGINN',    w: 24, align: 'right' },
      { label: 'LÖCHER',           w: 15, align: 'right' },
      { label: 'NIETEN',           w: 15, align: 'right' },
    ];

    let cx = 10;
    const headY = tblBody + 4.5;
    pg.save();
    pg.setFillColor('#f3f5f8');
    pg.rect(10.2, tblBody + 0.2, 276.6, 6.4, 'f');
    for (const c of cols) {
      const tx = c.align === 'right' ? cx + c.w - 2.2 : cx + 2.5;
      pg.text(c.label, tx, headY, 5.3, { bold: true, align: c.align, color: c.accent ? '#1f5fd6' : '#4f5663' });
      cx += c.w;
    }
    pg.setStrokeColor('#c5ccd6');
    pg.setLineWidth(0.22);
    pg.line(10, tblBody + 6.6, 287, tblBody + 6.6);
    pg.restore();

    chunk.forEach((r, rIdx) => {
      const ryTop = tblBody + 6.6 + rIdx * 7.0;
      const ryText = ryTop + 4.7;
      const isBase = Math.abs(r.sizeMm - baseLay.sC) < 0.5;
      pg.save();
      if (isBase) {
        pg.setFillColor('#e9f1ff');
        pg.rect(10.2, ryTop, 276.6, 7.0, 'f');
      } else if (rIdx % 2 === 1) {
        pg.setFillColor('#fafbfd');
        pg.rect(10.2, ryTop, 276.6, 7.0, 'f');
      }
      pg.setStrokeColor('#e5e8ef');
      pg.setLineWidth(0.15);
      pg.line(10, ryTop + 7.0, 287, ryTop + 7.0);

      const vals = [
        `${fmt(r.sizeCm)} cm${isBase ? ' *' : ''}`,
        fmt(r.sizeMm),
        fmt(r.totalLen),
        fmt(r.cutLen),
        fmt(r.cutLenWithAllowance),
        fmt(baseLay.W + 2 * sa),
        r.holeFirst != null ? fmt(r.holeFirst) : '–',
        r.holeCenter != null ? fmt(r.holeCenter) : '–',
        r.holeLast != null ? fmt(r.holeLast) : '–',
        fmt(r.tipStart),
        String(r.holesCount),
        String(r.studCount),
      ];
      let xCol = 10;
      vals.forEach((v, ci) => {
        const c = cols[ci];
        const tx = c.align === 'right' ? xCol + c.w - 2.2 : xCol + 2.5;
        pg.text(v, tx, ryText, 6.3, {
          bold: isBase || ci === 0 || ci === 4,
          align: c.align,
          color: c.accent ? '#1f5fd6' : '#111318',
        });
        xCol += c.w;
      });
      pg.restore();
    });

    // Visueller Größenvergleich unten (falls Platz vorhanden)
    const diagY = 37 + tblH + 3.5;
    const maxDiagH = 202 - diagY;
    const availDiagH = Math.min(maxDiagH, 13 + chunk.length * 5.6);
    if (maxDiagH >= 28 && chunk.length >= 2) {
      const dBody = drawCardShell(
        pg, 10, diagY, 277, availDiagH,
        'PROPORTIONALER LÄNGENVERGLEICH (AUSGERICHTET AM STEG s = 0)',
        '* Basisgröße des aktuellen Entwurfs'
      );
      const maxLen = Math.max(...chunk.map((r) => r.totalLen + baseLay.F));
      const dk = 225 / Math.max(200, maxLen);
      const ox = 28 + baseLay.F * dk;
      const bandSpace = availDiagH - (dBody - diagY) - 4;
      const step = Math.min(5.2, bandSpace / chunk.length);
      const barH = Math.max(1.8, Math.min(3.2, step * 0.62));

      pg.save();
      pg.setStrokeColor('#1f5fd6');
      pg.setLineWidth(0.20);
      pg.setDash([1.5, 1.0]);
      pg.line(ox, dBody + 1.5, ox, diagY + availDiagH - 2);
      pg.restore();

      chunk.forEach((r, idx) => {
        const by = dBody + 2.5 + idx * step;
        const isBase = Math.abs(r.sizeMm - baseLay.sC) < 0.5;
        pg.text(`${fmt(r.sizeCm)}`, 22, by + barH * 0.82, 5.2, { bold: isBase, align: 'right', color: isBase ? '#1f5fd6' : '#4f5663' });
        pg.save();
        pg.setFillColor('#eef1f6');
        pg.setStrokeColor('#9aa2ae');
        pg.setLineWidth(0.14);
        pg.rect(ox - baseLay.F * dk, by, baseLay.F * dk, barH, 'B');
        pg.setFillColor(isBase ? '#cfe0ff' : mixHexWithWhite(st.leather.color, 0.22));
        pg.setStrokeColor(isBase ? '#1f5fd6' : '#2d333d');
        pg.setLineWidth(isBase ? 0.24 : 0.16);
        pg.rect(ox, by, r.totalLen * dk, barH, 'B');
        if (r.holeCenter != null) {
          pg.setFillColor('#111318');
          pg.circle(ox + r.holeCenter * dk, by + barH / 2, 0.42, 'f');
        }
        pg.restore();
        pg.text(`${fmt(r.cutLenWithAllowance)} mm Brutto`, ox + r.totalLen * dk + 2.2, by + barH * 0.82, 4.9, { color: '#4f5663' });
      });
    }

    return pg;
  });
}

// ---------- Öffentliche API: Größentabellen-Daten & CSV ----------
function normalizeSizesList(st, sizes) {
  const raw = Array.isArray(sizes) && sizes.length ? sizes : [800, 850, 900, 950, 1000, 1050, 1100];
  const valid = [...new Set(raw.map((v) => +v).filter((v) => Number.isFinite(v) && v > 0))].sort((a, b) => a - b);
  return valid.length ? valid : [(st && st.strap && +st.strap.size) || 950];
}

export function buildSizeTableData(st, sizes, opts = {}) {
  const base = normalizeState(st);
  const sa = Number.isFinite(+opts?.seamAllowance) ? Math.max(0, +opts.seamAllowance) : 3;
  const sortedSizes = normalizeSizesList(base, sizes);

  return sortedSizes.map((sizeMm) => {
    const sCopy = JSON.parse(JSON.stringify(base));
    sCopy.strap.size = sizeMm;
    const lay = computeLayout2D(sCopy);
    const holeCols = [...new Set(lay.holes.map((h) => round2(h.s)))].sort((a, b) => a - b);

    let holeFirst = null, holeCenter = null, holeLast = null;
    if (holeCols.length > 0) {
      holeFirst = round1(holeCols[0]);
      holeLast = round1(holeCols[holeCols.length - 1]);
      if (holeCols.length % 2 === 1) {
        holeCenter = round1(holeCols[(holeCols.length - 1) / 2]);
      } else {
        const m = holeCols.length / 2;
        holeCenter = round1((holeCols[m - 1] + holeCols[m]) / 2);
      }
    }

    const totalLen = round1(lay.L);
    const cutLen = round1(lay.L + lay.F);
    const cutLenWithAllowance = round1(cutLen + 2 * sa);

    return {
      sizeCm: +(sizeMm / 10).toFixed(1),
      sizeMm: round1(sizeMm),
      totalLen,
      cutLen,
      cutLenWithAllowance,
      tipStart: round1(lay.tipStart),
      holeFirst,
      holeCenter,
      holeLast,
      holesCount: lay.holes.length,
      studCount: computeStudCount(sCopy, lay),
    };
  });
}

function csvCell(val) {
  const s = String(val ?? '');
  if (/[;"\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildSizeTableCSV(st, sizes, opts = {}) {
  const S = normalizeState(st);
  const sa = Number.isFinite(+opts?.seamAllowance) ? Math.max(0, +opts.seamAllowance) : 3;
  const rows = buildSizeTableData(S, sizes, { ...opts, seamAllowance: sa });
  const lay = computeLayout2D(S);
  const mat = MATERIALS[S.leather.material] || { name: S.leather.material };
  const bFin = finishInfo(S.buckle.finish, S.buckle.color);
  const cwName = (S.colorways && S.colorways[S.activeCw] && S.colorways[S.activeCw].name) || 'Colorway 1';
  const dateStr = formatDateDE(opts?.date);

  const lines = [
    ['GÜRTEL STUDIO – GRÖSSENTABELLE (SIZE GRADING)'],
    ['Modell', S.name || 'Mein Gürtel', 'Colorway', cwName, 'Datum', dateStr],
    ['Obermaterial', `${mat.name} (${(S.leather.color || '').toUpperCase()})`, 'Schnalle', `${BUCKLE_NAMES[S.buckle.type] || S.buckle.type} (${bFin.name})`],
    ['Riemenbreite Netto (mm)', fmt(lay.W), 'Riemenbreite Brutto (mm)', fmt(lay.W + 2 * sa), 'Materialstärke (mm)', fmt(lay.t)],
    ['Umschlaglänge F (mm)', fmt(lay.F), 'Spitzenüberstand (mm)', fmt(S.strap.tipBeyond), 'Naht-/Zuschnittzugabe (mm)', fmt(sa)],
    [],
    [
      'Größe (cm)',
      'Gürtelgröße Steg–Mitte (mm)',
      'Gesamtlänge ab Steg (mm)',
      'Zuschnittlänge Netto (mm)',
      'Zuschnittlänge Brutto inkl. Zugabe (mm)',
      'Spitzenbeginn ab Steg (mm)',
      '1. Loch ab Steg (mm)',
      'Mittelloch ab Steg (mm)',
      'Letztes Loch ab Steg (mm)',
      'Löcher (Stk)',
      'Ziernieten (Stk)',
    ],
  ];

  for (const r of rows) {
    lines.push([
      fmt(r.sizeCm),
      fmt(r.sizeMm),
      fmt(r.totalLen),
      fmt(r.cutLen),
      fmt(r.cutLenWithAllowance),
      fmt(r.tipStart),
      r.holeFirst != null ? fmt(r.holeFirst) : '–',
      r.holeCenter != null ? fmt(r.holeCenter) : '–',
      r.holeLast != null ? fmt(r.holeLast) : '–',
      String(r.holesCount),
      String(r.studCount),
    ]);
  }

  return '\uFEFF' + lines.map((row) => row.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

// ---------- Seite 2: Hersteller-Anleitung, 3D-Ansichten & Querschnitt ----------
function drawImageBox(pg, x, y, w, h, title, imgObj, emptyMsg) {
  const bodyTop = drawCardShell(pg, x, y, w, h, title);
  const pad = 2.0;
  const bx = x + pad, by = bodyTop + pad, bw = w - 2 * pad, bh = (y + h) - by - pad;
  if (imgObj) {
    const scale = Math.min(bw / imgObj.width, bh / imgObj.height);
    const dw = imgObj.width * scale, dh = imgObj.height * scale;
    const dx = bx + (bw - dw) / 2, dy = by + (bh - dh) / 2;
    pg.save();
    pg.setFillColor('#f5f6f8');
    pg.rect(bx, by, bw, bh, 'f');
    pg.drawJpeg(imgObj, dx, dy, dw, dh);
    pg.setStrokeColor('#d6dbe4');
    pg.setLineWidth(0.16);
    pg.rect(bx, by, bw, bh, 'S');
    pg.restore();
  } else {
    pg.text(emptyMsg || 'Ansicht nicht beigefügt', bx + bw / 2, by + bh / 2, 6.2, { align: 'center', color: '#7b8494' });
  }
}

function buildManufacturingSteps(st, lay, opts) {
  const mat = MATERIALS[st.leather.material] || { name: st.leather.material || 'Leder', grain: 'Standard' };
  const bk = st.back || {};
  const bkSame = bk.mode === 'gleich' || (!st.back && st.leather.backStyle === 'gleich');
  const bkMat = MATERIALS[bk.material] || { name: BACK_NAMES[st.leather.backStyle] || 'Velours' };
  const bkCol = (bkSame ? st.leather.color : (bk.color || st.leather.backColor) || '').toUpperCase();
  const cutNet = lay.L + lay.F;
  const sa = opts.seamAllowance || 0;
  const cutGross = cutNet + 2 * sa;
  const studCount = computeStudCount(st, lay);
  const bFin = finishInfo(st.buckle.finish, st.buckle.color);

  const steps = [];

  // 1. Zuschnitt & Schärfen
  let s1 = `Hauptriemen aus ${mat.name} (${(st.leather.color || '').toUpperCase()}, Stärke ${fmt(lay.t)} mm) zuschneiden: Netto ${fmt(cutNet)} × ${fmt(lay.W)} mm` +
    (sa > 0 ? ` (Brutto inkl. ${fmt(sa)} mm Zugabe: ${fmt(cutGross)} × ${fmt(lay.W + 2 * sa)} mm)` : '') +
    `. Spitze als „${TIP_NAMES[st.strap.tipShape] || st.strap.tipShape}“ ausformen. Umschlag (${fmt(lay.F)} mm) auf ca. 50 % Stärke ausschärfen (Skiving), damit der Steg sauber anliegt.`;
  if (!bkSame) {
    s1 += ` Innenseite/Futter aus ${bkMat.name} (${bkCol}) vollflächig mit dem Obermaterial kaschieren und pressen.`;
  }
  steps.push({ title: '1. Zuschnitt & Schärfen (Cutting & Skiving)', text: s1 });

  // 2. Kantenbearbeitung
  let s2 = `Riemenkanten beidseitig mit Kantenzieher auf Radius R ${fmt(st.edge.radius)} mm abrunden. `;
  if (st.edge.style === 'lackiert') {
    s2 += `Kanten in 2–3 Durchgängen feinschleifen, grundieren und mit Kantenfarbe ${(st.edge.color || '').toUpperCase()} (Glanzgrad ${Math.round((st.edge.gloss || 0) * 100)} %) deckend versiegeln.`;
  } else if (st.edge.style === 'roh') {
    s2 += `Kanten naturbelassen (roh) feinschleifen und mit Wachs/Tokonole glatt polieren (Burnishing).`;
  } else {
    s2 += `Kanten farblich passend zum Oberleder (${(st.leather.color || '').toUpperCase()}) einfärben und polieren.`;
  }
  steps.push({ title: '2. Kantenbearbeitung (Edge Finishing)', text: s2 });

  // 3. Zierrille & Naht
  let s3 = st.strap.crease ? `Zierrille umlaufend im Abstand ${fmt(st.strap.creaseDist)} mm zur Kante ziehen. ` : '';
  if (st.stitch.enabled) {
    s3 += `Naht (${STITCH_LAYOUTS[st.stitch.layout] || st.stitch.layout}, ${STITCH_STYLES[st.stitch.style] || st.stitch.style}) im Randabstand ${fmt(st.stitch.distance)} mm, Stichlänge ${fmt(st.stitch.length)} mm, Garnstärke Ø ${fmt(st.stitch.thread)} mm in Farbe ${(st.stitch.color || '').toUpperCase()}.` +
      (st.stitch.groove ? ' Nahtrille vorziehen.' : '') +
      (st.stitch.aroundTip && st.stitch.layout !== 'mitte' ? ' Naht sauber um die Spitze herumführen.' : '') +
      ` Beginn bei ${fmt(st.stitch.start)} mm ab Steg; Anfang und Ende verriegeln.`;
  } else {
    s3 += 'Riemen wird nahtlos verarbeitet (keine Ziernaht).';
  }
  steps.push({ title: '3. Zierrille & Naht (Creasing & Stitching)', text: s3 });

  // 4. Stanzen & Lochung
  let s4 = '';
  if (lay.holes.length) {
    s4 += `${st.holes.count} Dornlöcher (${HOLE_SHAPES[st.holes.shape] || st.holes.shape}, Ø ${fmt(lay.holeD)} mm) im Abstand ${fmt(st.holes.spacing)} mm stanzen; Mittelloch exakt bei ${fmt(lay.sC)} mm ab Steg (Größe ${Math.round(lay.sC / 10)}).` +
      (st.holes.eyelets ? ` Metallösen (${finishInfo(st.holes.eyeletFinish).name}) sauber einpressen.` : '');
  } else {
    s4 += 'Keine Dornlöcher stanzen (lochloses System).';
  }
  if (lay.hasProng) {
    s4 += ` Am Umschlag (s = 0 mm) Dornschlitz 16,0 × ${fmt(lay.prongSlotWidth)} mm mittig ausstanzen.`;
  }
  const attMap = {
    schrauben: '2× Bohrung Ø 3,5 mm für Chicago-Schrauben am Umschlag (gesichert mit Schraubensicherung).',
    nieten: '2× Bohrung Ø 3,0 mm für Hohlnieten am Umschlag.',
    naht: 'Umschlag mit doppelter Quernaht am Steg vernähen.',
    keine: 'Umschlag verdeckt verkleben/unsichtbar sichern.',
  };
  s4 += ' ' + (attMap[st.strap.attach] || '');
  steps.push({ title: '4. Stanzen & Lochung (Punching & Slots)', text: s4 });

  // 5. Prägung, Muster & Innenseite
  const bParts = [];
  if (st.pattern.type && st.pattern.type !== 'keins') bParts.push(`Außenmuster: ${PATTERNS[st.pattern.type] || st.pattern.type}`);
  if (!bkSame && bk.patternType && bk.patternType !== 'keins') bParts.push(`Innenmuster: ${PATTERNS[bk.patternType] || bk.patternType}`);
  if (st.text && st.text.enabled && st.text.value) bParts.push(`Text (${st.text.side === 'innen' ? 'Innenseite' : 'Außenseite'}, ${TEXT_MODES[st.text.mode] || st.text.mode}, ${fmt(st.text.size)} mm, Pos. ${fmt(st.text.position)} mm ab Steg): „${st.text.value}“`);
  if (bk.textEnabled && bk.textValue) bParts.push(`Innentext (${TEXT_MODES[bk.textMode] || bk.textMode}, ${fmt(bk.textSize)} mm, Pos. ${fmt(bk.textPosition)} mm ab Steg): „${bk.textValue}“`);
  if (st.logo && st.logo.image) bParts.push(`Logo außen (${TEXT_MODES[st.logo.mode] || st.logo.mode}, Höhe ${fmt(st.logo.size)} mm, Pos. ${fmt(st.logo.position)} mm)`);
  if (bk.logoImage) bParts.push(`Logo innen (${TEXT_MODES[bk.logoMode] || bk.logoMode}, Höhe ${fmt(bk.logoSize)} mm, Pos. ${fmt(bk.logoPosition)} mm)`);
  if (st.stamp && st.stamp.enabled) bParts.push(`Innenstempel (Blindprägung): „${st.stamp.text || `${Math.round(lay.sC / 10)} · ${Math.round(lay.W)} MM · ${mat.name.toUpperCase()}`}“`);
  steps.push({
    title: '5. Veredelung, Prägung & Innenseite (Branding & Lining)',
    text: bParts.length ? bParts.join(' · ') + '.' : 'Keine Sonderprägung oder Logo-Veredelung vorgesehen.',
  });

  // 6. Beschläge, Montage & QS
  const bModel = customModelLabel(st.buckle);
  let s6 = `Schnalle montieren: ${BUCKLE_NAMES[st.buckle.type] || st.buckle.type} (${BUCKLE_FORMS[st.buckle.form] || st.buckle.form}, Finish ${bFin.name} ${bFin.hex}, Innenweite ${fmt(lay.Hi)} mm${bModel ? ', 3D-Modell: ' + bModel : ''}). `;
  if ((st.keepers.count | 0) > 0) {
    s6 += `${st.keepers.count}× Schlaufe (${st.keepers.style === 'leder' ? 'Leder' : st.keepers.style === 'modell' ? '3D-Modell' : 'Metall'}, Breite ${fmt(st.keepers.width)} mm) bei ${fmt(st.keepers.offset)} mm ab Steg einsetzen. `;
  }
  if (st.tipCap && st.tipCap.enabled) {
    s6 += `Endkappe (${finishInfo(st.tipCap.finish).name}${customModelLabel(st.tipCap) ? ', 3D-Modell: ' + customModelLabel(st.tipCap) : ''}) bündig auf Spitze montieren. `;
  }
  if (studCount > 0) {
    s6 += `${studCount}× Ziernieten/Conchos (${STUD_SHAPES[st.studs.shape] || st.studs.shape}, Ø ${fmt(st.studs.size)} mm, ${finishInfo(st.studs.finish).name}) ab ${fmt(st.studs.start)} mm setzen. `;
  }
  s6 += `Endkontrolle gegen 1:1-Schablone und Toleranzen (±${fmt(opts.tolLen)} mm Länge, ±${fmt(opts.tolWidth)} mm Breite, ±${fmt(opts.tolHole)} mm Lochabstand).`;
  steps.push({ title: '6. Beschläge, Endmontage & Qualitätsprüfung (Hardware & QC)', text: s6 });

  return steps;
}

function renderPage2ProducerGuide(pg, st, lay, opts, dateStr, pageIndex, totalPages) {
  drawHeaderBar(pg, st, lay, 'HERSTELLER-ANLEITUNG · 3D-ANSICHTEN & QUERSCHNITT', dateStr, pageIndex, totalPages);

  const leftX = 10, leftW = 124;
  const rightX = 138, rightW = 149;
  const topY = 23;

  // Linke Spalte: 3D-Gesamtansicht, 3D-Schnallendetail, Riemen-Querschnitt
  const imMain = parseJpegDataUrl(opts.images?.main);
  const imBuckle = parseJpegDataUrl(opts.images?.buckle);
  const imCross = parseJpegDataUrl(opts.images?.crossSection);

  drawImageBox(pg, leftX, topY, leftW, 74, '3D-PRODUKTANSICHT (GESAMT)', imMain, '3D-Ansicht im Browser generieren');
  drawImageBox(pg, leftX, topY + 77, leftW, 48, '3D-DETAILANSICHT · SCHNALLE & UMSCHLAG', imBuckle, 'Schnallen-Detail');
  drawImageBox(pg, leftX, topY + 128, leftW, 51, 'RIEMEN-QUERSCHNITT (SCHNITT A-A · VERGRÖSSERT)', imCross, 'Querschnitt A-A');

  // Rechte Spalte: Fertigungsanleitung Schritt für Schritt
  const guideH = 152;
  const gBody = drawCardShell(pg, rightX, topY, rightW, guideH, 'FERTIGUNGS- & VERARBEITUNGSANLEITUNG FÜR PRODUZENTEN');
  const steps = buildManufacturingSteps(st, lay, opts);
  let cy = gBody + 4.8;
  const maxY = topY + guideH - 3;
  for (const step of steps) {
    if (cy > maxY - 8) break;
    pg.text(step.title, rightX + 3.2, cy, 6.6, { bold: true, color: '#1f5fd6', maxWidthMm: rightW - 6.4 });
    cy += 3.6;
    const wrapped = wrapTextToLines(step.text, rightW - 7.0, 5.9, 6, false);
    for (const ln of wrapped) {
      if (cy > maxY) break;
      pg.text(ln, rightX + 3.6, cy, 5.9, { color: '#1c212b' });
      cy += 3.15;
    }
    cy += 2.3;
  }

  // Freigabe- & QS-Box rechts unten
  const signY = topY + guideH + 3;
  const signH = 24;
  const sBody = drawCardShell(pg, rightX, signY, rightW, signH, 'MUSTERFREIGABE & QUALITÄTSKONTROLLE (PRODUZENT)');
  pg.text('Vor Serienstart Erstmuster (PPS) anhand Blatt 1–3 und 1:1-Schablone prüfen & freigeben.', rightX + 3.2, sBody + 4.4, 5.6, { color: '#5c6470', maxWidthMm: rightW - 6.4 });
  const fieldY = signY + signH - 5.2;
  pg.setStrokeColor('#98a2b3');
  pg.setLineWidth(0.18);
  const cols = [
    [rightX + 3.2, 40, 'Datum'],
    [rightX + 47, 46, 'Name / Werkstatt'],
    [rightX + 97, 48, 'Unterschrift / Freigabe'],
  ];
  for (const [fx, fw, fl] of cols) {
    pg.line(fx, fieldY, fx + fw, fieldY);
    pg.text(fl, fx, fieldY + 3.1, 5.2, { color: '#5c6470' });
  }
}

// ---------- Öffentliche API: PDF-Generierung ----------
function normalizeOpts(opts = {}) {
  const toNum = (v, def) => (v != null && Number.isFinite(+v) ? Math.max(0, +v) : def);
  const tObj = opts.tolerances || {};
  return {
    seamAllowance: toNum(opts.seamAllowance, 3.0),
    tolLen: toNum(opts.tolLen ?? tObj.length ?? tObj.len, 2.0),
    tolWidth: toNum(opts.tolWidth ?? tObj.width, 0.5),
    tolThick: toNum(opts.tolThick ?? tObj.thickness ?? tObj.thick, 0.2),
    tolHole: toNum(opts.tolHole ?? tObj.hole ?? tObj.holes, 0.5),
    tolHoleDia: toNum(opts.tolHoleDia ?? tObj.holeDiameter, 0.2),
    notes: typeof opts.notes === 'string' ? opts.notes.trim() : '',
    sizes: Array.isArray(opts.sizes) && opts.sizes.length ? opts.sizes : null,
    includeGuide: opts.includeGuide !== false,
    images: opts.images && typeof opts.images === 'object' ? opts.images : null,
    date: formatDateDE(opts.date),
  };
}

export function generateTechPackPDF(st, opts = {}) {
  const S = normalizeState(st);
  const O = normalizeOpts(opts);
  const lay = computeLayout2D(S);
  const sa = O.seamAllowance;

  const tipSegments = computeTipSegments1to1(lay, sa);
  const minSegH = Math.max(66, lay.W + 2 * sa + 30);
  // Prüfen, ob Spitze+Lochreihe UND Schnallen-Umschlag gemeinsam in 1:1 auf ein Blatt passen
  const bothFitOnPage2 = tipSegments.length === 1 && (2 * minSegH + 3.0 <= 161.5);
  const twoTipSegsFitOnePage = tipSegments.length === 2 && (2 * minSegH + 3.0 <= 161.5);

  const guidePageCount = O.includeGuide ? 1 : 0;
  const sizeRows = O.sizes ? buildSizeTableData(S, O.sizes, { seamAllowance: sa }) : null;
  const gradingPageCount = sizeRows ? Math.max(1, Math.ceil(sizeRows.length / 13)) : 0;
  const templatePageCount = bothFitOnPage2 ? 1 : (tipSegments.length === 2 && !twoTipSegsFitOnePage ? 3 : 2);
  const totalPages = 1 + guidePageCount + templatePageCount + gradingPageCount;

  const pages = [];
  let pageNo = 1;

  // Seite 1: Technische Zeichnung, Zuschnitt, BOM & Beschläge
  const p1 = new PdfPage();
  renderPage1Overview(p1, S, lay, O, O.date, pageNo++, totalPages);
  pages.push(p1);

  // Seite 2 (optional, Standard an): Hersteller-Anleitung, 3D-Ansichten & Querschnitt
  if (O.includeGuide) {
    const pGuide = new PdfPage();
    renderPage2ProducerGuide(pGuide, S, lay, O, O.date, pageNo++, totalPages);
    pages.push(pGuide);
  }

  // 1:1-Schablonen
  if (bothFitOnPage2) {
    const p2 = new PdfPage();
    drawHeaderBar(p2, S, lay, '1:1 SCHABLONEN · SPITZE, LOCHREIHE & UMSCHLAG', O.date, pageNo++, totalPages);
    draw1to1ScaleBannerAndRuler(p2, 22);
    const boxH = 79.0;
    drawTipSegment1to1(
      p2, S, lay, tipSegments[0],
      10, 40.5, 277, boxH,
      '1:1 SCHABLONE A · SPITZE & LOCHREIHE',
      sa
    );
    drawBuckleFlap1to1(p2, S, lay, 10, 122.5, 277, boxH, sa);
    pages.push(p2);
  } else if (tipSegments.length === 1 || twoTipSegsFitOnePage) {
    const p2 = new PdfPage();
    drawHeaderBar(p2, S, lay, '1:1 SCHABLONE A · SPITZE & LOCHREIHE', O.date, pageNo++, totalPages);
    draw1to1ScaleBannerAndRuler(p2, 22);
    if (tipSegments.length === 1) {
      drawTipSegment1to1(
        p2, S, lay, tipSegments[0],
        10, 42, 277, Math.min(150, Math.max(96, lay.W + 2 * sa + 44)),
        '1:1 SCHABLONE A · SPITZE & LOCHREIHE',
        sa
      );
    } else {
      const segH = 79.0;
      drawTipSegment1to1(p2, S, lay, tipSegments[0], 10, 40.5, 277, segH, '1:1 SCHABLONE A (TEIL 1 / 2) · LOCHREIHE', sa);
      drawTipSegment1to1(p2, S, lay, tipSegments[1], 10, 122.5, 277, segH, '1:1 SCHABLONE A (TEIL 2 / 2) · SPITZE', sa);
    }
    pages.push(p2);

    const p3 = new PdfPage();
    drawHeaderBar(p3, S, lay, '1:1 SCHABLONE B · SCHNALLEN-UMSCHLAG & DORNSCHLITZ', O.date, pageNo++, totalPages);
    draw1to1ScaleBannerAndRuler(p3, 22);
    drawBuckleFlap1to1(p3, S, lay, 10, 42, 277, Math.min(148, Math.max(96, lay.W + 2 * sa + 44)), sa);
    pages.push(p3);
  } else {
    const bigH = Math.min(150, Math.max(106, lay.W + 2 * sa + 48));
    const p2 = new PdfPage();
    drawHeaderBar(p2, S, lay, '1:1 SCHABLONE A (TEIL 1 / 2) · LOCHREIHE', O.date, pageNo++, totalPages);
    draw1to1ScaleBannerAndRuler(p2, 22);
    drawTipSegment1to1(p2, S, lay, tipSegments[0], 10, 42, 277, bigH, '1:1 SCHABLONE A (TEIL 1 / 2) · LOCHREIHE', sa);
    pages.push(p2);

    const p3 = new PdfPage();
    drawHeaderBar(p3, S, lay, '1:1 SCHABLONE A (TEIL 2 / 2) · SPITZE', O.date, pageNo++, totalPages);
    draw1to1ScaleBannerAndRuler(p3, 22);
    drawTipSegment1to1(p3, S, lay, tipSegments[1], 10, 42, 277, bigH, '1:1 SCHABLONE A (TEIL 2 / 2) · SPITZE', sa);
    pages.push(p3);

    const p4 = new PdfPage();
    drawHeaderBar(p4, S, lay, '1:1 SCHABLONE B · SCHNALLEN-UMSCHLAG & DORNSCHLITZ', O.date, pageNo++, totalPages);
    draw1to1ScaleBannerAndRuler(p4, 22);
    drawBuckleFlap1to1(p4, S, lay, 10, 42, 277, bigH, sa);
    pages.push(p4);
  }

  // Optionale Größentabellen-Seite(n)
  if (sizeRows) {
    const gPages = renderSizeGradingPages(S, lay, sizeRows, O, O.date, pageNo, totalPages);
    pages.push(...gPages);
  }

  const pdfBytes = assemblePDF14(pages, {
    title: `${S.name || 'Gürtel'} – Technische Zeichnung & Produktionsdossier (Größe ${Math.round(lay.sC / 10)})`,
  });
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

export function generateSizeTablePDF(st, sizes, opts = {}) {
  const effectiveSizes = normalizeSizesList(st, sizes);
  return generateTechPackPDF(st, { ...opts, sizes: effectiveSizes });
}
