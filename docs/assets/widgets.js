/* Interactive figures. Each widget renders into an element with data-widget="name" (or data-svg="name"). */
(() => {
  'use strict';
  const W = {};
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const fmt = (v, d = 3) => {
    if (!Number.isFinite(v)) return '–';
    const a = Math.abs(v);
    if (a !== 0 && (a < 1e-3 || a >= 1e5)) { const e = Math.floor(Math.log10(a)); return `${(v / 10 ** e).toFixed(2)}×10<sup>${e}</sup>`; }
    return String(+v.toPrecision(d));
  };
  const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; };
  const slider = (id, label, min, max, step, val) => `<label for="${id}">${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}-o"></output>`;

  // ---------------------------------------------------------------- stellar life cycle (static chart)
  W.lifecycle = (root) => {
    root.innerHTML = `<div class="lc">
      <div class="lcn">Nebula <small>(gas &amp; dust)</small></div><div class="arr">gravity collapses</div>
      <div class="lcn">Protostar <small>(T Tauri stage)</small></div><div class="arr">fusion ignites</div>
      <div class="lcn ms"><b>Main sequence</b><small>H → He in core</small></div>
      <div class="split">
        <div><div class="lane-h">Low mass (&lt; 8 M<sub>☉</sub>)</div>
          <div class="lcn warm">Red giant<br><small>H shell burning</small></div><div class="arr">helium ignites*</div>
          <div class="lcn warm">He core burning<br><small>horizontal branch</small></div><div class="arr"></div>
          <div class="lcn warm">Asymptotic giant branch</div><div class="arr"></div>
          <div class="lcn">Planetary nebula<br><small>outer layers lost</small></div><div class="arr"></div>
          <div class="lcn"><b>White dwarf</b><small>C/O core</small></div>
        </div>
        <div><div class="lane-h">High mass (&gt; 8 M<sub>☉</sub>)</div>
          <div class="lcn hot">Red supergiant<br><small>shells up to Fe</small></div><div class="arr">iron core</div>
          <div class="lcn hot"><b>Type II supernova</b><small>core collapse</small></div><div class="arr"></div>
          <div class="end"><div class="lcn"><b>Neutron star</b><small>core &lt; ~3 M<sub>☉</sub></small></div><div class="lcn dark"><b>Black hole</b><small>core &gt; ~3 M<sub>☉</sub></small></div></div>
        </div>
      </div>
    </div>`;
  };

  // ---------------------------------------------------------------- drawing helpers
  // Plot frame: maps data coordinates to an SVG viewBox.
  function frame(w, h, pad, xr, yr) {
    const [l, r, t, b] = pad;
    const sx = (x) => l + ((x - xr[0]) / (xr[1] - xr[0])) * (w - l - r);
    const sy = (y) => h - b - ((y - yr[0]) / (yr[1] - yr[0])) * (h - t - b);
    const path = (fn, x0 = xr[0], x1 = xr[1], n = 160) => {
      let d = '';
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; const y = fn(x); if (!Number.isFinite(y)) continue; d += `${d ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(Math.max(yr[0] - 1e9, y)).toFixed(1)}`; }
      return d;
    };
    const axes = (xl, yl) => `<path class="ax" d="M${l},${t - 4}V${h - b}H${w - r + 4}"/>` +
      (xl ? `<text x="${w - r}" y="${h - b + 30}" text-anchor="end">${xl}</text>` : '') +
      (yl ? `<text x="${l - 8}" y="${t - 10}" text-anchor="start">${yl}</text>` : '');
    return { sx, sy, path, axes, w, h, l, r, t, b };
  }

  // Circuit symbols between two points (horizontal or vertical runs).
  const C = {
    wire: (...pts) => `<polyline class="cw" points="${pts.map((p) => p.join(',')).join(' ')}"/>`,
    res(x1, y1, x2, y2, label, side = 1) {
      const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
      const zl = 34, a = (L - zl) / 2; const pts = [[x1, y1], [x1 + ux * a, y1 + uy * a]];
      for (let i = 0; i < 6; i++) { const d = a + zl * (i + 0.5) / 6, sg = i % 2 ? -1 : 1; pts.push([x1 + ux * d + nx * 6 * sg, y1 + uy * d + ny * 6 * sg]); }
      pts.push([x1 + ux * (a + zl), y1 + uy * (a + zl)], [x2, y2]);
      const mx = (x1 + x2) / 2 + nx * 17 * side, my = (y1 + y2) / 2 + ny * 17 * side + 4;
      return `<polyline class="cw" points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}"/>` + (label ? `<text x="${mx}" y="${my}" text-anchor="middle" class="cl">${label}</text>` : '');
    },
    // battery with + plate (long) toward (x2,y2)
    bat(x1, y1, x2, y2, label, side = 1) {
      const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
      const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
      const a = [cx - ux * 4, cy - uy * 4], b = [cx + ux * 4, cy + uy * 4];
      return C.wire([x1, y1], a) + C.wire(b, [x2, y2]) +
        `<line class="cw" x1="${a[0] - nx * 7}" y1="${a[1] - ny * 7}" x2="${a[0] + nx * 7}" y2="${a[1] + ny * 7}" style="stroke-width:3"/>` +
        `<line class="cw" x1="${b[0] - nx * 14}" y1="${b[1] - ny * 14}" x2="${b[0] + nx * 14}" y2="${b[1] + ny * 14}"/>` +
        (label ? `<text x="${cx + nx * 24 * side}" y="${cy + ny * 24 * side + 4}" text-anchor="middle" class="cl">${label}</text>` : '');
    },
    cap(x1, y1, x2, y2, label, side = 1) {
      const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux;
      const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2; const a = [cx - ux * 4, cy - uy * 4], b = [cx + ux * 4, cy + uy * 4];
      return C.wire([x1, y1], a) + C.wire(b, [x2, y2]) +
        `<line class="cw" x1="${a[0] - nx * 12}" y1="${a[1] - ny * 12}" x2="${a[0] + nx * 12}" y2="${a[1] + ny * 12}"/>` +
        `<line class="cw" x1="${b[0] - nx * 12}" y1="${b[1] - ny * 12}" x2="${b[0] + nx * 12}" y2="${b[1] + ny * 12}"/>` +
        (label ? `<text x="${cx + nx * 24 * side}" y="${cy + ny * 24 * side + 4}" text-anchor="middle" class="cl">${label}</text>` : '');
    },
    dot: (x, y) => `<circle cx="${x}" cy="${y}" r="2.6" class="cd"/>`,
    arrow(x1, y1, x2, y2, label, lx = 0, ly = 0) {
      const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
      const hx = x2 - ux * 7, hy = y2 - uy * 7, nx = -uy * 4, ny = ux * 4;
      return `<line class="ca" x1="${x1}" y1="${y1}" x2="${hx}" y2="${hy}"/><path class="cah" d="M${x2},${y2}L${hx + nx},${hy + ny}L${hx - nx},${hy - ny}Z"/>` + (label ? `<text x="${x2 + lx}" y="${y2 + ly}" class="cl acc">${label}</text>` : '');
    },
  };
  const svgWrap = (w, h, inner, cls = '') => `<svg viewBox="0 0 ${w} ${h}" class="${cls}" role="img">${inner}</svg>`;

  // ---------------------------------------------------------------- circuits figures
  W['series-parallel'] = (root) => {
    let a = '';
    // series loop
    a += C.bat(30, 150, 30, 40, '<tspan font-style="italic">ε</tspan>', -1) + C.wire([30, 40], [55, 40]) + C.res(55, 40, 125, 40, 'R₁', -1) + C.res(125, 40, 195, 40, 'R₂', -1) + C.wire([195, 40], [215, 40], [215, 150], [30, 150]);
    a += `<text x="122" y="185" text-anchor="middle" class="cl b">Series: same current</text><text x="122" y="203" text-anchor="middle" class="cl">R = R₁ + R₂</text>`;
    // parallel
    const o = 270;
    a += C.bat(o + 30, 150, o + 30, 40, '<tspan font-style="italic">ε</tspan>', -1) + C.wire([o + 30, 40], [o + 90, 40], [o + 210, 40]) + C.wire([o + 30, 150], [o + 210, 150]);
    a += C.res(o + 110, 40, o + 110, 150, 'R₁', 1) + C.res(o + 190, 40, o + 190, 150, 'R₂', 1) + C.wire([o + 210, 40], [o + 190, 40]) + C.wire([o + 210, 150], [o + 190, 150]);
    a += C.dot(o + 110, 40) + C.dot(o + 110, 150);
    a += `<text x="${o + 120}" y="185" text-anchor="middle" class="cl b">Parallel: same voltage</text><text x="${o + 120}" y="203" text-anchor="middle" class="cl">1/R = 1/R₁ + 1/R₂</text>`;
    root.innerHTML = `<div class="wg circuit">${svgWrap(500, 212, a)}</div>`;
  };

  W.kirchhoff = (root) => {
    let a = '';
    const T = 30, B = 190, X = [50, 200, 350];
    a += C.wire([X[0], T], [X[2], T]) + C.wire([X[0], B], [X[2], B]) + C.dot(X[1], T) + C.dot(X[1], B);
    a += C.bat(X[0], B, X[0], 128, '12 V', -1) + C.res(X[0], 128, X[0], T, '2 Ω', -1);
    a += C.res(X[1], T, X[1], B, '4 Ω', -1);
    a += C.bat(X[2], B, X[2], 128, '6 V', 1) + C.res(X[2], 128, X[2], T, '2 Ω', 1);
    a += C.arrow(X[0] + 16, 92, X[0] + 16, 62, 'I₁', 6, 10) + C.arrow(X[1] - 18, 92, X[1] - 18, 122, 'I₂', -24, 0) + C.arrow(X[2] - 16, 92, X[2] - 16, 62, 'I₃', -22, 10);
    a += `<text x="${X[1]}" y="${T - 10}" text-anchor="middle" class="cl">top junction</text><text x="${X[1]}" y="${B + 22}" text-anchor="middle" class="cl">I₁ + I₃ = I₂</text>`;
    root.innerHTML = `<div class="wg circuit">${svgWrap(400, 222, a)}</div>`;
  };

  // ---------------------------------------------------------------- RC charging / discharging
  W.rc = (root, { fmt, slider }) => {
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>RC circuit</b><span>drag the sliders</span></div>
      <div class="seg" role="group"><button class="on" data-m="c">Charging</button><button data-m="d">Discharging</button></div>
      <div class="plot"></div>
      <div class="ctl">${slider('rcR', 'R', 1, 2.7, 0.01, 2)}${slider('rcC', 'C', 0, 1.3, 0.01, 1)}${slider('rcT', 'time', 0, 10, 0.05, 2)}</div>
      <div class="readout"></div></div>`;
    const E = 9;
    let mode = 'c';
    const $ = (q) => root.querySelector(q);
    function draw() {
      const R = 10 ** +$('#rcR').value * 1e3, Cf = 10 ** +$('#rcC').value * 1e-6, t = +$('#rcT').value, tau = R * Cf;
      $('#rcR-o').textContent = `${+(R / 1e3).toPrecision(3)} kΩ`; $('#rcC-o').textContent = `${+(Cf * 1e6).toPrecision(3)} μF`; $('#rcT-o').textContent = `${t.toFixed(2)} s`;
      const f = frame(400, 220, [40, 12, 22, 34], [0, 10], [0, 1.05]);
      const q = (x) => (mode === 'c' ? 1 - Math.exp(-x / tau) : Math.exp(-x / tau));
      const i = (x) => Math.exp(-x / tau);
      let g = '';
      for (const y of [0.37, 0.63, 1]) g += `<line class="grid" x1="${f.sx(0)}" x2="${f.sx(10)}" y1="${f.sy(y)}" y2="${f.sy(y)}"/><text x="${f.l - 6}" y="${f.sy(y) + 4}" text-anchor="end">${Math.round(y * 100)}%</text>`;
      for (let x = 0; x <= 10; x += 2) g += `<text x="${f.sx(x)}" y="${f.h - f.b + 16}" text-anchor="middle">${x}</text>`;
      if (tau <= 10) g += `<line x1="${f.sx(tau)}" x2="${f.sx(tau)}" y1="${f.sy(0)}" y2="${f.sy(1.05)}" stroke="var(--tip)" stroke-dasharray="4 4"/><text x="${f.sx(tau) + 4}" y="${f.t + 6}" fill="var(--tip)" style="fill:var(--tip)">τ</text>`;
      g += `<path class="curve" d="${f.path(q, 0, 10, 300)}"/><path d="${f.path(i, 0, 10, 300)}" fill="none" stroke="var(--tip)" stroke-width="1.6" stroke-dasharray="5 3"/>`;
      g += `<circle cx="${f.sx(t)}" cy="${f.sy(q(t))}" r="4.5" fill="var(--accent)"/>`;
      g += f.axes('t (s)', '');
      g += `<text x="${f.sx(10) - 4}" y="${f.sy(mode === 'c' ? 0.9 : 0.12)}" text-anchor="end" style="fill:var(--accent)">charge q/Q</text><text x="${f.sx(10) - 4}" y="${f.sy(mode === 'c' ? 0.12 : 0.3)}" text-anchor="end" style="fill:var(--tip)">current I/I₀</text>`;
      $('.plot').innerHTML = `<svg viewBox="0 0 400 220">${g}</svg>`;
      const Q = Cf * E;
      $('.readout').innerHTML = `<span>τ = RC = <b>${fmt(tau)} s</b></span><span>q = <b>${fmt(q(t) * Q * 1e6)} μC</b></span><span>V<sub>C</sub> = <b>${fmt(q(t) * E)} V</b></span><span>I = <b>${fmt((mode === 'c' ? E / R : (Q / tau)) * i(t) * 1e6)} μA</b></span><span class="muted">ε = 9 V</span>`;
    }
    root.querySelectorAll('input').forEach((n) => n.addEventListener('input', draw));
    root.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.m; root.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
    draw();
  };

  // ---------------------------------------------------------------- charged particle in a magnetic field
  W.cyclotron = (root, { fmt, slider }) => {
    const P = { p: { name: 'proton', q: 1.602e-19, m: 1.673e-27 }, a: { name: 'alpha', q: 3.204e-19, m: 6.645e-27 }, e: { name: 'electron', q: -1.602e-19, m: 9.109e-31 } };
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>Charge in a magnetic field</b><span>B points into the screen</span></div>
      <div class="seg">${Object.entries(P).map(([k, v], i) => `<button data-p="${k}" class="${i ? '' : 'on'}">${v.name}</button>`).join('')}</div>
      <div class="plot"></div>
      <div class="ctl">${slider('cyV', 'speed', 0, 1, 0.01, 0.5)}${slider('cyB', 'field B', 0, 1, 0.01, 0.4)}</div>
      <div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    let part = 'p', phase = 0, last = performance.now();
    const vOf = () => 10 ** (5 + 2 * +$('#cyV').value) * (part === 'e' ? 0.01 : 1);
    const bOf = () => 0.05 + 0.95 * +$('#cyB').value;
    function geom() {
      const k = P[part], v = vOf(), B = bOf();
      const r = (k.m * v) / (Math.abs(k.q) * B), T = (2 * Math.PI * k.m) / (Math.abs(k.q) * B);
      const rmax = (k.m * 10 ** 6.4 * (part === 'e' ? 0.01 : 1)) / (Math.abs(k.q) * 0.3); // scale reference (mid settings)
      return { k, v, B, r, T, rmax };
    }
    function frameDraw() {
      if (!root.isConnected) return;
      const now = performance.now(); const g = geom();
      // visual period: proportional to the real period (so speed does not change it)
      const Tvis = 1.2 * g.T / ((2 * Math.PI * P[part].m) / (Math.abs(P[part].q) * 0.5));
      phase += ((now - last) / 1000) * (2 * Math.PI / Tvis); last = now;
      const S = 300, half = S / 2, sc = (half - 18) / (g.rmax * 0.5);
      const R = Math.min(g.r * sc, 4000);
      const sgn = g.k.q > 0 ? 1 : -1; // + counterclockwise (B into page)
      const cx = half, cy = half;
      const ang = sgn * phase;
      const px = cx + R * Math.cos(ang), py = cy - R * Math.sin(ang);
      let s = '';
      for (let x = 15; x < S; x += 30) for (let y = 15; y < S; y += 30) s += `<path d="M${x - 3},${y - 3}l6,6M${x + 3},${y - 3}l-6,6" stroke="var(--rule-2)" stroke-width="1.2"/>`;
      s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-dasharray="${R > 2 ? '0' : '2 2'}"/>`;
      const vx = -Math.sin(ang) * sgn, vy = -Math.cos(ang) * sgn; // screen y points down
      s += `<line x1="${px}" y1="${py}" x2="${px + vx * 26}" y2="${py + vy * 26}" stroke="var(--ink)" stroke-width="1.6"/>`;
      s += `<line x1="${px}" y1="${py}" x2="${px + (cx - px) / Math.max(R, 1) * 22}" y2="${py + (cy - py) / Math.max(R, 1) * 22}" stroke="var(--tip)" stroke-width="1.6"/>`;
      s += `<circle cx="${px}" cy="${py}" r="6" fill="${g.k.q > 0 ? 'var(--bad)' : 'var(--accent)'}"/><text x="${px}" y="${py + 4}" text-anchor="middle" style="fill:#fff;font-size:10px;font-weight:600">${g.k.q > 0 ? '+' : '−'}</text>`;
      const bar = (0.25 * g.rmax) * sc;
      s += `<line x1="12" y1="${S - 12}" x2="${12 + bar}" y2="${S - 12}" stroke="var(--ink-2)" stroke-width="2"/><text x="12" y="${S - 18}">${fmt(0.25 * g.rmax * 100)} cm</text>`;
      s += `<text x="${S - 8}" y="16" text-anchor="end" style="fill:var(--ink)">v</text><text x="${S - 8}" y="32" text-anchor="end" style="fill:var(--tip)">F</text>`;
      $('.plot').innerHTML = `<svg viewBox="0 0 ${S} ${S}" style="max-width:360px;margin:0 auto;border:1px solid var(--rule);border-radius:8px"><defs><clipPath id="cyc"><rect width="${S}" height="${S}"/></clipPath></defs><g clip-path="url(#cyc)">${s}</g></svg>`;
      requestAnimationFrame(frameDraw);
    }
    function readout() {
      const g = geom();
      $('#cyV-o').innerHTML = `${fmt(g.v)} m/s`; $('#cyB-o').textContent = `${g.B.toFixed(2)} T`;
      $('.readout').innerHTML = `<span>r = mv/qB = <b>${fmt(g.r * 100)} cm</b></span><span>period T = <b>${fmt(g.T * 1e9)} ns</b></span><span>f = <b>${fmt(1 / g.T / 1e6)} MHz</b></span><span class="muted">Change the speed: the circle grows, the lap time doesn't.</span>`;
    }
    root.querySelectorAll('input').forEach((n) => n.addEventListener('input', readout));
    root.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { part = b.dataset.p; root.querySelectorAll('[data-p]').forEach((x) => x.classList.toggle('on', x === b)); readout(); }));
    readout(); requestAnimationFrame(frameDraw);
  };

  // ---------------------------------------------------------------- color of a wavelength (nm) for display
  function nmColor(nm) {
    let r = 0, g = 0, b = 0;
    if (nm >= 380 && nm < 440) { r = (440 - nm) / 60; b = 1; } else if (nm < 490) { g = (nm - 440) / 50; b = 1; } else if (nm < 510) { g = 1; b = (510 - nm) / 20; }
    else if (nm < 580) { r = (nm - 510) / 70; g = 1; } else if (nm < 645) { r = 1; g = (645 - nm) / 65; } else if (nm <= 750) { r = 1; }
    let f = 1; if (nm < 420) f = 0.35 + 0.65 * (nm - 380) / 40; else if (nm > 700) f = 0.35 + 0.65 * (750 - nm) / 50;
    if (nm < 380 || nm > 750) return null;
    const c = (v) => Math.round(255 * Math.pow(v * f, 0.8));
    return `rgb(${c(r)},${c(g)},${c(b)})`;
  }

  // ---------------------------------------------------------------- hydrogen energy levels
  W.bohr = (root, { fmt }) => {
    const E = (n) => -13.6 / (n * n);
    const SER = { 1: 'Lyman', 2: 'Balmer', 3: 'Paschen', 4: 'Brackett', 5: 'Pfund' };
    let ni = 3, nf = 2;
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>Hydrogen transitions</b><span>pick the levels</span></div>
      <div class="ctl" style="grid-template-columns:auto 1fr"><label>from n</label><div class="seg" data-k="i">${[2, 3, 4, 5, 6, 7].map((n) => `<button data-v="${n}">${n}</button>`).join('')}</div>
      <label>to n</label><div class="seg" data-k="f">${[1, 2, 3, 4, 5].map((n) => `<button data-v="${n}">${n}</button>`).join('')}</div></div>
      <div class="plot"></div><div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    function draw() {
      if (nf >= ni) nf = ni - 1;
      root.querySelectorAll('[data-k=i] button').forEach((b) => b.classList.toggle('on', +b.dataset.v === ni));
      root.querySelectorAll('[data-k=f] button').forEach((b) => { b.classList.toggle('on', +b.dataset.v === nf); b.disabled = +b.dataset.v >= ni; b.style.opacity = +b.dataset.v >= ni ? 0.35 : 1; });
      const W0 = 400, H0 = 260, top = 18, bot = 236;
      const y = (e) => top + (bot - top) * (e / -13.6);
      let s = '', lastY = 1e9;
      const labelled = [];
      for (let n = 1; n <= 7; n++) {
        const yy = y(E(n)); const on = n === ni || n === nf;
        s += `<line x1="70" x2="290" y1="${yy}" y2="${yy}" stroke="${on ? 'var(--ink)' : 'var(--rule-2)'}" stroke-width="${on ? 2 : 1.2}"/>`;
        if (lastY - yy >= 13 || (on && !labelled.some((v) => Math.abs(v - yy) < 13))) { s += `<text x="62" y="${yy + 4}" text-anchor="end">n=${n}</text><text x="298" y="${yy + 4}">${E(n).toFixed(2)} eV</text>`; lastY = yy; labelled.push(yy); }
      }
      s += `<line x1="70" x2="290" y1="${top}" y2="${top}" stroke="var(--rule-2)" stroke-dasharray="3 3"/><text x="${labelled.some((v) => Math.abs(v - top) < 13) ? 340 : 298}" y="${top + 4}">0 (free)</text>`;
      const dE = E(ni) - E(nf), lam = 1240 / dE, col = nmColor(lam) || 'var(--ink-3)';
      const x = 180, y1 = y(E(ni)), y2 = y(E(nf));
      s += `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2 - 8}" stroke="${col}" stroke-width="3"/><path d="M${x - 6},${y2 - 10}L${x},${y2 - 1}L${x + 6},${y2 - 10}Z" fill="${col}"/>`;
      s += `<path d="M${x + 14},${(y1 + y2) / 2 - 10} q 8,5 0,10 q -8,5 0,10" fill="none" stroke="${col}" stroke-width="2"/>`;
      // spectrum strip
      let g = '';
      for (let nm = 380; nm <= 750; nm += 2) g += `<rect x="${(nm - 350) * 1.0}" y="0" width="2.2" height="16" fill="${nmColor(nm)}"/>`;
      const mark = lam >= 350 && lam <= 760 ? `<line x1="${lam - 350}" x2="${lam - 350}" y1="-4" y2="20" stroke="var(--ink)" stroke-width="2"/>` : '';
      const strip = `<svg viewBox="-4 -8 420 44" style="margin-top:8px"><rect x="-2" y="-2" width="414" height="20" fill="var(--sunk)" rx="3"/>${g}${mark}<text x="0" y="32">350 nm</text><text x="410" y="32" text-anchor="end">760 nm</text><text x="205" y="32" text-anchor="middle">${lam < 380 ? '← ultraviolet' : lam > 750 ? 'infrared →' : 'visible'}</text></svg>`;
      $('.plot').innerHTML = `<svg viewBox="0 0 ${W0} ${H0}">${s}</svg>${strip}`;
      const region = lam < 10 ? 'X-ray' : lam < 380 ? 'ultraviolet' : lam <= 750 ? 'visible' : 'infrared';
      $('.readout').innerHTML = `<span>${SER[nf] || ''} series</span><span>ΔE = <b>${dE.toFixed(2)} eV</b></span><span>λ = 1240/ΔE = <b>${fmt(lam, 4)} nm</b></span><span>${region}</span>`;
    }
    root.querySelectorAll('[data-k] button').forEach((b) => b.addEventListener('click', () => { if (b.closest('[data-k]').dataset.k === 'i') ni = +b.dataset.v; else nf = +b.dataset.v; draw(); }));
    draw();
  };

  // ---------------------------------------------------------------- Lorentz factor: clocks and rulers
  W.gamma = (root, { slider }) => {
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>Moving clocks and rulers</b><span>drag the speed</span></div>
      <div class="plot"></div><div class="ctl">${slider('gmV', 'speed v/c', 0, 0.999, 0.001, 0.6)}</div><div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    let t0 = performance.now();
    function clock(cx, cy, ang, label) {
      return `<circle cx="${cx}" cy="${cy}" r="34" fill="var(--surface)" stroke="var(--ink-3)" stroke-width="1.4"/>` +
        Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 2 * Math.PI; return `<line x1="${cx + 29 * Math.sin(a)}" y1="${cy - 29 * Math.cos(a)}" x2="${cx + 33 * Math.sin(a)}" y2="${cy - 33 * Math.cos(a)}" stroke="var(--ink-3)"/>`; }).join('') +
        `<line x1="${cx}" y1="${cy}" x2="${cx + 27 * Math.sin(ang)}" y2="${cy - 27 * Math.cos(ang)}" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="3" fill="var(--accent)"/>` +
        `<text x="${cx}" y="${cy + 52}" text-anchor="middle">${label}</text>`;
    }
    function draw() {
      if (!root.isConnected) return;
      const b = +$('#gmV').value, g = 1 / Math.sqrt(1 - b * b);
      const t = (performance.now() - t0) / 1000;
      const a1 = t * 2 * Math.PI / 4, a2 = a1 / g;
      let s = clock(70, 50, a1, 'your clock') + clock(190, 50, a2, 'moving clock');
      const L0 = 200, L = L0 / g;
      s += `<text x="270" y="30">rest length</text><rect x="270" y="38" width="${L0 * 0.55}" height="12" rx="2" fill="var(--rule-2)"/>`;
      s += `<text x="270" y="78">moving length</text><rect x="270" y="86" width="${L * 0.55}" height="12" rx="2" fill="var(--accent)"/>`;
      $('.plot').innerHTML = `<svg viewBox="0 0 400 118">${s}</svg>`;
      requestAnimationFrame(draw);
    }
    function readout() {
      const b = +$('#gmV').value, g = 1 / Math.sqrt(1 - b * b);
      $('#gmV-o').textContent = b.toFixed(3) + 'c';
      $('.readout').innerHTML = `<span>γ = <b>${g < 100 ? g.toFixed(3) : g.toFixed(1)}</b></span><span>1 s on the moving clock = <b>${g.toFixed(2)} s</b> for you</span><span>length × <b>${(1 / g).toFixed(3)}</b></span><span>K = <b>${(g - 1).toFixed(3)}</b> mc²</span>`;
    }
    $('#gmV').addEventListener('input', readout); readout(); requestAnimationFrame(draw);
  };

  // ---------------------------------------------------------------- radioactive decay simulation
  W.halflife = (root, { slider }) => {
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>Decay simulation</b><span>400 nuclei, each with the same chance per second</span></div>
      <div class="plot" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:10px;align-items:center"><svg class="grid-n" viewBox="0 0 200 200"></svg><svg class="graph" viewBox="0 0 240 200"></svg></div>
      <div class="ctl">${slider('hlT', 'half-life', 0.5, 4, 0.1, 2)}</div>
      <div class="pbtns" style="margin-top:8px"><button class="btn sm primary" data-a="go">Start</button><button class="btn sm" data-a="reset">Reset</button></div>
      <div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    const N0 = 400; let alive, hist, t, running = false, last = 0;
    function reset() {
      alive = new Array(N0).fill(true); hist = [[0, N0]]; t = 0; running = false; $('[data-a=go]').textContent = 'Start';
      let g = ''; for (let i = 0; i < N0; i++) g += `<circle cx="${5 + (i % 20) * 10}" cy="${5 + Math.floor(i / 20) * 10}" r="3.6" fill="var(--accent)"/>`;
      $('.grid-n').innerHTML = g; graph();
    }
    function graph() {
      const T = +$('#hlT').value, f = frame(240, 200, [30, 8, 10, 26], [0, 5 * T], [0, N0]);
      let g = '';
      for (let k = 1; k <= 4; k++) g += `<line class="grid" x1="${f.sx(k * T)}" x2="${f.sx(k * T)}" y1="${f.sy(0)}" y2="${f.sy(N0)}"/><text x="${f.sx(k * T)}" y="${f.h - 10}" text-anchor="middle">${k}T</text>`;
      for (const y of [400, 200, 100, 50]) g += `<text x="${f.l - 4}" y="${f.sy(y) + 4}" text-anchor="end">${y}</text>`;
      g += `<path d="${f.path((x) => N0 * Math.pow(0.5, x / T), 0, 5 * T)}" fill="none" stroke="var(--tip)" stroke-dasharray="4 3" stroke-width="1.4"/>`;
      g += `<path d="${hist.map(([x, y], i) => `${i ? 'L' : 'M'}${f.sx(Math.min(x, 5 * T)).toFixed(1)},${f.sy(y).toFixed(1)}`).join('')}" class="curve"/>`;
      g += f.axes('', '');
      $('.graph').innerHTML = g;
      const n = hist[hist.length - 1][1];
      $('.readout').innerHTML = `<span>t = <b>${t.toFixed(1)} s</b> = <b>${(t / T).toFixed(2)}</b> half-lives</span><span>remaining <b>${n}</b></span><span>expected <b>${Math.round(N0 * Math.pow(0.5, t / T))}</b></span>`;
    }
    function step(now) {
      if (!running || !root.isConnected) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt;
      const T = +$('#hlT').value, p = 1 - Math.exp((-Math.LN2 / T) * dt);
      const dots = $('.grid-n').children; let n = 0;
      for (let i = 0; i < N0; i++) if (alive[i]) { if (Math.random() < p) { alive[i] = false; dots[i].setAttribute('fill', 'var(--rule-2)'); } else n++; }
      hist.push([t, n]); graph();
      if (n === 0 || t > 5 * T) { running = false; $('[data-a=go]').textContent = 'Start'; return; }
      requestAnimationFrame(step);
    }
    $('[data-a=go]').addEventListener('click', (e) => { running = !running; e.target.textContent = running ? 'Pause' : 'Resume'; last = performance.now(); if (running) requestAnimationFrame(step); });
    $('[data-a=reset]').addEventListener('click', reset);
    $('#hlT').addEventListener('input', () => { $('#hlT-o').textContent = (+$('#hlT').value).toFixed(1) + ' s'; reset(); });
    $('#hlT-o').textContent = '2.0 s'; reset();
  };

  // ---------------------------------------------------------------- blackbody spectrum
  function tempColor(T) { // approximate color of a blackbody (Tanner Helland's fit)
    const t = T / 100; let r, g, b;
    if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.1; b = t <= 19 ? 0 : 138.5 * Math.log(t - 10) - 305.0; }
    else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.1 * Math.pow(t - 60, -0.0755); b = 255; }
    const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return `rgb(${c(r)},${c(g)},${c(b)})`;
  }
  W.blackbody = (root, { slider, fmt }) => {
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>Blackbody spectrum</b><span>dashed curve: the Sun, 5800 K</span></div><div class="plot"></div>
      <div class="ctl">${slider('bbT', 'temperature', 2000, 12000, 50, 4000)}</div><div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    const planck = (lum, T) => { const l = lum * 1e-6; return 1 / (Math.pow(l, 5) * (Math.exp(0.014388 / (l * T)) - 1)); };
    const sunPeak = planck(2.898e-3 / 5800 * 1e6, 5800);
    function draw() {
      const T = +$('#bbT').value, peak = planck(2.898e-3 / T * 1e6, T) / sunPeak;
      const ymax = Math.max(1, peak) * 1.08;
      const f = frame(400, 230, [16, 10, 14, 40], [0, 3], [0, ymax]);
      let g = `<rect x="${f.sx(0.38)}" y="${f.sy(ymax)}" width="${f.sx(0.75) - f.sx(0.38)}" height="${f.sy(0) - f.sy(ymax)}" fill="url(#vis)" opacity=".35"/>`;
      g += `<defs><linearGradient id="vis" x1="0" x2="1">${[380, 450, 500, 550, 600, 650, 700, 750].map((nm, i, a) => `<stop offset="${i / (a.length - 1)}" stop-color="${nmColor(nm) || '#000'}"/>`).join('')}</linearGradient></defs>`;
      for (let x = 0.5; x < 3; x += 0.5) g += `<text x="${f.sx(x)}" y="${f.h - f.b + 15}" text-anchor="middle">${x}</text>`;
      g += `<path d="${f.path((l) => planck(l, 5800) / sunPeak, 0.08, 3, 220)}" fill="none" stroke="var(--ink-3)" stroke-dasharray="4 3" stroke-width="1.3"/>`;
      g += `<path d="${f.path((l) => planck(l, T) / sunPeak, 0.06, 3, 260)}" class="curve" style="stroke-width:2.2"/>`;
      const lm = 2.898e-3 / T * 1e6;
      g += `<line x1="${f.sx(lm)}" x2="${f.sx(lm)}" y1="${f.sy(0)}" y2="${f.sy(peak)}" stroke="var(--accent)" stroke-dasharray="3 3"/>`;
      g += f.axes('wavelength (μm)', '');
      $('.plot').innerHTML = `<svg viewBox="0 0 400 230">${g}</svg>`;
      $('#bbT-o').textContent = `${T} K`;
      $('.readout').innerHTML = `<span><i style="display:inline-block;width:12px;height:12px;border-radius:50%;background:${tempColor(T)};vertical-align:-2px;border:1px solid var(--rule-2)"></i> color</span><span>peak λ = b/T = <b>${fmt(lm * 1000, 3)} nm</b></span><span>power vs. Sun (same size) = (T/5800)⁴ = <b>${fmt(Math.pow(T / 5800, 4), 3)}×</b></span>`;
    }
    $('#bbT').addEventListener('input', draw); draw();
  };

  // ---------------------------------------------------------------- photoelectric effect
  W.photoelectric = (root, { slider, fmt }) => {
    const METALS = { Cs: 2.1, Na: 2.3, Zn: 4.3, Cu: 4.7, Pt: 5.6 };
    let metal = 'Na';
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>Photoelectric effect</b><span>pick a metal, then change the light</span></div>
      <div class="seg">${Object.keys(METALS).map((m) => `<button data-m="${m}" class="${m === metal ? 'on' : ''}">${m}</button>`).join('')}</div>
      <div class="plot" style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:center"><svg class="tube" viewBox="0 0 200 160"></svg><svg class="kf" viewBox="0 0 200 160"></svg></div>
      <div class="ctl">${slider('peL', 'wavelength', 150, 700, 1, 400)}${slider('peI', 'brightness', 0, 1, 0.01, 0.5)}</div><div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    let electrons = [], last = performance.now(), acc = 0;
    function state() { const lam = +$('#peL').value, E = 1240 / lam, phi = METALS[metal], K = E - phi; return { lam, E, phi, K, I: +$('#peI').value }; }
    function graph() {
      const s = state(); const f = frame(200, 160, [26, 8, 12, 28], [0, 2.1], [-6, 4.5]);
      const fr = (E) => E / 4.1357; // frequency in 10^15 Hz from E in eV
      let g = `<line class="grid" x1="${f.sx(0)}" x2="${f.sx(2.1)}" y1="${f.sy(0)}" y2="${f.sy(0)}"/>`;
      for (const [m, p] of Object.entries(METALS)) { const on = m === metal; g += `<path d="${f.path((x) => 4.1357 * x - p, 0, 2.1)}" fill="none" stroke="${on ? 'var(--accent)' : 'var(--rule-2)'}" stroke-width="${on ? 2 : 1}"/>`; }
      const x = fr(s.E), y = Math.max(0, s.K);
      g += `<circle cx="${f.sx(x)}" cy="${f.sy(y)}" r="4.5" fill="${nmColor(s.lam) || 'var(--ink-2)'}" stroke="var(--ink)" stroke-width="1"/>`;
      g += `<text x="${f.l + 2}" y="${f.t + 4}">K<tspan baseline-shift="sub" font-size="9">max</tspan> (eV)</text><text x="${f.w - 8}" y="${f.h - 10}" text-anchor="end">f (10¹⁵ Hz)</text>`;
      g += `<text x="${f.sx(2.1) - 2}" y="${f.sy(-4.8)}" text-anchor="end" style="fill:var(--accent)">slope = h</text>`;
      g += f.axes('', '');
      $('.kf').innerHTML = g;
      $('#peL-o').textContent = `${s.lam} nm`; $('#peI-o').textContent = `${Math.round(s.I * 100)}%`;
      $('.readout').innerHTML = `<span>photon <b>${s.E.toFixed(2)} eV</b></span><span>work function <b>${s.phi} eV</b></span>` + (s.K > 0 ? `<span>K<sub>max</sub> = <b>${s.K.toFixed(2)} eV</b></span><span>stopping potential <b>${s.K.toFixed(2)} V</b></span>` : `<span><b>no electrons</b>: below threshold (λ₀ = ${Math.round(1240 / s.phi)} nm), however bright</span>`);
    }
    function frameAnim(now) {
      if (!root.isConnected) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now; const s = state();
      if (s.K > 0) { acc += dt * s.I * 40; while (acc > 1) { acc--; electrons.push({ x: 36, y: 40 + Math.random() * 80, v: 40 + 70 * Math.sqrt(s.K) * (0.6 + 0.4 * Math.random()) }); } }
      electrons.forEach((e) => { e.x += e.v * dt; }); electrons = electrons.filter((e) => e.x < 176);
      const col = nmColor(s.lam) || 'var(--ink-3)';
      let g = `<rect x="22" y="30" width="12" height="100" fill="var(--rule-2)"/><rect x="176" y="30" width="8" height="100" fill="var(--rule-2)"/>`;
      const n = Math.round(2 + s.I * 6);
      for (let i = 0; i < n; i++) { const y0 = 6 + i * 6; g += `<line x1="${110 + i * 8}" y1="${y0 - 6}" x2="38" y2="${44 + i * 11}" stroke="${col}" stroke-width="1.6" opacity="${s.lam < 380 ? 0.5 : 0.85}" stroke-dasharray="${s.lam < 380 ? '3 2' : '0'}"/>`; }
      electrons.forEach((e) => { g += `<circle cx="${e.x}" cy="${e.y}" r="2.6" fill="var(--accent)"/>`; });
      g += `<text x="28" y="148" text-anchor="middle">metal</text><text x="180" y="148" text-anchor="middle">collector</text>`;
      $('.tube').innerHTML = g;
      requestAnimationFrame(frameAnim);
    }
    root.querySelectorAll('input').forEach((n) => n.addEventListener('input', graph));
    root.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { metal = b.dataset.m; root.querySelectorAll('[data-m]').forEach((x) => x.classList.toggle('on', x === b)); graph(); }));
    graph(); requestAnimationFrame(frameAnim);
  };

  // ---------------------------------------------------------------- Snell's law and total internal reflection
  W.snell = (root, { slider }) => {
    const MED = { air: 1.0, water: 1.33, glass: 1.5, diamond: 2.42 };
    let m1 = 'air', m2 = 'glass';
    const seg = (k, cur) => `<div class="seg" data-k="${k}">${Object.keys(MED).map((m) => `<button data-v="${m}" class="${m === cur ? 'on' : ''}">${m}</button>`).join('')}</div>`;
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>Refraction</b><span>light goes from the top medium into the bottom one</span></div>
      <div class="ctl" style="grid-template-columns:auto 1fr"><label>top</label>${seg('a', m1)}<label>bottom</label>${seg('b', m2)}</div>
      <div class="plot"></div><div class="ctl">${slider('snA', 'angle θ₁', 0, 89, 0.5, 40)}</div><div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    function draw() {
      const n1 = MED[m1], n2 = MED[m2], a = (+$('#snA').value * Math.PI) / 180;
      const s2 = (n1 * Math.sin(a)) / n2, tir = s2 > 1, b = tir ? null : Math.asin(s2);
      const W0 = 360, H0 = 240, cx = 180, cy = 120, R = 110;
      let g = `<rect x="0" y="${cy}" width="${W0}" height="${H0 - cy}" fill="var(--accent-tint)"/><line x1="0" x2="${W0}" y1="${cy}" y2="${cy}" stroke="var(--ink-3)"/>`;
      g += `<line x1="${cx}" x2="${cx}" y1="6" y2="${H0 - 6}" stroke="var(--ink-3)" stroke-dasharray="4 4"/>`;
      g += `<text x="10" y="20">${m1}, n = ${n1}</text><text x="10" y="${H0 - 10}">${m2}, n = ${n2}</text>`;
      const ix = cx - R * Math.sin(a), iy = cy - R * Math.cos(a);
      g += `<line x1="${ix}" y1="${iy}" x2="${cx}" y2="${cy}" stroke="var(--tip)" stroke-width="2.4"/>`;
      // reflected ray: faint unless TIR
      g += `<line x1="${cx}" y1="${cy}" x2="${cx + R * Math.sin(a)}" y2="${cy - R * Math.cos(a)}" stroke="var(--tip)" stroke-width="${tir ? 2.4 : 1}" opacity="${tir ? 1 : 0.45}"/>`;
      if (!tir) g += `<line x1="${cx}" y1="${cy}" x2="${cx + R * Math.sin(b)}" y2="${cy + R * Math.cos(b)}" stroke="var(--tip)" stroke-width="2.4"/>`;
      g += `<path d="M${cx},${cy - 34} A34,34 0 0 0 ${cx - 34 * Math.sin(a)},${cy - 34 * Math.cos(a)}" fill="none" stroke="var(--ink-2)"/><text x="${cx - 12 - 40 * Math.sin(a / 2)}" y="${cy - 42 * Math.cos(a / 2)}">θ₁</text>`;
      if (!tir) g += `<path d="M${cx},${cy + 34} A34,34 0 0 0 ${cx + 34 * Math.sin(b)},${cy + 34 * Math.cos(b)}" fill="none" stroke="var(--ink-2)"/><text x="${cx + 6 + 40 * Math.sin(b / 2)}" y="${cy + 50 * Math.cos(b / 2)}">θ₂</text>`;
      $('.plot').innerHTML = `<svg viewBox="0 0 ${W0} ${H0}">${g}</svg>`;
      $('#snA-o').textContent = `${(+$('#snA').value).toFixed(1)}°`;
      const crit = n1 > n2 ? (Math.asin(n2 / n1) * 180) / Math.PI : null;
      $('.readout').innerHTML = (tir ? `<span><b>total internal reflection</b></span>` : `<span>θ₂ = <b>${((b * 180) / Math.PI).toFixed(1)}°</b></span><span>${n2 > n1 ? 'bends toward the normal' : n2 < n1 ? 'bends away from the normal' : 'no bending'}</span>`) +
        `<span>critical angle: <b>${crit ? crit.toFixed(1) + '°' : 'none (n₁ ≤ n₂)'}</b></span>`;
    }
    root.querySelectorAll('[data-k] button').forEach((btn) => btn.addEventListener('click', () => { const k = btn.closest('[data-k]').dataset.k; if (k === 'a') m1 = btn.dataset.v; else m2 = btn.dataset.v; btn.closest('[data-k]').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === btn)); draw(); }));
    $('#snA').addEventListener('input', draw); draw();
  };

  // ---------------------------------------------------------------- lenses and mirrors (ray tracer)
  function opticsWidget(root, kind, { slider, fmt }) {
    const isMirror = kind === 'mirror';
    const opts = isMirror ? [['concave', 1], ['convex', -1]] : [['converging', 1], ['diverging', -1]];
    let sign = 1;
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>${isMirror ? 'Curved mirror' : 'Thin lens'}</b><span>drag the object distance</span></div>
      <div class="seg">${opts.map(([n, sg], i) => `<button data-s="${sg}" class="${i ? '' : 'on'}">${n}</button>`).join('')}</div>
      <div class="plot"></div><div class="ctl">${slider('opD', 'object distance', 0.3, 4, 0.01, 2.5)}</div><div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    function draw() {
      const fA = 60, f = sign * fA, dO = +$('#opD').value * fA, hO = 40;
      const W0 = 420, H0 = 220, ox = isMirror ? 330 : 210, oy = 115;
      const X = (x) => ox + x, Y = (y) => oy - y;
      let dI = Math.abs(dO - f) < 0.5 ? Infinity : (dO * f) / (dO - f);
      const m = -dI / dO, hI = m * hO, real = dI > 0 && Number.isFinite(dI);
      // image x-position: lens -> +dI (right); mirror -> -dI (left)
      const ix = isMirror ? -dI : dI;
      let g = `<line x1="4" x2="${W0 - 4}" y1="${oy}" y2="${oy}" stroke="var(--ink-3)"/>`;
      if (isMirror) {
        const k = sign > 0 ? 1 : -1;
        g += `<path d="M${X(10 * k)},${Y(80)} Q${X(-10 * k)},${oy} ${X(10 * k)},${Y(-80)}" fill="none" stroke="var(--ink)" stroke-width="2.5"/>`;
      } else {
        g += sign > 0 ? `<path d="M${X(0)},${Y(80)} Q${X(14)},${oy} ${X(0)},${Y(-80)} Q${X(-14)},${oy} ${X(0)},${Y(80)}Z" fill="var(--accent-tint)" stroke="var(--ink)" stroke-width="1.4"/>`
          : `<path d="M${X(-9)},${Y(80)} L${X(9)},${Y(80)} Q${X(1)},${oy} ${X(9)},${Y(-80)} L${X(-9)},${Y(-80)} Q${X(-1)},${oy} ${X(-9)},${Y(80)}Z" fill="var(--accent-tint)" stroke="var(--ink)" stroke-width="1.4"/>`;
      }
      const fpts = isMirror ? [-f, -2 * f] : [-f, f, -2 * f, 2 * f];
      const labels = isMirror ? ['F', 'C'] : ['F', 'F', '2F', '2F'];
      fpts.forEach((x, i) => { if (Math.abs(x) < 400) g += `<circle cx="${X(x)}" cy="${oy}" r="2.6" fill="var(--ink)"/><text x="${X(x)}" y="${oy + 16}" text-anchor="middle">${labels[i]}</text>`; });
      // object
      g += `<line x1="${X(-dO)}" y1="${oy}" x2="${X(-dO)}" y2="${Y(hO) + 7}" stroke="var(--bad)" stroke-width="2.6"/><path d="M${X(-dO) - 5},${Y(hO) + 8}L${X(-dO)},${Y(hO)}L${X(-dO) + 5},${Y(hO) + 8}Z" fill="var(--bad)"/>`;
      // rays: hit points on the optic at y = hO (parallel ray) and y = 0 (central/vertex ray)
      if (Number.isFinite(dI)) {
        const I = [ix, hI];
        for (const yh of [hO, 0]) {
          const H = [0, yh]; const P = [-dO, hO];
          g += `<line x1="${X(P[0])}" y1="${Y(P[1])}" x2="${X(H[0])}" y2="${Y(H[1])}" stroke="var(--accent)" stroke-width="1.5"/>`;
          let dx = I[0] - H[0], dy = I[1] - H[1]; if (!real) { dx = -dx; dy = -dy; }
          const L = Math.hypot(dx, dy) || 1, len = 600; const E = [H[0] + (dx / L) * len, H[1] + (dy / L) * len];
          g += `<line x1="${X(H[0])}" y1="${Y(H[1])}" x2="${X(E[0])}" y2="${Y(E[1])}" stroke="var(--accent)" stroke-width="1.5"/>`;
          if (!real) g += `<line x1="${X(H[0])}" y1="${Y(H[1])}" x2="${X(I[0])}" y2="${Y(I[1])}" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="4 3" opacity=".8"/>`;
        }
        if (Math.abs(ix) < 420 && Math.abs(hI) < 110) {
          const up = hI > 0 ? 1 : -1;
          g += `<line x1="${X(ix)}" y1="${oy}" x2="${X(ix)}" y2="${Y(hI) + 7 * up}" stroke="var(--ok)" stroke-width="2.6" ${real ? '' : 'stroke-dasharray="5 3"'}/><path d="M${X(ix) - 5},${Y(hI) + 8 * up}L${X(ix)},${Y(hI)}L${X(ix) + 5},${Y(hI) + 8 * up}Z" fill="var(--ok)"/>`;
        }
      }
      $('.plot').innerHTML = `<svg viewBox="0 0 ${W0} ${H0}"><defs><clipPath id="opc"><rect width="${W0}" height="${H0}"/></clipPath></defs><g clip-path="url(#opc)">${g}</g></svg>`;
      $('#opD-o').textContent = `${(+$('#opD').value).toFixed(2)} f`;
      if (!Number.isFinite(dI)) { $('.readout').innerHTML = `<span><b>object at F</b>: rays leave parallel, no image</span>`; return; }
      const desc = [real ? 'real' : 'virtual', m < 0 ? 'inverted' : 'upright', Math.abs(m) > 1.01 ? 'enlarged' : Math.abs(m) < 0.99 ? 'reduced' : 'same size'];
      $('.readout').innerHTML = `<span>d<sub>o</sub> = <b>${(dO / fA).toFixed(2)}|f|</b></span><span>d<sub>i</sub> = <b>${(dI / fA).toFixed(2)}|f|</b></span><span>m = <b>${m.toFixed(2)}</b></span><span><b>${desc.join(', ')}</b></span>`;
    }
    root.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => { sign = +b.dataset.s; root.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
    $('#opD').addEventListener('input', draw); draw();
  }
  W.mirror = (root, h) => opticsWidget(root, 'mirror', h);
  W.lens = (root, h) => opticsWidget(root, 'lens', h);

  // ---------------------------------------------------------------- double slit
  W.doubleslit = (root, { slider, fmt }) => {
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>Double-slit pattern</b><span>screen 2.0 m away</span></div><div class="plot"></div>
      <div class="ctl">${slider('dsL', 'wavelength', 400, 700, 1, 550)}${slider('dsD', 'slit spacing', 0.05, 0.5, 0.005, 0.15)}</div><div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    function draw() {
      const lam = +$('#dsL').value * 1e-9, d = +$('#dsD').value * 1e-3, a = d / 4, L = 2.0, span = 0.04; // ±2 cm on screen
      const col = nmColor(+$('#dsL').value);
      const f = frame(400, 170, [10, 10, 10, 30], [-span, span], [0, 1.05]);
      const I = (y) => { const th = y / L; const b = (Math.PI * d * th) / lam, al = (Math.PI * a * th) / lam; const env = al === 0 ? 1 : (Math.sin(al) / al) ** 2; return Math.cos(b) ** 2 * env; };
      let bars = '';
      for (let i = 0; i < 200; i++) { const y = -span + (2 * span * i) / 200; bars += `<rect x="${f.sx(y)}" y="0" width="${(f.sx(span) - f.sx(-span)) / 200 + 0.6}" height="34" fill="${col}" opacity="${I(y).toFixed(3)}"/>`; }
      let g = `<rect x="${f.sx(-span)}" y="0" width="${f.sx(span) - f.sx(-span)}" height="34" fill="#000"/>${bars}`;
      g += `<g transform="translate(0,6)"><path d="${f.path(I, -span, span, 500)}" class="curve" transform="translate(0,34)" style="stroke:${col}"/></g>`;
      for (const y of [-0.04, -0.02, 0, 0.02, 0.04]) g += `<text x="${f.sx(y)}" y="${f.h - 6}" text-anchor="middle">${Math.round(y * 100)} cm</text>`;
      $('.plot').innerHTML = `<svg viewBox="0 0 400 210">${g}</svg>`;
      $('#dsL-o').textContent = `${$('#dsL').value} nm`; $('#dsD-o').textContent = `${(+$('#dsD').value).toFixed(3)} mm`;
      $('.readout').innerHTML = `<span>fringe spacing Δy = λL/d = <b>${fmt((lam * L / d) * 1000, 3)} mm</b></span><span class="muted">Longer λ or closer slits spread the fringes out.</span>`;
    }
    root.querySelectorAll('input').forEach((n) => n.addEventListener('input', draw)); draw();
  };

  // ---------------------------------------------------------------- Kepler orbit with equal areas
  W.kepler = (root, { slider }) => {
    root.innerHTML = `<div class="wg"><div class="wg-h"><b>Kepler's second law</b><span>each wedge takes the same time</span></div><div class="plot"></div>
      <div class="ctl">${slider('kpE', 'eccentricity', 0, 0.85, 0.01, 0.6)}</div><div class="readout"></div></div>`;
    const $ = (q) => root.querySelector(q);
    let t0 = performance.now();
    const solveE = (M, e) => { let E = M; for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); return E; };
    function pos(M, e, a, b) { const E = solveE(M, e); return [a * (Math.cos(E) - e), b * Math.sin(E)]; } // focus at origin
    function draw(now) {
      if (!root.isConnected) return;
      const e = +$('#kpE').value, a = 150, b = a * Math.sqrt(1 - e * e);
      const sx = (x) => 200 + a * e + x, sy = (y) => 160 - y; // Sun (focus) at origin; ellipse centered on screen
      const S = [sx(0), sy(0)];
      let g = `<ellipse cx="${sx(-a * e)}" cy="${sy(0)}" rx="${a}" ry="${b}" fill="none" stroke="var(--ink-3)"/>`;
      // two equal-time wedges: around perihelion (M from -0.25 to 0.25) and aphelion
      for (const Mc of [0, Math.PI]) {
        let d = `M${S[0]},${S[1]}`;
        for (let k = 0; k <= 24; k++) { const M = Mc - 0.3 + (0.6 * k) / 24; const p = pos(M, e, a, b); d += `L${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`; }
        g += `<path d="${d}Z" fill="var(--tip)" opacity=".25"/>`;
      }
      g += `<circle cx="${S[0]}" cy="${S[1]}" r="7" fill="#e8a33a"/>`;
      const M = (((now - t0) / 1000) * 0.9) % (2 * Math.PI); const p = pos(M, e, a, b);
      g += `<circle cx="${sx(p[0])}" cy="${sy(p[1])}" r="5" fill="var(--accent)"/>`;
      g += `<text x="${sx(a * (1 - e)) - 4}" y="${sy(0) + 20}" text-anchor="end">perihelion</text><text x="${sx(-a * (1 + e)) + 4}" y="${sy(0) + 20}">aphelion</text>`;
      $('.plot').innerHTML = `<svg viewBox="0 0 400 320">${g}</svg>`;
      requestAnimationFrame(draw);
    }
    function readout() { const e = +$('#kpE').value; $('#kpE-o').textContent = e.toFixed(2); $('.readout').innerHTML = `<span>r<sub>a</sub>/r<sub>p</sub> = (1+e)/(1−e) = <b>${((1 + e) / (1 - e)).toFixed(2)}</b></span><span>so v<sub>p</sub>/v<sub>a</sub> = <b>${((1 + e) / (1 - e)).toFixed(2)}</b></span><span class="muted">Earth e = 0.017; Halley e = 0.97</span>`; }
    $('#kpE').addEventListener('input', readout); readout(); requestAnimationFrame(draw);
  };

  // ---------------------------------------------------------------- mount
  window.SBW = {
    W,
    mount(scope) {
      for (const n of scope.querySelectorAll('[data-widget]:not([data-m]), [data-svg]:not([data-m])')) {
        const name = n.dataset.widget || n.dataset.svg; n.dataset.m = '1';
        if (W[name]) { try { W[name](n, { css, fmt, el, slider }); } catch (e) { console.error(e); n.textContent = ''; } }
      }
    },
    helpers: { css, fmt, el, slider },
  };
})();
