// Gürtel Studio – 360°-Drehteller Video-Export (MediaRecorder + canvas.captureStream)
// Abhängigkeitsfreies ES-Modul für flüssige Produktvideos im Browser.

const FORMAT_CANDIDATES = [
  { mimeType: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4', label: 'MP4 (H.264)' },
  { mimeType: 'video/mp4', ext: 'mp4', label: 'MP4 (H.264)' },
  { mimeType: 'video/webm;codecs=vp9', ext: 'webm', label: 'WebM (VP9)' },
  { mimeType: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM (VP8)' },
  { mimeType: 'video/webm', ext: 'webm', label: 'WebM' },
];

export const VIDEO_PRESETS = {
  '720p': { label: 'HD 720p (1280×720)', w: 1280, h: 720, bitrate: 5_000_000 },
  '1080p': { label: 'Full HD 1080p (1920×1080)', w: 1920, h: 1080, bitrate: 9_000_000 },
  square: { label: 'Quadrat 1:1 (1080×1080 · Social/Shop)', w: 1080, h: 1080, bitrate: 7_500_000 },
};

/**
 * Ermittelt das beste vom Browser unterstützte Videoformat für MediaRecorder.
 * Gibt `null` zurück, wenn MediaRecorder nicht verfügbar ist oder kein Format unterstützt wird.
 */
export function getSupportedVideoFormat() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }
  for (const candidate of FORMAT_CANDIDATES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
        return { ...candidate };
      }
    } catch {
      // Unbekannte MIME-Typen können in manchen Browsern werfen – nächstes Format prüfen.
    }
  }
  return null;
}

function createCancelledError() {
  const err = new Error('Videoaufnahme wurde abgebrochen.');
  err.code = 'cancelled';
  return err;
}

function clamp(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * Nimmt ein 360°-Drehteller-Produktvideo der Three.js-Szene auf.
 *
 * @param {object} opts
 * @param {object} opts.renderer - Three.js WebGLRenderer
 * @param {object} [opts.composer] - Three.js EffectComposer (optional)
 * @param {object} opts.scene - Three.js Scene
 * @param {object} opts.camera - Three.js PerspectiveCamera
 * @param {object} opts.controls - Three.js OrbitControls
 * @param {'720p'|'1080p'|'square'} [opts.preset='1080p']
 * @param {number} [opts.durationSec=6] - Dauer in Sekunden (2..20)
 * @param {number} [opts.fps=30] - Ziel-Bildrate (24..60)
 * @param {boolean} [opts.ease=false] - Sanftes Anfahren/Abbremsen statt konstanter Endlos-Schleife
 * @param {boolean} [opts.hideOutline=true] - Auswahl-Umriss während der Aufnahme ausblenden
 * @param {object|null} [opts.outline=null] - Three.js OutlinePass (optional)
 * @param {object|null} [opts.grid=null] - Three.js GridHelper (optional)
 * @param {boolean} [opts.hideGrid=true] - Bodenraster während der Aufnahme ausblenden
 * @param {function|null} [opts.onProgress=null] - Callback `(progress01, frameIdx, totalFrames)`
 * @param {AbortSignal|null} [opts.signal=null] - AbortSignal zum Abbrechen
 * @returns {Promise<{ blob: Blob, ext: string, mimeType: string, width: number, height: number, durationSec: number }>}
 */
export async function recordTurntableVideo(opts = {}) {
  const {
    renderer,
    composer = null,
    scene,
    camera,
    controls,
    preset = '1080p',
    durationSec = 6,
    fps = 30,
    ease = false,
    hideOutline = true,
    outline = null,
    grid = null,
    hideGrid = true,
    onProgress = null,
    signal = null,
  } = opts;

  if (signal?.aborted) {
    throw createCancelledError();
  }
  if (!renderer || !scene || !camera || !controls) {
    throw new Error('Für den Videoexport fehlen Three.js-Komponenten (renderer, scene, camera, controls).');
  }

  const fmt = getSupportedVideoFormat();
  if (!fmt) {
    throw new Error('Videoexport wird von diesem Browser nicht unterstützt (kein kompatibles MediaRecorder-Format).');
  }

  const presetCfg = typeof preset === 'string'
    ? (VIDEO_PRESETS[preset] || VIDEO_PRESETS['1080p'])
    : (preset && preset.w && preset.h ? preset : VIDEO_PRESETS['1080p']);

  const w = Math.max(16, Math.round(presetCfg.w));
  const h = Math.max(16, Math.round(presetCfg.h));
  const durSec = clamp(durationSec, 2, 20, 6);
  const targetFps = Math.round(clamp(fps, 24, 60, 30));
  const totalFrames = Math.max(1, Math.round(durSec * targetFps));
  const durationMs = durSec * 1000;
  const frameIntervalMs = 1000 / targetFps;

  // Offscreen-2D-Aufnahme-Canvas in exakter Zielauflösung anlegen
  const recCanvas = document.createElement('canvas');
  recCanvas.width = w;
  recCanvas.height = h;
  if (typeof recCanvas.captureStream !== 'function') {
    throw new Error('canvas.captureStream() wird von diesem Browser nicht unterstützt.');
  }
  const ctx = recCanvas.getContext('2d', { alpha: false }) || recCanvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D-Zeichenkontext für die Videoaufnahme konnte nicht erstellt werden.');
  }

  // Aktuellen Zustand von Renderer, Kamera, Controls, Outline & Grid sichern
  const savedSize = {
    x: renderer.domElement?.clientWidth || renderer.domElement?.width || 1,
    y: renderer.domElement?.clientHeight || renderer.domElement?.height || 1,
    set(x, y) { this.x = x; this.y = y; return this; },
  };
  if (typeof renderer.getSize === 'function') {
    renderer.getSize(savedSize);
  }
  const savedPixelRatio = typeof renderer.getPixelRatio === 'function' ? renderer.getPixelRatio() : 1;
  const savedPos = camera.position.clone();
  const savedQuat = camera.quaternion.clone();
  const savedAspect = camera.aspect;
  const savedTarget = controls.target.clone();
  const savedAutoRotate = controls.autoRotate;
  const savedControlsEnabled = controls.enabled;
  const savedDamping = controls.enableDamping;

  const hasOutline = !!(hideOutline && outline && Array.isArray(outline.selectedObjects));
  const savedOutlineObjects = hasOutline ? outline.selectedObjects.slice() : null;

  const hasGrid = !!(hideGrid && grid && typeof grid.visible === 'boolean');
  const savedGridVisible = hasGrid ? grid.visible : null;

  const offsetX = savedPos.x - savedTarget.x;
  const offsetY = savedPos.y - savedTarget.y;
  const offsetZ = savedPos.z - savedTarget.z;

  let stream = null;
  let recorder = null;
  let rafId = 0;
  let tailTimerId = 0;
  let abortHandler = null;

  const renderOrbitFrame = (progress01) => {
    const t = ease
      ? 0.5 - 0.5 * Math.cos(Math.PI * progress01)
      : progress01;
    const angle = 2 * Math.PI * t;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);

    camera.position.set(
      savedTarget.x + offsetX * cosA + offsetZ * sinA,
      savedTarget.y + offsetY,
      savedTarget.z - offsetX * sinA + offsetZ * cosA,
    );
    camera.lookAt(savedTarget);

    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0, w, h);
  };

  try {
    // Szene & Renderer für die Aufnahme vorbereiten
    controls.autoRotate = false;
    controls.enabled = false;
    if (typeof savedDamping === 'boolean') controls.enableDamping = false;
    if (hasOutline) outline.selectedObjects = [];
    if (hasGrid) grid.visible = false;

    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    if (composer && typeof composer.setSize === 'function') {
      composer.setSize(w, h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    // Startbild (Frame 0) vor Beginn der Aufnahme zeichnen, damit kein Schwarzbild entsteht
    renderOrbitFrame(0);
    if (typeof onProgress === 'function') {
      onProgress(0, 0, totalFrames);
    }

    // Stream & MediaRecorder initialisieren
    stream = recCanvas.captureStream(targetFps);
    const recOpts = { mimeType: fmt.mimeType };
    if (presetCfg.bitrate) recOpts.videoBitsPerSecond = presetCfg.bitrate;
    try {
      recorder = new MediaRecorder(stream, recOpts);
    } catch {
      recorder = new MediaRecorder(stream, { mimeType: fmt.mimeType });
    }

    const chunks = [];
    let abortLoopOnRecorderError = null;
    const stopped = new Promise((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = (ev) => {
        const err = ev?.error || new Error('Fehler bei der Videoaufnahme.');
        if (abortLoopOnRecorderError) abortLoopOnRecorderError(err);
        reject(err);
      };
      recorder.onstop = () => resolve();
    });
    // Unhandled-Rejection vermeiden, falls recorder.onerror vor `await stopped` feuert
    stopped.catch(() => {});

    // Aufnahme starten (Chunks regelmäßig schreiben für stabilen Speicherverbrauch)
    recorder.start(250);

    // Echtzeit-gesteuerte 360°-Drehung per requestAnimationFrame
    await new Promise((resolve, reject) => {
      let finished = false;
      const startTime = performance.now();
      let lastDrawTime = startTime;

      const finish = (err) => {
        if (finished) return;
        finished = true;
        abortLoopOnRecorderError = null;
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
        if (tailTimerId) { clearTimeout(tailTimerId); tailTimerId = 0; }
        if (err) reject(err);
        else resolve();
      };

      abortLoopOnRecorderError = finish;

      if (signal) {
        abortHandler = () => finish(createCancelledError());
        signal.addEventListener('abort', abortHandler, { once: true });
        if (signal.aborted) {
          finish(createCancelledError());
          return;
        }
      }

      const step = (now) => {
        if (finished) return;
        if (signal?.aborted) {
          finish(createCancelledError());
          return;
        }

        try {
          const elapsed = Math.max(0, now - startTime);
          const progress = Math.min(1, elapsed / durationMs);
          const frameIdx = Math.min(totalFrames, Math.round(progress * totalFrames));

          if (progress >= 1) {
            renderOrbitFrame(1);
            if (typeof onProgress === 'function') {
              onProgress(1, totalFrames, totalFrames);
            }
            // Kurze Nachlaufzeit (1 Frame), damit MediaRecorder das Schlussbild sicher erfasst
            tailTimerId = setTimeout(() => finish(null), Math.min(50, Math.ceil(frameIntervalMs)));
            return;
          }

          // Auf Ziel-FPS drosseln (z. B. 30 fps auf 120-Hz-Displays), dabei immer echtzeitgetreu drehen
          if (now - lastDrawTime >= frameIntervalMs - 2) {
            lastDrawTime = now;
            renderOrbitFrame(progress);
            if (typeof onProgress === 'function') {
              onProgress(progress, frameIdx, totalFrames);
            }
          }

          rafId = requestAnimationFrame(step);
        } catch (err) {
          finish(err);
        }
      };

      rafId = requestAnimationFrame(step);
    });

    if (signal?.aborted) {
      throw createCancelledError();
    }

    // Aufnahme sauber beenden und abschließende Daten abwarten
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    await stopped;

    if (signal?.aborted) {
      throw createCancelledError();
    }

    const blob = new Blob(chunks, { type: fmt.mimeType });
    if (blob.size === 0) {
      throw new Error('Die aufgenommene Videodatei ist leer.');
    }

    return {
      blob,
      ext: fmt.ext,
      mimeType: fmt.mimeType,
      width: w,
      height: h,
      durationSec: durSec,
    };
  } finally {
    if (rafId) cancelAnimationFrame(rafId);
    if (tailTimerId) clearTimeout(tailTimerId);
    if (signal && abortHandler) {
      signal.removeEventListener('abort', abortHandler);
    }

    // MediaRecorder bei Abbruch/Fehler sauber stoppen
    if (recorder && recorder.state !== 'inactive') {
      try { recorder.stop(); } catch {}
    }
    // Alle MediaStream-Tracks freigeben
    if (stream) {
      for (const track of stream.getTracks()) {
        try { track.stop(); } catch {}
      }
    }

    // Ursprünglichen Szenen-, Kamera-, Renderer- & Control-Zustand vollständig wiederherstellen
    renderer.setPixelRatio(savedPixelRatio);
    renderer.setSize(savedSize.x, savedSize.y, false);
    if (composer && typeof composer.setSize === 'function') {
      composer.setSize(savedSize.x, savedSize.y);
    }
    camera.aspect = savedAspect;
    camera.updateProjectionMatrix();
    camera.position.copy(savedPos);
    camera.quaternion.copy(savedQuat);
    controls.target.copy(savedTarget);
    controls.autoRotate = savedAutoRotate;
    controls.enabled = savedControlsEnabled;
    if (typeof savedDamping === 'boolean') controls.enableDamping = savedDamping;
    if (hasOutline) outline.selectedObjects = savedOutlineObjects;
    if (hasGrid) grid.visible = savedGridVisible;

    controls.update();
    try {
      if (composer && typeof composer.render === 'function') composer.render();
      else renderer.render(scene, camera);
    } catch {}
  }
}
