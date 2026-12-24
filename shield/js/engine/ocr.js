/* LabelLens — image clean-up + OCR (Tesseract.js) + barcode reading */
(function () {
  const LL = window.LL = window.LL || {};

  /* ---------- image pre-processing for tiny print ---------- */
  function srcSize(src) {
    return { w: src.videoWidth || src.naturalWidth || src.width, h: src.videoHeight || src.naturalHeight || src.height };
  }

  // Copy any image/video/canvas into a colour canvas (max 2400px long side)
  LL.snapshot = function (src, maxSide = 2400) {
    const { w, h } = srcSize(src);
    const k = Math.min(1, maxSide / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return c;
  };

  // Grayscale + upscale + auto-contrast + sharpen (+ invert if light text on dark)
  LL.enhance = function (src) {
    const { w, h } = srcSize(src);
    const k = Math.max(1, Math.min(3, 2000 / Math.max(w, h)));
    const W = Math.round(w * k), H = Math.round(h * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, W, H);
    const img = x.getImageData(0, 0, W, H), d = img.data, n = W * H;
    const g = new Uint8ClampedArray(n), hist = new Uint32Array(256);
    for (let i = 0, j = 0; i < n; i++, j += 4) { const v = (d[j] * 0.299 + d[j + 1] * 0.587 + d[j + 2] * 0.114) | 0; g[i] = v; hist[v]++; }
    let lo = 0, hi = 255, acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.01) { lo = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.01) { hi = v; break; } }
    const span = Math.max(30, hi - lo);
    let sum = 0;
    for (let i = 0; i < n; i++) { const v = Math.max(0, Math.min(255, ((g[i] - lo) * 255) / span)); g[i] = v; sum += v; }
    const invert = sum / n < 105;
    // light unsharp (3x3) on the stretched gray
    const o = new Uint8ClampedArray(n);
    for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
      const i = yy * W + xx;
      if (xx === 0 || yy === 0 || xx === W - 1 || yy === H - 1) { o[i] = g[i]; continue; }
      const v = 5 * g[i] - g[i - 1] - g[i + 1] - g[i - W] - g[i + W];
      o[i] = invert ? 255 - v : v;
    }
    for (let i = 0, j = 0; i < n; i++, j += 4) { d[j] = d[j + 1] = d[j + 2] = o[i]; d[j + 3] = 255; }
    x.putImageData(img, 0, 0);
    return c;
  };

  // Otsu black/white (good for embossed / foil strips)
  LL.binarize = function (grayCanvas) {
    const W = grayCanvas.width, H = grayCanvas.height;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(grayCanvas, 0, 0);
    const img = x.getImageData(0, 0, W, H), d = img.data, n = W * H;
    const hist = new Float64Array(256);
    for (let j = 0; j < d.length; j += 4) hist[d[j]]++;
    let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sB = 0, wB = 0, best = 0, th = 127;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue; const wF = n - wB; if (!wF) break;
      sB += t * hist[t]; const mB = sB / wB, mF = (sum - sB) / wF, between = wB * wF * (mB - mF) ** 2;
      if (between > best) { best = between; th = t; }
    }
    for (let j = 0; j < d.length; j += 4) { const v = d[j] > th ? 255 : 0; d[j] = d[j + 1] = d[j + 2] = v; }
    x.putImageData(img, 0, 0);
    return c;
  };

  /* grain averages out when a picture is blurred a little and halved */
  LL.smooth = function (src) {
    const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight, k = Math.min(1, 700 / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.filter = 'grayscale(1) blur(1px) contrast(1.6)'; x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  };

  /* ---------- helpers: every tool comes from this app's own folder, so nothing is fetched from anyone else ---------- */
  const scripts = {};
  LL.script = src => scripts[src] || (scripts[src] = new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok;
    s.onerror = () => { delete scripts[src]; s.remove(); bad(new Error('could not load ' + src)); };
    document.head.appendChild(s);
  }));

  /* ---------- Tesseract worker ---------- */
  const HOME = new URL('vendor/tesseract/', document.baseURI).href;
  const SIMD = (() => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } })();
  const CORE = `tesseract-core-${SIMD ? 'simd-' : ''}lstm`; // older phones get the plain version
  const OCR = LL.ocr = { worker: null, langs: 'eng+hin', _p: null, onProgress: null, status: 'idle',
    files: ['tesseract.min.js', 'worker.min.js', CORE + '.js', CORE + '.wasm', 'eng.traineddata.gz', 'hin.traineddata.gz'].map(f => HOME + f) };
  OCR.init = function () {
    if (OCR._p) return OCR._p;
    OCR.status = 'loading';
    OCR._p = LL.script(HOME + 'tesseract.min.js').then(() => Tesseract.createWorker(OCR.langs, 1, {
      workerPath: HOME + 'worker.min.js', corePath: HOME + CORE + '.js', langPath: HOME, workerBlobURL: false, cacheMethod: 'none', // the service worker keeps the files; one copy is enough
      logger: m => { if (OCR.onProgress) OCR.onProgress(m); }
    })).then(async w => {
      await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
      OCR.worker = w; OCR.status = 'ready'; return w;
    }).catch(e => { OCR._p = null; OCR.status = 'error'; throw e; });
    return OCR._p;
  };
  /* keep the reader (7 MB) on this phone, so photos can be read with no internet */
  const SHELF = 'kinshield-reader-1';
  OCR.saved = async () => { try { const c = await caches.open(SHELF); return (await Promise.all(OCR.files.map(f => c.match(f)))).every(Boolean); } catch (e) { return false; } };
  OCR.save = async function (step) {
    const c = await caches.open(SHELF);
    for (const [i, f] of OCR.files.entries()) { if (!(await c.match(f))) await c.add(f); if (step) step(i + 1, OCR.files.length); }
  };
  OCR.setLangs = async function (langs) {
    if (langs === OCR.langs) return;
    OCR.langs = langs;
    if (OCR.worker) { await OCR.worker.reinitialize(langs, 1); await OCR.worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' }); }
  };
  OCR.CLEAR = 60; // measured: photos a person can read score 90 or more, noise read as letters 12 to 25
  OCR.read = async function (canvas, psm = '3') {
    const w = await OCR.init();
    await w.setParameters({ tessedit_pageseg_mode: String(psm) });
    const { data } = await w.recognize(canvas);
    // an empty page comes back "95% sure": without words there is nothing to be sure of
    return { text: data.text || '', conf: /[\p{L}\p{N}]{2}/u.test(data.text || '') ? data.confidence || 0 : 0 };
  };

  /* Full pipeline: up to two passes, combined text for best recall */
  LL.readLabel = async function (src, { quick = false, mode = 'auto', progress } = {}) {
    const step = (p, label) => progress && progress(p, label);
    step(0.05, 'enhance');
    const gray = LL.enhance(src);
    step(0.15, 'read1');
    const a = await OCR.read(gray, quick ? '11' : '3');
    let text = a.text, conf = a.conf;
    let res = LL.analyze(text, mode);
    if (!quick && conf < OCR.CLEAR) { // grainy or blurred: smooth it, shrink it and try again
      step(0.5, 'read2');
      const c = await OCR.read(LL.smooth(src), '6');
      if (c.conf > conf) { text = c.text; conf = c.conf; res = LL.analyze(text, mode); }
    }
    if (!quick && (conf < 75 || !res.expiry || (res.mode === 'food' && res.food && res.food.flags.length < 2)) && !(a.conf < OCR.CLEAR && conf >= 75)) {
      step(0.7, 'read3');
      const b = await OCR.read(LL.binarize(gray), '11');
      if (b.conf >= OCR.CLEAR || conf < OCR.CLEAR) { text += '\n' + b.text; conf = Math.max(conf, b.conf); res = LL.analyze(text, mode); }
    }
    step(1, 'done');
    res.conf = Math.round(conf);
    return res;
  };
})();
