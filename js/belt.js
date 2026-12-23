// Parametrische 3D-Geometrie des Gürtels. Einheit: Millimeter.
// Der Riemen läuft entlang eines Pfads σ: Umschlag (0..F) → Bogen um den Steg → Riemen (s = σ − S0).
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- Eigene 3D-Modelle (Schnalle, Endkappe, Schlaufen, Ziernieten) ----------
// Konvention der Modelle: Y nach oben, Vorderseite zeigt nach +Z (glTF/Blender-Export).
export const modelState = { ref: null, obj: null };
export const modelSlots = {
  buckle: modelState,
  full: { ref: null, obj: null },
  strap: { ref: null, obj: null },
  tip: { ref: null, obj: null },
  keepers: { ref: null, obj: null },
  studs: { ref: null, obj: null },
};

const WIRE_MAT = new THREE.MeshBasicMaterial({ color: 0x8a9099, wireframe: true });

export function buildExtrudedBuckleFromContours(data) {
  if (!data || !Array.isArray(data.shapes) || !data.shapes.length) return null;
  const w = Math.max(1, data.width || 100);
  const h = Math.max(1, data.height || 100);
  // Auf eine realistische Referenzhöhe von ~44 mm normalisieren (fitCustomModel skaliert später exakt auf Riemenbreite)
  const sc = 44 / h;
  const cx = w / 2, cy = h / 2;
  const toXY = ([x, y]) => [(x - cx) * sc, -(y - cy) * sc];

  const threeShapes = [];
  for (const s of data.shapes) {
    if (!s.outer || s.outer.length < 3) continue;
    const sh = new THREE.Shape();
    s.outer.forEach((pt, i) => {
      const [x, y] = toXY(pt);
      if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
    });
    sh.closePath();
    if (Array.isArray(s.holes)) {
      for (const hole of s.holes) {
        if (!hole || hole.length < 3) continue;
        const hp = new THREE.Path();
        hole.forEach((pt, i) => {
          const [x, y] = toXY(pt);
          if (i === 0) hp.moveTo(x, y); else hp.lineTo(x, y);
        });
        hp.closePath();
        sh.holes.push(hp);
      }
    }
    threeShapes.push(sh);
  }
  if (!threeShapes.length) return null;

  const depth = Math.max(1.5, Math.min(14, +data.depthMm || 5.5));
  const bevel = Math.max(0.25, Math.min(depth * 0.25, +data.bevelMm || 0.85));
  const geo = new THREE.ExtrudeGeometry(threeShapes, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.72,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  geo.computeVertexNormals();
  geo.userData.__sharedModel = true;

  const mat = new THREE.MeshStandardMaterial({ color: '#e2e5ea', metalness: 1, roughness: 0.14 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const grp = new THREE.Group();
  grp.add(mesh);
  return grp;
}

export function fitCustomModel(srcObj, targetSize, opts = {}) {
  if (!srcObj) return null;
  const {
    rotX = 0,
    rotY = 0,
    rotZ = 0,
    scale = 1,
    mode = 'y',
    flipZ = false,
    matMode = 'finish',
    overrideMat = null,
  } = opts;
  const d2r = Math.PI / 180;
  const rot = new THREE.Group();
  rot.rotation.set((+rotX || 0) * d2r, (+rotY || 0) * d2r, (+rotZ || 0) * d2r, 'XYZ');
  rot.add(srcObj.clone(true));

  const wrap = new THREE.Group();
  if (flipZ) {
    const flip = new THREE.Group();
    flip.rotation.z = Math.PI; // Y nach oben → lokales −W im Schnallenrahmen
    flip.add(rot);
    wrap.add(flip);
  } else {
    wrap.add(rot);
  }
  wrap.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(wrap);
  if (box.isEmpty()) return null;
  const size = box.getSize(V());
  let ref = size.y;
  if (mode === 'maxXY') ref = Math.max(size.x, size.y);
  else if (mode === 'width') ref = size.y;
  else if (mode === 'x') ref = size.x;
  else if (mode === 'z') ref = size.z;
  else if (mode === 'max') ref = Math.max(size.x, size.y, size.z);

  const sMul = Number.isFinite(+scale) && +scale > 0 ? +scale : 1;
  const sc = (targetSize * sMul) / Math.max(0.001, ref);
  wrap.scale.setScalar(sc);
  wrap.updateMatrixWorld(true);

  const b2 = new THREE.Box3().setFromObject(wrap);
  const s2 = b2.getSize(V()), c2 = b2.getCenter(V());
  wrap.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (matMode === 'finish' && overrideMat) o.material = overrideMat;
    }
  });
  return { wrap, w: s2.x, h: s2.y, d: s2.z, c: c2, min: b2.min.clone(), max: b2.max.clone() };
}

export function fitModel(st, Hi, bar) {
  const b = st.buckle;
  if (!modelSlots.buckle.obj) return null;
  return fitCustomModel(modelSlots.buckle.obj, Hi + 2 * bar, {
    rotX: b.modelRotX,
    rotY: b.modelRotY,
    rotZ: b.modelRotZ,
    scale: b.modelScale ?? 1,
    mode: 'y',
    flipZ: true,
    matMode: 'original',
  });
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- Layout ----------
export function profileFn(st, W, L) {
  const h = W / 2, shape = st.strap.tipShape, tl = clamp(st.strap.tipLength, 2, L * 0.4);
  const rc = clamp(st.strap.cornerRadius, 0, h);
  const fn = (s) => {
    if (s <= 0) return [-h, h];
    switch (shape) {
      case 'rund': { const s0 = L - h; if (s <= s0) return [-h, h]; const x = Math.min(1, (s - s0) / h); const q = h * Math.sqrt(Math.max(0, 1 - x * x)); return [-q, q]; }
      case 'spitz': { const s0 = L - tl; if (s <= s0) return [-h, h]; const x = Math.min(1, (s - s0) / tl); const q = h * (1 - x); return [-q, q]; }
      case 'englisch': { const s0 = L - tl; if (s <= s0) return [-h, h]; const x = Math.min(1, (s - s0) / tl); const q = h * (1 - x * x); return [-q, q]; }
      case 'schraeg': { const s0 = L - tl; if (s <= s0) return [-h, h]; const x = Math.min(1, (s - s0) / tl); return [-h + 2 * h * x * 0.999, h]; }
      default: { if (rc <= 0.01) return [-h, h]; const s0 = L - rc; if (s <= s0) return [-h, h]; const dx = Math.min(rc, s - s0); const q = h - rc + Math.sqrt(Math.max(0, rc * rc - dx * dx)); return [-q, q]; }
    }
  };
  const tipLen = shape === 'rund' ? h : shape === 'gerade' ? rc : tl;
  return { fn, tipStart: L - tipLen };
}

export function computeLayout(st) {
  const t = st.strap.thickness, W = st.strap.width, h = W / 2, b = st.buckle;
  const bar = b.bar, dz = b.depth;
  const r = (Math.max(bar, Math.min(dz, bar * 1.4)) + t) / 2 + 0.25;
  const F = st.strap.flapLength, foldLen = Math.PI * r, S0 = F + foldLen;
  const sC = st.strap.size, L = sC + st.strap.tipBeyond, Ltot = S0 + L;
  const mode = st.scene.view;
  const { fn: prof, tipStart } = profileFn(st, W, L);
  const holeD = st.holes.diameter;
  const holes = [];
  const n = st.holes.count | 0;
  const rows = +st.holes.rows === 2 ? [-st.holes.rowGap / 2, st.holes.rowGap / 2] : [0];
  for (let k = 0; k < n; k++) {
    const s = sC + (k - (n - 1) / 2) * st.holes.spacing;
    if (s > F + 5 && s < tipStart - holeD) for (const w of rows) if (Math.abs(w) + holeD / 2 < h - 1) holes.push({ s, w });
  }
  // Schnallenmaße im lokalen System (x zeigt vom Riemen weg, z nach außen)
  const Li = b.length, Hi = W + 2 * b.clear, offTip = 1.15 * t, pr = b.prongThickness / 2;
  const type = b.type;
  const frameLike = type === 'rahmen' || type === 'doppeldorn' || type === 'ringe';
  let innerRight = bar / 2 + Li;
  if (b.form === 'kreis' && frameLike) innerRight = bar / 2 + Math.max(Li, Hi);
  const xFar = innerRight + bar / 2;
  let alpha = 0, xc = Li / 2 + bar / 2, plateX1 = 0;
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
    const m = fitModel(st, Hi, bar); const wm = m ? m.w : b.plateWidth;
    const ox = b.modelOffX || 0;
    plateX1 = wm * 0.75 + ox; xc = wm * 0.35 + ox;
  } else {
    plateX1 = b.plateWidth * 0.75; xc = b.plateWidth * 0.35;
  }
  const buckleExtent = frameLike || type === 'mittelsteg' ? xFar + bar : plateX1;
  // Getragen: Ellipse mit Umfang Pe
  const Pe = sC + xc;
  const k = 1.22, hh = ((k - 1) / (k + 1)) ** 2;
  const per = Math.PI * (k + 1) * (1 + (3 * hh) / (10 + Math.sqrt(4 - 3 * hh)));
  let eb = Pe / per, ea = eb * k;
  const rampEnd = Pe - buckleExtent - 4, rampStart = rampEnd - 34;
  const pitch = 2 * r + t + 2.5;
  const prongTypes = type === 'rahmen' || type === 'mittelsteg' || type === 'doppeldorn';
  const prongSlot = prongTypes && b.prong ? b.prongThickness + 1.2 : 0;
  return { t, W, h, r, F, foldLen, S0, L, Ltot, sC, mode, prof, tipStart, holes, holeD, bar, dz, Li, Hi, offTip, alpha, xc, xFar, innerRight,
    buckleExtent, Pe, ea, eb, rampStart, rampEnd, pitch, prongSlot, worn, type, frameLike, pr };
}

// ---------- Pfad ----------
export function makePath(lay) {
  const ds = 1, M = Math.ceil(lay.L / ds) + 2;
  const P = new Float64Array(M * 3);
  let Wv;
  if (lay.mode === 'flach') {
    Wv = V(0, 0, 1); const x0 = -(lay.L - lay.buckleExtent) / 2;
    for (let i = 0; i < M; i++) { P[i * 3] = x0 + i * ds; P[i * 3 + 1] = 0; P[i * 3 + 2] = 0; }
  } else if (lay.mode === 'aufgerollt') {
    Wv = V(0, -1, 0); const rIn = 26, p = lay.pitch, L = lay.L;
    const Th = (-rIn + Math.sqrt(rIn * rIn + (p * L) / Math.PI)) / (p / (2 * Math.PI));
    const rOut = rIn + (p * Th) / (2 * Math.PI); lay.rOut = rOut;
    for (let i = 0; i < M; i++) {
      const s = Math.min(i * ds, L);
      const disc = Math.max(0, rOut * rOut - (p * s) / Math.PI);
      const th = (rOut - Math.sqrt(disc)) / (p / (2 * Math.PI));
      const rr = rOut - (p * th) / (2 * Math.PI);
      P[i * 3] = rr * Math.sin(th); P[i * 3 + 1] = 0; P[i * 3 + 2] = rr * Math.cos(th);
    }
  } else {
    Wv = V(0, -1, 0);
    // Ellipse nach Bogenlänge tabellieren
    const K = 4096; const th = new Float64Array(K + 1), ar = new Float64Array(K + 1);
    let a = lay.ea, b = lay.eb, acc = 0, px = 0, pz = b;
    for (let j = 1; j <= K; j++) { const q = (j / K) * Math.PI * 2; const x = a * Math.sin(q), z = b * Math.cos(q); acc += Math.hypot(x - px, z - pz); px = x; pz = z; th[j] = q; ar[j] = acc; }
    const f = lay.Pe / acc; a *= f; b *= f; for (let j = 0; j <= K; j++) ar[j] *= f; lay.ea = a; lay.eb = b;
    const thetaOf = (s) => { let base = 0; while (s > lay.Pe) { s -= lay.Pe; base += Math.PI * 2; }
      let lo = 0, hi = K; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ar[m] < s) lo = m; else hi = m; }
      const u = (s - ar[lo]) / Math.max(1e-9, ar[hi] - ar[lo]); return base + th[lo] + (th[hi] - th[lo]) * u; };
    for (let i = 0; i < M; i++) {
      const s = i * ds, q = thetaOf(s);
      const x = a * Math.sin(q), z = b * Math.cos(q);
      let nx = x / (a * a), nz = z / (b * b); const l = Math.hypot(nx, nz); nx /= l; nz /= l;
      const off = lay.offTip * smoothstep(lay.rampStart, lay.rampEnd, s);
      P[i * 3] = x + nx * off; P[i * 3 + 1] = 0; P[i * 3 + 2] = z + nz * off;
    }
  }
  // Rahmen: T aus Differenzen, N = W × T
  const T = new Float64Array(M * 3), Nn = new Float64Array(M * 3);
  for (let i = 0; i < M; i++) {
    const a = Math.max(0, i - 1), c = Math.min(M - 1, i + 1);
    let tx = P[c * 3] - P[a * 3], ty = P[c * 3 + 1] - P[a * 3 + 1], tz = P[c * 3 + 2] - P[a * 3 + 2];
    const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    T[i * 3] = tx; T[i * 3 + 1] = ty; T[i * 3 + 2] = tz;
    let nx = Wv.y * tz - Wv.z * ty, ny = Wv.z * tx - Wv.x * tz, nz = Wv.x * ty - Wv.y * tx; const ln = Math.hypot(nx, ny, nz) || 1;
    Nn[i * 3] = nx / ln; Nn[i * 3 + 1] = ny / ln; Nn[i * 3 + 2] = nz / ln;
  }
  const main = (s) => {
    const x = clamp(s / ds, 0, M - 1.0001), i = Math.floor(x), u = x - i, j = i + 1;
    const lerp = (A, k) => A[i * 3 + k] * (1 - u) + A[j * 3 + k] * u;
    const p = V(lerp(P, 0), lerp(P, 1), lerp(P, 2));
    const t = V(lerp(T, 0), lerp(T, 1), lerp(T, 2)).normalize();
    const n = V(lerp(Nn, 0), lerp(Nn, 1), lerp(Nn, 2)).normalize();
    return { p, T: t, W: Wv.clone(), N: n };
  };
  const f0 = main(0); const Cb = f0.p.clone().addScaledVector(f0.N, -lay.r);
  const at = (sig) => {
    if (sig < lay.F) {
      const fr = main(lay.F - sig);
      return { p: fr.p.addScaledVector(fr.N, -2 * lay.r), T: fr.T.negate(), W: fr.W, N: fr.N.negate() };
    }
    if (sig < lay.S0) {
      const ph = Math.PI * (1 - (sig - lay.F) / lay.foldLen);
      const p = Cb.clone().addScaledVector(f0.N, lay.r * Math.cos(ph)).addScaledVector(f0.T, -lay.r * Math.sin(ph));
      const T = f0.N.clone().multiplyScalar(Math.sin(ph)).addScaledVector(f0.T, Math.cos(ph)).normalize();
      const W = f0.W.clone(); const N = new THREE.Vector3().crossVectors(W, T).normalize();
      return { p, T, W, N };
    }
    return main(sig - lay.S0);
  };
  return { main, at, Cb, f0, W: Wv };
}

// ---------- Nahtpfade ----------
export function stitchPaths(st, lay) {
  const S = st.stitch; const paths = [];
  if (!S.enabled) return { paths, stitches: [] };
  const prof = (s) => lay.prof(s);
  const start = Math.max(0.5, S.start), end = lay.L;
  const rowsD = S.layout === 'doppelt' ? [S.distance, S.distance + Math.max(2.2, S.thread * 3.4)] : [S.distance];
  const offsetPath = (pts, d) => { // Innenversatz einer offenen Kontur
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
      let ts = c[0] - a[0], tw = c[1] - a[1]; const l = Math.hypot(ts, tw) || 1; ts /= l; tw /= l;
      out.push([pts[i][0] - tw * d, pts[i][1] + ts * d]);
    }
    return out.filter(([s, w]) => { const [lo, hi] = prof(s); return s < lay.L - d * 0.55 && w > lo + d * 0.5 && w < hi - d * 0.5; });
  };
  const sampleEdge = (which) => { const pts = []; const tipS = lay.tipStart - 4;
    for (let s = start; s < tipS; s += 4) pts.push([s, prof(s)[which]]);
    for (let s = tipS; s <= end; s += 0.25) pts.push([s, prof(s)[which]]);
    return pts; };
  if (S.layout === 'mitte') {
    paths.push([[start, 0], [lay.tipStart - S.distance - 4, 0]]);
  } else {
    for (const d of rowsD) {
      if (S.layout !== 'oben' && S.aroundTip) {
        const lo = sampleEdge(0), hi = sampleEdge(1).reverse();
        paths.push(offsetPath(lo.concat(hi), d));
      } else {
        const e = lay.tipStart - d - 2;
        const top = [[start, -lay.h + d], [e, -lay.h + d]], bot = [[start, lay.h - d], [e, lay.h - d]];
        paths.push(top); if (S.layout !== 'oben') paths.push(bot);
      }
    }
  }
  if (st.strap.attach === 'naht') paths.push([[lay.F - 7, -lay.h + S.distance], [lay.F - 7, lay.h - S.distance]]);
  // Stiche verteilen
  const stitches = []; const len = S.length;
  for (const pts of paths) {
    if (pts.length < 2) continue;
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[cum.length - 1]; const n = Math.floor(total / len); if (n < 1) continue;
    let j = 0; const posAt = (d) => { while (j < cum.length - 2 && cum[j + 1] < d) j++; const u = (d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
      return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u]; };
    for (let k = 0; k < n; k++) {
      j = Math.max(0, j - 2);
      const d0 = k * len + len * 0.12, d1 = (k + 1) * len - len * 0.12;
      const a = posAt(d0), b = posAt(d1);
      stitches.push({ s: (a[0] + b[0]) / 2, w: (a[1] + b[1]) / 2, ds: b[0] - a[0], dw: b[1] - a[1], k });
    }
  }
  return { paths, stitches };
}

// ---------- Riemen-Mesh ----------
function sigmaSamples(lay, a, b) {
  const xs = [];
  for (let x = 0; x < lay.F; x += 4) xs.push(x);
  for (let i = 0; i < 18; i++) xs.push(lay.F + (lay.foldLen * i) / 18);
  const t0 = lay.S0 + lay.tipStart - 6;
  for (let x = lay.S0; x < t0; x += 3) xs.push(x);
  for (let x = t0; x < lay.Ltot; x += 0.4) xs.push(x);
  xs.push(lay.Ltot);
  const out = [a]; for (const x of xs) if (x > a + 0.05 && x < b - 0.05) out.push(x); out.push(b);
  return out;
}

function crossSection(lo, hi, t, er) {
  const re = Math.max(0, Math.min(er, t / 2 * 0.95, (hi - lo) / 2 * 0.95));
  const seg = []; const k = er > 0.05 ? 4 : 0; // feste Segmentzahl, damit alle Ringe gleich aufgebaut sind
  const v = (w, n, nw, nn) => ({ w, n, nw, nn });
  const arc = (cw, cn, a0, a1, g) => { for (let i = 0; i < k; i++) { const p = a0 + (a1 - a0) * i / k, q = a0 + (a1 - a0) * (i + 1) / k;
    seg.push([v(cw + re * Math.cos(p), cn + re * Math.sin(p), Math.cos(p), Math.sin(p)), v(cw + re * Math.cos(q), cn + re * Math.sin(q), Math.cos(q), Math.sin(q)), g]); } };
  const T2 = t / 2;
  seg.push([v(lo + re, T2, 0, 1), v(hi - re, T2, 0, 1), 0]);
  if (k) arc(hi - re, T2 - re, Math.PI / 2, 0, 2);
  seg.push([v(hi, T2 - re, 1, 0), v(hi, -T2 + re, 1, 0), 2]);
  if (k) arc(hi - re, -T2 + re, 0, -Math.PI / 2, 2);
  seg.push([v(hi - re, -T2, 0, -1), v(lo + re, -T2, 0, -1), 1]);
  if (k) arc(lo + re, -T2 + re, -Math.PI / 2, -Math.PI, 2);
  seg.push([v(lo, -T2 + re, -1, 0), v(lo, T2 - re, -1, 0), 2]);
  if (k) arc(lo + re, T2 - re, Math.PI, Math.PI / 2, 2);
  return seg;
}

export function buildStrip(path, lay, sig0, sig1, opt = {}) {
  const inflW = opt.inflW || 0, inflT = opt.inflT || 0, er = opt.edgeR ?? 0.8;
  const t = lay.t + inflT * 2, W = lay.W;
  const sig = sigmaSamples(lay, sig0, sig1);
  const profAt = (x) => { if (x < lay.S0) return [-lay.h, lay.h]; return lay.prof(x - lay.S0); };
  const G = [{ p: [], n: [], uv: [], idx: [] }, { p: [], n: [], uv: [], idx: [] }, { p: [], n: [], uv: [], idx: [] }];
  const rings = [];
  for (let i = 0; i < sig.length; i++) {
    const x = sig[i]; const fr = path.at(x);
    let [lo, hi] = profAt(x); lo -= inflW; hi += inflW;
    const e = 0.3; const [lo2, hi2] = profAt(Math.min(lay.Ltot, x + e)); const [lo1, hi1] = profAt(Math.max(0, x - e));
    const dlo = (lo2 - lo1) / (2 * e), dhi = (hi2 - hi1) / (2 * e);
    rings.push({ x, fr, lo, hi, dlo, dhi, cs: crossSection(lo, hi, t, er) });
  }
  const nSeg = rings[0].cs.length;
  const tmp = V(), nrm = V();
  for (let j = 0; j < nSeg; j++) {
    const g = G[rings[0].cs[j][2]];
    const base = g.p.length / 3;
    for (let i = 0; i < rings.length; i++) {
      const R = rings[i]; const seg = R.cs[Math.min(j, R.cs.length - 1)];
      for (let e = 0; e < 2; e++) {
        const q = seg[e];
        tmp.copy(R.fr.p).addScaledVector(R.fr.W, q.w).addScaledVector(R.fr.N, q.n);
        let nt = 0; if (q.nw > 0.01) nt = -R.dhi * q.nw; else if (q.nw < -0.01) nt = R.dlo * -q.nw;
        nrm.set(0, 0, 0).addScaledVector(R.fr.W, q.nw).addScaledVector(R.fr.N, q.nn).addScaledVector(R.fr.T, nt).normalize();
        g.p.push(tmp.x, tmp.y, tmp.z); g.n.push(nrm.x, nrm.y, nrm.z);
        g.uv.push(R.x / lay.Ltot, 1 - (q.w + W / 2) / W);
      }
    }
    for (let i = 0; i < rings.length - 1; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      g.idx.push(a, b, c, b, d, c);
    }
  }
  // Endflächen
  const cap = (R, sign) => {
    if (R.hi - R.lo < 0.05) return; const g = G[2]; const base = g.p.length / 3;
    const c = R.fr.p.clone().addScaledVector(R.fr.W, (R.lo + R.hi) / 2);
    g.p.push(c.x, c.y, c.z); g.n.push(R.fr.T.x * sign, R.fr.T.y * sign, R.fr.T.z * sign); g.uv.push(0, 0);
    for (const seg of R.cs) { const q = seg[0]; tmp.copy(R.fr.p).addScaledVector(R.fr.W, q.w).addScaledVector(R.fr.N, q.n); g.p.push(tmp.x, tmp.y, tmp.z); g.n.push(R.fr.T.x * sign, R.fr.T.y * sign, R.fr.T.z * sign); g.uv.push(0, 0); }
    const m = R.cs.length;
    for (let i = 0; i < m; i++) { const a = base + 1 + i, b = base + 1 + ((i + 1) % m); if (sign > 0) g.idx.push(base, a, b); else g.idx.push(base, b, a); }
  };
  cap(rings[0], -1); cap(rings[rings.length - 1], 1);
  // zusammenführen
  const geo = new THREE.BufferGeometry(); const P = [], Nn = [], U = [], I = []; let off = 0, ioff = 0;
  G.forEach((g, gi) => { P.push(...g.p); Nn.push(...g.n); U.push(...g.uv); for (const k of g.idx) I.push(k + off); geo.addGroup(ioff, g.idx.length, gi); off += g.p.length / 3; ioff += g.idx.length; });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.setIndex(I); geo.computeBoundingSphere();
  return geo;
}

// ---------- Formen für Schnallen ----------
function rrect(p, x0, y0, x1, y1, r) {
  r = Math.max(0.01, Math.min(r, (x1 - x0) / 2 - 0.01, (y1 - y0) / 2 - 0.01));
  p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x1, y1 - r); p.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  p.lineTo(x0 + r, y1); p.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x0, y0 + r); p.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
}
function formPath(p, form, x0, y0, x1, y1, cr) {
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  switch (form) {
    case 'oval': p.absellipse(cx, cy, w / 2, h / 2, 0, Math.PI * 2, false); break;
    case 'kreis': { const R = Math.max(w, h) / 2; p.absarc(x0 + R, cy, R, 0, Math.PI * 2, false); break; }
    case 'd': { const rx = Math.min(w * 0.7, h / 2), xr = x1 - rx; const r0 = Math.min(cr, h / 4, w / 4) + 0.01;
      p.moveTo(x0 + r0, y0); p.lineTo(xr, y0); p.absellipse(xr, cy, rx, h / 2, -Math.PI / 2, Math.PI / 2, false);
      p.lineTo(x0 + r0, y1); p.absarc(x0 + r0, y1 - r0, r0, Math.PI / 2, Math.PI, false); p.lineTo(x0, y0 + r0); p.absarc(x0 + r0, y0 + r0, r0, Math.PI, Math.PI * 1.5, false); break; }
    case 'abgerundet': rrect(p, x0, y0, x1, y1, Math.max(cr, Math.min(w, h) * 0.3)); break;
    default: rrect(p, x0, y0, x1, y1, cr);
  }
}
function frameGeometry(form, ob, ib, depth, bevel, cr) {
  // ob/ib: [x0,y0,x1,y1]; Fase rundet das Profil, deshalb vorher schrumpfen
  const bs = bevel.size, bt = bevel.thick;
  const sh = new THREE.Shape(); formPath(sh, form, ob[0] + bs, ob[1] + bs, ob[2] - bs, ob[3] - bs, Math.max(0.2, cr + (ob[2] - ib[2]) - bs));
  if (ib) { const hole = new THREE.Path(); formPath(hole, form, ib[0] - bs, ib[1] - bs, ib[2] + bs, ib[3] + bs, Math.max(0.2, cr + bs)); sh.holes.push(hole); }
  const core = Math.max(0.05, depth - 2 * bt);
  const g = new THREE.ExtrudeGeometry(sh, { depth: core, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 4, curveSegments: 48 });
  g.translate(0, 0, -core / 2); return g;
}
function formOutline(form, x0, y0, x1, y1, cr, n = 96) {
  const p = new THREE.Shape(); formPath(p, form, x0, y0, x1, y1, cr); return p.getSpacedPoints(n).slice(0, -1);
}

function prongMesh(mat, xFar, bar, dz, pr, y) {
  const pts = [V(0, y, bar / 2 + pr * 0.6), V(xFar * 0.5, y, dz / 2 + pr * 1.05), V(xFar - bar * 0.2, y, dz / 2 + pr * 1.0), V(xFar + bar * 0.3, y, dz / 2 + pr * 0.35), V(xFar + bar * 0.5, y, -dz * 0.15)];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const g = new THREE.TubeGeometry(curve, 48, pr, 12, false);
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(g, mat));
  const tip = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 8), mat); tip.position.copy(pts[pts.length - 1]); grp.add(tip);
  const hinge = new THREE.Mesh(new THREE.TorusGeometry(bar / 2 + pr * 0.55, pr * 0.6, 10, 24), mat); hinge.rotation.x = Math.PI / 2; hinge.position.set(0, y, 0); grp.add(hinge);
  return grp;
}

export function buildBuckle(st, lay, path, mats, plateTex) {
  const b = st.buckle, bar = lay.bar, dz = lay.dz, Li = lay.Li, Hi = lay.Hi, cr = b.cornerRadius;
  const outer = new THREE.Group(); const tilt = new THREE.Group(); outer.add(tilt);
  const m = mats.buckle, m2 = mats.buckle;
  const bevel = { size: Math.min(bar * 0.42, 2.2), thick: Math.min(dz * 0.45, bar * 0.5, 2.2) };
  const zTop = (lay.worn ? lay.r + lay.offTip + lay.t / 2 : lay.r + lay.t / 2) + 0.6;
  const add = (mesh, parent = tilt) => { mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  if (b.type === 'rahmen' || b.type === 'doppeldorn') {
    let ib = [bar / 2, -Hi / 2, bar / 2 + Li, Hi / 2];
    if (b.form === 'kreis') { const R = Math.max(Li, Hi) / 2; ib = [bar / 2, -R, bar / 2 + 2 * R, R]; }
    const ob = [ib[0] - bar, ib[1] - bar, ib[2] + bar, ib[3] + bar];
    add(new THREE.Mesh(frameGeometry(b.form, ob, ib, dz, bevel, cr), m));
    if (b.prong) {
      const ys = b.type === 'doppeldorn' ? (+st.holes.rows === 2 ? [-st.holes.rowGap / 2, st.holes.rowGap / 2] : [-Hi * 0.22, Hi * 0.22]) : [0];
      for (const y of ys) { const pg = prongMesh(m, lay.innerRight + bar / 2, bar, dz, lay.pr, y); pg.traverse((o) => o.isMesh && (o.castShadow = true)); tilt.add(pg); }
    }
    tilt.rotation.y = -lay.alpha;
  } else if (b.type === 'ringe') {
    const ring = (dx, dzz) => {
      const pts = formOutline(b.form === 'rechteck' || b.form === 'abgerundet' || b.form === 'oval' || b.form === 'kreis' ? b.form : 'd', 0, -Hi / 2 - bar / 2, Li + bar, Hi / 2 + bar / 2, cr + bar / 2).map((q) => V(q.x + dx, q.y, dzz));
      const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
      return add(new THREE.Mesh(new THREE.TubeGeometry(curve, 160, bar / 2, 14, true), m));
    };
    ring(0, 0); ring(bar * 0.35, bar * 1.15);
    tilt.rotation.y = -lay.alpha;
  } else if (b.type === 'mittelsteg') {
    const ib1 = [bar / 2, -Hi / 2, bar / 2 + Li, Hi / 2];
    const back = Li * 0.6;
    const ob = [-(bar / 2 + back + bar), -Hi / 2 - bar, bar / 2 + Li + bar, Hi / 2 + bar];
    const sh = new THREE.Shape(); const bs = bevel.size;
    formPath(sh, b.form, ob[0] + bs, ob[1] + bs, ob[2] - bs, ob[3] - bs, Math.max(0.3, cr + bar - bs));
    for (const ib of [ib1, [-(bar / 2 + back), -Hi / 2, -bar / 2, Hi / 2]]) { const hp = new THREE.Path(); formPath(hp, b.form === 'oval' || b.form === 'kreis' ? 'abgerundet' : b.form, ib[0] - bs, ib[1] - bs, ib[2] + bs, ib[3] + bs, Math.max(0.3, cr + bs)); sh.holes.push(hp); }
    const core = Math.max(0.05, dz - 2 * bevel.thick);
    const g = new THREE.ExtrudeGeometry(sh, { depth: core, bevelEnabled: true, bevelThickness: bevel.thick, bevelSize: bs, bevelSegments: 4, curveSegments: 48 });
    g.translate(0, 0, zTop + dz / 2 - core / 2);
    add(new THREE.Mesh(g, m));
    const rod = add(new THREE.Mesh(new THREE.CylinderGeometry(bar / 2, bar / 2, Hi + bar, 16), m)); void rod;
    for (const y of [-(Hi / 2 + bar / 2), Hi / 2 + bar / 2]) { const post = add(new THREE.Mesh(new THREE.BoxGeometry(bar, bar * 0.9, zTop + dz / 2), m)); post.position.set(0, y, (zTop + dz / 2) / 2); }
    if (b.prong) { const pg = prongMesh(m, bar / 2 + Li + bar / 2, bar, dz, lay.pr, 0); pg.position.z = zTop + dz / 2; tilt.add(pg); }
  } else if (b.type === 'modell') {
    const zTopM = zTop + (b.modelOffZ || 0);
    const m = fitModel(st, Hi, bar);
    if (m) {
      // Mitte bei x = 25 % der Breite, Unterkante auf dem Riemen
      m.wrap.position.set(m.w * 0.25 - m.c.x + (b.modelOffX || 0), -m.c.y + (b.modelOffY || 0), zTopM - m.min.z);
      m.wrap.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; if (b.modelMat !== 'original') o.material = m2; } });
      tilt.add(m.wrap);
    } else {
      // Platzhalter, solange das Modell lädt
      const ph = new THREE.Mesh(new THREE.BoxGeometry(40, Hi + 2 * bar, 3), WIRE_MAT);
      ph.position.set(10, 0, zTopM + 1.5); tilt.add(ph);
    }
    add(new THREE.Mesh(new THREE.CylinderGeometry(bar / 2, bar / 2, Math.max(4, lay.W - 1.5), 16), m2));
  } else { // Platte / Automatik
    const auto = b.type === 'automatik';
    const PW = b.plateWidth, PH = Math.max(b.plateHeight, Hi * 0.6), x0 = -PW * 0.25, y0 = -PH / 2;
    const depth = auto ? Math.max(dz, 6) : dz;
    const sh = new THREE.Shape(); formPath(sh, auto ? 'rechteck' : b.form, x0 + 0.5, y0 + 0.5, x0 + PW - 0.5, y0 + PH - 0.5, cr);
    const core = Math.max(0.1, depth - 1.2);
    const g = new THREE.ExtrudeGeometry(sh, { depth: core, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.5, bevelSegments: 4, curveSegments: 64 });
    g.translate(0, 0, zTop);
    const tex = plateTex;
    const face = mats.plateFace;
    if (tex) {
      for (const tx of [tex.albedo, tex.normal, tex.rough]) { tx.repeat.set(1 / PW, 1 / PH); tx.offset.set(-x0 / PW, -y0 / PH); tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping; tx.needsUpdate = true; }
    }
    add(new THREE.Mesh(g, [face, m]));
    if (auto) { const lever = add(new THREE.Mesh(new THREE.BoxGeometry(PW * 0.14, PH * 0.86, 1.4), m)); lever.position.set(x0 + PW * 0.86, 0, zTop + depth + 0.5); }
    // Steg im Umschlag (unter der Platte verborgen, nur so breit wie die Platte erlaubt)
    const rodLen = Math.min(lay.W - 1.5, PH * 0.8);
    add(new THREE.Mesh(new THREE.CylinderGeometry(bar / 2, bar / 2, rodLen, 16), m));
  }
  // Platzieren: x = −T, y = W, z = N am Steg
  const f0 = path.f0; const X = f0.T.clone().negate(), Y = f0.W.clone(), Z = f0.N.clone();
  const M = new THREE.Matrix4().makeBasis(X, Y, Z); M.setPosition(path.Cb);
  outer.applyMatrix4(M);
  outer.traverse((o) => { o.userData.part = 'buckle'; });
  return outer;
}

// ---------- Instanz-Helfer ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _wUp = new THREE.Vector3();
function basis(x, y, z, pos, sx = 1, sy = 1, sz = 1) {
  _m.makeBasis(x, y, z); _m.scale(_s.set(sx, sy, sz)); _m.setPosition(pos); return _m;
}
// Rechtshändiger Riemen-Rahmen (det = +1): +X = +T (Richtung Spitze), +Y = −W (nach oben über Riemenbreite), +Z = +N (Außenseite).
function strapBasis(fr, pos = fr.p) {
  return basis(fr.T, _wUp.copy(fr.W).negate(), fr.N, pos);
}

function subdivideAlongAxis(g, axisIdx, minVal, lenVal, maxSpan = 0.025, maxTris = 50000) {
  const src = g.index ? g.toNonIndexed() : g;
  const posAttr = src.attributes.position;
  if (!posAttr) return src;
  const invLen = 1 / Math.max(1e-4, lenVal);
  // Prüfen, ob überhaupt lange Dreiecke entlang der Riemenlänge vorhanden sind
  let needsSplit = false;
  for (let i = 0; i < posAttr.count; i += 3) {
    const ua = (posAttr.array[i * 3 + axisIdx] - minVal) * invLen;
    const ub = (posAttr.array[(i + 1) * 3 + axisIdx] - minVal) * invLen;
    const uc = (posAttr.array[(i + 2) * 3 + axisIdx] - minVal) * invLen;
    if (Math.max(ua, ub, uc) - Math.min(ua, ub, uc) > maxSpan) { needsSplit = true; break; }
  }
  if (!needsSplit) return src;
  let verts = Array.from(posAttr.array);
  for (let pass = 0; pass < 7; pass++) {
    const triCount = verts.length / 9;
    if (triCount >= maxTris) break;
    let splitAny = false;
    const next = [];
    for (let t = 0; t < verts.length; t += 9) {
      const a0 = verts[t], a1 = verts[t + 1], a2 = verts[t + 2];
      const b0 = verts[t + 3], b1 = verts[t + 4], b2 = verts[t + 5];
      const c0 = verts[t + 6], c1 = verts[t + 7], c2 = verts[t + 8];
      const ua = (verts[t + axisIdx] - minVal) * invLen;
      const ub = (verts[t + 3 + axisIdx] - minVal) * invLen;
      const uc = (verts[t + 6 + axisIdx] - minVal) * invLen;
      const span = Math.max(ua, ub, uc) - Math.min(ua, ub, uc);
      if (span > maxSpan && next.length / 9 + 4 <= maxTris) {
        splitAny = true;
        const ab0 = (a0 + b0) * 0.5, ab1 = (a1 + b1) * 0.5, ab2 = (a2 + b2) * 0.5;
        const bc0 = (b0 + c0) * 0.5, bc1 = (b1 + c1) * 0.5, bc2 = (b2 + c2) * 0.5;
        const ca0 = (c0 + a0) * 0.5, ca1 = (c1 + a1) * 0.5, ca2 = (c2 + a2) * 0.5;
        next.push(
          a0, a1, a2, ab0, ab1, ab2, ca0, ca1, ca2,
          ab0, ab1, ab2, b0, b1, b2, bc0, bc1, bc2,
          ca0, ca1, ca2, bc0, bc1, bc2, c0, c1, c2,
          ab0, ab1, ab2, bc0, bc1, bc2, ca0, ca1, ca2
        );
      } else {
        next.push(a0, a1, a2, b0, b1, b2, c0, c1, c2);
      }
    }
    verts = next;
    if (!splitAny) break;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  if (src !== g) src.dispose();
  return out;
}

function buildCustomStrap(st, lay, path, mats) {
  const srcObj = modelSlots.strap?.obj;
  if (!srcObj) return null;
  const sp = st.strap;
  const d2r = Math.PI / 180;
  const rot = new THREE.Group();
  rot.rotation.set((+sp.modelRotX || 0) * d2r, (+sp.modelRotY || 0) * d2r, (+sp.modelRotZ || 0) * d2r, 'XYZ');
  rot.add(srcObj.clone(true));
  rot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(rot);
  if (box.isEmpty()) return null;
  const size = box.getSize(V());
  const center = box.getCenter(V());
  const sMul = Number.isFinite(+sp.modelScale) && +sp.modelScale > 0 ? +sp.modelScale : 1;
  const offX = +sp.modelOffX || 0;
  const offY = +sp.modelOffY || 0;
  const offZ = +sp.modelOffZ || 0;
  const useLeder = sp.modelMat !== 'original';

  if (sp.modelMode === 'starr') {
    const wrap = new THREE.Group();
    const targetSpan = lay.mode === 'flach' ? lay.L : (lay.mode === 'aufgerollt' ? (lay.rOut || 60) * 2 : lay.ea * 2);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const sc = (targetSpan * sMul) / maxDim;
    rot.scale.setScalar(sc);
    rot.position.set(-center.x * sc + offX, -center.y * sc + offY, -center.z * sc + offZ);
    rot.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (useLeder) o.material = mats.top;
      }
    });
    wrap.add(rot);
    return wrap;
  }

  // Modus 'pfad': Gerades 3D-Riemenmodell aus Blender entlang des Gürtelpfads (Getragen / Flach / Aufgerollt) biegen
  const axes = [
    { idx: 0, len: size.x, min: box.min.x, cen: center.x },
    { idx: 1, len: size.y, min: box.min.y, cen: center.y },
    { idx: 2, len: size.z, min: box.min.z, cen: center.z },
  ].sort((a, b) => b.len - a.len);
  const axL = axes[0], axW = axes[1], axN = axes[2];
  const lenL = Math.max(1e-4, axL.len);
  const lenW = Math.max(1e-4, axW.len);
  const lenN = Math.max(1e-4, axN.len);
  const scaleW = (lay.W * sMul) / lenW;
  const rawN = lenN * scaleW;
  const scaleN = rawN > lay.W * 0.65 ? (lay.W * 0.65) / lenN : (rawN < 0.8 ? (lay.t * sMul) / lenN : scaleW);

  const out = new THREE.Group();
  const pOut = V();
  rot.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    let g = o.geometry.clone();
    if (g.userData) delete g.userData.__sharedModel;
    g.applyMatrix4(o.matrixWorld);
    if (lay.mode !== 'flach') {
      const sub = subdivideAlongAxis(g, axL.idx, axL.min, lenL);
      if (sub !== g) { g.dispose(); g = sub; }
    }
    const pos = g.attributes.position;
    if (!pos) return;
    let uv = null;
    if (useLeder) {
      uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
      g.setAttribute('uv', uv);
    }
    const coord = [0, 0, 0];
    for (let i = 0; i < pos.count; i++) {
      coord[0] = pos.getX(i);
      coord[1] = pos.getY(i);
      coord[2] = pos.getZ(i);
      const u = (coord[axL.idx] - axL.min) / lenL;
      const s = u * lay.L + offX;
      const w = (coord[axW.idx] - axW.cen) * scaleW + offY;
      const n = (coord[axN.idx] - axN.cen) * scaleN + offZ;
      const sc = clamp(s, 0, lay.L);
      const fr = path.main(sc);
      pOut.copy(fr.p);
      if (s !== sc) pOut.addScaledVector(fr.T, s - sc);
      pOut.addScaledVector(fr.W, w).addScaledVector(fr.N, n);
      pos.setXYZ(i, pOut.x, pOut.y, pOut.z);
      if (useLeder && uv) {
        uv.setXY(i, clamp((lay.S0 + sc) / Math.max(1, lay.Ltot), 0, 1), clamp(0.5 + w / Math.max(1, lay.W), 0, 1));
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, useLeder ? mats.top : o.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.add(mesh);
  });
  return out;
}

function buildFullBeltModel(st, lay, path, mats) {
  const srcObj = modelSlots.full?.obj;
  if (!srcObj) return null;
  const fm = st.fullModel;
  const d2r = Math.PI / 180;
  const rot = new THREE.Group();
  rot.rotation.set((+fm.rotX || 0) * d2r, (+fm.rotY || 0) * d2r, (+fm.rotZ || 0) * d2r, 'XYZ');
  rot.add(srcObj.clone(true));
  rot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(rot);
  if (box.isEmpty()) return null;
  const size = box.getSize(V());
  const center = box.getCenter(V());
  const sMul = Number.isFinite(+fm.scale) && +fm.scale > 0 ? +fm.scale : 1;
  const offX = +fm.offX || 0;
  const offY = +fm.offY || 0;
  const offZ = +fm.offZ || 0;
  const overrideMat = fm.mat === 'leder' ? mats.top : fm.mat === 'metall' ? mats.buckle : null;

  const axes = [
    { idx: 0, len: size.x, min: box.min.x, cen: center.x },
    { idx: 1, len: size.y, min: box.min.y, cen: center.y },
    { idx: 2, len: size.z, min: box.min.z, cen: center.z },
  ].sort((a, b) => b.len - a.len);
  const axL = axes[0], axW = axes[1], axN = axes[2];
  const isStraight = axL.len / Math.max(1e-4, axW.len) > 3.5;
  const effMode = fm.mode === 'auto' ? (isStraight ? 'pfad' : 'starr') : fm.mode;

  if (effMode === 'starr') {
    const wrap = new THREE.Group();
    const targetSpan = lay.mode === 'flach' ? (lay.L + lay.buckleExtent) : (lay.mode === 'aufgerollt' ? (lay.rOut || 65) * 2 : lay.ea * 2);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const sc = (targetSpan * sMul) / maxDim;
    rot.scale.setScalar(sc);
    rot.position.set(-center.x * sc + offX, -center.y * sc + offY, -center.z * sc + offZ);
    rot.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (overrideMat) o.material = overrideMat;
      }
    });
    wrap.add(rot);
    return wrap;
  }

  // Modus 'pfad': Geraden kompletten 3D-Gürtel aus Blender entlang des Gürtelpfads biegen
  const lenL = Math.max(1e-4, axL.len);
  const lenW = Math.max(1e-4, axW.len);
  const lenN = Math.max(1e-4, axN.len);
  const targetH = Math.max(lay.W, lay.Hi || lay.W) * sMul;
  const scaleW = targetH / lenW;
  const rawN = lenN * scaleW;
  const scaleN = rawN > targetH * 1.1 ? (targetH * 1.1) / lenN : scaleW;
  const totalLen = lay.L + lay.buckleExtent * 0.5;

  const out = new THREE.Group();
  const pOut = V();
  rot.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    let g = o.geometry.clone();
    if (g.userData) delete g.userData.__sharedModel;
    g.applyMatrix4(o.matrixWorld);
    if (lay.mode !== 'flach') {
      const sub = subdivideAlongAxis(g, axL.idx, axL.min, lenL);
      if (sub !== g) { g.dispose(); g = sub; }
    }
    const pos = g.attributes.position;
    if (!pos) return;
    let uv = null;
    if (fm.mat === 'leder') {
      uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
      g.setAttribute('uv', uv);
    }
    const coord = [0, 0, 0];
    for (let i = 0; i < pos.count; i++) {
      coord[0] = pos.getX(i);
      coord[1] = pos.getY(i);
      coord[2] = pos.getZ(i);
      const u = (coord[axL.idx] - axL.min) / lenL;
      const s = u * totalLen - lay.buckleExtent * 0.35 + offX;
      const w = (coord[axW.idx] - axW.cen) * scaleW + offY;
      const n = (coord[axN.idx] - axN.cen) * scaleN + offZ;
      const sc = clamp(s, 0, lay.L);
      const fr = path.main(sc);
      pOut.copy(fr.p);
      if (s !== sc) pOut.addScaledVector(fr.T, s - sc);
      pOut.addScaledVector(fr.W, w).addScaledVector(fr.N, n);
      pos.setXYZ(i, pOut.x, pOut.y, pOut.z);
      if (uv) {
        uv.setXY(i, clamp((lay.S0 + sc) / Math.max(1, lay.Ltot), 0, 1), clamp(0.5 + w / Math.max(1, lay.W), 0, 1));
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, overrideMat || o.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.add(mesh);
  });
  return out;
}

export function buildBelt(st, lay, path, mats, extra) {
  const root = new THREE.Group();
  const tag = (o, part) => { o.traverse((c) => { c.userData.part = part; }); return o; };
  // Kompletter 3D-Gürtel (Full-Upload): ersetzt alle parametrischen Einzelteile sauber
  if (st.fullModel?.enabled && modelSlots.full?.obj) {
    const fullGrp = buildFullBeltModel(st, lay, path, mats);
    if (fullGrp) {
      fullGrp.visible = st.vis.strap !== false;
      root.add(tag(fullGrp, 'fullModel'));
      return root;
    }
  }
  // Riemen (parametrisch oder eigenes 3D-Modell aus Blender)
  const customStrap = st.strap.style === 'modell' ? buildCustomStrap(st, lay, path, mats) : null;
  if (customStrap) {
    customStrap.visible = st.vis.strap;
    root.add(tag(customStrap, 'strap'));
  } else {
    const strapGeo = buildStrip(path, lay, 0, lay.Ltot, { edgeR: st.edge.radius });
    const strap = new THREE.Mesh(strapGeo, [mats.top, mats.back, mats.edge]);
    strap.castShadow = true; strap.receiveShadow = true; strap.visible = st.vis.strap;
    root.add(tag(strap, 'strap'));
  }

  // Löcher
  if (lay.holes.length) {
    const sh = st.holes.shape; const segs = sh === 'raute' ? 4 : 24;
    const wall = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, segs, 1, true), mats.holeWall, lay.holes.length);
    const sx = sh === 'oval' ? 1.5 : sh === 'langloch' ? 2.4 : sh === 'raute' ? 1.25 : 1, sz = sh === 'raute' ? 1.25 : 1;
    lay.holes.forEach((h, i) => { const fr = path.main(h.s); const pos = fr.p.clone().addScaledVector(fr.W, h.w); wall.setMatrixAt(i, basis(fr.T, fr.N, fr.W, pos, lay.holeD * sx, lay.t * 1.01, lay.holeD * sz)); });
    wall.visible = st.vis.holes; root.add(tag(wall, 'holes'));
    if (st.holes.eyelets) {
      const ey = new THREE.InstancedMesh(new THREE.TorusGeometry(0.5, 0.12, 10, 32), mats.eyelet, lay.holes.length * 2);
      let k = 0; for (const h of lay.holes) { const fr = path.main(h.s); for (const sg of [1, -1]) {
        const pos = fr.p.clone().addScaledVector(fr.W, h.w).addScaledVector(fr.N, sg * (lay.t / 2 + 0.12));
        const d = lay.holeD + 1.4; ey.setMatrixAt(k++, basis(fr.W, fr.T, fr.N, pos, d * sz, d * sx, d)); } }
      ey.castShadow = true; ey.visible = st.vis.holes; root.add(tag(ey, 'holes'));
    }
  }

  // Naht
  const { stitches } = extra.stitch;
  if (stitches.length) {
    const S = st.stitch, thr = S.thread;
    const g = new THREE.CapsuleGeometry(0.5, 1, 3, 8); g.rotateZ(-Math.PI / 2);
    const im = new THREE.InstancedMesh(g, mats.thread, stitches.length * 2);
    const dir = V(), z = V(); let k = 0;
    for (const sc of stitches) {
      const fr = path.main(sc.s); let a = Math.atan2(sc.dw, sc.ds); const l = Math.hypot(sc.ds, sc.dw);
      let ln = l;
      if (S.style === 'sattel') a += 0.42; else if (S.style === 'zickzack') { a += sc.k % 2 ? 0.75 : -0.75; ln = l * 1.25; }
      for (const sg of [1, -1]) {
        const N = fr.N.clone().multiplyScalar(sg);
        dir.copy(fr.T).multiplyScalar(Math.cos(a)).addScaledVector(fr.W, Math.sin(a)).normalize();
        z.crossVectors(dir, N).normalize();
        const pos = fr.p.clone().addScaledVector(fr.W, sc.w).addScaledVector(N, lay.t / 2 + thr * 0.12);
        im.setMatrixAt(k++, basis(dir, N, z, pos, Math.max(0.2, (ln - thr) / 2), thr * 0.55, thr));
      }
    }
    im.castShadow = true; im.visible = st.vis.stitch; root.add(tag(im, 'stitch'));
  }

  // Schrauben/Nieten am Umschlag
  if ((st.strap.attach === 'schrauben' || st.strap.attach === 'nieten') && lay.F >= 26) {
    const screw = st.strap.attach === 'schrauben';
    const R = screw ? Math.min(4.5, lay.W * 0.16) : Math.min(3, lay.W * 0.12);
    const geo = screw ? new THREE.CylinderGeometry(R, R * 1.03, 1.3, 32) : new THREE.SphereGeometry(R, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    if (!screw) geo.scale(1, 0.45, 1);
    const ws = lay.W >= 42 ? [-lay.W * 0.22, lay.W * 0.22] : [0];
    const im = new THREE.InstancedMesh(geo, mats.hardware, ws.length * 2);
    let k = 0; const fr = path.main(lay.F - 11);
    for (const w of ws) {
      im.setMatrixAt(k++, basis(fr.T, fr.N, fr.W, fr.p.clone().addScaledVector(fr.W, w).addScaledVector(fr.N, lay.t / 2 + (screw ? 0.65 : 0))));
      const n2 = fr.N.clone().negate();
      im.setMatrixAt(k++, basis(fr.T.clone().negate(), n2, fr.W, fr.p.clone().addScaledVector(fr.W, w).addScaledVector(fr.N, -2 * lay.r - lay.t / 2 - (screw ? 0.65 : 0))));
    }
    im.castShadow = true; root.add(tag(im, 'buckle'));
    if (screw) {
      const slot = new THREE.InstancedMesh(new THREE.BoxGeometry(R * 1.5, 0.5, 0.7), mats.slot, ws.length);
      ws.forEach((w, i) => slot.setMatrixAt(i, basis(fr.T, fr.N, fr.W, fr.p.clone().addScaledVector(fr.W, w).addScaledVector(fr.N, lay.t / 2 + 1.2))));
      root.add(tag(slot, 'buckle'));
    }
  }

  // Schlaufen
  const K = st.keepers;
  if (K.style === 'modell') {
    const nKeep = K.count | 0;
    if (nKeep > 0) {
      const kt = K.thickness || 1.6;
      const targetH = lay.W + 2 * kt + 2;
      const kMat = K.modelMat === 'leder' ? (mats.keeper || mats.keeperMetal || mats.buckle) : (mats.keeperMetal || mats.buckle);
      const m = fitCustomModel(modelSlots.keepers.obj, targetH, {
        rotX: K.modelRotX,
        rotY: K.modelRotY,
        rotZ: K.modelRotZ,
        scale: K.modelScale ?? 1,
        mode: 'y',
        matMode: K.modelMat === 'original' ? 'original' : 'finish',
        overrideMat: kMat,
      });
      for (let i = 0; i < nKeep; i++) {
        const sk = K.offset + i * (K.width + K.spacing) + K.width / 2; if (sk > lay.L - 20) break;
        const fr = path.main(sk);
        const inFlap = sk < lay.F + 2;
        const nIn = (inFlap ? -2 * lay.r - lay.t / 2 : -lay.t / 2) - 0.35;
        const nOut = (lay.worn ? lay.offTip : 0) + lay.t / 2 + 0.35;
        const frame = new THREE.Group();
        if (m) {
          const inst = m.wrap.clone(true);
          const zMid = (nIn + nOut) / 2 - m.c.z;
          const zFront = nOut + 0.5 - m.max.z;
          inst.position.set(
            -m.c.x + (K.modelOffX || 0),
            -m.c.y + (K.modelOffY || 0),
            Math.max(zMid, zFront) + (K.modelOffZ || 0)
          );
          frame.add(inst);
        } else {
          const ph = new THREE.Mesh(
            new THREE.BoxGeometry(Math.max(4, K.width || 12), targetH * (K.modelScale ?? 1), nOut - nIn + 2 * kt),
            WIRE_MAT
          );
          ph.position.set(K.modelOffX || 0, K.modelOffY || 0, (nIn + nOut) / 2 + (K.modelOffZ || 0));
          frame.add(ph);
        }
        frame.applyMatrix4(strapBasis(fr));
        frame.visible = st.vis.keepers;
        root.add(tag(frame, 'keepers'));
      }
    }
  } else {
    for (let i = 0; i < (K.count | 0); i++) {
      const sk = K.offset + i * (K.width + K.spacing) + K.width / 2; if (sk > lay.L - 20) break;
      const fr = path.main(sk);
      const kt = K.style === 'metall' ? Math.min(K.thickness, 1.4) : K.thickness;
      const inFlap = sk < lay.F + 2;
      const nIn = (inFlap ? -2 * lay.r - lay.t / 2 : -lay.t / 2) - 0.35;
      const nOut = (lay.worn ? lay.offTip : 0) + lay.t / 2 + 0.35;
      const wIn = lay.h + 0.45;
      const sh = new THREE.Shape(); rrect(sh, nIn - kt, -wIn - kt, nOut + kt, wIn + kt, 0.8 + kt);
      const hole = new THREE.Path(); rrect(hole, nIn, -wIn, nOut, wIn, 0.8); sh.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.2, K.width - 0.8), bevelEnabled: true, bevelThickness: 0.4, bevelSize: Math.min(0.4, kt * 0.3), bevelSegments: 2, curveSegments: 10 });
      g.translate(0, 0, -K.width / 2 + 0.4);
      const mesh = new THREE.Mesh(g, K.style === 'metall' ? mats.keeperMetal : mats.keeper);
      mesh.applyMatrix4(new THREE.Matrix4().makeBasis(fr.N, fr.W, fr.T).setPosition(fr.p));
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = st.vis.keepers; root.add(tag(mesh, 'keepers'));
    }
  }

  // Endkappe
  const TC = st.tipCap;
  if (TC && TC.enabled) {
    if (TC.style === 'modell') {
      const targetH = lay.W + 1.4;
      const m = fitCustomModel(modelSlots.tip.obj, targetH, {
        rotX: TC.modelRotX,
        rotY: TC.modelRotY,
        rotZ: TC.modelRotZ,
        scale: TC.modelScale ?? 1,
        mode: 'width',
        matMode: TC.modelMat === 'original' ? 'original' : 'finish',
        overrideMat: mats.tipCap,
      });
      const frame = new THREE.Group();
      if (m) {
        const sPos = clamp(lay.L + 0.6 - m.w * 0.5, 0, lay.L);
        const fr = path.main(sPos);
        m.wrap.position.set(
          -m.c.x + (TC.modelOffX || 0),
          -m.c.y + (TC.modelOffY || 0),
          -m.c.z + (TC.modelOffZ || 0)
        );
        frame.add(m.wrap);
        frame.applyMatrix4(strapBasis(fr));
      } else {
        const cl = Math.min(TC.length || 20, lay.L * 0.3);
        const fr = path.main(Math.max(0, lay.L - cl * 0.5));
        const ph = new THREE.Mesh(
          new THREE.BoxGeometry(cl, targetH * (TC.modelScale ?? 1), lay.t + 1.2),
          WIRE_MAT
        );
        ph.position.set(TC.modelOffX || 0, TC.modelOffY || 0, TC.modelOffZ || 0);
        frame.add(ph);
        frame.applyMatrix4(strapBasis(fr));
      }
      frame.visible = st.vis.tip;
      root.add(tag(frame, 'tip'));
    } else {
      const cl = Math.min(TC.length, lay.L * 0.3);
      const g = buildStrip(path, lay, lay.Ltot - cl, lay.Ltot, { inflW: 0.45, inflT: 0.45, edgeR: 0.7 });
      const cap = new THREE.Mesh(g, mats.tipCap); cap.castShadow = true; cap.visible = st.vis.tip; root.add(tag(cap, 'tip'));
    }
  }

  // Ziernieten / Conchos
  const SD = st.studs;
  if (SD && SD.enabled) {
    const r = SD.size / 2;
    const pos = []; const end = lay.L - SD.endMargin; const step = Math.max(1, SD.spacing || 20);
    let k = 0;
    for (let s = Math.max(lay.F + 4, SD.start); s <= end; s += step, k++) {
      const ws = SD.layout === 'doppelt' ? [-SD.rowGap / 2, SD.rowGap / 2] : SD.layout === 'zickzack' ? [k % 2 ? SD.rowGap / 2 : -SD.rowGap / 2] : [0];
      for (const w of ws) {
        const [lo, hi] = lay.prof(s); if (w - r < lo + 0.5 || w + r > hi - 0.5) continue;
        if (lay.holes.some((h) => Math.hypot(h.s - s, h.w - w) < r + lay.holeD)) continue;
        pos.push([s, w]);
      }
    }
    if (pos.length) {
      if (SD.shape === 'modell') {
        const m = fitCustomModel(modelSlots.studs.obj, SD.size, {
          rotX: SD.modelRotX,
          rotY: SD.modelRotY,
          rotZ: SD.modelRotZ,
          scale: SD.modelScale ?? 1,
          mode: 'maxXY',
          matMode: SD.modelMat === 'original' ? 'original' : 'finish',
          overrideMat: mats.studs,
        });
        if (m) {
          m.wrap.position.set(
            -m.c.x + (SD.modelOffX || 0),
            -m.c.y + (SD.modelOffY || 0),
            -m.min.z
          );
          const tpl = new THREE.Group();
          tpl.add(m.wrap);
          const grp = new THREE.Group();
          for (const [s, w] of pos) {
            const fr = path.main(s);
            const p = fr.p.clone().addScaledVector(fr.W, w).addScaledVector(fr.N, lay.t / 2 + (SD.modelOffZ || 0));
            const inst = tpl.clone(true);
            inst.applyMatrix4(strapBasis(fr, p));
            grp.add(inst);
          }
          grp.visible = st.vis.studs;
          root.add(tag(grp, 'studs'));
        } else {
          const d = SD.size * (SD.modelScale ?? 1);
          const hz = Math.max(1.2, d * 0.28);
          const phGeo = new THREE.BoxGeometry(d, d, hz);
          phGeo.translate(0, 0, hz / 2);
          const im = new THREE.InstancedMesh(phGeo, WIRE_MAT, pos.length);
          pos.forEach(([s, w], i) => {
            const fr = path.main(s);
            const p = fr.p.clone().addScaledVector(fr.W, w).addScaledVector(fr.N, lay.t / 2 + (SD.modelOffZ || 0));
            im.setMatrixAt(i, strapBasis(fr, p));
          });
          im.visible = st.vis.studs;
          root.add(tag(im, 'studs'));
        }
      } else {
        let geo;
        switch (SD.shape) {
          case 'pyramide': geo = new THREE.ConeGeometry(r * 1.2, r * 1.2, 4, 1); geo.rotateY(Math.PI / 4); geo.translate(0, r * 0.6, 0); break;
          case 'kegel': geo = new THREE.ConeGeometry(r, r * 1.7, 28, 1); geo.translate(0, r * 0.85, 0); break;
          case 'flach': geo = new THREE.CylinderGeometry(r, r, 1.1, 32); geo.translate(0, 0.55, 0); break;
          case 'quadrat': geo = new THREE.BoxGeometry(r * 1.6, 1.4, r * 1.6); geo.translate(0, 0.7, 0); break;
          case 'stern': { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
            geo = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.4, bevelSize: 0.3, bevelSegments: 2 }); geo.rotateX(-Math.PI / 2); break; }
          default: geo = new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); geo.scale(1, 0.6, 1);
        }
        const im = new THREE.InstancedMesh(geo, mats.studs, pos.length);
        pos.forEach(([s, w], i) => { const fr = path.main(s); im.setMatrixAt(i, basis(fr.T, fr.N, fr.W, fr.p.clone().addScaledVector(fr.W, w).addScaledVector(fr.N, lay.t / 2))); });
        im.castShadow = true; im.visible = st.vis.studs; root.add(tag(im, 'studs'));
      }
    }
  }

  // Schnalle
  const bk = buildBuckle(st, lay, path, mats, extra.plateTex);
  bk.visible = st.vis.buckle; root.add(bk);
  return root;
}

// ---------- Torso (Avatar) ----------
// Koordinatensystem im Modus 'getragen' (aus makePath):
//   +Z = Vorne (Schnalle bei (0, 0, +eb), Steg Cb, Hosenknopf & Reißverschluss/Fly)
//   −Z = Hinten (Wirbelsäule / Lendenhohlkreuz, Gesäß, Sattelnaht & Gesäßtaschen)
//   +X = Linke Hüfte des Trägers (vom Betrachter vorne rechts; Riemen läuft ab Steg nach +X)
//   −X = Rechte Hüfte des Trägers (vom Betrachter vorne links; Schnallenrahmen ragt nach −X)
//   +Y = Nach oben (Rumpf / Brustkorb bis y = +320, Gürtelzone −hw..+hw, Oberschenkel bis y = −345)

const TORSO_SHAPE_PRESETS = {
  neutral: {
    waistNarrow: 0.042,
    ribWidth: 0.058,
    chestDepth: 0.068,
    bustSplit: 0.16,
    lumbarHollow: 0.088,
    backThoracic: 0.054,
    hipFlare: 0.086,
    gluteDepth: 0.172,
    gluteCleft: 0.36,
    abdomen: 0.024,
    lowerBelly: 0.024,
    thighRx: 0.438,
    thighRz: 0.555,
    thighTaper: 0.84,
    thighSpread: 0.482,
  },
  feminin: {
    waistNarrow: 0.098,
    ribWidth: -0.008,
    chestDepth: 0.128,
    bustSplit: 0.42,
    lumbarHollow: 0.118,
    backThoracic: 0.046,
    hipFlare: 0.168,
    gluteDepth: 0.238,
    gluteCleft: 0.44,
    abdomen: 0.018,
    lowerBelly: 0.022,
    thighRx: 0.462,
    thighRz: 0.575,
    thighTaper: 0.79,
    thighSpread: 0.492,
  },
  maskulin: {
    waistNarrow: -0.006,
    ribWidth: 0.138,
    chestDepth: 0.094,
    bustSplit: 0.14,
    lumbarHollow: 0.074,
    backThoracic: 0.068,
    hipFlare: 0.032,
    gluteDepth: 0.118,
    gluteCleft: 0.30,
    abdomen: 0.022,
    lowerBelly: 0.016,
    thighRx: 0.452,
    thighRz: 0.585,
    thighTaper: 0.88,
    thighSpread: 0.478,
  },
};

const TORSO_STYLE_CACHE = new Map();
let _torsoFallbackMat = null;

function seededNoise(i, j) {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function drawStitchPath(ctx, pts, color, width, dash = [5.5, 3.2], shadow = 'rgba(10,14,22,0.45)') {
  if (pts.length < 2) return;
  const trace = () => {
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (shadow) {
    ctx.setLineDash([]);
    ctx.strokeStyle = shadow;
    ctx.lineWidth = width + 1.4;
    trace();
    ctx.stroke();
  }
  ctx.setLineDash(dash);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  trace();
  ctx.stroke();
  ctx.restore();
}

function makeJeansTrouserTextures() {
  if (typeof document === 'undefined') return { map: null, bumpMap: null, loopMap: null };
  const S = 1024;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');

  const bcv = document.createElement('canvas');
  bcv.width = bcv.height = S;
  const bctx = bcv.getContext('2d');

  // Grundton: sattes dunkles Indigo-Denim (#28374d) mit sanftem Oberschenkel-/Gesäß-Wash
  ctx.fillStyle = '#26354b';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // Sanfte anatomische Indigo-Aufhellungen auf Oberschenkelvorderseite & Gesäßwölbung
  const washSpots = [
    [0.16, 0.62, 0.13, 0.34, 'rgba(66, 92, 128, 0.28)'],
    [0.34, 0.62, 0.13, 0.34, 'rgba(66, 92, 128, 0.28)'],
    [0.64, 0.42, 0.12, 0.20, 'rgba(64, 89, 124, 0.24)'],
    [0.86, 0.42, 0.12, 0.20, 'rgba(64, 89, 124, 0.24)'],
  ];
  for (const [ux, uy, rx, ry, col] of washSpots) {
    ctx.save();
    ctx.translate(ux * S, uy * S);
    ctx.scale(rx * S, ry * S);
    const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(38, 53, 75, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Feiner 3x1-Denim-Köper (diagonaler Twill + Kettfaden-Slub) auf kleinem Kachel-Pattern
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const tctx = tile.getContext('2d');
  const btile = document.createElement('canvas');
  btile.width = btile.height = 64;
  const btctx = btile.getContext('2d');
  btctx.fillStyle = '#808080';
  btctx.fillRect(0, 0, 64, 64);

  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const tw = (x + y * 2) & 3;
      const slub = (seededNoise(x, y * 0.35) - 0.5) * 14 + (seededNoise(x * 0.2, y) - 0.5) * 10;
      const dv = (tw === 0 ? 13 : tw === 1 ? 4 : tw === 2 ? -8 : -12) + slub;
      if (dv > 0) {
        tctx.fillStyle = `rgba(148, 174, 212, ${(dv / 155).toFixed(3)})`;
      } else {
        tctx.fillStyle = `rgba(12, 18, 28, ${(-dv / 120).toFixed(3)})`;
      }
      tctx.fillRect(x, y, 1, 1);
      const bv = Math.max(0, Math.min(255, Math.round(128 + dv * 1.35)));
      btctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      btctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = bctx.createPattern(btile, 'repeat');
  bctx.fillRect(0, 0, S, S);

  // Canvas-Y-Konvention: Canvas y=0 entspricht UV v=1 (oben am Bund), y=S entspricht UV v=0 (Oberschenkelende)
  const Y = (v) => (1 - v) * S;
  const X = (u) => u * S;
  const GOLD = '#d59c43';
  const GOLD_DIM = '#b8812f';
  const SEAM_DARK = 'rgba(11, 17, 27, 0.65)';

  // 1. Hosenbund (v = 0.88 .. 1.00)
  const yWbBot = Y(0.88);
  const wbGrad = ctx.createLinearGradient(0, 0, 0, yWbBot + 10);
  wbGrad.addColorStop(0, 'rgba(16, 23, 35, 0.25)');
  wbGrad.addColorStop(0.82, 'rgba(20, 29, 44, 0.14)');
  wbGrad.addColorStop(1, 'rgba(8, 12, 20, 0.52)');
  ctx.fillStyle = wbGrad;
  ctx.fillRect(0, 0, S, yWbBot + 6);

  bctx.strokeStyle = '#4a4a4a';
  bctx.lineWidth = 5;
  bctx.beginPath();
  bctx.moveTo(0, yWbBot);
  bctx.lineTo(S, yWbBot);
  bctx.stroke();

  drawStitchPath(ctx, [[0, Y(0.986)], [S, Y(0.986)]], GOLD, 2.0, [6, 3.2]);
  drawStitchPath(ctx, [[0, Y(0.892)], [S, Y(0.892)]], GOLD, 2.1, [6, 3.2]);

  // 2. Seiten- & Innenbeinnähte (u = 0, 0.5, 1.0)
  for (const uSeam of [0.002, 0.5, 0.998]) {
    const xs = X(uSeam);
    ctx.strokeStyle = SEAM_DARK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(xs, yWbBot);
    ctx.lineTo(xs, S);
    ctx.stroke();
    bctx.strokeStyle = '#4c4c4c';
    bctx.lineWidth = 4;
    bctx.beginPath();
    bctx.moveTo(xs, yWbBot);
    bctx.lineTo(xs, S);
    bctx.stroke();
    drawStitchPath(ctx, [[xs + (uSeam < 0.6 ? 3.5 : -3.5), yWbBot + 2], [xs + (uSeam < 0.6 ? 3.5 : -3.5), Y(0.68)]], GOLD_DIM, 1.6, [5, 3.2]);
  }

  // 3. Vorderhose (Mitte bei u = 0.25): Hosenschlitz (Fly) mit J-Naht
  const xFront = X(0.25);
  ctx.strokeStyle = SEAM_DARK;
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(xFront, yWbBot);
  ctx.lineTo(xFront, Y(0.49));
  ctx.stroke();
  bctx.strokeStyle = '#444444';
  bctx.lineWidth = 4;
  bctx.beginPath();
  bctx.moveTo(xFront, yWbBot);
  bctx.lineTo(xFront, Y(0.49));
  bctx.stroke();

  // Klassische doppelte J-Kurve auf der linken Trägerseite (+X → u > 0.25)
  for (const [du, dv] of [[0.030, 0], [0.024, 0.008]]) {
    const jPts = [];
    for (let k = 0; k <= 18; k++) {
      const t = k / 18;
      let u, v;
      if (t < 0.68) {
        const s = t / 0.68;
        u = 0.25 + du;
        v = 0.878 - s * 0.27;
      } else {
        const a = ((t - 0.68) / 0.32) * (Math.PI / 2);
        u = 0.25 + du * Math.cos(a);
        v = 0.608 - (0.068 + dv) * Math.sin(a);
      }
      jPts.push([X(u), Y(v)]);
    }
    drawStitchPath(ctx, jPts, GOLD, 1.9, [5.4, 3.0]);
    bctx.strokeStyle = '#a8a8a8';
    bctx.lineWidth = 2;
    bctx.beginPath();
    jPts.forEach(([px, py], i) => (i ? bctx.lineTo(px, py) : bctx.moveTo(px, py)));
    bctx.stroke();
  }
  // Riegelnaht (Bartack) unten am Fly
  drawStitchPath(ctx, [[X(0.247), Y(0.556)], [X(0.262), Y(0.548)]], GOLD, 3.2, [10, 1]);

  // 4. Vordere Eingrifftaschen (Scoop Pockets links & rechts) + Münztasche rechts (−X → u ∈ [0.035..0.12])
  // Münztasche (rechts des Trägers, u < 0.25)
  {
    const c0 = X(0.036), c1 = X(0.118), cy0 = Y(0.848), cy1 = Y(0.752);
    ctx.fillStyle = 'rgba(24, 35, 52, 0.42)';
    ctx.fillRect(c0, cy0, c1 - c0, cy1 - cy0);
    ctx.strokeStyle = SEAM_DARK;
    ctx.lineWidth = 3;
    ctx.strokeRect(c0, cy0, c1 - c0, cy1 - cy0);
    drawStitchPath(ctx, [[c0 + 2, cy0 + 4], [c1 - 2, cy0 + 4]], GOLD, 1.7);
    drawStitchPath(ctx, [[c0 + 2, cy0 + 9], [c1 - 2, cy0 + 9]], GOLD, 1.6);
    drawStitchPath(ctx, [[c0 + 3, cy0 + 2], [c0 + 3, cy1 - 2], [c1 - 3, cy1 - 2], [c1 - 3, cy0 + 2]], GOLD_DIM, 1.6);
  }

  const drawScoopPocket = (uTop, uSide) => {
    const pts1 = [], pts2 = [];
    for (let k = 0; k <= 20; k++) {
      const a = (k / 20) * (Math.PI / 2);
      const u = uTop + (uSide - uTop) * Math.sin(a);
      const v = 0.728 + (0.878 - 0.728) * Math.cos(a);
      pts1.push([X(u), Y(v)]);
      const sgn = uSide < uTop ? 1 : -1;
      pts2.push([X(u + sgn * 0.0055), Y(v - 0.009)]);
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(8, 13, 22, 0.78)';
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    pts1.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.stroke();
    ctx.restore();

    bctx.strokeStyle = '#383838';
    bctx.lineWidth = 5.5;
    bctx.beginPath();
    pts1.forEach(([px, py], i) => (i ? bctx.lineTo(px, py) : bctx.moveTo(px, py)));
    bctx.stroke();

    drawStitchPath(ctx, pts1, GOLD, 1.9);
    drawStitchPath(ctx, pts2, GOLD, 1.75);

    // Kleine Kupfernieten an den Taschenecken
    for (const [rx, ry] of [pts1[1], pts1[pts1.length - 2]]) {
      ctx.fillStyle = '#3a2216';
      ctx.beginPath(); ctx.arc(rx, ry, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c87e4f';
      ctx.beginPath(); ctx.arc(rx, ry, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f0b88d';
      ctx.beginPath(); ctx.arc(rx - 0.8, ry - 0.8, 1.1, 0, Math.PI * 2); ctx.fill();
    }
  };
  drawScoopPocket(0.135, 0.006);
  drawScoopPocket(0.365, 0.494);

  // 5. Hinterhose (Mitte bei u = 0.75): Mittelnaht, V-Sattel (Yoke) & 2 aufgesetzte 5-Eck-Gesäßtaschen
  const xBack = X(0.75);
  ctx.strokeStyle = SEAM_DARK;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(xBack, yWbBot);
  ctx.lineTo(xBack, Y(0.47));
  ctx.stroke();
  drawStitchPath(ctx, [[xBack - 3.5, yWbBot + 2], [xBack - 3.5, Y(0.48)]], GOLD, 1.75);
  drawStitchPath(ctx, [[xBack + 3.5, yWbBot + 2], [xBack + 3.5, Y(0.48)]], GOLD, 1.75);

  // V-förmige Sattelnaht (Rear Yoke)
  const yoke1 = [[X(0.502), Y(0.838)], [X(0.75), Y(0.768)], [X(0.998), Y(0.838)]];
  const yoke2 = [[X(0.502), Y(0.827)], [X(0.75), Y(0.757)], [X(0.998), Y(0.827)]];
  ctx.strokeStyle = SEAM_DARK;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  yoke1.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
  bctx.strokeStyle = '#424242';
  bctx.lineWidth = 5;
  bctx.beginPath();
  yoke1.forEach(([px, py], i) => (i ? bctx.lineTo(px, py) : bctx.moveTo(px, py)));
  bctx.stroke();
  drawStitchPath(ctx, yoke1, GOLD, 1.9);
  drawStitchPath(ctx, yoke2, GOLD, 1.85);

  // Zwei 5-eckige aufgesetzte Gesäßtaschen
  const drawBackPocket = (u0, u1) => {
    const um = (u0 + u1) / 2;
    const vTop = 0.735, vSide = 0.578, vTip = 0.522;
    const outer = [
      [X(u0), Y(vTop)],
      [X(u1), Y(vTop)],
      [X(u1 - 0.007), Y(vSide)],
      [X(um), Y(vTip)],
      [X(u0 + 0.007), Y(vSide)],
      [X(u0), Y(vTop)],
    ];
    const du = 0.0055, dv = 0.009;
    const inner = [
      [X(u0 + du), Y(vTop - dv)],
      [X(u1 - du), Y(vTop - dv)],
      [X(u1 - 0.007 - du), Y(vSide + dv * 0.5)],
      [X(um), Y(vTip + dv * 1.1)],
      [X(u0 + 0.007 + du), Y(vSide + dv * 0.5)],
      [X(u0 + du), Y(vTop - dv)],
    ];

    // Taschenschatten + leicht erhabener Indigo-Patch
    ctx.save();
    ctx.shadowColor = 'rgba(6, 10, 18, 0.72)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(42, 59, 83, 0.55)';
    ctx.beginPath();
    outer.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.fill();
    ctx.restore();

    bctx.fillStyle = '#969696';
    bctx.beginPath();
    outer.forEach(([px, py], i) => (i ? bctx.lineTo(px, py) : bctx.moveTo(px, py)));
    bctx.fill();
    bctx.strokeStyle = '#3c3c3c';
    bctx.lineWidth = 4;
    bctx.stroke();

    // Obere Taschenkante doppelt abgesteppt + dezente Ziernaht
    drawStitchPath(ctx, [[X(u0 + 0.003), Y(vTop - 0.016)], [X(u1 - 0.003), Y(vTop - 0.016)]], GOLD, 1.75);
    drawStitchPath(ctx, outer, GOLD, 1.85);
    drawStitchPath(ctx, inner, GOLD_DIM, 1.65);

    const arcPts = [];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      const u = u0 + 0.006 + (u1 - u0 - 0.012) * t;
      const dip = Math.abs(t - 0.5) * 2;
      const v = 0.625 + 0.028 * Math.sin(dip * Math.PI * 0.75) - (1 - dip) * 0.014;
      arcPts.push([X(u), Y(v)]);
    }
    drawStitchPath(ctx, arcPts, GOLD_DIM, 1.5, [4.8, 3.0]);
  };
  drawBackPocket(0.578, 0.706);
  drawBackPocket(0.794, 0.922);

  // Separate schmale Textur für die 5 Hosen-Gürtelschlaufen (Denim + beidseitige Steppnaht)
  const lcv = document.createElement('canvas');
  lcv.width = 64; lcv.height = 128;
  const lctx = lcv.getContext('2d');
  lctx.fillStyle = '#26354b';
  lctx.fillRect(0, 0, 64, 128);
  lctx.fillStyle = lctx.createPattern(tile, 'repeat');
  lctx.fillRect(0, 0, 64, 128);
  drawStitchPath(lctx, [[11, 2], [11, 126]], GOLD, 2.4, [6, 3.5]);
  drawStitchPath(lctx, [[53, 2], [53, 126]], GOLD, 2.4, [6, 3.5]);

  const mkTex = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    return t;
  };
  return {
    map: mkTex(cv, true),
    bumpMap: mkTex(bcv, false),
    loopMap: mkTex(lcv, true),
  };
}

function makeCottonShirtTexture(baseHex, isDressShirt) {
  if (typeof document === 'undefined') return { map: null, bumpMap: null };
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);

  // Feine Baumwoll-Melange / Popeline-Struktur
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const tctx = tile.getContext('2d');
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const n = (seededNoise(x * 1.3, y * 1.7) - 0.5) * (isDressShirt ? 7 : 13);
      const knit = isDressShirt ? (((x + y) & 1) ? 2.5 : -2.5) : ((x & 1) ? 3 : -3);
      const v = n + knit;
      tctx.fillStyle = v >= 0
        ? `rgba(255,255,255,${(v / 190).toFixed(3)})`
        : `rgba(30,36,46,${(-v / 175).toFixed(3)})`;
      tctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, S, S);

  // Dezente Seitennähte bei u = 0 / 0.5
  for (const u of [0.002, 0.5, 0.998]) {
    ctx.strokeStyle = 'rgba(80, 90, 106, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(u * S, 0);
    ctx.lineTo(u * S, S);
    ctx.stroke();
  }

  // Bei Anzughemd: feine vordere Knopfleiste (u = 0.25) mit kleinen Perlmuttknöpfen + Rückenabnäher
  if (isDressShirt) {
    const xf = 0.25 * S, pw = 13;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(xf - pw / 2, 0, pw, S);
    ctx.strokeStyle = 'rgba(110, 122, 142, 0.34)';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(xf - pw / 2, -2, pw, S + 4);
    for (const vy of [0.22, 0.50, 0.78]) {
      const py = vy * S;
      ctx.fillStyle = 'rgba(120, 132, 150, 0.35)';
      ctx.beginPath(); ctx.arc(xf, py + 1, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(xf, py, 3.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(145, 156, 174, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    for (const ud of [0.67, 0.83]) {
      ctx.strokeStyle = 'rgba(105, 118, 138, 0.18)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ud * S, S * 0.22);
      ctx.lineTo(ud * S, S);
      ctx.stroke();
    }
  }

  // Sanfter Einfallschatten ganz unten am Hosenbund-Einsteckrand (v -> 0 => y -> S)
  const tuckGrad = ctx.createLinearGradient(0, S - 36, 0, S);
  tuckGrad.addColorStop(0, 'rgba(20, 26, 36, 0)');
  tuckGrad.addColorStop(1, 'rgba(20, 26, 36, 0.24)');
  ctx.fillStyle = tuckGrad;
  ctx.fillRect(0, S - 36, S, 36);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return { map: tex };
}

function makeSuitTrouserTextures() {
  if (typeof document === 'undefined') return { map: null, bumpMap: null };
  const S = 1024;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');

  const bcv = document.createElement('canvas');
  bcv.width = bcv.height = S;
  const bctx = bcv.getContext('2d');

  ctx.fillStyle = '#25272d';
  ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // Feines Kammgarn-Wollgewebe (Tropical / feiner Fischgrat)
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const tctx = tile.getContext('2d');
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const hb = ((x >> 2) & 1) ? ((x + y) & 3) : ((x - y + 64) & 3);
      const n = (seededNoise(x, y) - 0.5) * 8 + (hb === 0 ? 5 : hb === 2 ? -5 : 0);
      tctx.fillStyle = n >= 0
        ? `rgba(180,188,205,${(n / 185).toFixed(3)})`
        : `rgba(8,9,12,${(-n / 150).toFixed(3)})`;
      tctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, S, S);

  const Y = (v) => (1 - v) * S;
  const X = (u) => u * S;

  // Bundnaht (v = 0.88)
  ctx.strokeStyle = 'rgba(10, 11, 15, 0.72)';
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(0, Y(0.88)); ctx.lineTo(S, Y(0.88)); ctx.stroke();
  bctx.strokeStyle = '#4e4e4e';
  bctx.lineWidth = 4;
  bctx.beginPath(); bctx.moveTo(0, Y(0.88)); bctx.lineTo(S, Y(0.88)); bctx.stroke();

  // Verdeckter Anzug-Reißverschluss (u = 0.25) + französische Schrägtaschen + Paspel-Gesäßtaschen
  ctx.strokeStyle = 'rgba(10, 11, 15, 0.65)';
  ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.moveTo(X(0.25), Y(0.88)); ctx.lineTo(X(0.25), Y(0.50)); ctx.stroke();
  drawStitchPath(ctx, [[X(0.273), Y(0.878)], [X(0.273), Y(0.59)], [X(0.25), Y(0.53)]], '#353842', 1.5, [4, 3], null);

  // Schrägtaschen vorne
  for (const [uTop, uSide] of [[0.065, 0.008], [0.435, 0.492]]) {
    ctx.strokeStyle = 'rgba(8, 9, 13, 0.78)';
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(X(uTop), Y(0.875)); ctx.lineTo(X(uSide), Y(0.69)); ctx.stroke();
  }

  // Paspelierte Gesäßtaschen mit Knopf
  for (const [u0, u1] of [[0.59, 0.695], [0.805, 0.91]]) {
    const wy = Y(0.755), xm = X((u0 + u1) / 2);
    ctx.fillStyle = '#1b1d22';
    ctx.fillRect(X(u0), wy - 4, X(u1) - X(u0), 8);
    ctx.strokeStyle = '#383c46';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(X(u0), wy - 4, X(u1) - X(u0), 8);
    ctx.fillStyle = '#16171b';
    ctx.beginPath(); ctx.arc(xm, wy + 11, 4.2, 0, Math.PI * 2); ctx.fill();
  }

  // Scharfe Bügelfalten (vorne & hinten mittig auf jedem Hosenbein: u = 0.125, 0.375, 0.625, 0.875)
  for (const uc of [0.125, 0.375, 0.625, 0.875]) {
    const xc = X(uc);
    const cg = ctx.createLinearGradient(xc - 7, 0, xc + 7, 0);
    cg.addColorStop(0, 'rgba(255,255,255,0)');
    cg.addColorStop(0.45, 'rgba(195,204,224,0.16)');
    cg.addColorStop(0.55, 'rgba(8,9,12,0.34)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.fillRect(xc - 7, Y(0.81), 14, S - Y(0.81));

    bctx.strokeStyle = '#b4b4b4';
    bctx.lineWidth = 2.6;
    bctx.beginPath(); bctx.moveTo(xc, Y(0.80)); bctx.lineTo(xc, S); bctx.stroke();
  }

  const mkTex = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    return t;
  };
  return { map: mkTex(cv, true), bumpMap: mkTex(bcv, false) };
}

function makeMannequinTexture() {
  if (typeof document === 'undefined') return { map: null };
  const S = 1024;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = '#d5c7b8';
  ctx.fillRect(0, 0, S, S);

  // Feines Schneiderbüsten-Leinengewebe
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const tctx = tile.getContext('2d');
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const wv = ((x & 1) ^ (y & 1)) ? 4 : -4;
      const n = (seededNoise(x, y) - 0.5) * 9 + wv;
      tctx.fillStyle = n >= 0
        ? `rgba(255,250,242,${(n / 180).toFixed(3)})`
        : `rgba(92,76,60,${(-n / 180).toFixed(3)})`;
      tctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.fillStyle = ctx.createPattern(tile, 'repeat');
  ctx.fillRect(0, 0, S, S);

  // Dezente CLO-3D / Atelier-Konstruktionsnähte (Vordere/Hintere Mitte, Wiener Nähte / Princess Seams, Hüftlinie)
  const drawTape = (x0, y0, x1, y1, alpha = 0.34, w = 2.2) => {
    ctx.strokeStyle = `rgba(92, 79, 67, ${alpha})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };
  // Vertikale Konstruktionslinien: Seitennähte (0, 0.5), Vordere Mitte (0.25), Hintere Mitte (0.75)
  for (const u of [0.002, 0.25, 0.5, 0.75, 0.998]) drawTape(u * S, 0, u * S, S, 0.36, 2.3);
  // Princess-Nähte (0.125, 0.375, 0.625, 0.875) gestrichelt wie Schneider-Markierband
  ctx.save();
  ctx.setLineDash([7, 4]);
  for (const u of [0.125, 0.375, 0.625, 0.875]) drawTape(u * S, 0, u * S, S, 0.24, 1.6);
  // Horizontale Balance-Linie an der Hüfte
  drawTape(0, S * 0.36, S, S * 0.36, 0.24, 1.7);
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return { map: tex };
}

function getTorsoStyleMaterials(style, fallbackMat) {
  if (style === 'minimal') {
    if (fallbackMat) return { shirt: fallbackMat, trousers: fallbackMat, loop: fallbackMat, cap: fallbackMat, button: fallbackMat };
    if (!_torsoFallbackMat) _torsoFallbackMat = new THREE.MeshStandardMaterial({ color: '#5f636b', roughness: 0.85 });
    return { shirt: _torsoFallbackMat, trousers: _torsoFallbackMat, loop: _torsoFallbackMat, cap: _torsoFallbackMat, button: _torsoFallbackMat };
  }
  let entry = TORSO_STYLE_CACHE.get(style);
  if (entry) return entry;

  if (style === 'anzug') {
    const tr = makeSuitTrouserTextures();
    const sh = makeCottonShirtTexture('#edf1f6', true);
    const trousers = new THREE.MeshPhysicalMaterial({
      color: tr.map ? '#ffffff' : '#25272d',
      map: tr.map,
      bumpMap: tr.bumpMap,
      bumpScale: 0.65,
      roughness: 0.76,
      metalness: 0.02,
      sheen: 0.28,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color('#474c59'),
    });
    const shirt = new THREE.MeshPhysicalMaterial({
      color: sh.map ? '#ffffff' : '#edf1f6',
      map: sh.map,
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.22,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#ffffff'),
    });
    const cap = new THREE.MeshStandardMaterial({ color: '#d5c7b8', roughness: 0.78, metalness: 0.02 });
    const button = new THREE.MeshStandardMaterial({ color: '#2b2d34', roughness: 0.35, metalness: 0.15 });
    entry = { shirt, trousers, loop: trousers, cap, button };
  } else if (style === 'mannequin') {
    const mq = makeMannequinTexture();
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: mq.map ? '#ffffff' : '#d5c7b8',
      map: mq.map,
      roughness: 0.78,
      metalness: 0.02,
      sheen: 0.18,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color('#efe4d6'),
    });
    entry = { shirt: bodyMat, trousers: bodyMat, loop: bodyMat, cap: bodyMat, button: bodyMat };
  } else {
    // 'jeans' (Standard): T-Shirt (#dfe2e6) + Dark Indigo Denim (#28374d) mit Topstitching + Messingknopf
    const tr = makeJeansTrouserTextures();
    const sh = makeCottonShirtTexture('#dfe2e6', false);
    const trousers = new THREE.MeshPhysicalMaterial({
      color: tr.map ? '#ffffff' : '#28374d',
      map: tr.map,
      bumpMap: tr.bumpMap,
      bumpScale: 0.95,
      roughness: 0.88,
      metalness: 0.02,
      sheen: 0.24,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color('#4a6182'),
    });
    const loop = tr.loopMap
      ? new THREE.MeshPhysicalMaterial({
          color: '#ffffff',
          map: tr.loopMap,
          roughness: 0.88,
          metalness: 0.02,
          sheen: 0.22,
          sheenRoughness: 0.78,
          sheenColor: new THREE.Color('#4a6182'),
        })
      : trousers;
    const shirt = new THREE.MeshPhysicalMaterial({
      color: sh.map ? '#ffffff' : '#dfe2e6',
      map: sh.map,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.28,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color('#f4f6f8'),
    });
    const cap = new THREE.MeshStandardMaterial({ color: '#d5c7b8', roughness: 0.78, metalness: 0.02 });
    const button = new THREE.MeshStandardMaterial({ color: '#b9935a', roughness: 0.34, metalness: 0.86 });
    entry = { shirt, trousers, loop, cap, button };
  }
  TORSO_STYLE_CACHE.set(style, entry);
  return entry;
}

// Berechnet glatte Vertex-Normalen über räumlich verschweißte 3D-Positionen, damit
// UV-Nähte (u=0 / u=1) sowie der Übergang Becken → Oberschenkel komplett nahtlos schattieren.
function computeWeldedNormals(geo) {
  const pos = geo.attributes.position;
  const idx = geo.index;
  const count = pos.count;
  const buckets = new Map();
  const vBucket = new Int32Array(count);
  const acc = [];

  for (let i = 0; i < count; i++) {
    const kx = Math.round(pos.getX(i) * 20);
    const ky = Math.round(pos.getY(i) * 20);
    const kz = Math.round(pos.getZ(i) * 20);
    const key = `${kx},${ky},${kz}`;
    let bi = buckets.get(key);
    if (bi === undefined) {
      bi = acc.length / 3;
      buckets.set(key, bi);
      acc.push(0, 0, 0);
    }
    vBucket[i] = bi;
  }

  const pA = V(), pB = V(), pC = V(), cb = V(), ab = V();
  const nTri = idx ? idx.count : count;
  for (let i = 0; i < nTri; i += 3) {
    const a = idx ? idx.getX(i) : i;
    const b = idx ? idx.getX(i + 1) : i + 1;
    const c = idx ? idx.getX(i + 2) : i + 2;
    pA.fromBufferAttribute(pos, a);
    pB.fromBufferAttribute(pos, b);
    pC.fromBufferAttribute(pos, c);
    cb.subVectors(pC, pB);
    ab.subVectors(pA, pB);
    cb.cross(ab);
    for (const v of [a, b, c]) {
      const o = vBucket[v] * 3;
      acc[o] += cb.x;
      acc[o + 1] += cb.y;
      acc[o + 2] += cb.z;
    }
  }

  const nrm = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const o = vBucket[i] * 3;
    let nx = acc[o], ny = acc[o + 1], nz = acc[o + 2];
    const l = Math.hypot(nx, ny, nz) || 1;
    nrm[i * 3] = nx / l;
    nrm[i * 3 + 1] = ny / l;
    nrm[i * 3 + 2] = nz / l;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
}

function wrapPi(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function buildTorso(lay, mat, opts = {}) {
  const cfgObj = typeof opts === 'string' ? { style: opts } : (opts || {});
  const rawStyle = cfgObj.style || 'jeans';
  const style = ['jeans', 'anzug', 'mannequin', 'minimal'].includes(rawStyle) ? rawStyle : 'jeans';
  const rawShape = cfgObj.shape || 'neutral';
  const shape = TORSO_SHAPE_PRESETS[rawShape] ? rawShape : 'neutral';
  const P = TORSO_SHAPE_PRESETS[shape];
  const isClothed = style === 'jeans' || style === 'anzug';

  const mats = getTorsoStyleMaterials(style, mat);
  const wire = !!(mat && mat.wireframe);
  if (style !== 'minimal') {
    for (const m of new Set([mats.shirt, mats.trousers, mats.loop, mats.cap, mats.button])) m.wireframe = wire;
  }

  // Exakte Gürtel-Kontaktellipse (ri, rj): Riemen-Innenseite liegt auf der Hauptstrecke bei (ea − t/2, eb − t/2).
  const ri = Math.max(42, lay.ea - lay.t / 2 - 0.45);
  const rj = Math.max(34, lay.eb - lay.t / 2 - 0.45);
  const hw = lay.W / 2;
  const wbTop = hw + 3.8;
  const wbBot = -hw - 4.0;

  // Bogenlängen-Tabelle entlang der Trage-Ellipse (q = 0 → Vorne +Z, q = +π/2 → Links +X, q = π → Hinten −Z)
  const K = 256;
  const arcAt = new Float64Array(K + 1);
  let accArc = 0, px0 = 0, pz0 = lay.eb;
  for (let k = 1; k <= K; k++) {
    const q = (k / K) * Math.PI * 2;
    const x = lay.ea * Math.sin(q), z = lay.eb * Math.cos(q);
    accArc += Math.hypot(x - px0, z - pz0);
    px0 = x; pz0 = z;
    arcAt[k] = accArc;
  }
  const arcScale = lay.Pe / Math.max(1e-6, accArc);
  for (let k = 1; k <= K; k++) arcAt[k] *= arcScale;

  // Vorzeichenbehaftete Bogenlänge s ∈ [−Pe/2, +Pe/2] ab Steg (theta = 0 → s = 0)
  const signedArcOf = (theta) => {
    const w = wrapPi(theta);
    const q = w >= 0 ? w : w + Math.PI * 2;
    const fk = clamp((q / (Math.PI * 2)) * K, 0, K - 0.0001);
    const i0 = fk | 0, u = fk - i0;
    const s = arcAt[i0] * (1 - u) + arcAt[i0 + 1] * u;
    return w >= 0 ? s : s - lay.Pe;
  };
  const thetaAtArc = (sTarget) => {
    let s = ((sTarget % lay.Pe) + lay.Pe) % lay.Pe;
    let lo = 0, hi = K;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (arcAt[m] < s) lo = m; else hi = m;
    }
    const u = (s - arcAt[lo]) / Math.max(1e-6, arcAt[hi] - arcAt[lo]);
    return ((lo + u) / K) * Math.PI * 2;
  };

  // Lokale Stoff-Nachgiebigkeit direkt hinter dem gefalteten Umschlag (0..F), Steg & Schlaufe,
  // damit der Riemen rundum (85 % des Umfangs) auf 0.45 mm satt anliegt UND der doppelte Umschlag nirgends clippt.
  const flapRecess = (theta, y) => {
    const wy = 1 - smoothstep(hw + 4, hw + 36, Math.abs(y));
    if (wy <= 0.0001) return 0;
    const s = signedArcOf(theta);
    const wFlap = smoothstep(-26, -9, s) * (1 - smoothstep(lay.F + 14, lay.F + 36, s));
    const wKeep2 = smoothstep(lay.F + 4, lay.F + 18, s) * (1 - smoothstep(lay.F + 68, lay.F + 94, s));
    return wy * (wFlap * (2 * lay.r + 3.1) + wKeep2 * 2.6);
  };

  // Anatomischer Rumpf- & Becken-Querschnitt für y ∈ [yCrotch .. +320]
  const yTop = 320;
  const yNeckSeam = 304;
  const yCrotch = -160;

  const bodyCrossSection = (y, theta, partMode) => {
    const st = Math.sin(theta), ct = Math.cos(theta);
    let sx = 1.0, sz = 1.0, dzShift = 0, radExtra = 0;

    if (y > hw) {
      const dy = y - hw;
      const u = clamp(dy / Math.max(40, 304 - hw), 0, 1);

      // Tailleneinzug oberhalb des Gürtels + Brustkorb-/Lat-Aufweitung nach oben
      const waistPinch = Math.sin(clamp(u / 0.44, 0, 1) * Math.PI) * (1 - smoothstep(0.32, 0.72, u));
      const ribExpand = smoothstep(0.20, 0.76, u) * (1 - 0.16 * smoothstep(0.84, 1.0, u));
      sx = 1.0 - P.waistNarrow * waistPinch + P.ribWidth * ribExpand;

      // Sanfte obere Schulter-/Hals-Verjüngung ab y > 282 bis zur geschlossenen Kappe bei y = 320
      const topRound = smoothstep(278, yTop, y);
      const neckScale = 1 - 0.56 * (topRound * topRound);
      sx *= neckScale;
      sz *= 1 - 0.52 * (topRound * topRound);

      if (ct >= 0) {
        // Vorderseite (+Z): Bauchkontur + Brustkorb / Pektoralis
        const abd = P.abdomen * Math.sin(clamp(u / 0.36, 0, 1) * Math.PI) * (ct ** 1.4);
        const bilateral = 1 - P.bustSplit + P.bustSplit * (Math.sin(Math.min(Math.PI, Math.abs(theta) * 2.15)) ** 2);
        const chest = P.chestDepth * smoothstep(0.26, 0.74, u) * (1 - 0.32 * smoothstep(0.85, 1.0, u)) * (ct ** 1.35) * bilateral;
        dzShift += rj * (abd + chest);
      } else {
        // Rückseite (−Z): Natürliches Lendenhohlkreuz (y ~ +40..+145) & Brustwirbelsäulen-/Schulterblattwölbung
        const backness = (-ct) ** 1.35;
        const lordosis = Math.sin(clamp(u / 0.56, 0, 1) * Math.PI) * (1 - smoothstep(0.45, 0.80, u));
        const bAng = wrapPi(theta - Math.PI);
        const spineGroove = Math.exp(-((bAng / 0.24) ** 2)) * 0.026 * smoothstep(0.06, 0.25, u) * (1 - topRound);
        const thoracic = P.backThoracic * smoothstep(0.42, 0.82, u) * (1 - 0.35 * topRound);
        dzShift += rj * ((P.lumbarHollow * lordosis + spineGroove - thoracic) * backness);
      }

      // Eingestecktes Hemd / T-Shirt: weicher Stoffbausch + feine Drapierfalten direkt über dem Hosenbund
      if (isClothed && partMode === 'shirt') {
        const dShirt = Math.max(0, y - (wbTop - 1.2));
        const tuckIn = -1.35 * Math.exp(-dShirt / 2.2);
        const blouse = 2.15 * smoothstep(0, 6.5, dShirt) * Math.exp(-Math.max(0, dShirt - 6.5) / 24);
        const folds = (0.58 * Math.sin(7 * theta + 0.5) + 0.42 * Math.cos(11 * theta - 0.8))
          * smoothstep(1, 10, dShirt) * Math.exp(-dShirt / 46);
        radExtra += (tuckIn + blouse + folds) * (1 - topRound);
      }
    } else if (y < -hw) {
      const dy = -hw - y;
      const u = clamp(dy / Math.max(30, -hw - yCrotch), 0, 1);

      // Becken- / Darmbeinkamm- & Hüftschwung
      const hipCurve = Math.sin(Math.pow(u, 0.76) * Math.PI * 0.76);
      sx = 1.0 + P.hipFlare * hipCurve;

      if (ct >= 0) {
        // Unterbauch & Leistenbeuge bis zum vorderen Schrittpunkt
        const belly = P.lowerBelly * Math.sin(clamp(u / 0.58, 0, 1) * Math.PI) * (ct ** 1.5);
        const groinTuck = 0.42 * (u ** 1.85) * (ct ** 2.4);
        const hipFlexor = 0.036 * Math.sin(u * Math.PI * 0.88) * (ct * (st ** 2));
        dzShift += rj * (belly + hipFlexor - groinTuck);
      } else {
        // Modellierte Gesäßwölbung mit anatomischer Gesäßfalte & dezenter Gesäßkerbe (Gluteal Cleft)
        const bAng = wrapPi(theta - Math.PI);
        const backEnv = (-ct) ** 1.12;
        const gluteProfile = Math.sin(Math.pow(u, 0.80) * Math.PI * 0.93);
        const cleft = Math.exp(-((bAng / 0.21) ** 2)) * smoothstep(0.16, 0.70, u);
        const glute = P.gluteDepth * backEnv * gluteProfile * (1 - P.gluteCleft * cleft);
        const rearCrotchTuck = 0.40 * (u ** 2.15) * (Math.exp(-((bAng / 0.42) ** 2)) + 0.35 * ((-ct) ** 2.6));
        dzShift -= rj * (glute - rearCrotchTuck);
      }
    }

    // Dezenter Hosenbund-Wulst bei Jeans & Anzughose (y ∈ [wbBot .. wbTop])
    if (isClothed && partMode === 'trousers') {
      const inWb = smoothstep(wbBot - 2.2, wbBot + 1.0, y) * (1 - smoothstep(wbTop - 0.6, wbTop + 1.4, y));
      const seamLip = 0.55 * (Math.exp(-(((y - (wbBot + 1.2)) / 1.8) ** 2)) + Math.exp(-(((y - (wbTop - 1.0)) / 1.6) ** 2)));
      radExtra += inWb * 0.35 + seamLip;
    }

    let x = ri * sx * st;
    let z = rj * sz * ct + dzShift;

    let nx = st / ri, nz = ct / rj;
    const nl = Math.hypot(nx, nz) || 1;
    nx /= nl; nz /= nl;

    const recess = flapRecess(theta, y);
    const dr = radExtra - recess;
    x += nx * dr;
    z += nz * dr;
    return [x, y, z];
  };

  // UV-Höhenabbildung für die Hose: Bund stets [0.88..1.00], Becken/Taschen [0.48..0.88], Oberschenkel [0.00..0.48]
  const trouserV = (y) => {
    if (y >= wbBot) return clamp(0.88 + ((y - wbBot) / Math.max(4, wbTop - wbBot)) * 0.12, 0.88, 1.0);
    if (y >= yCrotch) return clamp(0.48 + ((y - yCrotch) / Math.max(10, wbBot - yCrotch)) * 0.40, 0.48, 0.88);
    return clamp(((y - (-345)) / Math.max(10, yCrotch - (-345))) * 0.48, 0.0, 0.48);
  };

  const N = 96; // Durch 4 teilbar: i=0 (−X rechts), i=24 (+Z vorne), i=48 (+X links), i=72 (−Z hinten), i=96 (−X)
  const thetaOfIdx = (i) => -Math.PI / 2 + (i / N) * Math.PI * 2;

  const grp = new THREE.Group();

  // ---------- 1. Oberkörper (Shirt + geschlossene Nacken-/Schulterkappe bis y = +320) ----------
  {
    const yStart = isClothed ? wbTop - 1.2 : wbTop;
    const shirtYs = [];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      // Dichtere Ringe nahe Bund (für den Hemd-Bausch) und oben am Abschluss
      const e = t < 0.35 ? (t / 0.35) * 0.18 : 0.18 + ((t - 0.35) / 0.65) * 0.82;
      shirtYs.push(yNeckSeam - e * (yNeckSeam - yStart));
    }
    const capYs = [320, 318.8, 316.5, 313.2, 309.0, yNeckSeam];

    const buildUpperBand = (ys, closedTop, partMat, vMin, vMax) => {
      const pos = [], uvs = [], idx = [];
      const cols = N + 1;
      let startRow = 0;
      if (closedTop) {
        const p0 = bodyCrossSection(ys[0], 0, 'shirt');
        const pBack = bodyCrossSection(ys[0], Math.PI, 'shirt');
        const apexZ = (p0[2] + pBack[2]) * 0.5;
        for (let i = 0; i <= N; i++) {
          pos.push(0, ys[0], apexZ);
          uvs.push(i / N, 1.0);
        }
        startRow = 1;
      }
      for (let r = startRow; r < ys.length; r++) {
        const y = ys[r];
        const vv = clamp(vMin + ((y - ys[ys.length - 1]) / Math.max(1, ys[0] - ys[ys.length - 1])) * (vMax - vMin), 0, 1);
        for (let i = 0; i <= N; i++) {
          const [x, py, z] = bodyCrossSection(y, thetaOfIdx(i), 'shirt');
          pos.push(x, py, z);
          uvs.push(i / N, vv);
        }
      }
      for (let r = 0; r < ys.length - 1; r++) {
        for (let i = 0; i < N; i++) {
          const a = r * cols + i, b = (r + 1) * cols + i, c = a + 1, d = b + 1;
          if (closedTop && r === 0) {
            idx.push(a, b, d);
          } else {
            idx.push(a, b, c, b, d, c);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      computeWeldedNormals(g);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, partMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      grp.add(mesh);
    };

    if (isClothed) {
      buildUpperBand(capYs, true, mats.cap, 0.92, 1.0);
      buildUpperBand(shirtYs, false, mats.shirt, 0.0, 0.98);
    } else {
      const allUpYs = capYs.slice(0, -1).concat(shirtYs);
      buildUpperBand(allUpYs, true, mats.shirt, 0.52, 1.0);
    }
  }

  // ---------- 2. Hose / Becken + nahtlos gegabelte Oberschenkel (y = wbTop .. −345) ----------
  {
    const pos = [], uvs = [], idx = [];
    const pelvisYs = [];
    // Bundbereich fein aufgelöst, darunter sanft abgestuft bis zum Schritt (yCrotch)
    const wbSteps = 7;
    for (let k = 0; k <= wbSteps; k++) pelvisYs.push(wbTop - (k / wbSteps) * (wbTop - wbBot));
    const hipSteps = 14;
    for (let k = 1; k <= hipSteps; k++) {
      const t = k / hipSteps;
      pelvisYs.push(wbBot - t * (wbBot - yCrotch));
    }

    const pCols = N + 1;
    // Falls mannequin/minimal: kein offener Deckel am Bund nötig, da Oberkörper direkt auf wbTop anschließt.
    // Bei Kleidung schließt ein schmaler Bund-Innenrand oben sauber unter das eingesteckte Shirt an.
    let pRow0 = 0;
    if (isClothed) {
      for (let i = 0; i <= N; i++) {
        const [x, , z] = bodyCrossSection(wbTop - 0.8, thetaOfIdx(i), 'trousers');
        pos.push(x * 0.965, wbTop - 0.6, z * 0.965);
        uvs.push(i / N, 1.0);
      }
      pRow0 = 1;
    }

    const crotchRing = new Array(N + 1);
    for (let r = 0; r < pelvisYs.length; r++) {
      const y = pelvisYs[r];
      const vv = trouserV(y);
      for (let i = 0; i <= N; i++) {
        const pt = bodyCrossSection(y, thetaOfIdx(i), 'trousers');
        // Am untersten Beckenring (r === last) exakt x = 0 an Vorder- (i=24) und Hintermitte (i=72) sichern
        if (r === pelvisYs.length - 1 && (i === 24 || i === 72)) pt[0] = 0;
        pos.push(pt[0], pt[1], pt[2]);
        uvs.push(i / N, vv);
        if (r === pelvisYs.length - 1) crotchRing[i] = pt;
      }
    }

    const totalPelvisRows = pelvisYs.length + pRow0;
    for (let r = 0; r < totalPelvisRows - 1; r++) {
      for (let i = 0; i < N; i++) {
        const a = r * pCols + i, b = (r + 1) * pCols + i, c = a + 1, d = b + 1;
        idx.push(a, b, c, b, d, c);
      }
    }

    // Sagittale Schritt-Sattelkurve S[0..M] auf x = 0 von Vorne (i=24) nach Hinten (i=72),
    // wodurch linker & rechter Oberschenkel exakt wasserdicht an das Becken anschließen.
    const M = 24;
    const zFrontCrotch = crotchRing[24][2];
    const zBackCrotch = crotchRing[72][2];
    const saddle = new Array(M + 1);
    for (let m = 0; m <= M; m++) {
      const u = m / M;
      const archDip = 8.5 * Math.sin(u * Math.PI);
      saddle[m] = [0, yCrotch - archDip, zFrontCrotch * (1 - u) + zBackCrotch * u];
    }

    // Linker Oberschenkel-Startring (LSeg = 48 außen + 24 innen = 72 Segmente, x >= 0)
    const halfN = N / 2; // 48
    const LSeg = halfN + M; // 72
    const loop0L = new Array(LSeg + 1);
    for (let j = 0; j <= halfN; j++) loop0L[j] = crotchRing[24 + j]; // Vorne (+Z) → Links (+X) → Hinten (−Z)
    for (let m = 1; m <= M; m++) loop0L[halfN + m] = saddle[M - m];  // Hinten → Schrittbogen → Vorne

    // Monotone Zielwinkel psiL[j] um die linke Beinachse für harmonischen Übergang in den elliptischen Oberschenkel
    const psiL = new Float64Array(LSeg + 1);
    for (let j = 0; j <= halfN; j++) {
      psiL[j] = 0.72 * Math.PI - (j / halfN) * 1.44 * Math.PI;
    }
    for (let m = 1; m <= M; m++) {
      psiL[halfN + m] = -0.72 * Math.PI - (m / M) * 0.56 * Math.PI;
    }

    const legRows = 16;
    const yLegEnd = -337.5;
    const yCapApex = -345.0;

    // Vorberechnung aller Ringe des linken Oberschenkels (Rechts entsteht durch exakte X-Spiegelung)
    const leftRings = [];
    for (let r = 0; r <= legRows; r++) {
      const t = r / legRows;
      const bShape = smoothstep(0, 1, Math.pow(t, 0.58));
      const yFlat = yCrotch + (yLegEnd - yCrotch) * t;
      const taper = 1 - (1 - P.thighTaper) * smoothstep(0.05, 1.0, t);
      const rx = ri * P.thighRx * taper;
      const rz = rj * P.thighRz * taper;
      // Beinmitte wandert sanft nach außen, sodass sich zwischen den Innenschenkeln ein runder U-Bogen öffnet
      const cx = ri * (P.thighSpread + 0.035 * smoothstep(0, 0.45, Math.sqrt(t)) - 0.045 * t);
      const cz = rj * (-0.035 * (1 - 0.65 * t));
      const minInnerX = t === 0 ? 0 : ri * (0.024 * Math.sqrt(t) + 0.055 * t);

      const ring = new Array(LSeg + 1);
      for (let j = 0; j <= LSeg; j++) {
        if (r === 0) {
          ring[j] = [loop0L[j][0], loop0L[j][1], loop0L[j][2]];
          continue;
        }
        const p0 = loop0L[j];
        const ang = psiL[j];
        // Leichte Quadrizeps-Fülle vorne (+sin) und sanfte Abflachung am Innenschenkel
        const cA = Math.cos(ang), sA = Math.sin(ang);
        const quadBoost = 1 + 0.045 * Math.max(0, sA) * (1 - 0.4 * t);
        const tx = cx + rx * cA;
        const tz = cz + rz * sA * quadBoost;
        const y0Shifted = p0[1] + (yLegEnd - yCrotch) * t;

        let x = p0[0] * (1 - bShape) + tx * bShape;
        const y = y0Shifted * (1 - smoothstep(0, 0.42, t)) + yFlat * smoothstep(0, 0.42, t);
        const z = p0[2] * (1 - bShape) + tz * bShape;
        if (x < minInnerX) x = minInnerX;
        ring[j] = [x, y, z];
      }
      ring[LSeg] = [ring[0][0], ring[0][1], ring[0][2]];
      leftRings.push(ring);
    }

    // Abgerundete Endkappe am Oberschenkelende (y = −337.5 .. −345)
    const capFactors = [
      [0.86, -340.6],
      [0.58, -343.2],
      [0.24, -344.6],
    ];
    const lastL = leftRings[leftRings.length - 1];
    let cxEnd = 0, czEnd = 0;
    for (let j = 0; j < LSeg; j++) { cxEnd += lastL[j][0]; czEnd += lastL[j][2]; }
    cxEnd /= LSeg; czEnd /= LSeg;

    for (const [f, yc] of capFactors) {
      const ring = new Array(LSeg + 1);
      for (let j = 0; j <= LSeg; j++) {
        ring[j] = [cxEnd + (lastL[j][0] - cxEnd) * f, yc, czEnd + (lastL[j][2] - czEnd) * f];
      }
      leftRings.push(ring);
    }

    const appendThigh = (isRight) => {
      const baseV = pos.length / 3;
      const cols = LSeg + 1;
      const nR = leftRings.length;

      for (let r = 0; r < nR; r++) {
        const srcRing = leftRings[r];
        for (let j = 0; j <= LSeg; j++) {
          let pt, u;
          if (!isRight) {
            pt = srcRing[j];
            u = j <= halfN ? 0.25 + (j / halfN) * 0.50 : 0.75 + ((j - halfN) / M) * 0.50;
          } else {
            const jL = j <= halfN ? halfN - j : LSeg + halfN - j;
            const pL = srcRing[jL];
            pt = [pL[0] === 0 ? 0 : -pL[0], pL[1], pL[2]];
            u = j <= halfN ? 0.75 + (j / halfN) * 0.50 : 1.25 + ((j - halfN) / M) * 0.50;
          }
          pos.push(pt[0], pt[1], pt[2]);
          uvs.push(u, trouserV(pt[1]));
        }
      }

      for (let r = 0; r < nR - 1; r++) {
        for (let j = 0; j < LSeg; j++) {
          const a = baseV + r * cols + j, b = a + cols, c = a + 1, d = b + 1;
          idx.push(a, b, c, b, d, c);
        }
      }

      // Mittelpunkt am unteren Oberschenkel-Abschluss (y = −345)
      const apexIdx = pos.length / 3;
      const ax = isRight ? -cxEnd : cxEnd;
      for (let j = 0; j <= LSeg; j++) {
        pos.push(ax, yCapApex, czEnd);
        uvs.push(0.5, 0.0);
      }
      const lastRowOff = baseV + (nR - 1) * cols;
      for (let j = 0; j < LSeg; j++) {
        const a = lastRowOff + j, c = a + 1, ap = apexIdx + j;
        idx.push(a, ap, c);
      }
    };

    appendThigh(false); // Linker Oberschenkel (+X)
    appendThigh(true);  // Rechter Oberschenkel (−X)

    const trGeo = new THREE.BufferGeometry();
    trGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    trGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    trGeo.setIndex(idx);
    computeWeldedNormals(trGeo);
    trGeo.computeBoundingSphere();

    const trMesh = new THREE.Mesh(trGeo, mats.trousers);
    trMesh.castShadow = true;
    trMesh.receiveShadow = true;
    grp.add(trMesh);
  }

  // ---------- 3. Hosenknopf vorne am Bund & 5 Hosen-Gürtelschlaufen (für Jeans & Anzug) ----------
  if (isClothed) {
    // Dezenter Hosenknopf mittig vorne am Bund (in der Bundmulde hinter der Schnalle, kollisionsfrei)
    const thetaBtn = -0.025;
    const [bx, , bz] = bodyCrossSection(0, thetaBtn, 'trousers');
    const btnR = style === 'jeans' ? 6.2 : 5.2;
    const btnGeo = new THREE.CylinderGeometry(btnR, btnR * 0.94, 1.6, 24);
    btnGeo.rotateX(Math.PI / 2);
    const btn = new THREE.Mesh(btnGeo, mats.button);
    btn.position.set(bx, 0, bz + 0.65);
    btn.castShadow = true;
    btn.receiveShadow = true;
    grp.add(btn);

    // 5 Hosen-Gürtelschlaufen:
    //   1) Vorne-Links (mit sicherem Abstand hinter Umschlag & Lederschlaufe, fasst ggf. das Riemenende)
    //   2) Linke Hüfte
    //   3) Hintere Mitte (über dem V-Sattel / der Rückenmitte)
    //   4) Rechte Hüfte
    //   5) Vorne-Rechts (mit ≥ 46 mm Sicherheitsabstand vor der Schnalle / Rampe)
    const tipWrapLen = Math.max(0, lay.L - lay.Pe);
    const sFrontLeft = clamp(
      tipWrapLen > lay.F + 52 ? Math.min(tipWrapLen - 16, lay.Pe * 0.165) : Math.max(lay.F + 44, 96),
      Math.min(lay.F + 38, lay.Pe * 0.14),
      lay.Pe * 0.185
    );
    const sFrontRight = Math.min(lay.rampStart - 10, lay.Pe * 0.885);
    const loopArcs = [
      sFrontLeft,
      lay.Pe * 0.275,
      lay.Pe * 0.50,
      lay.Pe * 0.725,
      Math.max(lay.Pe * 0.80, sFrontRight),
    ];

    const loopW = style === 'anzug' ? 7.6 : 10.6;
    const loopT = style === 'anzug' ? 1.4 : 2.0;

    for (const sLoop of loopArcs) {
      const q = thetaAtArc(sLoop);
      const st = Math.sin(q), ct = Math.cos(q);
      // Exakte Ellipsen-Position, Tangente & Außennormale am Pfadpunkt
      const ex = lay.ea * st, ez = lay.eb * ct;
      let nx = ex / (lay.ea * lay.ea), nz = ez / (lay.eb * lay.eb);
      const nl = Math.hypot(nx, nz) || 1;
      nx /= nl; nz /= nl;
      const tx = nz, tz = -nx; // Tangente entlang wachsendem q

      // Äußere Riemenoberfläche an dieser Bogenstelle bestimmen (inkl. überlappender Riemenspitze)
      let beltOuter = lay.t / 2;
      if (tipWrapLen > 0 && sLoop <= tipWrapLen + 10) {
        beltOuter = lay.offTip + lay.t / 2 + 0.65;
      } else if (sLoop > lay.rampStart - 6) {
        beltOuter = lay.offTip * smoothstep(lay.rampStart, lay.rampEnd, sLoop) + lay.t / 2;
      }

      const [wbX, , wbZ] = bodyCrossSection(0, q, 'trousers');
      const dWaist = (wbX - ex) * nx + (wbZ - ez) * nz; // radialer Versatz des Hosenbunds relativ zur Pfadmitte
      const rIn = dWaist + 0.35;
      const rBridge = beltOuter + 0.65 + loopT * 0.5;
      const yBartack = hw + 4.4;
      const yShoulder = hw + 1.3;

      const profPts = [
        V(0, yBartack, rIn + loopT * 0.32),
        V(0, yShoulder + 1.4, (rIn + rBridge) * 0.52),
        V(0, yShoulder, rBridge),
        V(0, 0, rBridge + 0.25),
        V(0, -yShoulder, rBridge),
        V(0, -(yShoulder + 1.4), (rIn + rBridge) * 0.52),
        V(0, -yBartack, rIn + loopT * 0.32),
      ];
      const curve = new THREE.CatmullRomCurve3(profPts, false, 'centripetal');
      const steps = 22;
      const cPts = curve.getPoints(steps);
      const cFrenet = curve.computeFrenetFrames(steps, false);

      // Schlaufen-Bandgeometrie mit abgerundetem Querschnitt (Breite loopW × Stärke loopT)
      const csPts = [
        [-loopW * 0.5, -loopT * 0.5],
        [-loopW * 0.42, loopT * 0.5],
        [loopW * 0.42, loopT * 0.5],
        [loopW * 0.5, -loopT * 0.5],
      ];
      const cN = csPts.length;
      const lPos = [], lUv = [], lIdx = [];
      for (let i = 0; i <= steps; i++) {
        const cp = cPts[i];
        const tg = cFrenet.tangents[i];
        // Lokale Außennormale in der Y-Z-Ebene (zeigt für nach −Y laufende Kurve nach +Z = außen)
        let ny = tg.z, nzz = -tg.y;
        const ll = Math.hypot(ny, nzz) || 1;
        ny /= ll; nzz /= ll;
        for (let c = 0; c <= cN; c++) {
          const [cx, cz] = csPts[c % cN];
          lPos.push(cx, cp.y + ny * cz, cp.z + nzz * cz);
          lUv.push(c / cN, i / steps);
        }
      }
      const stride = cN + 1;
      for (let i = 0; i < steps; i++) {
        for (let c = 0; c < cN; c++) {
          const a = i * stride + c, b = a + stride, cc = a + 1, d = b + 1;
          lIdx.push(a, b, cc, b, d, cc);
        }
      }
      // Obere & untere Riegelkanten der Schlaufe sauber verschließen
      lIdx.push(0, 1, 2, 0, 2, 3);
      const bOff = steps * stride;
      lIdx.push(bOff, bOff + 2, bOff + 1, bOff, bOff + 3, bOff + 2);
      const lGeo = new THREE.BufferGeometry();
      lGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
      lGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lUv, 2));
      lGeo.setIndex(lIdx);
      computeWeldedNormals(lGeo);

      const loopMesh = new THREE.Mesh(lGeo, mats.loop);
      const M4 = new THREE.Matrix4().makeBasis(V(tx, 0, tz), V(0, 1, 0), V(nx, 0, nz));
      M4.setPosition(V(ex, 0, ez));
      loopMesh.applyMatrix4(M4);
      loopMesh.castShadow = true;
      loopMesh.receiveShadow = true;
      grp.add(loopMesh);
    }
  }

  grp.traverse((o) => { o.userData.part = 'torso'; });
  return grp;
}

// ---------- Interaktive 3D-Bemaßung (CAD-Overlay) ----------
const DIM_COLOR = 0x5ba4ff;
const DIM_LINE_MAT = new THREE.LineBasicMaterial({
  color: DIM_COLOR,
  transparent: true,
  opacity: 0.94,
  depthTest: false,
  depthWrite: false,
});
const DIM_EXT_MAT = new THREE.LineBasicMaterial({
  color: DIM_COLOR,
  transparent: true,
  opacity: 0.48,
  depthTest: false,
  depthWrite: false,
});
const DIM_DASH_MAT = new THREE.LineDashedMaterial({
  color: DIM_COLOR,
  transparent: true,
  opacity: 0.42,
  dashSize: 6,
  gapSize: 4,
  depthTest: false,
  depthWrite: false,
});
const DIM_ARROW_MAT = new THREE.MeshBasicMaterial({
  color: DIM_COLOR,
  transparent: true,
  opacity: 0.96,
  depthTest: false,
  depthWrite: false,
});
const DIM_CONE_GEO = (() => {
  const g = new THREE.ConeGeometry(0.32, 1, 10);
  g.translate(0, -0.5, 0); // Spitze liegt exakt auf (0, 0, 0) und zeigt nach +Y
  g.userData.__sharedModel = true;
  return g;
})();

const _dimBatchRing = [];
const fmtDim = (x) => (Math.round(x * 10) / 10).toLocaleString('de-DE');

function makeDimBadgeSprite(text, subText, worldHeight, batchList) {
  if (typeof document === 'undefined') {
    const sp = new THREE.Sprite();
    sp.scale.set(worldHeight * 3.2, worldHeight, 1);
    sp.renderOrder = 20;
    return sp;
  }
  const dpr = 2;
  const fontMain = `600 ${26 * dpr}px "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
  const fontSub = `500 ${21 * dpr}px "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;

  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  ctx.font = fontMain;
  const wMain = ctx.measureText(text).width;
  let wSub = 0;
  if (subText) {
    ctx.font = fontSub;
    wSub = ctx.measureText(subText).width + 14 * dpr;
  }
  const padX = 20 * dpr;
  const cw = Math.ceil(wMain + wSub + padX * 2);
  const ch = Math.ceil(50 * dpr);
  cv.width = cw;
  cv.height = ch;

  const r = ch * 0.48;
  ctx.clearRect(0, 0, cw, ch);

  // Dunkle transluzente Pill-Badge mit feinem Cyan-Akzentrahmen
  const bx = 2 * dpr, by = 2 * dpr, bw = cw - 4 * dpr, bh = ch - 4 * dpr, br = Math.min(r, bh / 2);
  ctx.beginPath();
  if (ctx.roundRect) {
    ctx.roundRect(bx, by, bw, bh, br);
  } else {
    ctx.moveTo(bx + br, by);
    ctx.lineTo(bx + bw - br, by);
    ctx.arc(bx + bw - br, by + br, br, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(bx + br, by + bh);
    ctx.arc(bx + br, by + br, br, Math.PI / 2, Math.PI * 1.5);
    ctx.closePath();
  }
  ctx.fillStyle = 'rgba(17, 20, 27, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2.1 * dpr;
  ctx.strokeStyle = 'rgba(91, 164, 255, 0.78)';
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  let tx = padX;
  const ty = ch * 0.51;
  if (subText) {
    ctx.font = fontSub;
    ctx.fillStyle = '#8ec0ff';
    ctx.fillText(subText, tx, ty);
    tx += wSub;
  }
  ctx.font = fontMain;
  ctx.fillStyle = '#f4f7fc';
  ctx.fillText(text, tx, ty);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData.__disposeMat = true;

  const smat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  smat.userData.__disposeMat = true;
  batchList.push(tex, smat);

  const sp = new THREE.Sprite(smat);
  sp.scale.set(worldHeight * (cw / ch), worldHeight, 1);
  sp.renderOrder = 20;
  return sp;
}

export function buildDimensions3D(st, lay, path) {
  const grp = new THREE.Group();
  if (!lay || !path) return grp;

  const batchList = [];
  _dimBatchRing.push(batchList);
  while (_dimBatchRing.length > 6) {
    const old = _dimBatchRing.shift();
    for (const r of old) r.dispose();
  }

  const uiScale = clamp((lay.sC || 950) / 950, 0.82, 1.32);
  const badgeH = 15.5 * uiScale;
  const arrowLen = 6.8 * uiScale;
  const gr = Math.round(lay.sC / 10);

  const addLine = (pts, mat = DIM_LINE_MAT, order = 18) => {
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const ln = new THREE.Line(g, mat);
    if (mat === DIM_DASH_MAT) ln.computeLineDistances();
    ln.renderOrder = order;
    grp.add(ln);
    return ln;
  };

  const _up = V(0, 1, 0);
  const addArrow = (tipPos, dirIntoTip, scale = 1) => {
    const d = dirIntoTip.clone().normalize();
    const cone = new THREE.Mesh(DIM_CONE_GEO, DIM_ARROW_MAT);
    const L = arrowLen * scale;
    cone.scale.set(L, L, L);
    cone.quaternion.setFromUnitVectors(_up, d);
    cone.position.copy(tipPos);
    cone.renderOrder = 19;
    grp.add(cone);
  };

  const addBadge = (pos, mainTxt, prefixTxt = '') => {
    const sp = makeDimBadgeSprite(mainTxt, prefixTxt, badgeH, batchList);
    sp.position.copy(pos);
    grp.add(sp);
    return sp;
  };

  // Lineare Maßkette zwischen refA und refB, verschoben um offsetVec
  const addLinearDim = (refA, refB, offsetVec, mainTxt, prefixTxt = '', opt = {}) => {
    const pA = refA.clone().add(offsetVec);
    const pB = refB.clone().add(offsetVec);
    const offDir = offsetVec.lengthSq() > 1e-6 ? offsetVec.clone().normalize() : V(0, 1, 0);
    const over = opt.overshoot ?? 4.5 * uiScale;
    const gap = opt.gap ?? 2.2;

    const startA = refA.clone().addScaledVector(offDir, Math.min(gap, offsetVec.length() * 0.35));
    const startB = refB.clone().addScaledVector(offDir, Math.min(gap, offsetVec.length() * 0.35));
    addLine([startA, pA.clone().addScaledVector(offDir, over)], DIM_EXT_MAT, 17);
    addLine([startB, pB.clone().addScaledVector(offDir, over)], DIM_EXT_MAT, 17);

    const span = pB.clone().sub(pA);
    const dist = span.length();
    const dir = dist > 1e-5 ? span.clone().divideScalar(dist) : V(1, 0, 0);
    addLine([pA, pB], DIM_LINE_MAT, 18);

    const aScale = dist < arrowLen * 2.8 ? 0.72 : 1;
    if (dist >= arrowLen * 1.5) {
      addArrow(pA, dir.clone().negate(), aScale);
      addArrow(pB, dir, aScale);
    } else {
      // Sehr schmale Maße (z. B. Riemenstärke t mm): Pfeile von außen auf die Maßlinienenden setzen
      const outLen = arrowLen * 2.1;
      addLine([pA.clone().addScaledVector(dir, -outLen), pA], DIM_LINE_MAT, 18);
      addLine([pB, pB.clone().addScaledVector(dir, outLen)], DIM_LINE_MAT, 18);
      addArrow(pA, dir, 0.76);
      addArrow(pB, dir.clone().negate(), 0.76);
    }

    const mid = pA.clone().add(pB).multiplyScalar(0.5);
    if (opt.labelOffset) mid.add(opt.labelOffset);
    else mid.addScaledVector(offDir, opt.labelLift ?? 0);
    addBadge(mid, mainTxt, prefixTxt);
  };

  if (lay.mode === 'flach') {
    // Flach-Modus: Riemen liegt in der X-Z-Ebene (x0 = −(L − buckleExtent)/2 .. x0 + L, Breite entlang Z = −h..+h, Dicke entlang Y = −t/2..+t/2)
    const x0 = path.f0.p.x;
    const yTop = lay.t / 2 + 0.6;
    const h = lay.h;

    // 1. Gesamtlänge ab Steg entlang der Oberkante (Z < 0)
    addLinearDim(
      V(x0, yTop, -h),
      V(x0 + lay.L, yTop, -h),
      V(0, 0, -64 * uiScale),
      `${fmtDim(lay.L)} mm`,
      'Gesamt'
    );

    // 2. Gürtelgröße (Steg bis Mittelloch)
    addLinearDim(
      V(x0, yTop, -h),
      V(x0 + lay.sC, yTop, 0),
      V(0, 0, -34 * uiScale),
      `${fmtDim(lay.sC)} mm · Gr. ${gr}`,
      'Größe'
    );

    // 3. Riemenbreite am Spitzenende
    const xTipRef = x0 + Math.max(0, Math.min(lay.L - 2, lay.tipStart));
    const tipOut = (lay.L - (xTipRef - x0)) + 28 * uiScale;
    addLinearDim(
      V(xTipRef, yTop, -h),
      V(xTipRef, yTop, h),
      V(tipOut, 0, 0),
      `${fmtDim(lay.W)} mm`,
      'Breite',
      { labelOffset: V(10 * uiScale, 0, 0) }
    );

    // 4. Umschlag nahe der Schnalle (Vorderkante Z > 0)
    addLinearDim(
      V(x0, 0, h),
      V(x0 + lay.F, -2 * lay.r, h),
      V(0, 0, 28 * uiScale),
      `${fmtDim(lay.F)} mm`,
      'Umschlag'
    );

    // 5. Lochabstand (wenn mehr als 1 Loch vorhanden)
    const holeCount = st?.holes?.count ?? lay.holes.length;
    if (holeCount > 1) {
      const hs = [...new Set(lay.holes.map((o) => o.s))].sort((a, b) => a - b);
      let sA, sB;
      if (hs.length > 1) {
        const mid = Math.max(0, (hs.length >> 1) - 1);
        sA = hs[mid];
        sB = hs[mid + 1];
      } else {
        const sp = st?.holes?.spacing || 25;
        sA = lay.sC - sp / 2;
        sB = lay.sC + sp / 2;
      }
      addLinearDim(
        V(x0 + sA, yTop, 0),
        V(x0 + sB, yTop, 0),
        V(0, 0, h + 28 * uiScale),
        `${fmtDim(sB - sA)} mm`,
        'Lochabstand'
      );
    }

    // 6. Riemenstärke-Callout (vertikal an der Vorderkante)
    const xThick = x0 + clamp(lay.sC * 0.48, lay.F + 45, Math.max(lay.F + 50, lay.L * 0.55));
    const pBot = V(xThick, -lay.t / 2, h);
    const pTop = V(xThick, lay.t / 2, h);
    const offT = V(0, 0, 12 * uiScale);
    const qBot = pBot.clone().add(offT);
    const qTop = pTop.clone().add(offT);
    addLine([pBot, qBot.clone().add(V(0, 0, 3))], DIM_EXT_MAT, 17);
    addLine([pTop, qTop.clone().add(V(0, 0, 3))], DIM_EXT_MAT, 17);
    addLine([qBot.clone().add(V(0, -arrowLen * 1.8, 0)), qTop.clone().add(V(0, arrowLen * 2.4, 0))], DIM_LINE_MAT, 18);
    addArrow(qBot, V(0, 1, 0), 0.72);
    addArrow(qTop, V(0, -1, 0), 0.72);
    const leaderTop = qTop.clone().add(V(0, 18 * uiScale, 12 * uiScale));
    addLine([qTop.clone().add(V(0, arrowLen * 1.2, 0)), leaderTop], DIM_EXT_MAT, 17);
    addBadge(leaderTop.clone().add(V(0, 6 * uiScale, 2)), `${fmtDim(lay.t)} mm`, 'Stärke');
  } else if (lay.mode === 'aufgerollt') {
    // Aufgerollt-Modus: Spirale in der X-Z-Ebene, Breite entlang Y = −h..+h
    const rIn = 26, p = lay.pitch;
    const Th = (-rIn + Math.sqrt(rIn * rIn + (p * lay.L) / Math.PI)) / (p / (2 * Math.PI));
    const rOut = lay.rOut || (rIn + (p * Th) / (2 * Math.PI));
    const rOuter = rOut + lay.t / 2;
    const dOut = 2 * rOuter;
    const h = lay.h;

    // Dezenter gestrichelter Außenkreis der Spirale
    const ringPts = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      ringPts.push(V(Math.sin(a) * rOuter, h + 6, Math.cos(a) * rOuter));
    }
    addLine(ringPts, DIM_DASH_MAT, 16);

    // 1. Außendurchmesser der Spirale
    addLinearDim(
      V(-rOuter, h, 0),
      V(rOuter, h, 0),
      V(0, 26 * uiScale, 0),
      `Ø ${fmtDim(dOut)} mm`,
      'Spirale',
      { labelLift: 8 * uiScale }
    );

    // 2. Riemenbreite seitlich an der Spirale
    addLinearDim(
      V(rOuter, -h, 0),
      V(rOuter, h, 0),
      V(26 * uiScale, 0, 0),
      `${fmtDim(lay.W)} mm`,
      'Breite',
      { labelOffset: V(12 * uiScale, 0, 0) }
    );

    // 3. Gesamtlänge ab Steg
    const fStart = path.f0.p.clone().add(V(0, -h, 0));
    const badgePos = V(0, -h - 22 * uiScale, rOuter + 26 * uiScale);
    addLine([fStart, badgePos.clone().add(V(0, 5 * uiScale, -4 * uiScale))], DIM_EXT_MAT, 17);
    addBadge(badgePos, `${fmtDim(lay.L)} mm · Gr. ${gr}`, 'Gesamtlänge');
  } else {
    // Getragen-Modus: Ellipse (ea·sin q, y ∈ −h..+h, eb·cos q), Vorne bei +Z
    const h = lay.h;

    // 1. Umfang / Gürtelgröße: erhabener 3D-Bogen von Steg (s = 0) rundum bis Mittelloch (s = sC)
    const yArc = h + 24 * uiScale;
    const nSteps = 96;
    const arcPts = [];
    for (let i = 0; i <= nSteps; i++) {
      const s = (i / nSteps) * lay.sC;
      const fr = path.main(s);
      arcPts.push(fr.p.clone().addScaledVector(fr.N, lay.t / 2 + 7).setY(yArc));
    }
    addLine(arcPts, DIM_LINE_MAT, 18);

    const fStart = path.main(0);
    const fHole = path.main(lay.sC);
    const pArc0 = arcPts[0];
    const pArc1 = arcPts[arcPts.length - 1];
    addLine([fStart.p.clone().setY(h + 2), pArc0.clone().add(V(0, 4, 0))], DIM_EXT_MAT, 17);
    addLine([fHole.p.clone().setY(h + 2), pArc1.clone().add(V(0, 4, 0))], DIM_EXT_MAT, 17);
    addArrow(pArc0, arcPts[0].clone().sub(arcPts[2]), 0.85);
    addArrow(pArc1, arcPts[nSteps].clone().sub(arcPts[nSteps - 2]), 0.85);

    const frontHero = V(0, yArc + 14 * uiScale, lay.eb + lay.offTip + 16);
    addLine([V(0, yArc, lay.eb + lay.t / 2 + 7), frontHero.clone().add(V(0, -5 * uiScale, 0))], DIM_EXT_MAT, 17);
    addBadge(frontHero, `Größe ${gr} · ${fmtDim(lay.sC)} mm`, 'Umfang');

    // 2. Breite × Stärke seitlich am Riemen (gut sichtbar an der vorderen linken Hüfte +X/+Z)
    const frSide = path.main(lay.Pe * 0.21);
    const sideBase = frSide.p.clone().addScaledVector(frSide.N, lay.t / 2);
    const sideOff = frSide.N.clone().multiplyScalar(22 * uiScale);
    addLinearDim(
      sideBase.clone().setY(-h),
      sideBase.clone().setY(h),
      sideOff,
      `${fmtDim(lay.W)} × ${fmtDim(lay.t)} mm`,
      'Riemen',
      { labelOffset: frSide.N.clone().multiplyScalar(14 * uiScale).add(V(0, 2, 0)) }
    );

    // 3. Schnallen-Überstand (buckleExtent) vorne unterhalb der Schnalle
    const f0 = path.f0;
    const yBuckleRef = -Math.max(h, lay.Hi / 2 + lay.bar);
    const bStart = f0.p.clone().setY(yBuckleRef).addScaledVector(f0.N, lay.offTip + lay.t / 2);
    const bEnd = bStart.clone().addScaledVector(f0.T, -lay.buckleExtent);
    const bOff = V(0, -20 * uiScale, 0).addScaledVector(f0.N, 12 * uiScale);
    addLinearDim(
      bStart,
      bEnd,
      bOff,
      `${fmtDim(lay.buckleExtent)} mm`,
      'Schnalle',
      { labelOffset: V(0, -9 * uiScale, 4) }
    );

    // 4. Gesamtlänge ab Steg (L mm) + Zuschnitt (L + F mm) nahe Basis / Riemenspitze
    const frTip = path.main(lay.L);
    const tipAnchor = frTip.p.clone().setY(-h).addScaledVector(frTip.N, lay.t / 2);
    const baseBadge = tipAnchor.clone().add(V(16 * uiScale, -32 * uiScale, 20 * uiScale));
    addLine([tipAnchor, baseBadge.clone().add(V(0, 6 * uiScale, 0))], DIM_EXT_MAT, 17);
    addBadge(baseBadge, `${fmtDim(lay.L)} mm · Zuschnitt ${fmtDim(lay.L + lay.F)} mm`, 'Länge');
  }

  grp.traverse((o) => { o.userData.part = 'dims'; });
  return grp;
}

// ---------- Freigestellte Frontal-Ansicht eines 3D-Modells für die 2D-Zeichnung ----------
export function renderFullBelt2DSprite(st, lay, renderer, mats, envMap) {
  if (!st || !st.fullModel?.enabled || !modelSlots.full?.obj || !renderer || typeof document === 'undefined') return null;
  const fm = st.fullModel;
  const d2r = Math.PI / 180;
  const rot = new THREE.Group();
  rot.rotation.set((+fm.rotX || 0) * d2r, (+fm.rotY || 0) * d2r, (+fm.rotZ || 0) * d2r, 'XYZ');
  rot.add(modelSlots.full.obj.clone(true));
  const overrideMat = fm.mat === 'leder' ? mats?.top : fm.mat === 'metall' ? mats?.buckle : null;
  rot.traverse((o) => { if (o.isMesh && overrideMat) o.material = overrideMat; });
  rot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(rot);
  if (box.isEmpty()) return null;
  const size = box.getSize(V()), center = box.getCenter(V());
  rot.position.set(-center.x, -center.y, -center.z);

  const aspect = Math.max(0.5, Math.min(20, size.x / Math.max(0.1, size.y)));
  const maxW = 1200;
  const w = maxW;
  const h = Math.max(120, Math.min(800, Math.round(maxW / aspect)));

  const miniScene = new THREE.Scene();
  if (envMap) { miniScene.environment = envMap; miniScene.environmentIntensity = 1.0; }
  miniScene.add(rot);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x2c2824, envMap ? 0.55 : 0.95);
  const key = new THREE.DirectionalLight(0xfffaf2, envMap ? 1.6 : 2.3);
  key.position.set(1.2, 2.0, 4.0);
  const fill = new THREE.DirectionalLight(0xdbe8ff, envMap ? 0.7 : 1.0);
  fill.position.set(-2.0, -0.5, 3.0);
  miniScene.add(hemi, key, fill);

  const halfW = (size.x / 2) * 1.04;
  const halfH = (size.y / 2) * 1.08;
  const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, Math.max(200, size.z * 10 + 200));
  cam.position.set(0, 0, Math.max(80, size.z * 3 + 60));
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();

  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, stencilBuffer: false });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();
  const prevExposure = renderer.toneMappingExposure;
  const prevAutoClear = renderer.autoClear;
  const prevShadowAuto = renderer.shadowMap ? renderer.shadowMap.autoUpdate : true;

  const pixels = new Uint8Array(w * h * 4);
  try {
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;
    renderer.toneMappingExposure = 1;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    renderer.render(miniScene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, pixels);
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.toneMappingExposure = prevExposure;
    renderer.autoClear = prevAutoClear;
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevShadowAuto;
    rt.dispose();
  }

  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const imgData = ctx.createImageData(w, h);
  const rowBytes = w * 4;
  for (let y = 0; y < h; y++) {
    const srcOff = (h - 1 - y) * rowBytes;
    imgData.data.set(pixels.subarray(srcOff, srcOff + rowBytes), y * rowBytes);
  }
  ctx.putImageData(imgData, 0, 0);
  return { canvas: cv, w: size.x, h: size.y, aspect: size.x / Math.max(0.1, size.y) };
}

export function renderBuckle2DSprite(st, lay, renderer, mats, envMap) {
  if (!st || st.buckle?.type !== 'modell' || !modelSlots.buckle.obj || !renderer || typeof document === 'undefined') return null;
  const b = st.buckle;
  const m = fitCustomModel(modelSlots.buckle.obj, lay.Hi + 2 * lay.bar, {
    rotX: b.modelRotX,
    rotY: b.modelRotY,
    rotZ: b.modelRotZ,
    scale: b.modelScale ?? 1,
    mode: 'y',
    flipZ: false,
    matMode: b.modelMat === 'original' ? 'original' : 'finish',
    overrideMat: b.modelMat === 'original' ? null : mats?.buckle,
  });
  if (!m) return null;

  const aspect = Math.max(0.25, Math.min(4, m.w / Math.max(0.1, m.h)));
  const maxPx = 320;
  const w = aspect >= 1 ? maxPx : Math.max(64, Math.round(maxPx * aspect));
  const h = aspect >= 1 ? Math.max(64, Math.round(maxPx / aspect)) : maxPx;

  const miniScene = new THREE.Scene();
  if (envMap) { miniScene.environment = envMap; miniScene.environmentIntensity = 1.0; }
  m.wrap.position.set(-m.c.x, -m.c.y, -m.c.z);
  miniScene.add(m.wrap);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x2c2824, envMap ? 0.55 : 0.95);
  const key = new THREE.DirectionalLight(0xfffaf2, envMap ? 1.6 : 2.3);
  key.position.set(1.2, 2.0, 4.0);
  const fill = new THREE.DirectionalLight(0xdbe8ff, envMap ? 0.7 : 1.0);
  fill.position.set(-2.0, -0.5, 3.0);
  miniScene.add(hemi, key, fill);

  const halfW = (m.w / 2) * 1.04;
  const halfH = (m.h / 2) * 1.04;
  const cam = new THREE.OrthographicCamera(-halfW, halfW, halfH, -halfH, 0.1, Math.max(200, m.d * 10 + 100));
  cam.position.set(0, 0, Math.max(60, m.d * 3 + 40));
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();

  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: true, stencilBuffer: false });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();
  const prevExposure = renderer.toneMappingExposure;
  const prevAutoClear = renderer.autoClear;
  const prevShadowAuto = renderer.shadowMap ? renderer.shadowMap.autoUpdate : true;

  const pixels = new Uint8Array(w * h * 4);
  try {
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;
    renderer.toneMappingExposure = 1;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    renderer.render(miniScene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, pixels);
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.toneMappingExposure = prevExposure;
    renderer.autoClear = prevAutoClear;
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevShadowAuto;
    rt.dispose();
  }

  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const dst = img.data;
  const rowBytes = w * 4;
  for (let y = 0; y < h; y++) {
    const sOff = (h - 1 - y) * rowBytes;
    const dOff = y * rowBytes;
    for (let i = 0; i < rowBytes; i += 4) {
      let r = pixels[sOff + i], g = pixels[sOff + i + 1], bl = pixels[sOff + i + 2], a = pixels[sOff + i + 3];
      if (a > 0 && a < 255) {
        r = Math.min(255, ((r * 255 + (a >> 1)) / a) | 0);
        g = Math.min(255, ((g * 255 + (a >> 1)) / a) | 0);
        bl = Math.min(255, ((bl * 255 + (a >> 1)) / a) | 0);
      }
      dst[dOff + i] = r; dst[dOff + i + 1] = g; dst[dOff + i + 2] = bl; dst[dOff + i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: out, w: m.w, h: m.h, offX: b.modelOffX || 0, offY: b.modelOffY || 0 };
}

// ---------- Offscreen-Vorschaubild für 3D-Modelle ----------
export function renderModelThumbnail(obj, renderer, opts = {}) {
  if (!obj || !renderer || typeof document === 'undefined') return null;
  const w = Math.max(16, opts.width | 0 || opts.w | 0 || 240);
  const h = Math.max(16, opts.height | 0 || opts.h | 0 || 160);
  const ss = opts.supersample === false ? 1 : 2;
  const rw = w * ss, rh = h * ss;

  const clone = obj.clone(true);
  const norm = new THREE.Group();
  norm.add(clone);
  norm.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(norm);
  if (box.isEmpty()) return null;

  const size = box.getSize(V()), center = box.getCenter(V());
  const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
  const sc = 1 / maxDim;
  norm.scale.setScalar(sc);
  norm.position.set(-center.x * sc, -center.y * sc, -center.z * sc);

  const pivot = new THREE.Group();
  pivot.add(norm);
  pivot.rotation.order = 'YXZ';
  pivot.rotation.y = opts.rotY ?? 0.42;
  pivot.rotation.x = opts.rotX ?? 0.18;

  const miniScene = new THREE.Scene();
  const envMap = opts.envMap || null;
  if (envMap) {
    miniScene.environment = envMap;
    miniScene.environmentIntensity = opts.envIntensity ?? 0.95;
  }

  const tempMats = [];
  if (opts.metalFallback) {
    const upgradeMat = (m) => {
      if (!m) {
        const nm = new THREE.MeshStandardMaterial({ color: '#c8ccd2', roughness: 0.3, metalness: envMap ? 0.85 : 0.45 });
        tempMats.push(nm);
        return nm;
      }
      if (m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) {
        const hasMap = !!m.map;
        const nm = new THREE.MeshStandardMaterial({
          color: m.color ? m.color.clone() : new THREE.Color(hasMap ? 0xffffff : 0xc8ccd2),
          map: m.map || null,
          normalMap: m.normalMap || null,
          alphaMap: m.alphaMap || null,
          vertexColors: !!m.vertexColors,
          transparent: !!m.transparent,
          opacity: m.opacity ?? 1,
          alphaTest: m.alphaTest || 0,
          side: m.side ?? THREE.FrontSide,
          roughness: hasMap ? 0.4 : 0.3,
          metalness: hasMap ? (envMap ? 0.25 : 0.1) : (envMap ? 0.85 : 0.45),
        });
        tempMats.push(nm);
        return nm;
      }
      if ((m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && !m.map && !m.vertexColors && (m.metalness ?? 0) < 0.15) {
        const nm = m.clone();
        nm.metalness = envMap ? 0.82 : 0.45;
        nm.roughness = Math.min(m.roughness ?? 0.5, 0.34);
        tempMats.push(nm);
        return nm;
      }
      return m;
    };
    pivot.traverse((o) => {
      if (o.isMesh) {
        o.material = Array.isArray(o.material) ? o.material.map(upgradeMat) : upgradeMat(o.material);
      }
    });
  }

  miniScene.add(pivot);
  pivot.updateMatrixWorld(true);

  // Studio-Beleuchtung: Hemisphere + starkes Key-Light + kühles Rim-Light
  const hemi = new THREE.HemisphereLight(0xffffff, 0x2c2824, envMap ? 0.5 : 0.9);
  const key = new THREE.DirectionalLight(0xfffaf2, envMap ? 1.55 : 2.2);
  key.position.set(2.4, 3.2, 3.4);
  const rim = new THREE.DirectionalLight(0xcbe0ff, envMap ? 0.85 : 1.25);
  rim.position.set(-2.8, 1.6, -2.2);
  const fill = new THREE.DirectionalLight(0xffffff, envMap ? 0.45 : 0.75);
  fill.position.set(-1.8, -0.8, 2.6);
  miniScene.add(hemi, key, rim, fill);

  const b2 = new THREE.Box3().setFromObject(pivot);
  const sph = b2.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sph.radius, 0.05);

  const cam = new THREE.PerspectiveCamera(32, w / h, 0.05, 50);
  const halfV = THREE.MathUtils.degToRad(cam.fov / 2);
  const halfH = Math.atan(Math.tan(halfV) * cam.aspect);
  const dist = (radius * 1.15) / Math.sin(Math.min(halfV, halfH));
  cam.position.set(sph.center.x, sph.center.y, sph.center.z + dist);
  cam.lookAt(sph.center);
  cam.updateProjectionMatrix();

  const rt = new THREE.WebGLRenderTarget(rw, rh, {
    depthBuffer: true,
    stencilBuffer: false,
  });
  rt.texture.colorSpace = THREE.SRGBColorSpace;

  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();
  const prevExposure = renderer.toneMappingExposure;
  const prevAutoClear = renderer.autoClear;
  const prevShadowAuto = renderer.shadowMap ? renderer.shadowMap.autoUpdate : true;

  const pixels = new Uint8Array(rw * rh * 4);
  try {
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
    renderer.autoClear = true;
    renderer.toneMappingExposure = 1;
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    renderer.render(miniScene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, rw, rh, pixels);
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.toneMappingExposure = prevExposure;
    renderer.autoClear = prevAutoClear;
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevShadowAuto;
    rt.dispose();
    for (const m of tempMats) m.dispose();
  }

  const raw = document.createElement('canvas');
  raw.width = rw;
  raw.height = rh;
  const rctx = raw.getContext('2d');
  const img = rctx.createImageData(rw, rh);
  const dst = img.data;
  const rowBytes = rw * 4;
  for (let y = 0; y < rh; y++) {
    const sOff = (rh - 1 - y) * rowBytes;
    const dOff = y * rowBytes;
    for (let i = 0; i < rowBytes; i += 4) {
      let r = pixels[sOff + i];
      let g = pixels[sOff + i + 1];
      let b = pixels[sOff + i + 2];
      const a = pixels[sOff + i + 3];
      if (a > 0 && a < 255) {
        r = Math.min(255, ((r * 255 + (a >> 1)) / a) | 0);
        g = Math.min(255, ((g * 255 + (a >> 1)) / a) | 0);
        b = Math.min(255, ((b * 255 + (a >> 1)) / a) | 0);
      }
      dst[dOff + i] = r;
      dst[dOff + i + 1] = g;
      dst[dOff + i + 2] = b;
      dst[dOff + i + 3] = a;
    }
  }
  rctx.putImageData(img, 0, 0);

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!opts.transparent) {
    const grad = ctx.createRadialGradient(w * 0.45, h * 0.35, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    grad.addColorStop(0, opts.bg || '#3c4048');
    grad.addColorStop(1, opts.bg2 || '#1c1e23');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(raw, 0, 0, w, h);
  return out.toDataURL('image/png');
}
