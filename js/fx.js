/* Rakshak — graphics, motion and sound engine.
   • WebGL aurora background whose colours follow the threat level (calm → careful → danger → safe)
   • particle constellation + bursts + shockwaves on a 2D canvas
   • 3D tilt, spotlight, magnetic buttons, text scramble, number counters
   • synthesized sound effects (Web Audio, no audio files)
   Everything degrades gracefully: "lite" mode or prefers-reduced-motion turns heavy effects off. */
(function () {
  const FX = window.FX = {};
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  FX.lite = reduce || localStorage.getItem('rk.lite') === '1';
  const DARK = {
    calm:    { c1: [0.13, 0.89, 1.0], c2: [0.49, 0.36, 1.0], c3: [0.95, 0.40, 1.0] },
    careful: { c1: [1.0, 0.70, 0.23], c2: [1.0, 0.45, 0.20], c3: [1.0, 0.85, 0.40] },
    danger:  { c1: [1.0, 0.18, 0.39], c2: [0.75, 0.05, 0.25], c3: [1.0, 0.42, 0.20] },
    safe:    { c1: [0.18, 1.0, 0.70], c2: [0.13, 0.75, 1.0], c3: [0.55, 1.0, 0.85] }
  };
  const LIGHT = {
    calm:    { c1: [0.42, 0.45, 1.0], c2: [1.0, 0.72, 0.50], c3: [0.45, 0.90, 0.85] },
    careful: { c1: [1.0, 0.78, 0.35], c2: [1.0, 0.60, 0.35], c3: [1.0, 0.88, 0.55] },
    danger:  { c1: [1.0, 0.35, 0.45], c2: [1.0, 0.50, 0.40], c3: [1.0, 0.62, 0.55] },
    safe:    { c1: [0.35, 0.88, 0.65], c2: [0.45, 0.80, 1.0], c3: [0.60, 0.95, 0.80] }
  };
  FX.light = !document.documentElement.classList.contains('dark');
  let MOODS = FX.light ? LIGHT : DARK;
  const cur = { c1: [...MOODS.calm.c1], c2: [...MOODS.calm.c2], c3: [...MOODS.calm.c3] };
  let target = MOODS.calm, pulse = 0, mood = 'calm';
  const mouse = { x: innerWidth / 2, y: innerHeight / 2, nx: 0, ny: 0 };
  addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });

  FX.setMood = function (m) {
    if (!MOODS[m]) m = 'calm';
    mood = m; target = MOODS[m];
    document.documentElement.dataset.mood = m;
    if (m !== 'calm') pulse = 1;
  };
  FX.mood = () => mood;
  FX.setTheme = function (light) { FX.light = light; MOODS = light ? LIGHT : DARK; target = MOODS[mood] || MOODS.calm; };

  /* ---------------- WebGL aurora ---------------- */
  const bg = document.getElementById('bg');
  let gl = null, prog = null, U = {};
  const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS = `precision mediump float;
uniform vec2 r;uniform float t;uniform vec2 m;uniform vec3 c1,c2,c3;uniform float pu;uniform float lt;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
void main(){
 vec2 uv=gl_FragCoord.xy/r;vec2 p=(gl_FragCoord.xy-.5*r)/r.y;float T=t*.035;
 vec2 q=vec2(fbm(p*1.5+T),fbm(p*1.5-T+3.1));
 vec2 w=vec2(fbm(p*1.9+q*1.9+vec2(T*1.3,-T)),fbm(p*1.9+q*1.9+vec2(-T,T*.7)+5.2));
 float f=fbm(p*1.3+w*1.7);
 float md=length(p-m);
 if(lt>.5){
  vec3 L=vec3(.969,.961,.945);vec3 A=mix(L,c1,.55),B=mix(L,c2,.6),C=mix(L,c3,.5);
  vec3 cl=L;
  cl=mix(cl,A,smoothstep(.32,.92,f)*.62*(.35+.65*uv.y));
  cl=mix(cl,B,smoothstep(.42,1.,w.x)*.5*(1.-uv.y*.45));
  cl=mix(cl,C,smoothstep(.5,1.,q.y)*.42);
  cl+=(A-L)*.22/(md*md*4.+.7);
  cl=mix(cl,L,.25*pow(length(uv-.5)*1.3,2.));
  cl+=pu*(c1-L)*.08;
  cl+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.012;
  gl_FragColor=vec4(cl,1.);return;}
 vec3 col=vec3(.010,.016,.040);
 float band=smoothstep(.30,.95,f)*(.35+.65*uv.y);
 col=mix(col,c1*.85,band*.50);
 col=mix(col,c2*.9,smoothstep(.45,1.,w.x)*.42*(.3+uv.y));
 col+=c3*pow(smoothstep(.55,1.,f),3.)*.55;
 col+=c1*.045/(md*md*5.+.35);
 vec2 g=vec2(p.x/(1.25-uv.y*.6),p.y)*16.;vec2 gr=abs(fract(g)-.5);
 float ln=smoothstep(.47,.5,max(gr.x,gr.y));col+=c1*ln*.045*(1.-uv.y)*(1.-uv.y);
 col*=1.-.6*pow(length(uv-.5)*1.25,2.);
 col+=pu*c1*.10*(1.-length(uv-.5));
 col+=(h(gl_FragCoord.xy+fract(t)*91.)-.5)*.025;
 gl_FragColor=vec4(col,1.);}`;
  function initGL() {
    try {
      gl = bg.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!gl) return false;
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog); gl.useProgram(prog);
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      ['r', 't', 'm', 'c1', 'c2', 'c3', 'pu', 'lt'].forEach(k => (U[k] = gl.getUniformLocation(prog, k)));
      return true;
    } catch (e) { console.warn('WebGL off:', e.message); gl = null; return false; }
  }
  let glScale = 0.5;
  function sizeGL() {
    if (!gl) return;
    bg.width = Math.round(innerWidth * glScale); bg.height = Math.round(innerHeight * glScale);
    gl.viewport(0, 0, bg.width, bg.height);
  }

  /* ---------------- 2D particles ---------------- */
  const cv = document.getElementById('fx');
  const cx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, dots = [], bursts = [], rings = [];
  function sizeFX() {
    DPR = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR; cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const n = FX.lite ? 0 : Math.round(Math.min(90, (W * H) / 16000));
    dots = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 0.18, vy: -0.05 - Math.random() * 0.22, r: Math.random() * 1.6 + 0.3, a: Math.random() * 0.5 + 0.2 }));
  }
  const rgb = c => `${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)}`;

  FX.burst = function (x, y, colors, n = 70, power = 1) {
    if (FX.lite) return;
    colors = [].concat(colors || ['#22e4ff', '#7c5cff', '#ff5ccd']);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (2 + Math.random() * 7) * power;
      bursts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2 * power, life: 1, decay: 0.008 + Math.random() * 0.014, size: 2 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: colors[i % colors.length], shape: Math.random() < 0.5 ? 0 : 1 });
    }
  };
  FX.shock = function (x, y, color = '#22e4ff', max = 420) {
    if (FX.lite) return;
    rings.push({ x, y, r: 10, max, c: color, life: 1 });
  };
  FX.centerOf = el => { const b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };

  /* ---------------- main loop ---------------- */
  let t0 = performance.now(), running = true;
  function frame(now) {
    if (!running) return;
    const t = (now - t0) / 1000;
    for (const k of ['c1', 'c2', 'c3']) for (let i = 0; i < 3; i++) cur[k][i] += (target[k][i] - cur[k][i]) * 0.035;
    pulse *= 0.965;
    mouse.nx += ((mouse.x - W / 2) / H - mouse.nx) * 0.05;
    mouse.ny += ((H / 2 - mouse.y) / H - mouse.ny) * 0.05;
    if (gl) {
      gl.uniform2f(U.r, bg.width, bg.height); gl.uniform1f(U.t, t); gl.uniform2f(U.m, mouse.nx, mouse.ny);
      gl.uniform3fv(U.c1, cur.c1); gl.uniform3fv(U.c2, cur.c2); gl.uniform3fv(U.c3, cur.c3); gl.uniform1f(U.pu, pulse); gl.uniform1f(U.lt, FX.light ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    cx.clearRect(0, 0, W, H);
    const col = rgb(FX.light ? cur.c1.map(v => v * 0.5) : cur.c1), aK = FX.light ? 0.45 : 1;
    // constellation
    for (const d of dots) {
      d.x += d.vx; d.y += d.vy;
      const dx = mouse.x - d.x, dy = mouse.y - d.y, dist = Math.hypot(dx, dy);
      if (dist < 160) { d.x -= dx / dist * 0.4; d.y -= dy / dist * 0.4; }
      if (d.y < -10) { d.y = H + 10; d.x = Math.random() * W; }
      if (d.x < -10) d.x = W + 10; if (d.x > W + 10) d.x = -10;
      cx.fillStyle = `rgba(${col},${d.a * aK})`;
      cx.beginPath(); cx.arc(d.x, d.y, d.r, 0, 6.283); cx.fill();
    }
    cx.lineWidth = 0.6;
    for (let i = 0; i < dots.length; i++) {
      const a = dots[i];
      for (let j = i + 1; j < dots.length; j++) {
        const b = dots[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < 11000) { cx.strokeStyle = `rgba(${col},${0.16 * aK * (1 - d2 / 11000)})`; cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke(); }
      }
      const mx = a.x - mouse.x, my = a.y - mouse.y, m2 = mx * mx + my * my;
      if (m2 < 30000) { cx.strokeStyle = `rgba(${col},${0.35 * aK * (1 - m2 / 30000)})`; cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(mouse.x, mouse.y); cx.stroke(); }
    }
    // shock rings
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.r += (r.max - r.r) * 0.06 + 2; r.life -= 0.018;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      cx.strokeStyle = r.c; cx.globalAlpha = r.life; cx.lineWidth = 3 * r.life + 0.5;
      cx.shadowColor = r.c; cx.shadowBlur = 24;
      cx.beginPath(); cx.arc(r.x, r.y, r.r, 0, 6.283); cx.stroke();
      cx.beginPath(); cx.arc(r.x, r.y, r.r * 0.72, 0, 6.283); cx.globalAlpha = r.life * 0.4; cx.stroke();
      cx.shadowBlur = 0; cx.globalAlpha = 1;
    }
    // bursts
    for (let i = bursts.length - 1; i >= 0; i--) {
      const p = bursts[i];
      p.vy += 0.12; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0 || p.y > H + 40) { bursts.splice(i, 1); continue; }
      cx.save(); cx.globalAlpha = Math.min(1, p.life * 1.5); cx.translate(p.x, p.y); cx.rotate(p.rot);
      cx.fillStyle = p.c; cx.shadowColor = p.c; cx.shadowBlur = 10;
      if (p.shape) cx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else { cx.beginPath(); cx.arc(0, 0, p.size / 2, 0, 6.283); cx.fill(); }
      cx.restore();
    }
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) running = false;
    else if (!running) { running = true; requestAnimationFrame(frame); }
  });

  FX.start = function () {
    if (!FX.lite && initGL()) { sizeGL(); document.documentElement.classList.add('gl'); }
    sizeFX();
    addEventListener('resize', () => { sizeGL(); sizeFX(); });
    requestAnimationFrame(frame);
    bindInteractions();
  };
  FX.setLite = function (on) {
    FX.lite = on; localStorage.setItem('rk.lite', on ? '1' : '0');
    document.documentElement.classList.toggle('lite', on);
    if (on) { gl = null; document.documentElement.classList.remove('gl'); bg.getContext('webgl') && bg.getContext('webgl').clear(16384); }
    else if (!gl && initGL()) { sizeGL(); document.documentElement.classList.add('gl'); }
    sizeFX();
  };
  document.documentElement.classList.toggle('lite', FX.lite);

  /* ---------------- interactions ---------------- */
  function bindInteractions() {
    document.addEventListener('pointermove', e => {
      const el = e.target.closest && e.target.closest('[data-tilt],[data-spot]');
      if (el) {
        const b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
        el.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        if (el.hasAttribute('data-tilt') && !FX.lite) el.style.transform = `perspective(900px) rotateX(${((0.5 - y) * 9).toFixed(2)}deg) rotateY(${((x - 0.5) * 11).toFixed(2)}deg) translateZ(0)`;
      }
      const mg = e.target.closest && e.target.closest('[data-magnet]');
      if (mg && !FX.lite) {
        const b = mg.getBoundingClientRect();
        mg.style.transform = `translate(${((e.clientX - b.left - b.width / 2) * 0.22).toFixed(1)}px,${((e.clientY - b.top - b.height / 2) * 0.3).toFixed(1)}px)`;
      }
    }, { passive: true });
    document.addEventListener('pointerout', e => {
      const el = e.target.closest && e.target.closest('[data-tilt],[data-magnet]');
      if (el && !el.contains(e.relatedTarget)) el.style.transform = '';
    });
    // ripple on every button press
    document.addEventListener('pointerdown', e => {
      const b = e.target.closest && e.target.closest('.btn,.chip,.tile,.nav-btn');
      if (!b) return;
      const r = b.getBoundingClientRect(), s = document.createElement('span');
      s.className = 'ripple'; s.style.left = (e.clientX - r.left) + 'px'; s.style.top = (e.clientY - r.top) + 'px';
      b.appendChild(s); setTimeout(() => s.remove(), 700);
      FX.sfx('tick');
    });
  }

  /* text scramble ("decoding") */
  const GLYPHS = '!<>-_\\/[]{}—=+*^?#01ABCDEF▓▒░';
  FX.scramble = function (el, text, dur = 700) {
    if (!el) return;
    if (FX.lite) { el.textContent = text; return; }
    const start = performance.now(), from = el.textContent;
    const len = Math.max(from.length, text.length);
    cancelAnimationFrame(el._scr);
    const step = now => {
      const p = Math.min(1, (now - start) / dur);
      let out = '';
      for (let i = 0; i < len; i++) {
        const lim = i / len;
        if (p >= lim + 0.25 || text[i] === ' ') out += text[i] || '';
        else if (p >= lim) out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
        else out += from[i] || '';
      }
      el.textContent = out;
      if (p < 1) el._scr = requestAnimationFrame(step); else el.textContent = text;
    };
    el._scr = requestAnimationFrame(step);
  };
  /* number counter */
  FX.count = function (el, to, dur = 1100, fmt = v => Math.round(v).toLocaleString('en-IN')) {
    if (!el) return;
    const from = parseFloat(el.dataset.v || '0') || 0; el.dataset.v = to;
    if (FX.lite) { el.textContent = fmt(to); return; }
    const start = performance.now();
    const step = now => {
      const p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  FX.shake = function (el = document.body, strength = 1) {
    if (FX.lite) return;
    el.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-8 * strength}px,${4 * strength}px)` }, { transform: `translate(${7 * strength}px,${-5 * strength}px)` }, { transform: `translate(${-5 * strength}px,${-3 * strength}px)` }, { transform: `translate(${4 * strength}px,${4 * strength}px)` }, { transform: 'translate(0,0)' }], { duration: 480, easing: 'cubic-bezier(.36,.07,.19,.97)' });
  };
  FX.reveal = function (root) {
    const els = (root || document).querySelectorAll('[data-reveal]');
    els.forEach((el, i) => { el.style.animationDelay = (i * 70) + 'ms'; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); });
  };

  /* ---------------- sound (Web Audio synth) ---------------- */
  let ac = null, master = null;
  FX.muted = localStorage.getItem('rk.mute') === '1';
  function audio() {
    if (!ac) {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
      ac = new A(); master = ac.createGain(); master.gain.value = 0.35; master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(freq, dur, type = 'sine', vol = 0.3, when = 0, slideTo = null) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol = 0.2, f1 = 400, f2 = 4000, when = 0) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + when, len = Math.ceil(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(); s.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
  }
  FX.sfx = function (name) {
    if (FX.muted) return;
    try {
      switch (name) {
        case 'tick': tone(1400, 0.035, 'sine', 0.06); break;
        case 'pop': tone(520, 0.09, 'triangle', 0.18, 0, 980); break;
        case 'whoosh': noise(0.35, 0.12, 300, 3000); break;
        case 'scan': tone(180, 0.7, 'sawtooth', 0.04, 0, 1400); noise(0.7, 0.05, 800, 6000); break;
        case 'type': tone(2200 + Math.random() * 600, 0.015, 'square', 0.015); break;
        case 'safe': [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.5, 'sine', 0.22, i * 0.09)); tone(2093, 0.8, 'sine', 0.05, 0.36); break;
        case 'careful': tone(660, 0.22, 'triangle', 0.25); tone(523, 0.32, 'triangle', 0.25, 0.2); break;
        case 'danger':
          for (let i = 0; i < 6; i++) tone(i % 2 ? 660 : 880, 0.2, 'square', 0.12, i * 0.21);
          tone(60, 1.2, 'sawtooth', 0.25, 0, 40); noise(0.5, 0.15, 2000, 200); break;
        case 'boot': tone(110, 1.4, 'sawtooth', 0.08, 0, 440); [440, 554.37, 659.25, 880].forEach((f, i) => tone(f, 0.6, 'sine', 0.12, 0.5 + i * 0.08)); noise(1.0, 0.06, 200, 5000); break;
        case 'flag': tone(990, 0.08, 'square', 0.08); tone(740, 0.12, 'square', 0.08, 0.08); break;
      }
    } catch (e) { /* audio blocked */ }
  };
  FX.setMuted = function (m) { FX.muted = m; localStorage.setItem('rk.mute', m ? '1' : '0'); };
  FX.audioCtx = () => audio();
})();
