// Technische 2D-Ansicht: Draufsicht des flachen Riemens mit Maßketten und Schriftfeld.
import { MATERIALS, FINISHES } from './state.js';

const fmt = (x) => (Math.round(x * 10) / 10).toLocaleString('de-DE');

export function content2D(lay) {
  return { x0: -(lay.buckleExtent + 18), x1: lay.L + 26, y0: -lay.h - 58, y1: lay.h + 76 };
}

export function draw2D(ctx, cw, ch, st, lay, stitch, albedo, ppm, view, pal, ui = 1, buckle2D = null, full2D = null) {
  const P = pal || PALETTE.dark;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const c = content2D(lay);
  const fit = Math.min((cw - 20 * ui) / (c.x1 - c.x0), (ch - 24 * ui) / (c.y1 - c.y0));
  const k = fit * (view?.zoom || 1);
  const ox = cw / 2 - ((c.x0 + c.x1) / 2) * k + (view?.panX || 0);
  const oy = ch / 2 - ((c.y0 + c.y1) / 2) * k + (view?.panY || 0);
  // Raster (10 mm / 100 mm)
  ctx.lineWidth = Math.max(1, Math.round(ui * 0.75));
  for (const [step, col] of [[10, P.grid], [100, P.grid2]]) {
    if (step * k < 6 * ui) continue; ctx.strokeStyle = col; ctx.beginPath();
    const sx = Math.floor((-ox / k) / step) * step, ex = (cw - ox) / k, sy = Math.floor((-oy / k) / step) * step, ey = (ch - oy) / k;
    for (let x = sx; x <= ex; x += step) { const X = Math.round(ox + x * k) + 0.5; ctx.moveTo(X, 0); ctx.lineTo(X, ch); }
    for (let y = sy; y <= ey; y += step) { const Y = Math.round(oy + y * k) + 0.5; ctx.moveTo(0, Y); ctx.lineTo(cw, Y); }
    ctx.stroke();
  }
  ctx.setTransform(k, 0, 0, k, ox, oy);
  const px = ui / k;
  const h = lay.h, L = lay.L;

  if (st.fullModel?.enabled && full2D && full2D.canvas) {
    const spanW = L + lay.buckleExtent;
    const drawH = Math.min(Math.max(lay.W * 2.2, spanW / Math.max(0.5, full2D.aspect)), (c.y1 - c.y0) * 0.72);
    const drawW = Math.min(spanW, drawH * full2D.aspect);
    const x0 = -lay.buckleExtent + (spanW - drawW) * 0.5;
    ctx.drawImage(full2D.canvas, x0, -drawH * 0.5, drawW, drawH);
    ctx.strokeStyle = P.dim; ctx.lineWidth = px;
    ctx.font = `${11 * px}px Inter, -apple-system, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const dimH = (xa, xb, y, label, refY = 0) => {
      ctx.strokeStyle = P.dim; ctx.lineWidth = px; ctx.beginPath();
      ctx.moveTo(xa, refY); ctx.lineTo(xa, y + (y > refY ? 4 : -4) * px);
      ctx.moveTo(xb, refY); ctx.lineTo(xb, y + (y > refY ? 4 : -4) * px);
      ctx.moveTo(xa, y); ctx.lineTo(xb, y); ctx.stroke();
      const tw = ctx.measureText(label).width + 8 * px;
      ctx.fillStyle = P.bg; ctx.fillRect((xa + xb) / 2 - tw / 2, y - 7 * px, tw, 14 * px);
      ctx.fillStyle = P.dimText; ctx.fillText(label, (xa + xb) / 2, y);
    };
    dimH(x0, x0 + drawW, -drawH * 0.5 - 22, `Kompletter 3D-Gürtel · ${st.fullModel.modelName || '3D-Modell'}`, -drawH * 0.5);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const rows = [
      ['Modell', st.name || '–'],
      ['3D-Gürtel', st.fullModel.modelName || 'Komplettes 3D-Modell (Blender)'],
      ['Zielgröße', `${Math.round(lay.sC / 10)} (${fmt(lay.sC)} mm) · Breite ${fmt(lay.W)} mm`],
      ['Anpassung', st.fullModel.mode === 'starr' ? 'Starr (wie in Blender)' : st.fullModel.mode === 'pfad' ? 'Am Gürtelpfad gebogen' : 'Automatisch'],
    ];
    const bw2 = Math.min(390 * ui, cw - 20 * ui), rh = 19 * ui, bh2 = rows.length * rh + 10 * ui;
    const x2 = cw - bw2 - 12 * ui, y2 = ch - bh2 - 12 * ui;
    ctx.fillStyle = P.panel; ctx.fillRect(x2, y2, bw2, bh2);
    ctx.strokeStyle = P.dim; ctx.lineWidth = ui; ctx.strokeRect(x2 + 0.5, y2 + 0.5, bw2, bh2);
    ctx.font = `${11 * ui}px "IBM Plex Sans", system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    rows.forEach(([a, b], i) => {
      const y = y2 + 5 * ui + rh * (i + 0.5);
      ctx.fillStyle = P.dim; ctx.fillText(a, x2 + 8 * ui, y);
      ctx.fillStyle = P.dimText; ctx.fillText(b, x2 + 78 * ui, y, bw2 - 86 * ui);
      if (i) { ctx.strokeStyle = P.grid2; ctx.beginPath(); ctx.moveTo(x2, y2 + 5 * ui + rh * i + 0.5); ctx.lineTo(x2 + bw2, y2 + 5 * ui + rh * i + 0.5); ctx.stroke(); }
    });
    return { k, ox, oy };
  }

  // Kontur
  const outline = () => {
    ctx.beginPath(); ctx.moveTo(0, -h);
    const pts = []; for (let s = 0; s <= L; s += s > lay.tipStart - 5 ? 0.25 : 5) pts.push(s);
    pts.push(L);
    for (const s of pts) ctx.lineTo(s, lay.prof(s)[0]);
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(pts[i], lay.prof(pts[i])[1]);
    ctx.closePath();
  };
  ctx.save(); outline(); ctx.clip();
  if (albedo) ctx.drawImage(albedo, lay.S0 * ppm, 0, L * ppm, albedo.height, 0, -h, L, lay.W);
  ctx.restore();
  ctx.lineWidth = 1.4 * px; ctx.strokeStyle = P.line; outline(); ctx.stroke();

  // Umschlag (verdeckte Kante) und Steg
  ctx.setLineDash([6 * px, 4 * px]); ctx.lineWidth = px; ctx.strokeStyle = P.hidden;
  ctx.beginPath(); ctx.moveTo(lay.F, -h); ctx.lineTo(lay.F, h); ctx.stroke();
  ctx.setLineDash([]);
  // Löcher
  for (const ho of lay.holes) {
    const r = lay.holeD / 2; ctx.beginPath();
    if (st.holes.shape === 'oval') ctx.ellipse(ho.s, ho.w, r * 1.5, r, 0, 0, Math.PI * 2);
    else if (st.holes.shape === 'langloch') ctx.ellipse(ho.s, ho.w, r * 2.4, r, 0, 0, Math.PI * 2);
    else if (st.holes.shape === 'raute') { ctx.moveTo(ho.s - r * 1.25, ho.w); ctx.lineTo(ho.s, ho.w - r * 1.25); ctx.lineTo(ho.s + r * 1.25, ho.w); ctx.lineTo(ho.s, ho.w + r * 1.25); ctx.closePath(); }
    else ctx.arc(ho.s, ho.w, r, 0, Math.PI * 2);
    ctx.fillStyle = P.bg; ctx.fill(); ctx.lineWidth = px; ctx.strokeStyle = P.line; ctx.stroke();
  }
  // Naht
  if (stitch && st.stitch.enabled) {
    ctx.setLineDash([st.stitch.length * 0.75, st.stitch.length * 0.25]); ctx.lineWidth = Math.max(px, st.stitch.thread * 0.6); ctx.strokeStyle = P.stitch;
    for (const p of stitch.paths) { ctx.beginPath(); p.forEach(([s, w], i) => (i ? ctx.lineTo(s, w) : ctx.moveTo(s, w))); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  // Schlaufen
  const K = st.keepers; const keeperS = [];
  for (let i = 0; i < (K.count | 0); i++) {
    const sk = K.offset + i * (K.width + K.spacing); keeperS.push(sk);
    ctx.setLineDash([3 * px, 2 * px]); ctx.strokeStyle = P.accent; ctx.lineWidth = px * 1.2;
    ctx.strokeRect(sk, -h - 1.6, K.width, lay.W + 3.2); ctx.setLineDash([]);
  }
  // Schnalle (Draufsicht, schematisch)
  ctx.save(); ctx.fillStyle = P.metal; ctx.strokeStyle = P.line; ctx.lineWidth = px;
  const bar = lay.bar, Hi = lay.Hi;
  const roundRect = (x, y, w, hh, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, hh, Math.min(r, w / 2, hh / 2)); else ctx.rect(x, y, w, hh); };
  if (['rahmen', 'doppeldorn', 'ringe', 'mittelsteg'].includes(st.buckle.type)) {
    const back = st.buckle.type === 'mittelsteg' ? lay.Li * 0.6 + bar : 0;
    const x0 = -(lay.innerRight + bar), w = lay.innerRight + bar * 1.5 + back;
    roundRect(x0, -Hi / 2 - bar, w, Hi + 2 * bar, st.buckle.form === 'rechteck' ? st.buckle.cornerRadius : Hi / 2);
    ctx.fill('evenodd'); ctx.stroke();
    ctx.fillStyle = P.bg; roundRect(-(lay.innerRight), -Hi / 2, lay.Li, Hi, st.buckle.form === 'rechteck' ? st.buckle.cornerRadius * 0.6 : Hi / 2.4); ctx.fill(); ctx.stroke();
    if (back) { roundRect(bar / 2, -Hi / 2, lay.Li * 0.6, Hi, 2); ctx.fill(); ctx.stroke(); }
    if (st.buckle.prong && st.buckle.type !== 'ringe') { ctx.fillStyle = P.metal; const ys = st.buckle.type === 'doppeldorn' ? (+st.holes.rows === 2 ? [-st.holes.rowGap / 2, st.holes.rowGap / 2] : [-Hi * 0.22, Hi * 0.22]) : [0];
      for (const y of ys) { ctx.fillRect(-(lay.innerRight + bar * 0.5), y - lay.pr, lay.innerRight + bar * 0.5, lay.pr * 2); ctx.strokeRect(-(lay.innerRight + bar * 0.5), y - lay.pr, lay.innerRight + bar * 0.5, lay.pr * 2); } }
  } else if (st.buckle.type === 'modell' && buckle2D && buckle2D.canvas) {
    const bw = buckle2D.w, bh = buckle2D.h;
    ctx.drawImage(buckle2D.canvas, -bw * 0.75 - (buckle2D.offX || 0), -bh / 2 + (buckle2D.offY || 0), bw, bh);
  } else {
    const PW = st.buckle.plateWidth, PH = Math.max(st.buckle.plateHeight, Hi * 0.6);
    ctx.beginPath();
    if (st.buckle.form === 'oval' || st.buckle.form === 'kreis') ctx.ellipse(-PW * 0.25, 0, PW / 2, PH / 2, 0, 0, Math.PI * 2); else roundRect(-PW * 0.75, -PH / 2, PW, PH, st.buckle.cornerRadius);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();

  // Maßketten
  ctx.font = `${12 * px}px "IBM Plex Sans", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  const dimH = (x1, x2, y, label, refY) => {
    ctx.strokeStyle = P.dim; ctx.fillStyle = P.dim; ctx.lineWidth = px;
    ctx.beginPath(); ctx.moveTo(x1, refY ?? y); ctx.lineTo(x1, y + (y < 0 ? -3 * px : 3 * px)); ctx.moveTo(x2, refY ?? y); ctx.lineTo(x2, y + (y < 0 ? -3 * px : 3 * px));
    ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
    const a = 5 * px; for (const [x, d] of [[x1, 1], [x2, -1]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d * a * 1.6, y - a * 0.5); ctx.lineTo(x + d * a * 1.6, y + a * 0.5); ctx.closePath(); ctx.fill(); }
    const txt = label; const tw = ctx.measureText(txt).width;
    ctx.fillStyle = P.bg; ctx.fillRect((x1 + x2) / 2 - tw / 2 - 3 * px, y - 15 * px, tw + 6 * px, 13 * px);
    ctx.fillStyle = P.dimText; ctx.fillText(txt, (x1 + x2) / 2, y - 2 * px);
  };
  dimH(0, L, -h - 52, `Gesamtlänge ab Steg ${fmt(L)} mm`, -h);
  dimH(0, lay.sC, -h - 30, `Gürtelgröße ${fmt(lay.sC)} mm (${Math.round(lay.sC / 10)})`, -h);
  if (lay.holes.length > 1) { const hs = [...new Set(lay.holes.map((x) => x.s))].sort((a, b) => a - b); dimH(hs[0], hs[1], -h - 10, `${fmt(hs[1] - hs[0])}`, -h); }
  if (L - lay.tipStart > 1) dimH(lay.tipStart, L, h + 22, `Spitze ${fmt(L - lay.tipStart)}`, h);
  dimH(0, lay.F, h + 22, `Umschlag ${fmt(lay.F)}`, h);
  if (keeperS.length) dimH(0, keeperS[0], h + 66, `Schlaufe ${fmt(keeperS[0])}`, h);
  const bx = -(lay.buckleExtent);
  dimH(bx, 0, h + 44, `Schnalle ${fmt(-bx)}`, Math.max(h, Hi / 2 + bar));
  // Breite (senkrecht)
  {
    const x = L + 18; ctx.strokeStyle = P.dim; ctx.lineWidth = px; ctx.beginPath(); ctx.moveTo(x, -h); ctx.lineTo(x, h); ctx.moveTo(L - 4, -h); ctx.lineTo(x + 3 * px, -h); ctx.moveTo(L - 4, h); ctx.lineTo(x + 3 * px, h); ctx.stroke();
    ctx.save(); ctx.translate(x - 4 * px, 0); ctx.rotate(-Math.PI / 2); ctx.fillStyle = P.dimText; ctx.fillText(`${fmt(lay.W)} mm`, 0, 0); ctx.restore();
  }
  // Schriftfeld
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const rows = [
    ['Modell', st.name || '–'],
    ['Größe', `${Math.round(lay.sC / 10)} (${fmt(lay.sC)} mm) · Gesamt ${fmt(lay.L + lay.F)} mm Zuschnitt`],
    ['Riemen', `${fmt(lay.W)} × ${fmt(lay.t)} mm · ${st.strap.style === 'modell' ? ('3D-Modell' + (st.strap.modelName ? ': ' + st.strap.modelName : '')) : ('Spitze ' + tipName(st.strap.tipShape))}`],
    ['Material', `${(MATERIALS[st.leather.material] || {}).name || ''} · ${st.leather.color.toUpperCase()}`],
    ['Schnalle', `${buckleName(st.buckle.type)} · ${(FINISHES[st.buckle.finish] || {}).name || ''}`],
    ['Löcher', lay.holes.length ? `${st.holes.count} × Ø ${fmt(lay.holeD)} mm, Abstand ${fmt(st.holes.spacing)} mm` : 'keine'],
  ];
  const fs = Math.max(10.5 * ui, Math.min(13.5 * ui, (cw / ui) / 72 * ui)); ctx.font = `${fs}px "IBM Plex Sans", system-ui, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const lw = Math.max(...rows.map((r) => ctx.measureText(r[0]).width)) + 14 * ui;
  const vw = Math.max(...rows.map((r) => ctx.measureText(r[1]).width)) + 14 * ui;
  const bw = lw + vw, rh = fs * 1.65, bh = rh * rows.length;
  if (bw < cw * 0.78 && bh < ch * 0.45) {
    const X = cw - bw - 12 * ui, Y = ch - bh - 12 * ui;
    ctx.fillStyle = P.panel; ctx.fillRect(X, Y, bw, bh); ctx.strokeStyle = P.dim; ctx.lineWidth = ui; ctx.strokeRect(X + 0.5, Y + 0.5, bw, bh);
    rows.forEach((r, i) => { const y = Y + rh * (i + 0.5); ctx.fillStyle = P.dim; ctx.fillText(r[0], X + 7 * ui, y); ctx.fillStyle = P.dimText; ctx.fillText(r[1], X + lw, y);
      if (i) { ctx.strokeStyle = P.grid2; ctx.beginPath(); ctx.moveTo(X, Y + rh * i + 0.5); ctx.lineTo(X + bw, Y + rh * i + 0.5); ctx.stroke(); } });
  }
  return { k, ox, oy };
}

function tipName(t) { return { rund: 'rund', englisch: 'englisch', spitz: 'spitz', gerade: 'gerade', schraeg: 'schräg' }[t] || t; }
export function buckleName(t) { return { rahmen: 'Rahmen mit Dorn', mittelsteg: 'Mittelsteg', doppeldorn: 'Doppeldorn', platte: 'Plattenschnalle', automatik: 'Automatik', ringe: 'D-Ringe', modell: 'Eigenes 3D-Modell' }[t] || t; }

export const PALETTE = {
  dark: { bg: '#2a2c31', grid: '#31343a', grid2: '#3b3f46', line: '#e8e9ec', hidden: '#a8adb6', stitch: '#ffd27a', accent: '#5b9bff', metal: '#8d9198', dim: '#9ea4ad', dimText: '#eef0f3', panel: '#24262b' },
  light: { bg: '#ffffff', grid: '#f0f1f3', grid2: '#e1e3e7', line: '#111317', hidden: '#6b717b', stitch: '#b5761a', accent: '#2f6fe0', metal: '#c4c7cc', dim: '#5a606a', dimText: '#111317', panel: '#ffffff' },
};
