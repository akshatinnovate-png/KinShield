import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* A phone drawn in real time: cream body, orange rim, glass screen showing a held payment. */
function rr(w, h, r) { const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; }
const slab = (w, h, r, d, b, mat) => { const m = new T.Mesh(new T.ExtrudeGeometry(rr(w - b * 2, h - b * 2, r - b), { depth: d - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 10, curveSegments: 40 }), mat); m.geometry.translate(0, 0, b); m.castShadow = m.receiveShadow = true; return m; };

function screen(c) { const g = c.getContext('2d'), W = c.width, H = c.height, k = W / 1000; g.setTransform(k, 0, 0, k, 0, 0); const h = H / k;
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#1b1a1a'); bg.addColorStop(1, '#090909'); g.fillStyle = bg; g.fillRect(0, 0, 1000, h);
  const t = (s, x, y, z, w, col, al = 'left') => { g.font = `${w} ${z}px "KS Inter", Inter, sans-serif`; g.fillStyle = col; g.textAlign = al; g.letterSpacing = z > 60 ? `${-z * .045}px` : '0px'; g.fillText(s, x, y); };
  t('10:12', 80, 92, 38, 600, '#fff'); t('KinShield', 920, 92, 38, 600, '#fff', 'right');
  g.fillStyle = '#ff6a13'; g.beginPath(); g.roundRect(80, 165, 272, 74, 37); g.fill(); t('ON HOLD', 216, 216, 38, 700, '#fff', 'center');
  t('₹4,999', 74, 420, 188, 700, '#fff'); t('to booknest-pay@okaxis', 80, 490, 42, 450, '#a9a4a0');
  const rows = [['Item', 'Asha’s idea', '#8ee0b4'], ['Amount', 'Not her idea', '#ff9b63'], ['Payee', 'Not her idea', '#ff9b63']];
  rows.forEach((r, i) => { const y = 575 + i * 92; g.fillStyle = '#2d2a29'; g.fillRect(80, y, 840, 2); t(r[0], 80, y + 60, 42, 450, '#a9a4a0'); t(r[1], 920, y + 60, 42, 600, r[2], 'right'); }); }

export function mount(canvas) {
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  const S = new T.Scene(), pm = new T.PMREMGenerator(R); S.environment = pm.fromScene(new RoomEnvironment(), .035).texture; S.environmentIntensity = .62;
  const cam = new T.PerspectiveCamera(24, 1, .1, 60); cam.position.set(0, 0, 15.6);
  const key = new T.DirectionalLight('#fff3e6', 2.5); key.position.set(-4, 6, 8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = .02; Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); S.add(key);
  const rim = new T.DirectionalLight('#ffb37a', 1.1); rim.position.set(6, -1, 3); S.add(rim);

  const cream = new T.MeshPhysicalMaterial({ color: '#e8d3c4', roughness: .42, clearcoat: .35, clearcoatRoughness: .4 });
  const orange = new T.MeshPhysicalMaterial({ color: '#ff5a04', roughness: .3, clearcoat: .7, clearcoatRoughness: .2 });
  const black = new T.MeshPhysicalMaterial({ color: '#121212', roughness: .28, clearcoat: 1, clearcoatRoughness: .12 });
  const hole = new T.MeshStandardMaterial({ color: '#241c18', roughness: .9 });
  const G = new T.Group(); S.add(G); const P = (m, x, y, z) => { m.position.set(x, y, z); G.add(m); return m; };
  P(slab(3.3, 5.5, .52, .56, .09, orange), 0, 0, -.5); P(slab(3.26, 5.46, .5, .3, .11, cream), 0, 0, -.06);
  P(slab(2.94, 3.42, .4, .1, .035, orange), 0, .82, .17); P(slab(2.84, 3.32, .36, .1, .03, black), 0, .82, .195);
  const c = document.createElement('canvas'); c.width = 1600; c.height = 1840; const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = R.capabilities.getMaxAnisotropy();
  const geo = new T.ShapeGeometry(rr(2.56, 2.944, .2), 24), uv = geo.attributes.uv, p = geo.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2.56 + .5, p.getY(i) / 2.944 + .5);
  P(new T.Mesh(geo, new T.MeshBasicMaterial({ map: tex, toneMapped: false })), 0, .82, .299);
  const glare = new T.Mesh(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;void main(){float d=u.x*.75+u.y;float a=smoothstep(1.2,1.205,d)*(.05+.16*(u.x*.5+u.y*.5));gl_FragColor=vec4(1.,.97,.94,a);}' })); P(glare, 0, .82, .301);
  // two round keys: refuse and approve
  const key3 = (x, y, icon) => { const well = new T.Mesh(new T.CylinderGeometry(.375, .375, .03, 72), hole); well.rotation.x = Math.PI / 2; P(well, x, y, .235);
    const pts = [[0, 0], [.33, 0], [.33, .1]]; for (let a = 0; a <= 12; a++) { const q = a / 12 * Math.PI / 2; pts.push([.27 + .06 * Math.cos(q), .1 + .06 * Math.sin(q)]); } pts.push([0, .148]);
    const b = new T.Mesh(new T.LatheGeometry(pts.map(v => new T.Vector2(...v)), 80), orange); b.rotation.x = Math.PI / 2; b.castShadow = true; P(b, x, y, .24);
    const bar = (w, dx, dy, rot) => { const m = slab(w, .05, .024, .03, .01, cream); m.rotation.z = rot; P(m, x + dx, y + dy, .385); };
    if (icon === 'x') { bar(.24, 0, 0, Math.PI / 4); bar(.24, 0, 0, -Math.PI / 4); } else { bar(.12, -.075, -.035, -Math.PI / 4); bar(.24, .045, .01, Math.PI / 4); } };
  key3(-.92, -1.58, 'x'); key3(-.02, -1.58, 'ok');
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { if (i + (5 - j) < 1) continue; const d = new T.Mesh(new T.CylinderGeometry(.032, .032, .02, 20), hole); d.rotation.x = Math.PI / 2; P(d, .74 + i * .118, -1.3 - j * .118, .236); }
  for (let i = 0; i < 3; i++) P(slab(.34, .07, .034, .04, .012, orange), -1.12, -2.18 - i * .13, .22);
  P(slab(.36, .13, .06, .1, .03, black), -.3, -2.32, .2).rotation.z = .5; P(slab(.36, .13, .06, .1, .03, black), .14, -2.32, .2).rotation.z = .5;
  const side = slab(.62, .16, .07, .1, .03, cream); side.rotation.set(0, Math.PI / 2, 0); side.rotation.order = 'YXZ'; side.rotateZ(Math.PI / 2); P(side, 1.6, 1.1, -.22);

  let tx = 0, ty = 0, x = 0, y = 0, on = true, raf = 0;
  const size = () => { const r = canvas.getBoundingClientRect(); if (!r.width) return; R.setPixelRatio(Math.min(3, Math.max(2, devicePixelRatio || 1))); R.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix(); draw(0); };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function draw(t) { x += (tx - x) * .06; y += (ty - y) * .06; const s = still ? 0 : t / 1000; G.rotation.set(-.2 + y * .22 + Math.sin(s * .7) * .025, -.42 + x * .42 + Math.sin(s * .5) * .05, -.17); G.position.y = Math.sin(s * .9) * .06; R.render(S, cam); }
  const loop = t => { raf = on ? requestAnimationFrame(loop) : 0; draw(t); };
  addEventListener('pointermove', e => { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  new IntersectionObserver(e => { on = e[0].isIntersecting; if (on && !raf) raf = requestAnimationFrame(loop); }).observe(canvas);
  new ResizeObserver(size).observe(canvas); document.fonts.load('700 40px "KS Inter"').then(() => { screen(c); tex.needsUpdate = true; size(); }); raf = requestAnimationFrame(loop);
}
