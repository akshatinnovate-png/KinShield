/* LabelLens — demo labels drawn on a canvas (fictional brands, dates relative to today)
   so the full camera → OCR → analysis pipeline can be shown without any real packet. */
(function () {
  const LL = window.LL = window.LL || {};
  const pad = n => String(n).padStart(2, '0');
  const MON3 = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
  const shift = months => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); return d; };
  const mmyyyy = d => pad(d.getMonth() + 1) + '/' + d.getFullYear();
  const monyyyy = d => MON3[d.getMonth()] + '.' + d.getFullYear();
  const ddmmyyyy = d => pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear();

  // remembers every printed line so the demo still works if the OCR engine cannot load (offline)
  function canvas(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; c._lines = [];
    const x = c.getContext('2d'), fill = x.fillText;
    x.fillText = function (s, ...a) { c._lines.push(String(s)); return fill.call(this, s, ...a); };
    return c;
  }
  function wrap(x, text, X, Y, maxW, lh) {
    const words = text.split(' '); let line = '', y = Y;
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (x.measureText(t).width > maxW && line) { x.fillText(line, X, y); line = w; y += lh; } else line = t;
    }
    if (line) x.fillText(line, X, y);
    return y + lh;
  }
  function noise(x, w, h, amt) {
    const img = x.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(img, 0, 0);
  }

  /* ---------- Medicine strip ---------- */
  function strip({ brand, generic, strength, desc, color, mfg, exp, batch, mrp, extra }) {
    const W = 1500, H = 820, c = canvas(W, H), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#eef0f3'); g.addColorStop(0.45, '#d6dae0'); g.addColorStop(0.55, '#f5f6f8'); g.addColorStop(1, '#cfd4db');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    // perforation
    x.strokeStyle = '#b5bcc6'; x.setLineDash([10, 8]); x.lineWidth = 3;
    x.beginPath(); x.moveTo(500, 0); x.lineTo(500, H); x.stroke(); x.setLineDash([]);
    // blisters
    for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) {
      const cx = 140 + k * 220, cy = 150 + r * 250;
      const bg = x.createRadialGradient(cx - 25, cy - 25, 10, cx, cy, 90);
      bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.7, '#c7ccd4'); bg.addColorStop(1, '#9aa2ad');
      x.fillStyle = bg; x.beginPath(); x.ellipse(cx, cy, 85, 85, 0, 0, Math.PI * 2); x.fill();
    }
    // print area
    x.fillStyle = color; x.fillRect(540, 40, 920, 92);
    x.fillStyle = '#ffffff'; x.font = 'bold 62px Arial'; x.fillText(brand, 565, 108);
    x.fillStyle = '#0d1b3e'; x.font = 'bold 40px Arial'; x.fillText(generic + ' ' + strength, 545, 190);
    x.font = '30px Arial';
    let y = wrap(x, desc, 545, 245, 900, 40);
    y = wrap(x, 'Dosage: As directed by the physician.', 545, y + 4, 900, 40);
    y = wrap(x, 'Store below 25°C. Protect from light and moisture. Keep out of reach of children.', 545, y, 900, 40);
    if (extra) { x.fillStyle = '#b00020'; x.font = 'bold 30px Arial'; y = wrap(x, extra, 545, y + 4, 900, 40); x.fillStyle = '#0d1b3e'; }
    x.font = 'bold 36px Arial';
    x.fillText('B.No. ' + batch, 545, y + 30);
    x.fillText('MFG. ' + mfg, 545, y + 82);
    x.fillText('EXP. ' + exp, 980, y + 82);
    x.font = '30px Arial'; x.fillText('M.R.P. Rs. ' + mrp + ' for 10 Tablets (incl. of all taxes)', 545, y + 134);
    x.font = 'italic 26px Arial'; x.fillText('Mfd. by: LabelLens Demo Pharma Ltd. (sample label for testing)', 545, H - 30);
    noise(x, W, H, 14);
    return c;
  }

  /* ---------- Food back panel ---------- */
  function foodPanel({ title, claim, theme, ingredients, rows, per, net, mfd, bb }) {
    const W = 1500, H = 1180, c = canvas(W, H), x = c.getContext('2d');
    x.fillStyle = theme; x.fillRect(0, 0, W, H);
    x.fillStyle = '#ffffff'; x.font = 'bold 64px Arial'; x.fillText(title, 50, 95);
    if (claim) {
      x.fillStyle = '#ffd23f'; x.beginPath(); x.roundRect(50, 120, x.measureText(claim).width * 0.62 + 70, 64, 32); x.fill();
      x.fillStyle = '#3a1d00'; x.font = 'bold 38px Arial'; x.fillText(claim, 80, 165);
    }
    x.fillStyle = '#fffdf8'; x.beginPath(); x.roundRect(40, 210, W - 80, H - 250, 22); x.fill();
    x.fillStyle = '#1a1a1a';
    x.font = 'bold 34px Arial'; x.fillText('INGREDIENTS:', 75, 270);
    x.font = '31px Arial';
    let y = wrap(x, ingredients, 75, 316, W - 160, 42);
    y += 18;
    x.font = 'bold 34px Arial'; x.fillText('NUTRITION INFORMATION (Approx.) PER 100 ' + per, 75, y + 8);
    y += 30;
    x.lineWidth = 2; x.strokeStyle = '#333';
    x.font = '32px Arial';
    rows.forEach(([k, v]) => {
      y += 48; x.fillText(k, 95, y); x.fillText(v, 760, y);
      x.beginPath(); x.moveTo(75, y + 14); x.lineTo(1100, y + 14); x.stroke();
    });
    y += 70;
    x.font = 'bold 32px Arial';
    x.fillText('NET QUANTITY: ' + net, 75, y);
    x.fillText('MFD: ' + mfd, 700, y);
    x.font = '30px Arial';
    x.fillText(bb, 75, y + 50);
    x.font = 'italic 24px Arial'; x.fillText('FSSAI Lic. No. 10000000000000 · LabelLens demo label (fictional product)', 75, H - 62);
    noise(x, W, H, 10);
    return c;
  }

  LL.SAMPLES = {
    medExp: () => strip({ brand: 'LENSPYRA-650', generic: 'Paracetamol Tablets I.P.', strength: '650 mg', color: '#c62828',
      desc: 'Each uncoated tablet contains: Paracetamol I.P. 650 mg. Excipients q.s.', batch: 'PY24K118',
      mfg: mmyyyy(shift(-26)), exp: mmyyyy(shift(-2)), mrp: '30.91' }),
    medSoon: () => strip({ brand: 'LENSMET-500', generic: 'Metformin Hydrochloride Tablets I.P.', strength: '500 mg', color: '#1565c0',
      desc: 'Each film coated tablet contains: Metformin Hydrochloride I.P. 500 mg.', batch: 'MT25A042',
      mfg: monyyyy(shift(-22)), exp: monyyyy(shift(1)), mrp: '42.50', extra: 'SCHEDULE H PRESCRIPTION DRUG - CAUTION: Not to be sold by retail without the prescription of a Registered Medical Practitioner.' }),
    medOk: () => strip({ brand: 'LENSCET-10', generic: 'Cetirizine Hydrochloride Tablets I.P.', strength: '10 mg', color: '#2e7d32',
      desc: 'Each film coated tablet contains: Cetirizine Hydrochloride I.P. 10 mg. May cause drowsiness. Do not drive.', batch: 'CZ26B907',
      mfg: mmyyyy(shift(-3)), exp: mmyyyy(shift(21)), mrp: '18.00' }),
    biscuit: () => foodPanel({ title: 'Lensy Bites Choco Cream', claim: 'Multigrain goodness!', theme: '#5d2e17',
      ingredients: 'Refined Wheat Flour (Maida), Sugar, Palm Oil, Invert Sugar Syrup, Cocoa Solids (4%), Multigrain Flour (3%), Liquid Glucose, Emulsifiers (INS 322, 471), Raising Agents (INS 503(ii), 500(ii)), Iodised Salt, Artificial Flavouring Substances (Vanilla), Colour (INS 150d).',
      per: 'g', rows: [['Energy', '486 kcal'], ['Protein', '5.8 g'], ['Carbohydrate', '68.9 g'], ['Total Sugars', '32.5 g'], ['Added Sugars', '30.1 g'], ['Total Fat', '20.6 g'], ['Saturated Fat', '10.2 g'], ['Trans Fat', '0.1 g'], ['Sodium', '310 mg']],
      net: '120 g', mfd: ddmmyyyy(shift(-2)), bb: 'BEST BEFORE 6 MONTHS FROM MANUFACTURE' }),
    drink: () => foodPanel({ title: 'FizzLens Orange', claim: 'Made with real fruit flavour', theme: '#e8590c',
      ingredients: 'Carbonated Water, Sugar, High Fructose Corn Syrup, Acidity Regulator (INS 330), Preservative (INS 211), Stabilizer (INS 414), Added Flavours (Nature Identical Flavouring Substances), Synthetic Food Colours (INS 110, INS 102), Caffeine.',
      per: 'ml', rows: [['Energy', '48 kcal'], ['Protein', '0 g'], ['Carbohydrate', '12.0 g'], ['Total Sugars', '12.0 g'], ['Total Fat', '0 g'], ['Sodium', '18 mg']],
      net: '600 ml', mfd: ddmmyyyy(shift(-1)), bb: 'BEST BEFORE 9 MONTHS FROM MANUFACTURE' }),
    makhana: () => foodPanel({ title: 'Lensy Roasted Makhana', claim: 'Roasted, not fried', theme: '#2b8a3e',
      ingredients: 'Makhana (Fox Nut) (92%), Rice Bran Oil, Rock Salt, Black Pepper, Dried Herbs.',
      per: 'g', rows: [['Energy', '378 kcal'], ['Protein', '9.7 g'], ['Carbohydrate', '72.4 g'], ['Total Sugars', '0.4 g'], ['Total Fat', '4.6 g'], ['Saturated Fat', '0.9 g'], ['Trans Fat', '0 g'], ['Dietary Fibre', '14.5 g'], ['Sodium', '290 mg']],
      net: '80 g', mfd: ddmmyyyy(shift(-1)), bb: 'BEST BEFORE 6 MONTHS FROM MANUFACTURE' })
  };
})();
