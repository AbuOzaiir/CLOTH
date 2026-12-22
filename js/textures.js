// Prozedurale Texturen: Narbungen als nahtlose Kacheln, dazu die Riemen-Texturen
// (Farbe, Höhe→Normalen, Ausschnitte, Glanz) in echten Millimetern.
import { MATERIALS, FINISHES, FONTS, PATTERNS } from './state.js';

const N = 512;
const TAU = Math.PI * 2;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function hash(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, p, s) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % p) + p) % p, y0 = ((iy % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(u, v, base, oct, s, gain = 0.5) {
  let sum = 0, amp = 1, norm = 0, p = base;
  for (let o = 0; o < oct; o++) { sum += amp * vnoise(u * p, v * p, p, s + o * 17); norm += amp; amp *= gain; p *= 2; }
  return sum / norm;
}
let W_ID = 0;
function worley(u, v, G, s, jit = 1, cheb = false, sy = 1) {
  const gx = u * G, gy = v * G, ix = Math.floor(gx), iy = Math.floor(gy);
  let f1 = 9, f2 = 9, id = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const cx = ix + dx, cy = iy + dy, wx = ((cx % G) + G) % G, wy = ((cy % G) + G) % G;
    const px = cx + 0.5 + (hash(wx, wy, s) - 0.5) * jit, py = cy + 0.5 + (hash(wx, wy, s + 7) - 0.5) * jit;
    const ddx = px - gx, ddy = (py - gy) * sy;
    const d = cheb ? Math.max(Math.abs(ddx), Math.abs(ddy)) : Math.sqrt(ddx * ddx + ddy * ddy);
    if (d < f1) { f2 = f1; f1 = d; id = hash(wx, wy, s + 3); } else if (d < f2) f2 = d;
  }
  W_ID = id; return [f1, f2];
}

// ---------- Narbungs-Kacheln ----------
function genGrain(kind) {
  const h = new Float32Array(N * N), t = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N; let hh = 0.5, tt = 1;
    switch (kind) {
      case 'fine': {
        const n = fbm(u, v, 8, 5, 1);
        const [f1, f2] = worley(u, v, 22, 2, 1);
        hh = 0.5 + (n - 0.5) * 1.3; hh = hh * 0.85 + 0.15 * smooth(0, 0.08, f2 - f1);
        tt = 0.85 + 0.15 * hh; break;
      }
      case 'pebble': {
        const [f1, f2] = worley(u, v, 14, 3, 0.9);
        hh = 0.55 * smooth(0, 0.2, f2 - f1) + 0.25 * clamp01(1 - f1 * 1.2) + 0.2 * fbm(u, v, 32, 3, 4);
        tt = 0.55 + 0.45 * hh; break;
      }
      case 'saffiano': {
        const n = fbm(u, v, 8, 3, 5);
        const a = Math.sin((u + v) * TAU * 40 + n * 4), b = Math.sin((u - v) * TAU * 40 + n * 4);
        hh = 0.5 + 0.28 * a * b + 0.22 * (fbm(u, v, 32, 2, 6) - 0.5);
        tt = 0.7 + 0.3 * hh; break;
      }
      case 'suede': {
        hh = fbm(u, v, 32, 4, 6, 0.65);
        tt = 0.78 + 0.22 * fbm(u, v, 4, 3, 7) + 0.1 * (hh - 0.5); break;
      }
      case 'croco': {
        const [f1, f2] = worley(u, v, 6, 8, 0.55, true);
        const id = W_ID; const groove = smooth(0, 0.07, f2 - f1);
        hh = groove * (0.62 + 0.38 * clamp01(1 - f1 * 0.9)) + 0.06 * fbm(u, v, 16, 3, 9);
        tt = (0.4 + 0.6 * groove) * (0.84 + 0.32 * id); break;
      }
      case 'ostrich': {
        const base = 0.4 + 0.2 * fbm(u, v, 24, 3, 9);
        const [f1] = worley(u, v, 9, 10, 0.8);
        const bump = W_ID > 0.28 ? Math.exp(-((f1 / 0.2) ** 2)) : 0;
        hh = base + 0.6 * bump; tt = 0.92 - 0.12 * bump + 0.08 * (base - 0.5); break;
      }
      case 'snake': {
        const [f1, f2] = worley(u, v, 12, 11, 0.22, false, 1.25);
        const id = W_ID; const g = smooth(0, 0.12, f2 - f1);
        hh = g * (0.5 + 0.5 * clamp01(1 - f1)); tt = (0.5 + 0.5 * g) * (id > 0.72 ? 0.62 : 1); break;
      }
      case 'weave': {
        const cx = u * 24, cy = v * 24, ix = Math.floor(cx), iy = Math.floor(cy), fx = cx - ix, fy = cy - iy;
        const over = (ix + iy) & 1;
        hh = over ? 0.45 + 0.55 * Math.sin(Math.PI * fy) : 0.45 + 0.55 * Math.sin(Math.PI * fx);
        hh = hh * 0.9 + 0.1 * fbm(u, v, 64, 2, 12); tt = 0.72 + 0.28 * hh; break;
      }
      case 'webbing': {
        hh = Math.pow(Math.abs(Math.sin(Math.PI * v * 20)), 0.6) * 0.8 + 0.1 * Math.sin(TAU * (u * 40 + v * 20)) + 0.1 * fbm(u, v, 32, 2, 13);
        tt = 0.7 + 0.3 * hh; break;
      }
      case 'twill': {
        const d = 0.5 + 0.5 * Math.sin(TAU * (u * 24 + v * 24));
        const slub = fbm(u, v, 4, 3, 14);
        hh = d * 0.8 + 0.2 * fbm(u, v, 64, 2, 15); tt = (0.62 + 0.38 * d) * (0.78 + 0.44 * slub); break;
      }
      case 'cork': {
        const n = fbm(u, v, 8, 5, 12);
        const [f1] = worley(u, v, 40, 13, 1); const sp = f1 < 0.18 ? 1 : 0;
        hh = n - 0.3 * sp; tt = 0.62 + 0.38 * fbm(u, v, 16, 4, 16) - 0.35 * sp; break;
      }
    }
    h[y * N + x] = clamp01(hh); t[y * N + x] = clamp01(tt);
  }
  return { h, t };
}

const grainCache = {};
function grain(kind) {
  if (grainCache[kind]) return grainCache[kind];
  const { h, t } = genGrain(kind);
  const mk = (arr, f) => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const ctx = c.getContext('2d'); const id = ctx.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const g = f(arr[i]); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = g; id.data[i * 4 + 3] = 255; }
    ctx.putImageData(id, 0, 0); return c;
  };
  const heightC = mk(h, (x) => Math.round(x * 255));
  const tintC = mk(t, (x) => Math.round(x * 255));
  return (grainCache[kind] = { h, t, heightC, tintC, normalC: {} });
}
// Normalen-Kachel (nahtlos) für Rückseite und Schlaufen.
export function grainNormalTile(kind, strength) {
  const g = grain(kind); const key = strength.toFixed(2);
  if (g.normalC[key]) return g.normalC[key];
  const c = document.createElement('canvas'); c.width = c.height = N;
  const ctx = c.getContext('2d'); const id = ctx.createImageData(N, N); const d = id.data; const h = g.h;
  const k = 6 * strength;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const xl = (x + N - 1) % N, xr = (x + 1) % N, yu = (y + N - 1) % N, yd = (y + 1) % N;
    const dx = (h[y * N + xr] - h[y * N + xl]) * k, dy = (h[yd * N + x] - h[yu * N + x]) * k;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * N + x) * 4; d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(id, 0, 0); return (g.normalC[key] = c);
}
export function resolveBack(st) {
  const L = (st && st.leather) || {};
  const raw = (st && st.back) || {};
  const legacyOnly = !(st && st.back);
  const mode = raw.mode || (L.backStyle === 'gleich' ? 'gleich' : 'eigen');
  const matId = mode === 'gleich'
    ? (L.material && MATERIALS[L.material] ? L.material : 'glatt')
    : (raw.material && MATERIALS[raw.material] ? raw.material : (L.backStyle === 'glatt' ? 'glatt' : 'wildleder'));
  const matDef = MATERIALS[matId] || MATERIALS.wildleder;
  return {
    mode,
    material: matId,
    color: raw.color ?? (mode === 'gleich' ? L.color : (L.backColor || '#b98a62')),
    roughness: raw.roughness ?? (mode === 'gleich' ? L.roughness : matDef.rough),
    sheen: raw.sheen ?? (mode === 'gleich' ? L.sheen : matDef.sheen),
    clearcoat: raw.clearcoat ?? (mode === 'gleich' ? L.clearcoat : matDef.clear),
    grainStrength: raw.grainStrength ?? (mode === 'gleich' ? L.grainStrength : (legacyOnly ? (matId === 'wildleder' ? 0.5 : 0.8) : matDef.strength)),
    grainScale: raw.grainScale ?? (mode === 'gleich' ? L.grainScale : (legacyOnly ? (matId === 'wildleder' ? 10 : (L.grainScale || matDef.scale)) : matDef.scale)),
    variation: raw.variation ?? (mode === 'gleich' ? L.variation : 0),
    wear: raw.wear ?? (mode === 'gleich' ? L.wear : 0),
    patternType: raw.patternType ?? 'keins',
    patternColor2: raw.patternColor2 ?? '#7a4426',
    patternColor3: raw.patternColor3 ?? '#2b1d14',
    patternScale: raw.patternScale ?? 14,
    patternAngle: raw.patternAngle ?? 45,
    patternOpacity: raw.patternOpacity ?? 1,
    patternEmboss: raw.patternEmboss ?? 0,
    patternArea: raw.patternArea ?? 'voll',
    patternAreaWidth: raw.patternAreaWidth ?? 50,
    patternText: raw.patternText ?? 'GS',
    patternImage: raw.patternImage ?? null,
    patternImageMode: raw.patternImageMode ?? 'kacheln',
    textEnabled: !!raw.textEnabled,
    textValue: raw.textValue ?? '',
    textFont: raw.textFont ?? 'Cinzel',
    textMode: raw.textMode ?? 'gepraegt',
    textColor: raw.textColor ?? '#f2e6cf',
    textSize: raw.textSize ?? 6,
    textSpacing: raw.textSpacing ?? 1,
    textPosition: raw.textPosition ?? 230,
    textOffset: raw.textOffset ?? 0,
    logoImage: raw.logoImage ?? null,
    logoMode: raw.logoMode ?? 'gepraegt',
    logoSize: raw.logoSize ?? 16,
    logoPosition: raw.logoPosition ?? 470,
    logoRotation: raw.logoRotation ?? 0,
  };
}

export function grainKind(st, side = 'top') {
  if (side === 'back') {
    const bk = resolveBack(st);
    return (MATERIALS[bk.material] || MATERIALS.wildleder).grain;
  }
  return (MATERIALS[st.leather.material] || MATERIALS.glatt).grain;
}

// Kleine Vorschaukachel für die Bibliothek.
const swCache = new Map();
export function swatch(matId, color, size = 96) {
  const key = matId + color + size; if (swCache.has(key)) return swCache.get(key);
  const url = swatchRaw(matId, color, size); swCache.set(key, url); return url;
}
function swatchRaw(matId, color, size) {
  const m = MATERIALS[matId]; const g = grain(m.grain);
  const c = document.createElement('canvas'); c.width = c.height = size; const ctx = c.getContext('2d');
  ctx.fillStyle = color; ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = Math.min(1, m.tint * 2 + 0.2);
  const sc = Math.min(1, 40 / m.scale) * 0.6;
  ctx.drawImage(g.tintC, 0, 0, N * sc, N * sc);
  ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 0.5;
  const gr = ctx.createLinearGradient(0, 0, size, size); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, size, size);
  return c.toDataURL();
}

// ---------- Farbhelfer ----------
export function hexToRgb(h) { const n = parseInt((h || '#000').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function shade(h, f) { // f<0 dunkler, f>0 heller
  const [r, g, b] = hexToRgb(h); const m = (c) => Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
export function finishOf(id, custom) {
  const f = FINISHES[id] || FINISHES.silber;
  if (id === 'eigene' && custom) return { c: custom.color, r: custom.roughness, m: custom.metalness, aniso: 0 };
  return { c: f.c, r: f.r, m: f.m, aniso: f.aniso || 0 };
}

// ---------- Bild-Helfer (hochgeladene Grafiken) ----------
const imgCache = new Map();
export function getImage(src, onload) {
  if (!src) return null;
  let e = imgCache.get(src);
  if (!e) { const img = new Image(); e = { img, ok: false, mask: null }; img.onload = () => { e.ok = true; onload && onload(); }; img.src = src; imgCache.set(src, e); }
  return e.ok ? e : null;
}
// Maske: Alpha des Bildes, bei deckenden Bildern die Dunkelheit.
function imageMask(e) {
  if (e.mask) return e.mask;
  const img = e.img, w = Math.min(1024, img.naturalWidth), hgt = Math.round(w * img.naturalHeight / img.naturalWidth);
  const c = document.createElement('canvas'); c.width = w; c.height = hgt; const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, hgt); const id = ctx.getImageData(0, 0, w, hgt); const d = id.data;
  let opaque = true; for (let i = 3; i < d.length; i += 40) if (d[i] < 250) { opaque = false; break; }
  for (let i = 0; i < d.length; i += 4) {
    const a = opaque ? 255 - (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) : d[i + 3];
    d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a;
  }
  ctx.putImageData(id, 0, 0); return (e.mask = c);
}

// ---------- Riemen-Texturen ----------
const cv = {}; // wiederverwendete Canvas
function canvas(name, w, h) {
  let c = cv[name];
  if (!c) { c = cv[name] = document.createElement('canvas'); }
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c._resized = true; }
  return c;
}
function tint(src, color, name = 'tmpTint') { // weiße Form → farbig
  const c = canvas(name, src.width, src.height); const x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  x.clearRect(0, 0, c.width, c.height); x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-over'; return c;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// Zeichnet die Muster-Formen in Weiß (Maske) im mm-Koordinatensystem.
function patternLayers(st, lay) {
  const p = st.pattern, W = lay.W, Lt = lay.Ltot, sc = Math.max(1, p.scale);
  const ang = (p.angle || 0) * Math.PI / 180;
  const rotFill = (x, fn) => { // gedrehtes Raster über die ganze Fläche
    x.save(); x.translate(Lt / 2, W / 2); x.rotate(ang); const R = Math.hypot(Lt, W) / 2 + sc * 2; fn(R); x.restore();
  };
  const L = [];
  switch (p.type) {
    case 'uni': L.push({ color: p.color2, h: 110, draw: (x) => { x.fillRect(0, 0, Lt, W); } }); break;
    case 'streifen': L.push({ color: p.color2, h: 100, draw: (x) => {
      const n = Math.max(1, Math.floor((W + sc) / (2 * sc))); const off = (W - (n * 2 - 1) * sc) / 2;
      for (let i = 0; i < n; i++) x.fillRect(0, off + i * 2 * sc, Lt, sc);
    } }); break;
    case 'diagonal': L.push({ color: p.color2, h: 100, draw: (x) => rotFill(x, (R) => { for (let y = -R; y < R; y += 2 * sc) x.fillRect(-R, y, 2 * R, sc); }) }); break;
    case 'karo':
      L.push({ color: p.color2, h: null, alpha: 0.55, draw: (x) => rotFill(x, (R) => { for (let y = -R; y < R; y += 2 * sc) x.fillRect(-R, y, 2 * R, sc); for (let xx = -R; xx < R; xx += 2 * sc) x.fillRect(xx, -R, sc, 2 * R); }) });
      L.push({ color: p.color3, h: 95, draw: (x) => rotFill(x, (R) => { const lw = Math.max(0.3, sc * 0.08); for (let y = -R; y < R; y += 2 * sc) x.fillRect(-R, y + sc * 1.5, 2 * R, lw); for (let xx = -R; xx < R; xx += 2 * sc) x.fillRect(xx + sc * 1.5, -R, lw, 2 * R); }) });
      break;
    case 'punkte': L.push({ color: p.color2, h: 90, draw: (x) => rotFill(x, (R) => {
      const r = sc * 0.26; let row = 0;
      for (let y = -R; y < R; y += sc * 0.866, row++) for (let xx = -R + (row % 2) * sc / 2; xx < R; xx += sc) { x.beginPath(); x.arc(xx, y, r, 0, TAU); x.fill(); }
    }) }); break;
    case 'monogramm': L.push({ color: p.color2, h: 95, draw: (x) => rotFill(x, (R) => {
      const txt = (p.text || 'GS').slice(0, 6); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `600 ${sc * 0.42}px ${FONTS.Cinzel}`; let row = 0;
      for (let y = -R; y < R; y += sc * 0.6, row++) for (let xx = -R + (row % 2) * sc * 0.5; xx < R; xx += sc) {
        if (row % 2) { x.save(); x.translate(xx, y); x.rotate(Math.PI / 4); const d = sc * 0.12; x.fillRect(-d, -d, 2 * d, 2 * d); x.restore(); }
        else x.fillText(txt, xx, y);
      }
    }) }); break;
    case 'zickzack': L.push({ color: p.color2, h: 100, draw: (x) => {
      x.lineWidth = sc * 0.35; x.lineJoin = 'miter'; x.strokeStyle = '#fff';
      const amp = sc * 0.5; for (let y0 = -sc; y0 < W + sc; y0 += sc * 1.2) {
        x.beginPath(); for (let s = 0, i = 0; s <= Lt + sc; s += sc / 2, i++) x.lineTo(s, y0 + (i % 2 ? amp : -amp)); x.stroke();
      }
    } }); break;
    case 'perforation': L.push({ color: '#000', h: 60, alpha: 0.35, cut: true, draw: (x) => {
      const r = Math.max(0.5, sc * 0.14); let row = 0;
      for (let y = sc / 2; y < W; y += sc * 0.8, row++) for (let s = (row % 2) * sc / 2; s < Lt; s += sc) { x.beginPath(); x.arc(s, y, r, 0, TAU); x.fill(); }
    } }); break;
    case 'camo': {
      const blob = (seed, thr) => (x) => {
        const g = camoTile(seed, thr); const pat = x.createPattern(g, 'repeat');
        const m = new DOMMatrix(); m.rotateSelf(p.angle || 0); m.scaleSelf(sc * 6 / 256); pat.setTransform(m);
        x.fillStyle = pat; x.fillRect(0, 0, Lt, W);
      };
      L.push({ color: p.color2, h: null, draw: blob(21, 0.5) });
      L.push({ color: p.color3, h: null, draw: blob(47, 0.58) });
      break;
    }
    case 'leopard': {
      const r = rng(77);
      const spots = []; for (let s = 0; s < Lt; s += sc * 0.9) for (let y = 0; y < W + sc; y += sc * 0.9) spots.push([s + (r() - 0.5) * sc * 0.7, y + (r() - 0.5) * sc * 0.7, sc * (0.25 + r() * 0.15), r()]);
      L.push({ color: p.color3, h: null, draw: (x) => { for (const [s, y, rr] of spots) { x.beginPath(); x.ellipse(s, y, rr * 1.05, rr * 0.85, 0.4, 0, TAU); x.fill(); } } });
      L.push({ color: p.color2, h: 105, draw: (x) => {
        x.lineWidth = sc * 0.09; x.strokeStyle = '#fff'; x.lineCap = 'round';
        for (const [s, y, rr, q] of spots) { const n = 3 + Math.floor(q * 3); for (let k = 0; k < n; k++) { const a0 = (k / n) * TAU + q * 3; x.beginPath(); x.ellipse(s, y, rr * 1.25, rr * 1.05, 0.4, a0, a0 + TAU / n * 0.6); x.stroke(); } }
      } });
      break;
    }
    case 'verlauf': L.push({ color: p.color2, h: null, draw: (x) => {
      const g = x.createLinearGradient(lay.S0, 0, Lt, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)');
      x.fillStyle = g; x.fillRect(0, 0, Lt, W);
    } }); break;
  }
  return L;
}
const camoCache = {};
function camoTile(seed, thr) {
  const key = seed + ':' + thr; if (camoCache[key]) return camoCache[key];
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); const id = x.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const n = fbm(i / S, j / S, 3, 4, seed, 0.55); const a = smooth(thr - 0.015, thr + 0.015, n);
    const k = (j * S + i) * 4; id.data[k] = id.data[k + 1] = id.data[k + 2] = 255; id.data[k + 3] = a * 255;
  }
  x.putImageData(id, 0, 0); return (camoCache[key] = c);
}

function setMM(x, ppm) { x.setTransform(ppm, 0, 0, ppm, 0, 0); }

function clipArea(x, st, lay) {
  const p = st.pattern, W = lay.W, Lt = lay.Ltot;
  if (p.area === 'voll') return;
  const bw = W * p.areaWidth / 100; x.beginPath();
  if (p.area === 'mitte') x.rect(0, (W - bw) / 2, Lt, bw);
  else { x.rect(0, 0, Lt, (W - bw) / 2); x.rect(0, (W + bw) / 2, Lt, (W - bw) / 2); }
  x.clip();
}

// Geflecht und Korbprägung zeichnen direkt in Farbe und Höhe.
function drawBraid(A, H, st, lay) {
  const p = st.pattern, W = lay.W, Lt = lay.Ltot, sc = Math.max(3, p.scale);
  const rows = Math.max(2, Math.round(W / (sc * 0.75))); const rh = W / rows;
  for (let r = 0; r < rows; r++) {
    const dir = r % 2 ? 1 : -1; const y = (r + 0.5) * rh;
    for (let s = -sc; s < Lt + sc; s += sc * 0.62) {
      for (const [ctx, mode] of [[A, 'c'], [H, 'h']]) {
        ctx.save(); ctx.translate(s + (r % 2) * sc * 0.31, y); ctx.rotate(dir * 0.62);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, sc * 0.5);
        if (mode === 'c') { g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(0.75, 'rgba(0,0,0,0)'); g.addColorStop(1, p.color2); }
        else { g.addColorStop(0, 'rgba(235,235,235,1)'); g.addColorStop(0.85, 'rgba(120,120,120,1)'); g.addColorStop(1, 'rgba(30,30,30,1)'); }
        ctx.globalAlpha = mode === 'c' ? p.opacity : Math.min(1, p.emboss);
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, sc * 0.48, rh * 0.62, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
    }
  }
}
function drawBasket(A, H, st, lay) {
  const p = st.pattern, W = lay.W, Lt = lay.Ltot, sc = Math.max(3, p.scale);
  for (const [ctx, mode] of [[A, 'c'], [H, 'h']]) {
    ctx.save(); ctx.strokeStyle = mode === 'c' ? p.color2 : '#1c1c1c'; ctx.lineWidth = Math.max(0.25, sc * 0.07); ctx.lineCap = 'round';
    ctx.globalAlpha = mode === 'c' ? p.opacity : Math.min(1, p.emboss);
    let k = 0;
    for (let s = 0; s < Lt; s += sc) for (let y = 0, j = 0; y < W + sc; y += sc, j++) {
      const horiz = (Math.floor(s / sc) + j) % 2 === 0; ctx.beginPath();
      for (let i = 1; i <= 3; i++) { const o = (i / 4) * sc; if (horiz) { ctx.moveTo(s + sc * 0.12, y + o); ctx.lineTo(s + sc * 0.88, y + o); } else { ctx.moveTo(s + o, y + sc * 0.12); ctx.lineTo(s + o, y + sc * 0.88); } }
      ctx.stroke(); k++;
    }
    ctx.restore();
  }
}

function drawTextAt(ctx, st, lay, s, text, font, size, spacing, offset, mirror) {
  ctx.save();
  ctx.translate(s, lay.W / 2 + offset);
  if (mirror) ctx.scale(-1, 1);
  ctx.font = `600 ${size}px ${FONTS[font] || FONTS.Cinzel}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
  ctx.fillText(text, 0, size * 0.05);
  ctx.restore();
}
function drawLogoAt(ctx, lay, src, s, size, rot, mirror) {
  const ratio = src.width / src.height, h = size, w = h * ratio;
  ctx.save(); ctx.translate(s, lay.W / 2); if (mirror) ctx.scale(-1, 1); ctx.rotate(rot * Math.PI / 180);
  ctx.drawImage(src, -w / 2, -h / 2, w, h); ctx.restore();
}

function drawVariation(ctx, variation, Lt, W) {
  if (!(variation > 0)) return;
  const g = grain('suede');
  const pat = ctx.createPattern(g.tintC, 'repeat');
  const m = new DOMMatrix(); m.scaleSelf(90 / N); pat.setTransform(m);
  ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = variation * 0.9;
  ctx.fillStyle = pat; ctx.fillRect(0, 0, Lt, W); ctx.restore();
}

function drawPattern(targetA, targetH, targetAL, st, lay, CW, CH, ppm, onImg) {
  const p = st.pattern;
  if (!p || p.type === 'keins') return;
  const Lt = lay.Ltot, W = lay.W;
  targetA.save(); targetH.save(); clipArea(targetA, st, lay); clipArea(targetH, st, lay);
  if (p.type === 'geflecht') drawBraid(targetA, targetH, st, lay);
  else if (p.type === 'korb') drawBasket(targetA, targetH, st, lay);
  else if (p.type === 'bild') {
    const e = getImage(p.image, onImg);
    if (e) {
      if (p.imageMode === 'strecken') { targetA.globalAlpha = p.opacity; targetA.drawImage(e.img, lay.S0, 0, Lt - lay.S0, W); }
      else {
        const pat = targetA.createPattern(e.img, 'repeat'); const m = new DOMMatrix(); const tsz = Math.max(2, p.scale);
        m.rotateSelf(p.angle || 0); m.scaleSelf(tsz / e.img.naturalHeight); pat.setTransform(m);
        targetA.globalAlpha = p.opacity; targetA.fillStyle = pat; targetA.fillRect(0, 0, Lt, W);
      }
      if (p.emboss > 0) {
        const mk = tint(imageMask(e), '#202020');
        targetH.globalAlpha = Math.min(1, p.emboss) * 0.6;
        if (p.imageMode === 'strecken') { targetH.drawImage(mk, lay.S0, 0, Lt - lay.S0, W); }
        else {
          const ph = targetH.createPattern(mk, 'repeat'); const m = new DOMMatrix(); const tsz = Math.max(2, p.scale);
          m.rotateSelf(p.angle || 0); m.scaleSelf(tsz / mk.height); ph.setTransform(m);
          targetH.fillStyle = ph; targetH.fillRect(0, 0, Lt, W);
        }
      }
    }
  } else {
    const layers = patternLayers(st, lay);
    const M = canvas('mask', CW, CH); const mx = M.getContext('2d');
    for (const ly of layers) {
      mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, CW, CH); setMM(mx, ppm); mx.fillStyle = '#fff'; mx.strokeStyle = '#fff'; ly.draw(mx);
      targetA.save(); targetA.setTransform(1, 0, 0, 1, 0, 0); targetA.globalAlpha = p.opacity * (ly.alpha || 1); targetA.drawImage(tint(M, ly.color), 0, 0); targetA.restore();
      if (p.emboss > 0 && ly.h != null) { targetH.save(); targetH.setTransform(1, 0, 0, 1, 0, 0); targetH.globalAlpha = Math.min(1, p.emboss); targetH.drawImage(tint(M, `rgb(${ly.h - 50},${ly.h - 50},${ly.h - 50})`), 0, 0); targetH.restore(); }
      if (ly.cut && targetAL) { targetAL.save(); targetAL.setTransform(1, 0, 0, 1, 0, 0); targetAL.drawImage(tint(M, '#000'), 0, 0); targetAL.restore(); }
    }
  }
  targetA.restore(); targetH.restore();
}

function drawGrain(targetA, targetH, matDef, grainScale, grainStrength, Lt, W) {
  const g = grain(matDef.grain);
  const gs = Math.max(1, grainScale);
  const m = new DOMMatrix(); m.scaleSelf(gs / N);
  const pat = targetA.createPattern(g.tintC, 'repeat'); pat.setTransform(m);
  targetA.save(); targetA.globalCompositeOperation = 'multiply';
  targetA.globalAlpha = clamp01(matDef.tint * (0.6 + 0.4 * grainStrength));
  targetA.fillStyle = pat; targetA.fillRect(0, 0, Lt, W); targetA.restore();
  if (targetH && grainStrength > 0) {
    const ph = targetH.createPattern(g.heightC, 'repeat'); ph.setTransform(m);
    targetH.save(); targetH.globalAlpha = clamp01(grainStrength);
    targetH.fillStyle = ph; targetH.fillRect(0, 0, Lt, W); targetH.restore();
  }
}

function drawWear(targetA, targetH, wear, lay) {
  if (!(wear > 0)) return;
  const W = lay.W, Lt = lay.Ltot;
  for (const [y0, y1] of [[0, 2.2], [W, W - 2.2]]) {
    const gr = targetA.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, `rgba(0,0,0,${0.5 * wear})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    targetA.fillStyle = gr; targetA.fillRect(0, Math.min(y0, y1), Lt, 2.2);
  }
  for (const h of lay.holes) {
    const s = h.s + lay.S0; const gr = targetA.createRadialGradient(s - 6, W / 2 + h.w, 0, s - 6, W / 2 + h.w, W * 0.45);
    gr.addColorStop(0, `rgba(0,0,0,${0.35 * wear})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); targetA.fillStyle = gr; targetA.fillRect(s - W, 0, W * 2, W);
  }
  if (targetH) {
    const r = rng(9); targetH.save(); targetH.strokeStyle = 'rgb(95,95,95)'; targetH.lineWidth = 0.35;
    for (let i = 0; i < 14 * wear; i++) { const s = lay.S0 + lay.sC + (r() - 0.6) * 160; targetH.globalAlpha = 0.5 * wear; targetH.beginPath(); targetH.moveTo(s, 0); targetH.bezierCurveTo(s + 3, W * 0.3, s - 3, W * 0.6, s + 1, W); targetH.stroke(); }
    targetH.restore();
  }
}

function renderTextLayer(tgtA, tgtH, tgtSP, st, lay, t, mirror) {
  if (!t || !t.value) return;
  const s = lay.S0 + (t.position ?? 230);
  const font = t.font || 'Cinzel';
  const size = t.size ?? 6;
  const spacing = t.spacing ?? 1;
  const offset = t.offset ?? 0;
  const mode = t.mode || 'gepraegt';
  const foil = mode === 'gold' ? '#d9b65a' : mode === 'silber' ? '#d7d9de' : null;
  if (mode === 'druck') {
    tgtA.fillStyle = t.color || '#f2e6cf';
    drawTextAt(tgtA, st, lay, s, t.value, font, size, spacing, offset, mirror);
  } else if (foil) {
    tgtA.fillStyle = foil;
    drawTextAt(tgtA, st, lay, s, t.value, font, size, spacing, offset, mirror);
    if (tgtSP) {
      tgtSP.fillStyle = 'rgb(255,70,255)';
      drawTextAt(tgtSP, st, lay, s, t.value, font, size, spacing, offset, mirror);
    }
  } else {
    tgtA.save(); tgtA.globalCompositeOperation = 'multiply';
    tgtA.fillStyle = mode === 'gepraegt' ? 'rgba(90,70,60,0.55)' : 'rgba(255,255,255,0)';
    drawTextAt(tgtA, st, lay, s, t.value, font, size, spacing, offset, mirror);
    tgtA.restore();
  }
  if (tgtH && mode !== 'druck') {
    tgtH.fillStyle = mode === 'hochgepraegt' ? 'rgb(235,235,235)' : 'rgb(40,40,40)';
    drawTextAt(tgtH, st, lay, s, t.value, font, size, spacing, offset, mirror);
  }
}

function renderLogoLayer(tgtA, tgtH, tgtSP, lay, lg, mirror, onImg) {
  if (!lg || !lg.image) return;
  const e = getImage(lg.image, onImg);
  if (!e) return;
  const s = lay.S0 + (lg.position ?? 470);
  const size = lg.size ?? 16;
  const rot = lg.rotation ?? 0;
  const mode = lg.mode || 'gepraegt';
  const mk = imageMask(e);
  if (mode === 'druck') drawLogoAt(tgtA, lay, e.img, s, size, rot, mirror);
  else if (mode === 'gold' || mode === 'silber') {
    drawLogoAt(tgtA, lay, tint(mk, mode === 'gold' ? '#d9b65a' : '#d7d9de'), s, size, rot, mirror);
    if (tgtSP) drawLogoAt(tgtSP, lay, tint(mk, 'rgb(255,70,255)'), s, size, rot, mirror);
  } else if (mode === 'gepraegt') {
    tgtA.save(); tgtA.globalCompositeOperation = 'multiply'; tgtA.globalAlpha = 0.5;
    drawLogoAt(tgtA, lay, tint(mk, '#5a463c'), s, size, rot, mirror);
    tgtA.restore();
  }
  if (tgtH && mode !== 'druck') drawLogoAt(tgtH, lay, tint(mk, mode === 'hochgepraegt' ? '#ebebeb' : '#282828'), s, size, rot, mirror);
}

// Liefert alle Riemen-Canvas. lay: Layout aus belt.js, paths: Nahtpolylinien.
export function buildStrapTextures(st, lay, paths, quality, maxTex, onImg) {
  const Lt = lay.Ltot, W = lay.W;
  const CW = Math.min(maxTex, quality === 'hq' ? 8192 : 2048);
  const ppm = CW / Lt, CH = Math.max(16, Math.ceil(W * ppm));
  const A = canvas('albedo', CW, CH).getContext('2d');
  const Hc = canvas('height', CW, CH); const H = Hc.getContext('2d');
  const AL = canvas('alpha', CW, CH).getContext('2d');
  const SP = canvas('spec', CW, CH).getContext('2d');
  const B = canvas('back', CW, CH).getContext('2d');
  const BHc = canvas('backHeight', CW, CH); const BH = BHc.getContext('2d');
  const BSP = canvas('backSpec', CW, CH).getContext('2d');
  for (const x of [A, H, AL, SP, B, BH, BSP]) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
  const mat = MATERIALS[st.leather.material] || MATERIALS.glatt;
  const L = st.leather;
  const bk = resolveBack(st);
  const bkMat = MATERIALS[bk.material] || MATERIALS.wildleder;

  // Grundfarben
  A.fillStyle = L.color; A.fillRect(0, 0, CW, CH);
  H.fillStyle = 'rgb(128,128,128)'; H.fillRect(0, 0, CW, CH);
  AL.fillStyle = '#fff'; AL.fillRect(0, 0, CW, CH);
  SP.fillStyle = 'rgb(255,255,0)'; SP.fillRect(0, 0, CW, CH);
  B.fillStyle = bk.mode === 'gleich' ? L.color : bk.color; B.fillRect(0, 0, CW, CH);
  BH.fillStyle = 'rgb(128,128,128)'; BH.fillRect(0, 0, CW, CH);
  BSP.fillStyle = 'rgb(255,255,0)'; BSP.fillRect(0, 0, CW, CH);
  for (const x of [A, H, AL, SP, B, BH, BSP]) setMM(x, ppm);

  // Außenseite: optional eigenes Materialbild (inkl. 3D-Relief), Farbvariation, Muster, Narbung, Abnutzung
  if (L.customImage) {
    const ce = getImage(L.customImage, onImg);
    if (ce) {
      const cpat = A.createPattern(ce.img, 'repeat');
      const cm = new DOMMatrix();
      const csz = Math.max(4, L.customScale || W);
      cm.scaleSelf(csz / Math.max(1, ce.img.naturalHeight));
      cpat.setTransform(cm);
      A.save(); A.fillStyle = cpat; A.fillRect(0, 0, Lt, W); A.restore();
      const mk = imageMask(ce);
      const hpat = H.createPattern(mk, 'repeat');
      hpat.setTransform(cm);
      H.save(); H.globalAlpha = clamp01(0.35 * (L.grainStrength || 1)); H.fillStyle = hpat; H.fillRect(0, 0, Lt, W); H.restore();
    }
  }
  drawVariation(A, L.variation, Lt, W);
  drawPattern(A, H, AL, st, lay, CW, CH, ppm, onImg);
  drawGrain(A, H, mat, L.grainScale, L.grainStrength, Lt, W);
  drawWear(A, H, L.wear, lay);

  // Rückseite / Innenseite: entweder Spiegelung der Außenseite oder eigenständig
  if (bk.mode === 'gleich') {
    for (const [dst, src] of [[B, cv.albedo], [BH, Hc], [BSP, cv.spec]]) {
      dst.save(); dst.setTransform(1, 0, 0, 1, 0, 0); dst.drawImage(src, 0, 0); dst.restore();
    }
  } else {
    drawVariation(B, bk.variation, Lt, W);
    if (bk.patternType && bk.patternType !== 'keins') {
      const backPatSt = {
        ...st,
        leather: { ...st.leather, color: bk.color },
        pattern: {
          type: bk.patternType,
          color2: bk.patternColor2,
          color3: bk.patternColor3,
          scale: bk.patternScale,
          angle: bk.patternAngle,
          opacity: bk.patternOpacity,
          emboss: bk.patternEmboss,
          area: bk.patternArea,
          areaWidth: bk.patternAreaWidth,
          text: bk.patternText,
          image: bk.patternImage,
          imageMode: bk.patternImageMode,
        },
      };
      drawPattern(B, BH, null, backPatSt, lay, CW, CH, ppm, onImg);
    }
    drawGrain(B, BH, bkMat, bk.grainScale, bk.grainStrength, Lt, W);
    drawWear(B, BH, bk.wear, lay);
  }

  // Zierrille
  if (st.strap.crease) {
    const d = st.strap.creaseDist; const s0 = lay.S0 + 2, s1 = lay.S0 + lay.tipStart - 2;
    H.save(); H.strokeStyle = 'rgb(70,70,70)'; H.lineWidth = 0.45;
    A.save(); A.strokeStyle = 'rgba(0,0,0,0.22)'; A.lineWidth = 0.35;
    for (const y of [d, W - d]) for (const x of [H, A]) { x.beginPath(); x.moveTo(s0, y); x.lineTo(s1, y); x.stroke(); }
    H.restore(); A.restore();
  }

  // Nahtrille + Schatten
  if (st.stitch.enabled && st.stitch.groove && paths.length) {
    H.save(); A.save(); H.strokeStyle = 'rgb(60,60,60)'; H.lineWidth = st.stitch.thread * 1.5; H.lineJoin = 'round';
    A.strokeStyle = 'rgba(0,0,0,0.25)'; A.lineWidth = st.stitch.thread * 1.4;
    for (const path of paths) for (const x of [H, A]) { x.beginPath(); path.forEach(([s, w], i) => (i ? x.lineTo(s + lay.S0, w + W / 2) : x.moveTo(s + lay.S0, w + W / 2))); x.stroke(); }
    H.restore(); A.restore();
  }

  // Löcher: Ausschnitt + abgegriffener Rand
  const drawHole = (x, h, grow) => {
    const s = h.s + lay.S0, y = W / 2 + h.w, r = lay.holeD / 2 + grow;
    x.beginPath();
    switch (st.holes.shape) {
      case 'oval': x.ellipse(s, y, r * 1.5, r, 0, 0, TAU); break;
      case 'langloch': { const l = r * 1.4; x.moveTo(s - l, y - r); x.lineTo(s + l, y - r); x.arc(s + l, y, r, -Math.PI / 2, Math.PI / 2); x.lineTo(s - l, y + r); x.arc(s - l, y, r, Math.PI / 2, Math.PI * 1.5); break; }
      case 'raute': x.moveTo(s - r * 1.25, y); x.lineTo(s, y - r * 1.25); x.lineTo(s + r * 1.25, y); x.lineTo(s, y + r * 1.25); x.closePath(); break;
      default: x.arc(s, y, r, 0, TAU);
    }
    x.fill();
  };
  A.save(); A.fillStyle = 'rgba(0,0,0,0.35)';
  for (const h of lay.holes) drawHole(A, h, 0.5);
  A.restore();
  AL.fillStyle = '#000'; for (const h of lay.holes) drawHole(AL, h, 0);
  // Schlitz für den Dorn im Umschlag
  if (lay.prongSlot) { AL.fillStyle = '#000'; const c = lay.F + lay.foldLen * 0.5, l = lay.foldLen * 0.75, wd = lay.prongSlot; AL.beginPath(); AL.roundRect ? AL.roundRect(c - l / 2, W / 2 - wd / 2, l, wd, wd / 2) : AL.rect(c - l / 2, W / 2 - wd / 2, l, wd); AL.fill(); }

  // Text (Außenseite oder Legacy-Innenseite)
  const T = st.text;
  if (T && T.enabled && T.value) {
    const inner = T.side === 'innen';
    renderTextLayer(inner ? B : A, inner ? BH : H, inner ? BSP : SP, st, lay, T, inner);
  }
  // Eigenständiger Innenseiten-Text
  if (bk.textEnabled && bk.textValue) {
    renderTextLayer(B, BH, BSP, st, lay, {
      value: bk.textValue, font: bk.textFont, mode: bk.textMode, color: bk.textColor,
      size: bk.textSize, spacing: bk.textSpacing, position: bk.textPosition, offset: bk.textOffset,
    }, true);
  }

  // Logo (Außenseite oder Legacy-Innenseite)
  const Lg = st.logo;
  if (Lg && Lg.image) {
    const inner = Lg.side === 'innen';
    renderLogoLayer(inner ? B : A, inner ? BH : H, inner ? BSP : SP, lay, Lg, inner, onImg);
  }
  // Eigenständiges Innenseiten-Logo
  if (bk.logoImage) {
    renderLogoLayer(B, BH, BSP, lay, {
      image: bk.logoImage, mode: bk.logoMode, size: bk.logoSize,
      position: bk.logoPosition, rotation: bk.logoRotation,
    }, true, onImg);
  }

  // Innenstempel
  if (st.stamp && st.stamp.enabled) {
    const sizeCm = Math.round(st.strap.size / 10);
    const txt = st.stamp.text || `${sizeCm} · ${Math.round(W)} MM · ${(MATERIALS[st.leather.material] || mat).name.toUpperCase()}`;
    const fs = Math.min(W * 0.2, 5);
    const sx = lay.S0 + lay.F + 18 + txt.length * fs * 0.36;
    B.save(); B.globalCompositeOperation = 'multiply'; B.fillStyle = 'rgba(70,55,45,0.6)';
    drawTextAt(B, st, lay, sx, txt, 'Montserrat', fs, 0.6, 0, true);
    B.restore();
    BH.save(); BH.fillStyle = 'rgb(52,52,52)';
    drawTextAt(BH, st, lay, sx, txt, 'Montserrat', fs, 0.6, 0, true);
    BH.restore();
  }

  // Höhe → Normalen (Außen- und Innenseite)
  const NC = canvas('normal', CW, CH); const nctx = NC.getContext('2d');
  heightToNormal(H.getImageData(0, 0, CW, CH), nctx, CW, CH, ppm);
  const BNC = canvas('backNormal', CW, CH); const bnctx = BNC.getContext('2d');
  heightToNormal(BH.getImageData(0, 0, CW, CH), bnctx, CW, CH, ppm);

  const out = {};
  for (const k of ['albedo', 'normal', 'alpha', 'spec', 'back', 'backNormal', 'backSpec']) {
    out[k] = cv[k]; out[k + 'Resized'] = !!cv[k]._resized; cv[k]._resized = false;
  }
  out.ppm = ppm; return out;
}

function heightToNormal(img, ctx, w, h, ppm) {
  const s = img.data, out = ctx.createImageData(w, h), d = out.data;
  const k = (0.5 / 255) * ppm * 0.5 * 2.2; // ~0,5 mm Relief, verstärkt
  for (let y = 0; y < h; y++) {
    const yu = y > 0 ? y - 1 : y, yd = y < h - 1 ? y + 1 : y;
    for (let x = 0; x < w; x++) {
      const xl = x > 0 ? x - 1 : x, xr = x < w - 1 ? x + 1 : x;
      const dx = (s[(y * w + xr) * 4] - s[(y * w + xl) * 4]) * k;
      const dy = (s[(yd * w + x) * 4] - s[(yu * w + x) * 4]) * k;
      const il = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * w + x) * 4;
      d[i] = (-dx * il * 0.5 + 0.5) * 255; d[i + 1] = (dy * il * 0.5 + 0.5) * 255; d[i + 2] = (il * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.putImageData(out, 0, 0);
}

// ---------- Schnallenplatte: Gravur/Relief ----------
export function buildPlateTextures(st, pw, ph, onImg) {
  const b = st.buckle; const S = 1024, CH = Math.max(64, Math.round(S * ph / pw));
  const H = canvas('plateH', S, CH).getContext('2d'); const A = canvas('plateA', S, CH).getContext('2d'); const R = canvas('plateR', S, CH).getContext('2d');
  for (const x of [H, A, R]) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
  H.fillStyle = 'rgb(128,128,128)'; H.fillRect(0, 0, S, CH);
  const sc = S / pw; H.setTransform(-sc, 0, 0, -sc, S, CH); // 180° gedreht (siehe Achsen der Schnalle)
  const draw = (x) => {
    if (b.ornament) {
      x.save(); x.lineWidth = Math.min(pw, ph) * 0.022; x.strokeStyle = 'rgb(220,220,220)';
      const ins = Math.min(pw, ph) * 0.09; x.beginPath();
      if (b.form === 'oval' || b.form === 'kreis') x.ellipse(pw / 2, ph / 2, pw / 2 - ins, ph / 2 - ins, 0, 0, TAU); else x.rect(ins, ins, pw - 2 * ins, ph - 2 * ins);
      x.stroke();
      // Kordelrand
      const n = 90; x.lineWidth = Math.min(pw, ph) * 0.012;
      for (let i = 0; i < n; i++) { const a = i / n * TAU; const rx = pw / 2 - ins * 0.55, ry = ph / 2 - ins * 0.55;
        const cx = pw / 2 + Math.cos(a) * rx, cy = ph / 2 + Math.sin(a) * ry; x.beginPath(); x.moveTo(cx - 0.6, cy - 0.9); x.lineTo(cx + 0.6, cy + 0.9); x.stroke(); }
      // Ranken
      x.lineWidth = Math.min(pw, ph) * 0.015;
      for (const sgn of [-1, 1]) for (let k = 0; k < 3; k++) { x.beginPath(); const cx = pw / 2 + sgn * pw * (0.22 + k * 0.08), cy = ph * 0.5; x.arc(cx, cy, ph * (0.09 - k * 0.02), 0, Math.PI * 1.5); x.stroke(); }
      x.restore();
    }
    if (b.plateImage) {
      const pe = getImage(b.plateImage, onImg);
      if (pe) {
        const mk = imageMask(pe);
        const pad = Math.min(pw, ph) * 0.14;
        const maxW = pw - 2 * pad, maxH = ph - 2 * pad;
        const ar = pe.img.naturalWidth / Math.max(1, pe.img.naturalHeight);
        let dw = maxW, dh = dw / ar;
        if (dh > maxH) { dh = maxH; dw = dh * ar; }
        x.drawImage(tint(mk, x.fillStyle), (pw - dw) / 2, (ph - dh) / 2, dw, dh);
      }
    } else if (b.plateText) {
      x.save(); const fs = Math.min(ph * 0.52, (pw * 1.5) / Math.max(1, b.plateText.length));
      x.font = `700 ${fs}px ${FONTS[b.plateFont] || FONTS.Cinzel}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(b.plateText, pw / 2, ph / 2 + fs * 0.04); x.restore();
    }
  };
  H.fillStyle = b.plateRelief === 'graviert' ? 'rgb(20,20,20)' : 'rgb(240,240,240)';
  H.strokeStyle = H.fillStyle; draw(H);
  if (b.type === 'automatik') { H.fillStyle = 'rgb(60,60,60)'; H.fillRect(pw * 0.08, ph * 0.12, pw * 0.84, 0.6); H.fillRect(pw * 0.08, ph * 0.88, pw * 0.84, 0.6); }
  const img = H.getImageData(0, 0, S, CH);
  // Farbe: Patina in Vertiefungen, Rauheit
  const ad = A.createImageData(S, CH), rd = R.createImageData(S, CH), hd = img.data;
  const pat = b.patina;
  for (let i = 0; i < S * CH; i++) {
    const hgt = hd[i * 4] / 255; const low = clamp01((0.5 - hgt) * 2), hi = clamp01((hgt - 0.5) * 2);
    const deep = b.plateRelief === 'graviert' ? low : clamp01(1 - hi) * (hi > 0.02 || low > 0 ? 0.5 : 0.25);
    const c = Math.round(255 * (1 - pat * 0.75 * deep));
    ad.data[i * 4] = ad.data[i * 4 + 1] = ad.data[i * 4 + 2] = c; ad.data[i * 4 + 3] = 255;
    const r = Math.round(255 * (0.75 + 0.25 * deep)); rd.data[i * 4] = 255; rd.data[i * 4 + 1] = r; rd.data[i * 4 + 2] = 255; rd.data[i * 4 + 3] = 255;
  }
  A.putImageData(ad, 0, 0); R.putImageData(rd, 0, 0);
  const NC = canvas('plateN', S, CH); heightToNormal(img, NC.getContext('2d'), S, CH, sc * 0.9);
  return { albedo: cv.plateA, normal: cv.plateN, rough: cv.plateR };
}

export const PATTERN_NAMES = PATTERNS;

// Mini-Vorschau eines Musters für die Bibliothek.
const psCache = new Map();
export function patternSwatch(st, type, size = 96) {
  const key = [type, st.leather.color, st.pattern.color2, st.pattern.color3, st.pattern.text, size].join('|');
  if (psCache.has(key)) return psCache.get(key);
  const url = patternSwatchRaw(st, type, size); psCache.set(key, url); return url;
}
function patternSwatchRaw(st, type, size) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  x.fillStyle = st.leather.color; x.fillRect(0, 0, size, size);
  if (type === 'keins' || type === 'bild') {
    if (type === 'bild') { x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 3; x.strokeRect(size * 0.3, size * 0.3, size * 0.4, size * 0.4); x.beginPath(); x.moveTo(size * 0.3, size * 0.62); x.lineTo(size * 0.45, size * 0.48); x.lineTo(size * 0.7, size * 0.7); x.stroke(); }
    return c.toDataURL();
  }
  const mm = 40; const ppm = size / mm;
  const fake = { ...st, pattern: { ...st.pattern, type, area: 'voll', opacity: 1, scale: type === 'streifen' ? 3 : type === 'monogramm' ? 14 : type === 'perforation' ? 5 : 8 } };
  const lay = { W: mm, Ltot: mm, S0: 0 };
  x.setTransform(ppm, 0, 0, ppm, 0, 0);
  if (type === 'geflecht' || type === 'korb') {
    const h = document.createElement('canvas').getContext('2d');
    (type === 'geflecht' ? drawBraid : drawBasket)(x, h, fake, lay);
  } else {
    for (const ly of patternLayers(fake, lay)) {
      const m = document.createElement('canvas'); m.width = m.height = size; const mx = m.getContext('2d'); mx.setTransform(ppm, 0, 0, ppm, 0, 0); mx.fillStyle = '#fff'; mx.strokeStyle = '#fff'; ly.draw(mx);
      mx.setTransform(1, 0, 0, 1, 0, 0); mx.globalCompositeOperation = 'source-in'; mx.fillStyle = ly.cut ? '#111' : ly.color; mx.fillRect(0, 0, size, size);
      x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = ly.cut ? 0.9 : (ly.alpha || 1); x.drawImage(m, 0, 0); x.restore();
    }
  }
  return c.toDataURL();
}
