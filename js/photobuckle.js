// Automatische Gürtel-/Schnallen-/Muster-Erkennung & Foto-zu-3D-Schnallen-Extraktor.
// Wandelt ein Foto einer Schnalle (inkl. innerer Durchbrüche) in saubere Vektor-Konturen
// für echte 3D-Extrusion (THREE.ExtrudeGeometry) um und extrahiert aufgedruckte Riemenmuster.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function rgbDist(a, b) {
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function loadImg(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => (img.naturalWidth > 0 ? res(img) : rej(new Error('empty')));
    img.onerror = () => rej(new Error('load'));
    img.src = src;
  });
}

// Hintergrundfarbe robust aus den 4 Ecken & Rändern schätzen
export function estimateBackgroundRgb(data, w, h) {
  const border = [];
  const step = Math.max(1, Math.floor(Math.min(w, h) / 40));
  for (let x = 0; x < w; x += step) {
    for (const y of [1, Math.min(h - 2, 4), Math.max(0, h - 2), Math.max(0, h - 5)]) {
      const i = (y * w + x) * 4;
      border.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  for (let y = 0; y < h; y += step) {
    for (const x of [1, Math.min(w - 2, 4), Math.max(0, w - 2), Math.max(0, w - 5)]) {
      const i = (y * w + x) * 4;
      border.push([data[i], data[i + 1], data[i + 2]]);
    }
  }
  if (!border.length) return [240, 240, 240];
  const rs = border.map((c) => c[0]).sort((a, b) => a - b);
  const gs = border.map((c) => c[1]).sort((a, b) => a - b);
  const bs = border.map((c) => c[2]).sort((a, b) => a - b);
  const mid = (rs.length / 2) | 0;
  return [rs[mid], gs[mid], bs[mid]];
}

/**
 * Erkennt automatisch:
 * - beltBox (Gürtel-Bereich im Foto, normalisiert 0..1)
 * - buckleBox (Schnallen-Bereich, normalisiert 0..1)
 * - patternBox & patternDataUrl (aufgedrucktes Muster auf dem Riemen, falls vorhanden)
 * - leatherRgb (reine Leder-Grundfarbe, getrennt von Aufdruck & Schnalle)
 * - bgRgb (Hintergrundfarbe)
 */
export function detectBeltFeatures(img) {
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  const scale = Math.min(1, 320 / Math.max(nw, nh));
  const w = Math.max(48, Math.round(nw * scale));
  const h = Math.max(48, Math.round(nh * scale));

  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const bgRgb = estimateBackgroundRgb(data, w, h);

  // Vordergrund-Maske (Gürtel vs. Hintergrund)
  const fg = new Uint8Array(w * h);
  let fgCount = 0;
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const d = rgbDist([data[o], data[o + 1], data[o + 2]], bgRgb);
    if (d > 26) { fg[i] = 1; fgCount++; }
  }
  if (fgCount < w * h * 0.015) {
    return { bgRgb, beltBox: null, buckleBox: null, patternBox: null, hasPattern: false, patternDataUrl: null, leatherRgb: null };
  }

  // Zeilen- & Spaltenprojektion zur Gürtel-Bounding-Box (schließt weiche Bodenschatten aus)
  const rowCounts = new Int32Array(h);
  const colCounts = new Int32Array(w);
  for (let y = 0; y < h; y++) {
    let rc = 0;
    for (let x = 0; x < w; x++) {
      if (fg[y * w + x]) { rc++; colCounts[x]++; }
    }
    rowCounts[y] = rc;
  }

  const maxRow = Math.max(...rowCounts);
  const maxCol = Math.max(...colCounts);
  const rowThresh = Math.max(6, maxRow * 0.16);
  const colThresh = Math.max(4, maxCol * 0.14);

  let y0 = 0, y1 = h - 1, x0 = 0, x1 = w - 1;
  while (y0 < h - 1 && rowCounts[y0] < rowThresh) y0++;
  while (y1 > y0 && rowCounts[y1] < rowThresh) y1--;
  while (x0 < w - 1 && colCounts[x0] < colThresh) x0++;
  while (x1 > x0 && colCounts[x1] < colThresh) x1--;

  const bw = Math.max(10, x1 - x0 + 1);
  const bh = Math.max(8, y1 - y0 + 1);
  const horizontal = bw >= bh * 1.25;

  // Typische Riemenhöhe (Median der Spaltenhöhen im Gürtelbereich)
  const colHeights = [];
  const colY0 = new Int32Array(w);
  const colY1 = new Int32Array(w);
  for (let x = x0; x <= x1; x++) {
    let cy0 = -1, cy1 = -1;
    for (let y = Math.max(0, y0 - 8); y <= Math.min(h - 1, y1 + 8); y++) {
      if (fg[y * w + x]) { if (cy0 < 0) cy0 = y; cy1 = y; }
    }
    colY0[x] = cy0; colY1[x] = cy1;
    if (cy0 >= 0) colHeights.push(cy1 - cy0 + 1);
  }
  colHeights.sort((a, b) => a - b);
  const strapH = colHeights.length ? colHeights[(colHeights.length * 0.45) | 0] : bh;

  // Zentrale Riemenzeilen (ohne eventuelle Schnallen-Überstände)
  const strapYMid = Math.round((y0 + y1) / 2);
  const sy0 = clamp(Math.round(strapYMid - strapH * 0.46), 0, h - 1);
  const sy1 = clamp(Math.round(strapYMid + strapH * 0.46), sy0 + 2, h - 1);

  // Dominante Leder-Grundfarbe im Riemen (Histogramm-Peak, damit helle Aufdrucke/Schnallen die Grundfarbe nicht verfälschen!)
  const bins = new Map();
  for (let y = sy0; y <= sy1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = y * w + x;
      if (!fg[idx]) continue;
      const o = idx * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      let entry = bins.get(key);
      if (!entry) { entry = { cnt: 0, r: 0, g: 0, b: 0 }; bins.set(key, entry); }
      entry.cnt++; entry.r += r; entry.g += g; entry.b += b;
    }
  }
  let bestBin = null;
  for (const e of bins.values()) {
    if (!bestBin || e.cnt > bestBin.cnt) bestBin = e;
  }
  const leatherRgb = bestBin
    ? [bestBin.r / bestBin.cnt, bestBin.g / bestBin.cnt, bestBin.b / bestBin.cnt]
    : [30, 30, 32];

  // Schnallen-Spalten-Score: Überstand über Riemenhöhe + Metall-/Kontrastdichte
  let buckleBox = null;
  if (horizontal && bw > strapH * 2.2) {
    const colScore = new Float32Array(w);
    const bgLum = luma(bgRgb[0], bgRgb[1], bgRgb[2]);
    const leatherLum = luma(leatherRgb[0], leatherRgb[1], leatherRgb[2]);

    for (let x = x0 + 2; x <= x1 - 2; x++) {
      const ch = colY0[x] >= 0 ? (colY1[x] - colY0[x] + 1) : 0;
      const heightBoost = Math.max(0, (ch - strapH) / Math.max(4, strapH)) * 4.2;
      let metalPix = 0, edgeSum = 0, totalPix = 0;
      const topY = colY0[x] >= 0 ? colY0[x] : sy0;
      const botY = colY1[x] >= 0 ? colY1[x] : sy1;
      for (let y = topY; y <= botY; y++) {
        const o = (y * w + x) * 4;
        const r = data[o], g = data[o + 1], b = data[o + 2];
        const l = luma(r, g, b);
        const dL = rgbDist([r, g, b], leatherRgb);
        const dBg = rgbDist([r, g, b], bgRgb);
        // Gradient
        const ol = (y * w + Math.max(0, x - 1)) * 4;
        const or2 = (y * w + Math.min(w - 1, x + 1)) * 4;
        const grad = Math.abs(luma(data[or2], data[or2 + 1], data[or2 + 2]) - luma(data[ol], data[ol + 1], data[ol + 2]));
        edgeSum += grad;
        if (dBg > 18 && dL > 42 && (grad > 16 || Math.abs(l - leatherLum) > 65 || Math.abs(l - bgLum) < 80)) {
          metalPix++;
        }
        totalPix++;
      }
      const metalRatio = totalPix ? metalPix / totalPix : 0;
      const meanGrad = totalPix ? edgeSum / totalPix : 0;
      colScore[x] = heightBoost + metalRatio * 2.2 + Math.min(1.5, meanGrad / 28);
    }

    // Gleitendes Fenster (Breite ≈ 1.15 × Riemenhöhe) für den stärksten Schnallen-Peak
    const winR = Math.max(4, Math.round(strapH * 0.58));
    let bestX = -1, bestVal = 0;
    for (let x = x0 + winR; x <= x1 - winR; x++) {
      let s = 0;
      for (let k = -winR; k <= winR; k++) s += colScore[x + k];
      const avg = s / (2 * winR + 1);
      if (avg > bestVal) { bestVal = avg; bestX = x; }
    }

    if (bestX >= 0 && bestVal > 0.65) {
      // Ausdehnung um den Peak bestimmen
      const peakThresh = bestVal * 0.42;
      let bx0 = bestX, bx1 = bestX;
      while (bx0 > x0 && colScore[bx0 - 1] > peakThresh) bx0--;
      while (bx1 < x1 && colScore[bx1 + 1] > peakThresh) bx1++;
      // Mindest- und Höchstbreite sinnvoll begrenzen
      const minBW = Math.round(strapH * 0.85);
      const maxBW = Math.round(strapH * 2.2);
      let curW = bx1 - bx0 + 1;
      if (curW < minBW) {
        const pad = Math.ceil((minBW - curW) / 2);
        bx0 = Math.max(x0, bx0 - pad);
        bx1 = Math.min(x1, bx1 + pad);
      } else if (curW > maxBW) {
        bx0 = Math.max(x0, bestX - Math.floor(maxBW / 2));
        bx1 = Math.min(x1, bestX + Math.ceil(maxBW / 2));
      }
      let by0 = sy0, by1 = sy1;
      for (let x = bx0; x <= bx1; x++) {
        if (colY0[x] >= 0) { by0 = Math.min(by0, colY0[x]); by1 = Math.max(by1, colY1[x]); }
      }
      const padX = Math.max(2, Math.round((bx1 - bx0) * 0.08));
      const padY = Math.max(2, Math.round((by1 - by0) * 0.08));
      buckleBox = {
        x: clamp((bx0 - padX) / w, 0, 1),
        y: clamp((by0 - padY) / h, 0, 1),
        w: clamp((bx1 - bx0 + 1 + 2 * padX) / w, 0.04, 0.6),
        h: clamp((by1 - by0 + 1 + 2 * padY) / h, 0.04, 0.6),
      };
    }
  }

  const beltBox = { x: x0 / w, y: sy0 / h, w: bw / w, h: (sy1 - sy0 + 1) / h };

  // Saubersten Riemen-Abschnitt außerhalb der Schnalle (und Schlaufe) für Muster-/Druck-Erkennung wählen
  let patternBox = null;
  let hasPattern = false;
  let patternDataUrl = null;
  let patternAspect = 2;

  if (horizontal) {
    const candidates = [];
    const margin = Math.max(6, Math.round(strapH * 0.65));
    if (buckleBox) {
      const bpx0 = Math.round(buckleBox.x * w);
      const bpx1 = Math.round((buckleBox.x + buckleBox.w) * w);
      if (bpx0 - x0 > strapH * 1.4) candidates.push([x0 + 4, bpx0 - margin]);
      if (x1 - bpx1 > strapH * 1.4) candidates.push([bpx1 + margin, x1 - 4]);
    } else {
      candidates.push([x0 + 6, x1 - 6]);
    }

    // Längstes schnallenfreies Stück wählen (für maximale Muster-Periode)
    candidates.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
    if (candidates.length && candidates[0][1] - candidates[0][0] > strapH * 1.1) {
      const [px0, px1] = candidates[0];
      // Prüfen, ob deutlicher Aufdruck / Muster vorhanden ist
      let contrastPix = 0, totalPix = 0;
      const trimY = Math.max(1, Math.round((sy1 - sy0) * 0.08));
      for (let y = sy0 + trimY; y <= sy1 - trimY; y++) {
        for (let x = px0; x <= px1; x++) {
          const o = (y * w + x) * 4;
          const d = rgbDist([data[o], data[o + 1], data[o + 2]], leatherRgb);
          if (d > 34) contrastPix++;
          totalPix++;
        }
      }
      const printRatio = totalPix ? contrastPix / totalPix : 0;

      // Ausschnitt oben/unten sauber einrücken (11 %), damit kein Hintergrund oder Bodenschatten am Rand klebt
      const py0 = sy0 + Math.max(2, Math.round((sy1 - sy0) * 0.11));
      const py1 = sy1 - Math.max(2, Math.round((sy1 - sy0) * 0.11));
      patternBox = {
        x: clamp(px0 / w, 0, 1),
        y: clamp(py0 / h, 0, 1),
        w: clamp((px1 - px0) / w, 0.05, 0.9),
        h: clamp((py1 - py0) / h, 0.03, 0.5),
      };

      if (printRatio >= 0.045 && printRatio <= 0.75) {
        hasPattern = true;
        // Hochauflösenden, sauberen Riemen-Streifen aus dem Originalbild ausschneiden
        const sx = Math.round(patternBox.x * nw);
        const sy = Math.round(patternBox.y * nh);
        const sw = Math.max(16, Math.round(patternBox.w * nw));
        const sh = Math.max(16, Math.round(patternBox.h * nh));
        const outH = clamp(sh, 128, 320);
        const outW = clamp(Math.round(outH * (sw / sh)), 128, 1024);
        patternAspect = outW / outH;

        const pc = document.createElement('canvas');
        pc.width = outW; pc.height = outH;
        const pctx = pc.getContext('2d');
        pctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

        // Sanfter horizontaler Nahtlos-Übergang an den linken/rechten Kanten (10 % Rand)
        const id = pctx.getImageData(0, 0, outW, outH);
        const d = id.data;
        const blendW = Math.max(4, Math.round(outW * 0.08));
        const copy = new Uint8ClampedArray(d);
        for (let y = 0; y < outH; y++) {
          for (let x = 0; x < blendW; x++) {
            const t = 0.5 * (1 - Math.cos(Math.PI * (x / blendW))); // 0 am Rand → 1 innen
            const iL = (y * outW + x) * 4;
            const iR = (y * outW + (outW - blendW + x)) * 4;
            for (let c = 0; c < 3; c++) {
              const v = Math.round(copy[iL + c] * t + copy[iR + c] * (1 - t));
              d[iL + c] = v;
              d[iR + c] = Math.round(copy[iR + c] * t + copy[iL + c] * (1 - t));
            }
          }
        }
        pctx.putImageData(id, 0, 0);
        patternDataUrl = pc.toDataURL('image/jpeg', 0.92);
      }
    }
  }

  return { bgRgb, leatherRgb, beltBox, buckleBox, patternBox, hasPattern, patternDataUrl, patternAspect };
}

// =========================================================================
// 2D-zu-3D Schnallen-Kontur-Extraktion (Marching Squares + Loch-Hierarchie)
// =========================================================================

function traceContours(mask, w, h) {
  // 1px 0-Rand um die Maske, damit jede Kontur garantiert geschlossen ist
  const pw = w + 2, ph = h + 2;
  const pad = new Uint8Array(pw * ph);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      pad[(y + 1) * pw + (x + 1)] = mask[y * w + x] ? 1 : 0;
    }
  }

  // Gerichtete Kanten entlang der Zellgrenzen (Boundary-Edge-Tracing für exakte, überlappungsfreie Polygone)
  const edges = new Map();
  const addEdge = (x0, y0, x1, y1) => {
    const k = (x0 << 12) | y0;
    let arr = edges.get(k);
    if (!arr) { arr = []; edges.set(k, arr); }
    arr.push([x1, y1]);
  };

  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      if (!pad[y * pw + x]) continue;
      // Oben frei → Kante links→rechts
      if (y === 0 || !pad[(y - 1) * pw + x]) addEdge(x, y, x + 1, y);
      // Rechts frei → Kante oben→unten
      if (x === pw - 1 || !pad[y * pw + (x + 1)]) addEdge(x + 1, y, x + 1, y + 1);
      // Unten frei → Kante rechts→links
      if (y === ph - 1 || !pad[(y + 1) * pw + x]) addEdge(x + 1, y + 1, x, y + 1);
      // Links frei → Kante unten→oben
      if (x === 0 || !pad[y * pw + (x - 1)]) addEdge(x, y + 1, x, y);
    }
  }

  const loops = [];
  for (const [startKey, list] of edges) {
    while (list.length) {
      const sx = startKey >> 12, sy = startKey & 0xfff;
      const next = list.pop();
      const pts = [[sx - 1, sy - 1]];
      let cx = next[0], cy = next[1];
      let guard = 0;
      while ((cx !== sx || cy !== sy) && guard++ < pw * ph * 4) {
        pts.push([cx - 1, cy - 1]);
        const k = (cx << 12) | cy;
        const arr = edges.get(k);
        if (!arr || !arr.length) break;
        // Bei Sattelpunkten (2 ausgehende Kanten) möglichst geradeaus/rechts abbiegen
        const n = arr.pop();
        cx = n[0]; cy = n[1];
      }
      if (pts.length >= 4) loops.push(pts);
    }
  }
  return loops;
}

function signedArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  }
  return a * 0.5;
}

function pointInPoly(pt, poly) {
  let inside = false;
  const x = pt[0], y = pt[1];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

function simplifyDP(pts, eps) {
  if (pts.length <= 4) return pts;
  const eps2 = eps * eps;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1; keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = pts[a][0], ay = pts[a][1];
    const bx = pts[b][0], by = pts[b][1];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxD2 = -1, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax, py = pts[i][1] - ay;
      let d2;
      if (len2 < 1e-9) d2 = px * px + py * py;
      else {
        const t = clamp((px * dx + py * dy) / len2, 0, 1);
        const ex = px - t * dx, ey = py - t * dy;
        d2 = ex * ex + ey * ey;
      }
      if (d2 > maxD2) { maxD2 = d2; idx = i; }
    }
    if (maxD2 > eps2 && idx > a && idx < b) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  const out = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
  return out;
}

function smoothClosedChaikin(pts, passes = 2) {
  let cur = pts;
  for (let p = 0; p < passes; p++) {
    if (cur.length < 3) break;
    const next = [];
    const n = cur.length;
    for (let i = 0; i < n; i++) {
      const a = cur[i], b = cur[(i + 1) % n];
      next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
      next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    cur = next;
  }
  return cur;
}

/**
 * Extrahiert aus einem Bildausschnitt der Schnalle eine saubere Vordergrund-Maske,
 * äußere Vektor-Konturen + innere Loch-Konturen sowie ein transparentes Vorschaubild.
 */
export function extractBuckleContours(img, box, opts = {}) {
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  const sx = Math.round(clamp(box.x, 0, 0.98) * nw);
  const sy = Math.round(clamp(box.y, 0, 0.98) * nh);
  const sw = Math.max(12, Math.round(clamp(box.w, 0.02, 1 - box.x) * nw));
  const sh = Math.max(12, Math.round(clamp(box.h, 0.02, 1 - box.y) * nh));

  const maxDim = 200;
  const sc = maxDim / Math.max(sw, sh);
  const w = Math.max(24, Math.round(sw * sc));
  const h = Math.max(24, Math.round(sh * sc));

  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const bgRgb = opts.bgRgb || estimateBackgroundRgb(data, w, h);
  const strapRgb = opts.strapRgb || null;
  const removeStrap = opts.removeStrap !== false && !!strapRgb;
  const invert = !!opts.invert;
  const keepHoles = opts.keepHoles !== false;
  const smoothPasses = opts.smooth ?? 2;
  const depthMm = opts.depthMm ?? 5.5;

  // Hintergrund-Luminanz & Riemen-Luminanz bestimmen
  const bgLum = luma(bgRgb[0], bgRgb[1], bgRgb[2]);
  const strapLum = strapRgb ? luma(strapRgb[0], strapRgb[1], strapRgb[2]) : 35;

  // Schwellwert (0..100, Standard 52)
  const thresh = clamp(opts.threshold ?? 52, 5, 95);
  const bgTol = 22 + (100 - thresh) * 0.48;
  const strapTol = 26 + thresh * 0.85;

  const raw = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = i * 4;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      const l = luma(r, g, b);
      const dBg = rgbDist([r, g, b], bgRgb);
      // Lokaler Kontrast (Gradient) hilft, weiche graue Bodenschatten von scharfem Metall zu trennen
      const ol = (y * w + Math.max(0, x - 1)) * 4;
      const or2 = (y * w + Math.min(w - 1, x + 1)) * 4;
      const ot = (Math.max(0, y - 1) * w + x) * 4;
      const ob = (Math.min(h - 1, y + 1) * w + x) * 4;
      const grad = Math.abs(luma(data[or2], data[or2 + 1], data[or2 + 2]) - luma(data[ol], data[ol + 1], data[ol + 2]))
                 + Math.abs(luma(data[ob], data[ob + 1], data[ob + 2]) - luma(data[ot], data[ot + 1], data[ot + 2]));
      const neutralGrey = Math.abs(r - g) < 10 && Math.abs(g - b) < 10;
      const isSoftShadow = bgLum > 170 && neutralGrey && dBg < 68 && l > bgLum - 56 && grad < 18;
      let isMetal;
      if (isSoftShadow) {
        isMetal = false;
      } else if (removeStrap) {
        const dStrap = rgbDist([r, g, b], strapRgb);
        // Pixel ist Metall-Schnalle, wenn es sich deutlich vom Leder UND vom Hintergrund abhebt
        if (strapLum < 95 && bgLum > 165) {
          isMetal = dBg > bgTol && (dStrap > strapTol || l > strapLum + (thresh * 1.12));
        } else if (strapLum > 150) {
          isMetal = dBg > bgTol && dStrap > strapTol * 0.78;
        } else {
          isMetal = dBg > bgTol && dStrap > strapTol * 0.88;
        }
      } else {
        isMetal = dBg > bgTol;
      }
      if (invert) isMetal = !isMetal && dBg > 20 && !isSoftShadow;
      raw[i] = isMetal ? 1 : 0;
    }
  }

  // Sanftes 3×3-Closing + Rauschfilter (erhält dünne Stege, schließt 1px-Lücken)
  const tmp = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) n += raw[(y + dy) * w + (x + dx)];
      }
      tmp[y * w + x] = n >= 4 ? 1 : 0;
    }
  }
  const mask = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) n += tmp[(y + dy) * w + (x + dx)];
      }
      mask[y * w + x] = n >= 5 ? 1 : 0;
    }
  }

  // Konturen tracen, vereinfachen & glätten
  const rawLoops = traceContours(mask, w, h);
  const minArea = Math.max(18, w * h * 0.0012);
  const polys = [];
  for (const loop of rawLoops) {
    const area = Math.abs(signedArea(loop));
    if (area < minArea) continue;
    let pts = simplifyDP(loop, 0.9);
    if (smoothPasses > 0) pts = smoothClosedChaikin(pts, smoothPasses);
    pts = simplifyDP(pts, 0.45);
    if (pts.length >= 3) polys.push({ pts, area: Math.abs(signedArea(pts)) });
  }

  // Nach Fläche absteigend sortieren & Verschachtelungstiefe (Außenkontur vs. Loch) bestimmen
  polys.sort((a, b) => b.area - a.area);
  const shapes = [];
  const depthOf = new Int32Array(polys.length);
  const parentOf = new Int32Array(polys.length).fill(-1);

  for (let i = 0; i < polys.length; i++) {
    const testPt = polys[i].pts[0];
    let depth = 0, parent = -1;
    for (let j = 0; j < i; j++) {
      if (pointInPoly(testPt, polys[j].pts)) {
        depth++;
        parent = j;
      }
    }
    depthOf[i] = depth;
    parentOf[i] = parent;
  }

  const shapeByPolyIdx = new Map();
  for (let i = 0; i < polys.length; i++) {
    if (depthOf[i] % 2 === 0) {
      const shObj = { outer: polys[i].pts, holes: [] };
      shapes.push(shObj);
      shapeByPolyIdx.set(i, shObj);
    } else if (keepHoles && parentOf[i] >= 0) {
      const parentShape = shapeByPolyIdx.get(parentOf[i]);
      if (parentShape) parentShape.holes.push(polys[i].pts);
    }
  }

  // Live-Vorschaubild der extrahierten 3D-Silhouette rendern
  const prev = document.createElement('canvas');
  prev.width = w; prev.height = h;
  const pctx = prev.getContext('2d');
  // Schachbrett für Transparenz
  const cs = 10;
  for (let y = 0; y < h; y += cs) {
    for (let x = 0; x < w; x += cs) {
      pctx.fillStyle = ((x / cs + y / cs) & 1) ? '#2a2d34' : '#202228';
      pctx.fillRect(x, y, cs, cs);
    }
  }
  const grad = pctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#f4f6fa');
  grad.addColorStop(0.5, '#c4cad4');
  grad.addColorStop(1, '#7e8694');
  pctx.fillStyle = grad;
  pctx.strokeStyle = '#ffffff';
  pctx.lineWidth = 1.2;
  for (const s of shapes) {
    pctx.beginPath();
    s.outer.forEach(([x, y], i) => (i ? pctx.lineTo(x, y) : pctx.moveTo(x, y)));
    pctx.closePath();
    for (const hole of s.holes) {
      hole.forEach(([x, y], i) => (i ? pctx.lineTo(x, y) : pctx.moveTo(x, y)));
      pctx.closePath();
    }
    pctx.fill('evenodd');
    pctx.stroke();
  }

  return {
    shapes,
    width: w,
    height: h,
    depthMm,
    bevelMm: clamp(depthMm * 0.16, 0.35, 1.4),
    previewDataUrl: prev.toDataURL('image/png'),
  };
}

/**
 * Interaktiver Dialog zum Freistellen & Extrudieren einer 3D-Schnalle aus einem Foto.
 */
export function openPhotoBuckleDialog({ imgSrc, initialBox, strapRgb, bgRgb, openModal, closeModal, onApply, toast }) {
  if (!imgSrc) { toast?.('Kein Referenzfoto vorhanden.'); return; }

  loadImg(imgSrc).then((img) => {
    const detected = !initialBox || !strapRgb ? detectBeltFeatures(img) : null;
    const box = initialBox
      ? { ...initialBox }
      : (detected?.buckleBox ? { ...detected.buckleBox } : { x: 0.36, y: 0.32, w: 0.28, h: 0.36 });
    const effStrap = strapRgb || detected?.leatherRgb || null;
    const effBg = bgRgb || detected?.bgRgb || null;

    let threshold = 46;
    let removeStrap = !!effStrap;
    let keepHoles = true;
    let invert = false;
    let smooth = 2;
    let depthMm = 5.5;
    let lastResult = null;

    const body = document.createElement('div');
    body.className = 'ptex-grid';
    body.innerHTML = `
      <div class="ptex-stage" style="min-height:280px">
        <canvas id="pbStage" style="display:block;width:100%;height:auto"></canvas>
        <div style="padding:6px 10px;font-size:11px;color:var(--mute);display:flex;justify-content:space-between;align-items:center;border-top:1px solid var(--line)">
          <span>Rahmen eng um die Schnalle ziehen</span>
          <button type="button" class="btn" id="pbReset" style="height:24px;font-size:11px;padding:0 8px">Auto-Rahmen</button>
        </div>
      </div>
      <div class="ptex-side">
        <div>
          <div style="font-size:11.5px;color:var(--mute);margin-bottom:4px">Extrahierte 3D-Kontur &amp; Durchbrüche</div>
          <img id="pbPrev" alt="Schnallen-Vorschau" style="width:100%;max-height:170px;object-fit:contain;border-radius:6px;border:1px solid var(--line);background:#202228;display:block">
          <div id="pbStat" style="font-size:11px;color:var(--mute);margin-top:4px"></div>
        </div>
        <div class="field-row" style="margin:0"><label>Schwellwert / Freistellung (<b id="pbThV">46</b>)</label><input id="pbTh" type="range" min="8" max="92" value="46"></div>
        <div class="field-row" style="margin:0"><label>3D-Tiefe / Stärke (<b id="pbDepV">5,5</b> mm)</label><input id="pbDep" type="range" min="2" max="12" step="0.5" value="5.5"></div>
        <div class="field-row" style="margin:0"><label>Kontur-Glättung (<b id="pbSmV">2</b>)</label><input id="pbSm" type="range" min="0" max="3" step="1" value="2"></div>
        <label class="ptex-chk"><input type="checkbox" id="pbRmStrap" ${removeStrap ? 'checked' : ''}><span>Riemen-Leder aus Durchbrüchen entfernen</span></label>
        <label class="ptex-chk"><input type="checkbox" id="pbHoles" checked><span>Innenlöcher / Öffnungen ausschneiden</span></label>
        <label class="ptex-chk"><input type="checkbox" id="pbInv"><span>Invertieren (für dunkle Schnalle auf hellem Leder)</span></label>
      </div>`;

    const stage = body.querySelector('#pbStage');
    const sctx = stage.getContext('2d');
    const prevImg = body.querySelector('#pbPrev');
    const statEl = body.querySelector('#pbStat');

    let cw = 480, ch = 360;
    const drawStage = () => {
      const maxW = Math.max(280, Math.min(540, stage.parentElement?.clientWidth || 460));
      const ar = (img.naturalHeight || 1) / (img.naturalWidth || 1);
      cw = maxW;
      ch = Math.round(clamp(maxW * ar, 200, 420));
      if (stage.width !== cw || stage.height !== ch) { stage.width = cw; stage.height = ch; }
      sctx.clearRect(0, 0, cw, ch);
      sctx.drawImage(img, 0, 0, cw, ch);
      const rx = box.x * cw, ry = box.y * ch, rw = box.w * cw, rh = box.h * ch;
      // Abdunkelung außerhalb des Rahmens
      sctx.fillStyle = 'rgba(0,0,0,0.48)';
      sctx.fillRect(0, 0, cw, ry);
      sctx.fillRect(0, ry + rh, cw, ch - ry - rh);
      sctx.fillRect(0, ry, rx, rh);
      sctx.fillRect(rx + rw, ry, cw - rx - rw, rh);
      // Rahmen + 4 Griffe
      sctx.strokeStyle = '#3d8bff';
      sctx.lineWidth = 2;
      sctx.strokeRect(rx, ry, rw, rh);
      const corners = [[rx, ry], [rx + rw, ry], [rx + rw, ry + rh], [rx, ry + rh]];
      for (const [cx, cy] of corners) {
        sctx.fillStyle = '#ffffff';
        sctx.beginPath(); sctx.arc(cx, cy, 6, 0, Math.PI * 2); sctx.fill(); sctx.stroke();
      }
    };

    const updatePreview = () => {
      lastResult = extractBuckleContours(img, box, {
        bgRgb: effBg, strapRgb: effStrap, removeStrap, keepHoles, invert, smooth, threshold, depthMm,
      });
      prevImg.src = lastResult.previewDataUrl;
      const holesCnt = lastResult.shapes.reduce((a, s) => a + s.holes.length, 0);
      statEl.textContent = lastResult.shapes.length
        ? `${lastResult.shapes.length} 3D-Element(e) · ${holesCnt} Durchbruch/Löcher erkannt`
        : 'Keine Kontur erkannt – Schwellwert oder Rahmen anpassen.';
    };

    let drag = null;
    const ptOf = (e) => {
      const r = stage.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (cw / r.width), y: (e.clientY - r.top) * (ch / r.height) };
    };
    stage.addEventListener('pointerdown', (e) => {
      const p = ptOf(e);
      const rx = box.x * cw, ry = box.y * ch, rw = box.w * cw, rh = box.h * ch;
      const corners = [[rx, ry, 'tl'], [rx + rw, ry, 'tr'], [rx + rw, ry + rh, 'br'], [rx, ry + rh, 'bl']];
      for (const [cx, cy, mode] of corners) {
        if (Math.hypot(p.x - cx, p.y - cy) < 14) {
          drag = { mode, sx: p.x, sy: p.y, orig: { ...box } };
          stage.setPointerCapture(e.pointerId);
          return;
        }
      }
      if (p.x >= rx && p.x <= rx + rw && p.y >= ry && p.y <= ry + rh) {
        drag = { mode: 'move', sx: p.x, sy: p.y, orig: { ...box } };
        stage.setPointerCapture(e.pointerId);
      }
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = ptOf(e);
      const dx = (p.x - drag.sx) / cw, dy = (p.y - drag.sy) / ch;
      const o = drag.orig;
      if (drag.mode === 'move') {
        box.x = clamp(o.x + dx, 0, 1 - o.w);
        box.y = clamp(o.y + dy, 0, 1 - o.h);
      } else {
        let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
        if (drag.mode.includes('l')) x0 = clamp(o.x + dx, 0, x1 - 0.04);
        if (drag.mode.includes('r')) x1 = clamp(o.x + o.w + dx, x0 + 0.04, 1);
        if (drag.mode.includes('t')) y0 = clamp(o.y + dy, 0, y1 - 0.04);
        if (drag.mode.includes('b')) y1 = clamp(o.y + o.h + dy, y0 + 0.04, 1);
        box.x = x0; box.y = y0; box.w = x1 - x0; box.h = y1 - y0;
      }
      drawStage();
      updatePreview();
    });
    const endDrag = (e) => { if (!drag) return; try { stage.releasePointerCapture(e.pointerId); } catch {} drag = null; };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    body.querySelector('#pbReset').onclick = () => {
      const det = detectBeltFeatures(img);
      const b = det?.buckleBox || { x: 0.36, y: 0.32, w: 0.28, h: 0.36 };
      Object.assign(box, b);
      drawStage(); updatePreview();
    };
    body.querySelector('#pbTh').oninput = (e) => { threshold = +e.target.value; body.querySelector('#pbThV').textContent = threshold; updatePreview(); };
    body.querySelector('#pbDep').oninput = (e) => { depthMm = +e.target.value; body.querySelector('#pbDepV').textContent = String(depthMm).replace('.', ','); updatePreview(); };
    body.querySelector('#pbSm').oninput = (e) => { smooth = +e.target.value; body.querySelector('#pbSmV').textContent = smooth; updatePreview(); };
    body.querySelector('#pbRmStrap').onchange = (e) => { removeStrap = e.target.checked; updatePreview(); };
    body.querySelector('#pbHoles').onchange = (e) => { keepHoles = e.target.checked; updatePreview(); };
    body.querySelector('#pbInv').onchange = (e) => { invert = e.target.checked; updatePreview(); };

    openModal('3D-Schnalle aus Foto extrahieren', body, [
      ['Abbrechen'],
      ['Als 3D-Schnalle übernehmen', () => {
        if (!lastResult || !lastResult.shapes.length) {
          toast?.('Keine Schnallen-Kontur erkannt. Bitte Schwellwert anpassen.');
          return;
        }
        closeModal?.();
        onApply?.(lastResult);
      }, true],
    ], true);

    requestAnimationFrame(() => { drawStage(); updatePreview(); });
  }).catch(() => toast?.('Das Foto konnte nicht geladen werden.'));
}
