// CAD-Export (1:1 AutoCAD R12 DXF & 1:1 Millimeter-SVG für Laser/Plotter),
// Material- & Stückkostenkalkulation sowie vergrößerte Riemen-Querschnittsansicht.
// Reines, abhängigkeitsfreies ES-Modul (läuft im Browser und in Node.js ohne externe Bibliotheken).
// Alle Maße in Millimetern.

import { MATERIALS, DEFAULTS, normalize } from './state.js';
import { PALETTE } from './view2d.js';
import { computeStudCount } from './techpack.js';

// ---------- Allgemeine numerische & geometrische Helfer ----------
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const round2 = (x) => Math.round((+x || 0) * 100) / 100;
const round3 = (x) => Math.round((+x || 0) * 1000) / 1000;
const n3 = (v) => {
  const r = Math.round((+v || 0) * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};
const n4 = (v) => {
  const r = Math.round((+v || 0) * 10000) / 10000;
  return Object.is(r, -0) ? '0' : r.toFixed(4).replace(/\.?0+$/, '') || '0';
};
const fmtDE = (x, d = 1) => {
  if (x == null || !Number.isFinite(+x)) return '–';
  const f = 10 ** d;
  const r = Math.round(+x * f) / f;
  if (d === 0 || Math.abs(r - Math.round(r)) < 1e-6) return String(Math.round(r));
  return r.toFixed(d).replace('.', ',');
};
const escXml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&apos;',
  }[c]));

function ensureState(st) {
  if (st && st.strap && st.leather && st.edge && st.stitch && st.holes && st.keepers && st.buckle) {
    return st;
  }
  return normalize(st || DEFAULTS);
}

// ---------- Layout & Nahtpfade (100 % identisch zu belt.js, ohne THREE-Abhängigkeit) ----------
export function profileFn(st, W, L) {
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

export function computeLayout(st) {
  const S = ensureState(st);
  const t = +S.strap.thickness || 3.6;
  const W = +S.strap.width || 35;
  const h = W / 2;
  const b = S.buckle;
  const bar = +b.bar || 4;
  const dz = +b.depth || 3.2;
  const r = (Math.max(bar, Math.min(dz, bar * 1.4)) + t) / 2 + 0.25;
  const F = +S.strap.flapLength || 55;
  const foldLen = Math.PI * r;
  const S0 = F + foldLen;
  const sC = +S.strap.size || 950;
  const L = sC + (+S.strap.tipBeyond ?? 150);
  const Ltot = S0 + L;
  const mode = S.scene ? S.scene.view : 'getragen';
  const { fn: prof, tipStart } = profileFn(S, W, L);
  const holeD = +S.holes.diameter || 4.5;
  const holes = [];
  const n = S.holes.count | 0;
  const rows = +S.holes.rows === 2 ? [-S.holes.rowGap / 2, S.holes.rowGap / 2] : [0];
  for (let k = 0; k < n; k++) {
    const s = sC + (k - (n - 1) / 2) * S.holes.spacing;
    if (s > F + 5 && s < tipStart - holeD) {
      for (const w of rows) {
        if (Math.abs(w) + holeD / 2 < h - 1) holes.push({ s, w });
      }
    }
  }
  const Li = +b.length || 24;
  const Hi = W + 2 * (+b.clear ?? 1.5);
  const offTip = 1.15 * t;
  const pr = (+b.prongThickness || 2.6) / 2;
  const type = b.type;
  const frameLike = type === 'rahmen' || type === 'doppeldorn' || type === 'ringe';
  let innerRight = bar / 2 + Li;
  if (b.form === 'kreis' && frameLike) innerRight = bar / 2 + Math.max(Li, Hi);
  const xFar = innerRight + bar / 2;
  let alpha = 0;
  let xc = Li / 2 + bar / 2;
  let plateX1 = 0;
  const worn = mode === 'getragen';
  if (frameLike) {
    if (worn) {
      const zFar = r + offTip + t / 2 + dz / 2 + 0.6;
      alpha = Math.asin(clamp(zFar / xFar, 0, 0.55));
      const e = dz / 2 + pr;
      const xp = (r + offTip - e * Math.cos(alpha)) / Math.max(0.05, Math.sin(alpha));
      xc = clamp(xp * Math.cos(alpha) - e * Math.sin(alpha), bar * 0.9, innerRight - bar * 0.3);
    }
  } else if (type === 'mittelsteg') {
    xc = bar / 2 + Li * 0.5;
  } else if (type === 'modell') {
    const wm = (+b.plateWidth || (Hi + 2 * bar)) * (+b.modelScale || 1);
    const ox = +b.modelOffX || 0;
    plateX1 = wm * 0.75 + ox;
    xc = wm * 0.35 + ox;
  } else {
    const pw = +b.plateWidth || 58;
    plateX1 = pw * 0.75;
    xc = pw * 0.35;
  }
  const buckleExtent = frameLike || type === 'mittelsteg' ? xFar + bar : plateX1;
  const Pe = sC + xc;
  const k = 1.22;
  const hh = ((k - 1) / (k + 1)) ** 2;
  const per = Math.PI * (k + 1) * (1 + (3 * hh) / (10 + Math.sqrt(4 - 3 * hh)));
  const eb = Pe / per;
  const ea = eb * k;
  const rampEnd = Pe - buckleExtent - 4;
  const rampStart = rampEnd - 34;
  const pitch = 2 * r + t + 2.5;
  const prongTypes = type === 'rahmen' || type === 'mittelsteg' || type === 'doppeldorn';
  const prongSlot = prongTypes && b.prong ? (+b.prongThickness || 2.6) + 1.2 : 0;
  return {
    t, W, h, r, F, foldLen, S0, L, Ltot, sC, mode, prof, tipStart, holes, holeD,
    bar, dz, Li, Hi, offTip, alpha, xc, xFar, innerRight, buckleExtent,
    Pe, ea, eb, rampStart, rampEnd, pitch, prongSlot, worn, type, frameLike, pr,
    smoothstep,
  };
}

export function stitchPaths(st, lay) {
  const ST = ensureState(st);
  const L = lay || computeLayout(ST);
  const S = ST.stitch;
  const paths = [];
  if (!S || !S.enabled) return { paths, stitches: [] };
  const prof = (s) => L.prof(s);
  const start = Math.max(0.5, +S.start || 0);
  const end = L.L;
  const dist = +S.distance || 3;
  const thr = +S.thread || 0.7;
  const rowsD = S.layout === 'doppelt' ? [dist, dist + Math.max(2.2, thr * 3.4)] : [dist];
  const offsetPath = (pts, d) => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)];
      const c = pts[Math.min(pts.length - 1, i + 1)];
      let ts = c[0] - a[0];
      let tw = c[1] - a[1];
      const l = Math.hypot(ts, tw) || 1;
      ts /= l;
      tw /= l;
      out.push([pts[i][0] - tw * d, pts[i][1] + ts * d]);
    }
    return out.filter(([s, w]) => {
      const [lo, hi] = prof(s);
      return s < L.L - d * 0.55 && w > lo + d * 0.5 && w < hi - d * 0.5;
    });
  };
  const sampleEdge = (which) => {
    const pts = [];
    const tipS = Math.max(start, L.tipStart - 4);
    for (let s = start; s < tipS; s += 4) pts.push([s, prof(s)[which]]);
    for (let s = tipS; s <= end; s += 0.25) pts.push([s, prof(s)[which]]);
    return pts;
  };
  if (S.layout === 'mitte') {
    const e = L.tipStart - dist - 4;
    if (e > start) paths.push([[start, 0], [e, 0]]);
  } else {
    for (const d of rowsD) {
      if (S.layout !== 'oben' && S.aroundTip) {
        const lo = sampleEdge(0);
        const hi = sampleEdge(1).reverse();
        const op = offsetPath(lo.concat(hi), d);
        if (op.length > 1) paths.push(op);
      } else {
        const e = L.tipStart - d - 2;
        if (e > start) {
          const top = [[start, -L.h + d], [e, -L.h + d]];
          const bot = [[start, L.h - d], [e, L.h - d]];
          paths.push(top);
          if (S.layout !== 'oben') paths.push(bot);
        }
      }
    }
  }
  if (ST.strap.attach === 'naht' && L.F > 8) {
    paths.push([[L.F - 7, -L.h + dist], [L.F - 7, L.h - dist]]);
  }
  const stitches = [];
  const len = Math.max(0.8, +S.length || 3.6);
  for (const pts of paths) {
    if (pts.length < 2) continue;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    const total = cum[cum.length - 1];
    const n = Math.floor(total / len);
    if (n < 1) continue;
    let j = 0;
    const posAt = (d) => {
      while (j < cum.length - 2 && cum[j + 1] < d) j++;
      const u = (d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      return [
        pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u,
        pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u,
      ];
    };
    for (let k = 0; k < n; k++) {
      j = Math.max(0, j - 2);
      const d0 = k * len + len * 0.12;
      const d1 = (k + 1) * len - len * 0.12;
      const a = posAt(d0);
      const b = posAt(d1);
      stitches.push({ s: (a[0] + b[0]) / 2, w: (a[1] + b[1]) / 2, ds: b[0] - a[0], dw: b[1] - a[1], k });
    }
  }
  return { paths, stitches };
}

// ---------- Gemeinsame 1:1-Schnittmuster-Geometrie (für DXF & SVG) ----------
// Baut die geschlossene Außenkontur des abgewickelten Riemens von s = -lay.F bis s = +lay.L
// in Riemenkoordinaten (s nach rechts, w von -h oben bis +h unten -> im Uhrzeigersinn).
function buildUnfoldedStrapContour(st, lay) {
  const sFlap = -lay.F;
  const sTip0 = Math.max(0, Math.min(lay.L, lay.tipStart));
  const tipSpan = Math.max(0, lay.L - sTip0);
  const shape = st.strap.tipShape;

  // s-Stützstellen entlang der oberen Kante (-F -> L)
  const sSamples = [sFlap, 0];
  if (sTip0 > 0.05) sSamples.push(sTip0);

  if (tipSpan > 0.02) {
    if (shape === 'spitz' || shape === 'schraeg') {
      // Exakte Geraden an der Spitze: nur Start und Endpunkt nötig (+ feine Zwischenstützen für sauberen Offset)
      const steps = 16;
      for (let i = 1; i <= steps; i++) sSamples.push(sTip0 + (tipSpan * i) / steps);
    } else {
      // Kosinus-/Winkel-Abtastung liefert gleichmäßige Bogenlänge bis exakt zur Scheitelspitze s = L
      const steps = 56;
      for (let i = 1; i <= steps; i++) {
        const theta = (i / steps) * (Math.PI / 2);
        sSamples.push(sTip0 + tipSpan * Math.sin(theta));
      }
    }
  } else if (sSamples[sSamples.length - 1] < lay.L - 1e-5) {
    sSamples.push(lay.L);
  }

  const raw = [];
  // Obere Kante (-F .. L)
  for (let i = 0; i < sSamples.length; i++) {
    const s = sSamples[i];
    raw.push([s, s <= 0 ? -lay.h : lay.prof(s)[0]]);
  }
  // Untere Kante rückwärts (L .. -F)
  for (let i = sSamples.length - 1; i >= 0; i--) {
    const s = sSamples[i];
    raw.push([s, s <= 0 ? lay.h : lay.prof(s)[1]]);
  }

  // Nahezu identische Nachbarpunkte (z. B. am Scheitelpunkt [L, 0]) bereinigen
  const pts = [];
  for (const p of raw) {
    if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 0.015) {
      pts.push(p);
    }
  }
  if (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) <= 0.015) {
    pts.pop();
  }
  return pts;
}

// Exakter Segmentnormalen-Außenversatz einer geschlossenen CW-Kontur (in s/w-Koordinaten: w nach unten)
function offsetContourOutward(pts, dist) {
  if (!pts || pts.length < 3 || !(dist > 0)) return pts ? pts.slice() : [];
  const n = pts.length;
  const normals = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const ds = b[0] - a[0];
    const dw = b[1] - a[1];
    const l = Math.hypot(ds, dw) || 1;
    // Für CW in (s rechts, w unten) zeigt die Außennormale nach (dw / l, -ds / l)
    normals.push([dw / l, -ds / l]);
  }

  const out = [];
  for (let i = 0; i < n; i++) {
    const nPrev = normals[(i - 1 + n) % n];
    const nNext = normals[i];
    const p = pts[i];
    const dot = clamp(nPrev[0] * nNext[0] + nPrev[1] * nNext[1], -1, 1);
    const cross = nPrev[0] * nNext[1] - nPrev[1] * nNext[0];
    const ang = Math.acos(dot);

    // Scharfe konvexe Spitzen (> 95° Richtungsänderung, z. B. spitze/schräge Gürtelspitze) sauber abrunden,
    // während 90°-Ecken am Umschlagende (-F, ±h) exakt rechtwinklig auf (-F - dist, ±(h + dist)) auf Gehrung laufen.
    if (cross > 0 && ang > Math.PI * 0.53) {
      const steps = Math.max(4, Math.ceil(ang / 0.22));
      const a0 = Math.atan2(nPrev[1], nPrev[0]);
      let a1 = Math.atan2(nNext[1], nNext[0]);
      while (a1 < a0) a1 += Math.PI * 2;
      for (let k = 0; k <= steps; k++) {
        const a = a0 + ((a1 - a0) * k) / steps;
        out.push([p[0] + Math.cos(a) * dist, p[1] + Math.sin(a) * dist]);
      }
    } else {
      let mx = nPrev[0] + nNext[0];
      let my = nPrev[1] + nNext[1];
      const ml = Math.hypot(mx, my);
      if (ml < 1e-5) {
        out.push([p[0] + nNext[0] * dist, p[1] + nNext[1] * dist]);
      } else {
        mx /= ml;
        my /= ml;
        const miter = clamp(1 / Math.max(0.35, mx * nNext[0] + my * nNext[1]), 0.7, 1.5);
        out.push([p[0] + mx * dist * miter, p[1] + my * dist * miter]);
      }
    }
  }
  return out;
}

// Geschlossenes 32-Punkt-Polygon für Ellipse (oval)
function buildEllipsePoints(cs, cw, rx, ry, count = 32) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    pts.push([cs + rx * Math.cos(a), cw + ry * Math.sin(a)]);
  }
  return pts;
}

// Geschlossenes 32-Punkt-Stadionpolygon (Langloch / Dornschlitz) mit Gesamtlänge totalLen und Breite totalW
function buildStadiumPoints(cs, cw, totalLen, totalW, halfArcSegments = 15) {
  const r = totalW / 2;
  const halfStraight = Math.max(0, totalLen / 2 - r);
  if (halfStraight < 1e-4) return buildEllipsePoints(cs, cw, r, r, 32);
  const pts = [];
  // Rechter Halbkreis (-pi/2 .. +pi/2) -> 16 Punkte
  for (let i = 0; i <= halfArcSegments; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / halfArcSegments;
    pts.push([cs + halfStraight + r * Math.cos(a), cw + r * Math.sin(a)]);
  }
  // Linker Halbkreis (+pi/2 .. +3*pi/2) -> 16 Punkte (insgesamt 32 Punkte)
  for (let i = 0; i <= halfArcSegments; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / halfArcSegments;
    pts.push([cs - halfStraight + r * Math.cos(a), cw + r * Math.sin(a)]);
  }
  return pts;
}

// Stecheisen-/Laser-Pricking-Punkte im exakten Stichlängen-Intervall entlang der Nahtpfade
function sampleStitchPrickDots(paths, stitchLength) {
  const step = Math.max(0.8, +stitchLength || 3.6);
  const dots = [];
  for (const pts of paths) {
    if (!pts || pts.length < 2) continue;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    const total = cum[cum.length - 1];
    if (total < 0.2) continue;
    const nIntervals = Math.max(1, Math.round(total / step));
    const actualStep = total / nIntervals;
    let j = 0;
    for (let k = 0; k <= nIntervals; k++) {
      const d = Math.min(total, k * actualStep);
      while (j < cum.length - 2 && cum[j + 1] < d) j++;
      const segLen = Math.max(1e-6, cum[j + 1] - cum[j]);
      const u = (d - cum[j]) / segLen;
      const s = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u;
      const w = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u;
      if (!dots.length || Math.hypot(s - dots[dots.length - 1][0], w - dots[dots.length - 1][1]) > step * 0.35) {
        dots.push([s, w]);
      }
    }
  }
  return dots;
}

// Baut das komplette 1:1-CAD-Geometriemodell in einheitlichen Riemenkoordinaten (s, w):
// s: -lay.F (Umschlagende) .. 0 (Falzlinie) .. +lay.L (Spitze)
// w: -lay.h (obere Kante) .. +lay.h (untere Kante), Schlaufen & Referenzmaßstab bei w > +lay.h + 26 (unterhalb des Riemens)
function buildCadPatternGeometry(st, opts = {}) {
  const S = ensureState(st);
  const lay = opts.lay || computeLayout(S);
  const sa = Math.max(0, +(opts.seamAllowance ?? 0) || 0);
  const stitchDots = !!opts.stitchDots;

  // 1. Außenkontur & optionale Naht-/Zuschnittzugabe
  const outerContour = buildUnfoldedStrapContour(S, lay);
  const allowanceContour = sa > 0 ? offsetContourOutward(outerContour, sa) : null;

  // 2. Lederschlaufen (unterhalb des Riemens: in DXF y < -lay.h - 25 <=> w > lay.h + 25)
  const K = S.keepers;
  const keeperCount = (K.count | 0) > 0 && K.style === 'leder' ? (K.count | 0) : 0;
  const keeperLen = Math.round(2 * lay.W + 4 * lay.t + 18);
  const keeperW = Math.max(4, +K.width || 12);
  const keepers = [];
  const keeperTopW = lay.h + Math.max(28, 26 + sa);
  for (let i = 0; i < keeperCount; i++) {
    const x0 = i * (keeperLen + 10);
    const w0 = keeperTopW;
    keepers.push({
      x: x0,
      w: w0,
      width: keeperLen,
      height: keeperW,
      poly: [
        [x0, w0],
        [x0 + keeperLen, w0],
        [x0 + keeperLen, w0 + keeperW],
        [x0, w0 + keeperW],
      ],
    });
  }

  // 3. Gürtellöcher in exakter Form
  const holeShapes = [];
  const holeShape = S.holes.shape || 'rund';
  const hr = lay.holeD / 2;
  for (const h of lay.holes) {
    if (holeShape === 'oval') {
      holeShapes.push({
        kind: 'oval',
        s: h.s,
        w: h.w,
        rx: hr * 1.5,
        ry: hr,
        poly: buildEllipsePoints(h.s, h.w, hr * 1.5, hr, 32),
      });
    } else if (holeShape === 'langloch') {
      holeShapes.push({
        kind: 'langloch',
        s: h.s,
        w: h.w,
        totalLen: hr * 4.8,
        totalW: hr * 2,
        poly: buildStadiumPoints(h.s, h.w, hr * 4.8, hr * 2, 15),
      });
    } else if (holeShape === 'raute') {
      const rd = hr * 1.25;
      holeShapes.push({
        kind: 'raute',
        s: h.s,
        w: h.w,
        rx: rd,
        ry: rd,
        poly: [
          [h.s - rd, h.w],
          [h.s, h.w - rd],
          [h.s + rd, h.w],
          [h.s, h.w + rd],
        ],
      });
    } else {
      holeShapes.push({
        kind: 'rund',
        s: h.s,
        w: h.w,
        r: hr,
      });
    }
  }

  // 4. Dornschlitz (zentriert bei s = 0, Länge 16 mm, Breite prongThickness + 1.5 mm, Doppelschlitz bei doppeldorn)
  const prongSlots = [];
  if (lay.prongSlot > 0) {
    const slotLen = 16.0;
    const slotW = Math.round(((+S.buckle.prongThickness || 2.6) + 1.5) * 10) / 10;
    const ys = S.buckle.type === 'doppeldorn'
      ? (+S.holes.rows === 2 ? [-S.holes.rowGap / 2, S.holes.rowGap / 2] : [-lay.Hi * 0.22, lay.Hi * 0.22])
      : [0];
    for (const yw of ys) {
      if (Math.abs(yw) + slotW / 2 < lay.h - 0.5) {
        prongSlots.push({
          s: 0,
          w: yw,
          totalLen: slotLen,
          totalW: slotW,
          poly: buildStadiumPoints(0, yw, slotLen, slotW, 15),
        });
      }
    }
  }

  // 5. Befestigungs-Stanzlöcher (Schrauben Ø 3,5 mm / Nieten Ø 3,0 mm) auf Riemenseite (+x) UND gespiegelt am Umschlag (-x)
  const fastenerHoles = [];
  if ((S.strap.attach === 'schrauben' || S.strap.attach === 'nieten') && lay.F >= 18) {
    const punchD = S.strap.attach === 'schrauben' ? 3.5 : 3.0;
    const prFast = punchD / 2;
    let centers;
    if (lay.W >= 30) {
      const sF = Math.min(lay.F - 6, Math.max(12, lay.F - 11));
      const wOff = Math.round(lay.W * 0.22 * 2) / 2;
      centers = [[sF, -wOff], [sF, wOff]];
    } else {
      const s1 = Math.min(lay.F - 12, Math.max(9, lay.F - 22));
      const s2 = Math.min(lay.F - 5, Math.max(s1 + 6, lay.F - 9));
      centers = [[s1, 0], [s2, 0]];
    }
    for (const sign of [-1, 1]) {
      for (const [sF, wF] of centers) {
        if (sF > 3 && sF < lay.F - prFast - 1) {
          fastenerHoles.push({ s: sign * sF, w: wF, r: prFast, d: punchD });
        }
      }
    }
  }

  // 6. Falzlinie (s = 0) & Zierrillen (strap.crease entlang w = ±(h - creaseDist))
  const foldLine = [0, -lay.h, 0, lay.h];
  const creaseLines = [];
  if (S.strap.crease) {
    const cd = clamp(+S.strap.creaseDist || 2.5, 0.5, lay.h - 0.5);
    const cStart = -lay.F + 2;
    const cEnd = Math.max(cStart + 4, lay.tipStart - 2);
    if (cEnd > cStart) {
      creaseLines.push([cStart, -lay.h + cd, cEnd, -lay.h + cd]);
      creaseLines.push([cStart, lay.h - cd, cEnd, lay.h - cd]);
    }
  }

  // 7. Nahtmarkierungen (Polylinien oder Ø 0,8 mm Laser-Stecheisenpunkte)
  const stitchInfo = opts.stitch || stitchPaths(S, lay);
  const sPaths = S.stitch.enabled ? stitchInfo.paths.slice() : [];
  // Falls Befestigung per Quernaht am Umschlag: auch gespiegelte Umschlag-Nahtlinie (-x) ergänzen
  if (S.stitch.enabled && S.strap.attach === 'naht' && lay.F > 8) {
    const dist = +S.stitch.distance || 3;
    sPaths.push([[-(lay.F - 7), -lay.h + dist], [-(lay.F - 7), lay.h - dist]]);
  }
  const prickCircles = S.stitch.enabled && stitchDots
    ? sampleStitchPrickDots(sPaths, S.stitch.length)
    : [];

  // 8. 50 × 10 mm Kalibrier-Referenzrechteck unterhalb des Musters
  const lowestFeatureW = keepers.length
    ? keepers[0].w + keeperW
    : lay.h + sa;
  const rulerW0 = lowestFeatureW + 16;
  const ruler = {
    x: -lay.F,
    w: rulerW0,
    width: 50.0,
    height: 10.0,
    label: '50 mm REF (1:1)',
    poly: [
      [-lay.F, rulerW0],
      [-lay.F + 50.0, rulerW0],
      [-lay.F + 50.0, rulerW0 + 10.0],
      [-lay.F, rulerW0 + 10.0],
    ],
  };

  // Exakte Gesamt-Bounding-Box in (s, w)
  let minS = -lay.F - sa;
  let maxS = Math.max(lay.L + sa, ruler.x + ruler.width);
  if (keepers.length) {
    const lastK = keepers[keepers.length - 1];
    maxS = Math.max(maxS, lastK.x + lastK.width);
  }
  const minW = -lay.h - sa;
  const maxW = ruler.w + ruler.height;

  return {
    S,
    lay,
    sa,
    stitchDots,
    outerContour,
    allowanceContour,
    keepers,
    keeperLen,
    keeperW,
    holeShapes,
    prongSlots,
    fastenerHoles,
    foldLine,
    creaseLines,
    stitchPaths: sPaths,
    prickCircles,
    ruler,
    bounds: { minS, maxS, minW, maxW },
  };
}

// ============================================================================
// 1. 1:1 AutoCAD R12 (AC1009) ASCII DXF Export
// ============================================================================
export function generateBeltDXF(st, opts = {}) {
  const G = buildCadPatternGeometry(st, opts);
  const out = [];
  const pair = (code, val) => {
    out.push(String(code).padStart(3, ' '), String(val));
  };

  // In DXF zeigt +Y nach oben -> dxfX = s, dxfY = -w
  // Dadurch liegt die obere Riemenkante (w = -h) bei y = +h, die untere bei y = -h,
  // und Lederschlaufen / Referenzlineal sauber unterhalb des Riemens bei y < -lay.h - 25!
  const dx = (s) => n4(s);
  const dy = (w) => n4(-w);

  const extMinX = G.bounds.minS;
  const extMaxX = G.bounds.maxS;
  const extMinY = -G.bounds.maxW;
  const extMaxY = -G.bounds.minW;

  const addLine = (layer, s1, w1, s2, w2) => {
    pair(0, 'LINE');
    pair(8, layer);
    pair(10, dx(s1));
    pair(20, dy(w1));
    pair(30, '0.0');
    pair(11, dx(s2));
    pair(21, dy(w2));
    pair(31, '0.0');
  };

  const addCircle = (layer, cs, cw, r) => {
    pair(0, 'CIRCLE');
    pair(8, layer);
    pair(10, dx(cs));
    pair(20, dy(cw));
    pair(30, '0.0');
    pair(40, n4(r));
  };

  const addPolyline = (layer, pts, closed = false) => {
    if (!pts || pts.length < 2) return;
    pair(0, 'POLYLINE');
    pair(8, layer);
    pair(66, 1);
    pair(10, '0.0');
    pair(20, '0.0');
    pair(30, '0.0');
    pair(70, closed ? 1 : 0);
    for (const [s, w] of pts) {
      pair(0, 'VERTEX');
      pair(8, layer);
      pair(10, dx(s));
      pair(20, dy(w));
      pair(30, '0.0');
    }
    pair(0, 'SEQEND');
    pair(8, layer);
  };

  const addText = (layer, s, w, height, text) => {
    const clean = String(text ?? '').replace(/[^\x20-\x7E]/g, '?');
    pair(0, 'TEXT');
    pair(8, layer);
    pair(10, dx(s));
    pair(20, dy(w));
    pair(30, '0.0');
    pair(40, n4(height));
    pair(1, clean);
    pair(7, 'STANDARD');
  };

  // --- HEADER ---
  pair(0, 'SECTION');
  pair(2, 'HEADER');
  pair(9, '$ACADVER');
  pair(1, 'AC1009');
  pair(9, '$INSBASE');
  pair(10, '0.0');
  pair(20, '0.0');
  pair(30, '0.0');
  pair(9, '$EXTMIN');
  pair(10, n4(extMinX));
  pair(20, n4(extMinY));
  pair(30, '0.0');
  pair(9, '$EXTMAX');
  pair(10, n4(extMaxX));
  pair(20, n4(extMaxY));
  pair(30, '0.0');
  pair(9, '$LIMMIN');
  pair(10, n4(extMinX));
  pair(20, n4(extMinY));
  pair(9, '$LIMMAX');
  pair(10, n4(extMaxX));
  pair(20, n4(extMaxY));
  pair(9, '$INSUNITS');
  pair(70, 4); // 4 = Millimeter
  pair(9, '$MEASUREMENT');
  pair(70, 1); // 1 = Metrisch
  pair(9, '$LUNITS');
  pair(70, 2);
  pair(9, '$LUPREC');
  pair(70, 4);
  pair(0, 'ENDSEC');

  // --- TABLES (LTYPE, LAYER, STYLE für strikte R12-Kompatibilität) ---
  pair(0, 'SECTION');
  pair(2, 'TABLES');

  // LTYPE
  pair(0, 'TABLE');
  pair(2, 'LTYPE');
  pair(70, 1);
  pair(0, 'LTYPE');
  pair(2, 'CONTINUOUS');
  pair(70, 0);
  pair(3, 'Solid line');
  pair(72, 65);
  pair(73, 0);
  pair(40, '0.0');
  pair(0, 'ENDTAB');

  // LAYER
  const layers = [
    ['0', 7],
    ['CUT_OUTER', 1],
    ['CUT_ALLOWANCE', 3],
    ['CUT_HOLES', 1],
    ['FOLD_CREASE', 5],
    ['STITCH_MARK', 4],
    ['REF_RULER', 7],
  ];
  pair(0, 'TABLE');
  pair(2, 'LAYER');
  pair(70, layers.length);
  for (const [name, aci] of layers) {
    pair(0, 'LAYER');
    pair(2, name);
    pair(70, 0);
    pair(62, aci);
    pair(6, 'CONTINUOUS');
  }
  pair(0, 'ENDTAB');

  // STYLE
  pair(0, 'TABLE');
  pair(2, 'STYLE');
  pair(70, 1);
  pair(0, 'STYLE');
  pair(2, 'STANDARD');
  pair(70, 0);
  pair(40, '0.0');
  pair(41, '1.0');
  pair(50, '0.0');
  pair(71, 0);
  pair(42, '3.0');
  pair(3, 'txt');
  pair(4, '');
  pair(0, 'ENDTAB');

  pair(0, 'ENDSEC');

  // --- BLOCKS ---
  pair(0, 'SECTION');
  pair(2, 'BLOCKS');
  pair(0, 'ENDSEC');

  // --- ENTITIES ---
  pair(0, 'SECTION');
  pair(2, 'ENTITIES');

  // 1. CUT_OUTER: Riemen-Außenkontur + Lederschlaufen-Zuschnitte
  addPolyline('CUT_OUTER', G.outerContour, true);
  for (const kp of G.keepers) {
    addPolyline('CUT_OUTER', kp.poly, true);
  }

  // 2. CUT_ALLOWANCE: Optionale Naht-/Zuschnittzugabe
  if (G.allowanceContour && G.sa > 0) {
    addPolyline('CUT_ALLOWANCE', G.allowanceContour, true);
  }

  // 3. CUT_HOLES: Dornlöcher, Dornschlitz(e) bei x = 0, Befestigungs-Stanzlöcher (±x)
  for (const h of G.holeShapes) {
    if (h.kind === 'rund') {
      addCircle('CUT_HOLES', h.s, h.w, h.r);
    } else {
      addPolyline('CUT_HOLES', h.poly, true);
    }
  }
  for (const slot of G.prongSlots) {
    addPolyline('CUT_HOLES', slot.poly, true);
  }
  for (const fh of G.fastenerHoles) {
    addCircle('CUT_HOLES', fh.s, fh.w, fh.r);
  }

  // 4. FOLD_CREASE: Falzlinie bei x = 0 + Zierrillen
  addLine('FOLD_CREASE', G.foldLine[0], G.foldLine[1], G.foldLine[2], G.foldLine[3]);
  for (const cl of G.creaseLines) {
    addLine('FOLD_CREASE', cl[0], cl[1], cl[2], cl[3]);
  }

  // 5. STITCH_MARK: Naht-Polylinien oder Ø 0,8 mm Stecheisen-Stanzkreise
  if (G.S.stitch.enabled) {
    if (G.stitchDots) {
      for (const [s, w] of G.prickCircles) {
        addCircle('STITCH_MARK', s, w, 0.4); // Ø 0.8 mm
      }
    } else {
      for (const p of G.stitchPaths) {
        addPolyline('STITCH_MARK', p, false);
      }
    }
  }

  // 6. REF_RULER: 50,0 × 10,0 mm Kalibrierrechteck + Textlabel
  addPolyline('REF_RULER', G.ruler.poly, true);
  addText('REF_RULER', G.ruler.x + 3.0, G.ruler.w + 6.4, 3.0, G.ruler.label);

  pair(0, 'ENDSEC');
  pair(0, 'EOF');

  return out.join('\r\n') + '\r\n';
}

// ============================================================================
// 2. 1:1 Millimeter-SVG Export für Laser Cutter & Plotter
// ============================================================================
function stadiumSvgPath(cx, cy, totalLen, totalW) {
  const r = totalW / 2;
  const hs = Math.max(0, totalLen / 2 - r);
  if (hs < 1e-4) {
    return `M ${n3(cx - r)} ${n3(cy)} A ${n3(r)} ${n3(r)} 0 1 0 ${n3(cx + r)} ${n3(cy)} A ${n3(r)} ${n3(r)} 0 1 0 ${n3(cx - r)} ${n3(cy)} Z`;
  }
  const xL = cx - hs;
  const xR = cx + hs;
  return (
    `M ${n3(xL)} ${n3(cy - r)} ` +
    `L ${n3(xR)} ${n3(cy - r)} ` +
    `A ${n3(r)} ${n3(r)} 0 0 1 ${n3(xR)} ${n3(cy + r)} ` +
    `L ${n3(xL)} ${n3(cy + r)} ` +
    `A ${n3(r)} ${n3(r)} 0 0 1 ${n3(xL)} ${n3(cy - r)} Z`
  );
}

function pointsAttr(pts, X, Y) {
  return pts.map(([s, w]) => `${n3(X(s))},${n3(Y(w))}`).join(' ');
}

export function generateBeltSVG(st, opts = {}) {
  const G = buildCadPatternGeometry(st, opts);
  const pad = 10;
  const offX = -G.bounds.minS + pad;
  const offY = -G.bounds.minW + pad;
  const W = round3(G.bounds.maxS - G.bounds.minS + 2 * pad);
  const H = round3(G.bounds.maxW - G.bounds.minW + 2 * pad);

  const X = (s) => s + offX;
  const Y = (w) => w + offY;

  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n3(W)}mm" height="${n3(H)}mm" viewBox="0 0 ${n3(W)} ${n3(H)}">`
  );
  lines.push(
    `  <title>${escXml(G.S.name || 'Guertel')} – 1:1 CAD Schnittmuster (${n3(G.lay.L + G.lay.F)} x ${n3(G.lay.W)} mm)</title>`
  );

  // #cut-outer
  lines.push('  <g id="cut-outer" stroke="#ff0000" stroke-width="0.1" fill="none">');
  lines.push(`    <polygon points="${pointsAttr(G.outerContour, X, Y)}" />`);
  lines.push('  </g>');

  // #cut-allowance
  lines.push('  <g id="cut-allowance" stroke="#00aa44" stroke-width="0.1" stroke-dasharray="2 1.5" fill="none">');
  if (G.allowanceContour && G.sa > 0) {
    lines.push(`    <polygon points="${pointsAttr(G.allowanceContour, X, Y)}" />`);
  }
  lines.push('  </g>');

  // #cut-holes
  lines.push('  <g id="cut-holes" stroke="#ff0000" stroke-width="0.1" fill="none">');
  for (const h of G.holeShapes) {
    if (h.kind === 'rund') {
      lines.push(`    <circle cx="${n3(X(h.s))}" cy="${n3(Y(h.w))}" r="${n3(h.r)}" />`);
    } else if (h.kind === 'oval') {
      lines.push(`    <ellipse cx="${n3(X(h.s))}" cy="${n3(Y(h.w))}" rx="${n3(h.rx)}" ry="${n3(h.ry)}" />`);
    } else if (h.kind === 'langloch') {
      lines.push(`    <path d="${stadiumSvgPath(X(h.s), Y(h.w), h.totalLen, h.totalW)}" />`);
    } else {
      lines.push(`    <polygon points="${pointsAttr(h.poly, X, Y)}" />`);
    }
  }
  for (const slot of G.prongSlots) {
    lines.push(`    <path d="${stadiumSvgPath(X(slot.s), Y(slot.w), slot.totalLen, slot.totalW)}" />`);
  }
  for (const fh of G.fastenerHoles) {
    lines.push(`    <circle cx="${n3(X(fh.s))}" cy="${n3(Y(fh.w))}" r="${n3(fh.r)}" />`);
  }
  lines.push('  </g>');

  // #fold-crease
  lines.push('  <g id="fold-crease" stroke="#0066ff" stroke-width="0.1" stroke-dasharray="3 2" fill="none">');
  lines.push(
    `    <line x1="${n3(X(G.foldLine[0]))}" y1="${n3(Y(G.foldLine[1]))}" x2="${n3(X(G.foldLine[2]))}" y2="${n3(Y(G.foldLine[3]))}" />`
  );
  for (const cl of G.creaseLines) {
    lines.push(`    <line x1="${n3(X(cl[0]))}" y1="${n3(Y(cl[1]))}" x2="${n3(X(cl[2]))}" y2="${n3(Y(cl[3]))}" />`);
  }
  lines.push('  </g>');

  // #stitch-mark
  lines.push('  <g id="stitch-mark" stroke="#00aacc" stroke-width="0.1" fill="none">');
  if (G.S.stitch.enabled) {
    if (G.stitchDots) {
      for (const [s, w] of G.prickCircles) {
        lines.push(`    <circle cx="${n3(X(s))}" cy="${n3(Y(w))}" r="0.4" />`);
      }
    } else {
      const sLen = Math.max(1.0, +G.S.stitch.length || 3.6);
      const dash = `${n3(sLen * 0.68)} ${n3(sLen * 0.32)}`;
      for (const p of G.stitchPaths) {
        lines.push(`    <polyline points="${pointsAttr(p, X, Y)}" stroke-dasharray="${dash}" />`);
      }
    }
  }
  lines.push('  </g>');

  // #keepers
  lines.push('  <g id="keepers" stroke="#ff0000" stroke-width="0.1" fill="none">');
  for (const kp of G.keepers) {
    lines.push(
      `    <rect x="${n3(X(kp.x))}" y="${n3(Y(kp.w))}" width="${n3(kp.width)}" height="${n3(kp.height)}" />`
    );
  }
  lines.push('  </g>');

  // #ref-ruler
  lines.push('  <g id="ref-ruler" stroke="#111111" stroke-width="0.15" fill="none">');
  lines.push(
    `    <rect x="${n3(X(G.ruler.x))}" y="${n3(Y(G.ruler.w))}" width="${n3(G.ruler.width)}" height="${n3(G.ruler.height)}" />`
  );
  for (let mm = 10; mm < 50; mm += 10) {
    const tx = X(G.ruler.x + mm);
    lines.push(`    <line x1="${n3(tx)}" y1="${n3(Y(G.ruler.w))}" x2="${n3(tx)}" y2="${n3(Y(G.ruler.w + 2.2))}" />`);
  }
  lines.push(
    `    <text x="${n3(X(G.ruler.x + 25))}" y="${n3(Y(G.ruler.w + 6.8))}" font-family="system-ui, Helvetica, Arial, sans-serif" font-size="3.1" text-anchor="middle" fill="#111111" stroke="none">${escXml(G.ruler.label)}</text>`
  );
  lines.push('  </g>');

  lines.push('</svg>');
  return lines.join('\n') + '\n';
}

// ============================================================================
// 3. Material- & Stückkosten-Kalkulator (EUR)
// ============================================================================
export const DEFAULT_COST_PRICES = {
  leatherPerDm2: 1.35,      // €/dm² Obermaterial
  liningPerDm2: 0.75,       // €/dm² Futter / Rückseite
  wastePct: 18,             // % Verschnittzuschlag
  bucklePrice: 6.50,        // € Schnalle
  fastenerPrice: 0.45,      // € je Chicago-Schraube / Niete
  eyeletPrice: 0.15,        // € je Öse
  tipCapPrice: 2.20,        // € Endkappe
  metalKeeperPrice: 1.80,   // € je Metall- / 3D-Schlaufe
  studPrice: 0.35,          // € je Zierniete / Concho
  threadPerM: 0.08,         // €/m Nähgarn
  edgePaintPerBelt: 0.60,   // € Kantenlack (0.15 € bei unlackierter Kante)
  laborMinutes: 35,         // min Arbeitszeit pro Gürtel
  hourlyRate: 48.00,        // €/h Stundensatz
  overheadPct: 10,          // % Gemeinkostenzuschlag
  marginMultiplier: 2.6,    // UVP-Faktor netto
  vatPct: 19,               // % MwSt
};

export function calculateBeltCost(st, prices = {}) {
  const S = ensureState(st);
  const lay = computeLayout(S);
  const stitch = stitchPaths(S, lay);
  const studCount = computeStudCount(S, lay);

  const num = (v, def) => (v != null && Number.isFinite(+v) ? Math.max(0, +v) : def);
  const isPaintedEdge = S.edge.style === 'lackiert';
  const defaultEdgeCost = isPaintedEdge ? DEFAULT_COST_PRICES.edgePaintPerBelt : 0.15;
  const resolvedEdgeCost =
    prices && prices.edgePaintPerBelt != null &&
    (isPaintedEdge || +prices.edgePaintPerBelt !== DEFAULT_COST_PRICES.edgePaintPerBelt)
      ? num(prices.edgePaintPerBelt, defaultEdgeCost)
      : defaultEdgeCost;

  const P = {
    leatherPerDm2: num(prices?.leatherPerDm2, DEFAULT_COST_PRICES.leatherPerDm2),
    liningPerDm2: num(prices?.liningPerDm2, DEFAULT_COST_PRICES.liningPerDm2),
    wastePct: num(prices?.wastePct, DEFAULT_COST_PRICES.wastePct),
    bucklePrice: num(prices?.bucklePrice, DEFAULT_COST_PRICES.bucklePrice),
    fastenerPrice: num(prices?.fastenerPrice, DEFAULT_COST_PRICES.fastenerPrice),
    eyeletPrice: num(prices?.eyeletPrice, DEFAULT_COST_PRICES.eyeletPrice),
    tipCapPrice: num(prices?.tipCapPrice, DEFAULT_COST_PRICES.tipCapPrice),
    metalKeeperPrice: num(prices?.metalKeeperPrice, DEFAULT_COST_PRICES.metalKeeperPrice),
    studPrice: num(prices?.studPrice, DEFAULT_COST_PRICES.studPrice),
    threadPerM: num(prices?.threadPerM, DEFAULT_COST_PRICES.threadPerM),
    edgePaintPerBelt: resolvedEdgeCost,
    laborMinutes: num(prices?.laborMinutes, DEFAULT_COST_PRICES.laborMinutes),
    hourlyRate: num(prices?.hourlyRate, DEFAULT_COST_PRICES.hourlyRate),
    overheadPct: num(prices?.overheadPct, DEFAULT_COST_PRICES.overheadPct),
    marginMultiplier: num(prices?.marginMultiplier, DEFAULT_COST_PRICES.marginMultiplier),
    vatPct: num(prices?.vatPct, DEFAULT_COST_PRICES.vatPct),
  };

  // --- Exakte Flächenmengen in dm² (1 dm² = 10.000 mm²) ---
  const strapNetDm2 = ((lay.L + lay.F) * lay.W) / 10000;
  const K = S.keepers;
  const keeperCountTotal = Math.max(0, K.count | 0);
  const isLeatherKeeper = keeperCountTotal > 0 && K.style === 'leder';
  const leatherKeeperCount = isLeatherKeeper ? keeperCountTotal : 0;
  const metalKeeperCount = !isLeatherKeeper ? keeperCountTotal : 0;
  const keeperLenMm = Math.round(2 * lay.W + 4 * lay.t + 18);
  const keeperNetDm2 = isLeatherKeeper ? (leatherKeeperCount * keeperLenMm * (+K.width || 12)) / 10000 : 0;

  const wasteFactor = 1 + P.wastePct / 100;
  const leatherNetDm2 = strapNetDm2 + keeperNetDm2;
  const leatherGrossDm2 = leatherNetDm2 * wasteFactor;

  const backMode = st?.back?.mode ?? S.leather?.backStyle ?? 'gleich';
  const hasSeparateLining = backMode !== 'gleich';
  const liningNetDm2 = hasSeparateLining ? strapNetDm2 : 0;
  const liningGrossDm2 = hasSeparateLining ? strapNetDm2 * wasteFactor : 0;

  // --- Exakte Naht- & Garnlänge ---
  let stitchPathMm = 0;
  if (S.stitch.enabled) {
    for (const pts of stitch.paths) {
      for (let i = 1; i < pts.length; i++) {
        stitchPathMm += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      }
    }
  }
  const threadMeters = S.stitch.enabled ? (stitchPathMm / 1000) * 2.35 : 0;

  // --- Beschläge (Stückzahlen & Einzelposten) ---
  const buckleCount = 1;
  const fastenerCount = S.strap.attach === 'schrauben' || S.strap.attach === 'nieten' ? 2 : 0;
  const eyeletCount = S.holes.eyelets ? lay.holes.length : 0;
  const tipCapCount = S.tipCap && S.tipCap.enabled ? 1 : 0;

  const hardware = {
    buckle: {
      count: buckleCount,
      unitPrice: P.bucklePrice,
      total: buckleCount * P.bucklePrice,
      label: 'Schnalle',
    },
    fasteners: {
      count: fastenerCount,
      unitPrice: P.fastenerPrice,
      total: fastenerCount * P.fastenerPrice,
      label: S.strap.attach === 'nieten' ? 'Hohlnieten' : 'Chicago-Schrauben',
    },
    eyelets: {
      count: eyeletCount,
      unitPrice: P.eyeletPrice,
      total: eyeletCount * P.eyeletPrice,
      label: 'Lochösen',
    },
    tipCap: {
      count: tipCapCount,
      unitPrice: P.tipCapPrice,
      total: tipCapCount * P.tipCapPrice,
      label: 'Endkappe',
    },
    metalKeepers: {
      count: metalKeeperCount,
      unitPrice: P.metalKeeperPrice,
      total: metalKeeperCount * P.metalKeeperPrice,
      label: K.style === 'modell' ? '3D-Schlaufen' : 'Metallschlaufen',
    },
    studs: {
      count: studCount,
      unitPrice: P.studPrice,
      total: studCount * P.studPrice,
      label: 'Ziernieten / Conchos',
    },
  };

  // --- Teilkosten & Kalkulationsstufen ---
  const leatherCost = leatherGrossDm2 * P.leatherPerDm2;
  const liningCost = liningGrossDm2 * P.liningPerDm2;
  const materialTotal = leatherCost + liningCost;

  const hardwareTotal =
    hardware.buckle.total +
    hardware.fasteners.total +
    hardware.eyelets.total +
    hardware.tipCap.total +
    hardware.metalKeepers.total +
    hardware.studs.total;

  const threadCost = threadMeters * P.threadPerM;
  const edgePaintCost = P.edgePaintPerBelt;
  const consumablesTotal = threadCost + edgePaintCost;

  const laborCost = (P.laborMinutes / 60) * P.hourlyRate;
  const directSubtotal = materialTotal + hardwareTotal + consumablesTotal + laborCost;
  const overheadCost = directSubtotal * (P.overheadPct / 100);
  const unitCost = directSubtotal + overheadCost; // Herstellkosten netto
  const wholesalePrice = unitCost * 1.45;
  const retailNet = unitCost * P.marginMultiplier;
  const vatAmount = retailNet * (P.vatPct / 100);
  const retailGross = retailNet * (1 + P.vatPct / 100);

  // --- Strukturierte Positionsliste für UI- und PDF-Tabellen ---
  const matName = (MATERIALS[S.leather.material] || {}).name || S.leather.material || 'Oberleder';
  const lines = [];

  lines.push({
    id: 'leather',
    category: 'Material',
    label: `Obermaterial (${matName})`,
    detail: `Netto ${fmtDE(leatherNetDm2, 2)} dm² + ${fmtDE(P.wastePct, 0)} % Verschnitt`,
    qty: round2(leatherGrossDm2),
    unit: 'dm²',
    unitPrice: P.leatherPerDm2,
    total: round2(leatherCost),
  });

  if (hasSeparateLining) {
    lines.push({
      id: 'lining',
      category: 'Material',
      label: `Futter / Rückseite (${backMode === 'glatt' ? 'Glattleder' : 'Velours'})`,
      detail: `Netto ${fmtDE(liningNetDm2, 2)} dm² + ${fmtDE(P.wastePct, 0)} % Verschnitt`,
      qty: round2(liningGrossDm2),
      unit: 'dm²',
      unitPrice: P.liningPerDm2,
      total: round2(liningCost),
    });
  }

  lines.push({
    id: 'buckle',
    category: 'Beschläge',
    label: hardware.buckle.label,
    detail: `${S.buckle.type} · ${S.buckle.finish}`,
    qty: buckleCount,
    unit: 'Stk',
    unitPrice: P.bucklePrice,
    total: round2(hardware.buckle.total),
  });

  if (fastenerCount > 0) {
    lines.push({
      id: 'fasteners',
      category: 'Beschläge',
      label: hardware.fasteners.label,
      detail: S.strap.attach === 'schrauben' ? 'Ø 3,5 mm am Umschlag' : 'Ø 3,0 mm am Umschlag',
      qty: fastenerCount,
      unit: 'Stk',
      unitPrice: P.fastenerPrice,
      total: round2(hardware.fasteners.total),
    });
  }

  if (eyeletCount > 0) {
    lines.push({
      id: 'eyelets',
      category: 'Beschläge',
      label: hardware.eyelets.label,
      detail: `Ø ${fmtDE(lay.holeD, 1)} mm · ${S.holes.eyeletFinish}`,
      qty: eyeletCount,
      unit: 'Stk',
      unitPrice: P.eyeletPrice,
      total: round2(hardware.eyelets.total),
    });
  }

  if (tipCapCount > 0) {
    lines.push({
      id: 'tipCap',
      category: 'Beschläge',
      label: hardware.tipCap.label,
      detail: `Länge ${fmtDE(S.tipCap.length, 0)} mm · ${S.tipCap.finish}`,
      qty: tipCapCount,
      unit: 'Stk',
      unitPrice: P.tipCapPrice,
      total: round2(hardware.tipCap.total),
    });
  }

  if (metalKeeperCount > 0) {
    lines.push({
      id: 'metalKeepers',
      category: 'Beschläge',
      label: hardware.metalKeepers.label,
      detail: `Breite ${fmtDE(K.width, 0)} mm · ${K.finish}`,
      qty: metalKeeperCount,
      unit: 'Stk',
      unitPrice: P.metalKeeperPrice,
      total: round2(hardware.metalKeepers.total),
    });
  }

  if (studCount > 0) {
    lines.push({
      id: 'studs',
      category: 'Beschläge',
      label: hardware.studs.label,
      detail: `${S.studs.shape} Ø ${fmtDE(S.studs.size, 1)} mm · ${S.studs.finish}`,
      qty: studCount,
      unit: 'Stk',
      unitPrice: P.studPrice,
      total: round2(hardware.studs.total),
    });
  }

  if (S.stitch.enabled && threadMeters > 0) {
    lines.push({
      id: 'thread',
      category: 'Verbrauch',
      label: 'Nähgarn (inkl. Unterfaden & Vernähung)',
      detail: `Nahtlänge ${fmtDE(stitchPathMm / 1000, 2)} m × Faktor 2,35`,
      qty: round2(threadMeters),
      unit: 'm',
      unitPrice: P.threadPerM,
      total: round2(threadCost),
    });
  }

  lines.push({
    id: 'edgePaint',
    category: 'Verbrauch',
    label: isPaintedEdge ? 'Kantenlack & Grundierung' : 'Kantenwachs / Kantenfinish',
    detail: `Kantenstil: ${S.edge.style} (R ${fmtDE(S.edge.radius, 1)} mm)`,
    qty: 1,
    unit: 'pausch.',
    unitPrice: P.edgePaintPerBelt,
    total: round2(edgePaintCost),
  });

  lines.push({
    id: 'labor',
    category: 'Fertigung',
    label: 'Arbeitszeit (Zuschnitt, Kante, Montage)',
    detail: `${fmtDE(P.laborMinutes, 0)} min @ ${fmtDE(P.hourlyRate, 2)} €/h`,
    qty: round2(P.laborMinutes),
    unit: 'min',
    unitPrice: round2(P.hourlyRate / 60),
    total: round2(laborCost),
  });

  lines.push({
    id: 'overhead',
    category: 'Gemeinkosten',
    label: `Gemeinkostenzuschlag (${fmtDE(P.overheadPct, 0)} %)`,
    detail: 'Werkstatt, Werkzeugverschleiß, Rüstzeit',
    qty: round2(P.overheadPct),
    unit: '%',
    unitPrice: round2(directSubtotal / 100),
    total: round2(overheadCost),
  });

  return {
    prices: P,
    strapNetDm2: round3(strapNetDm2),
    keeperNetDm2: round3(keeperNetDm2),
    leatherNetDm2: round3(leatherNetDm2),
    leatherGrossDm2: round3(leatherGrossDm2),
    liningNetDm2: round3(liningNetDm2),
    liningGrossDm2: round3(liningGrossDm2),
    stitchPathMm: round2(stitchPathMm),
    threadMeters: round3(threadMeters),
    counts: {
      buckle: buckleCount,
      fasteners: fastenerCount,
      eyelets: eyeletCount,
      tipCap: tipCapCount,
      leatherKeepers: leatherKeeperCount,
      metalKeepers: metalKeeperCount,
      studs: studCount,
      holes: lay.holes.length,
    },
    hardware,
    leatherCost: round2(leatherCost),
    liningCost: round2(liningCost),
    materialTotal: round2(materialTotal),
    hardwareTotal: round2(hardwareTotal),
    threadCost: round2(threadCost),
    edgePaintCost: round2(edgePaintCost),
    consumablesTotal: round2(consumablesTotal),
    laborCost: round2(laborCost),
    overheadCost: round2(overheadCost),
    unitCost: round2(unitCost),
    wholesalePrice: round2(wholesalePrice),
    retailNet: round2(retailNet),
    vatAmount: round2(vatAmount),
    retailGross: round2(retailGross),
    lines,
  };
}

// ============================================================================
// 4. Vergrößerte Riemen-Querschnittsansicht (Architektur-/Werkstattzeichnung)
// ============================================================================
function parseHexRgb(hex, fallback = [122, 68, 38]) {
  if (typeof hex !== 'string') return fallback;
  const s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return [
      parseInt(s[0] + s[0], 16),
      parseInt(s[1] + s[1], 16),
      parseInt(s[2] + s[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(s)) {
    return [
      parseInt(s.slice(0, 2), 16),
      parseInt(s.slice(2, 4), 16),
      parseInt(s.slice(4, 6), 16),
    ];
  }
  return fallback;
}

function shadeHex(hex, amt = 0) {
  const [r, g, b] = parseHexRgb(hex);
  const f = (c) => {
    const v = amt >= 0 ? c + (255 - c) * amt : c * (1 + amt);
    return clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  };
  return `#${f(r)}${f(g)}${f(b)}`;
}

// Baut den Querschnittspfad inkl. Kantenrundung (oder Rohkanten-Fase), Zierrillen & Nahtrillen
function traceStrapSectionPath(ctx, X, Y, W, t, er, rawEdge, creasesW, grooveWs, grooveW, grooveD) {
  const xL = -W / 2;
  const xR = W / 2;
  const yT = -t / 2;
  const yB = t / 2;

  // Kerben entlang einer horizontalen Fläche (oben dir = +1 nach unten, unten dir = -1 nach oben)
  // sortiert in Laufrichtung des Pfads
  const collectNotches = (dir) => {
    const items = [];
    if (dir > 0) {
      for (const cw of creasesW) {
        items.push({ w: cw, halfW: 0.34, depth: Math.min(0.36, t * 0.11), shape: 'v' });
      }
    }
    for (const gw of grooveWs) {
      items.push({ w: gw, halfW: grooveW / 2, depth: grooveD, shape: 'u' });
    }
    const minW = xL + er + 0.15;
    const maxW = xR - er - 0.15;
    return items
      .filter((n) => n.w - n.halfW > minW && n.w + n.halfW < maxW)
      .sort((a, b) => (dir > 0 ? a.w - b.w : b.w - a.w));
  };

  ctx.beginPath();

  // Start oben links nach der Eckrundung / Fase
  ctx.moveTo(X(xL + er), Y(yT));

  // Obere Fläche von links nach rechts (inkl. V-Zierrillen und U-Nahtrillen)
  for (const n of collectNotches(1)) {
    ctx.lineTo(X(n.w - n.halfW), Y(yT));
    if (n.shape === 'v') {
      ctx.lineTo(X(n.w), Y(yT + n.depth));
    } else {
      ctx.quadraticCurveTo(X(n.w), Y(yT + n.depth * 1.35), X(n.w + n.halfW), Y(yT));
      continue;
    }
    ctx.lineTo(X(n.w + n.halfW), Y(yT));
  }
  ctx.lineTo(X(xR - er), Y(yT));

  // Rechte Kante (oben -> unten)
  if (er > 0.02) {
    if (rawEdge) {
      ctx.lineTo(X(xR), Y(yT + er));
      ctx.lineTo(X(xR), Y(yB - er));
      ctx.lineTo(X(xR - er), Y(yB));
    } else {
      ctx.arc(X(xR - er), Y(yT + er), Math.abs(X(er) - X(0)), -Math.PI / 2, 0, false);
      ctx.lineTo(X(xR), Y(yB - er));
      ctx.arc(X(xR - er), Y(yB - er), Math.abs(X(er) - X(0)), 0, Math.PI / 2, false);
    }
  } else {
    ctx.lineTo(X(xR), Y(yT));
    ctx.lineTo(X(xR), Y(yB));
  }

  // Untere Fläche von rechts nach links (inkl. unterer Nahtrillen)
  for (const n of collectNotches(-1)) {
    ctx.lineTo(X(n.w + n.halfW), Y(yB));
    ctx.quadraticCurveTo(X(n.w), Y(yB - n.depth * 1.35), X(n.w - n.halfW), Y(yB));
  }
  ctx.lineTo(X(xL + er), Y(yB));

  // Linke Kante (unten -> oben)
  if (er > 0.02) {
    if (rawEdge) {
      ctx.lineTo(X(xL), Y(yB - er));
      ctx.lineTo(X(xL), Y(yT + er));
      ctx.lineTo(X(xL + er), Y(yT));
    } else {
      ctx.arc(X(xL + er), Y(yB - er), Math.abs(X(er) - X(0)), Math.PI / 2, Math.PI, false);
      ctx.lineTo(X(xL), Y(yT + er));
      ctx.arc(X(xL + er), Y(yT + er), Math.abs(X(er) - X(0)), Math.PI, Math.PI * 1.5, false);
    }
  } else {
    ctx.lineTo(X(xL), Y(yB));
    ctx.lineTo(X(xL), Y(yT));
  }

  ctx.closePath();
}

export function drawCrossSection(ctx, cw, ch, st, lay, pal) {
  if (!ctx || !(cw > 0) || !(ch > 0)) return null;
  const S = ensureState(st);
  const L = lay || computeLayout(S);
  const P = pal || PALETTE.dark;
  const [bgR, bgG, bgB] = parseHexRgb(P.bg, [42, 44, 49]);
  const isLight = 0.2126 * bgR + 0.7152 * bgG + 0.0722 * bgB > 140;

  const W = L.W;
  const t = L.t;
  const er = clamp(+S.edge.radius || 0, 0, Math.min(t * 0.48, W * 0.25));
  const rawEdge = S.edge.style === 'roh';
  const paintedEdge = S.edge.style === 'lackiert';
  const backMode = st?.back?.mode ?? S.leather?.backStyle ?? 'gleich';
  const separateBack = backMode !== 'gleich';
  const suedeBack =
    (separateBack && (backMode === 'wildleder' || backMode === 'nubuk')) ||
    (!separateBack && (S.leather.material === 'wildleder' || S.leather.material === 'nubuk'));

  ctx.save();

  // Hintergrund
  ctx.fillStyle = P.bg;
  ctx.fillRect(0, 0, cw, ch);

  // Layout-Zonen (Kopfzeile, Zeichenfläche, Legende unten)
  const headerH = Math.max(26, Math.min(36, ch * 0.11));
  const legendH = Math.max(30, Math.min(40, ch * 0.13));
  const padLeft = Math.max(58, Math.min(92, cw * 0.14));
  const padRight = Math.max(58, Math.min(96, cw * 0.15));
  const padTop = headerH + Math.max(32, Math.min(50, ch * 0.14));
  const padBot = legendH + Math.max(36, Math.min(52, ch * 0.15));

  const availW = Math.max(60, cw - padLeft - padRight);
  const availH = Math.max(36, ch - padTop - padBot);
  const ppm = Math.min(availW / Math.max(12, W), availH / Math.max(t * 1.6, 5.2));

  const ox = padLeft + availW / 2;
  const oy = padTop + availH / 2;
  const X = (wMm) => ox + wMm * ppm;
  const Y = (nMm) => oy + nMm * ppm;

  // --- Dezentes Millimeter-Raster (1 mm / 5 mm / 10 mm) ---
  const gridSteps = [
    [1, P.grid, 0.55],
    [5, P.grid2, 0.85],
    [10, P.grid2, 1.15],
  ];
  for (const [step, col, alpha] of gridSteps) {
    if (step * ppm < 5.5) continue;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const wMin = Math.floor((-ox / ppm) / step) * step;
    const wMax = Math.ceil(((cw - ox) / ppm) / step) * step;
    const nMin = Math.floor(((headerH - oy) / ppm) / step) * step;
    const nMax = Math.ceil(((ch - legendH - 6 - oy) / ppm) / step) * step;
    for (let wm = wMin; wm <= wMax; wm += step) {
      const px = Math.round(X(wm)) + 0.5;
      ctx.moveTo(px, headerH);
      ctx.lineTo(px, ch - legendH - 6);
    }
    for (let nm = nMin; nm <= nMax; nm += step) {
      const py = Math.round(Y(nm)) + 0.5;
      if (py >= headerH && py <= ch - legendH - 6) {
        ctx.moveTo(0, py);
        ctx.lineTo(cw, py);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  // Symmetrieachse (w = 0)
  ctx.save();
  ctx.strokeStyle = P.hidden;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1;
  ctx.setLineDash([7, 3, 2, 3]);
  ctx.beginPath();
  ctx.moveTo(Math.round(ox) + 0.5, Y(-t / 2) - 18);
  ctx.lineTo(Math.round(ox) + 0.5, Y(t / 2) + 14);
  ctx.stroke();
  ctx.restore();

  // --- Naht- & Zierrillen-Positionen bestimmen ---
  const creasesW = [];
  const cd = clamp(+S.strap.creaseDist || 2.5, 0.5, W / 2 - 0.4);
  if (S.strap.crease && cd < W / 2 - 0.3) {
    creasesW.push(-W / 2 + cd, W / 2 - cd);
  }

  const stitchDist = +S.stitch.distance || 3;
  const thr = Math.max(0.25, +S.stitch.thread || 0.7);
  const stitchWs = [];
  if (S.stitch.enabled) {
    if (S.stitch.layout === 'mitte') {
      stitchWs.push(0);
    } else if (S.stitch.layout === 'oben') {
      stitchWs.push(-W / 2 + stitchDist);
    } else if (S.stitch.layout === 'doppelt') {
      const d2 = stitchDist + Math.max(2.2, thr * 3.4);
      stitchWs.push(-W / 2 + stitchDist, -W / 2 + d2, W / 2 - d2, W / 2 - stitchDist);
    } else {
      stitchWs.push(-W / 2 + stitchDist, W / 2 - stitchDist);
    }
  }
  const validStitchWs = stitchWs.filter((sw) => Math.abs(sw) < W / 2 - Math.max(0.4, er * 0.6));
  const grooveD = S.stitch.enabled && S.stitch.groove ? Math.min(0.42, thr * 0.52, t * 0.14) : 0;
  const grooveW = thr * 1.45;
  const grooveWs = grooveD > 0 ? validStitchWs : [];

  // --- Riemenkörper: Oberleder (65 % bzw. 100 %) & Futter / Rückseite (35 %) ---
  const splitRatio = separateBack ? 0.65 : 1.0;
  const ySplitMm = -t / 2 + t * splitRatio;

  // Weicher Schlagschatten unter dem Querschnitt
  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(15, 20, 30, 0.14)' : 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = Math.max(6, t * ppm * 0.25);
  ctx.shadowOffsetY = Math.max(2, t * ppm * 0.08);
  traceStrapSectionPath(ctx, X, Y, W, t, er, rawEdge, creasesW, grooveWs, grooveW, grooveD);
  ctx.fillStyle = S.leather.color || '#7a4426';
  ctx.fill();
  ctx.restore();

  // Geclippte Innenfüllung (Oberleder + Futter + Faserstruktur + Kantenlack-Wulst)
  ctx.save();
  traceStrapSectionPath(ctx, X, Y, W, t, er, rawEdge, creasesW, grooveWs, grooveW, grooveD);
  ctx.clip();

  // 1. Oberleder-Schicht
  const topCol = S.leather.color || '#7a4426';
  const topGrad = ctx.createLinearGradient(0, Y(-t / 2), 0, Y(ySplitMm));
  topGrad.addColorStop(0, shadeHex(topCol, 0.10));
  topGrad.addColorStop(0.25, topCol);
  topGrad.addColorStop(1, shadeHex(topCol, -0.10));
  ctx.fillStyle = topGrad;
  ctx.fillRect(X(-W / 2) - 4, Y(-t / 2) - 4, W * ppm + 8, (ySplitMm + t / 2) * ppm + 6);

  // Feine Narben-/Porenstruktur nahe der Oberseite
  ctx.fillStyle = shadeHex(topCol, -0.24);
  ctx.globalAlpha = 0.25;
  const poreStep = Math.max(4, ppm * 0.75);
  for (let px = X(-W / 2 + er * 0.5); px < X(W / 2 - er * 0.5); px += poreStep) {
    const py = Y(-t / 2) + Math.max(1.5, ppm * 0.14) + ((Math.round(px) % 3) * 0.7);
    ctx.fillRect(px, py, Math.max(1.2, ppm * 0.16), Math.max(1, ppm * 0.08));
  }
  ctx.globalAlpha = 1;

  // 2. Futter / Rückseite (untere ~35 %, falls aktiv)
  const backCol = separateBack ? (S.leather.backColor || '#b98a62') : topCol;
  if (separateBack) {
    const botGrad = ctx.createLinearGradient(0, Y(ySplitMm), 0, Y(t / 2));
    botGrad.addColorStop(0, shadeHex(backCol, -0.06));
    botGrad.addColorStop(1, shadeHex(backCol, 0.08));
    ctx.fillStyle = botGrad;
    ctx.fillRect(X(-W / 2) - 4, Y(ySplitMm), W * ppm + 8, (t / 2 - ySplitMm) * ppm + 6);

    // Klebe-/Trennfuge zwischen Oberleder und Futter
    ctx.strokeStyle = shadeHex(topCol, -0.38);
    ctx.lineWidth = Math.max(1, ppm * 0.06);
    ctx.setLineDash([4, 2]);
    ctx.beginPath();
    ctx.moveTo(X(-W / 2), Y(ySplitMm));
    ctx.lineTo(X(W / 2), Y(ySplitMm));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Velours-/Rauleder-Faserschraffur (bei wildleder / nubuk)
  if (suedeBack) {
    const hatchTop = separateBack ? Y(ySplitMm) + 1 : Y(t * 0.18);
    const hatchBot = Y(t / 2) + 2;
    ctx.save();
    ctx.strokeStyle = shadeHex(backCol, -0.28);
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = Math.max(0.9, ppm * 0.055);
    const hStep = Math.max(4.5, ppm * 0.55);
    ctx.beginPath();
    for (let hx = X(-W / 2) - 12; hx <= X(W / 2) + 12; hx += hStep) {
      ctx.moveTo(hx, hatchBot);
      ctx.lineTo(hx + (hatchBot - hatchTop) * 0.55, hatchTop);
      ctx.moveTo(hx + hStep * 0.5, hatchTop + (hatchBot - hatchTop) * 0.35);
      ctx.lineTo(hx + hStep * 0.2, hatchBot);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 3. Kantenfinish an linker & rechter Stirnseite
  if (paintedEdge) {
    // Glatter, farbiger Kantenlack-Wulst links & rechts
    const coatCol = S.edge.color || '#2b1810';
    const beadMm = Math.max(0.32, Math.min(W * 0.08, er * 0.52 + t * 0.06));
    const beadPx = Math.max(3, beadMm * ppm);

    ctx.fillStyle = coatCol;
    ctx.fillRect(X(-W / 2) - 2, Y(-t / 2) - 2, beadPx + 2, t * ppm + 4);
    ctx.fillRect(X(W / 2) - beadPx, Y(-t / 2) - 2, beadPx + 2, t * ppm + 4);

    // Glanzlicht-Reflexstreifen auf dem Kantenlack
    const gloss = clamp(+S.edge.gloss ?? 0.5, 0, 1);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.18 + 0.46 * gloss).toFixed(2)})`;
    ctx.lineWidth = Math.max(1.2, beadPx * 0.26);
    ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      const gx = dir < 0 ? X(-W / 2) + beadPx * 0.38 : X(W / 2) - beadPx * 0.38;
      ctx.beginPath();
      ctx.moveTo(gx, Y(-t / 2 + er * 0.45));
      ctx.lineTo(gx, Y(t * 0.18));
      ctx.stroke();
    }
  } else if (rawEdge) {
    // Rohkante: feine offene Lederfaser-Striche an beiden Seiten
    const rawW = Math.max(2.5, ppm * 0.35);
    ctx.strokeStyle = shadeHex(backCol, -0.32);
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let ry = Y(-t / 2) + 2; ry < Y(t / 2) - 1; ry += 2.6) {
      ctx.moveTo(X(-W / 2), ry);
      ctx.lineTo(X(-W / 2) + rawW, ry + 0.8);
      ctx.moveTo(X(W / 2), ry);
      ctx.lineTo(X(W / 2) - rawW, ry + 0.8);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 4. Stichkanäle (Ahlenstich durch den Querschnitt)
  if (validStitchWs.length) {
    ctx.save();
    ctx.strokeStyle = shadeHex(topCol, -0.45);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    const holeW = Math.max(1.5, thr * 0.55 * ppm);
    for (const sw of validStitchWs) {
      ctx.fillRect(X(sw) - holeW / 2, Y(-t / 2), holeW, t * ppm);
    }
    ctx.restore();
  }

  ctx.restore(); // Ende Riemen-Clip

  // Scharfe Außenkontur des Riemens nachzeichnen
  ctx.save();
  traceStrapSectionPath(ctx, X, Y, W, t, er, rawEdge, creasesW, grooveWs, grooveW, grooveD);
  ctx.strokeStyle = paintedEdge ? shadeHex(S.edge.color || '#2b1810', -0.25) : P.line;
  ctx.lineWidth = Math.max(1.3, Math.min(2.2, ppm * 0.09));
  ctx.stroke();
  ctx.restore();

  // Zierrillen-Schattierung betonen
  for (const cwMm of creasesW) {
    const cDepth = Math.min(0.36, t * 0.11);
    ctx.save();
    ctx.strokeStyle = shadeHex(topCol, -0.48);
    ctx.lineWidth = Math.max(1.1, ppm * 0.08);
    ctx.beginPath();
    ctx.moveTo(X(cwMm - 0.34), Y(-t / 2));
    ctx.lineTo(X(cwMm), Y(-t / 2 + cDepth));
    ctx.lineTo(X(cwMm + 0.34), Y(-t / 2));
    ctx.stroke();
    ctx.restore();
  }

  // --- Garn-Querschnitte oben & unten in den Nahtrillen ---
  if (validStitchWs.length) {
    const rThrPx = Math.max(2.2, (thr / 2) * ppm);
    const threadCol = S.stitch.color || '#e2d3b5';
    const centerOffMm = grooveD > 0 ? -t / 2 + grooveD - thr * 0.22 : -t / 2 - thr * 0.28;
    const botOffMm = grooveD > 0 ? t / 2 - grooveD + thr * 0.22 : t / 2 + thr * 0.28;

    for (const sw of validStitchWs) {
      for (const ny of [centerOffMm, botOffMm]) {
        const gx = X(sw);
        const gy = Y(ny);
        ctx.save();
        ctx.beginPath();
        ctx.arc(gx, gy, rThrPx, 0, Math.PI * 2);
        const tg = ctx.createRadialGradient(
          gx - rThrPx * 0.32, gy - rThrPx * 0.32, rThrPx * 0.1,
          gx, gy, rThrPx
        );
        tg.addColorStop(0, shadeHex(threadCol, 0.28));
        tg.addColorStop(0.65, threadCol);
        tg.addColorStop(1, shadeHex(threadCol, -0.30));
        ctx.fillStyle = tg;
        ctx.fill();
        ctx.lineWidth = Math.max(1, rThrPx * 0.22);
        ctx.strokeStyle = shadeHex(threadCol, -0.52);
        ctx.stroke();

        // Zwirn-Strukturstrich im Garnquerschnitt
        if (rThrPx >= 3.2) {
          ctx.strokeStyle = shadeHex(threadCol, -0.35);
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(gx, gy, rThrPx * 0.48, 0.3, Math.PI + 0.3);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // --- Technische Maßketten & Callouts ---
  const fontSize = Math.max(10.5, Math.min(12.5, cw / 54));
  const fontFamily = '"IBM Plex Sans", system-ui, -apple-system, sans-serif';
  ctx.font = `500 ${fontSize}px ${fontFamily}`;

  const drawArrow = (x, y, dxA, dyA, size = 5.5) => {
    const l = Math.hypot(dxA, dyA) || 1;
    const ux = dxA / l;
    const uy = dyA / l;
    const pxN = -uy;
    const pyN = ux;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - ux * size + pxN * size * 0.42, y - uy * size + pyN * size * 0.42);
    ctx.lineTo(x - ux * size - pxN * size * 0.42, y - uy * size - pyN * size * 0.42);
    ctx.closePath();
    ctx.fill();
  };

  const drawPillLabel = (txt, lx, ly, align = 'center', accentCol = null) => {
    ctx.save();
    ctx.font = `500 ${fontSize}px ${fontFamily}`;
    const tw = ctx.measureText(txt).width;
    const ph = fontSize + 5;
    const pw = tw + 10;
    const bx = align === 'left' ? lx : align === 'right' ? lx - pw : lx - pw / 2;
    const by = ly - ph / 2;
    ctx.fillStyle = P.bg;
    ctx.globalAlpha = 0.88;
    ctx.fillRect(bx, by, pw, ph);
    ctx.globalAlpha = 1;
    ctx.fillStyle = accentCol || P.dimText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, bx + 5, ly);
    ctx.restore();
  };

  // 1. Gesamtbreite W mm (unterhalb des Riemens)
  {
    const x1 = X(-W / 2);
    const x2 = X(W / 2);
    const yRef = Y(t / 2) + 4;
    const yDim = Math.min(ch - legendH - 16, Y(t / 2) + Math.max(22, fontSize * 1.9));
    ctx.save();
    ctx.strokeStyle = P.dim;
    ctx.fillStyle = P.dim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x1, yRef);
    ctx.lineTo(x1, yDim + 4);
    ctx.moveTo(x2, yRef);
    ctx.lineTo(x2, yDim + 4);
    ctx.moveTo(x1, yDim);
    ctx.lineTo(x2, yDim);
    ctx.stroke();
    if (x2 - x1 > 22) {
      drawArrow(x1, yDim, -1, 0, 5.5);
      drawArrow(x2, yDim, 1, 0, 5.5);
    }
    drawPillLabel(`Gesamtbreite ${fmtDE(W)} mm`, (x1 + x2) / 2, yDim);
    ctx.restore();
  }

  // 2. Stärke t mm (links neben dem Riemen)
  {
    const y1 = Y(-t / 2);
    const y2 = Y(t / 2);
    const xRef = X(-W / 2) - 4;
    const xDim = Math.max(18, X(-W / 2) - 22);
    ctx.save();
    ctx.strokeStyle = P.dim;
    ctx.fillStyle = P.dim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xRef, y1);
    ctx.lineTo(xDim - 4, y1);
    ctx.moveTo(xRef, y2);
    ctx.lineTo(xDim - 4, y2);
    if (separateBack) {
      ctx.moveTo(xRef + 2, Y(ySplitMm));
      ctx.lineTo(xDim - 2, Y(ySplitMm));
    }
    ctx.moveTo(xDim, y1 - (y2 - y1 < 18 ? 10 : 0));
    ctx.lineTo(xDim, y2 + (y2 - y1 < 18 ? 10 : 0));
    ctx.stroke();
    if (y2 - y1 >= 18) {
      drawArrow(xDim, y1, 0, -1, 5);
      drawArrow(xDim, y2, 0, 1, 5);
    } else {
      drawArrow(xDim, y1, 0, 1, 5);
      drawArrow(xDim, y2, 0, -1, 5);
    }
    drawPillLabel(`t = ${fmtDE(t)} mm`, Math.max(6, xDim - 6), (y1 + y2) / 2, 'right');
    if (separateBack && y2 - y1 >= 26) {
      ctx.font = `400 ${Math.max(9.5, fontSize - 1.5)}px ${fontFamily}`;
      ctx.fillStyle = P.dim;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('65 % / 35 %', Math.max(54, xDim - 6), (y1 + y2) / 2 + fontSize * 0.72);
    }
    ctx.restore();
  }

  // 3. Nahtabstand (oben links)
  if (S.stitch.enabled && validStitchWs.length) {
    ctx.save();
    ctx.strokeStyle = P.stitch;
    ctx.fillStyle = P.stitch;
    ctx.lineWidth = 1;
    const yTopSurf = Y(-t / 2);
    const yDim = Math.max(headerH + 13, yTopSurf - 20);
    if (S.stitch.layout === 'mitte') {
      const gx = X(0);
      ctx.beginPath();
      ctx.moveTo(gx, yTopSurf - 3);
      ctx.lineTo(gx - 12, yDim + 2);
      ctx.lineTo(gx - 22, yDim + 2);
      ctx.stroke();
      drawArrow(gx, yTopSurf - 3, 12, yTopSurf - 5 - yDim, 4.8);
      drawPillLabel(`Mittelnaht · Ø ${fmtDE(thr)} mm`, gx - 24, yDim + 2, 'right', P.stitch);
    } else {
      const xEdge = X(-W / 2);
      const xSt = X(-W / 2 + stitchDist);
      ctx.beginPath();
      ctx.moveTo(xEdge, yTopSurf - 3);
      ctx.lineTo(xEdge, yDim - 3);
      ctx.moveTo(xSt, yTopSurf - 3);
      ctx.lineTo(xSt, yDim - 3);
      ctx.moveTo(xEdge - 8, yDim);
      ctx.lineTo(xSt + 8, yDim);
      ctx.stroke();
      if (xSt - xEdge >= 16) {
        drawArrow(xEdge, yDim, -1, 0, 4.6);
        drawArrow(xSt, yDim, 1, 0, 4.6);
      } else {
        drawArrow(xEdge, yDim, 1, 0, 4.6);
        drawArrow(xSt, yDim, -1, 0, 4.6);
      }
      const lbl = S.stitch.layout === 'doppelt'
        ? `Doppelnaht ${fmtDE(stitchDist)} mm`
        : `Nahtabstand ${fmtDE(stitchDist)} mm`;
      drawPillLabel(lbl, Math.max(xSt + 10, (xEdge + xSt) / 2), yDim - (xSt - xEdge < 40 ? 11 : 0), xSt - xEdge < 40 ? 'left' : 'center', P.stitch);
    }
    ctx.restore();
  }

  // 4. Zierrille-Callout (oben rechts innen, falls aktiv)
  if (creasesW.length >= 2) {
    const cxR = X(creasesW[1]);
    const cyR = Y(-t / 2);
    const ly = Math.max(headerH + 12, cyR - 20);
    ctx.save();
    ctx.strokeStyle = P.dim;
    ctx.fillStyle = P.dim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cxR, cyR - 1);
    ctx.lineTo(cxR - 10, ly);
    ctx.lineTo(cxR - 18, ly);
    ctx.stroke();
    drawArrow(cxR, cyR - 1, 10, cyR - 1 - ly, 4.5);
    drawPillLabel(`Zierrille ${fmtDE(cd)} mm`, cxR - 20, ly, 'right');
    ctx.restore();
  }

  // 5. Kantenradius R mm (Leader an der rechten oberen Ecke nach rechts außen)
  {
    const cornerX = X(W / 2 - er * 0.29);
    const cornerY = Y(-t / 2 + er * 0.29);
    const elbowX = Math.min(cw - 78, X(W / 2) + 14);
    const elbowY = Math.max(headerH + 14, Y(-t / 2) - 12);
    ctx.save();
    ctx.strokeStyle = P.accent;
    ctx.fillStyle = P.accent;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cornerX, cornerY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(elbowX + 8, elbowY);
    ctx.stroke();
    drawArrow(cornerX, cornerY, cornerX - elbowX, cornerY - elbowY, 4.8);
    const rLabel = rawEdge ? `Fase ${fmtDE(er)} mm (Roh)` : `R ${fmtDE(er)} mm`;
    drawPillLabel(rLabel, Math.min(cw - 6, elbowX + 10), elbowY, 'left', P.accent);
    ctx.restore();
  }

  // --- Kopfzeile ---
  ctx.save();
  ctx.fillStyle = P.panel;
  ctx.fillRect(0, 0, cw, headerH);
  ctx.strokeStyle = P.grid2;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, headerH - 0.5);
  ctx.lineTo(cw, headerH - 0.5);
  ctx.stroke();

  const hFs = Math.max(11, Math.min(13, headerH * 0.42));
  ctx.font = `600 ${hFs}px ${fontFamily}`;
  ctx.fillStyle = P.dimText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('QUERSCHNITT RIEMEN · SCHNITT A–A', 12, headerH / 2);

  const zoomApprox = Math.max(1, Math.round((ppm / 3.78) * 10) / 10);
  ctx.font = `400 ${Math.max(10, hFs - 1)}px ${fontFamily}`;
  ctx.fillStyle = P.dim;
  ctx.textAlign = 'right';
  ctx.fillText(`${fmtDE(W)} × ${fmtDE(t)} mm · Ansicht ca. ${fmtDE(zoomApprox)}×`, cw - 12, headerH / 2);
  ctx.restore();

  // --- Material-Legende mit Farbfeldern (unten) ---
  const matInfo = MATERIALS[S.leather.material] || { name: S.leather.material || 'Oberleder' };
  const backLabel = !separateBack
    ? 'Einlagig (wie Außen)'
    : backMode === 'glatt'
      ? 'Futter glatt'
      : 'Velours / Rauleder';
  const edgeLabel = paintedEdge
    ? 'Kantenlack'
    : rawEdge
      ? 'Rohkante'
      : 'Poliert (wie Außen)';
  const edgeSwatch = paintedEdge ? (S.edge.color || '#2b1810') : (S.leather.color || '#7a4426');

  const legendItems = [
    { role: 'Oberseite', val: matInfo.name, color: S.leather.color || '#7a4426' },
    { role: 'Innenseite', val: backLabel, color: separateBack ? (S.leather.backColor || '#b98a62') : (S.leather.color || '#7a4426') },
    { role: 'Kante', val: edgeLabel, color: edgeSwatch },
    {
      role: 'Garn',
      val: S.stitch.enabled ? `Ø ${fmtDE(thr)} mm` : 'Nahtlos',
      color: S.stitch.enabled ? (S.stitch.color || '#e2d3b5') : null,
    },
  ];

  const legY = ch - legendH;
  ctx.save();
  ctx.fillStyle = P.panel;
  ctx.fillRect(0, legY, cw, legendH);
  ctx.strokeStyle = P.grid2;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, legY + 0.5);
  ctx.lineTo(cw, legY + 0.5);
  ctx.stroke();

  const lFs = Math.max(10, Math.min(12, cw / 62));
  const cellW = (cw - 20) / legendItems.length;
  const swSize = Math.max(10, Math.min(13, legendH * 0.38));

  legendItems.forEach((it, idx) => {
    const cx = 10 + idx * cellW;
    const cy = legY + legendH / 2;
    let textX = cx + 4;

    if (idx > 0) {
      ctx.strokeStyle = P.grid2;
      ctx.beginPath();
      ctx.moveTo(Math.round(cx) + 0.5, legY + 6);
      ctx.lineTo(Math.round(cx) + 0.5, ch - 6);
      ctx.stroke();
    }

    if (it.color) {
      ctx.fillStyle = it.color;
      ctx.strokeStyle = P.dim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(textX, cy - swSize / 2, swSize, swSize, 3);
      else ctx.rect(textX, cy - swSize / 2, swSize, swSize);
      ctx.fill();
      ctx.stroke();
      textX += swSize + 6;
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${lFs}px ${fontFamily}`;
    ctx.fillStyle = P.dim;
    const roleStr = `${it.role}: `;
    ctx.fillText(roleStr, textX, cy);
    const rw = ctx.measureText(roleStr).width;

    ctx.font = `400 ${lFs}px ${fontFamily}`;
    ctx.fillStyle = P.dimText;
    const maxValW = Math.max(20, cellW - (textX - cx) - rw - 6);
    let valStr = it.val;
    if (ctx.measureText(valStr).width > maxValW) {
      while (valStr.length > 3 && ctx.measureText(valStr + '…').width > maxValW) {
        valStr = valStr.slice(0, -1);
      }
      valStr += '…';
    }
    ctx.fillText(valStr, textX + rw, cy);
  });
  ctx.restore();

  ctx.restore();
  return { ppm, ox, oy };
}
