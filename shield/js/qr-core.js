/* Draws QR codes (ISO/IEC 18004), so that a bulletin can hang on a wall. Bytes only, error correction level L, versions 1 to 40.
   qr(text) gives rows of true and false. Checked in tests/bulletin.test.cjs by reading the codes back with jsQR. The Python library qrcode draws every size the same way. */
(function (root) {
  'use strict';
  const EC = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
  const BLOCKS = [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25];
  const raw = v => { let r = (16 * v + 128) * v + 64; if (v > 1) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v > 6) r -= 36; } return r >> 3; }, room = v => raw(v) - EC[v - 1] * BLOCKS[v - 1];
  const mul = (a, b) => { let r = 0; for (let i = 7; i >= 0; i--) { r = r << 1 ^ (r >> 7) * 0x11d; r ^= (b >> i & 1) * a; } return r; };
  function check(data, n) { // the Reed-Solomon remainder
    const div = Array(n).fill(0); div[n - 1] = 1; let x = 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { div[j] = mul(div[j], x); if (j + 1 < n) div[j] ^= div[j + 1]; } x = mul(x, 2); }
    const r = Array(n).fill(0); for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r;
  }
  const RULE = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  function qr(text) {
    const bytes = [...new TextEncoder().encode(text)]; let v = 1; while (v <= 40 && room(v) * 8 < 4 + (v < 10 ? 8 : 16) + bytes.length * 8) v++; if (v === 23) v++; if (v > 40) return null; // jsQR, which our own app falls back on, cannot read size 23
    let bits = ''; const put = (n, len) => { bits += n.toString(2).padStart(len, '0'); }; put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8); bits += '0'.repeat(Math.min(4, room(v) * 8 - bits.length)); while (bits.length % 8) bits += '0'; for (let i = 0; bits.length < room(v) * 8; i++) put(i % 2 ? 17 : 236, 8);
    const data = bits.match(/.{8}/g).map(b => parseInt(b, 2)), nb = BLOCKS[v - 1], ec = EC[v - 1], short = Math.floor(raw(v) / nb) - ec, long = raw(v) % nb, parts = []; let k = 0;
    for (let i = 0; i < nb; i++) { const d = data.slice(k, k += short + (i >= nb - long ? 1 : 0)); parts.push([d, check(d, ec)]); }
    const out = []; for (let i = 0; i <= short; i++) for (const p of parts) if (i < p[0].length) out.push(p[0][i]); for (let i = 0; i < ec; i++) for (const p of parts) out.push(p[1][i]);
    const size = v * 4 + 17, m = Array.from({ length: size }, () => Array(size).fill(false)), fixed = m.map(r => r.map(() => false)), set = (x, y, on) => { if (x >= 0 && y >= 0 && x < size && y < size) { m[y][x] = !!on; fixed[y][x] = true; } };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
    const n = v === 1 ? 0 : Math.floor(v / 7) + 2, step = n && Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2, pos = n ? [6, ...Array.from({ length: n - 1 }, (_, i) => size - 7 - (n - 2 - i) * step)] : [];
    pos.forEach((cx, i) => pos.forEach((cy, j) => { if ((!i && !j) || (!i && j === n - 1) || (i === n - 1 && !j)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
    const format = mask => { const d = 1 << 3 | mask; let r = d; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; const b = (d << 10 | r) ^ 0x5412, on = i => b >> i & 1; for (let i = 0; i < 6; i++) set(8, i, on(i)); set(8, 7, on(6)); set(8, 8, on(7)); set(7, 8, on(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, on(i)); for (let i = 0; i < 8; i++) set(size - 1 - i, 8, on(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, on(i)); set(8, size - 8, 1); };
    format(0); if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1f25; const b = v << 12 | r; for (let i = 0; i < 18; i++) { const a = size - 11 + i % 3, c = Math.floor(i / 3); set(a, c, b >> i & 1); set(c, a, b >> i & 1); } }
    let i = 0; for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let s = 0; s < size; s++) for (let j = 0; j < 2; j++) { const x = right - j, y = (right + 1 & 2) === 0 ? size - 1 - s : s; if (!fixed[y][x] && i < out.length * 8) { m[y][x] = !!(out[i >> 3] >> 7 - (i & 7) & 1); i++; } } }
    const flip = r => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && !RULE[r](x, y)) m[y][x] = !m[y][x]; };
    const cost = () => { let c = 0, dark = 0; for (const t of [0, 1]) for (let y = 0; y < size; y++) { let run = 0, was = null, s = ''; for (let x = 0; x < size; x++) { const b = t ? m[x][y] : m[y][x]; s += b ? 1 : 0; if (b === was) { run++; if (run === 5) c += 3; else if (run > 5) c++; } else { was = b; run = 1; } if (!t) { dark += b; if (x && y && b === m[y][x - 1] && b === m[y - 1][x] && b === m[y - 1][x - 1]) c += 3; } } for (const p of ['00001011101', '10111010000']) for (let q = s.indexOf(p); q >= 0; q = s.indexOf(p, q + 1)) c += 40; } return c + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10; };
    let best = 0, low = Infinity; for (let r = 0; r < 8; r++) { flip(r); format(r); const c = cost(); if (c < low) { low = c; best = r; } flip(r); } flip(best); format(best); return m;
  }
  /** As one SVG path, sharp at any size. */
  qr.svg = (text, label = 'QR code') => { const m = qr(text); if (!m) return ''; const n = m.length + 8; let d = ''; m.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x]) { let w = 1; while (r[x + w]) w++; d += `M${x + 4} ${y + 4}h${w}v1h-${w}z`; x += w; } }); return `<svg viewBox="0 0 ${n} ${n}" role="img" aria-label="${label}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${d}"/></svg>`; };
  if (typeof module !== 'undefined' && module.exports) module.exports = qr; else (root.RK = root.RK || {}).qr = qr;
})(typeof window !== 'undefined' ? window : globalThis);
