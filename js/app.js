// Gürtel Studio – Hauptprogramm: Szene, Oberfläche, Verlauf, Colorways, Speichern, Export.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as S from './state.js?v=20261222k';
import * as TX from './textures.js?v=20261222c';
import * as BT from './belt.js?v=20261222k';
import { draw2D, PALETTE, buckleName, content2D } from './view2d.js?v=20261222l';
import * as TP from './techpack.js?v=20261222b';
import * as PT from './phototex.js?v=20261222b';
import * as PB from './photobuckle.js?v=20261222b';
import * as CAD from './cadexport.js';
import * as PV from './videoexport.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x, d = 1) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('de-DE');
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? '⌘' : 'Strg';

let st;                       // aktueller Entwurf
const IMAGES = {};            // hochgeladene Bilder: id → dataURL
let selPart = 'strap';
let outlineOn = false;
let currentId = null;         // id im Speicher
let savedSnap = null;         // Stand der letzten Speicherung
let libTab = 'vorlagen';
let layout = '3d';

// ---------- Hilfen für Bilder ----------
function usedImages() { const o = {}; for (const id of [st.pattern.image, st.logo.image, st.reference && st.reference.image, st.back && st.back.patternImage, st.back && st.back.logoImage, st.leather && st.leather.customImage, st.buckle && st.buckle.plateImage, st.scene && st.scene.bgImage]) if (id && IMAGES[id]) o[id] = IMAGES[id]; return o; }
function texState() {
  return {
    ...st,
    leather: { ...st.leather, customImage: IMAGES[st.leather?.customImage] || null },
    buckle: { ...st.buckle, plateImage: IMAGES[st.buckle?.plateImage] || null },
    pattern: { ...st.pattern, image: IMAGES[st.pattern.image] || null },
    logo: { ...st.logo, image: IMAGES[st.logo.image] || null },
    back: { ...st.back, patternImage: IMAGES[st.back?.patternImage] || null, logoImage: IMAGES[st.back?.logoImage] || null },
  };
}

// ================= THREE =================
let renderer, scene, camera, controls, composer, outline, pmrem;
let keyLight, fillLight, hemi, ground, grid, belt, torso;
let lay, path, stitchInfo, maxTex = 4096, needsRender = true;
const mats = {};
const texs = {};
let tween = null;

function initThree() {
  const host = $('v3d');
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.prepend(renderer.domElement);
  maxTex = renderer.capabilities.maxTextureSize || 4096;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, 5, 30000);
  camera.position.set(500, 300, 1300);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.09; controls.screenSpacePanning = true;
  controls.minDistance = 40; controls.maxDistance = 9000;
  controls.addEventListener('change', () => { needsRender = true; });

  pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  hemi = new THREE.HemisphereLight(0xffffff, 0x2a2622, 0.35); scene.add(hemi);
  keyLight = new THREE.DirectionalLight(0xffffff, 2.2); keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048); keyLight.shadow.bias = -0.0004; keyLight.shadow.normalBias = 0.6; keyLight.shadow.radius = 4;
  scene.add(keyLight, keyLight.target);
  fillLight = new THREE.DirectionalLight(0xffffff, 0.6); scene.add(fillLight);

  ground = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  grid = new THREE.GridHelper(3000, 60, 0x6b7280, 0x3f444c); grid.material.transparent = true; grid.material.opacity = 0.5; scene.add(grid);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  outline = new OutlinePass(new THREE.Vector2(256, 256), scene, camera);
  outline.edgeStrength = 3.5; outline.edgeGlow = 0; outline.edgeThickness = 1.2;
  outline.visibleEdgeColor.set('#3d8bff'); outline.hiddenEdgeColor.set('#1c3a70');
  composer.addPass(outline);
  composer.addPass(new OutputPass());

  // Materialien
  const P = (o) => new THREE.MeshPhysicalMaterial(o);
  mats.top = P({ alphaTest: 0.5, metalness: 1, sheenRoughness: 0.55, clearcoatRoughness: 0.3 });
  mats.back = P({ alphaTest: 0.5, roughness: 0.9, sheenRoughness: 0.6 });
  mats.edge = P({});
  mats.holeWall = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95 });
  for (const k of ['eyelet', 'hardware', 'studs', 'tipCap', 'keeperMetal', 'buckle', 'plateFace']) mats[k] = P({ metalness: 1, roughness: 0.3 });
  mats.slot = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.8 });
  mats.thread = P({ roughness: 0.72, sheen: 0.6, sheenRoughness: 0.5 });
  mats.keeper = P({ roughness: 0.5 });
  mats.torso = new THREE.MeshStandardMaterial({ color: '#5f636b', roughness: 0.85 });

  const ro = new ResizeObserver(resize3D); ro.observe(host);
  // Auswahl per Klick
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; $('hint').style.opacity = 0; closeDrawers(); });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || e.button !== 0) return;
    const part = pick(e); if (part) selectPart(part, true); else selectPart(null, true);
  });
  renderer.domElement.addEventListener('pointermove', (e) => { if (e.buttons) return; hoverPick(e); });
  renderer.domElement.addEventListener('dblclick', () => focusSelection());
  loop();
}

function resize3D() {
  const host = $('v3d'); const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
  renderer.setSize(w, h, false); composer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix(); needsRender = true;
}

function loop() {
  requestAnimationFrame(loop);
  if (tween) {
    const t = Math.min(1, (performance.now() - tween.t0) / tween.dur), e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    camera.position.lerpVectors(tween.p0, tween.p1, e); controls.target.lerpVectors(tween.c0, tween.c1, e);
    if (t >= 1) tween = null; needsRender = true;
  }
  if (controls.update()) needsRender = true;
  if (controls.autoRotate) needsRender = true;
  if (needsRender && belt && !recording) { needsRender = false; composer.render(); }
}
const req = () => { needsRender = true; };

const ray = new THREE.Raycaster();
function hitPart(e) {
  if (!belt) return null;
  const r = renderer.domElement.getBoundingClientRect();
  const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(v, camera);
  const hits = ray.intersectObject(belt, true).filter((h) => h.object.visible && h.object.userData.part);
  return hits.length ? hits[0].object.userData.part : null;
}
function pick(e) { return hitPart(e); }
let hoverT = 0;
function hoverPick(e) {
  const now = performance.now(); if (now - hoverT < 60) return; hoverT = now;
  const p = hitPart(e); renderer.domElement.style.cursor = p ? 'pointer' : '';
}

// ---------- Texturen ----------
function canvasTex(key, canvas, srgb, resized) {
  if (!texs[key] || resized || texs[key].image !== canvas) {
    texs[key]?.dispose();
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    texs[key] = t; return [t, true];
  }
  texs[key].needsUpdate = true; return [texs[key], false];
}
const tileTexCache = new Map();
function tileTex(canvas, key) {
  const k = key + ':' + canvas.__id; if (!canvas.__id) canvas.__id = Math.random().toString(36).slice(2);
  let t = tileTexCache.get(key + ':' + canvas.__id);
  if (!t) { t = new THREE.CanvasTexture(canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); tileTexCache.set(key + ':' + canvas.__id, t); }
  void k; return t;
}
let texQuality = 'none';
function _build(q) {
  const ts = texState();
  const out = TX.buildStrapTextures(ts, lay, stitchInfo.paths, q, maxTex, () => schedule('tex'));
  texQuality = q;
  const set = (mat, prop, tex) => { if (mat[prop] !== tex) { mat[prop] = tex; mat.needsUpdate = true; } };
  const [a] = canvasTex('albedo', out.albedo, true, out.albedoResized);
  const [n] = canvasTex('normal', out.normal, false, out.normalResized);
  const [al] = canvasTex('alpha', out.alpha, false, out.alphaResized);
  const [sp] = canvasTex('spec', out.spec, false, out.specResized);
  const [bk] = canvasTex('back', out.back, true, out.backResized);
  set(mats.top, 'map', a); set(mats.top, 'normalMap', n); set(mats.top, 'alphaMap', al); set(mats.top, 'roughnessMap', sp); set(mats.top, 'metalnessMap', sp);
  set(mats.back, 'map', bk); set(mats.back, 'alphaMap', al);
  // Innenseite: eigene Normal- und Glanzkarte (Narbung, Prägung, Heißfolie innen)
  if (out.backNormal && out.backSpec) {
    const [bnm] = canvasTex('backNormal', out.backNormal, false, out.backNormalResized);
    const [bsp] = canvasTex('backSpec', out.backSpec, false, out.backSpecResized);
    set(mats.back, 'normalMap', bnm); set(mats.back, 'roughnessMap', bsp); set(mats.back, 'metalnessMap', bsp);
  } else {
    const bkind = TX.grainKind(st, 'back');
    const bn = tileTex(TX.grainNormalTile(bkind, bkind === 'suede' ? 0.5 : 0.8), 'back');
    const bsc = bkind === 'suede' ? 10 : st.leather.grainScale;
    bn.repeat.set(lay.Ltot / bsc, lay.W / bsc); set(mats.back, 'normalMap', bn);
  }
  const kind = TX.grainKind(st, 'top');
  const kn = tileTex(TX.grainNormalTile(kind, Math.min(2, st.leather.grainStrength)), 'keeper');
  kn.repeat.set(1 / st.leather.grainScale, 1 / st.leather.grainScale); set(mats.keeper, 'normalMap', kn);
  lastAlbedo = out.albedo; lastPpm = out.ppm;
  req(); draw2DSoon();
}
let lastAlbedo = null, lastPpm = 1;

let plateTexs = null;
function buildPlate() {
  const b = st.buckle; if (b.type !== 'platte' && b.type !== 'automatik') { plateTexs = null; return; }
  const PW = b.plateWidth, PH = Math.max(b.plateHeight, (st.strap.width + 2 * b.clear) * 0.6);
  const c = TX.buildPlateTextures(texState(), PW, PH, () => schedule('buckle'));
  plateTexs?.albedo?.dispose(); plateTexs?.normal?.dispose(); plateTexs?.rough?.dispose();
  const mk = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; return t; };
  plateTexs = { albedo: mk(c.albedo, true), normal: mk(c.normal), rough: mk(c.rough) };
  const m = mats.plateFace; m.map = plateTexs.albedo; m.normalMap = plateTexs.normal; m.roughnessMap = plateTexs.rough; m.needsUpdate = true;
}

function disposeGroup(g) { g.traverse((o) => { if (o.geometry && !o.geometry.userData?.__sharedModel) o.geometry.dispose(); }); }

function rebuildGeometry() {
  ensureModel();
  lay = BT.computeLayout(st); path = BT.makePath(lay); stitchInfo = BT.stitchPaths(st, lay);
  buildPlate();
  if (belt) { scene.remove(belt); disposeGroup(belt); }
  belt = BT.buildBelt(st, lay, path, mats, { stitch: stitchInfo, plateTex: plateTexs });
  scene.add(belt);
  if (torso) { scene.remove(torso); disposeGroup(torso); torso = null; }
  if (lay.worn) { torso = BT.buildTorso(lay, mats.torso, { style: st.scene.torsoStyle || 'jeans', shape: st.scene.torsoShape || 'neutral' }); torso.visible = !!st.scene.torso; scene.add(torso); }
  if (dims) { scene.remove(dims); disposeGroup(dims); dims = null; }
  if (st.scene.dims) { try { dims = BT.buildDimensions3D(st, lay, path); scene.add(dims); } catch (e) { console.warn('3D-Maße', e); } }
  placeGround();
  refreshOutline();
  if (!fitted) { fitted = true; setView(defaultView(), false); }
}
let fitted = false;
let dims = null;
let recording = false;

function placeGround() {
  const box = new THREE.Box3().setFromObject(belt);
  let gy = box.min.y - 0.3;
  if (torso && st.scene.torso) { const tb = new THREE.Box3().setFromObject(torso); gy = Math.min(gy, tb.min.y - 0.3); }
  ground.position.y = gy; grid.position.y = gy + 0.2;
  const sph = box.getBoundingSphere(new THREE.Sphere()); const c = sph.center, R = Math.max(150, sph.radius);
  const env = ENV[st.scene.env] || ENV.studio;
  keyLight.position.set(c.x + R * env.kp[0], c.y + R * env.kp[1], c.z + R * env.kp[2]); keyLight.target.position.copy(c);
  const sc = keyLight.shadow.camera; const ext = R * 1.6; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = R * 8; sc.updateProjectionMatrix();
  fillLight.position.set(c.x - R * 1.5, c.y + R * 0.6, c.z - R * 0.8);
}

// ---------- Materialwerte ----------
function setMetal(m, id, custom) {
  const f = TX.finishOf(id, custom);
  m.color.set(f.c); m.roughness = f.r; m.metalness = f.m; m.anisotropy = f.aniso || 0; m.anisotropyRotation = Math.PI / 2;
}
function updateMaterials() {
  const L = st.leather;
  const t = mats.top; t.roughness = L.roughness; t.sheen = L.sheen; t.sheenColor.set(TX.shade(L.color, 0.35));
  t.clearcoat = L.clearcoat; t.clearcoatRoughness = 0.12 + 0.3 * (1 - L.clearcoat);
  const b = mats.back, BK = TX.resolveBack(st);
  b.roughness = BK.roughness; b.sheen = BK.sheen; b.sheenColor.set(TX.shade(BK.color, 0.3)); b.clearcoat = BK.clearcoat; b.clearcoatRoughness = 0.12 + 0.3 * (1 - BK.clearcoat);
  b.metalness = 1;
  const e = mats.edge, E = st.edge;
  if (E.style === 'lackiert') { e.color.set(E.color); e.roughness = 0.62 - 0.5 * E.gloss; e.clearcoat = E.gloss * 0.7; }
  else if (E.style === 'roh') { e.color.set(TX.shade(L.backStyle === 'gleich' ? L.color : L.backColor, 0.05)); e.roughness = 0.93; e.clearcoat = 0; }
  else { e.color.set(L.color); e.roughness = L.roughness; e.clearcoat = L.clearcoat; }
  mats.holeWall.color.set(TX.shade(L.color, -0.55));
  mats.thread.color.set(st.stitch.color); mats.thread.sheenColor.set(TX.shade(st.stitch.color, 0.4));
  const k = mats.keeper; k.color.set(st.keepers.color); k.roughness = L.roughness; k.sheen = L.sheen; k.clearcoat = L.clearcoat;
  const cust = { color: st.buckle.color, roughness: st.buckle.roughness, metalness: st.buckle.metalness };
  setMetal(mats.buckle, st.buckle.finish, cust); setMetal(mats.hardware, st.buckle.finish, cust); setMetal(mats.plateFace, st.buckle.finish, cust);
  setMetal(mats.eyelet, st.holes.eyeletFinish); setMetal(mats.studs, st.studs.finish); setMetal(mats.tipCap, st.tipCap.finish); setMetal(mats.keeperMetal, st.keepers.finish);
  for (const m of Object.values(mats)) m.wireframe = !!st.scene.wire;
  req();
}

// ---------- Szene ----------
const ENV = {
  studio: { env: 1.0, key: '#ffffff', ki: 2.2, fill: '#ffffff', fi: 0.6, hemi: 0.35, kp: [1.2, 2.2, 1.6] },
  warm: { env: 0.8, key: '#ffd4a3', ki: 2.5, fill: '#ffe5c8', fi: 0.5, hemi: 0.3, kp: [1.4, 1.8, 1.2] },
  kuehl: { env: 0.95, key: '#d8e6ff', ki: 2.2, fill: '#c9dcff', fi: 0.7, hemi: 0.35, kp: [-1.2, 2.2, 1.6] },
  abend: { env: 0.35, key: '#ffbe85', ki: 3.2, fill: '#6f87b8', fi: 0.25, hemi: 0.12, kp: [2.2, 0.9, 1.0] },
  tag: { env: 1.3, key: '#fff8ec', ki: 3.0, fill: '#ffffff', fi: 0.8, hemi: 0.5, kp: [0.8, 2.6, 1.3] },
};
let bgTex = null, bgImgKey = null;
function applyScene() {
  const sc = st.scene, env = ENV[sc.env] || ENV.studio;
  if (sc.bgImage && IMAGES[sc.bgImage]) {
    if (bgImgKey !== sc.bgImage) {
      bgImgKey = sc.bgImage;
      const img = new Image();
      img.onload = () => {
        if (st.scene.bgImage !== sc.bgImage) return;
        bgTex?.dispose();
        bgTex = new THREE.Texture(img);
        bgTex.colorSpace = THREE.SRGBColorSpace;
        bgTex.needsUpdate = true;
        scene.background = bgTex;
        req();
      };
      img.src = IMAGES[sc.bgImage];
    }
  } else {
    bgImgKey = null;
    const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, sc.bg); g.addColorStop(1, sc.bg2); x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    bgTex?.dispose(); bgTex = new THREE.CanvasTexture(c); bgTex.colorSpace = THREE.SRGBColorSpace; scene.background = bgTex;
  }
  scene.environmentIntensity = env.env;
  keyLight.color.set(env.key); keyLight.intensity = env.ki; fillLight.color.set(env.fill); fillLight.intensity = env.fi; hemi.intensity = env.hemi;
  renderer.toneMappingExposure = sc.exposure;
  keyLight.castShadow = !!sc.shadows; ground.visible = !!sc.shadows;
  grid.visible = !!sc.grid;
  controls.autoRotate = !!sc.autoRotate; controls.autoRotateSpeed = sc.rotateSpeed * 1.5;
  if (torso) { torso.visible = !!sc.torso; torso.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m) m.wireframe = !!sc.wire; }); }); }
  if (belt) placeGround();
  for (const m of Object.values(mats)) m.wireframe = !!sc.wire;
  renderToolbar();
  req();
}

// ---------- Kamera ----------
const VIEWS = {
  front: [0, 0.08, 1], back: [0, 0.08, -1], left: [-1, 0.1, 0], right: [1, 0.1, 0], top: [0, 1, 0.0001],
  iso: [0.8, 0.5, 1], worn: [0.42, 0.26, 1], flat: [0, 1, 0.42], coil: [0.55, 0.62, 1],
};
function defaultView() { return lay.mode === 'flach' ? 'flat' : lay.mode === 'aufgerollt' ? 'coil' : 'worn'; }
function setView(name, anim = true) {
  if (!belt) return;
  let box = new THREE.Box3().setFromObject(belt); let dir = VIEWS[name];
  if (name === 'buckle') {
    box = new THREE.Box3(); belt.traverse((o) => { if (o.isMesh && o.userData.part === 'buckle') box.expandByObject(o); });
    const n = path.f0.N.clone(); dir = [n.x + 0.25, n.y + 0.35, n.z + 0.25];
  } else if (name === 'tip') {
    const fr = path.main(lay.L - 30); box = new THREE.Box3().setFromCenterAndSize(fr.p, new THREE.Vector3(70, 50, 70));
    const n = fr.N.clone(); dir = [n.x + 0.2, n.y + 0.5, n.z + 0.2];
  } else if (name === 'inner') {
    if (lay.mode === 'flach') {
      dir = [0, -1, 0.22];
    } else {
      const fr = path.main(lay.L * 0.48);
      box = new THREE.Box3().setFromCenterAndSize(fr.p, new THREE.Vector3(180, 90, 180));
      const n = fr.N.clone().negate();
      dir = [n.x + 0.15, n.y + 0.28, n.z + 0.15];
    }
  }
  if (!dir) dir = VIEWS.iso;
  const sph = box.getBoundingSphere(new THREE.Sphere());
  const d = new THREE.Vector3(...dir).normalize();
  // Abstand so, dass die Box in beide Richtungen ins Bild passt
  const up = Math.abs(d.y) > 0.99 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, d).normalize(); const up2 = new THREE.Vector3().crossVectors(d, right).normalize();
  let ex = 0, ey = 0, ez = 0; const c = sph.center;
  for (let i = 0; i < 8; i++) { const q = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
    ex = Math.max(ex, Math.abs(q.dot(right))); ey = Math.max(ey, Math.abs(q.dot(up2))); ez = Math.max(ez, q.dot(d)); }
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), th = tv * camera.aspect;
  const dist = Math.max(ex / th, ey / tv) * 1.12 + ez;
  const p1 = c.clone().addScaledVector(d, dist);
  if (anim) tween = { t0: performance.now(), dur: 520, p0: camera.position.clone(), p1, c0: controls.target.clone(), c1: c.clone() };
  else { camera.position.copy(p1); controls.target.copy(c); controls.update(); }
  req();
}
function focusSelection() { if (selPart === 'buckle') setView('buckle'); else if (selPart === 'tip') setView('tip'); else setView(defaultView()); }

const PART_MESH = { fullModel: 'fullModel', strap: 'strap', leather: 'strap', back: 'strap', edge: 'strap', pattern: 'strap', text: 'strap', logo: 'strap', holes: 'holes', stitch: 'stitch', keepers: 'keepers', tip: 'tip', studs: 'studs', buckle: 'buckle' };
function refreshOutline() {
  if (!belt) return; const want = outlineOn ? PART_MESH[selPart] : null; const list = [];
  if (want) belt.traverse((o) => { if (o.isMesh && o.userData.part === want) list.push(o); });
  outline.selectedObjects = list; req();
}

// ================= Ablauf von Änderungen =================
const pending = new Set(); let raf = 0, hqTimer = 0, interacting = false;
function schedule(kind) { pending.add(kind); if (!raf) raf = requestAnimationFrame(process); }
function process() {
  raf = 0; const k = new Set(pending); pending.clear();
  const draft = interacting;
  if (k.has('all') || k.has('buckle')) rebuildGeometry();
  if (k.has('all') || k.has('tex')) buildTextures(draft ? 'draft' : 'hq-pending');
  if (k.has('all') || k.has('tex') || k.has('mat') || k.has('buckle')) updateMaterials();
  if (k.has('scene') || k.has('all')) applyScene();
  renderStatus(); renderOB(); draw2DSoon(); renderRef();
}
// Hohe Qualität erst nach einer kurzen Pause rechnen
function buildTextures(q) {
  if (q === 'draft') { _build('draft'); queueHQ(); return; }
  if (q === 'hq-pending') { _build('draft'); queueHQ(80); return; }
  _build('hq');
}
function queueHQ(delay = 420) {
  clearTimeout(hqTimer);
  hqTimer = setTimeout(() => {
    if (interacting) { queueHQ(); return; }
    $('busy').classList.add('on');
    setTimeout(() => { try { _build('hq'); } finally { $('busy').classList.remove('on'); } }, 30);
  }, delay);
}

function kindFor(path) { const f = S.fieldDef(path); return (f && f[3] && f[3].k) || 'all'; }
function setVal(path, v, kind) {
  S.set(st, path, v);
  if (path.startsWith('back.')) S.syncLegacyBack(st);
  schedule(kind || kindFor(path)); markDirty(); if (path.startsWith('reference.')) renderRef();
}

// ---------- Verlauf ----------
let undoStack = [], redoStack = [], lastSnap = null;
const snapNow = () => JSON.stringify(st);
function commit(label) {
  const cur = snapNow(); if (cur === lastSnap) return;
  undoStack.push({ label, snap: lastSnap }); if (undoStack.length > 100) undoStack.shift();
  redoStack = []; lastSnap = cur; renderUndo(); autosave();
  if (libTab === 'verlauf') renderLib();
}
function restore(snap) { st = S.normalize(JSON.parse(snap)); lastSnap = snap; afterLoad(false); }
function undo() { const e = undoStack.pop(); if (!e) return; redoStack.push({ label: e.label, snap: lastSnap }); restore(e.snap); toast('Rückgängig: ' + e.label); }
function redo() { const e = redoStack.pop(); if (!e) return; undoStack.push({ label: e.label, snap: lastSnap }); restore(e.snap); toast('Wiederholt: ' + e.label); }
function renderUndo() { $('bUndo').disabled = !undoStack.length; $('bRedo').disabled = !redoStack.length; }

function afterLoad(refit) {
  if (refit) fitted = false;
  schedule('all'); schedule('scene');
  $('fname').value = st.name || '';
  renderAll(); renderUndo(); markDirty();
}

// ---------- Speicherstatus & Autosicherung ----------
function markDirty() {
  const dirty = savedSnap !== JSON.stringify(st);
  $('saveState').textContent = currentId ? (dirty ? 'Ungespeicherte Änderungen' : 'Gespeichert') : 'Nicht gespeichert';
}
let asTimer = 0;
function autosave() {
  clearTimeout(asTimer);
  asTimer = setTimeout(() => { try { localStorage.setItem('gs.current', JSON.stringify({ st, images: usedImages(), id: currentId })); } catch { try { localStorage.setItem('gs.current', JSON.stringify({ st, id: currentId })); } catch {} } }, 900);
}

// ================= Oberfläche =================
function renderAll() { renderMenus(); renderToolbar(); renderLib(); renderOB(); renderPE(); renderStatus(); }

const ICON = {
  eye: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6C3.8 8.3 2 12 2 12s3.5 7 10 7c1.6 0 3-.4 4.3-1"/></svg>',
  torso: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 3c0 3-1 5-1 9s1 6 1 9M16 3c0 3 1 5 1 9s-1 6-1 9"/><path d="M7 12h10"/></svg>',
  shadow: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="9" r="5"/><ellipse cx="12" cy="20" rx="7" ry="1.6" fill="currentColor" opacity=".45" stroke="none"/></svg>',
  grid: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 8h18M3 16h18M8 3v18M16 3v18"/></svg>',
  wire: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 3 3 8v8l9 5 9-5V8z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg>',
  spin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v4h-4"/></svg>',
  cam: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  ruler: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/></svg>',
  video: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/></svg>',
  euro: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 6.5A7 7 0 1 0 17 17.5"/><path d="M4 10h9M4 14h9"/></svg>',
  laser: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2v6"/><path d="m9 8 3 4 3-4"/><path d="M3 20h18"/><path d="M6 16h12" stroke-dasharray="2 2"/></svg>',
};

function renderMenus() {
  const items = [
    ['Datei', [['Neu', newDesign], ['Aus Foto erstellen …', photoImport], ['Foto als Muster entzerren …', () => openPhotoTextureFlow()], ['Kompletten 3D-Gürtel importieren (.blend / .stl) …', () => modelImport('full')], ['3D-Modell importieren …', () => modelImport('buckle')], ['Zufallsdesign', randomize], ['Öffnen …', () => { setLibTab('gespeichert'); openDrawer('lib'); }], ['Speichern', save, MOD + '+S'], ['Speichern unter …', saveAs], '-', ['Design-Datei importieren …', () => $('fileImport').click()], ['Technische Zeichnung für Produzenten (PDF) …', techPackDialog], ['Größentabelle & Mehrfach-Export …', sizeExportDialog], ['Zuschnitt für Lasercutter (DXF/SVG) …', cadDialog], ['Material- & Kostenkalkulation …', costDialog], ['360°-Produktvideo …', videoDialog], ['Exportieren …', exportDialog, MOD + '+E']]],
    ['Bearbeiten', [['Rückgängig', undo, MOD + '+Z'], ['Wiederholen', redo, MOD + '+⇧+Z'], '-', ['Zufallsdesign', randomize, 'D'], ['Bauteil zurücksetzen', resetPart], ['Alles zurücksetzen', resetAll]]],
    ['Ansicht', [['Nur 3D', () => setLayout('3d'), 'T'], ['3D + 2D', () => setLayout('split')], ['Nur 2D', () => setLayout('2d')], '-', ['Vorne', () => setView('front'), '1'], ['Seite', () => setView('right'), '2'], ['Oben', () => setView('top'), '3'], ['Perspektive', () => setView(defaultView()), '4'], ['Schnalle', () => setView('buckle'), '5'], ['Spitze', () => setView('tip'), '6'], '-', ['3D-Maße ein/aus', () => toggleScene('dims'), 'M'], ['Riemen-Querschnitt …', crossSectionDialog], '-', ['Drehteller', () => toggleScene('autoRotate'), 'R'], ['Drahtgitter', () => toggleScene('wire'), 'W'], ['Raster', () => toggleScene('grid'), 'G']]],
    ['Colorway', [['Neue Colorway', addCw], ['Umbenennen …', renameCw], ['Löschen', delCw], '-', ['Alle vergleichen', compareCw]]],
    ['Hilfe', [['Tastenkürzel', showKeys], ['Über Gürtel Studio', showAbout]]],
  ];
  const nav = $('menus'); nav.innerHTML = '';
  items.forEach(([name, list]) => {
    const m = document.createElement('div'); m.className = 'menu' + (name !== 'Datei' ? ' hide-s' : '');
    m.innerHTML = `<button aria-haspopup="true">${name}</button><div class="drop"></div>`;
    const drop = m.querySelector('.drop');
    list.forEach((it) => {
      if (it === '-') { drop.appendChild(document.createElement('hr')); return; }
      const b = document.createElement('button'); b.innerHTML = `<span>${it[0]}</span>${it[2] ? `<kbd>${it[2]}</kbd>` : ''}`;
      b.onclick = () => { closeMenus(); it[1](); }; drop.appendChild(b);
    });
    m.firstElementChild.onclick = (e) => { e.stopPropagation(); const was = m.classList.contains('open'); closeMenus(); if (!was) m.classList.add('open'); };
    m.firstElementChild.onmouseenter = () => { if (document.querySelector('.menu.open') && !m.classList.contains('open')) { closeMenus(); m.classList.add('open'); } };
    nav.appendChild(m);
  });
  renderUploadMenu();
}
function renderUploadMenu() {
  const drop = $('upDrop'), wrap = $('upMenu'), btn = $('bUpload');
  if (!drop || !wrap || !btn) return;
  const groups = [
    ['Aus Foto übernehmen', [
      ['Gürtel-Foto analysieren …', photoImport],
      ['3D-Schnalle aus Foto …', () => openPhotoBuckleFlow()],
      ['Foto als Muster entzerren …', () => openPhotoTextureFlow()],
    ]],
    ['Bilder & Oberflächen', [
      ['Material-Foto (Außenseite) …', () => { selectPart('leather'); pickImage('leather.customImage', 'tex'); }],
      ['Futter-Foto (Innenseite) …', () => { st.back.mode = 'eigen'; st.back.patternType = 'bild'; st.back.patternAngle = 0; st.back.patternScale = st.strap.width; S.syncLegacyBack(st); selectPart('back'); pickImage('back.patternImage', 'tex'); }],
      ['Muster-Bild …', () => { st.pattern.type = 'bild'; st.pattern.angle = 0; st.pattern.scale = st.strap.width; selectPart('pattern'); pickImage('pattern.image', 'tex'); }],
      ['Logo / Grafik …', () => { selectPart('logo'); pickImage('logo.image', 'tex'); }],
      ['Hintergrundbild (Szene) …', () => { selectPart('scene'); pickImage('scene.bgImage', 'scene'); }],
    ]],
    ['Blender / 3D-Modelle (.blend, .stl)', [
      ['Kompletter 3D-Gürtel (Full-Upload .blend / .stl) …', () => modelImport('full')],
      ['3D-Schnalle (.blend / .stl) …', () => modelImport('buckle')],
      ['3D-Riemen (.blend / .stl) …', () => modelImport('strap')],
      ['3D-Endkappe (.blend / .stl) …', () => modelImport('tip')],
      ['3D-Schlaufe (.blend / .stl) …', () => modelImport('keepers')],
      ['3D-Concho / Niete (.blend / .stl) …', () => modelImport('studs')],
    ]],
    ['Schrift & Design', [
      ['Eigene Schriftart (.ttf / .otf / .woff2) …', () => { selectPart('text'); pickCustomFont('text.font'); }],
      ['Design-Datei öffnen (.json) …', () => $('fileImport').click()],
    ]],
  ];
  drop.innerHTML = '';
  groups.forEach(([title, list], gi) => {
    if (gi > 0) drop.appendChild(document.createElement('hr'));
    const h = document.createElement('div'); h.className = 'drop-h'; h.textContent = title;
    drop.appendChild(h);
    list.forEach(([label, fn]) => {
      const b = document.createElement('button'); b.innerHTML = `<span>${label}</span>`;
      b.onclick = () => { closeMenus(); fn(); };
      drop.appendChild(b);
    });
  });
  btn.onclick = (e) => { e.stopPropagation(); const was = wrap.classList.contains('open'); closeMenus(); if (!was) wrap.classList.add('open'); };
}
function closeMenus() { document.querySelectorAll('.menu.open, .tb-menu.open').forEach((m) => m.classList.remove('open')); }
document.addEventListener('click', closeMenus);

function renderToolbar() {
  if (!st) return;
  const sc = st.scene; const tb = $('tb');
  const segBtn = (val, cur, label) => `<button data-v="${val}" aria-pressed="${val === cur}">${label}</button>`;
  const anyAid = !!(sc.dims || sc.grid || sc.wire || sc.autoRotate);
  tb.innerHTML = `
    <div class="seg" id="tbMode">${segBtn('getragen', sc.view, 'Getragen')}${segBtn('flach', sc.view, 'Flach')}${segBtn('aufgerollt', sc.view, 'Aufgerollt')}</div>
    <div class="tb-menu" id="tbCamMenu">
      <button type="button" aria-haspopup="true">Kamera ▾</button>
      <div class="drop" id="tbCam">
        <button data-c="persp"><span>Standard-Perspektive</span><kbd>4</kbd></button>
        <button data-c="front"><span>Vorne</span><kbd>1</kbd></button>
        <button data-c="right"><span>Seite</span><kbd>2</kbd></button>
        <button data-c="top"><span>Oben</span><kbd>3</kbd></button>
        <hr>
        <button data-c="buckle"><span>Detail: Schnalle</span><kbd>5</kbd></button>
        <button data-c="tip"><span>Detail: Spitze</span><kbd>6</kbd></button>
        <button data-c="inner"><span>Innenseite ansehen</span></button>
      </div>
    </div>
    <div class="tb-menu" id="tbViewMenu">
      <button type="button" aria-haspopup="true">Ansicht ${anyAid ? '<span class="dot"></span>' : ''}▾</button>
      <div class="drop" id="tbToggles">
        <button data-t="torso" ${sc.view !== 'getragen' ? 'disabled' : ''}><span><span class="drop-chk">${sc.torso ? '✓' : ''}</span>Avatar anzeigen</span></button>
        <button data-t="shadows"><span><span class="drop-chk">${sc.shadows ? '✓' : ''}</span>Schatten</span></button>
        <button data-t="dims"><span><span class="drop-chk">${sc.dims ? '✓' : ''}</span>3D-Maße einblenden</span><kbd>M</kbd></button>
        <hr>
        <button data-t="grid"><span><span class="drop-chk">${sc.grid ? '✓' : ''}</span>Bodenraster</span><kbd>G</kbd></button>
        <button data-t="wire"><span><span class="drop-chk">${sc.wire ? '✓' : ''}</span>Drahtgitter</span><kbd>W</kbd></button>
        <button data-t="autoRotate"><span><span class="drop-chk">${sc.autoRotate ? '✓' : ''}</span>Drehteller</span><kbd>R</kbd></button>
      </div>
    </div>
    <div class="seg" id="tbLay">${segBtn('3d', layout, '3D')}${segBtn('split', layout, 'Split')}${segBtn('2d', layout, '2D')}</div>
    <div class="tb-menu" id="tbToolMenu">
      <button type="button" aria-haspopup="true">Werkzeuge ▾</button>
      <div class="drop right">
        <button id="tbTechPack"><span>Technische Zeichnung (PDF) …</span></button>
        <button id="tbCross"><span>Riemen-Querschnitt …</span></button>
        <button id="tbCost"><span>Material- &amp; Kostenkalkulator …</span></button>
        <hr>
        <button id="tbShot"><span>Render als PNG speichern</span></button>
        <button id="tbVid"><span>360°-Produktvideo …</span></button>
      </div>
    </div>`;

  tb.querySelectorAll('.tb-menu').forEach((m) => {
    m.firstElementChild.onclick = (e) => { e.stopPropagation(); const was = m.classList.contains('open'); closeMenus(); if (!was) m.classList.add('open'); };
  });
  tb.querySelectorAll('#tbMode button').forEach((b) => (b.onclick = () => { if (st.scene.view === b.dataset.v) return; setVal('scene.view', b.dataset.v, 'all'); fitted = false; commit('Darstellung: ' + b.textContent); renderToolbar(); if (selPart === 'scene') renderPE(); }));
  tb.querySelectorAll('#tbCam button').forEach((b) => (b.onclick = () => { closeMenus(); setView(b.dataset.c === 'persp' ? defaultView() : b.dataset.c); }));
  tb.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => { closeMenus(); toggleScene(b.dataset.t); }));
  tb.querySelectorAll('#tbLay button').forEach((b) => (b.onclick = () => setLayout(b.dataset.v)));
  $('tbCross').onclick = () => { closeMenus(); crossSectionDialog(); };
  $('tbCost').onclick = () => { closeMenus(); costDialog(); };
  $('tbTechPack').onclick = () => { closeMenus(); techPackDialog(); };
  $('tbShot').onclick = () => { closeMenus(); doExport('png'); };
  $('tbVid').onclick = () => { closeMenus(); videoDialog(); };
}
function toggleScene(k) { setVal('scene.' + k, !st.scene[k], k === 'dims' ? 'all' : 'scene'); commit((st.scene[k] ? 'An: ' : 'Aus: ') + ({ torso: 'Avatar', shadows: 'Schatten', grid: 'Raster', wire: 'Drahtgitter', autoRotate: 'Drehteller', dims: '3D-Maße' }[k] || k)); renderToolbar(); if (selPart === 'scene') renderPE(); }
function setLayout(l) {
  layout = l; const v = $('views'); v.classList.toggle('split', l === 'split'); v.classList.toggle('only2d', l === '2d');
  v.classList.toggle('vert', l === 'split' && v.clientWidth < 900);
  renderToolbar(); setTimeout(() => { resize3D(); draw2DNow(); }, 30);
}

// ---------- Bibliothek ----------
const LIB_TABS = [['vorlagen', 'Vorlagen'], ['material', 'Material'], ['schnallen', 'Schnallen'], ['muster', 'Muster'], ['finish', 'Finish'], ['gespeichert', 'Gespeichert'], ['verlauf', 'Verlauf']];
function setLibTab(t) { libTab = t; renderLib(); }
function renderLib() {
  $('libTabs').innerHTML = LIB_TABS.map(([k, n]) => `<button role="tab" data-k="${k}" aria-selected="${k === libTab}">${n}</button>`).join('');
  $('libTabs').querySelectorAll('button').forEach((b) => (b.onclick = () => setLibTab(b.dataset.k)));
  const body = $('libBody');
  if (libTab === 'vorlagen') {
    body.innerHTML = `<div class="photo-cta"><button class="btn pri" id="libPhoto">Aus Foto erstellen</button><span>Foto hochladen für lokale Farb-/KI-Analyse oder um einen Ausschnitt als Muster zu entzerren.</span></div><div class="cards">${S.TEMPLATES.map((t) => `<button class="card" data-id="${t.id}"><img alt="" src="${miniBelt(t)}"><span class="t">${esc(t.name)}</span><span class="d">${esc(t.desc)}</span></button>`).join('')}</div><p class="lib-note">Eine Vorlage ersetzt den Entwurf. Mit Rückgängig kommst du zurück.</p>`;
    $('libPhoto').onclick = photoImport;
    body.querySelectorAll('.card').forEach((b) => (b.onclick = () => {
      const t = S.TEMPLATES.find((x) => x.id === b.dataset.id); const ns = S.normalize(S.templateState(t));
      ns.scene = st.scene; st = ns; currentId = null; savedSnap = null; afterLoad(true); commit('Vorlage: ' + t.name);
    }));
  } else if (libTab === 'material') {
    body.innerHTML = `<div class="cards">${Object.entries(S.MATERIALS).map(([k, m]) => `<button class="card ${st.leather.material === k ? 'on' : ''}" data-id="${k}"><img alt="" src="${TX.swatch(k, st.leather.color)}"><span class="t">${esc(m.name)}</span></button>`).join('')}</div><p class="lib-note">Setzt Narbung, Rauheit und Glanz. Die Farbe bleibt.</p>`;
    body.querySelectorAll('.card').forEach((b) => (b.onclick = () => { S.applyMaterialPreset(st, b.dataset.id); schedule('tex'); markDirty(); commit('Material: ' + S.MATERIALS[b.dataset.id].name); renderLib(); if (['leather'].includes(selPart)) renderPE(); }));
  } else if (libTab === 'schnallen') {
    body.innerHTML = `<div class="cards">${S.BUCKLE_CARDS.map((c) => `<button class="card" data-id="${c.id}"><img alt="" src="${buckleIcon(c)}"><span class="t">${esc(c.name)}</span></button>`).join('')}</div>
      <div class="lib-h">Eigene 3D-Modelle (Schnalle, Riemen, Endkappe, Schlaufe, Concho)</div><div style="padding:0 10px"><button class="btn" id="libModel" style="width:100%">Blender / 3D-Datei importieren (.blend, .stl)</button></div><div class="cards" id="modelLib"></div>
      <p class="lib-note">Jedes 3D-Modell lässt sich als Schnalle, Riemen, Endkappe, Schlaufe oder Zierniete/Concho andocken.</p>`;
    $('libModel').onclick = () => modelImport(activeModelSlot()); renderModelLib();
    body.querySelectorAll('.cards:first-of-type .card').forEach((b) => (b.onclick = () => { const c = S.BUCKLE_CARDS.find((x) => x.id === b.dataset.id); for (const [k, v] of Object.entries(c.set)) S.set(st, k, v); schedule('all'); markDirty(); commit('Schnalle: ' + c.name); selectPart('buckle'); }));
  } else if (libTab === 'muster') {
    body.innerHTML = `<div class="photo-cta"><button class="btn" id="libPhotoTex">Aus Foto als Muster entzerren</button><span>Ausschnitt aus Referenzfoto oder neuem Foto perspektivisch entzerren &amp; nahtlos kacheln.</span></div><div class="cards">${Object.entries(S.PATTERNS).map(([k, n]) => `<button class="card ${st.pattern.type === k ? 'on' : ''}" data-id="${k}"><img alt="" src="${TX.patternSwatch(st, k)}"><span class="t">${esc(n)}</span></button>`).join('')}</div>`;
    $('libPhotoTex').onclick = () => openPhotoTextureFlow();
    body.querySelectorAll('.card').forEach((b) => (b.onclick = () => {
      const k = b.dataset.id; st.pattern.type = k;
      if (k === 'geflecht' || k === 'korb') st.pattern.emboss = Math.max(st.pattern.emboss, 0.9);
      schedule('tex'); markDirty(); commit('Muster: ' + S.PATTERNS[k]); renderLib(); selectPart('pattern');
      if (k === 'bild' && !st.pattern.image) pickImage('pattern.image');
    }));
  } else if (libTab === 'finish') {
    body.innerHTML = `<div class="cards">${Object.entries(S.FINISHES).filter(([k]) => k !== 'eigene').map(([k, f]) => `<button class="card ${st.buckle.finish === k ? 'on' : ''}" data-id="${k}"><span class="ph-img" style="background:radial-gradient(circle at 35% 30%, #fff 0, ${f.c} 28%, ${TX.shade(f.c, -0.55)} 78%)"></span><span class="t">${esc(f.name)}</span></button>`).join('')}</div><p class="lib-note">Gilt für alle Metallteile: Schnalle, Ösen, Nieten, Endkappe, Metallschlaufen.</p>`;
    body.querySelectorAll('.card').forEach((b) => (b.onclick = () => { const k = b.dataset.id; for (const p of ['buckle.finish', 'holes.eyeletFinish', 'studs.finish', 'tipCap.finish', 'keepers.finish']) S.set(st, p, k); schedule('mat'); markDirty(); commit('Finish: ' + S.FINISHES[k].name); renderLib(); }));
  } else if (libTab === 'gespeichert') {
    body.innerHTML = `<div style="padding:10px;display:flex;gap:6px"><button class="btn pri" id="lsSave">Aktuellen Entwurf speichern</button></div><div id="savedList"><p class="lib-note">Wird geladen …</p></div><p class="lib-note">${store.db ? 'Entwürfe liegen privat in deinem Konto.' : 'Entwürfe liegen in diesem Browser. Für eine Sicherung: Export → Design-Datei.'}</p>`;
    $('lsSave').onclick = save; renderSaved();
  } else if (libTab === 'verlauf') {
    const items = [['Start', -1, 'past']].concat(undoStack.map((e, i) => [e.label, i, 'past']));
    const cur = undoStack.length - 1;
    body.innerHTML = `<ul class="hist">${items.map(([l, i]) => `<li class="${i === cur ? 'cur' : ''}"><button data-i="${i}"><span>${esc(l)}</span></button></li>`).join('')}${redoStack.slice().reverse().map((e, j) => `<li class="fut"><button data-r="${j}"><span>${esc(e.label)}</span></button></li>`).join('')}</ul>`;
    body.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { const i = +b.dataset.i; while (undoStack.length - 1 > i) { const e = undoStack.pop(); redoStack.push({ label: e.label, snap: lastSnap }); lastSnap = e.snap; } restore(lastSnap); renderLib(); }));
    body.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => { const n = +b.dataset.r + 1; for (let k = 0; k < n; k++) { const e = redoStack.pop(); undoStack.push({ label: e.label, snap: lastSnap }); lastSnap = e.snap; } restore(lastSnap); renderLib(); }));
  }
}

function miniBelt(t) {
  const s = S.templateState(t); const c = document.createElement('canvas'); c.width = 180; c.height = 120; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 120); g.addColorStop(0, '#3a3d43'); g.addColorStop(1, '#1d1f23'); x.fillStyle = g; x.fillRect(0, 0, 180, 120);
  const h = Math.max(14, s.strap.width * 0.75), y = 60 - h / 2;
  const sw = new Image(); void sw;
  x.fillStyle = s.leather.color; x.beginPath(); x.roundRect ? x.roundRect(30, y, 160, h, 3) : x.rect(30, y, 160, h); x.fill();
  if (s.pattern.type === 'streifen') { x.fillStyle = s.pattern.color2; for (let i = 0; i < 3; i++) x.fillRect(30, y + h * (0.2 + i * 0.25), 160, h * 0.1); }
  if (s.pattern.type === 'monogramm' || s.pattern.type === 'korb' || s.pattern.type === 'geflecht') { x.fillStyle = s.pattern.color2; x.globalAlpha = 0.6; for (let i = 40; i < 180; i += 12) x.fillRect(i, y + 3, 5, h - 6); x.globalAlpha = 1; }
  if (s.stitch.enabled) { x.strokeStyle = s.stitch.color; x.setLineDash([4, 2]); x.lineWidth = 1.2; x.strokeRect(34, y + 3, 160, h - 6); x.setLineDash([]); }
  if (s.studs.enabled) { x.fillStyle = (S.FINISHES[s.studs.finish] || {}).c; for (let i = 70; i < 180; i += 14) { x.beginPath(); x.arc(i, y + h * 0.3, 2.2, 0, 7); x.arc(i, y + h * 0.7, 2.2, 0, 7); x.fill(); } }
  const fc = (S.FINISHES[s.buckle.finish] || S.FINISHES.silber).c;
  x.strokeStyle = fc; x.fillStyle = fc; x.lineWidth = 4;
  if (s.buckle.type === 'platte' || s.buckle.type === 'automatik') { x.beginPath(); if (s.buckle.form === 'oval' || s.buckle.form === 'kreis') x.ellipse(40, 60, 22, h * 0.8, 0, 0, 7); else x.rect(16, 60 - h * 0.75, 48, h * 1.5); x.fill(); }
  else { x.beginPath(); if (s.buckle.form === 'oval' || s.buckle.form === 'kreis') x.ellipse(36, 60, 18, h * 0.68, 0, 0, 7); else x.rect(18, 60 - h * 0.62, 34, h * 1.24); x.stroke(); }
  return c.toDataURL();
}
function buckleIcon(c) {
  const t = c.set['buckle.type'], f = c.set['buckle.form'];
  const cv = document.createElement('canvas'); cv.width = 180; cv.height = 120; const x = cv.getContext('2d');
  x.fillStyle = '#2a2d33'; x.fillRect(0, 0, 180, 120);
  x.fillStyle = '#7a4426'; x.fillRect(100, 44, 80, 32);
  const g = x.createLinearGradient(0, 20, 0, 100); g.addColorStop(0, '#f2f3f5'); g.addColorStop(1, '#8e939b'); x.strokeStyle = g; x.fillStyle = g; x.lineWidth = 6;
  const shape = (x0, y0, w, h) => { x.beginPath(); if (f === 'oval') x.ellipse(x0 + w / 2, y0 + h / 2, w / 2, h / 2, 0, 0, 7); else if (f === 'kreis') x.arc(x0 + w / 2, y0 + h / 2, Math.max(w, h) / 2, 0, 7); else if (f === 'd') { x.moveTo(x0 + w, y0); x.lineTo(x0 + w * 0.5, y0); x.ellipse(x0 + w * 0.5, y0 + h / 2, w * 0.5, h / 2, 0, -Math.PI / 2, -Math.PI * 1.5, true); x.lineTo(x0 + w, y0 + h); x.closePath(); } else if (x.roundRect) x.roundRect(x0, y0, w, h, f === 'abgerundet' ? 12 : 3); else x.rect(x0, y0, w, h); };
  if (t === 'platte' || t === 'automatik') { shape(46, 30, 74, 60); x.fill(); x.fillStyle = 'rgba(0,0,0,.25)'; if (t === 'automatik') x.fillRect(52, 36, 10, 48); }
  else if (t === 'ringe') { shape(56, 32, 50, 56); x.stroke(); shape(70, 32, 50, 56); x.stroke(); }
  else {
    shape(54, 28, 52, 64); x.stroke();
    if (t === 'mittelsteg') { x.beginPath(); x.moveTo(80, 28); x.lineTo(80, 92); x.stroke(); }
    x.lineWidth = 4; const ys = t === 'doppeldorn' ? [48, 72] : [60]; for (const y of ys) { x.beginPath(); x.moveTo(t === 'mittelsteg' ? 80 : 104, y); x.lineTo(54, y); x.stroke(); }
  }
  return cv.toDataURL();
}

// ---------- Objektbrowser ----------
function chipColor(p) {
  if (!p) return null; const v = S.get(st, p);
  if (/finish$/i.test(p)) { const f = S.FINISHES[v] || S.FINISHES.silber; return v === 'eigene' ? st.buckle.color : f.c; }
  return v;
}
function renderOB() {
  if (!st) return;
  const cw = $('cwBar');
  cw.innerHTML = `<select id="cwSel" aria-label="Colorway">${st.colorways.map((c, i) => `<option value="${i}" ${i === st.activeCw ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <button class="ib" id="cwAdd" title="Neue Colorway" aria-label="Neue Colorway" style="width:28px;height:28px"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg></button>
    <button class="ib" id="cwCmp" title="Alle Colorways vergleichen" aria-label="Colorways vergleichen" style="width:28px;height:28px"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="8" height="16" rx="1.5"/><rect x="13" y="4" width="8" height="16" rx="1.5"/></svg></button>`;
  $('cwSel').onchange = (e) => switchCw(+e.target.value);
  $('cwAdd').onclick = addCw; $('cwCmp').onclick = compareCw;
  let html = '', g = '';
  for (const p of S.PARTS) {
    if (p.group !== g) { g = p.group; html += `<div class="og">${esc(g)}</div>`; }
    const vis = p.vis ? st.vis[p.vis] !== false : null; const col = chipColor(p.chip);
    const editable = p.chip && !/finish$/i.test(p.chip);
    html += `<div class="orow ${selPart === p.id ? 'sel' : ''}" data-id="${p.id}">
      ${p.vis ? `<button class="eye ${vis ? '' : 'off'}" data-vis="${p.vis}" title="${vis ? 'Ausblenden' : 'Einblenden'}" aria-label="${vis ? 'Ausblenden' : 'Einblenden'}">${vis ? ICON.eye : ICON.eyeOff}</button>` : '<span></span>'}
      <span class="on">${esc(p.name)}</span>
      ${col ? `<span class="chip" style="background:${esc(col)}">${editable ? `<input type="color" value="${esc(col)}" data-chip="${p.chip}" aria-label="Farbe ${esc(p.name)}">` : ''}</span>` : '<span></span>'}
    </div>`;
  }
  $('olist').innerHTML = html;
  $('obCount').textContent = `${S.PARTS.length} Objekte`;
  $('olist').querySelectorAll('.orow').forEach((r) => (r.onclick = (e) => { if (e.target.closest('.eye,input')) return; selectPart(r.dataset.id, false); }));
  $('olist').querySelectorAll('.eye').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); const k = b.dataset.vis; st.vis[k] = st.vis[k] === false; schedule('all'); commit((st.vis[k] ? 'Einblenden: ' : 'Ausblenden: ') + k); }));
  $('olist').querySelectorAll('[data-chip]').forEach((inp) => {
    inp.oninput = () => { setVal(inp.dataset.chip, inp.value); inp.parentElement.style.background = inp.value; if (S.PARTS.find((p) => p.id === selPart)?.fields.some((f) => f[0] === inp.dataset.chip)) syncPE(); };
    inp.onchange = () => commit('Farbe: ' + (S.fieldDef(inp.dataset.chip)?.[1] || ''));
  });
}

function selectPart(id, fromViewport) {
  outlineOn = true;
  if (!id) { selPart = null; } else {
    const map = { fullModel: 'fullModel', strap: 'strap', buckle: 'buckle', holes: 'holes', stitch: 'stitch', keepers: 'keepers', tip: 'tip', studs: 'studs', torso: 'scene' };
    selPart = fromViewport ? (map[id] || id) : id;
  }
  renderOB(); renderPE(); refreshOutline(); renderStatus();
  if (fromViewport && selPart && innerWidth <= 760) openDrawer('side');
}

// ---------- Eigenschaften (mit einklappbaren Gruppen & Upload ganz oben) ----------
const peGroupState = new Map();
function peGroupOf(partId, path) {
  if (partId === 'fullModel') {
    if (/^fullModel\.(enabled|model|mode|mat)$/.test(path)) return ['Full-Upload (Blender / STL)', true];
    return ['Größe, Drehung & Position', false];
  }
  if (partId === 'strap') {
    if (/^strap\.(style|model)/.test(path)) return ['3D-Riemen (Blender)', true];
    if (/size|width|thickness|tipBeyond/.test(path)) return ['Maße', true];
    return ['Spitze, Umschlag & Details', false];
  }
  if (partId === 'leather') {
    if (/material|color|custom/.test(path)) return ['Basis & Materialbild', true];
    return ['Oberfläche, Narbung & Patina', false];
  }
  if (partId === 'back') {
    if (/^back\.(mode|material|color|roughness|sheen|clearcoat|grain|variation|wear)/.test(path)) return ['Material & Farbe innen', true];
    if (/^back\.pattern/.test(path)) return ['Muster innen', false];
    if (/^back\.(text|logo)/.test(path)) return ['Text & Logo innen', false];
    return ['Innenstempel', false];
  }
  if (partId === 'buckle') {
    if (/type|form|finish|color|roughness|metalness|model$|modelMat/.test(path)) return ['Typ, Modell & Finish', true];
    if (/modelScale|modelRot|modelOff/.test(path)) return ['3D-Modell Position & Drehung', false];
    if (/plate|ornament|patina/.test(path)) return ['Platten-Gravur & Grafik', false];
    return ['Maße & Dorn', false];
  }
  if (partId === 'keepers' || partId === 'tip' || partId === 'studs') {
    if (/modelScale|modelRot|modelOff/.test(path)) return ['3D-Modell Position & Drehung', false];
    return ['Grundeinstellungen', true];
  }
  if (partId === 'pattern') {
    if (/type|image|text|color/.test(path)) return ['Muster & Farben', true];
    return ['Größe, Winkel & Prägung', false];
  }
  if (partId === 'scene') {
    if (/view|torso|dims|reference/.test(path)) return ['Darstellung & Avatar', true];
    return ['Licht, Hintergrund & Hilfen', false];
  }
  return [null, true];
}

function renderPE() {
  const body = $('pebody'); const part = S.PARTS.find((p) => p.id === selPart);
  if (!part) { $('peTitle').textContent = 'Eigenschaften'; body.innerHTML = '<p class="lib-note" style="padding:14px 12px">Wähle ein Bauteil im Objektbrowser oder klicke es im 3D-Fenster an.</p>'; return; }
  $('peTitle').textContent = part.name;
  body.innerHTML = '';

  // 1. Kontext-Upload-Leiste direkt OBEN (ohne Scrollen erreichbar)
  const upBox = buildPartUploadBox(part.id);
  if (upBox) body.appendChild(upBox);

  // 2. Sichtbare Felder sammeln und bei umfangreichen Bauteilen sauber in einklappbare Gruppen gliedern
  const visible = part.fields.filter(([, , , o = {}]) => !o.showIf || o.showIf(st));
  const groups = new Map();
  for (const f of visible) {
    const [gName, defOpen] = peGroupOf(part.id, f[0]);
    const key = gName || '__flat';
    if (!groups.has(key)) groups.set(key, { name: gName, defOpen, fields: [] });
    groups.get(key).fields.push(f);
  }

  if (groups.size <= 1 || visible.length <= 6) {
    for (const [p, label, type, o = {}] of visible) body.appendChild(fieldEl(p, label, type, o));
  } else {
    for (const [, grp] of groups) {
      const stateKey = `${part.id}:${grp.name}`;
      const isOpen = peGroupState.has(stateKey) ? peGroupState.get(stateKey) : grp.defOpen;
      const det = document.createElement('details');
      det.className = 'pe-grp';
      if (isOpen) det.open = true;
      det.innerHTML = `<summary>${esc(grp.name)}</summary><div class="pe-grp-body"></div>`;
      det.addEventListener('toggle', () => peGroupState.set(stateKey, det.open));
      const inner = det.querySelector('.pe-grp-body');
      for (const [p, label, type, o = {}] of grp.fields) inner.appendChild(fieldEl(p, label, type, o));
      body.appendChild(det);
    }
  }

  if (part.id === 'strap' || part.id === 'leather') {
    const a = document.createElement('div'); a.className = 'pe-actions';
    a.innerHTML = `<button class="btn" id="peLib">${part.id === 'leather' ? 'Materialbibliothek' : 'Vorlagen'} öffnen</button>`;
    body.appendChild(a); $('peLib').onclick = () => { setLibTab(part.id === 'leather' ? 'material' : 'vorlagen'); openDrawer('lib'); };
  } else if (part.id === 'back') {
    const a = document.createElement('div'); a.className = 'pe-actions';
    a.innerHTML = `<button class="btn" id="peViewInner">Innenseite ansehen</button><button class="btn" id="peCross">Querschnitt</button>`;
    body.appendChild(a);
    $('peViewInner').onclick = () => { if (st.scene.view === 'getragen' && st.scene.torso) { setVal('scene.view', 'flach', 'all'); fitted = false; renderToolbar(); setTimeout(() => setView('inner'), 40); } else setView('inner'); };
    $('peCross').onclick = crossSectionDialog;
  } else if (['fullModel', 'tip', 'keepers', 'studs', 'buckle'].includes(part.id)) {
    const a = document.createElement('div'); a.className = 'pe-actions';
    a.innerHTML = `<button class="btn" id="peModLib">3D-Modell-Bibliothek</button>`;
    body.appendChild(a); $('peModLib').onclick = () => { setLibTab('schnallen'); openDrawer('lib'); setTimeout(() => $('modelLib')?.scrollIntoView({ block: 'start' }), 60); };
  }
}

function buildPartUploadBox(partId) {
  const btns = [];
  if (partId === 'fullModel') {
    btns.push(['Kompletten 3D-Gürtel hochladen (.blend, .stl)', () => modelImport('full')]);
  } else if (partId === 'strap') {
    btns.push(['Kompletter 3D-Gürtel (Full-Upload)', () => modelImport('full')]);
    btns.push(['Blender / 3D-Riemen (.blend, .stl)', () => modelImport('strap')]);
    btns.push(['Gürtel-Foto analysieren', photoImport]);
    btns.push(['Foto als Muster entzerren', () => openPhotoTextureFlow()]);
  } else if (partId === 'leather') {
    btns.push(['Material-Foto hochladen', () => pickImage('leather.customImage', 'tex')]);
    btns.push(['Aus Foto entzerren', () => openPhotoTextureFlow()]);
    btns.push(['Farbe aus Bild', () => pickColorFromImage('leather.color', 'Lederfarbe', 'tex')]);
  } else if (partId === 'back') {
    btns.push(['Futter-Bild hochladen', () => { st.back.mode = 'eigen'; st.back.patternType = 'bild'; st.back.patternAngle = 0; st.back.patternScale = st.strap.width; S.syncLegacyBack(st); pickImage('back.patternImage', 'tex'); }]);
    btns.push(['Innen-Logo hochladen', () => pickImage('back.logoImage', 'tex')]);
    btns.push(['Farbe aus Bild', () => { st.back.mode = 'eigen'; S.syncLegacyBack(st); pickColorFromImage('back.color', 'Farbe innen', 'tex'); }]);
  } else if (partId === 'edge') {
    btns.push(['Kantenfarbe aus Foto', () => { st.edge.style = 'lackiert'; pickColorFromImage('edge.color', 'Kantenfarbe', 'mat'); }]);
  } else if (partId === 'stitch') {
    btns.push(['Garnfarbe aus Foto', () => { st.stitch.enabled = true; pickColorFromImage('stitch.color', 'Garnfarbe', 'mat'); }]);
  } else if (partId === 'holes') {
    btns.push(['Ösen-Farbe aus Foto', () => { st.holes.eyelets = true; pickImage('reference.image', 'none'); }]);
  } else if (partId === 'keepers') {
    btns.push(['Blender / 3D (.blend, .stl)', () => modelImport('keepers')]);
    btns.push(['Farbe aus Foto', () => { st.keepers.style = 'leder'; pickColorFromImage('keepers.color', 'Schlaufenfarbe', 'mat'); }]);
  } else if (partId === 'tip') {
    btns.push(['Blender / 3D (.blend, .stl)', () => modelImport('tip')]);
  } else if (partId === 'studs') {
    btns.push(['Blender Concho (.blend, .stl)', () => modelImport('studs')]);
  } else if (partId === 'buckle') {
    btns.push(['Blender / 3D (.blend, .stl)', () => modelImport('buckle')]);
    btns.push(['Schnalle aus Foto (3D)', () => openPhotoBuckleFlow()]);
    btns.push(['Platten-Grafik (Bild)', () => { if (!['platte', 'automatik'].includes(st.buckle.type)) st.buckle.type = 'platte'; pickImage('buckle.plateImage', 'buckle'); }]);
  } else if (partId === 'pattern') {
    btns.push(['Muster-Bild hochladen', () => { st.pattern.type = 'bild'; st.pattern.angle = 0; st.pattern.scale = st.strap.width; pickImage('pattern.image', 'tex'); }]);
    btns.push(['Aus Foto entzerren', () => openPhotoTextureFlow()]);
  } else if (partId === 'text') {
    btns.push(['Eigene Schriftart (.ttf / .otf / .woff2)', () => pickCustomFont('text.font')]);
  } else if (partId === 'logo') {
    btns.push(['Logo / Grafik hochladen', () => pickImage('logo.image', 'tex')]);
  } else if (partId === 'scene') {
    btns.push(['Hintergrundbild hochladen', () => pickImage('scene.bgImage', 'scene')]);
    btns.push(['Referenzfoto hochladen', photoImport]);
  }
  if (!btns.length) return null;
  const box = document.createElement('div');
  box.className = 'pe-upload';
  box.innerHTML = `<div class="pe-upload-h"><span>Eigene Datei hochladen</span></div><div class="pe-upload-b"></div>`;
  const row = box.querySelector('.pe-upload-b');
  for (const [label, fn] of btns) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.textContent = label;
    b.onclick = fn;
    row.appendChild(b);
  }
  return box;
}
function syncPE() { // Werte aktualisieren ohne neu aufzubauen
  document.querySelectorAll('#pebody [data-p]').forEach((el) => {
    const v = S.get(st, el.dataset.p); if (document.activeElement === el) return;
    if (el.type === 'checkbox') el.checked = !!v; else if (el.type === 'range') { el.value = v; setP(el); } else if (el.type !== 'file') el.value = v ?? '';
  });
}
function setP(r) { const p = ((r.value - r.min) / (r.max - r.min)) * 100; r.style.setProperty('--p', p + '%'); }
let uid = 0;
function fieldEl(path, label, type, o) {
  const id = 'f' + ++uid; const v = S.get(st, path); const kind = o.k || 'all';
  const row = document.createElement('div'); row.className = 'f';
  const lab = `<label for="${id}">${esc(label)}</label>`;
  const done = (txt) => commit(`${label}: ${txt}`);
  if (type === 'range') {
    row.innerHTML = `${lab}<div class="rng"><input type="range" id="${id}" data-p="${path}" min="${o.min}" max="${o.max}" step="${o.step}" value="${v}"><span class="num"><input type="number" aria-label="${esc(label)} Wert" min="${o.min}" max="${o.max}" step="${o.step}" value="${v}" inputmode="decimal">${o.unit ? `<i>${o.unit}</i>` : ''}</span></div>${o.hint ? `<span class="hint2">${esc(o.hint)}</span>` : ''}`;
    const r = row.querySelector('input[type=range]'), n = row.querySelector('input[type=number]'); setP(r);
    const dec = String(o.step).includes('.') ? String(o.step).split('.')[1].length : 0;
    r.addEventListener('pointerdown', () => { interacting = true; });
    r.addEventListener('input', () => { const x = +r.value; n.value = x.toFixed(dec); setP(r); setVal(path, x, kind); });
    const end = () => { interacting = false; done(`${fmt(+r.value, dec)}${o.unit ? ' ' + o.unit : ''}`); if (kind === 'tex' || kind === 'all') queueHQ(150); };
    r.addEventListener('change', end);
    r.addEventListener('pointerup', () => { interacting = false; });
    n.addEventListener('change', () => { let x = parseFloat(String(n.value).replace(',', '.')); if (!isFinite(x)) x = +r.value; x = Math.min(o.max, Math.max(o.min, x)); n.value = x; r.value = x; setP(r); setVal(path, x, kind); end(); });
  } else if (type === 'select') {
    const opts = o.dynamicFonts ? Object.keys(S.FONTS).map((k) => [k, k]) : o.options;
    row.innerHTML = `${lab}<select class="sel2" id="${id}" data-p="${path}">${opts.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    const s = row.querySelector('select');
    s.onchange = () => {
      const val = o.num ? +s.value : s.value;
      if (o.preset) { S.applyMaterialPreset(st, val); schedule('tex'); markDirty(); }
      else if (o.backPreset) { S.applyBackPreset(st, val); S.syncLegacyBack(st); schedule('tex'); markDirty(); }
      else setVal(path, val, kind);
      if (path === 'scene.view') fitted = false;
      if (path.endsWith('Font') || path === 'text.font') loadFont(val);
      done(s.options[s.selectedIndex].text); renderPE(); if (path === 'scene.view') renderToolbar(); if (libTab === 'material' || libTab === 'muster') renderLib();
    };
  } else if (type === 'color') {
    row.innerHTML = `${lab}<div class="colr"><span class="sw" style="background:${esc(v)}"><input type="color" id="${id}" data-p="${path}" value="${esc(v)}"></span><input class="txt" value="${esc(v)}" aria-label="${esc(label)} Hex" maxlength="7"></div>`;
    const c = row.querySelector('input[type=color]'), t = row.querySelector('.txt'), sw = row.querySelector('.sw');
    c.addEventListener('input', () => { t.value = c.value; sw.style.background = c.value; interacting = true; setVal(path, c.value, kind); });
    c.addEventListener('change', () => { interacting = false; done(c.value.toUpperCase()); queueHQ(100); });
    t.addEventListener('change', () => { let x = t.value.trim(); if (!x.startsWith('#')) x = '#' + x; if (/^#[0-9a-f]{6}$/i.test(x)) { c.value = x; sw.style.background = x; setVal(path, x.toLowerCase(), kind); done(x.toUpperCase()); } else t.value = c.value; });
  } else if (type === 'toggle') {
    row.innerHTML = `${lab}<label class="tgl"><input type="checkbox" id="${id}" data-p="${path}" ${v ? 'checked' : ''}><span></span></label>`;
    const c = row.querySelector('input'); c.onchange = () => { setVal(path, c.checked, kind); done(c.checked ? 'an' : 'aus'); renderPE(); if (path.startsWith('scene.')) renderToolbar(); };
  } else if (type === 'text') {
    row.innerHTML = `${lab}<input class="txt" id="${id}" data-p="${path}" value="${esc(v)}" maxlength="${o.max || 40}" placeholder="${esc(o.placeholder || '')}">`;
    const t = row.querySelector('input'); let tm = 0;
    t.oninput = () => { setVal(path, t.value, kind); clearTimeout(tm); tm = setTimeout(() => done(`„${t.value}“`), 700); };
  } else if (type === 'model') {
    const slot = o.slot || 'buckle';
    const secKey = MODEL_SLOTS_DEF[slot]?.sec || 'buckle';
    const mName = S.get(st, `${secKey}.modelName`);
    row.innerHTML = `${lab}<div class="img-f"><span style="font-size:12.5px">${esc(mName || (v ? 'Modell' : 'Noch keins gewählt'))}</span><button class="btn" id="${id}">Datei importieren</button><button class="btn" data-lib>Bibliothek</button></div>`;
    row.querySelector('#' + id).onclick = () => modelImport(slot);
    row.querySelector('[data-lib]').onclick = () => { setLibTab('schnallen'); openDrawer('lib'); setTimeout(() => $('modelLib')?.scrollIntoView({ block: 'start' }), 60); };
  } else if (type === 'image') {
    const has = !!(v && IMAGES[v]);
    row.innerHTML = `${lab}<div class="img-f">${has ? `<img alt="" src="${IMAGES[v]}">` : ''}<button class="btn" id="${id}">${has ? 'Ersetzen' : 'Bild wählen'}</button>${has ? '<button class="btn" data-rm>Entfernen</button>' : ''}</div>`;
    row.querySelector('#' + id).onclick = () => pickImage(path);
    const rm = row.querySelector('[data-rm]'); if (rm) rm.onclick = () => { setVal(path, null, kind); done('entfernt'); renderPE(); };
  }
  return row;
}

let imgTarget = null, imgKind = 'tex';
function pickImage(path, kind = 'tex') { imgTarget = path; imgKind = kind || kindFor(path) || 'tex'; $('fileImg').value = ''; $('fileImg').click(); }
$('fileImg').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f || !imgTarget) return;
  const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
  const img = new Image(); await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; }).catch(() => null);
  if (!img.naturalWidth) { toast('Das Bild konnte nicht gelesen werden.'); return; }
  const maxD = imgTarget === 'scene.bgImage' ? 1600 : 1024;
  const sc = Math.min(1, maxD / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const png = /png|svg|gif|webp/.test(f.type);
  const id = 'img_' + Math.random().toString(36).slice(2, 10); IMAGES[id] = c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.9);
  setVal(imgTarget, id, imgKind); commit('Bild: ' + f.name); renderPE();
});

// Eigene Schriftart (.ttf / .otf / .woff / .woff2) laden
let fontTarget = 'text.font';
function pickCustomFont(path = 'text.font') { fontTarget = path; $('fileFont').value = ''; $('fileFont').click(); }
$('fileFont').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  const name = f.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9ÄÖÜäöüß _-]/g, '').trim().slice(0, 32) || 'Eigene Schrift';
  try {
    const buf = await f.arrayBuffer();
    const ff = new FontFace(name, buf);
    await ff.load();
    document.fonts.add(ff);
    S.FONTS[name] = `"${name}", sans-serif`;
    if (fontTarget === 'text.font') st.text.enabled = true;
    setVal(fontTarget, name, fontTarget.startsWith('buckle.') ? 'buckle' : 'tex');
    commit('Schriftart: ' + name);
    renderPE();
    toast('Schriftart geladen: ' + name);
  } catch (err) {
    console.error(err);
    toast('Die Schriftart konnte nicht geladen werden (.ttf, .otf, .woff2).');
  }
});

// Dominante Farbe aus einem hochgeladenen Bild übernehmen
let colorImgCfg = null;
function pickColorFromImage(path, label, kind = 'mat') { colorImgCfg = { path, label, kind }; $('fileColorImg').value = ''; $('fileColorImg').click(); }
$('fileColorImg').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f || !colorImgCfg) return;
  const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
  const img = new Image(); await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; }).catch(() => null);
  if (!img.naturalWidth) { toast('Das Bild konnte nicht gelesen werden.'); return; }
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, 64, 64);
  const d = x.getImageData(12, 12, 40, 40).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  if (!n) return;
  const hex = '#' + [r / n, g / n, b / n].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  setVal(colorImgCfg.path, hex, colorImgCfg.kind);
  commit(`${colorImgCfg.label} aus Bild (${hex.toUpperCase()})`);
  renderAll();
  toast(`${colorImgCfg.label} übernommen: ${hex.toUpperCase()}`);
});

function loadFont(name) { const css = S.FONTS[name]; if (!css || !document.fonts) return; document.fonts.load(`600 24px ${css.split(',')[0]}`).then(() => { schedule('tex'); schedule('buckle'); }).catch(() => {}); }

// ---------- Statusleiste ----------
function renderStatus() {
  if (!lay) return;
  const part = S.PARTS.find((p) => p.id === selPart);
  $('status').innerHTML = `${st.fullModel?.enabled ? `<span><b>Kompletter 3D-Gürtel:</b> ${esc(st.fullModel.modelName || '3D-Modell')}</span>` : ''}<span>Größe <b>${Math.round(lay.sC / 10)}</b></span><span>Länge <b>${fmt(lay.L, 0)} mm</b></span><span>Breite <b>${fmt(lay.W)} mm</b></span><span>Stärke <b>${fmt(lay.t)} mm</b></span>${lay.holes.length && !st.fullModel?.enabled ? `<span>Löcher <b>${st.holes.count} × ${fmt(st.holes.spacing)} mm</b></span>` : ''}${!st.fullModel?.enabled ? `<span>Schnalle <b>${esc(buckleName(st.buckle.type))}</b></span>` : ''}<span>Colorway <b>${esc(st.colorways[st.activeCw]?.name || '')}</b></span>${part ? `<span>Auswahl <b>${esc(part.name)}</b></span>` : ''}`;
}

// ---------- 2D ----------
const v2 = { zoom: 1, panX: 0, panY: 0 };
let d2t = 0;
function draw2DSoon() { clearTimeout(d2t); d2t = setTimeout(draw2DNow, 60); }
let buckle2DCache = { key: null, sprite: null };
function getBuckle2DSprite() {
  if (!st || st.buckle.type !== 'modell' || !BT.modelSlots.buckle.obj || !lay || !renderer) return null;
  const b = st.buckle;
  const key = [BT.modelSlots.buckle.ref, b.modelMat, b.finish, b.color, b.modelScale, b.modelRotX, b.modelRotY, b.modelRotZ, b.modelOffX, b.modelOffY, lay.Hi, lay.bar].join('|');
  if (buckle2DCache.key !== key) {
    buckle2DCache = { key, sprite: BT.renderBuckle2DSprite(st, lay, renderer, mats, scene?.environment) };
  }
  return buckle2DCache.sprite;
}
let fullBelt2DCache = { key: null, sprite: null };
function getFullBelt2DSprite() {
  if (!st || !st.fullModel?.enabled || !BT.modelSlots.full?.obj || !lay || !renderer) return null;
  const fm = st.fullModel;
  const key = [BT.modelSlots.full.ref, fm.mat, fm.rotX, fm.rotY, fm.rotZ, st.leather.color, st.buckle.finish, st.buckle.color].join('|');
  if (fullBelt2DCache.key !== key) {
    fullBelt2DCache = { key, sprite: BT.renderFullBelt2DSprite(st, lay, renderer, mats, scene?.environment) };
  }
  return fullBelt2DCache.sprite;
}
function draw2DNow() {
  if (layout === '3d' || !lay) return;
  const c = $('c2d'), host = $('v2d'); const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
  const ctx = c.getContext('2d');
  const theme = document.documentElement.dataset.theme;
  const pal = theme === 'light' ? PALETTE.light : PALETTE.dark;
  // Volle physische Pixelgröße + ui=dpr übergeben, da draw2D setTransform(1,0,0,1,0,0) nutzt
  const v = { zoom: v2.zoom, panX: v2.panX * dpr, panY: v2.panY * dpr };
  draw2D(ctx, pw, ph, st, lay, stitchInfo, lastAlbedo, lastPpm, v, pal, dpr, getBuckle2DSprite(), getFullBelt2DSprite());
}
function focus2D(which) {
  if (!lay) return;
  const host = $('v2d'); const w = host.clientWidth || 600, h = host.clientHeight || 400;
  const c = content2D(lay);
  const fit = Math.min((w - 20) / (c.x1 - c.x0), (h - 24) / (c.y1 - c.y0));
  const midX = (c.x0 + c.x1) / 2;
  if (which === 'fit') { v2.zoom = 1; v2.panX = 0; v2.panY = 0; }
  else if (which === 'in') { v2.zoom = Math.min(40, v2.zoom * 1.45); }
  else if (which === 'out') { v2.zoom = Math.max(0.4, v2.zoom / 1.45); }
  else if (which === 'buckle') { v2.zoom = Math.min(10, Math.max(2.5, (w * 0.45) / (Math.max(120, lay.buckleExtent + lay.F + 80) * fit))); v2.panX = (midX - (lay.F - lay.buckleExtent) * 0.35) * fit * v2.zoom; v2.panY = 0; }
  else if (which === 'tip') { const tx = lay.sC + (lay.L - lay.sC) * 0.4; v2.zoom = Math.min(10, Math.max(2.5, (w * 0.45) / (Math.max(160, lay.L - lay.sC + 120) * fit))); v2.panX = (midX - tx) * fit * v2.zoom; v2.panY = 0; }
  draw2DNow();
}
(function init2D() {
  const c = $('c2d'); let drag = null;
  c.addEventListener('wheel', (e) => { e.preventDefault(); const f = Math.exp(-e.deltaY * 0.0015); const r = c.getBoundingClientRect(); const mx = e.clientX - r.left - r.width / 2, my = e.clientY - r.top - r.height / 2;
    v2.panX = mx - (mx - v2.panX) * f; v2.panY = my - (my - v2.panY) * f; v2.zoom = Math.min(40, Math.max(0.35, v2.zoom * f)); draw2DNow(); }, { passive: false });
  c.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY, v2.panX, v2.panY]; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', (e) => { if (!drag) return; v2.panX = drag[2] + e.clientX - drag[0]; v2.panY = drag[3] + e.clientY - drag[1]; draw2DNow(); });
  c.addEventListener('pointerup', () => { drag = null; });
  c.addEventListener('pointercancel', () => { drag = null; });
  c.addEventListener('dblclick', () => focus2D('fit'));
  $('v2dBar')?.querySelectorAll('button').forEach((b) => (b.onclick = () => focus2D(b.dataset['2d'])));
  new ResizeObserver(() => draw2DSoon()).observe($('v2d'));
})();

// ---------- Colorways ----------
const cwCapture = () => { const v = {}; for (const k of S.CW_KEYS) v[k] = S.get(st, k); return v; };
const cwApply = (v) => { if (v) for (const k in v) S.set(st, k, v[k]); };
function switchCw(i) {
  if (i === st.activeCw || !st.colorways[i]) return;
  st.colorways[st.activeCw].values = cwCapture(); st.activeCw = i; cwApply(st.colorways[i].values);
  schedule('all'); commit('Colorway: ' + st.colorways[i].name); renderAll();
}
function addCw() {
  st.colorways[st.activeCw].values = cwCapture();
  const n = st.colorways.length + 1; st.colorways.push({ name: 'Colorway ' + n, values: cwCapture() });
  st.activeCw = st.colorways.length - 1; commit('Neue Colorway'); renderOB(); renderStatus(); toast('Neue Colorway angelegt. Änderungen an Farben gelten nur für sie.');
}
function renameCw() {
  const cw = st.colorways[st.activeCw];
  dialog('Colorway umbenennen', `<div class="field-row"><label for="cwName">Name</label><input id="cwName" value="${esc(cw.name)}" maxlength="40"></div>`, [['Abbrechen'], ['Umbenennen', () => { const v = $('cwName').value.trim(); if (v) { cw.name = v; commit('Colorway umbenannt'); renderOB(); renderStatus(); } }, true]]);
  setTimeout(() => $('cwName')?.select(), 30);
}
function delCw() {
  if (st.colorways.length < 2) { toast('Die letzte Colorway kann nicht gelöscht werden.'); return; }
  const name = st.colorways[st.activeCw].name;
  dialog('Colorway löschen?', `„${esc(name)}“ wird entfernt. Mit Rückgängig kannst du sie zurückholen.`, [['Abbrechen'], ['Löschen', () => { st.colorways.splice(st.activeCw, 1); st.activeCw = 0; cwApply(st.colorways[0].values); schedule('all'); commit('Colorway gelöscht'); renderAll(); }, true]]);
}
async function compareCw() {
  st.colorways[st.activeCw].values = cwCapture();
  const keep = cwCapture(), act = st.activeCw; const shots = [];
  $('busy').textContent = 'Colorways werden gerendert …'; $('busy').classList.add('on');
  await new Promise((r) => setTimeout(r, 30));
  for (let i = 0; i < st.colorways.length; i++) {
    cwApply(st.colorways[i].values || keep); rebuildGeometry(); _build('draft'); updateMaterials();
    composer.render(); shots.push(renderer.domElement.toDataURL('image/jpeg', 0.85));
    await new Promise((r) => setTimeout(r, 0));
  }
  cwApply(keep); st.activeCw = act; schedule('all');
  $('busy').classList.remove('on'); $('busy').textContent = 'Hohe Qualität wird berechnet …';
  dialog('Colorways vergleichen', `<div class="cmp">${shots.map((s, i) => `<button data-i="${i}"><img alt="" src="${s}"><b>${esc(st.colorways[i].name)}</b></button>`).join('')}</div>`, [['Schließen']], true);
  document.querySelectorAll('.cmp button').forEach((b) => (b.onclick = () => { closeDialog(); switchCw(+b.dataset.i); }));
}

// ---------- Speichern ----------
const store = { db: null, uid: null };
async function initStore() {
  const c = window.claude; if (!c || !c.use) return;
  try {
    const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
    if (db && user) { const id = await user.id(); if (id) { store.db = db; store.uid = id; if (libTab === 'gespeichert') renderLib(); } }
  } catch { /* ohne Konto: Browser-Speicher */ }
}
const LS_KEY = 'gs.designs';
function lsAll() { try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch { return {}; } }
async function listSaved() {
  if (store.db) {
    const timer = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000));
    const q = await Promise.race([store.db.collection('data/users/' + store.uid).orderBy('updated', 'desc').limit(200).get(), timer]);
    return q.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  return Object.entries(lsAll()).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.updated - a.updated);
}
async function putSaved(id, body) {
  if (store.db) { await store.db.collection('data/users/' + store.uid).doc(id).set(body); return; }
  const all = lsAll(); all[id] = body; localStorage.setItem(LS_KEY, JSON.stringify(all));
}
async function delSaved(id) {
  if (store.db) { await store.db.collection('data/users/' + store.uid).doc(id).delete(); return; }
  const all = lsAll(); delete all[id]; localStorage.setItem(LS_KEY, JSON.stringify(all));
}
async function renderSaved() {
  const box = $('savedList'); if (!box) return;
  try {
    const list = await listSaved();
    if (!$('savedList')) return;
    if (!list.length) { box.innerHTML = '<p class="lib-note">Noch keine gespeicherten Entwürfe.</p>'; return; }
    box.innerHTML = list.map((d) => `<div class="saved-row" data-id="${esc(d.id)}"><img alt="" src="${typeof d.thumb === 'string' && d.thumb.startsWith('data:image/') ? d.thumb : ''}"><div><div class="n">${esc(d.name)}</div><div class="m">${new Date(d.updated).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</div></div><button class="x" data-del title="Löschen" aria-label="Löschen">✕</button></div>`).join('');
    box.querySelectorAll('.saved-row').forEach((r) => {
      r.onclick = (e) => { if (e.target.closest('[data-del]')) return; const d = list.find((x) => x.id === r.dataset.id); openSavedDoc(d); };
      r.querySelector('[data-del]').onclick = (e) => { e.stopPropagation(); const d = list.find((x) => x.id === r.dataset.id);
        dialog('Entwurf löschen?', `„${esc(d.name)}“ wird endgültig aus deinen gespeicherten Entwürfen entfernt.`, [['Abbrechen'], ['Löschen', async () => { try { await delSaved(d.id); if (currentId === d.id) currentId = null; renderSaved(); markDirty(); } catch { toast('Löschen fehlgeschlagen.'); } }, true]]); };
    });
  } catch { box.innerHTML = '<p class="lib-note">Gespeicherte Entwürfe sind gerade nicht erreichbar.</p>'; }
}
function openSavedDoc(d) {
  try {
    const data = JSON.parse(d.data); Object.assign(IMAGES, data.images || {});
    st = S.normalize(data.st); currentId = d.id; savedSnap = JSON.stringify(st); afterLoad(true); commit('Geöffnet: ' + d.name); markDirty();
    toast('Geöffnet: ' + d.name); closeDrawers();
  } catch { toast('Dieser Entwurf konnte nicht gelesen werden.'); }
}
function thumb() {
  composer.render(); const src = renderer.domElement; const c = document.createElement('canvas'); c.width = 240; c.height = 150;
  const x = c.getContext('2d'); const r = Math.max(240 / src.width, 150 / src.height); const w = src.width * r, h = src.height * r;
  x.drawImage(src, (240 - w) / 2, (150 - h) / 2, w, h); return c.toDataURL('image/jpeg', 0.72);
}
async function save() {
  if (!currentId) { saveAs(); return; }
  await doSave(currentId);
}
function saveAs() {
  dialog('Entwurf speichern', `<div class="field-row"><label for="svName">Name</label><input id="svName" value="${esc(st.name || 'Mein Gürtel')}" maxlength="60"></div>`, [['Abbrechen'], ['Speichern', async () => {
    const v = $('svName').value.trim() || 'Mein Gürtel'; st.name = v; $('fname').value = v;
    currentId = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await doSave(currentId);
  }, true]]);
  setTimeout(() => $('svName')?.select(), 30);
}
async function doSave(id) {
  st.colorways[st.activeCw].values = cwCapture();
  let data = JSON.stringify({ st, images: usedImages() });
  if (data.length > 230000) { data = JSON.stringify({ st, images: {} }); toast('Hochgeladene Bilder sind zu groß für den Speicher und wurden nicht mitgesichert.'); }
  const body = { name: st.name || 'Mein Gürtel', updated: Date.now(), thumb: thumb(), data };
  try { await putSaved(id, body); savedSnap = JSON.stringify(st); markDirty(); toast('Gespeichert: ' + body.name); if (libTab === 'gespeichert') renderSaved(); }
  catch (e) { toast(e && e.code === 'quota_exceeded' ? 'Der Speicher ist voll. Lösche alte Entwürfe.' : 'Speichern fehlgeschlagen.'); }
}
function newDesign() {
  const ns = S.normalize(S.templateState(S.TEMPLATES[0])); ns.name = 'Neuer Gürtel'; ns.scene = st.scene;
  st = ns; currentId = null; savedSnap = null; afterLoad(true); commit('Neuer Entwurf');
}
$('fileImport').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { const data = JSON.parse(await f.text()); if (!data.st) throw 0; Object.assign(IMAGES, data.images || {}); st = S.normalize(data.st); currentId = null; savedSnap = null; afterLoad(true); commit('Importiert: ' + f.name); toast('Design importiert.'); }
  catch { toast('Die Datei ist keine Gürtel-Studio-Datei.'); }
  e.target.value = '';
});

// ================= Import: Foto & 3D-Modelle =================
const timeoutP = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));
let sampleP = null, assetsP = null;
function sampleCap() { if (!sampleP) sampleP = Promise.race([window.claude?.use ? window.claude.use('sample') : Promise.resolve(null), timeoutP(12000, null)]).catch(() => null); return sampleP; }
function assetsCap() { if (!assetsP) assetsP = Promise.race([window.claude?.use ? window.claude.use('assets') : Promise.resolve(null), timeoutP(8000, null)]).catch(() => null); return assetsP; }
const newImgId = () => 'img_' + Math.random().toString(36).slice(2, 10);

async function downscale(file, max, type, q) {
  const url0 = URL.createObjectURL(file); const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url0; });
  const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url0);
  const blob = await new Promise((r) => c.toBlob(r, type, q));
  return { url: c.toDataURL(type, q), blob };
}

// ---------- Referenzfoto ----------
function renderRef() {
  const box = $('refBox'); if (!box || !st) return;
  const id = st.reference?.image; const show = !!(id && IMAGES[id] && st.reference.show);
  box.hidden = !show; if (show && $('refImg').getAttribute('src') !== IMAGES[id]) $('refImg').src = IMAGES[id];
}
$('refHide').onclick = (e) => { e.stopPropagation(); st.reference.show = false; renderRef(); commit('Referenzfoto ausgeblendet'); if (selPart === 'scene') renderPE(); };
if ($('refTex')) $('refTex').onclick = (e) => { e.stopPropagation(); openPhotoTextureFlow(IMAGES[st.reference?.image]); };
$('refImg').onclick = () => { const id = st.reference.image; if (IMAGES[id]) dialog('Referenzfoto', `<img alt="Referenzfoto" src="${IMAGES[id]}">`, [['Schließen'], ['Schnalle als 3D', () => openPhotoBuckleFlow(IMAGES[id])], ['Als Muster entzerren', () => openPhotoTextureFlow(IMAGES[id])], ['Neu analysieren', () => reanalyze(), true]], true); };

// ---------- Foto als 3D-Schnalle ----------
function applyExtractedBuckle(contoursData, label = 'Foto-Schnalle') {
  const obj = BT.buildExtrudedBuckleFromContours(contoursData);
  if (!obj) { toast('3D-Schnalle konnte nicht erzeugt werden.'); return false; }
  const ref = 'photo:' + Date.now().toString(36);
  modelCache.set(ref, obj);
  const thumbUrl = makeModelThumb(obj);
  if (thumbUrl) modelThumbCache.set(ref, thumbUrl);
  st.buckle.type = 'modell';
  st.buckle.model = ref;
  st.buckle.modelName = label;
  st.buckle.modelMat = 'finish';
  st.buckle.modelScale = 1.18;
  st.buckle.modelRotX = 0; st.buckle.modelRotY = 0; st.buckle.modelRotZ = 0;
  st.buckle.modelOffX = 0; st.buckle.modelOffY = 0; st.buckle.modelOffZ = 0;
  BT.modelSlots.buckle.ref = ref;
  BT.modelSlots.buckle.obj = obj;
  return true;
}

function openPhotoBuckleFlow(imgSrc) {
  const src = imgSrc || (st.reference?.image && IMAGES[st.reference.image]);
  if (src) {
    PB.openPhotoBuckleDialog({
      imgSrc: src,
      openModal: dialog,
      closeModal: closeDialog,
      toast,
      onApply: (contoursData) => {
        if (applyExtractedBuckle(contoursData, 'Foto-Schnalle (3D)')) {
          schedule('all');
          commit('3D-Schnalle aus Foto');
          selectPart('buckle');
          renderAll();
          toast('3D-Schnalle aus Foto übernommen.');
        }
      },
    });
    return;
  }
  photoBucklePending = true;
  $('filePhoto').value = '';
  $('filePhoto').click();
}
let photoBucklePending = false;

// ---------- Foto als entzerrte Textur ----------
function openPhotoTextureFlow(imgSrc) {
  if (imgSrc) {
    PT.openPhotoTextureDialog({
      imgSrc,
      openModal: dialog,
      closeModal: closeDialog,
      toast,
      onApply: (dataUrl, { mode }) => {
        const id = newImgId();
        IMAGES[id] = dataUrl;
        st.pattern.type = 'bild';
        st.pattern.image = id;
        st.pattern.imageMode = mode || 'kacheln';
        st.pattern.angle = 0;
        st.pattern.scale = st.strap.width;
        st.pattern.opacity = 1;
        st.pattern.area = 'voll';
        schedule('tex');
        commit('Foto-Muster entzerrt');
        selectPart('pattern');
        renderAll();
        toast('Entzerrtes Muster übernommen.');
      },
    });
    return;
  }
  const refUrl = st.reference?.image && IMAGES[st.reference.image];
  if (refUrl) {
    openPhotoTextureFlow(refUrl);
    return;
  }
  // Neues Foto wählen und direkt in den Entzerrer öffnen
  photoTexPending = true;
  $('filePhoto').value = '';
  $('filePhoto').click();
}
let photoTexPending = false;

// ---------- Foto-Import ----------
function photoImport() { photoTexPending = false; photoBucklePending = false; $('filePhoto').value = ''; $('filePhoto').click(); }
$('filePhoto').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) handlePhoto(f); });
let lastPhotoBlob = null;
async function handlePhoto(file) {
  let d; try { d = await downscale(file, 1600, 'image/jpeg', 0.88); } catch { photoTexPending = false; photoBucklePending = false; toast('Das Foto konnte nicht gelesen werden.'); return; }
  const id = newImgId(); IMAGES[id] = d.url; st.reference = { image: id, show: true }; lastPhotoBlob = d.blob;
  renderRef(); commit('Referenzfoto: ' + file.name);
  if (photoTexPending) { photoTexPending = false; openPhotoTextureFlow(d.url); return; }
  if (photoBucklePending) { photoBucklePending = false; openPhotoBuckleFlow(d.url); return; }
  askAnalysis(d.url);
}
async function reanalyze() {
  const id = st.reference?.image; if (!id || !IMAGES[id]) return;
  if (!lastPhotoBlob) { const r = await fetch(IMAGES[id]); lastPhotoBlob = await r.blob(); }
  askAnalysis(IMAGES[id]);
}
function buildPhotoPrompt(sizeHint, note) {
  const size = parseFloat(String(sizeHint || '').replace(',', '.'));
  return `Du bist Experte für Ledergürtel und Produktdesign. Auf dem Foto ist ein Gürtel. Übertrage ihn so genau wie möglich in die Parameter des Gürtel-Designprogramms unten.

Regeln:
- Gib nur Parameter an, die du auf dem Foto erkennst oder sinnvoll schätzen kannst. Was nicht zu sehen ist, lässt du weg.
- Maße in Millimetern. Schätze aus den Proportionen: Löcher haben meist 4 bis 5 mm Durchmesser, Riemen sind meist 25 bis 40 mm breit, Lochabstände meist 20 bis 30 mm.${isFinite(size) && size > 40 ? `\n- Die Gürtelgröße ist laut Nutzer ${size} cm, also strap.size = ${Math.round(size * 10)}.` : ''}${note ? `\n- Hinweis des Nutzers: ${String(note).slice(0, 200)}` : ''}
- Farben als #rrggbb, gemessen an einer normal beleuchteten Stelle, nicht im Glanzlicht und nicht im Schatten.
- Bei Auswahlfeldern nur die angegebenen Schlüssel links vom Gleichheitszeichen verwenden.
- Passt die Schnalle zu keinem Typ genau, nimm den ähnlichsten und erkläre es in den Hinweisen.

Parameter (Pfad | Bedeutung | erlaubte Werte):
${paramCatalog()}

Antworte nur mit JSON in genau dieser Form:
{"values": {"strap.width": 35, "leather.color": "#7a4426"}, "hinweise": "2 bis 4 kurze Sätze auf Deutsch: was du erkannt hast und was geschätzt ist", "unsicher": ["strap.size"]}`;
}
async function askAnalysis(url) {
  const sample = await sampleCap(); const lim = sample ? await sample.limits().catch(() => null) : null;
  if (sample && lim?.images) {
    dialog('Gürtel aus Foto erstellen', `<img alt="Dein Foto" src="${url}" style="max-height:240px;margin:0 auto 12px;width:auto">
      <p style="margin-top:0">Die KI erkennt Material, Farben, Kante, Naht, Löcher, Schlaufen, Spitze und Schnalle und schätzt die Maße aus den Proportionen.</p>
      <div class="field-row"><label for="phSize">Gürtelgröße in cm, falls bekannt</label><input id="phSize" inputmode="numeric" placeholder="z. B. 95"></div>
      <div class="field-row"><label for="phNote">Hinweis für die Analyse (optional)</label><input id="phNote" maxlength="200" placeholder="z. B. Breite ist 38 mm, Schnalle ist gebürsteter Stahl"></div>`,
      [['Nur als Referenz'], ['Als Muster entzerren', () => openPhotoTextureFlow(url)], ['Analysieren', () => analyzePhoto(sample, $('phSize')?.value, $('phNote')?.value), true]]);
    return;
  }
  const savedKey = PT.getSavedGeminiKey();
  dialog('Foto importiert – Analyse & Muster', `<img alt="Dein Foto" src="${url}" style="max-height:220px;margin:0 auto 12px;width:auto">
    <p style="margin-top:0">Das Foto ist als Referenz im 3D-Fenster eingeblendet. Du kannst sofort eine <b>lokale Farb- &amp; Oberflächenanalyse</b> ausführen, einen <b>Ausschnitt als Muster entzerren</b> oder optional mit eigenem <b>Gemini API-Key</b> die volle KI-Parameteranalyse starten.</p>
    <div class="tp-grid">
      <div class="field-row"><label for="phSize">Gürtelgröße in cm (optional)</label><input id="phSize" inputmode="numeric" placeholder="z. B. 95"></div>
      <div class="field-row"><label for="phGemKey">Gemini API-Key (optional, bleibt lokal)</label><input id="phGemKey" type="password" value="${esc(savedKey)}" placeholder="AIza… (leer = lokale Analyse)"></div>
    </div>
    <div class="field-row"><label for="phNote">Hinweis für KI-Analyse (optional)</label><input id="phNote" maxlength="200" placeholder="z. B. Breite 38 mm, Schnalle gebürsteter Stahl"></div>`,
    [
      ['Nur Referenz'],
      ['3D-Schnalle', () => openPhotoBuckleFlow(url)],
      ['Muster entzerren', () => openPhotoTextureFlow(url)],
      ['Automatisch erkennen', () => {
        const key = ($('phGemKey')?.value || '').trim();
        const sz = $('phSize')?.value || '';
        const nt = $('phNote')?.value || '';
        if (key) { PT.saveGeminiKey(key); analyzePhotoGemini(key, sz, nt); }
        else analyzePhotoLocalFlow(url, sz);
      }, true],
    ], true);
}
async function analyzePhotoLocalFlow(url, sizeHint) {
  toast('Lokale Farb- & Oberflächenanalyse läuft …');
  try {
    const res = await PT.analyzePhotoLocal(url);
    const size = parseFloat(String(sizeHint || '').replace(',', '.'));
    if (isFinite(size) && size >= 65 && size <= 140) {
      res.values['strap.size'] = Math.round(size * 10);
    }
    showAnalysis(res);
  } catch (e) {
    console.error(e);
    toast('Lokale Foto-Analyse fehlgeschlagen.');
  }
}
async function analyzePhotoGemini(apiKey, sizeHint, note) {
  const ctl = new AbortController();
  dialog('Foto wird mit Gemini analysiert …', '<p id="anStat" style="margin-top:0">Gemini 2.5 Flash wertet Material, Farben, Maße und Beschläge aus …</p>', [['Abbrechen', () => ctl.abort()]]);
  try {
    if (!lastPhotoBlob && st.reference?.image && IMAGES[st.reference.image]) {
      lastPhotoBlob = await (await fetch(IMAGES[st.reference.image])).blob();
    }
    const res = await PT.analyzePhotoWithGemini(apiKey, lastPhotoBlob, buildPhotoPrompt(sizeHint, note), ctl.signal);
    closeDialog();
    showAnalysis(res || {});
  } catch (e) {
    closeDialog();
    if (e && e.code === 'cancelled') return;
    dialog('Gemini-Analyse fehlgeschlagen', `<p style="margin-top:0">${esc(e?.message || 'Die Analyse ist fehlgeschlagen.')}</p><p>Du kannst alternativ die lokale Farb- &amp; Oberflächenanalyse ohne API-Key nutzen.</p>`, [['Schließen'], ['Lokal analysieren', () => analyzePhotoLocalFlow(IMAGES[st.reference?.image], sizeHint), true]]);
  }
}
function paramCatalog() {
  const lines = [];
  for (const p of S.PARTS) {
    if (!['strap', 'leather', 'back', 'edge', 'stitch', 'holes', 'keepers', 'tip', 'studs', 'buckle', 'pattern'].includes(p.id)) continue;
    for (const [path, label, type, o = {}] of p.fields) {
      if (type === 'image' || type === 'model' || /model|pattern\.image|stamp\.text|plateFont/.test(path)) continue;
      if (['buckle.type', 'tipCap.style', 'keepers.style', 'studs.shape'].includes(path)) {
        lines.push(`${path} | ${p.name}: ${label} | ${o.options.filter((x) => x[0] !== 'modell').map(([k, n]) => `${k}=${n}`).join(', ')}`); continue;
      }
      let d = '';
      if (type === 'range') d = `Zahl ${o.min}–${o.max}${o.unit ? ' ' + o.unit : ''}`;
      else if (type === 'select') d = o.options.map(([k, n]) => `${k}=${n}`).join(', ');
      else if (type === 'color') d = 'Farbe #rrggbb';
      else if (type === 'toggle') d = 'true/false';
      else if (type === 'text') d = `Text, max ${o.max || 40} Zeichen`;
      lines.push(`${path} | ${p.name}: ${label}${o.hint ? ' (' + o.hint + ')' : ''} | ${d}`);
    }
  }
  return lines.join('\n');
}
async function analyzePhoto(sample, sizeHint, note) {
  const ctl = new AbortController();
  dialog('Foto wird analysiert …', '<p id="anStat" style="margin-top:0">Das Foto wird ausgewertet. Das dauert meist 20 bis 60 Sekunden.</p>', [['Abbrechen', () => ctl.abort()]]);
  const prompt = buildPhotoPrompt(sizeHint, note);
  try {
    const res = await sample.json(prompt, { images: [lastPhotoBlob], signal: ctl.signal, onText: ({ text }) => { const el = $('anStat'); if (el) el.textContent = `Antwort wird geschrieben … (${text.length} Zeichen)`; } });
    closeDialog(); showAnalysis(res || {});
  } catch (e) {
    closeDialog(); if (e && e.code === 'cancelled') return;
    const msg = { not_granted: 'Die Analyse wurde nicht erlaubt.', rate_limited: 'Gerade zu viele Anfragen. Versuch es in ein paar Minuten noch einmal.', image_rejected: 'Dieses Foto wurde abgelehnt. Probier ein anderes (JPEG oder PNG).', invalid_json: 'Die Antwort ließ sich nicht auswerten. Bitte erneut versuchen.', refused: 'Dieses Foto konnte nicht ausgewertet werden.', session_expired: 'Bitte melde dich erneut an.' }[e && e.code] || 'Die Analyse ist fehlgeschlagen. Bitte erneut versuchen.';
    dialog('Analyse nicht möglich', `<p style="margin-top:0">${esc(msg)}</p><p>Das Foto bleibt als Referenz eingeblendet.</p>`, [['OK']]);
  }
}
function coerce(def, v) {
  const [, , type, o = {}] = def;
  if (type === 'range') { let x = Number(v); if (!isFinite(x)) return undefined; x = Math.min(o.max, Math.max(o.min, x)); const st2 = o.step || 1; return Math.round(x / st2) * st2; }
  if (type === 'select') { const keys = o.options.map((x) => String(x[0])); if (!keys.includes(String(v))) return undefined; return o.num ? Number(v) : String(v); }
  if (type === 'color') { const s = String(v || '').trim().toLowerCase(); return /^#[0-9a-f]{6}$/.test(s) ? s : undefined; }
  if (type === 'toggle') { if (typeof v === 'boolean') return v; if (v === 'true' || v === 'false') return v === 'true'; return undefined; }
  if (type === 'text') return String(v ?? '').slice(0, o.max || 40);
  return undefined;
}
const showVal = (def, v) => {
  const [, , type, o = {}] = def;
  if (type === 'color') return `<span class="chip" style="display:inline-block;vertical-align:-4px;background:${esc(v)}"></span> ${esc(String(v).toUpperCase())}`;
  if (type === 'select') { const op = o.options.find((x) => String(x[0]) === String(v)); return esc(op ? op[1] : v); }
  if (type === 'toggle') return v ? 'an' : 'aus';
  if (type === 'range') return esc(fmt(v, 1) + (o.unit ? ' ' + o.unit : ''));
  return esc(v);
};
function showAnalysis(res) {
  const vals = res.values && typeof res.values === 'object' ? res.values : {};
  const unsure = Array.isArray(res.unsicher) ? res.unsicher.map(String) : [];
  const changes = [];
  for (const [path, raw] of Object.entries(vals)) {
    const def = S.fieldDef(path); if (!def || /model|image/.test(path) || (['buckle.type', 'tipCap.style', 'keepers.style', 'studs.shape'].includes(path) && raw === 'modell')) continue;
    const v = coerce(def, raw); if (v === undefined) continue;
    const old = S.get(st, path); if (String(old) === String(v)) continue;
    const part = S.PARTS.find((p) => p.fields.includes(def));
    changes.push({ path, def, v, old, part: part ? part.name : '' });
  }
  const extBuckle = res.extractedBuckle || null;
  const extPattern = res.extractedPattern || null;
  if (!changes.length && !extBuckle && !extPattern) { dialog('Keine Änderungen erkannt', `<p style="margin-top:0">${esc(res.hinweise || 'Es wurden keine Abweichungen vom aktuellen Entwurf erkannt.')}</p>`, [['OK']]); return; }
  const extraRows = [];
  if (extBuckle) {
    extraRows.push(`<label class="an-row"><input type="checkbox" id="anExtBuckle" checked><span class="an-l">Schnalle · <b>3D-Schnalle aus Foto extrahiert</b></span><span class="an-v"><img alt="" src="${extBuckle.previewDataUrl}" style="height:34px;width:auto;border-radius:4px;border:1px solid var(--line);vertical-align:middle"></span></label>`);
  }
  if (extPattern) {
    extraRows.push(`<label class="an-row"><input type="checkbox" id="anExtPattern" checked><span class="an-l">Muster · <b>Lederdruck aus Foto extrahiert</b></span><span class="an-v"><img alt="" src="${extPattern.dataUrl}" style="height:34px;width:auto;max-width:120px;object-fit:cover;border-radius:4px;border:1px solid var(--line);vertical-align:middle"></span></label>`);
  }
  const rows = extraRows.join('') + changes.map((c, i) => `<label class="an-row"><input type="checkbox" data-i="${i}" checked><span class="an-l">${esc(c.part)} · ${esc(c.def[1])}${unsure.includes(c.path) ? ' <em>geschätzt</em>' : ''}</span><span class="an-v">${showVal(c.def, c.old)} → <b>${showVal(c.def, c.v)}</b></span></label>`).join('');
  const totalCount = changes.length + (extBuckle ? 1 : 0) + (extPattern ? 1 : 0);
  dialog('Erkannt: ' + totalCount + ' Details aus Foto', `${res.hinweise ? `<p style="margin-top:0">${esc(res.hinweise)}</p>` : ''}<div class="an-list">${rows}</div>`, [['Abbrechen'], ['Übernehmen', () => {
    const on = [...document.querySelectorAll('.an-list input[data-i]')].filter((x) => x.checked).map((x) => changes[+x.dataset.i]);
    const useBk = !!$('anExtBuckle')?.checked && extBuckle;
    const usePt = !!$('anExtPattern')?.checked && extPattern;
    const mat = on.find((c) => c.path === 'leather.material'); if (mat) S.applyMaterialPreset(st, mat.v);
    for (const c of on) if (c.path !== 'leather.material') S.set(st, c.path, c.v);
    if (on.some((c) => c.path === 'leather.color') && !on.some((c) => c.path === 'keepers.color')) st.keepers.color = st.leather.color;
    if (useBk) applyExtractedBuckle(extBuckle.contoursData, 'Foto-Schnalle (3D)');
    if (usePt) {
      const id = newImgId();
      IMAGES[id] = extPattern.dataUrl;
      st.pattern.type = 'bild';
      st.pattern.image = id;
      st.pattern.imageMode = 'kacheln';
      st.pattern.scale = st.strap.width;
      st.pattern.angle = 0;
      st.pattern.opacity = 1;
      st.pattern.area = 'voll';
    }
    const applied = on.length + (useBk ? 1 : 0) + (usePt ? 1 : 0);
    fitted = false; schedule('all'); commit('Aus Foto übernommen (' + applied + ')'); renderAll(); toast(applied + ' Details aus Foto übernommen.');
  }, true]], true);
}

// ---------- 3D-Modelle (Schnalle, Endkappe, Schlaufen, Conchos) ----------
const MODEL_EXT = ['glb', 'gltf', 'obj', 'stl', 'blend'];
const modelCache = new Map();
const modelThumbCache = new Map();
const MODEL_SLOTS_DEF = {
  full:    { sec: 'fullModel', part: 'fullModel', label: 'Kompletter Gürtel', short: 'Komplett', active: (s) => !!(s.fullModel && s.fullModel.enabled) },
  buckle:  { sec: 'buckle',  part: 'buckle',  label: 'Schnalle', short: 'Schnalle', active: (s) => s.buckle.type === 'modell' },
  strap:   { sec: 'strap',   part: 'strap',   label: 'Riemen',   short: 'Riemen',   active: (s) => s.strap.style === 'modell' },
  tip:     { sec: 'tipCap',  part: 'tip',     label: 'Endkappe', short: 'Endkappe', active: (s) => s.tipCap.enabled && s.tipCap.style === 'modell' },
  keepers: { sec: 'keepers', part: 'keepers', label: 'Schlaufe', short: 'Schlaufe', active: (s) => (s.keepers.count | 0) > 0 && s.keepers.style === 'modell' },
  studs:   { sec: 'studs',   part: 'studs',   label: 'Concho / Niete', short: 'Concho', active: (s) => s.studs.enabled && s.studs.shape === 'modell' },
};
let modelImportSlot = 'buckle';
function activeModelSlot() { return selPart === 'fullModel' ? 'full' : ['buckle', 'strap', 'tip', 'keepers', 'studs'].includes(selPart) ? selPart : 'buckle'; }
function b64ToBuf(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
function bufToB64(buf) { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function idb() { return new Promise((res, rej) => { const r = indexedDB.open('guertel-studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('models'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idbPut(k, v) { const d = await idb(); return new Promise((res, rej) => { const tx = d.transaction('models', 'readwrite'); tx.objectStore('models').put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function idbGet(k) { const d = await idb(); return new Promise((res, rej) => { const rq = d.transaction('models').objectStore('models').get(k); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); }); }

function fixNormals(obj) { obj.traverse((o) => { if (o.isMesh && o.geometry) { if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.geometry.userData.__sharedModel = true; } }); }
async function parseModel(format, buf) {
  const std = () => new THREE.MeshStandardMaterial({ color: '#b8bcc2', metalness: 0.85, roughness: 0.32 });
  if (format === 'glb' || format === 'gltf') {
    const [{ GLTFLoader }, { DRACOLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
    const loader = new GLTFLoader(); const draco = new DRACOLoader(); draco.setDecoderPath('libs/draco/'); draco.setDecoderConfig({ type: 'js' });
    loader.setDRACOLoader(draco); loader.setMeshoptDecoder(MeshoptDecoder);
    const g = await new Promise((res, rej) => loader.parse(buf, '', res, rej)); return g.scene;
  }
  if (format === 'obj') { const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js'); const o = new OBJLoader().parse(new TextDecoder().decode(buf)); o.traverse((m) => { if (m.isMesh) m.material = std(); }); return o; }
  if (format === 'stl') { const { STLLoader } = await import('three/addons/loaders/STLLoader.js'); const geo = new STLLoader().parse(buf); geo.computeVertexNormals(); const g = new THREE.Group(); const mesh = new THREE.Mesh(geo, std()); mesh.rotation.x = -Math.PI / 2; g.add(mesh); return g; }
  if (format === 'blend') { const { parseBlendToThree } = await import('./blendloader.js?v=20261222f'); return await parseBlendToThree(buf); }
  throw new Error('format');
}
async function fetchRec(ref) {
  if (ref.startsWith('lib:')) {
    const f = ref.slice(4); const r = await fetch('models/' + encodeURIComponent(f)); if (!r.ok) throw new Error('404');
    if (f.endsWith('.json')) { const j = await r.json(); return { format: j.format, buf: b64ToBuf(j.b64) }; }
    return { format: f.split('.').pop().toLowerCase(), buf: await r.arrayBuffer() };
  }
  if (ref.startsWith('asset:')) { const r = await fetch('/_blob/' + ref.slice(6)); if (!r.ok) throw new Error('404'); const j = await r.json(); return { format: j.format, buf: b64ToBuf(j.b64) }; }
  if (ref.startsWith('idb:')) { const v = await idbGet(ref.slice(4)); if (!v) throw new Error('404'); return v; }
  throw new Error('ref');
}
async function loadModel(ref) {
  if (modelCache.has(ref)) return modelCache.get(ref);
  const rec = await fetchRec(ref); const obj = await parseModel(rec.format, rec.buf); fixNormals(obj);
  modelCache.set(ref, obj); return obj;
}
function ensureModel() {
  for (const [slotKey, def] of Object.entries(MODEL_SLOTS_DEF)) {
    const slotObj = BT.modelSlots[slotKey];
    const ref = def.active(st) ? S.get(st, `${def.sec}.model`) : null;
    if (ref === slotObj.ref) continue;
    slotObj.ref = ref;
    slotObj.obj = modelCache.get(ref) || null;
    if (!ref || slotObj.obj) continue;
    loadModel(ref).then((obj) => {
      if (slotObj.ref === ref) { slotObj.obj = obj; schedule('all'); }
    }).catch(() => toast(`3D-Modell (${def.label}) konnte nicht geladen werden.`));
  }
}
function makeModelThumb(obj) {
  if (!renderer || !obj) return null;
  try {
    return BT.renderModelThumbnail(obj, renderer, { width: 240, height: 160, envMap: scene?.environment, metalFallback: true });
  } catch (e) { console.warn('Thumbnail render failed', e); return null; }
}

// Bibliothek: mitgelieferte Modelle (models/library.json) + eigene
let builtinModels = null;
async function getBuiltin() {
  if (builtinModels) return builtinModels;
  try { const r = await fetch('models/library.json'); builtinModels = r.ok ? await r.json() : []; } catch { builtinModels = []; }
  return builtinModels;
}
const MODEL_LS = 'gs.models';
async function listMyModels() {
  if (store.db) { try { const q = await Promise.race([store.db.collection('data/users/' + store.uid + '/lib/models').orderBy('created', 'desc').get(), timeoutP(10000, null)]); if (q) return q.docs.map((d) => ({ id: d.id, ...d.data() })); } catch {} }
  try { return JSON.parse(localStorage.getItem(MODEL_LS) || '[]'); } catch { return []; }
}
async function addMyModel(m) {
  if (store.db) { try { await store.db.collection('data/users/' + store.uid + '/lib/models').doc(m.id).set(m); return; } catch {} }
  const all = await listMyModels();
  const idx = all.findIndex((x) => x.id === m.id);
  if (idx >= 0) all[idx] = m; else all.unshift(m);
  try { localStorage.setItem(MODEL_LS, JSON.stringify(all.slice(0, 200))); } catch {
    // Falls Thumbnails zu viel Platz brauchen, ohne Thumbnail speichern
    const stripped = all.slice(0, 200).map(({ thumb: _t, ...rest }) => rest);
    try { localStorage.setItem(MODEL_LS, JSON.stringify(stripped)); } catch {}
  }
}
async function removeMyModel(id) {
  if (store.db) { try { await store.db.collection('data/users/' + store.uid + '/lib/models').doc(id).delete(); return; } catch {} }
  const all = (await listMyModels()).filter((x) => x.id !== id); try { localStorage.setItem(MODEL_LS, JSON.stringify(all)); } catch {}
}
function modelImport(slot) {
  modelImportSlot = typeof slot === 'string' && MODEL_SLOTS_DEF[slot] ? slot : activeModelSlot();
  $('fileModel').value = ''; $('fileModel').click();
}
$('fileModel').addEventListener('change', async (e) => {
  const file = e.target.files[0]; if (!file) return;
  let ext = file.name.split('.').pop().toLowerCase();
  if (!MODEL_EXT.includes(ext)) { toast('Bitte eine Blender- (.blend, .stl) oder 3D-Datei (.glb, .obj) wählen.'); return; }
  if (file.size > 250e6) { toast('Die Datei ist größer als 250 MB. Bitte vorher in Blender etwas reduzieren (z. B. Decimate-Modifikator).'); return; }
  const mb = (file.size / 1e6).toFixed(1).replace('.', ',');
  let buf = await file.arrayBuffer();
  let obj = null;
  if (ext === 'blend') {
    toast(file.size > 20e6 ? `Große Blender-Datei (${mb} MB) wird geladen …` : 'Blender-Datei (.blend) wird geladen …');
    // 1. Zuerst lokalen Blender-Konverter probieren (unterstützt alle Modifikatoren & Zstd)
    let converted = false;
    try {
      const resp = await fetch('/api/convert-blend', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: buf });
      if (resp.ok) {
        buf = await resp.arrayBuffer();
        ext = 'glb';
        converted = true;
      }
    } catch {}
    // 2. Ohne lokalen Blender-Server: direkt im Browser über SDNA-Parser einlesen
    if (!converted) {
      try {
        obj = await parseModel('blend', buf);
        fixNormals(obj);
      } catch (err) {
        const isZstd = err && err.code === 'zstd_compressed';
        dialog('Blender-Import (.blend)', `<p style="margin-top:0">${isZstd ? 'Diese <code>.blend</code>-Datei ist mit Zstd komprimiert und kann im Browser nicht direkt entpackt werden.' : 'Diese <code>.blend</code>-Datei enthält komplexe Modifikatoren oder kein direktes Mesh.'}</p>
          <p style="font-size:12.5px;color:var(--mute)"><b>Empfohlener Weg aus Blender (2 Klicks):</b><br>Öffne deine Datei in Blender → <i>Datei → Exportieren → STL (.stl)</i> (oder beim Speichern in Blender „Komprimieren“ deaktivieren) und lade die <code>.stl</code>-Datei hier hoch – <b><code>.stl</code> wird sofort 1:1 im Browser geladen</b>.</p>`, [['OK']]);
        return;
      }
    }
  } else {
    toast(file.size > 20e6 ? `Große 3D-Datei (${mb} MB) wird geladen …` : '3D-Modell wird geladen …');
  }
  if (!obj) {
    try { obj = await parseModel(ext, buf); fixNormals(obj); } catch (err) { console.error(err); toast('Die Datei konnte nicht gelesen werden. Exportiere sie in Blender am besten als .stl.'); return; }
  }
  let ref = null; const assets = buf.byteLength <= 15e6 ? await assetsCap() : null;
  if (assets) {
    try { const r = await assets.upload(new Blob([JSON.stringify({ app: 'Gürtel Studio', name: file.name, format: ext, b64: bufToB64(buf) })], { type: 'application/json' }), { type: 'application/json' }); ref = 'asset:' + r.id; }
    catch (err) { if (err && err.code === 'quota_or_state') toast('Der Speicher für Modelle ist voll.'); }
  }
  if (!ref) { const key = 'm' + Date.now().toString(36); try { await idbPut(key, { format: ext, buf }); ref = 'idb:' + key; } catch { ref = 'mem:' + key; } }
  modelCache.set(ref, obj);
  const thumbUrl = makeModelThumb(obj);
  if (thumbUrl) modelThumbCache.set(ref, thumbUrl);
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
  await addMyModel({ id: 'm' + Date.now().toString(36), name, ref, format: ext, thumb: thumbUrl || undefined, created: Date.now() });
  useModel(ref, name, null, modelImportSlot);
});
function useModel(ref, name, scale, slot = 'buckle') {
  const def = MODEL_SLOTS_DEF[slot] || MODEL_SLOTS_DEF.buckle;
  if (slot === 'full') {
    st.fullModel.enabled = true; st.fullModel.model = ref; st.fullModel.modelName = name;
    if (scale) st.fullModel.scale = Math.min(3, Math.max(0.2, +scale || 1));
    fitted = false;
  } else {
    if (st.fullModel) st.fullModel.enabled = false;
    if (slot === 'buckle') {
      st.buckle.type = 'modell'; st.buckle.model = ref; st.buckle.modelName = name;
      if (scale) st.buckle.modelScale = Math.min(4, Math.max(0.2, +scale || 1));
    } else if (slot === 'strap') {
      st.strap.style = 'modell'; st.strap.model = ref; st.strap.modelName = name;
      if (scale) st.strap.modelScale = Math.min(3, Math.max(0.3, +scale || 1));
    } else if (slot === 'tip') {
      st.tipCap.enabled = true; st.tipCap.style = 'modell'; st.tipCap.model = ref; st.tipCap.modelName = name;
      if (scale) st.tipCap.modelScale = Math.min(4, Math.max(0.2, +scale || 1));
    } else if (slot === 'keepers') {
      if ((st.keepers.count | 0) < 1) st.keepers.count = 1;
      st.keepers.style = 'modell'; st.keepers.model = ref; st.keepers.modelName = name;
      if (scale) st.keepers.modelScale = Math.min(4, Math.max(0.2, +scale || 1));
    } else if (slot === 'studs') {
      st.studs.enabled = true; st.studs.shape = 'modell'; st.studs.model = ref; st.studs.modelName = name;
      if (scale) st.studs.modelScale = Math.min(4, Math.max(0.2, +scale || 1));
    }
  }
  schedule('all'); commit(`3D-Modell (${def.label}): ${name}`); selectPart(def.part);
  if (libTab === 'schnallen') renderModelLib();
}
async function renderModelLib() {
  const box = $('modelLib'); if (!box) return;
  const [lib, mine] = await Promise.all([getBuiltin(), listMyModels()]);
  if (!$('modelLib')) return;
  const allItems = [
    ...lib.map((m) => ({ ...m, ref: 'lib:' + m.file, _mine: false })),
    ...mine.map((m) => ({ ...m, _mine: true })),
  ];
  const isSlotOn = (slotKey, ref) => {
    const def = MODEL_SLOTS_DEF[slotKey];
    return def.active(st) && S.get(st, `${def.sec}.model`) === ref;
  };
  const card = (m) => {
    const cachedThumb = modelThumbCache.get(m.ref) || (typeof m.thumb === 'string' && (m.thumb.startsWith('data:image/') || /^models\/[\w.-]+\.(png|jpg|webp)$/.test(m.thumb)) ? m.thumb : null);
    const anyOn = Object.keys(MODEL_SLOTS_DEF).some((k) => isSlotOn(k, m.ref));
    const slotBtns = Object.entries(MODEL_SLOTS_DEF).map(([k, d]) => `<button type="button" data-slot="${k}" class="${isSlotOn(k, m.ref) ? 'on' : ''}" title="Als ${esc(d.label)} andocken">${esc(d.short)}</button>`).join('');
    return `<div class="card ${anyOn ? 'on' : ''}" data-ref="${esc(m.ref)}" data-name="${esc(m.name)}" data-scale="${+m.scale || ''}" data-defslot="${esc(m.slot || '')}" role="button" tabindex="0">
      ${cachedThumb ? `<img class="model-thumb" alt="${esc(m.name)}" src="${esc(cachedThumb)}">` : `<span class="ph-img" data-thumb-ph="${esc(m.ref)}" style="display:grid;place-items:center">${ICON.wire}</span>`}
      <span class="t">${esc(m.name)}</span>
      ${m.desc ? `<span class="d">${esc(m.desc)}</span>` : ''}
      <div class="card-slots">${slotBtns}</div>
      ${m._mine ? `<span class="d">Eigene Datei · <span data-del="${esc(m.id)}" role="button" tabindex="0" style="text-decoration:underline">entfernen</span></span>` : ''}
    </div>`;
  };
  box.innerHTML = allItems.map(card).join('');
  box.querySelectorAll('.card').forEach((b) => {
    b.onclick = (e) => {
      const del = e.target.closest('[data-del]');
      if (del) { e.stopPropagation(); removeMyModel(del.dataset.del).then(renderModelLib); return; }
      const slotBtn = e.target.closest('[data-slot]');
      const targetSlot = slotBtn ? slotBtn.dataset.slot : (b.dataset.defslot || activeModelSlot());
      useModel(b.dataset.ref, b.dataset.name, targetSlot === (b.dataset.defslot || 'buckle') ? b.dataset.scale : null, targetSlot);
    };
  });
  // Fehlende 3D-Vorschaubilder asynchron rendern und cachen
  for (const m of allItems) {
    if (modelThumbCache.has(m.ref) || (typeof m.thumb === 'string' && (m.thumb.startsWith('data:image/') || /^models\/[\w.-]+\.(png|jpg|webp)$/.test(m.thumb)))) continue;
    loadModel(m.ref).then((obj) => {
      const url = makeModelThumb(obj);
      if (!url) return;
      modelThumbCache.set(m.ref, url);
      if (m._mine) addMyModel({ ...m, thumb: url });
      const ph = $('modelLib')?.querySelector(`[data-thumb-ph="${CSS.escape(m.ref)}"]`);
      if (ph) {
        const img = document.createElement('img');
        img.className = 'model-thumb'; img.alt = m.name; img.src = url;
        ph.replaceWith(img);
      }
    }).catch(() => {});
  }
}

// ---------- Export ----------
let dlP = null;
function downloads() { if (!dlP) dlP = Promise.race([window.claude?.use ? window.claude.use('downloads') : Promise.resolve(null), new Promise((r) => setTimeout(() => r(null), 5000))]).catch(() => null); return dlP; }
function exportDialog() {
  const items = [
    ['techpack', 'Technische Zeichnung für Produzenten (PDF)', 'Komplettes Hersteller-Dossier: 2D-Maße, 3D-Ansichten, Querschnitt, Bauanleitung, Größentabelle & 1:1-Schablone'],
    ['cad', 'Lasercutter / Plotter (1:1 DXF & SVG)', 'Schnittkontur, Löcher, Dornschlitz, Nahtlöcher & 50-mm-Kalibrierfeld'],
    ['sizes', 'Größentabelle & Mehrfach-Export (ZIP / PDF / CSV)', 'Mehrere Gürtelgrößen auf einmal als Produktionssatz exportieren'],
    ['video', '360°-Produktvideo (MP4 / WebM)', 'Flüssige 360°-Drehteller-Aufnahme für Shop & Präsentation'],
    ['cost', 'Material- & Stückkosten-Kalkulator', 'Lederfläche in dm², Garnlänge, Beschläge, Herstellkosten & UVP'],
    ['png', 'Render als PNG', 'Aktuelle Ansicht in doppelter Auflösung'],
    ['pngt', 'Render mit transparentem Hintergrund', 'Für Lookbooks, Shops und Collagen'],
    ['tech', 'Technische Zeichnung (PNG)', 'Flache Draufsicht mit Maßen und Schriftfeld'],
    ['json', 'Design-Datei (.json)', 'Zum späteren Öffnen oder Weitergeben'],
    ['glb', '3D-Modell (GLB im ZIP)', 'Für Blender, CLO 3D oder andere 3D-Programme'],
  ];
  const DOC_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/></svg>';
  const TBL_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/></svg>';
  const EI = { techpack: DOC_ICON, cad: ICON.laser, sizes: TBL_ICON, video: ICON.video, cost: ICON.euro, png: ICON.cam, pngt: ICON.cam, tech: ICON.grid, json: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/></svg>', glb: ICON.wire };
  dialog('Exportieren', `<div class="exp-list">${items.map(([k, t, d]) => `<button data-k="${k}">${EI[k]}<span><b>${t}</b><span>${d}</span></span></button>`).join('')}</div>`, [['Schließen']]);
  document.querySelectorAll('.exp-list button').forEach((b) => (b.onclick = () => { closeDialog(); doExport(b.dataset.k); }));
}
const slug = () => (st.name || 'guertel').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'guertel';
async function doExport(kind) {
  try {
    if (kind === 'techpack') { techPackDialog(); return; }
    if (kind === 'cad') { cadDialog(); return; }
    if (kind === 'sizes') { sizeExportDialog(); return; }
    if (kind === 'video') { videoDialog(); return; }
    if (kind === 'cost') { costDialog(); return; }
    if (kind === 'png' || kind === 'pngt') { const blob = await renderPNG(kind === 'pngt'); await deliver(`${slug()}${kind === 'pngt' ? '-transparent' : ''}.png`, blob, 'image'); }
    else if (kind === 'tech') { const blob = await techPNG(); await deliver(`${slug()}-technische-zeichnung.png`, blob, 'image'); }
    else if (kind === 'json') { st.colorways[st.activeCw].values = cwCapture(); const txt = JSON.stringify({ app: 'Gürtel Studio', st, images: usedImages() }, null, 1); await deliver(`${slug()}.json`, new Blob([txt], { type: 'application/json' }), 'text', txt); }
    else if (kind === 'glb') { toast('3D-Modell wird erstellt …'); const blob = await exportGLB(); await deliver(`${slug()}-3d.zip`, blob, 'file'); }
  } catch (e) { console.error(e); toast('Export fehlgeschlagen.'); }
}
function cadDialog() {
  dialog('Lasercutter & Plotter (1:1 DXF / SVG)', `
    <p style="margin-top:0">Exportiert die abgewickelte 1:1-Zuschnittkontur in echten Millimetern inkl. Löchern, Dornschlitz, Befestigungslöchern, Schlaufen-Zuschnitt und 50-mm-Kalibrierfeld (Ebenen: <code>CUT_OUTER</code>, <code>CUT_HOLES</code>, <code>FOLD_CREASE</code>, <code>STITCH_MARK</code>).</p>
    <div class="tp-grid">
      <div class="field-row"><label for="cadSeam">Zuschnittzugabe (mm, 0 = Netto)</label><input id="cadSeam" type="number" min="0" max="20" step="0.5" value="0"></div>
      <div class="field-row" style="align-self:end;padding-bottom:6px"><label class="ptex-chk"><input type="checkbox" id="cadDots"><span>Naht als Laser-Stechlöcher (Ø 0,8 mm)</span></label></div>
    </div>`,
    [
      ['Schließen'],
      ['SVG (1:1) laden', async () => {
        const opts = { seamAllowance: Math.max(0, parseFloat($('cadSeam')?.value) || 0), stitchDots: !!$('cadDots')?.checked };
        const svg = CAD.generateBeltSVG(st, opts);
        await deliver(`${slug()}-zuschnitt-1zu1.svg`, new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'text', svg);
      }],
      ['DXF (1:1 CAD) laden', async () => {
        const opts = { seamAllowance: Math.max(0, parseFloat($('cadSeam')?.value) || 0), stitchDots: !!$('cadDots')?.checked };
        const dxf = CAD.generateBeltDXF(st, opts);
        await deliver(`${slug()}-zuschnitt-1zu1.dxf`, new Blob([dxf], { type: 'application/dxf;charset=utf-8' }), 'text', dxf);
      }, true],
    ]);
}
function crossSectionDialog() {
  if (!lay) return;
  const wrap = document.createElement('div');
  const cv = document.createElement('canvas');
  cv.style.cssText = 'width:100%;height:auto;border-radius:8px;border:1px solid var(--line);display:block;background:var(--panel2)';
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = 860, ch = 420;
  cv.width = cw * dpr; cv.height = ch * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const pal = document.documentElement.dataset.theme === 'light' ? PALETTE.light : PALETTE.dark;
  CAD.drawCrossSection(ctx, cw, ch, st, lay, pal);
  wrap.appendChild(cv);
  const note = document.createElement('p');
  note.style.cssText = 'margin:8px 0 0;font-size:12px;color:var(--mute)';
  note.textContent = `Vergrößerter Riemen-Querschnitt: ${fmt(lay.W)} × ${fmt(lay.t)} mm · Kantenradius ${fmt(st.edge.radius)} mm · Innenseite: ${st.back?.mode === 'gleich' ? 'Wie Außenseite' : (S.MATERIALS[st.back?.material]?.name || 'Separates Futter')}.`;
  wrap.appendChild(note);
  dialog('Riemen-Querschnitt', wrap, [
    ['Schließen'],
    ['Als PNG speichern', async () => {
      const hi = document.createElement('canvas'); hi.width = 1800; hi.height = 880;
      CAD.drawCrossSection(hi.getContext('2d'), hi.width, hi.height, st, lay, PALETTE.light);
      const blob = await new Promise((r) => hi.toBlob(r, 'image/png'));
      await deliver(`${slug()}-querschnitt.png`, blob, 'image');
    }, true],
  ], true);
}
let savedCostPrices = { ...CAD.DEFAULT_COST_PRICES };
function costDialog() {
  const eur = (x) => (Number(x) || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div class="tp-grid" style="margin-bottom:8px">
      <div class="field-row"><label>Oberleder (€ / dm²)</label><input data-ck="leatherPerDm2" type="number" step="0.05" min="0" value="${savedCostPrices.leatherPerDm2}"></div>
      <div class="field-row"><label>Futter / Innenseite (€ / dm²)</label><input data-ck="liningPerDm2" type="number" step="0.05" min="0" value="${savedCostPrices.liningPerDm2}"></div>
      <div class="field-row"><label>Verschnitt (%)</label><input data-ck="wastePct" type="number" step="1" min="0" max="60" value="${savedCostPrices.wastePct}"></div>
      <div class="field-row"><label>Schnalle (€)</label><input data-ck="bucklePrice" type="number" step="0.5" min="0" value="${savedCostPrices.bucklePrice}"></div>
      <div class="field-row"><label>Arbeitszeit (Minuten)</label><input data-ck="laborMinutes" type="number" step="5" min="0" value="${savedCostPrices.laborMinutes}"></div>
      <div class="field-row"><label>Stundensatz (€ / h)</label><input data-ck="hourlyRate" type="number" step="1" min="0" value="${savedCostPrices.hourlyRate}"></div>
      <div class="field-row"><label>UVP-Faktor (Multiplikator)</label><input data-ck="marginMultiplier" type="number" step="0.1" min="1" value="${savedCostPrices.marginMultiplier}"></div>
      <div class="field-row"><label>MwSt. (%)</label><input data-ck="vatPct" type="number" step="1" min="0" max="30" value="${savedCostPrices.vatPct}"></div>
    </div>
    <div id="costSummary" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin:10px 0"></div>
    <div style="overflow:auto;max-height:220px"><table class="size-tbl" id="costTbl"></table></div>`;

  let lastRes = null;
  const recalc = () => {
    wrap.querySelectorAll('[data-ck]').forEach((inp) => {
      const v = parseFloat(inp.value);
      if (Number.isFinite(v)) savedCostPrices[inp.dataset.ck] = Math.max(0, v);
    });
    const r = CAD.calculateBeltCost(st, savedCostPrices);
    lastRes = r;
    const card = (lbl, val, hi) => `<div style="padding:8px 10px;border:1px solid var(--${hi ? 'acc' : 'line'});border-radius:8px;background:var(--${hi ? 'acc2' : 'panel2'})"><div style="font-size:11px;color:var(--mute)">${lbl}</div><div style="font-size:16px;font-weight:600">${val}</div></div>`;
    wrap.querySelector('#costSummary').innerHTML =
      card('Herstellkosten (netto)', eur(r.unitCost), false) +
      card('Großhandel (B2B)', eur(r.wholesalePrice), false) +
      card('UVP (netto)', eur(r.retailNet), false) +
      card(`UVP (inkl. ${savedCostPrices.vatPct}% MwSt.)`, eur(r.retailGross), true);
    wrap.querySelector('#costTbl').innerHTML = `<thead><tr><th>Position</th><th>Menge / Info</th><th>Betrag</th></tr></thead>
      <tbody>${r.lines.map((l) => `<tr><td>${esc(l.label)}</td><td>${esc(l.qty || '')}</td><td><b>${eur(l.total)}</b></td></tr>`).join('')}</tbody>`;
  };
  wrap.querySelectorAll('[data-ck]').forEach((i) => i.addEventListener('input', recalc));
  recalc();

  dialog('Material- & Stückkosten-Kalkulator', wrap, [
    ['Schließen'],
    ['Als CSV laden', async () => {
      if (!lastRes) return;
      const rows = [['Position', 'Menge', 'Betrag EUR'], ...lastRes.lines.map((l) => [l.label, l.qty || '', l.total.toFixed(2).replace('.', ',')]),
        ['Herstellkosten netto', '', lastRes.unitCost.toFixed(2).replace('.', ',')],
        ['Großhandel B2B', '', lastRes.wholesalePrice.toFixed(2).replace('.', ',')],
        ['UVP netto', '', lastRes.retailNet.toFixed(2).replace('.', ',')],
        [`UVP brutto (${savedCostPrices.vatPct}% MwSt.)`, '', lastRes.retailGross.toFixed(2).replace('.', ',')]];
      const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
      await deliver(`${slug()}-kalkulation.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'text', csv);
    }, true],
  ], true);
}
function videoDialog() {
  const fmtInfo = PV.getSupportedVideoFormat();
  if (!fmtInfo) {
    dialog('360°-Produktvideo', '<p style="margin-top:0">Dieser Browser unterstützt leider keine direkte Videoaufnahme (<code>MediaRecorder</code>).</p>', [['OK']]);
    return;
  }
  const presetOpts = Object.entries(PV.VIDEO_PRESETS).map(([k, p]) => `<option value="${k}" ${k === '1080p' ? 'selected' : ''}>${esc(p.label)}</option>`).join('');
  dialog('360°-Produktvideo erstellen', `
    <p style="margin-top:0">Nimmt eine flüssige 360°-Umdrehung aus dem aktuellen Kamerawinkel als <b>${esc(fmtInfo.label)}</b> auf und lädt das Video direkt herunter.</p>
    <div class="tp-grid">
      <div class="field-row"><label for="vidPreset">Auflösung</label><select class="sel2" id="vidPreset">${presetOpts}</select></div>
      <div class="field-row"><label for="vidDur">Dauer (Sekunden)</label><input id="vidDur" type="number" min="2" max="20" step="1" value="6"></div>
      <div class="field-row"><label for="vidFps">Bildrate (FPS)</label><select class="sel2" id="vidFps"><option value="30" selected>30 FPS (Standard)</option><option value="60">60 FPS (sehr flüssig)</option></select></div>
      <div class="field-row" style="align-self:end;padding-bottom:6px"><label class="ptex-chk"><input type="checkbox" id="vidEase"><span>Sanft anfahren &amp; bremsen</span></label></div>
    </div>`,
    [['Abbrechen'], ['Aufnahme starten', async () => {
      const preset = $('vidPreset')?.value || '1080p';
      const durationSec = Math.max(2, Math.min(20, parseFloat($('vidDur')?.value) || 6));
      const fps = parseInt($('vidFps')?.value, 10) || 30;
      const ease = !!$('vidEase')?.checked;
      const ctl = new AbortController();
      dialog('360°-Video wird aufgenommen …', `<p style="margin-top:0">Bitte Fenster geöffnet lassen – der Gürtel wird einmal um 360° gedreht.</p><div style="height:8px;background:var(--panel2);border-radius:4px;overflow:hidden"><div id="vidProg" style="height:100%;width:0%;background:var(--acc);transition:width .1s"></div></div><p id="vidPct" style="font-size:12px;color:var(--mute);margin:6px 0 0">0 %</p>`, [['Abbrechen', () => ctl.abort()]]);
      recording = true;
      try {
        const res = await PV.recordTurntableVideo({
          renderer, composer, scene, camera, controls, outline, grid,
          preset, durationSec, fps, ease, signal: ctl.signal,
          onProgress: (p) => {
            const pct = Math.round(p * 100);
            if ($('vidProg')) $('vidProg').style.width = pct + '%';
            if ($('vidPct')) $('vidPct').textContent = `${pct} %`;
          },
        });
        closeDialog();
        await deliver(`${slug()}-360.${res.ext}`, res.blob, 'file');
      } catch (e) {
        closeDialog();
        if (e && e.code === 'cancelled') toast('Videoaufnahme abgebrochen.');
        else { console.error(e); toast('Videoaufnahme fehlgeschlagen.'); }
      } finally {
        recording = false;
        req();
      }
    }, true]]);
}
function captureProducerImages() {
  const out = { main: null, buckle: null, crossSection: null };
  try {
    // 1. Vergrößerter Querschnitt (Schnitt A-A) auf hellem Hintergrund
    const cs = document.createElement('canvas');
    cs.width = 1000; cs.height = 420;
    CAD.drawCrossSection(cs.getContext('2d'), cs.width, cs.height, st, lay, PALETTE.light);
    out.crossSection = cs.toDataURL('image/jpeg', 0.90);
  } catch (e) { console.warn('Cross-section capture failed', e); }

  if (!renderer || !scene || !camera || !belt) return out;

  const host = $('v3d');
  const origW = Math.max(1, host.clientWidth), origH = Math.max(1, host.clientHeight);
  const origPr = renderer.getPixelRatio();
  const origPos = camera.position.clone();
  const origTgt = controls.target.clone();
  const origAspect = camera.aspect;
  const origBg = scene.background;
  const origGrid = grid.visible;
  const origOutline = outline ? [...outline.selectedObjects] : [];
  const origTween = tween;

  const snapJpeg = (w, h) => {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#f4f6f9';
    x.fillRect(0, 0, w, h);
    x.drawImage(renderer.domElement, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.88);
  };

  try {
    tween = null;
    grid.visible = false;
    if (outline) outline.selectedObjects = [];
    scene.background = new THREE.Color('#f4f6f9');

    // 2. 3D-Gesamtansicht (aktueller Blickwinkel)
    out.main = snapJpeg(960, 580);

    // 3. 3D-Detailansicht Schnalle
    setView('buckle', false);
    out.buckle = snapJpeg(760, 420);
  } catch (e) {
    console.warn('3D capture for techpack failed', e);
  } finally {
    tween = origTween;
    scene.background = origBg;
    grid.visible = origGrid;
    if (outline) outline.selectedObjects = origOutline;
    camera.position.copy(origPos);
    controls.target.copy(origTgt);
    camera.aspect = origAspect;
    camera.updateProjectionMatrix();
    controls.update();
    renderer.setPixelRatio(origPr);
    renderer.setSize(origW, origH, false);
    composer.setSize(origW, origH);
    req();
  }
  return out;
}

function techPackDialog() {
  const ALL_SIZES = [750, 800, 850, 900, 950, 1000, 1050, 1100, 1150, 1200];
  const curSize = Math.round(st.strap.size / 50) * 50;
  const selected = new Set([800, 850, 900, 950, 1000, 1050, 1100, 1150]);
  if (ALL_SIZES.includes(curSize)) selected.add(curSize);

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <p style="margin-top:0">Erstellt ein komplettes, druckfertiges <b>Hersteller-Dossier (A4-Vektor-PDF)</b> für deinen Produzenten:</p>
    <ul style="margin:0 0 10px;padding-left:18px;font-size:12px;color:var(--mute);line-height:1.5">
      <li><b>Blatt 1:</b> Maßstabsgetreue 2D-Technische Zeichnung, Zuschnittmaße, Materialliste (Außen &amp; Innen), Beschläge &amp; Toleranzen</li>
      <li><b>Blatt 2:</b> 3D-Ansichten, vergrößerter Querschnitt (Schnitt A-A), <b>Schritt-für-Schritt-Fertigungsanleitung</b> &amp; Freigabefeld</li>
      <li><b>Blatt 3:</b> <b>1:1-Loch-, Spitzen- &amp; Umschlagschablone</b> inkl. 50-mm-Kontrollmaßstab</li>
      <li><b>Blatt 4:</b> <b>Größentabelle</b> mit Zuschnitt- und Lochmaßen für alle gewählten Größen</li>
    </ul>
    <div class="tp-grid">
      <div class="field-row"><label for="tpSeam">Zuschnitt- / Nahtzugabe (mm)</label><input id="tpSeam" type="number" min="0" max="20" step="0.5" value="3"></div>
      <div class="field-row"><label for="tpTolL">Längentoleranz (± mm)</label><input id="tpTolL" type="number" min="0.1" max="10" step="0.1" value="2"></div>
      <div class="field-row"><label for="tpTolW">Breitentoleranz (± mm)</label><input id="tpTolW" type="number" min="0.1" max="5" step="0.1" value="0.5"></div>
      <div class="field-row"><label for="tpTolH">Lochabstand-Toleranz (± mm)</label><input id="tpTolH" type="number" min="0.1" max="5" step="0.1" value="0.5"></div>
    </div>
    <div class="field-row"><label for="tpNotes">Zusätzliche Werkstatt-Hinweise (optional)</label><input id="tpNotes" maxlength="300" placeholder="z. B. Verpackung im Baumwollbeutel, Kanten 3× poliert"></div>
    <div style="display:flex;flex-wrap:wrap;gap:14px;margin:6px 0 8px">
      <label class="ptex-chk"><input type="checkbox" id="tpGuide" checked><span>3D-Ansichten, Querschnitt &amp; Bauanleitung (Blatt 2)</span></label>
      <label class="ptex-chk"><input type="checkbox" id="tpAddSizes" checked><span>Größentabelle anhängen</span></label>
    </div>
    <div class="size-pills" id="tpSizePills"></div>`;

  const renderPills = () => {
    const show = wrap.querySelector('#tpAddSizes').checked;
    const pills = wrap.querySelector('#tpSizePills');
    pills.style.display = show ? 'flex' : 'none';
    pills.innerHTML = ALL_SIZES.map((mm) => `<button type="button" class="size-pill ${selected.has(mm) ? 'on' : ''}" data-mm="${mm}">Gr. ${mm / 10}</button>`).join('');
    pills.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        const mm = +b.dataset.mm;
        if (selected.has(mm)) { if (selected.size > 1) selected.delete(mm); }
        else selected.add(mm);
        renderPills();
      };
    });
  };
  wrap.querySelector('#tpAddSizes').addEventListener('change', renderPills);
  renderPills();

  dialog('Technische Zeichnung für Produzenten (PDF)', wrap, [
    ['Abbrechen'],
    ['Hersteller-PDF herunterladen', async () => {
      const includeGuide = !!wrap.querySelector('#tpGuide')?.checked;
      const addSizes = !!wrap.querySelector('#tpAddSizes')?.checked;
      const opts = {
        seamAllowance: Math.max(0, parseFloat(wrap.querySelector('#tpSeam')?.value) || 0),
        tolLen: Math.max(0.1, parseFloat(wrap.querySelector('#tpTolL')?.value) || 2),
        tolWidth: Math.max(0.1, parseFloat(wrap.querySelector('#tpTolW')?.value) || 0.5),
        tolHole: Math.max(0.1, parseFloat(wrap.querySelector('#tpTolH')?.value) || 0.5),
        notes: (wrap.querySelector('#tpNotes')?.value || '').trim(),
        includeGuide,
        images: includeGuide ? captureProducerImages() : null,
        sizes: addSizes ? [...selected].sort((a, b) => a - b) : null,
      };
      toast('Hersteller-PDF wird erstellt …');
      const blob = TP.generateTechPackPDF(st, opts);
      await deliver(`${slug()}-technische-zeichnung-produzent.pdf`, blob, 'file');
    }, true],
  ], true);
}
function sizeExportDialog() {
  const ALL_SIZES = [750, 800, 850, 900, 950, 1000, 1050, 1100, 1150, 1200];
  const curSize = Math.round(st.strap.size / 50) * 50;
  const selected = new Set([850, 900, 950, 1000, 1050, 1100]);
  if (ALL_SIZES.includes(curSize)) selected.add(curSize);

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <p style="margin-top:0">Wähle die Gürtelgrößen für den Mehrfach-Export. Zuschnittlängen, Lochpositionen und Nieten-Stückzahlen werden automatisch pro Größe neu berechnet.</p>
    <div class="size-pills" id="szPills"></div>
    <div class="tp-grid">
      <div class="field-row"><label for="szSeam">Zuschnittzugabe (mm)</label><input id="szSeam" type="number" min="0" max="20" step="0.5" value="3"></div>
      <div class="field-row"><label for="szNotes">Hinweis (optional)</label><input id="szNotes" maxlength="200" placeholder="z. B. Kollektion Herbst/Winter"></div>
    </div>
    <div style="overflow:auto;max-height:240px"><table class="size-tbl" id="szTbl"></table></div>`;

  const getSorted = () => [...selected].sort((a, b) => a - b);
  const renderTable = () => {
    const seam = Math.max(0, parseFloat(wrap.querySelector('#szSeam').value) || 0);
    const pills = wrap.querySelector('#szPills');
    pills.innerHTML = ALL_SIZES.map((mm) => `<button type="button" class="size-pill ${selected.has(mm) ? 'on' : ''}" data-mm="${mm}">Gr. ${mm / 10} (${mm} mm)</button>`).join('');
    pills.querySelectorAll('button').forEach((b) => {
      b.onclick = () => {
        const mm = +b.dataset.mm;
        if (selected.has(mm)) { if (selected.size > 1) selected.delete(mm); }
        else selected.add(mm);
        renderTable();
      };
    });
    const rows = TP.buildSizeTableData(st, getSorted(), { seamAllowance: seam });
    const tbl = wrap.querySelector('#szTbl');
    tbl.innerHTML = `<thead><tr><th>Größe</th><th>Länge ab Steg</th><th>Zuschnitt netto</th><th>Zuschnitt brutto</th><th>Lochbereich</th><th>Nieten</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td><b>${r.sizeCm}</b> (${r.sizeMm} mm)</td><td>${fmt(r.totalLen, 0)} mm</td><td>${fmt(r.cutLen, 0)} mm</td><td>${fmt(r.cutLenWithAllowance, 0)} mm</td><td>${r.holesCount ? `${fmt(r.holeFirst, 0)}–${fmt(r.holeLast, 0)} mm` : '–'}</td><td>${r.studCount || '–'}</td></tr>`).join('')}</tbody>`;
  };
  wrap.querySelector('#szSeam').addEventListener('input', renderTable);
  renderTable();

  dialog('Größentabelle & Mehrfach-Export', wrap, [
    ['Schließen'],
    ['CSV (Excel)', async () => {
      const seam = Math.max(0, parseFloat(wrap.querySelector('#szSeam').value) || 0);
      const csv = TP.buildSizeTableCSV(st, getSorted(), { seamAllowance: seam });
      await deliver(`${slug()}-groessentabelle.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'text', csv);
    }],
    ['PDF mit Größentabelle', async () => {
      const seam = Math.max(0, parseFloat(wrap.querySelector('#szSeam').value) || 0);
      const notes = (wrap.querySelector('#szNotes').value || '').trim();
      const blob = TP.generateSizeTablePDF(st, getSorted(), { seamAllowance: seam, notes });
      await deliver(`${slug()}-groessentabelle-1zu1.pdf`, blob, 'file');
    }],
    ['Komplett-ZIP (alle Größen)', async () => {
      const sizes = getSorted();
      const seam = Math.max(0, parseFloat(wrap.querySelector('#szSeam').value) || 0);
      const notes = (wrap.querySelector('#szNotes').value || '').trim();
      toast(`Exportiere ${sizes.length} Größen als ZIP …`);
      const enc = new TextEncoder();
      const files = [];
      const csv = TP.buildSizeTableCSV(st, sizes, { seamAllowance: seam });
      files.push([`${slug()}-groessentabelle.csv`, enc.encode(csv)]);
      const pdfBlob = TP.generateSizeTablePDF(st, sizes, { seamAllowance: seam, notes });
      files.push([`${slug()}-produktionsblatt-groessen.pdf`, new Uint8Array(await pdfBlob.arrayBuffer())]);
      st.colorways[st.activeCw].values = cwCapture();
      const imgs = usedImages();
      for (const mm of sizes) {
        const stS = S.clone(st);
        stS.strap.size = mm;
        const layS = BT.computeLayout(stS);
        const stitchS = BT.stitchPaths(stS, layS);
        const tagSz = `gr-${mm / 10}`;
        const jsonTxt = JSON.stringify({ app: 'Gürtel Studio', st: stS, images: imgs }, null, 1);
        files.push([`${tagSz}/${slug()}-${tagSz}.json`, enc.encode(jsonTxt)]);
        const c = document.createElement('canvas'); c.width = 2400; c.height = 1020;
        draw2D(c.getContext('2d'), c.width, c.height, stS, layS, stitchS, null, 1, { zoom: 0.94, panY: -90 }, PALETTE.light, 2);
        const pngBlob = await new Promise((r) => c.toBlob(r, 'image/png'));
        files.push([`${tagSz}/${slug()}-${tagSz}-2d.png`, new Uint8Array(await pngBlob.arrayBuffer())]);
      }
      const zipBlob = zipStore(files);
      await deliver(`${slug()}-groessensatz.zip`, zipBlob, 'file');
    }, true],
  ], true);
}
async function deliver(filename, blob, type, text) {
  const dl = await downloads();
  if (dl) {
    try { await dl.save({ filename, data: blob }); toast('Gespeichert: ' + filename); return; }
    catch (e) { if (e && e.code === 'declined') return; if (e && e.code === 'rate_limited') { toast('Bitte kurz warten und erneut versuchen.'); return; } }
  }
  // Direkter Browser-Download per Blob-URL
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    toast('Heruntergeladen: ' + filename);
    return;
  } catch (e) { console.warn('Direct download failed, falling back to modal', e); }
  // Fallback falls Browser-Download blockiert wird
  if (type === 'image') { const url = URL.createObjectURL(blob); dialog('Bild', `<p style="margin-top:0">Speichern über Rechtsklick → „Bild speichern unter …“</p><img alt="Export" src="${url}">`, [['Schließen']], true); }
  else if (type === 'text') { dialog('Datei', `<p style="margin-top:0">Kopiere den Inhalt und speichere ihn lokal.</p><textarea id="expTxt" readonly>${esc(text)}</textarea>`, [['Schließen'], ['Kopieren', async () => { try { await navigator.clipboard.writeText(text); toast('Kopiert'); } catch { $('expTxt')?.select(); } }, true]]); }
  else toast('Download fehlgeschlagen.');
}
async function renderPNG(transparent) {
  const host = $('v3d'); const w = host.clientWidth, h = host.clientHeight; const pr = renderer.getPixelRatio();
  renderer.setPixelRatio(Math.min(3, Math.max(2, pr * 2))); renderer.setSize(w, h, false);
  const bg = scene.background, gv = grid.visible;
  if (transparent) { scene.background = null; renderer.setClearColor(0x000000, 0); grid.visible = false; }
  renderer.render(scene, camera);
  const blob = await new Promise((r) => renderer.domElement.toBlob(r, 'image/png'));
  scene.background = bg; grid.visible = gv; renderer.setPixelRatio(pr); renderer.setSize(w, h, false); composer.setSize(w, h); req();
  return blob;
}
async function techPNG() {
  const c = document.createElement('canvas'); c.width = 4000; c.height = 1700; const x = c.getContext('2d');
  draw2D(x, c.width, c.height, st, lay, stitchInfo, lastAlbedo, lastPpm, { zoom: 0.94, panY: -150 }, PALETTE.light, 3, getBuckle2DSprite(), getFullBelt2DSprite());
  return new Promise((r) => c.toBlob(r, 'image/png'));
}
async function exportGLB() {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const glb = await new Promise((res, rej) => new GLTFExporter().parse(belt, res, rej, { binary: true, onlyVisible: true, maxTextureSize: 4096 }));
  const json = new TextEncoder().encode(JSON.stringify({ app: 'Gürtel Studio', st, images: usedImages() }));
  return zipStore([[`${slug()}.glb`, new Uint8Array(glb)], [`${slug()}.json`, json]]);
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipStore(files) {
  const enc = new TextEncoder(); const parts = []; const cent = []; let off = 0;
  for (const [name, data] of files) {
    const nb = enc.encode(name), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(8, 0, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(lh.buffer), nb, data);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
    cent.push(new Uint8Array(ch.buffer), nb); off += 30 + nb.length + data.length;
  }
  const csize = cent.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cent, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

// ---------- Zufall & Zurücksetzen ----------
function randomize() {
  const r = () => Math.random(), pickA = (a) => a[Math.floor(r() * a.length)];
  const PAL = [['#7a4426', '#e2d3b5', '#2b1810'], ['#141414', '#1b1b1b', '#0b0b0b'], ['#1f3b2d', '#d9c9a0', '#10241a'], ['#5b1e1e', '#e8d8c0', '#2a0c0c'], ['#2c3e5c', '#f0e6d2', '#141d2c'], ['#c8a27a', '#5a3a22', '#7a5634'], ['#d9a79b', '#d9a79b', '#b98579'], ['#3d3d3d', '#ff6a3d', '#1d1d1d'], ['#8a5a33', '#f4ead8', '#4a2c16'], ['#e7e2d8', '#2b2b2b', '#bdb6a8'], ['#4b2a5e', '#e0c6ef', '#28153a'], ['#9b2f1b', '#f2d9b0', '#5a190c']];
  const [col, sCol, eCol] = pickA(PAL);
  S.applyMaterialPreset(st, pickA(['glatt', 'glatt', 'vollnarben', 'vollnarben', 'saffiano', 'wildleder', 'kroko', 'strauss', 'schlange', 'lack', 'nubuk', 'canvas', 'denim', 'kork']));
  Object.assign(st.leather, { color: col, variation: r() * 0.4, wear: r() < 0.3 ? r() * 0.5 : 0 });
  st.edge.color = eCol; st.stitch.color = sCol; st.stitch.enabled = r() < 0.7; st.stitch.style = pickA(['gerade', 'gerade', 'sattel', 'zickzack']); st.stitch.layout = pickA(['kante', 'kante', 'doppelt', 'oben', 'mitte']);
  st.keepers.color = col; st.keepers.count = r() < 0.8 ? 1 : 2;
  st.strap.width = Math.round(25 + r() * 20); st.strap.tipShape = pickA(['rund', 'englisch', 'spitz', 'gerade', 'schraeg']);
  const card = pickA(S.BUCKLE_CARDS); for (const [k, v] of Object.entries(card.set)) S.set(st, k, v);
  const fin = pickA(Object.keys(S.FINISHES).filter((k) => k !== 'eigene')); for (const p of ['buckle.finish', 'holes.eyeletFinish', 'studs.finish', 'tipCap.finish', 'keepers.finish']) S.set(st, p, fin);
  if (!['automatik', 'ringe'].includes(st.buckle.type) && st.holes.count === 0) st.holes.count = 5;
  st.pattern.type = r() < 0.35 ? pickA(['streifen', 'diagonal', 'karo', 'punkte', 'monogramm', 'geflecht', 'korb', 'perforation', 'camo', 'leopard', 'verlauf', 'uni']) : 'keins';
  st.pattern.color2 = sCol; st.pattern.color3 = eCol; st.pattern.area = pickA(['voll', 'voll', 'mitte']); st.pattern.emboss = ['geflecht', 'korb'].includes(st.pattern.type) ? 1 : r() < 0.3 ? 0.5 : 0;
  st.studs.enabled = r() < 0.15; st.tipCap.enabled = r() < 0.25;
  schedule('all'); markDirty(); commit('Zufallsdesign'); renderAll();
}
function resetPart() {
  const part = S.PARTS.find((p) => p.id === selPart); if (!part) return;
  for (const f of part.fields) S.set(st, f[0], S.clone(S.get(S.DEFAULTS, f[0])));
  schedule('all'); schedule('scene'); commit('Zurückgesetzt: ' + part.name); renderAll();
}
function resetAll() {
  dialog('Alles zurücksetzen?', 'Der Entwurf wird auf die Grundvorlage zurückgesetzt. Mit Rückgängig kommst du zurück.', [['Abbrechen'], ['Zurücksetzen', () => { st = S.normalize(S.clone(S.DEFAULTS)); afterLoad(true); commit('Alles zurückgesetzt'); }, true]]);
}

// ---------- Dialoge & Meldungen ----------
function dialog(title, content, buttons, wide) {
  $('dlgT').textContent = title;
  const db = $('dlgB');
  if (content instanceof Node) { db.innerHTML = ''; db.appendChild(content); }
  else { db.innerHTML = content; }
  $('dlg').classList.toggle('wide', !!wide);
  const f = $('dlgF'); f.innerHTML = '';
  buttons.forEach(([label, fn, pri]) => { const b = document.createElement('button'); b.className = 'btn' + (pri ? ' pri' : ''); b.textContent = label; b.onclick = async () => { closeDialog(); if (fn) await fn(); }; f.appendChild(b); });
  $('modal').hidden = false;
  const inp = db.querySelector('input:not([type=checkbox]):not([type=radio])'); if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') f.lastElementChild.click(); });
}
function closeDialog() { $('modal').hidden = true; }
$('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeDialog(); });
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
function showKeys() {
  const k = [[MOD + ' Z', 'Rückgängig'], [MOD + ' ⇧ Z', 'Wiederholen'], [MOD + ' S', 'Speichern'], [MOD + ' E', 'Exportieren'], ['1 – 6', 'Kamera: Vorne, Seite, Oben, Perspektive, Schnalle, Spitze'], ['T', 'Layout 3D / 3D+2D / 2D'], ['M', '3D-Maße ein-/ausblenden'], ['R', 'Drehteller'], ['W', 'Drahtgitter'], ['G', 'Raster'], ['D', 'Zufallsdesign'], ['F / Doppelklick', 'Auswahl heranzoomen'], ['Esc', 'Auswahl aufheben']];
  dialog('Tastenkürzel', `<div class="keys">${k.map(([a, b]) => `<kbd>${a}</kbd><span>${b}</span>`).join('')}</div>`, [['Schließen']]);
}
function showAbout() {
  dialog('Über Gürtel Studio', '<p style="margin-top:0">Ein Sandbox-Werkzeug für Gürteldesign nach dem Vorbild von 3D-Modesoftware: Bibliothek links, 3D- und 2D-Fenster in der Mitte, Objektbrowser und Eigenschaften rechts.</p><p>Alle Maße sind echte Millimeter. Die technische Zeichnung ist eine Entwurfsgrundlage, keine fertige Fertigungsvorgabe.</p>', [['Schließen']]);
}

// ---------- Schubladen (schmale Fenster) ----------
function openDrawer(w) { if (w === 'lib' && innerWidth <= 1100) $('lib').classList.add('show'); if (w === 'side' && innerWidth <= 760) $('side').classList.add('show'); }
function closeDrawers() { $('lib').classList.remove('show'); $('side').classList.remove('show'); }
$('tgLib').onclick = (e) => { e.stopPropagation(); $('side').classList.remove('show'); $('lib').classList.toggle('show'); };
$('tgSide').onclick = (e) => { e.stopPropagation(); $('lib').classList.remove('show'); $('side').classList.toggle('show'); };

// ---------- Kopfzeile ----------
$('bUndo').onclick = undo; $('bRedo').onclick = redo; $('bSave').onclick = save; $('bExport').onclick = exportDialog; $('bDice').onclick = randomize;
$('fname').addEventListener('input', () => { st.name = $('fname').value; markDirty(); });
$('fname').addEventListener('change', () => commit('Name geändert'));
$('peReset').onclick = resetPart;

document.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase(); const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
  const mod = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') { if (!$('modal').hidden) closeDialog(); else { closeMenus(); closeDrawers(); selectPart(null); } return; }
  if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); return; }
  if (mod && e.key.toLowerCase() === 'e') { e.preventDefault(); exportDialog(); return; }
  if (typing || mod || e.altKey || !$('modal').hidden) return;
  const k = e.key.toLowerCase();
  const views = { 1: 'front', 2: 'right', 3: 'top', 4: null, 5: 'buckle', 6: 'tip' };
  if (k in views) setView(views[k] || defaultView());
  else if (k === 't') setLayout(layout === '3d' ? 'split' : layout === 'split' ? '2d' : '3d');
  else if (k === 'r') toggleScene('autoRotate');
  else if (k === 'w') toggleScene('wire');
  else if (k === 'm') toggleScene('dims');
  else if (k === 'g') toggleScene('grid');
  else if (k === 'd') randomize();
  else if (k === 'f') focusSelection();
});

// ================= Start =================
function start(data) {
  let init = data && data.st ? data : null;
  if (!init) { try { const raw = localStorage.getItem('gs.current'); if (raw) init = JSON.parse(raw); } catch {} }
  if (init && init.st) { Object.assign(IMAGES, init.images || {}); st = S.normalize(init.st); currentId = init.id || null; }
  else st = S.normalize(S.templateState(S.TEMPLATES[0]));
  if (!st.colorways[st.activeCw].values) st.colorways[st.activeCw].values = cwCapture();
  lastSnap = JSON.stringify(st);
  $('fname').value = st.name || '';
  try { initThree(); } catch (e) { $('loader').textContent = 'WebGL ist in diesem Browser nicht verfügbar. Die 3D-Ansicht kann nicht starten.'; console.error(e); renderAll(); return; }
  renderAll(); renderUndo(); markDirty(); resize3D();
  const fontsReady = document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve();
  fontsReady.then(() => {
    rebuildGeometry(); _build('hq'); updateMaterials(); applyScene(); renderStatus(); draw2DNow();
    $('loader').remove(); setTimeout(() => { $('hint').style.opacity = 0; }, 7000);
  });
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { if (lay) { schedule('tex'); schedule('buckle'); } });
  initStore(); downloads();
  window.claude?.hot?.snapshot?.(() => ({ st, images: usedImages(), id: currentId }));
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
