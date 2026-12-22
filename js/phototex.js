// Foto-zu-Textur-Entzerrung (4-Punkt-Homographie, Lichtausgleich, Nahtlos-Kachelung)
// sowie lokale CV- und optionale Gemini-Vision-Fotoanalyse für Gürtel Studio.
import { detectBeltFeatures, extractBuckleContours } from './photobuckle.js';

export const GEMINI_KEY_LS = 'gs.geminiKey';

export function getSavedGeminiKey() {
  try { return (localStorage.getItem(GEMINI_KEY_LS) || '').trim(); }
  catch { return ''; }
}

export function saveGeminiKey(k) {
  try {
    const v = String(k || '').trim();
    if (v) localStorage.setItem(GEMINI_KEY_LS, v);
    else localStorage.removeItem(GEMINI_KEY_LS);
  } catch { /* localStorage evtl. blockiert */ }
}

// ---------- Interne Helfer ----------

function loadImage(src) {
  return new Promise((resolve, reject) => {
    let url = src;
    let revoke = false;
    if (src instanceof Blob) {
      url = URL.createObjectURL(src);
      revoke = true;
    }
    const img = new Image();
    if (typeof url === 'string' && /^https?:/i.test(url)) img.crossOrigin = 'anonymous';
    img.onload = () => { if (revoke) URL.revokeObjectURL(url); resolve(img); };
    img.onerror = (e) => { if (revoke) URL.revokeObjectURL(url); reject(e || new Error('Bild konnte nicht geladen werden.')); };
    img.src = url;
  });
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function rgbToHex(r, g, b) {
  const h = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

function rgbToHsv(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  const s = max > 1e-6 ? d / max : 0;
  return { h, s, v: max };
}

function colorDist(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db) / 3;
}

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById('ptex-styles')) return;
  const st = document.createElement('style');
  st.id = 'ptex-styles';
  st.textContent = `
:where(.ptex-grid){display:grid;grid-template-columns:minmax(0,1.45fr) minmax(250px,1fr);gap:14px;align-items:start}
@media (max-width:760px){:where(.ptex-grid){grid-template-columns:1fr}}
:where(.ptex-stage){position:relative;background:var(--panel2,#22252a);border:1px solid var(--line,#2f3238);border-radius:8px;overflow:hidden;user-select:none}
:where(.ptex-stage canvas){display:block;width:100%;height:380px;touch-action:none}
:where(.ptex-hint){display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;font-size:11.5px;color:var(--mute,#9aa1ab);border-top:1px solid var(--line,#2f3238);background:var(--panel,#1b1d21)}
:where(.ptex-side){display:flex;flex-direction:column;gap:12px}
:where(.ptex-prev){display:grid;grid-template-columns:1fr 1fr;gap:8px}
:where(.ptex-prev-box){background:var(--panel2,#22252a);border:1px solid var(--line,#2f3238);border-radius:7px;padding:6px;display:flex;flex-direction:column;gap:5px}
:where(.ptex-prev-box span){font-size:11px;color:var(--mute,#9aa1ab);font-weight:500}
:where(.ptex-prev-box canvas){display:block;width:100%;aspect-ratio:1;object-fit:contain;border-radius:4px;background:repeating-conic-gradient(rgba(127,127,127,.14) 0 25%,transparent 0 50%) 0/12px 12px}
:where(.ptex-ctrl){display:flex;flex-direction:column;gap:9px;background:var(--panel2,#22252a);border:1px solid var(--line,#2f3238);border-radius:8px;padding:10px}
:where(.ptex-row){display:flex;flex-direction:column;gap:4px}
:where(.ptex-row > label){font-size:11.5px;color:var(--mute,#9aa1ab)}
:where(.ptex-row select){height:30px;width:100%;border:1px solid var(--line,#2f3238);border-radius:5px;background:var(--panel,#1b1d21);color:var(--ink,#e8e9ec);padding:0 7px;font-size:12.5px}
:where(.ptex-chk){display:flex;align-items:flex-start;gap:8px;font-size:12px;line-height:1.35;cursor:pointer;color:var(--ink,#e8e9ec)}
:where(.ptex-chk input){margin-top:2px;flex:none;accent-color:var(--acc,#2f7bff)}
:where(.ptex-chk small){display:block;font-size:11px;color:var(--mute,#9aa1ab)}
:where(.ptex-dim){font-size:11px;color:var(--mute,#9aa1ab);margin-top:-2px}
`;
  document.head.prepend(st);
}

// ---------- Projektive 3×3-Homographie & Bildverarbeitung ----------

/**
 * Löst die exakte 3×3-Homographie H von Einheitsquadrat (u, v) ∈ [0,1]²
 * auf 4 Zielpunkte [TL, TR, BR, BL] via 8×8-Gauß-Elimination mit Spaltenpivotierung.
 * Gibt Float64Array(9) [h0..h7, 1] oder null bei degeneriertem Viereck zurück.
 */
function solveUnitSquareHomography(dstPts) {
  const src = [[0, 0], [1, 0], [1, 1], [0, 1]];
  // Erweiterte 8×9-Matrix [A | b]
  const M = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = src[i];
    const x = dstPts[i].x, y = dstPts[i].y;
    M.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x]);
    M.push([0, 0, 0, u, v, 1, -u * y, -v * y, y]);
  }

  for (let col = 0; col < 8; col++) {
    let piv = col;
    let best = Math.abs(M[col][col]);
    for (let row = col + 1; row < 8; row++) {
      const val = Math.abs(M[row][col]);
      if (val > best) { best = val; piv = row; }
    }
    if (best < 1e-10) return null;
    if (piv !== col) { const tmp = M[col]; M[col] = M[piv]; M[piv] = tmp; }

    const diag = M[col][col];
    for (let j = col; j <= 8; j++) M[col][j] /= diag;

    for (let row = 0; row < 8; row++) {
      if (row === col) continue;
      const f = M[row][col];
      if (f === 0) continue;
      for (let j = col; j <= 8; j++) M[row][j] -= f * M[col][j];
    }
  }

  return new Float64Array([
    M[0][8], M[1][8], M[2][8],
    M[3][8], M[4][8], M[5][8],
    M[6][8], M[7][8], 1,
  ]);
}

/**
 * Projektives Warping (Destination -> Source) mit bilinearer Interpolation.
 */
function warpQuad(srcData, srcW, srcH, normPts, outW, outH) {
  const maxX = srcW - 1, maxY = srcH - 1;
  const pxPts = normPts.map((p) => ({ x: p.x * maxX, y: p.y * maxY }));
  const H = solveUnitSquareHomography(pxPts);
  const out = new Uint8ClampedArray(outW * outH * 4);
  const s = srcData.data;

  const h0 = H ? H[0] : 0, h1 = H ? H[1] : 0, h2 = H ? H[2] : 0;
  const h3 = H ? H[3] : 0, h4 = H ? H[4] : 0, h5 = H ? H[5] : 0;
  const h6 = H ? H[6] : 0, h7 = H ? H[7] : 0;

  for (let py = 0; py < outH; py++) {
    const v = (py + 0.5) / outH;
    const rowOff = py * outW * 4;
    for (let px = 0; px < outW; px++) {
      const u = (px + 0.5) / outW;
      let sx, sy;
      if (H) {
        const w = h6 * u + h7 * v + 1;
        if (Math.abs(w) < 1e-8) { sx = 0; sy = 0; }
        else {
          sx = (h0 * u + h1 * v + h2) / w;
          sy = (h3 * u + h4 * v + h5) / w;
        }
      } else {
        // Bilinearer Fallback bei degeneriertem Viereck
        const tx = pxPts[0].x + (pxPts[1].x - pxPts[0].x) * u;
        const ty = pxPts[0].y + (pxPts[1].y - pxPts[0].y) * u;
        const bx = pxPts[3].x + (pxPts[2].x - pxPts[3].x) * u;
        const by = pxPts[3].y + (pxPts[2].y - pxPts[3].y) * u;
        sx = tx + (bx - tx) * v;
        sy = ty + (by - ty) * v;
      }

      if (sx < 0) sx = 0; else if (sx > maxX) sx = maxX;
      if (sy < 0) sy = 0; else if (sy > maxY) sy = maxY;

      const x0 = sx | 0;
      const y0 = sy | 0;
      const x1 = x0 < maxX ? x0 + 1 : maxX;
      const y1 = y0 < maxY ? y0 + 1 : maxY;
      const fx = sx - x0;
      const fy = sy - y0;
      const ifx = 1 - fx;
      const ify = 1 - fy;

      const w00 = ifx * ify;
      const w10 = fx * ify;
      const w01 = ifx * fy;
      const w11 = fx * fy;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const di = rowOff + px * 4;
      out[di]     = s[i00]     * w00 + s[i10]     * w10 + s[i01]     * w01 + s[i11]     * w11 + 0.5;
      out[di + 1] = s[i00 + 1] * w00 + s[i10 + 1] * w10 + s[i01 + 1] * w01 + s[i11 + 1] * w11 + 0.5;
      out[di + 2] = s[i00 + 2] * w00 + s[i10 + 2] * w10 + s[i01 + 2] * w01 + s[i11 + 2] * w11 + 0.5;
      out[di + 3] = 255;
    }
  }
  return out;
}

/**
 * Entfernt ungleichmäßige Ausleuchtung / Vignettierung über ein weiches
 * tiefpassgefiltertes Luminanzfeld (herunterskaliert + mehrfacher Box-Blur).
 */
function normalizeLighting(rgba, w, h) {
  const maxGrid = 24;
  const scale = maxGrid / Math.max(w, h);
  const gw = Math.max(6, Math.round(w * scale));
  const gh = Math.max(6, Math.round(h * scale));

  let grid = new Float32Array(gw * gh);
  const counts = new Float32Array(gw * gh);
  let sumY = 0;

  for (let y = 0; y < h; y++) {
    const gy = Math.min(gh - 1, (y * gh / h) | 0);
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const di = rowOff + x * 4;
      const lum = 0.2126 * rgba[di] + 0.7152 * rgba[di + 1] + 0.0722 * rgba[di + 2];
      sumY += lum;
      const gi = gy * gw + Math.min(gw - 1, (x * gw / w) | 0);
      grid[gi] += lum;
      counts[gi] += 1;
    }
  }

  const meanY = sumY / (w * h);
  if (meanY < 4) return rgba;
  for (let i = 0; i < grid.length; i++) {
    grid[i] = counts[i] > 0 ? grid[i] / counts[i] : meanY;
  }

  // 3 Durchgänge separabler Box-Blur (Radius 2) -> glattes gaußähnliches Lichtfeld
  let tmp = new Float32Array(gw * gh);
  const r = 2;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        let acc = 0, cnt = 0;
        for (let k = -r; k <= r; k++) {
          const xx = clamp(x + k, 0, gw - 1);
          acc += grid[y * gw + xx];
          cnt++;
        }
        tmp[y * gw + x] = acc / cnt;
      }
    }
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        let acc = 0, cnt = 0;
        for (let k = -r; k <= r; k++) {
          const yy = clamp(y + k, 0, gh - 1);
          acc += tmp[yy * gw + x];
          cnt++;
        }
        grid[y * gw + x] = acc / cnt;
      }
    }
  }

  // Bilineares Upsampling des Lichtfelds und behutsame Helligkeitsnormierung
  const strength = 0.85;
  for (let y = 0; y < h; y++) {
    const fy0 = ((y + 0.5) / h) * gh - 0.5;
    const y0 = clamp(Math.floor(fy0), 0, gh - 1);
    const y1 = Math.min(gh - 1, y0 + 1);
    const ty = clamp(fy0 - y0, 0, 1);
    const rowOff = y * w * 4;

    for (let x = 0; x < w; x++) {
      const fx0 = ((x + 0.5) / w) * gw - 0.5;
      const x0 = clamp(Math.floor(fx0), 0, gw - 1);
      const x1 = Math.min(gw - 1, x0 + 1);
      const tx = clamp(fx0 - x0, 0, 1);

      const l0 = grid[y0 * gw + x0] * (1 - tx) + grid[y0 * gw + x1] * tx;
      const l1 = grid[y1 * gw + x0] * (1 - tx) + grid[y1 * gw + x1] * tx;
      const localL = l0 * (1 - ty) + l1 * ty;

      const rawGain = clamp(meanY / Math.max(localL, 18), 0.55, 1.85);
      const gain = 1 + (rawGain - 1) * strength;

      const di = rowOff + x * 4;
      rgba[di]     = clamp(rgba[di] * gain + 0.5, 0, 255);
      rgba[di + 1] = clamp(rgba[di + 1] * gain + 0.5, 0, 255);
      rgba[di + 2] = clamp(rgba[di + 2] * gain + 0.5, 0, 255);
    }
  }
  return rgba;
}

/**
 * Macht eine Textur über separable 1D-Halbversatz-Überblendung (erst horizontal,
 * dann vertikal) nahtlos kachelbar, mit sanfter Kontrasterhaltung im Übergang.
 */
function makeSeamless(rgba, w, h) {
  let mr = 0, mg = 0, mb = 0;
  const n = w * h;
  for (let i = 0; i < rgba.length; i += 4) {
    mr += rgba[i]; mg += rgba[i + 1]; mb += rgba[i + 2];
  }
  mr /= n; mg /= n; mb /= n;

  const band = 0.22; // Breite der Rand-Überblendung je Seite
  const weight1D = (t) => {
    const d = Math.min(t, 1 - t);
    if (d >= band) return 1;
    const u = d / band;
    return 0.5 - 0.5 * Math.cos(Math.PI * u);
  };

  // Pass 1: Horizontal nahtlos
  const mid = new Uint8ClampedArray(rgba.length);
  const halfX = w >> 1;
  const wxArr = new Float32Array(w);
  const bxArr = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const wt = weight1D((x + 0.5) / w);
    wxArr[x] = wt;
    const inv = 1 / Math.sqrt(wt * wt + (1 - wt) * (1 - wt));
    bxArr[x] = 1 + (inv - 1) * 0.5;
  }

  for (let y = 0; y < h; y++) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const wt = wxArr[x];
      const di = rowOff + x * 4;
      if (wt >= 0.9999) {
        mid[di] = rgba[di]; mid[di + 1] = rgba[di + 1]; mid[di + 2] = rgba[di + 2]; mid[di + 3] = 255;
        continue;
      }
      const sx = (x + halfX) % w;
      const si = rowOff + sx * 4;
      const iw = 1 - wt;
      const boost = bxArr[x];
      mid[di]     = clamp(mr + ((rgba[di]     - mr) * wt + (rgba[si]     - mr) * iw) * boost + 0.5, 0, 255);
      mid[di + 1] = clamp(mg + ((rgba[di + 1] - mg) * wt + (rgba[si + 1] - mg) * iw) * boost + 0.5, 0, 255);
      mid[di + 2] = clamp(mb + ((rgba[di + 2] - mb) * wt + (rgba[si + 2] - mb) * iw) * boost + 0.5, 0, 255);
      mid[di + 3] = 255;
    }
  }

  // Pass 2: Vertikal nahtlos
  const out = new Uint8ClampedArray(rgba.length);
  const halfY = h >> 1;
  for (let y = 0; y < h; y++) {
    const wt = weight1D((y + 0.5) / h);
    const iw = 1 - wt;
    const inv = 1 / Math.sqrt(wt * wt + iw * iw);
    const boost = 1 + (inv - 1) * 0.5;
    const rowOff = y * w * 4;
    const syOff = ((y + halfY) % h) * w * 4;

    if (wt >= 0.9999) {
      out.set(mid.subarray(rowOff, rowOff + w * 4), rowOff);
      continue;
    }
    for (let x = 0; x < w; x++) {
      const di = rowOff + x * 4;
      const si = syOff + x * 4;
      out[di]     = clamp(mr + ((mid[di]     - mr) * wt + (mid[si]     - mr) * iw) * boost + 0.5, 0, 255);
      out[di + 1] = clamp(mg + ((mid[di + 1] - mg) * wt + (mid[si + 1] - mg) * iw) * boost + 0.5, 0, 255);
      out[di + 2] = clamp(mb + ((mid[di + 2] - mb) * wt + (mid[si + 2] - mb) * iw) * boost + 0.5, 0, 255);
      out[di + 3] = 255;
    }
  }
  return out;
}

function pointInQuad(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function defaultQuad() {
  // Zentriertes 45% × 22% Rechteck
  return [
    { x: 0.275, y: 0.39 }, // TL
    { x: 0.725, y: 0.39 }, // TR
    { x: 0.725, y: 0.61 }, // BR
    { x: 0.275, y: 0.61 }, // BL
  ];
}

// =========================================================================
// 1. Interaktiver Perspektiv-Entzerrungs-Dialog (Foto als Muster)
// =========================================================================

export function openPhotoTextureDialog({ imgSrc, openModal, closeModal, onApply, toast }) {
  ensureStyles();

  loadImage(imgSrc).then((img) => {
    // Quellbild einmalig in ein Offscreen-Canvas rendern (max. 2048 px Kante)
    const maxSrc = 2048;
    const sc = Math.min(1, maxSrc / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const srcW = Math.max(2, Math.round((img.naturalWidth || img.width) * sc));
    const srcH = Math.max(2, Math.round((img.naturalHeight || img.height) * sc));
    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = srcW;
    srcCanvas.height = srcH;
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    srcCtx.drawImage(img, 0, 0, srcW, srcH);
    const srcData = srcCtx.getImageData(0, 0, srcW, srcH);

    // Zustand des Editors
    let pts = defaultQuad();
    let sizeMode = 'square'; // 'square' | 'wide' | 'auto'
    let applyMode = 'kacheln'; // 'kacheln' | 'strecken'
    let lightFix = true;
    let seamless = true;

    let hoverCorner = -1;
    let hoverInside = false;
    let drag = null;
    let layout = { ox: 0, oy: 0, dw: 1, dh: 1, cw: 1, ch: 1 };
    let rafId = 0;

    // DOM aufbauen
    const bodyEl = document.createElement('div');
    bodyEl.className = 'ptex-grid';

    // Linke Spalte: Interaktives 4-Ecken-Viereck auf dem Foto
    const stageEl = document.createElement('div');
    stageEl.className = 'ptex-stage';
    const stageCanvas = document.createElement('canvas');
    stageEl.appendChild(stageCanvas);

    const hintRow = document.createElement('div');
    hintRow.className = 'ptex-hint';
    const hintTxt = document.createElement('span');
    hintTxt.textContent = 'Ecken ziehen zum Entzerren · Fläche ziehen zum Verschieben';
    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn';
    resetBtn.style.height = '26px';
    resetBtn.style.fontSize = '12px';
    resetBtn.textContent = 'Zurücksetzen';
    hintRow.append(hintTxt, resetBtn);
    stageEl.appendChild(hintRow);

    // Rechte Spalte: Vorschau + Einstellungen
    const sideEl = document.createElement('div');
    sideEl.className = 'ptex-side';

    const prevEl = document.createElement('div');
    prevEl.className = 'ptex-prev';

    const patchBox = document.createElement('div');
    patchBox.className = 'ptex-prev-box';
    const patchLbl = document.createElement('span');
    patchLbl.textContent = 'Entzerrter Ausschnitt';
    const patchCanvas = document.createElement('canvas');
    patchBox.append(patchLbl, patchCanvas);

    const tileBox = document.createElement('div');
    tileBox.className = 'ptex-prev-box';
    const tileLbl = document.createElement('span');
    tileLbl.textContent = 'Kachel-Vorschau (2×2)';
    const tileCanvas = document.createElement('canvas');
    tileBox.append(tileLbl, tileCanvas);

    prevEl.append(patchBox, tileBox);

    const ctrlEl = document.createElement('div');
    ctrlEl.className = 'ptex-ctrl';

    // Seitenverhältnis / Ausgabegröße
    const sizeRow = document.createElement('div');
    sizeRow.className = 'ptex-row';
    const sizeLbl = document.createElement('label');
    sizeLbl.textContent = 'Seitenverhältnis / Ausgabegröße';
    const sizeSel = document.createElement('select');
    sizeSel.innerHTML =
      '<option value="square">Quadrat 512×512 (ideal zum Kacheln)</option>' +
      '<option value="wide">Breit 1024×256 (Riemen-Streifen)</option>' +
      '<option value="auto">Automatisch (Quad-Proportion)</option>';
    const dimNote = document.createElement('span');
    dimNote.className = 'ptex-dim';
    sizeRow.append(sizeLbl, sizeSel, dimNote);

    // Anwendungsmodus
    const modeRow = document.createElement('div');
    modeRow.className = 'ptex-row';
    const modeLbl = document.createElement('label');
    modeLbl.textContent = 'Anwendungsmodus';
    const modeSel = document.createElement('select');
    modeSel.innerHTML =
      '<option value="kacheln">Kacheln</option>' +
      '<option value="strecken">Auf ganze Länge strecken</option>';
    modeRow.append(modeLbl, modeSel);

    // Toggle: Lichtausgleich
    const lightLbl = document.createElement('label');
    lightLbl.className = 'ptex-chk';
    const lightInp = document.createElement('input');
    lightInp.type = 'checkbox';
    lightInp.checked = lightFix;
    const lightSpan = document.createElement('span');
    lightSpan.innerHTML = 'Lichtausgleich<small>Vignettierung &amp; Schattenverläufe entfernen</small>';
    lightLbl.append(lightInp, lightSpan);

    // Toggle: Nahtlos kachelbar
    const seamLbl = document.createElement('label');
    seamLbl.className = 'ptex-chk';
    const seamInp = document.createElement('input');
    seamInp.type = 'checkbox';
    seamInp.checked = seamless;
    const seamSpan = document.createElement('span');
    seamSpan.innerHTML = 'Nahtlos kachelbar machen<small>Kantenübergang für Kacheln glätten</small>';
    seamLbl.append(seamInp, seamSpan);

    ctrlEl.append(sizeRow, modeRow, lightLbl, seamLbl);
    sideEl.append(prevEl, ctrlEl);
    bodyEl.append(stageEl, sideEl);

    function computeOutputDims() {
      if (sizeMode === 'square') return { w: 512, h: 512 };
      if (sizeMode === 'wide') return { w: 1024, h: 256 };
      const dist = (a, b) => Math.hypot((b.x - a.x) * srcW, (b.y - a.y) * srcH);
      const avgW = 0.5 * (dist(pts[0], pts[1]) + dist(pts[3], pts[2]));
      const avgH = 0.5 * (dist(pts[0], pts[3]) + dist(pts[1], pts[2]));
      const ratio = clamp(avgW / Math.max(avgH, 1), 0.25, 4);
      let w, h;
      if (ratio >= 1) {
        w = clamp(Math.round(512 * Math.min(2, Math.sqrt(ratio)) / 8) * 8, 256, 1024);
        h = clamp(Math.round((w / ratio) / 8) * 8, 128, 1024);
      } else {
        h = clamp(Math.round(512 * Math.min(2, Math.sqrt(1 / ratio)) / 8) * 8, 256, 1024);
        w = clamp(Math.round((h * ratio) / 8) * 8, 128, 1024);
      }
      return { w, h };
    }

    function renderRectifiedToCanvas(targetW, targetH) {
      let rgba = warpQuad(srcData, srcW, srcH, pts, targetW, targetH);
      if (lightFix) rgba = normalizeLighting(rgba, targetW, targetH);
      if (seamless) rgba = makeSeamless(rgba, targetW, targetH);
      const c = document.createElement('canvas');
      c.width = targetW;
      c.height = targetH;
      c.getContext('2d').putImageData(new ImageData(rgba, targetW, targetH), 0, 0);
      return c;
    }

    function updatePreview() {
      const dims = computeOutputDims();
      dimNote.textContent = `Ausgabe: ${dims.w} × ${dims.h} px`;

      // Kompakte Vorschau-Auflösung für flüssiges 60fps-Ziehen
      const prevMax = 220;
      const pScale = prevMax / Math.max(dims.w, dims.h);
      const pw = Math.max(32, Math.round(dims.w * pScale));
      const ph = Math.max(32, Math.round(dims.h * pScale));
      const patch = renderRectifiedToCanvas(pw, ph);

      // 1. Entzerrter Ausschnitt
      patchCanvas.width = pw;
      patchCanvas.height = ph;
      patchCanvas.getContext('2d').drawImage(patch, 0, 0);

      // 2. 2×2 Kachel-Vorschau
      const tw = Math.min(256, pw * 2);
      const th = Math.min(256, ph * 2);
      tileCanvas.width = tw;
      tileCanvas.height = th;
      const tctx = tileCanvas.getContext('2d');
      const hw = tw / 2, hh = th / 2;
      tctx.drawImage(patch, 0, 0, hw, hh);
      tctx.drawImage(patch, hw, 0, hw, hh);
      tctx.drawImage(patch, 0, hh, hw, hh);
      tctx.drawImage(patch, hw, hh, hw, hh);
    }

    function imgToCanvas(pt) {
      return { x: layout.ox + pt.x * layout.dw, y: layout.oy + pt.y * layout.dh };
    }

    function canvasToImg(cx, cy) {
      return {
        x: (cx - layout.ox) / Math.max(layout.dw, 1),
        y: (cy - layout.oy) / Math.max(layout.dh, 1),
      };
    }

    function drawStage() {
      const rect = stageCanvas.getBoundingClientRect();
      const cw = Math.max(200, Math.round(rect.width || 480));
      const ch = Math.max(220, Math.round(rect.height || 380));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (stageCanvas.width !== Math.round(cw * dpr) || stageCanvas.height !== Math.round(ch * dpr)) {
        stageCanvas.width = Math.round(cw * dpr);
        stageCanvas.height = Math.round(ch * dpr);
      }

      const ctx = stageCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      const pad = 16;
      const availW = Math.max(40, cw - pad * 2);
      const availH = Math.max(40, ch - pad * 2);
      const fit = Math.min(availW / srcW, availH / srcH);
      const dw = srcW * fit;
      const dh = srcH * fit;
      const ox = (cw - dw) * 0.5;
      const oy = (ch - dh) * 0.5;
      layout = { ox, oy, dw, dh, cw, ch };

      // Foto zeichnen
      ctx.drawImage(srcCanvas, ox, oy, dw, dh);

      const cPts = pts.map(imgToCanvas);

      // Bereich außerhalb des Quads leicht abdunkeln
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, dw, dh);
      ctx.moveTo(cPts[0].x, cPts[0].y);
      ctx.lineTo(cPts[1].x, cPts[1].y);
      ctx.lineTo(cPts[2].x, cPts[2].y);
      ctx.lineTo(cPts[3].x, cPts[3].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fill('evenodd');
      ctx.restore();

      // Subtiles 3×3-Gitter (bilinear interpoliert)
      const lerpPt = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      ctx.save();
      ctx.beginPath();
      for (const t of [1 / 3, 2 / 3]) {
        const top = lerpPt(cPts[0], cPts[1], t);
        const bot = lerpPt(cPts[3], cPts[2], t);
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(bot.x, bot.y);
        const left = lerpPt(cPts[0], cPts[3], t);
        const right = lerpPt(cPts[1], cPts[2], t);
        ctx.moveTo(left.x, left.y);
        ctx.lineTo(right.x, right.y);
      }
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Helle, halbtransparente Polygon-Kontur
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cPts[0].x, cPts[0].y);
      ctx.lineTo(cPts[1].x, cPts[1].y);
      ctx.lineTo(cPts[2].x, cPts[2].y);
      ctx.lineTo(cPts[3].x, cPts[3].y);
      ctx.closePath();
      ctx.fillStyle = hoverInside || drag?.type === 'move' ? 'rgba(47, 123, 255, 0.14)' : 'rgba(47, 123, 255, 0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(110, 178, 255, 0.95)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // 4 Eckpunkte (TL, TR, BR, BL)
      const labels = ['TL', 'TR', 'BR', 'BL'];
      for (let i = 0; i < 4; i++) {
        const p = cPts[i];
        const active = (drag?.type === 'corner' && drag.idx === i) || hoverCorner === i;
        const r = active ? 9.5 : 7.5;
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#5aa2ff' : '#2f7bff';
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        // Mittelpunkt für präzises Ausrichten
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Kompaktes Eck-Label
        ctx.font = '600 9.5px "IBM Plex Sans", system-ui, sans-serif';
        const lx = p.x + (i === 1 || i === 2 ? 12 : -24);
        const ly = p.y + (i >= 2 ? 16 : -10);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillText(labels[i], lx + 1, ly + 1);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(labels[i], lx, ly);
        ctx.restore();
      }
    }

    function scheduleRedraw(withPreview = true) {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        drawStage();
        if (withPreview) updatePreview();
      });
    }

    function pointerPos(e) {
      const rect = stageCanvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    function hitCorner(cx, cy) {
      const cPts = pts.map(imgToCanvas);
      let bestIdx = -1, bestDist = 22;
      for (let i = 0; i < 4; i++) {
        const d = Math.hypot(cx - cPts[i].x, cy - cPts[i].y);
        if (d < bestDist) { bestDist = d; bestIdx = i; }
      }
      return bestIdx;
    }

    stageCanvas.addEventListener('pointerdown', (e) => {
      const { x, y } = pointerPos(e);
      const ci = hitCorner(x, y);
      if (ci >= 0) {
        drag = { type: 'corner', idx: ci, pointerId: e.pointerId };
        stageCanvas.setPointerCapture(e.pointerId);
        stageCanvas.style.cursor = 'grabbing';
        scheduleRedraw(false);
        return;
      }
      const cPts = pts.map(imgToCanvas);
      if (pointInQuad(x, y, cPts)) {
        const startImg = canvasToImg(x, y);
        drag = {
          type: 'move',
          pointerId: e.pointerId,
          startX: startImg.x,
          startY: startImg.y,
          orig: pts.map((p) => ({ x: p.x, y: p.y })),
        };
        stageCanvas.setPointerCapture(e.pointerId);
        stageCanvas.style.cursor = 'grabbing';
        scheduleRedraw(false);
      }
    });

    stageCanvas.addEventListener('pointermove', (e) => {
      const { x, y } = pointerPos(e);
      if (!drag) {
        const ci = hitCorner(x, y);
        const inside = ci < 0 && pointInQuad(x, y, pts.map(imgToCanvas));
        if (ci !== hoverCorner || inside !== hoverInside) {
          hoverCorner = ci;
          hoverInside = inside;
          stageCanvas.style.cursor = ci >= 0 ? 'grab' : inside ? 'move' : 'default';
          drawStage();
        }
        return;
      }

      const cur = canvasToImg(x, y);
      if (drag.type === 'corner') {
        pts[drag.idx] = { x: clamp(cur.x, 0, 1), y: clamp(cur.y, 0, 1) };
      } else if (drag.type === 'move') {
        let dx = cur.x - drag.startX;
        let dy = cur.y - drag.startY;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of drag.orig) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
        }
        dx = clamp(dx, -minX, 1 - maxX);
        dy = clamp(dy, -minY, 1 - maxY);
        pts = drag.orig.map((p) => ({ x: p.x + dx, y: p.y + dy }));
      }
      scheduleRedraw(true);
    });

    function endDrag(e) {
      if (!drag) return;
      try { if (stageCanvas.hasPointerCapture(e.pointerId)) stageCanvas.releasePointerCapture(e.pointerId); } catch {}
      drag = null;
      stageCanvas.style.cursor = hoverCorner >= 0 ? 'grab' : hoverInside ? 'move' : 'default';
      scheduleRedraw(true);
    }
    stageCanvas.addEventListener('pointerup', endDrag);
    stageCanvas.addEventListener('pointercancel', endDrag);

    // Bedienelemente verbinden
    resetBtn.onclick = () => {
      pts = defaultQuad();
      scheduleRedraw(true);
    };
    sizeSel.onchange = () => {
      sizeMode = sizeSel.value;
      updatePreview();
    };
    modeSel.onchange = () => {
      applyMode = modeSel.value;
      seamless = applyMode === 'kacheln';
      seamInp.checked = seamless;
      updatePreview();
    };
    lightInp.onchange = () => {
      lightFix = lightInp.checked;
      updatePreview();
    };
    seamInp.onchange = () => {
      seamless = seamInp.checked;
      updatePreview();
    };

    const footerButtons = [
      ['Abbrechen'],
      ['Als Muster übernehmen', () => {
        const dims = computeOutputDims();
        const hiCanvas = renderRectifiedToCanvas(dims.w, dims.h);
        const dataUrl = hiCanvas.toDataURL('image/jpeg', 0.92);
        if (closeModal) closeModal();
        if (onApply) onApply(dataUrl, { mode: applyMode });
      }, true],
    ];

    openModal('Foto als Muster entzerren', bodyEl, footerButtons, true);

    // Initial zeichnen sobald Modal sichtbar im Layout ist
    requestAnimationFrame(() => {
      drawStage();
      updatePreview();
    });

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (!bodyEl.isConnected) { ro.disconnect(); return; }
        drawStage();
      });
      ro.observe(stageEl);
    }
  }).catch(() => {
    if (toast) toast('Das Foto konnte nicht geladen werden.');
  });
}

// =========================================================================
// 2. Lokale CV-Fotoanalyse & Optionale Gemini-Vision-Analyse
// =========================================================================

function darkenRgb(rgb, factor) {
  return [
    clamp(rgb[0] * factor, 0, 255),
    clamp(rgb[1] * factor, 0, 255),
    clamp(rgb[2] * factor, 0, 255),
  ];
}

/**
 * Deterministisches K-Means auf RGB-Samples (gewichtet).
 */
function clusterColors(samples, k = 4) {
  if (!samples.length) return [];
  const sorted = samples.slice().sort((a, b) => a.lum - b.lum);
  const centers = [];
  for (let i = 0; i < k; i++) {
    const idx = Math.min(sorted.length - 1, Math.floor(((i + 0.5) / k) * sorted.length));
    const s = sorted[idx];
    centers.push([s.r, s.g, s.b]);
  }

  const assign = new Int32Array(samples.length);
  for (let iter = 0; iter < 12; iter++) {
    const sums = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let best = 0, bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = s.r - centers[c][0];
        const dg = s.g - centers[c][1];
        const db = s.b - centers[c][2];
        const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
        if (d < bestD) { bestD = d; best = c; }
      }
      assign[i] = best;
      const w = s.w;
      sums[best][0] += s.r * w;
      sums[best][1] += s.g * w;
      sums[best][2] += s.b * w;
      sums[best][3] += w;
    }
    for (let c = 0; c < k; c++) {
      if (sums[c][3] > 0) {
        centers[c][0] = sums[c][0] / sums[c][3];
        centers[c][1] = sums[c][1] / sums[c][3];
        centers[c][2] = sums[c][2] / sums[c][3];
      }
    }
  }

  const buckets = Array.from({ length: k }, (_, id) => ({
    id, center: centers[id], weight: 0, pixels: [], gradSum: 0,
  }));
  for (let i = 0; i < samples.length; i++) {
    const b = buckets[assign[i]];
    b.weight += samples[i].w;
    b.gradSum += samples[i].grad * samples[i].w;
    b.pixels.push(samples[i]);
  }
  return buckets.filter((b) => b.pixels.length > 0).sort((a, b) => b.weight - a.weight);
}

/**
 * Reine clientseitige Canvas-CV-Heuristik (ohne API-Key).
 * Liefert { values, hinweise, unsicher } im exakten Format für showAnalysis(res).
 */
export async function analyzePhotoLocal(imgSrc) {
  const img = await loadImage(imgSrc);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const targetW = Math.min(200, Math.max(40, natW));
  const targetH = Math.max(30, Math.min(240, Math.round(natH * (targetW / Math.max(1, natW)))));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const data = ctx.getImageData(0, 0, targetW, targetH).data;

  // Luminanz-Karte & lokale 3×3-Kontrast-/Gradientenkarte berechnen
  const nPix = targetW * targetH;
  const lum = new Float32Array(nPix);
  for (let i = 0; i < nPix; i++) {
    const p = i * 4;
    lum[i] = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
  }

  const grad = new Float32Array(nPix);
  const localStd = new Float32Array(nPix);
  for (let y = 1; y < targetH - 1; y++) {
    for (let x = 1; x < targetW - 1; x++) {
      const i = y * targetW + x;
      const gx = lum[i + 1] - lum[i - 1];
      const gy = lum[i + targetW] - lum[i - targetW];
      grad[i] = Math.hypot(gx, gy);

      let mean = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ro = (y + dy) * targetW + x;
        mean += lum[ro - 1] + lum[ro] + lum[ro + 1];
      }
      mean /= 9;
      let v2 = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ro = (y + dy) * targetW + x;
        const d0 = lum[ro - 1] - mean, d1 = lum[ro] - mean, d2 = lum[ro + 1] - mean;
        v2 += d0 * d0 + d1 * d1 + d2 * d2;
      }
      localStd[i] = Math.sqrt(v2 / 9);
    }
  }

  // Hintergrund-Prototypen aus den 4 Ecken & dem äußeren Rand schätzen
  const cornerSizeX = Math.max(4, Math.round(targetW * 0.1));
  const cornerSizeY = Math.max(4, Math.round(targetH * 0.1));
  const cornerRegions = [
    [0, cornerSizeX, 0, cornerSizeY],
    [targetW - cornerSizeX, targetW, 0, cornerSizeY],
    [0, cornerSizeX, targetH - cornerSizeY, targetH],
    [targetW - cornerSizeX, targetW, targetH - cornerSizeY, targetH],
  ];

  const bgProtos = [];
  const bgAll = [];
  for (const [x0, x1, y0, y1] of cornerRegions) {
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const p = (y * targetW + x) * 4;
        sr += data[p]; sg += data[p + 1]; sb += data[p + 2]; cnt++;
        bgAll.push([data[p], data[p + 1], data[p + 2]]);
      }
    }
    if (cnt > 0) bgProtos.push([sr / cnt, sg / cnt, sb / cnt]);
  }

  // Randstreuung bestimmen, um adaptive Maskenschwelle zu berechnen
  let bgSpreadSum = 0;
  for (const rgb of bgAll) {
    let md = Infinity;
    for (const proto of bgProtos) {
      const d = colorDist(rgb, proto);
      if (d < md) md = d;
    }
    bgSpreadSum += md;
  }
  const bgSpread = bgAll.length ? bgSpreadSum / bgAll.length : 12;
  const bgThresh = clamp(bgSpread * 2.1 + 22, 24, 72);

  // Zentralen Bereich abtasten & Hintergrund ausmaskieren
  const xMin = Math.round(targetW * 0.08), xMax = Math.round(targetW * 0.92);
  const yMin = Math.round(targetH * 0.08), yMax = Math.round(targetH * 0.92);
  const step = Math.max(1, Math.floor(Math.sqrt(((xMax - xMin) * (yMax - yMin)) / 4200)));

  const fgSamples = [];
  const centerFallback = [];
  let totalCenter = 0;

  for (let y = yMin; y < yMax; y += step) {
    const ny = (y / targetH - 0.5) * 2;
    for (let x = xMin; x < xMax; x += step) {
      const nx = (x / targetW - 0.5) * 2;
      totalCenter++;
      const idx = y * targetW + x;
      const p = idx * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];

      let minBgD = Infinity;
      for (const proto of bgProtos) {
        const d = colorDist([r, g, b], proto);
        if (d < minBgD) minBgD = d;
      }

      // Räumliche Gewichtung zugunsten der Bildmitte
      const w = Math.exp(-0.55 * (nx * nx + ny * ny));
      const sample = { x, y, r, g, b, lum: lum[idx], grad: grad[idx], std: localStd[idx], w };

      if (Math.abs(nx) < 0.55 && Math.abs(ny) < 0.55) centerFallback.push(sample);
      if (minBgD > bgThresh) fgSamples.push(sample);
    }
  }

  const samples = fgSamples.length >= totalCenter * 0.06 ? fgSamples : centerFallback;
  const clusters = clusterColors(samples, 4);
  if (!clusters.length) {
    return {
      values: {},
      hinweise: 'Auf dem Foto konnte kein eindeutiger Gürtelbereich isoliert werden. Bitte stelle die Farben manuell ein oder nutze die Gemini-Analyse.',
      unsicher: [],
    };
  }

  const totalW = clusters.reduce((acc, c) => acc + c.weight, 0);

  // Dominanten Leder-Cluster wählen (blendet extrem kleine/reine Glanz-Cluster aus, wenn ein größerer existiert)
  let leatherCluster = clusters[0];
  for (const c of clusters) {
    const hsv = rgbToHsv(c.center[0], c.center[1], c.center[2]);
    const isGlare = hsv.v > 0.92 && hsv.s < 0.08 && c.weight < totalW * 0.35;
    if (!isGlare) { leatherCluster = c; break; }
  }

  // Robuster Mittelwert im 25.–75. Luminanz-Perzentil (unempfindlich gegen Schatten & Glanzlichter)
  const lPix = leatherCluster.pixels.slice().sort((a, b) => a.lum - b.lum);
  const p15 = lPix[Math.floor(lPix.length * 0.15)].lum;
  const p50 = lPix[Math.floor(lPix.length * 0.5)].lum;
  const p85 = lPix[Math.floor(lPix.length * 0.85)].lum;
  const lo = Math.floor(lPix.length * 0.25);
  const hi = Math.max(lo + 1, Math.ceil(lPix.length * 0.75));
  let lr = 0, lg = 0, lb = 0, lcnt = 0;
  for (let i = lo; i < hi; i++) {
    lr += lPix[i].r; lg += lPix[i].g; lb += lPix[i].b; lcnt++;
  }
  const leatherRgb = [lr / lcnt, lg / lcnt, lb / lcnt];
  const leatherHex = rgbToHex(leatherRgb[0], leatherRgb[1], leatherRgb[2]);

  // Oberfläche / Material / Glanz schätzen
  let stdSum = 0, specCnt = 0;
  for (const s of lPix) {
    stdSum += s.std;
    if (s.lum > Math.max(p50 + 50, 195)) specCnt++;
  }
  // Auch helle Glanzpunkte aus allen Vordergrund-Samples in der Nähe der Leder-Helligkeit zählen
  let fgGlareCnt = 0;
  for (const s of samples) {
    const hsv = rgbToHsv(s.r, s.g, s.b);
    if (s.lum > Math.max(p50 + 62, 205) && hsv.s < 0.22 && s.grad > 12) fgGlareCnt++;
  }
  const avgStd = stdSum / Math.max(1, lPix.length);
  const lumSpread = p85 - p15;
  const specRatio = (specCnt + fgGlareCnt * 0.5) / Math.max(1, lPix.length);

  let material = 'glatt';
  let roughness = 0.42;
  let clearcoat = 0.12;
  let matLabel = 'Glattleder';

  if (specRatio > 0.055 && avgStd < 15) {
    material = 'lack';
    roughness = 0.09;
    clearcoat = 0.92;
    matLabel = 'Lackleder (glänzend)';
  } else if (specRatio < 0.008 && lumSpread < 30 && avgStd < 11.5) {
    material = 'wildleder';
    roughness = 0.93;
    clearcoat = 0;
    matLabel = 'Wildleder (matt)';
  } else if (avgStd >= 12.5) {
    material = 'vollnarben';
    roughness = 0.58;
    clearcoat = 0.05;
    matLabel = 'Vollnarbenleder (strukturiert)';
  } else {
    material = 'glatt';
    roughness = 0.4;
    clearcoat = 0.14;
    matLabel = 'Glattleder';
  }

  // Kantenfarbe (abgedunkelter Lederton) & Schlaufenfarbe
  const edgeRgb = darkenRgb(leatherRgb, p50 < 45 ? 0.65 : 0.48);
  const edgeHex = rgbToHex(edgeRgb[0], edgeRgb[1], edgeRgb[2]);

  // Metall-Finish (Schnalle) aus kontrastreichen / hellen Nicht-Leder-Regionen erkennen
  const metalCandidates = [];
  for (const s of samples) {
    const dLeather = colorDist([s.r, s.g, s.b], leatherRgb);
    if (dLeather < 26) continue;
    const hsv = rgbToHsv(s.r, s.g, s.b);
    const highContrast = s.grad > 14 || s.std > 11;
    const brightMetallic = hsv.v > 0.52 && (hsv.s < 0.22 || (hsv.h >= 12 && hsv.h <= 62 && hsv.s >= 0.18));
    const darkMetallic = hsv.v < 0.38 && hsv.s < 0.18 && highContrast && p50 > 55;
    if (highContrast && (brightMetallic || darkMetallic)) metalCandidates.push({ ...s, hsv });
  }

  let buckleFinish = null;
  let finishLabel = '';
  if (metalCandidates.length >= Math.max(12, samples.length * 0.015)) {
    let warmGold = 0, warmCopper = 0, coolBright = 0, coolDark = 0;
    let sumV = 0, sumS = 0, sumGrad = 0;
    for (const m of metalCandidates) {
      const { h, s, v } = m.hsv;
      sumV += v; sumS += s; sumGrad += m.grad;
      if (s >= 0.2 && h >= 28 && h <= 64) warmGold++;
      else if (s >= 0.22 && h >= 6 && h < 28) warmCopper++;
      else if (s < 0.2 && v >= 0.46) coolBright++;
      else if (s < 0.2 && v < 0.46) coolDark++;
    }
    const avgV = sumV / metalCandidates.length;
    const avgS = sumS / metalCandidates.length;
    const avgG = sumGrad / metalCandidates.length;
    const totalM = warmGold + warmCopper + coolBright + coolDark;

    if (totalM > 0) {
      if (warmGold >= coolBright && warmGold >= warmCopper && warmGold >= coolDark) {
        if (avgV > 0.66 && avgS > 0.34) { buckleFinish = 'gold'; finishLabel = 'Gold'; }
        else if (avgV < 0.45) { buckleFinish = 'antikmessing'; finishLabel = 'Antik-Messing'; }
        else { buckleFinish = 'messing'; finishLabel = 'Messing'; }
      } else if (warmCopper > warmGold && warmCopper >= coolBright && warmCopper >= coolDark) {
        if (avgV > 0.65) { buckleFinish = 'rosegold'; finishLabel = 'Roségold'; }
        else { buckleFinish = 'kupfer'; finishLabel = 'Kupfer'; }
      } else if (coolBright >= coolDark) {
        if (avgV > 0.78 && avgG > 24) { buckleFinish = 'chrom'; finishLabel = 'Chrom'; }
        else if (avgG < 20) { buckleFinish = 'gebuerstet'; finishLabel = 'Stahl gebürstet'; }
        else { buckleFinish = 'silber'; finishLabel = 'Silber'; }
      } else {
        if (avgV < 0.22) { buckleFinish = 'schwarzmatt'; finishLabel = 'Schwarz matt'; }
        else { buckleFinish = 'gunmetal'; finishLabel = 'Gunmetal'; }
      }
    }
  }

  // Optionale Kontrast-/Nahtfarbe aus deutlichem Sekundär-Cluster (nur wenn kein gedrucktes Muster dominiert)
  const feat = detectBeltFeatures(img);
  let effLeatherRgb = leatherRgb;
  if (feat && feat.leatherRgb) {
    // Histogramm-Peak des Riemens schützt vor Verfälschung durch großflächige Drucke (z. B. grauer Druck auf schwarzem Leder)
    effLeatherRgb = feat.leatherRgb;
  }
  const effLeatherHex = rgbToHex(effLeatherRgb[0], effLeatherRgb[1], effLeatherRgb[2]);
  const effEdgeRgb = darkenRgb(effLeatherRgb, lumaRgb(effLeatherRgb) < 45 ? 0.65 : 0.48);
  const effEdgeHex = rgbToHex(effEdgeRgb[0], effEdgeRgb[1], effEdgeRgb[2]);

  let stitchHex = null;
  if (!feat?.hasPattern) {
    for (const c of clusters) {
      if (c === leatherCluster) continue;
      const share = c.weight / totalW;
      if (share < 0.025 || share > 0.28) continue;
      const dist = colorDist(c.center, effLeatherRgb);
      if (dist < 42) continue;
      const hsv = rgbToHsv(c.center[0], c.center[1], c.center[2]);
      const avgG = c.gradSum / Math.max(c.weight, 1e-6);
      if (hsv.v > 0.88 && hsv.s < 0.1 && avgG > 25) continue;
      stitchHex = rgbToHex(c.center[0], c.center[1], c.center[2]);
      break;
    }
  } else {
    // Bei gemustertem Leder Nahtfarbe standardmäßig dezent am Leder ausrichten statt Druckfarbe als Naht zu deuten
    stitchHex = effEdgeHex;
  }

  // 3D-Schnallen-Kontur automatisch aus erkanntem Schnallen-Bereich extrahieren
  let extractedBuckle = null;
  if (feat && feat.buckleBox) {
    try {
      const contoursData = extractBuckleContours(img, feat.buckleBox, {
        bgRgb: feat.bgRgb,
        strapRgb: effLeatherRgb,
        removeStrap: true,
        keepHoles: true,
        smooth: 2,
        threshold: 52,
        depthMm: 5.5,
      });
      if (contoursData && contoursData.shapes.length) {
        extractedBuckle = { contoursData, previewDataUrl: contoursData.previewDataUrl, box: feat.buckleBox };
      }
    } catch (e) { console.warn('Auto-Buckle extraction failed', e); }
  }

  let extractedPattern = null;
  if (feat && feat.hasPattern && feat.patternDataUrl) {
    extractedPattern = { dataUrl: feat.patternDataUrl, box: feat.patternBox, aspect: feat.patternAspect };
  }

  const values = {
    'leather.color': effLeatherHex,
    'leather.material': material,
    'leather.roughness': roughness,
    'leather.clearcoat': clearcoat,
    'edge.color': effEdgeHex,
    'keepers.color': effLeatherHex,
  };
  const unsicher = ['leather.material', 'leather.roughness', 'leather.clearcoat', 'edge.color'];

  if (buckleFinish) {
    values['buckle.finish'] = buckleFinish;
    unsicher.push('buckle.finish');
  }
  if (stitchHex) {
    values['stitch.color'] = stitchHex;
    unsicher.push('stitch.color');
  }

  const parts = [
    `Lederfarbe ${effLeatherHex.toUpperCase()}`,
    `Oberfläche ${matLabel}`,
  ];
  if (finishLabel) parts.push(`Metallton ${finishLabel}`);
  if (extractedBuckle) parts.push('3D-Schnallenkontur extrahiert');
  if (extractedPattern) parts.push('Lederdruck/Muster extrahiert');

  const hinweise =
    `Foto-Analyse erkannt: ${parts.join(', ')}. ` +
    `Schnallen-Kontur und Lederdruck lassen sich danach jederzeit per Klick im Foto-/Eigenschaften-Menü feinjustieren.`;

  return { values, hinweise, unsicher, extractedBuckle, extractedPattern, detected: feat };
}

function lumaRgb(rgb) {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

async function blobToBase64(blobOrDataUrl) {
  if (typeof blobOrDataUrl === 'string') {
    const m = blobOrDataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (m) return { mimeType: m[1], data: m[2] };
    const r = await fetch(blobOrDataUrl);
    blobOrDataUrl = await r.blob();
  }
  const mimeType = blobOrDataUrl.type || 'image/jpeg';
  const buf = await blobOrDataUrl.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return { mimeType, data: btoa(bin) };
}

function parseJsonResponse(rawText) {
  let txt = String(rawText || '').trim();
  txt = txt.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(txt);
  } catch {
    const first = txt.indexOf('{');
    const last = txt.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(txt.slice(first, last + 1));
    }
    throw new Error('Die Gemini-Antwort enthielt kein gültiges JSON.');
  }
}

/**
 * Analysiert ein Gürtel-Foto über die Gemini-Vision-API (gemini-2.5-flash).
 * Gibt { values, hinweise, unsicher } im Format von showAnalysis(res) zurück.
 */
export async function analyzePhotoWithGemini(apiKey, blob, prompt, signal) {
  const key = String(apiKey || '').trim();
  if (!key) throw new Error('Bitte gib zuerst einen gültigen Gemini-API-Key ein.');

  const { mimeType, data } = await blobToBase64(blob);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`;

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [
            { inline_data: { mime_type: mimeType, data } },
            { text: String(prompt || '') },
          ],
        }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      err.code = 'cancelled';
      throw err;
    }
    throw new Error('Netzwerkfehler bei der Verbindung zur Gemini-API. Bitte Internetverbindung prüfen.');
  }

  if (!res.ok) {
    let detail = '';
    try {
      const errBody = await res.json();
      detail = errBody?.error?.message ? ` (${errBody.error.message})` : '';
    } catch {}
    if (res.status === 400) throw new Error('Ungültige Anfrage oder nicht unterstütztes Bildformat (HTTP 400).' + detail);
    if (res.status === 401 || res.status === 403) throw new Error('Der Gemini-API-Key ist ungültig oder hat keine Berechtigung (HTTP ' + res.status + ').');
    if (res.status === 429) throw new Error('Zu viele Anfragen oder API-Kontingent erreicht (HTTP 429). Bitte kurz warten und erneut versuchen.');
    throw new Error(`Gemini-API-Fehler (HTTP ${res.status})${detail}`);
  }

  const payload = await res.json();
  const parts = payload?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts) ? parts.map((p) => p?.text || '').join('').trim() : '';
  if (!text) {
    const reason = payload?.promptFeedback?.blockReason || payload?.candidates?.[0]?.finishReason;
    throw new Error(reason
      ? `Gemini hat keine Auswertung zurückgegeben (${reason}).`
      : 'Gemini hat eine leere Antwort zurückgegeben. Bitte erneut versuchen.');
  }

  let parsed;
  try {
    parsed = parseJsonResponse(text);
  } catch {
    throw new Error('Die Antwort von Gemini ließ sich nicht als JSON auswerten. Bitte erneut versuchen.');
  }

  return {
    values: parsed && typeof parsed.values === 'object' && parsed.values !== null ? parsed.values : {},
    hinweise: typeof parsed?.hinweise === 'string' ? parsed.hinweise : '',
    unsicher: Array.isArray(parsed?.unsicher) ? parsed.unsicher.map(String) : [],
  };
}
