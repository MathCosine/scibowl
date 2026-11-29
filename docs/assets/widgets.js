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
