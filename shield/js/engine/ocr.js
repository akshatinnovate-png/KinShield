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

  /* ---------- Tesseract worker ---------- */
  const OCR = LL.ocr = { worker: null, langs: 'eng', _p: null, onProgress: null, status: 'idle' };
  OCR.init = function () {
    if (OCR._p) return OCR._p;
    if (!window.Tesseract) return Promise.reject(new Error('OCR library not loaded (check internet)'));
    OCR.status = 'loading';
    OCR._p = Tesseract.createWorker(OCR.langs, 1, {
      logger: m => { if (OCR.onProgress) OCR.onProgress(m); }
    }).then(async w => {
      await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
      OCR.worker = w; OCR.status = 'ready'; return w;
    }).catch(e => { OCR._p = null; OCR.status = 'error'; throw e; });
    return OCR._p;
  };
  OCR.setLangs = async function (langs) {
    if (langs === OCR.langs) return;
    OCR.langs = langs;
    if (OCR.worker) { await OCR.worker.reinitialize(langs, 1); await OCR.worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' }); }
  };
  OCR.read = async function (canvas, psm = '3') {
    const w = await OCR.init();
    await w.setParameters({ tessedit_pageseg_mode: String(psm) });
    const { data } = await w.recognize(canvas);
    return { text: data.text || '', conf: data.confidence || 0 };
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
    const needMore = !quick && (conf < 75 || !res.expiry || (res.mode === 'food' && res.food && res.food.flags.length < 2));
    if (needMore) {
      step(0.6, 'read2');
      const bw = LL.binarize(gray);
      const b = await OCR.read(bw, '11');
      text = a.text + '\n' + b.text;
      conf = Math.max(a.conf, b.conf);
      res = LL.analyze(text, mode);
    }
    step(1, 'done');
    res.conf = Math.round(conf);
    return res;
  };

  /* ---------- Barcode (EAN/UPC) ---------- */
  let zxingP = null;
  function loadZXing() {
    if (window.ZXing) return Promise.resolve(window.ZXing);
    if (zxingP) return zxingP;
    zxingP = new Promise((ok, bad) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
      s.onload = () => ok(window.ZXing); s.onerror = () => { zxingP = null; bad(new Error('zxing')); };
      document.head.appendChild(s);
    });
    return zxingP;
  }
  LL.findBarcode = async function (canvas) {
    try {
      if ('BarcodeDetector' in window) {
        const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        const r = await det.detect(canvas);
        if (r && r.length) return r[0].rawValue;
      }
    } catch (e) { /* fall through */ }
    try {
      const Z = await loadZXing();
      const lum = new Z.HTMLCanvasElementLuminanceSource(canvas);
      const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(lum));
      const hints = new Map();
      hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]);
      hints.set(Z.DecodeHintType.TRY_HARDER, true);
      const reader = new Z.MultiFormatReader(); reader.setHints(hints);
      return reader.decode(bmp).getText();
    } catch (e) { return null; }
  };

  /* Open Food Facts — free public product database */
  LL.lookupBarcode = async function (code) {
    const url = 'https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) +
      '.json?fields=product_name,brands,quantity,ingredients_text,ingredients_text_en,nutriments,nutriscore_grade,nova_group,image_front_small_url';
    const r = await fetch(url);
    if (!r.ok) return null;
    const j = await r.json();
    return j && j.status === 1 ? j.product : null;
  };
})();
