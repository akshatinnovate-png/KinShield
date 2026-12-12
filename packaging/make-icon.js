// Draws the Rakshak shield icon as PNG files (no image libraries needed).
// usage: node make-icon.js <out.png> <size> [round]
const fs = require('fs'), zlib = require('zlib');
const [, , out, sizeArg] = process.argv;
const N = +sizeArg || 512, SS = 3; // 3x3 supersampling

const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
const CY = [34, 228, 255], VI = [124, 92, 255], PK = [255, 92, 205], BG1 = [8, 12, 36], BG2 = [3, 5, 12];
const plasma = t => (t < 0.55 ? mix(CY, VI, t / 0.55) : mix(VI, PK, (t - 0.55) / 0.45));

// shield outline in a 128 unit box: top point, shoulders, curved bottom
function inShield(x, y, grow) {
  const top = 16 - grow, sh = 30 - grow * 0.4, bot = 108 + grow, half = 36 + grow;
  if (y < top || y > bot) return false;
  let w;
  if (y < sh) w = half * ((y - top) / (sh - top)) * 0.98 + 0.02 * half; // slanted shoulders
  else if (y < 56) w = half;
  else { const t = (y - 56) / (bot - 56); w = half * Math.sqrt(Math.max(0, 1 - t * t)); }
  return Math.abs(x - 64) <= w;
}
function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function shade(u, v) { // u,v in 0..128
  // rounded square background
  const r = 28, qx = Math.max(Math.abs(u - 64) - (64 - r), 0), qy = Math.max(Math.abs(v - 64) - (64 - r), 0);
  if (Math.hypot(qx, qy) > r) return null;
  let c = mix(BG1, BG2, v / 128);
  const glow = Math.max(0, 1 - Math.hypot(u - 64, v - 60) / 60);
  c = mix(c, VI, glow * 0.25);
  const outer = inShield(u, v, 0), inner = inShield(u, v, -5);
  if (outer && !inner) c = plasma((u + v) / 256);          // gradient rim
  else if (inner) c = mix(c, plasma((u + v) / 256), 0.22); // tinted body
  if (distSeg(u, v, 47, 62, 59, 74) < 4.2 || distSeg(u, v, 59, 74, 82, 50) < 4.2) c = [255, 255, 255];
  return c;
}
const raw = Buffer.alloc((N * 4 + 1) * N);
for (let y = 0; y < N; y++) {
  raw[y * (N * 4 + 1)] = 0;
  for (let x = 0; x < N; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = shade(((x + (sx + 0.5) / SS) / N) * 128, ((y + (sy + 0.5) / SS) / N) * 128);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    const o = y * (N * 4 + 1) + 1 + x * 4, n = SS * SS;
    raw[o] = a ? r / a : 0; raw[o + 1] = a ? g / a : 0; raw[o + 2] = a ? b / a : 0; raw[o + 3] = Math.round((a / n) * 255);
  }
}
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = buf => { let c = -1; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6;
fs.writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
console.log('icon', out, N);
