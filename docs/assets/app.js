/* Science Bowl Prep: single-page app. Data comes from data/content.js (built from the LaTeX handouts). */
(() => {
  'use strict';

  const D = window.SB_DATA;
  const LESSONS = D.lessons;
  const LBY = Object.fromEntries(LESSONS.map((l) => [l.id, l]));
  const Q = D.questions, P = D.problems;
  const LET = ['W', 'X', 'Y', 'Z'];
  const MACROS = Object.assign({}, ...LESSONS.map((l) => l.macros || {}));
  const main = document.getElementById('main');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const escHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const textOf = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); };

  // ------------------------------------------------------------------ icons
  const ICON = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    star: '<path d="M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.5l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z"/>',
    book: '<path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v15H5.5A1.5 1.5 0 0 1 4 17.5z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v15h5.5c.8 0 1.5-.7 1.5-1.5z"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".9"/><circle cx="4.5" cy="12" r=".9"/><circle cx="4.5" cy="18" r=".9"/>',
    bookmark: '<path d="M6 4h12v16l-6-4-6 4z"/>',
    bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
    gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  };
  const icon = (n, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

  // ------------------------------------------------------------------ storage
  const KEY = 'sbprep.v1';
  const blank = () => ({ v: 1, q: {}, p: {}, star: {}, recall: {}, seen: {}, last: null, settings: { theme: 'system', timer: 10, count: 20, roundLessons: null, roundTypes: ['mc', 'sa'] }, rounds: [] });
  let S = (() => {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) { const b = blank(); return { ...b, ...s, settings: { ...b.settings, ...(s.settings || {}) } }; } } catch (e) { /* ignore */ }
    return blank();
  })();
  let saveTimer;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } }, 120); };

  const applyTheme = () => {
    const t = S.settings.theme;
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    const m = document.querySelector('meta[name=theme-color]:not([media])');
    if (m) m.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  };
  applyTheme();

  // ------------------------------------------------------------------ item helpers
  const isQ = (id) => id in Q;
  const isP = (id) => id in P;
  const resultOf = (id) => (isQ(id) ? S.q[id]?.r : isP(id) ? S.p[id]?.r : undefined);
  const starred = (id) => !!S.star[id];
  const setStar = (id, on) => { if (on) S.star[id] = Date.now(); else delete S.star[id]; save(); };
  const recallChecks = (s) => s.recall.flatMap((r) => r.checks);
  const lessonItems = (L) => [...L.sections.flatMap((s) => [...recallChecks(s), ...s.quiz, ...s.examples]), ...L.final];
  const sectionItems = (s) => [...recallChecks(s), ...s.quiz, ...s.examples];
  const attempted = (ids) => ids.filter((id) => resultOf(id) !== undefined).length;
  const correctN = (ids) => ids.filter((id) => resultOf(id) === 1).length;
  const lessonProgress = (L) => {
    const ids = lessonItems(L); const secsSeen = L.sections.filter((s) => S.seen[`${L.id}-${s.num}`]).length;
    if (!ids.length) return secsSeen / L.sections.length;
    return 0.25 * (secsSeen / L.sections.length) + 0.75 * (attempted(ids) / ids.length);
  };
  const shortKicker = (k) => k.split(' · ').filter((x) => !/^DAY\s|^(MON|TUE|WED|THU|FRI|SAT|SUN)\s/.test(x)).join(' · ');
  const unitName = (u) => D.units.find((x) => x.id === u)?.name || u;
  const QTYPE = { mc: 'Multiple choice', sa: 'Short answer', order: 'Put in order', match: 'Matching', blank: 'Fill in the blanks', num: 'Numeric' };
  const typeLabel = (id) => { if (isQ(id)) return QTYPE[Q[id].type]; const p = P[id]; return p.kindLabel; };
  const itemLabel = (id) => {
    if (isQ(id)) { const q = Q[id]; return q.final ? `Final quiz · ${q.num}` : q.recall ? `§${q.sec} · Recall ${q.num}` : `§${q.sec} · Q${q.num}`; }
    const p = P[id]; return `§${p.sec} · Example ${p.num}`;
  };
  const LEVEL = { 1: 'Toss-up', 2: 'Bonus', 3: 'AP C' };

  // ------------------------------------------------------------------ math
  const renderMath = (root) => {
    if (!window.katex) return;
    for (const el of root.querySelectorAll('.m:not([data-k]), .dm:not([data-k])')) {
      const tex = el.textContent;
      try { window.katex.render(tex, el, { displayMode: el.classList.contains('dm'), throwOnError: false, macros: { ...MACROS }, strict: 'ignore' }); } catch (e) { /* leave raw */ }
      el.dataset.k = '1';
    }
  };

  // ------------------------------------------------------------------ answer checking
  function parseExpr(str) {
    if (str == null) return null;
    let s = String(str).trim();
    if (!s) return null;
    s = s.replace(/(\d),(?=\d{3}(\D|$))/g, '$1').replace(/[×·⋅]/g, '*').replace(/[−–—]/g, '-').replace(/\*\*/g, '^')
      .replace(/(\d|\))\s*[xX]\s*(?=10)/g, '$1*').replace(/\s+/g, '').replace(/√/g, 'sqrt');
    const toks = []; let i = 0;
    while (i < s.length) {
      const m = s.slice(i).match(/^(\d*\.?\d+(?:[eE][+-]?\d+)?)/);
      if (m) { toks.push({ t: 'n', v: parseFloat(m[1]) }); i += m[1].length; continue; }
      const w = s.slice(i).match(/^([a-zA-Zπ]+)/);
      if (w) { toks.push({ t: 'w', v: w[1].toLowerCase() }); i += w[1].length; continue; }
      if ('+-*/^()'.includes(s[i])) { toks.push({ t: s[i] }); i++; continue; }
      return null;
    }
    let k = 0;
    const peek = () => toks[k], take = () => toks[k++];
    const D2R = Math.PI / 180;
    const FN = { sqrt: Math.sqrt, sin: (x) => Math.sin(x * D2R), cos: (x) => Math.cos(x * D2R), tan: (x) => Math.tan(x * D2R), asin: (x) => Math.asin(x) / D2R, acos: (x) => Math.acos(x) / D2R, atan: (x) => Math.atan(x) / D2R, arcsin: (x) => Math.asin(x) / D2R, arccos: (x) => Math.acos(x) / D2R, arctan: (x) => Math.atan(x) / D2R, ln: Math.log, log: Math.log10, exp: Math.exp };
    const CONST = { pi: Math.PI, 'π': Math.PI, e: Math.E };
    function primary() {
      const t = take(); if (!t) throw 0;
      if (t.t === 'n') return t.v;
      if (t.t === '(') { const v = expr(); if (take()?.t !== ')') throw 0; return v; }
      if (t.t === 'w') {
        if (t.v in FN) return FN[t.v](power());
        if (t.v in CONST) return CONST[t.v];
      }
      throw 0;
    }
    function power() { const b = primary(); if (peek()?.t === '^') { take(); return Math.pow(b, unary()); } return b; }
    function unary() { const t = peek(); if (t?.t === '-') { take(); return -unary(); } if (t?.t === '+') { take(); return unary(); } return power(); }
    function term() {
      let v = unary();
      for (;;) {
        const t = peek();
        if (t?.t === '*') { take(); v *= unary(); } else if (t?.t === '/') { take(); v /= unary(); }
        else if (t && (t.t === 'n' || t.t === 'w' || t.t === '(')) v *= unary();
        else return v;
      }
    }
    function expr() { let v = term(); for (;;) { const t = peek(); if (t?.t === '+') { take(); v += term(); } else if (t?.t === '-') { take(); v -= term(); } else return v; } }
    try { const v = expr(); if (k !== toks.length || !Number.isFinite(v)) return null; return v; } catch (e) { return null; }
  }
  const relClose = (u, a, tol) => (a === 0 ? Math.abs(u) < 1e-9 : Math.abs(u - a) / Math.abs(a) <= tol);

  // numeric value at the start of a string, e.g. "1.022 MeV", "1.6e-16 N", "$1.6\times10^{-16}$ N", "20:1", "1/2"
  function leadNumber(text) {
    let t = String(text).replace(/\\times\s*10\^\{?(-?\d+)\}?/g, 'e$1').replace(/\$|\\[,;!]|\\ |\{|\}/g, ' ').replace(/[−–]/g, '-').trim();
    if (!/^[-+.\d(√]/.test(t)) return null;
    for (let k = t.length; k > 0; k--) {
      const pre = t.slice(0, k);
      if (!/\d/.test(pre)) break;
      const v = parseExpr(pre);
      if (v !== null) return v;
    }
    return null;
  }
  const norm = (s) => {
    let t = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[–—−]/g, '-').replace(/[’‘`]/g, "'");
    if (/\s/.test(t.trim())) t = t.replace(/\b(the|a|an)\b/g, ' ');
    return t.replace(/[^a-z0-9.+\-' ]/g, ' ').replace(/\s+/g, ' ').trim();
  };
  const squash = (s) => { const t = norm(s).replace(/[\s\-'.]/g, ''); return t.length > 3 ? t.replace(/s$/, '') : t; };
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
    return prev[n];
  }
  function gradeShort(input, q) {
    const u = input.trim(); if (!u) return false;
    const answers = [textOf(q.answer), ...q.accept];
    const nu = leadNumber(u);
    for (const a of answers) {
      const na = leadNumber(a);
      if (na !== null && nu !== null && relClose(nu, na, 0.021)) return true;
      if (na !== null && nu !== null) continue; // both numbers but different: wrong
      const A = squash(a), U = squash(u);
      if (!A) { if (a.trim().toLowerCase() === u.toLowerCase()) return true; continue; }
      if (A === U) return true;
      if (A.length >= 5 && lev(A, U) <= Math.floor(A.length * 0.17)) return true;
      // people: the surname alone is enough ("Millikan" for "Robert Millikan")
      const words = a.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/);
      if (words.length >= 2 && words.every((w) => /^[A-Z]/.test(w))) {
        const last = squash(words[words.length - 1]);
        if (last.length >= 4 && (U === last || (last.length >= 6 && lev(last, U) <= 1))) return true;
      }
    }
    return false;
  }
  function numFeedback(u, a, tol) {
    if (relClose(u, a, tol / 100)) return { ok: true, why: '' };
    if (a !== 0 && u !== 0 && relClose(-u, a, tol / 100)) return { ok: false, why: 'Right size, wrong sign.' };
    if (a !== 0 && u !== 0) {
      const k = Math.log10(Math.abs(u / a)), r = Math.round(k);
      if (r !== 0 && Math.abs(k - r) < 0.012) return { ok: false, why: `Off by a factor of 10${r > 0 ? '' : '⁻'}${String(Math.abs(r)).split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('')}. Check units and powers of ten.` };
      if (relClose(u, a, 0.1)) return { ok: false, why: 'Close. Check your rounding and constants.' };
    }
    return { ok: false, why: '' };
  }
  const fmtNum = (v) => {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e-3 && a < 1e5) return String(+v.toPrecision(4));
    const e = Math.floor(Math.log10(a)); const m = v / 10 ** e;
    return `${+m.toPrecision(3)} × 10<sup>${e}</sup>`;
  };

  // ------------------------------------------------------------------ toasts and zoom
  const toast = (msg) => { $$('.toast').forEach((t) => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2300); };

  // ------------------------------------------------------------------ cards: questions
  const fresh = new Set(); // cards the user chose to retry
  const starBtn = (id) => `<button class="starbtn ${starred(id) ? 'on' : ''}" data-act="star" data-id="${id}" aria-label="${starred(id) ? 'Unstar' : 'Star'}" title="Star for review">${icon('star')}</button>`;

  // deterministic shuffle so a card looks the same every time it re-renders
  const hashStr = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  function shuffled(n, seed) {
    let a = Array.from({ length: n }, (_, i) => i), x = hashStr(seed) || 1;
    const rnd = () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return (x >>> 0) / 4294967296; };
    for (let k = 0; k < 4; k++) {
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      if (n < 2 || a.some((v, i) => v !== i)) break;
    }
    return a;
  }
  const drafts = {}; // in-progress answers for order / match / blank / num cards

  function qCard(id, opts = {}) {
    const q = Q[id]; const st = fresh.has(id) ? null : S.q[id];
    const done = !!(st && st.a != null);
    const label = opts.label || `${q.final ? `Final quiz · ${q.num}` : q.recall ? 'Check' : `Q${q.num}`} · ${QTYPE[q.type]}`;
    let h = `<div class="card qcard ${q.recall ? 'rcard' : ''}" id="c-${id}"><div class="qhead"><div class="eyebrow">${label}</div>${starBtn(id)}</div>`;
    if (q.type !== 'blank' && q.stem) h += `<div class="qstem">${q.stem}</div>`;
    if (q.type === 'mc') {
      const long = q.choices.some((c) => textOf(c).length > 28);
      h += `<div class="choices ${long ? '' : 'two'}">` + q.choices.map((c, i) => {
        const L = LET[i]; let cls = '';
        if (done) { if (L === q.answer) cls = 'right'; else if (L === st.a) cls = 'wrong'; else cls = 'dim'; }
        const mk = done && (L === q.answer || L === st.a) ? icon(L === q.answer ? 'check' : 'x') : '';
        return `<button class="choice ${cls}" data-act="choose" data-q="${id}" data-l="${L}" ${done ? 'disabled' : ''}><span class="L">${L}</span><span>${c}</span><span class="mk">${mk}</span></button>`;
      }).join('') + '</div>';
    } else if (q.type === 'sa') {
      if (!done) h += `<div class="sa"><input class="input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your answer" data-sa="${id}" enterkeyhint="done"><button class="btn primary" data-act="sa-check" data-q="${id}">Check</button></div><button class="linkbtn" data-act="sa-show" data-q="${id}">Show answer</button>`;
    } else if (q.type === 'order') h += orderBody(q, done ? st : null);
    else if (q.type === 'match') h += matchBody(q, done ? st : null);
    else if (q.type === 'blank') h += blankBody(q, done ? st : null);
    else if (q.type === 'num') h += numBody(q, done ? st : null);
    if (done) h += feedback(q, st);
    return h + '</div>';
  }

  function orderBody(q, st) {
    const n = q.items.length, perm = shuffled(n, q.id);
    if (st) {
      return `<ol class="olist">${st.a.map((ix, k) => `<li class="${ix === k ? 'ok' : 'bad'}"><span class="n">${k + 1}</span><span>${q.items[ix]}</span>${icon(ix === k ? 'check' : 'x')}</li>`).join('')}</ol>`;
    }
    const d = drafts[q.id] || [];
    let h = d.length < n ? `<div class="ohint">Tap the items in order (${d.length + 1} of ${n} next). Tap a placed item to take it back.</div><div class="opool">${perm.filter((ix) => !d.includes(ix)).map((ix) => `<button class="ochip" data-act="ord-add" data-q="${q.id}" data-i="${ix}">${q.items[ix]}</button>`).join('')}</div>` : `<div class="ohint">All placed. Check, or tap an item to take it back.</div>`;
    if (d.length) h += `<ol class="olist slots">${d.map((ix, k) => `<li><button class="ochip on" data-act="ord-del" data-q="${q.id}" data-k="${k}"><span class="n">${k + 1}</span><span>${q.items[ix]}</span></button></li>`).join('')}</ol>`;
    h += `<div class="pbtns"><button class="btn primary sm" data-act="qcheck" data-q="${q.id}" ${d.length === n ? '' : 'disabled'}>Check</button>${d.length ? `<button class="btn ghost sm" data-act="ord-reset" data-q="${q.id}">Start over</button>` : ''}</div>`;
    return h;
  }

  function matchBody(q, st) {
    const n = q.pairs.length, perm = shuffled(n, q.id + 'm');
    const d = st ? st.a : (drafts[q.id] || {});
    let h = '<div class="mlist">';
    q.pairs.forEach(([l], i) => {
      const v = d[i];
      const res = st ? (+v === i ? 'ok' : 'bad') : '';
      h += `<div class="mrow ${res}"><div class="ml">${l}</div><div class="mr">`;
      if (st) h += `<span class="mpick">${v != null && v !== '' ? q.pairs[+v][1] : '—'}</span>${res === 'bad' ? `<span class="mfix">${q.pairs[i][1]}</span>` : ''}`;
      else h += `<div class="mopts">${perm.map((j) => `<button class="mchip ${String(v) === String(j) ? 'on' : ''}" data-act="m-pick" data-q="${q.id}" data-i="${i}" data-v="${j}">${q.pairs[j][1]}</button>`).join('')}</div>`;
      h += '</div></div>';
    });
    h += '</div>';
    if (!st) { const filled = Object.keys(d).filter((k) => d[k] !== '' && d[k] != null).length; h += `<div class="pbtns"><button class="btn primary sm" data-act="qcheck" data-q="${q.id}" ${filled === n ? '' : 'disabled'}>Check</button></div>`; }
    return h;
  }

  function blankBody(q, st) {
    let bi = 0; const d = drafts[q.id] || [];
    let h = '<div class="qstem cloze">';
    for (const p of q.parts) {
      if (p.t === 'text') { h += p.html; continue; }
      const i = bi++;
      if (st) { const ok = st.res?.[i]; h += `<span class="bfill ${ok ? 'ok' : 'bad'}">${escHtml(st.a[i] || '—')}</span>${ok ? '' : ` <span class="bkey">${p.html}</span>`}`; }
      else h += `<input class="blank" data-blank="${q.id}" data-i="${i}" value="${escHtml(d[i] || '')}" size="${Math.max(4, Math.min(18, textOf(p.html).length + 2))}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-label="blank ${i + 1}">`;
    }
    h += '</div>';
    if (!st) h += `<div class="pbtns"><button class="btn primary sm" data-act="qcheck" data-q="${q.id}">Check</button><button class="linkbtn" data-act="q-show" data-q="${q.id}">Show answer</button></div>`;
    return h;
  }

  function numBody(q, st) {
    if (st) return `<div class="part ${st.r ? 'ok' : 'bad'}"><span class="pl">${q.label || 'Your answer'}</span><input class="input" value="${escHtml(st.a)}" disabled><span class="unit">${q.unit || ''}</span></div>`;
    return `<div class="part"><span class="pl">${q.label || 'Your answer'}</span><input class="input" data-num="${q.id}" value="${escHtml(drafts[q.id] || '')}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="e.g. 2.3e8" enterkeyhint="done"><span class="unit">${q.unit || ''}</span></div><div class="pbtns"><button class="btn primary sm" data-act="qcheck" data-q="${q.id}">Check</button><button class="linkbtn" data-act="q-show" data-q="${q.id}">Show answer</button></div>`;
  }

  // grade an order / match / blank / num card from its draft
  function gradeCheck(q) {
    if (q.type === 'order') { const a = drafts[q.id] || []; return { a, r: a.every((ix, k) => ix === k) ? 1 : 0 }; }
    if (q.type === 'match') { const d = drafts[q.id] || {}; const a = q.pairs.map((_, i) => d[i]); return { a, r: a.every((v, i) => +v === i) ? 1 : 0 }; }
    if (q.type === 'blank') {
      const blanks = q.parts.filter((p) => p.t === 'blank');
      const a = blanks.map((_, i) => ($(`[data-blank="${q.id}"][data-i="${i}"]`)?.value ?? (drafts[q.id] || [])[i] ?? '').trim());
      const res = blanks.map((b, i) => gradeShort(a[i], { answer: b.alts[0], accept: b.alts.slice(1) }));
      return { a, res, r: res.every(Boolean) ? 1 : 0 };
    }
    if (q.type === 'num') {
      const v = ($(`[data-num="${q.id}"]`)?.value ?? '').trim(); const u = parseExpr(v);
      const fb = u === null ? { ok: false, why: 'Could not read that number.' } : numFeedback(u, q.value, q.tol);
      return { a: v, r: fb.ok ? 1 : 0, why: fb.why };
    }
    return null;
  }

  function feedback(q, st) {
    const ok = st.r === 1;
    const gaveUp = st.a === '' || (Array.isArray(st.a) && st.a.every((x) => x === '')) || st.shown;
    let h = `<div class="fb ${ok ? 'ok' : 'bad'}"><div class="fh">${icon(ok ? 'check' : 'x')}${ok ? 'Correct' : gaveUp ? 'Answer' : 'Not quite'}</div>`;
    if (q.type === 'sa') {
      if (st.a) h += `<div class="muted" style="font-size:14px">You wrote: ${escHtml(st.a)}</div>`;
      h += `<div><b>${q.answer}</b>${q.explain ? (/^\(/.test(textOf(q.explain)) ? ' ' : '. ') + q.explain : ''}</div>`;
    } else if (q.type === 'mc') { if (q.explain) h += `<div>${q.answer}. ${q.explain}</div>`; }
    else if (q.type === 'order') { if (!ok) h += `<div><b>Correct order:</b> ${q.items.join(' → ')}</div>`; if (q.explain) h += `<div>${q.explain}</div>`; }
    else if (q.type === 'num') { if (!ok) h += `<div>${st.why ? escHtml(st.why) + ' ' : ''}<b>${fmtNum(q.value)}${q.unit ? ' ' + q.unit : ''}</b></div>`; if (q.explain) h += `<div>${q.explain}</div>`; }
    else if (q.explain) h += `<div>${q.explain}</div>`;
    h += `<div class="fa">`;
    if (q.type === 'sa' && st.a) h += ok ? `<button data-act="override" data-q="${q.id}" data-v="0">Count it wrong</button>` : `<button data-act="override" data-q="${q.id}" data-v="1">I was right</button>`;
    if (q.type === 'blank' && !ok && !gaveUp) h += `<button data-act="override" data-q="${q.id}" data-v="1">I was right</button>`;
    h += `<button data-act="retry" data-q="${q.id}">Try again</button></div></div>`;
    return h;
  }

  function recordQ(id, a, r) {
    const prev = S.q[id];
    S.q[id] = { a, r, n: (prev?.n || 0) + 1, t: Date.now() };
    if (!r) S.star[id] = S.star[id] || Date.now();
    fresh.delete(id); save();
  }

  // ------------------------------------------------------------------ cards: problems
  const openSol = new Set();
  function pCard(id, opts = {}) {
    const p = P[id]; const st = S.p[id] || {};
    const lvl = p.level ? `<span class="tag ${p.level === 3 ? 'l3' : ''}">${LEVEL[p.level] || ''}</span>` : '';
    let h = `<div class="card qcard" id="c-${id}"><div class="qhead"><div class="eyebrow">${opts.label || `Example ${p.num} · ${p.kindLabel}`}</div>${lvl}${starBtn(id)}</div><div class="qstem">${p.stem}</div>`;
    if (p.kind === 'mc' && p.choices) {
      const done = st.a != null;
      const long = p.choices.some((c) => textOf(c).length > 28);
      h += `<div class="choices ${long ? '' : 'two'}">` + p.choices.map((c, i) => {
        const L = LET[i]; let cls = '';
        if (done) { if (L === p.answer) cls = 'right'; else if (L === st.a) cls = 'wrong'; else cls = 'dim'; }
        const mk = done && (L === p.answer || L === st.a) ? icon(L === p.answer ? 'check' : 'x') : '';
        return `<button class="choice ${cls}" data-act="pchoose" data-p="${id}" data-l="${L}" ${done ? 'disabled' : ''}><span class="L">${L}</span><span>${c}</span><span class="mk">${mk}</span></button>`;
      }).join('') + '</div>';
    }
    if (p.checks.length) {
      h += '<div class="parts">' + p.checks.map((c, i) => {
        const v = st.vals?.[i] ?? ''; const res = st.res?.[i];
        const cls = res ? (res.ok ? 'ok' : 'bad') : '';
        const why = res ? (res.ok ? 'Correct' : res.why || 'Not quite') : '';
        const lab = c.label || (p.checks.length > 1 ? `Part ${i + 1}` : 'Answer');
        if (c.type === 'choice') return `<div class="part pchoice ${cls}"><span class="pl">${lab}</span><div class="mopts">${c.options.map((o, j) => `<button class="mchip ${String(v) === String(j) ? 'on' : ''}" data-act="pick" data-p="${id}" data-i="${i}" data-v="${j}">${o}</button>`).join('')}</div>${res ? `<span class="why">${res.ok ? 'Correct' : `Answer: ${c.options[c.answer]}`}</span>` : ''}</div>`;
        return `<div class="part ${cls}"><span class="pl">${lab}</span><input class="input" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-pin="${id}" data-i="${i}" value="${escHtml(v)}" placeholder="e.g. 2.3e8" enterkeyhint="done"><span class="unit">${c.unit || ''}</span>${res ? `<span class="why">${why}</span>` : ''}</div>`;
      }).join('') + '</div>';
    }
    const nh = st.hints || 0;
    h += '<div class="pbtns">';
    if (p.checks.length) h += `<button class="btn primary sm" data-act="pcheck" data-p="${id}">Check</button>`;
    if (p.hints.length && nh < p.hints.length) h += `<button class="btn sm" data-act="hint" data-p="${id}">${nh ? 'Next hint' : 'Hint'}${p.hints.length > 1 ? ` <span class="muted num">${nh + 1}/${p.hints.length}</span>` : ''}</button>`;
    const solOpen = openSol.has(id);
    h += `<button class="btn ghost sm" data-act="sol" data-p="${id}">${solOpen ? 'Hide solution' : 'Solution'}</button></div>`;
    for (let i = 0; i < nh; i++) h += `<div class="hintbox"><div class="fh">Hint${p.hints.length > 1 ? ' ' + (i + 1) : ''}</div>${p.hints[i]}</div>`;
    if (p.kind === 'mc' && st.a != null) {
      const ok = st.a === p.answer;
      h += `<div class="fb ${ok ? 'ok' : 'bad'}"><div class="fh">${icon(ok ? 'check' : 'x')}${ok ? 'Correct' : 'Not quite'}</div><div class="fa"><button data-act="pretry" data-p="${id}">Try again</button></div></div>`;
    }
    if (solOpen) {
      h += `<div class="solbox"><div class="fh">Solution</div>${p.solution}${p.final ? `<div class="final">Answer: ${p.final}</div>` : ''}</div>`;
      if (!p.checks.length && p.kind !== 'mc') {
        const r = st.r;
        h += `<div class="selfgrade"><span>Did you get it?</span><button class="btn sm ${r === 1 ? 'primary' : ''}" data-act="grade" data-p="${id}" data-v="1">Yes</button><button class="btn sm ${r === 0 ? 'primary' : ''}" data-act="grade" data-p="${id}" data-v="0">Not yet</button></div>`;
      }
    }
    return h + '</div>';
  }
  function recordP(id, patch) {
    const st = S.p[id] || {};
    Object.assign(st, patch, { t: Date.now() });
    S.p[id] = st;
    if (patch.r === 0) S.star[id] = S.star[id] || Date.now();
    save();
  }

  function refresh(id) {
    const el = document.getElementById('c-' + id); if (!el) return;
    const label = el.querySelector('.qhead .eyebrow')?.innerHTML;
    const tmp = document.createElement('div');
    tmp.innerHTML = isQ(id) ? qCard(id, { label }) : pCard(id, { label });
    const nu = tmp.firstElementChild; el.replaceWith(nu); renderMath(nu);
    updateSectionCounters();
  }

  // ------------------------------------------------------------------ routing
  const parseHash = () => {
    const h = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = h.split('?');
    return { parts: path.split('/').filter(Boolean), query: Object.fromEntries(new URLSearchParams(qs || '')) };
  };
  const go = (h) => { if (location.hash === h) render(); else location.hash = h; };

  let runner = null; // active timed run
  let current = { name: '' };

  function render() {
    stopRunnerTimer();
    const { parts, query } = parseHash();
    let v;
    try {
      if (!parts.length) v = viewHome();
      else if (parts[0] === 'l' && LBY[parts[1]]) {
        const L = LBY[parts[1]];
        if (parts[2] === 's') v = viewSection(L, +parts[3] || 1);
        else if (parts[2] === 'summary') v = viewSummary(L);
        else if (parts[2] === 'final') v = viewFinalStart(L);
        else v = viewLesson(L);
      } else if (parts[0] === 'problems') v = viewBank(query);
      else if (parts[0] === 'item' && (isQ(parts[1]) || isP(parts[1]))) v = viewItem(parts[1]);
      else if (parts[0] === 'review') v = viewReview(query);
      else if (parts[0] === 'round') v = parts[1] === 'play' && runner ? viewRunner() : viewRoundSetup();
      else if (parts[0] === 'settings') v = viewSettings();
      else v = viewHome();
    } catch (e) { console.error(e); v = { tab: 'learn', html: `<div class="empty">Something went wrong rendering this page.<br><small>${escHtml(e.message)}</small></div>` }; }
    current = v;
    renderHeader(v);
    main.className = v.wide ? 'wide' : '';
    main.innerHTML = v.html;
    renderMath(main);
    if (window.SBW) window.SBW.mount(main);
    renderRail(v.tab);
    renderTabs(v.tab);
    if (v.after) v.after();
    if (!v.keepScroll) window.scrollTo(0, 0);
  }

  function renderHeader(v) {
    const hd = $('.header');
    const left = v.back ? `<a class="back" href="${v.back[0]}">${icon('back')}<span>${v.back[1]}</span></a>` : `<a class="brand" href="#/">Science Bowl<small>Prep</small></a>`;
    hd.innerHTML = `${left}${v.htitle ? `<span class="htitle">${v.htitle}</span>` : ''}<span class="spacer"></span>${v.hright || ''}<a class="hbtn" href="#/settings" aria-label="Settings">${icon('gear')}</a>`;
  }
  const TABS = [['learn', '#/', 'book', 'Learn'], ['problems', '#/problems', 'list', 'Problems'], ['review', '#/review', 'bookmark', 'Review'], ['round', '#/round', 'bolt', 'Rapid round']];
  function renderTabs(tab) {
    $('.tabbar').innerHTML = TABS.map(([k, h, ic, label]) => `<a href="${h}" class="${tab === k ? 'on' : ''}">${icon(ic)}<span>${label}</span></a>`).join('');
  }
  function renderRail(tab) {
    const nStar = Object.keys(S.star).length;
    const { parts } = parseHash();
    let h = `<a class="brand" href="#/">Science Bowl Prep</a><div class="brand-sub">${D.event ? escHtml(D.event.name) : ''}</div><nav>`;
    h += TABS.map(([k, href, ic, label]) => `<a href="${href}" class="${tab === k ? 'on' : ''}">${icon(ic)}${label}${k === 'review' && nStar ? `<span class="n">${nStar}</span>` : ''}</a>`).join('');
    h += '</nav>';
    for (const u of D.units) {
      const ls = LESSONS.filter((l) => l.unit === u.id); if (!ls.length) continue;
      h += `<div class="rail-h">${escHtml(u.name)}</div>`;
      h += ls.map((l) => `<a class="rl ${parts[1] === l.id ? 'on' : ''}" href="#/l/${l.id}">${l.short}<div class="bar"><i style="width:${Math.round(lessonProgress(l) * 100)}%"></i></div></a>`).join('');
    }
    h += `<div class="foot">Progress is saved on this device.</div>`;
    $('.rail').innerHTML = h;
  }

  // ------------------------------------------------------------------ views
  function daysTo(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const target = new Date(y, m - 1, d); const now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.round((target - now) / 864e5);
  }
  function statsAll() {
    const ids = [...Object.keys(S.q).filter(isQ), ...Object.keys(S.p).filter((id) => isP(id) && S.p[id].r !== undefined)];
    const ok = ids.filter((id) => resultOf(id) === 1).length;
    return { n: ids.length, acc: ids.length ? Math.round((100 * ok) / ids.length) : null, stars: Object.keys(S.star).length };
  }

  function lessonRows(ls, startIdx = 0) {
    return '<div class="lessonlist">' + ls.map((L, i) => {
      const pr = lessonProgress(L);
      const items = lessonItems(L);
      const isNew = L.isNew && pr === 0;
      return `<a class="lrow ${isNew ? 'new' : ''}" href="#/l/${L.id}"><span class="ln">${String(startIdx + i + 1).padStart(2, '0')}</span><span class="lt">${L.short}</span><span class="lp">${Math.round(pr * 100)}%</span><span class="ls">${L.topics}${items.length ? ` · ${items.length} items` : ''}</span><div class="bar"><i style="width:${Math.round(pr * 100)}%"></i></div></a>`;
    }).join('') + '</div>';
  }

  function viewHome() {
    const st = statsAll();
    let h = '<div class="hero">';
    if (D.event) {
      const days = daysTo(D.event.date);
      const when = new Date(D.event.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
      h += `<div class="eyebrow">${days >= 0 ? 'Countdown' : 'Science Bowl'}</div><h1>${escHtml(D.event.name)}</h1>`;
      if (days >= 0) h += `<div class="countdown">${when}<b>${days === 0 ? 'today' : days === 1 ? '1 day' : days + ' days'}</b></div>`;
    } else h += '<h1>Science Bowl Prep</h1>';
    h += '</div>';
    const last = S.last && LBY[S.last.l] && LBY[S.last.l].sections[S.last.s - 1];
    if (last) {
      const L = LBY[S.last.l];
      h += `<a class="card continue" href="#/l/${L.id}/s/${S.last.s}"><div class="grow"><div class="eyebrow">Continue · ${L.short}</div><div class="t">§${S.last.s} ${last.title}</div></div>${icon('next')}</a>`;
    } else if (LESSONS[0]) {
      h += `<a class="card continue" href="#/l/${LESSONS[0].id}/s/1"><div class="grow"><div class="eyebrow">Start here · ${LESSONS[0].short}</div><div class="t">§1 ${LESSONS[0].sections[0].title}</div></div>${icon('next')}</a>`;
    }
    h += `<div class="card stats"><div><div class="v">${st.n}</div><div class="k">answered</div></div><div><div class="v">${st.acc == null ? '–' : st.acc + '%'}</div><div class="k">accuracy</div></div><div><div class="v">${st.stars}</div><div class="k">starred</div></div></div>`;
    h += `<div class="quick"><a class="card" href="#/round">${icon('bolt')}<b>Rapid round</b><span>Timed toss-ups</span></a><a class="card" href="#/review">${icon('bookmark')}<b>Review</b><span>${st.stars} starred</span></a><a class="card" href="#/problems?type=calc">${icon('grid')}<b>Calculations</b><span>${Object.keys(P).length} problems</span></a></div>`;
    let n = 0;
    for (const u of D.units) {
      const ls = LESSONS.filter((l) => l.unit === u.id); if (!ls.length) continue;
      h += `<div class="secthead"><h2>${escHtml(u.name)}</h2><span class="r">${ls.length} lessons</span></div>` + lessonRows(ls, n);
      n += ls.length;
    }
    return { tab: 'learn', html: h };
  }

  function viewLesson(L) {
    const items = lessonItems(L);
    const qn = L.sections.reduce((a, s) => a + s.quiz.length, 0), pn = L.sections.reduce((a, s) => a + s.examples.length, 0);
    let firstOpen = L.sections.find((s) => !S.seen[`${L.id}-${s.num}`]) || L.sections[0];
    let h = `<div class="kicker">${shortKicker(L.kicker) || unitName(L.unit)}</div><h1>${L.title}</h1><p class="topics">${L.topics}</p>`;
    h += `<div class="meta"><span><b>${L.sections.length}</b> sections</span>${qn ? `<span><b>${qn}</b> check-in questions</span>` : ''}${pn ? `<span><b>${pn}</b> problems</span>` : ''}${L.final.length ? `<span><b>${L.final.length}</b>-question final</span>` : ''}</div>`;
    h += `<div class="actions"><a class="btn primary" href="#/l/${L.id}/s/${firstOpen.num}">${S.seen[`${L.id}-1`] ? 'Continue' : 'Start'} · §${firstOpen.num}</a>`;
    if (L.summary) h += `<a class="btn" href="#/l/${L.id}/summary">Summary sheet</a>`;
    if (L.final.length) h += `<a class="btn" href="#/l/${L.id}/final">Final quiz</a>`;
    h += '</div>';
    if (L.intro) h += `<div class="reading intro">${L.intro}</div>`;
    h += `<div class="secthead"><h2>Sections</h2><span class="r">${attempted(items)}/${items.length} done</span></div><div class="seclist">`;
    for (const s of L.sections) {
      const ids = sectionItems(s); const a = attempted(ids), c = correctN(ids);
      const seen = S.seen[`${L.id}-${s.num}`];
      const done = ids.length ? a === ids.length : seen;
      const right = ids.length ? `${a ? `<span class="dot ${c === a ? 'ok' : c ? 'part' : 'bad'}"></span>` : ''}${a}/${ids.length}` : (seen ? 'read' : '');
      h += `<a href="#/l/${L.id}/s/${s.num}" class="${done ? 'done' : ''}"><span class="sn">§${s.num}</span><span class="st">${s.title}</span><span class="sp">${right}</span></a>`;
    }
    h += '</div>';
    if (L.pdf) h += `<p style="margin-top:22px"><a class="btn ghost sm" href="pdf/${L.pdf}" target="_blank" rel="noopener">${icon('doc')} Original handout (PDF)</a></p>`;
    return { tab: 'learn', back: ['#/', 'Learn'], html: h };
  }

  // -------- section reader
  let readingHidden = false;
  function viewSection(L, n) {
    const s = L.sections[n - 1]; if (!s) return viewLesson(L);
    S.seen[`${L.id}-${n}`] = S.seen[`${L.id}-${n}`] || Date.now();
    S.last = { l: L.id, s: n }; save();
    readingHidden = false;
    const pct = Math.round((n / L.sections.length) * 100);
    let h = `<div class="subbar"><div class="bar"><i style="width:${pct}%"></i></div></div>`;
    h += `<div class="secnum">§${n} of ${L.sections.length} · ${L.short}</div><h1>${s.title}</h1>`;
    if (s.readfor.length) h += `<div class="readfor"><div class="box-t">Read to answer</div><ul>${s.readfor.map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
    h += `<div class="reading" id="reading">${s.html}</div>`;
    h += `<div class="hidden-reading" id="reading-hidden" hidden>The reading is hidden while you recall.<button class="btn sm" data-act="recall-show">Show reading</button></div>`;
    if (s.recall.length) {
      h += `<div class="secthead" id="recall"><h2>Close and recall</h2><span class="r" data-count="recall"></span></div>`;
      h += `<div class="recall"><div class="recall-intro"><p>Hide the reading. Say each answer out loud, then answer the check under it.</p><button class="btn sm" data-act="recall-hide" id="recall-toggle">Hide reading</button></div>`;
      h += s.recall.map((r, i) => `<div class="rp"><span class="rn">${i + 1}</span><span class="rt">${r.html}</span></div>${r.checks.map((cid) => qCard(cid)).join('')}`).join('') + '</div>';
    }
    if (s.quiz.length) {
      h += `<div class="secthead" id="quiz"><h2>Check yourself</h2><span class="r" data-count="quiz"></span></div>`;
      h += s.quiz.map((id) => qCard(id)).join('');
    }
    if (s.examples.length) {
      h += `<div class="secthead" id="problems"><h2>Problems</h2><span class="r" data-count="problems"></span></div>`;
      h += `<p class="muted" style="font-size:14px;margin:0 0 4px">Work each one on paper first. Use a hint if you're stuck, then check your answer or open the solution.</p>`;
      h += s.examples.map((id) => pCard(id)).join('');
    }
    const prev = L.sections[n - 2], next = L.sections[n];
    h += '<div class="pager">';
    if (prev) h += `<a class="card" href="#/l/${L.id}/s/${n - 1}"><span class="pl">Previous</span><span class="pt">§${n - 1} ${prev.title}</span></a>`;
    if (next) h += `<a class="card next" href="#/l/${L.id}/s/${n + 1}"><span class="pl">Next</span><span class="pt">§${n + 1} ${next.title}</span></a>`;
    else if (L.summary) h += `<a class="card next" href="#/l/${L.id}/summary"><span class="pl">Finish</span><span class="pt">Summary sheet${L.final.length ? ' and final quiz' : ''}</span></a>`;
    h += '</div>';
    return { tab: 'learn', back: [`#/l/${L.id}`, L.short], html: h, sec: s, after: updateSectionCounters };
  }
  function updateSectionCounters() {
    const s = current.sec; if (!s) return;
    const q = $('[data-count="quiz"]'); if (q) q.textContent = `${correctN(s.quiz)}/${s.quiz.length} correct`;
    const rc = recallChecks(s); const rcel = $('[data-count="recall"]'); if (rcel) rcel.textContent = rc.length ? `${correctN(rc)}/${rc.length} correct` : '';
    const p = $('[data-count="problems"]'); if (p) p.textContent = `${correctN(s.examples)}/${s.examples.length} solved`;
  }

  function viewSummary(L) {
    let h = `<div class="kicker">${L.short}</div><h1>Summary sheet</h1><p class="lede">Your notes for this topic. Before the competition, reread this and your starred items.</p>`;
    if (L.summary) h += `<div class="card pad summarysheet" style="margin-top:16px">${L.summary.html}</div>`;
    const mine = Object.keys(S.star).filter((id) => (Q[id]?.lesson || P[id]?.lesson || id.split('-r')[0]) === L.id);
    h += `<div class="secthead"><h2>Your starred items</h2><span class="r">${mine.length}</span></div>`;
    h += mine.length ? `<div class="bank">${mine.map(bankRow).join('')}</div>` : `<p class="muted">Nothing starred in this lesson yet. Misses are starred automatically.</p>`;
    if (L.terms.length) h += `<div class="secthead"><h2>Key terms</h2><span class="r">${L.terms.length}</span></div><ul class="glossary">${L.terms.map((t) => `<li>${escHtml(t)}</li>`).join('')}</ul>`;
    const acts = `<div class="actions">${L.final.length ? `<a class="btn primary" href="#/l/${L.id}/final">Take the final quiz</a>` : ''}<a class="btn" href="#/l/${L.id}">Back to sections</a></div>`;
    return { tab: 'learn', back: [`#/l/${L.id}`, L.short], html: h + acts };
  }

  // -------- problem bank
  function bankRow(id) {
    let lesson, text, res, sec;
    if (isQ(id) || isP(id)) {
      const it = isQ(id) ? Q[id] : P[id]; lesson = LBY[it.lesson]; text = it.stem; res = resultOf(id);
      sec = itemLabel(id);
      const d = res === 1 ? 'ok' : res === 0 ? 'bad' : '';
      const lvl = isP(id) && it.level ? ` · ${LEVEL[it.level]}` : '';
      const tl = { 'Multiple choice': 'MC', 'Short answer': 'Short', Calculation: 'Calc', 'Put in order': 'Order', Matching: 'Match', 'Fill in the blanks': 'Fill-in', Numeric: 'Numeric' }[typeLabel(id)] || typeLabel(id);
      return `<a class="bi" href="#/item/${id}"><span class="bm">${lesson.short} · ${sec.replace('Example ', 'Ex ')} · ${tl}${lvl}${starred(id) ? ` <span class="s">${icon('star')}</span>` : ''}</span><span class="bt">${stripFigures(text) || (isQ(id) && Q[id].type === 'order' ? 'Put in order: ' + Q[id].items.slice().sort().join(', ') : isQ(id) && Q[id].type === 'match' ? 'Match: ' + Q[id].pairs.map((x) => x[0]).join(', ') : '')}</span><span class="dot ${d}"></span></a>`;
    }
    return '';
  }
  const stripFigures = (html) => html.replace(/<figure[\s\S]*?<\/figure>/g, '').replace(/<\/?p>/g, ' ');

  function allItems() {
    const out = [];
    for (const L of LESSONS) {
      for (const s of L.sections) { out.push(...recallChecks(s), ...s.quiz, ...s.examples); }
      out.push(...L.final);
    }
    return out;
  }
  function filterItems(f) {
    const lessons = f.lesson && f.lesson !== 'all' ? new Set(f.lesson.split(',')) : null;
    const needle = (f.q || '').trim().toLowerCase();
    return allItems().filter((id) => {
      const it = Q[id] || P[id];
      if (lessons && !lessons.has(it.lesson)) return false;
      const kind = isQ(id) ? it.type : (it.kind === 'calc' ? 'calc' : it.kind);
      if (f.type && f.type !== 'all') {
        if (f.type === 'calc') { if (!(isP(id) && it.kind === 'calc')) return false; }
        else if (f.type === 'recall') { if (!(isQ(id) && it.recall)) return false; }
        else if (kind !== f.type) return false;
      }
      const r = resultOf(id);
      if (f.status === 'new' && r !== undefined) return false;
      if (f.status === 'missed' && r !== 0) return false;
      if (f.status === 'correct' && r !== 1) return false;
      if (f.status === 'starred' && !starred(id)) return false;
      if (needle && !textOf(it.stem + ' ' + (it.choices || []).join(' ') + (it.items || []).join(' ') + (it.pairs || []).flat().join(' ')).toLowerCase().includes(needle)) return false;
      return true;
    });
  }
  let bankLimit = 60;
  function viewBank(query) {
    const f = { lesson: query.lesson || 'all', type: query.type || 'all', status: query.status || 'all', q: query.q || '' };
    const ids = filterItems(f);
    sessionStorage.setItem('sb.list', JSON.stringify(ids));
    const all = allItems(); const tried = attempted(all);
    const href = (patch) => '#/problems?' + new URLSearchParams(Object.fromEntries(Object.entries({ ...f, ...patch }).filter(([, v]) => v && v !== 'all'))).toString();
    let h = `<div class="eyebrow">Problem bank</div><h1>Every question, one place</h1><p class="summary-line"><b>${all.length}</b> items · <b>${tried}</b> attempted · <b>${correctN(all)}</b> correct</p>`;
    h += `<div style="margin:14px 0 4px"><input class="input" type="search" placeholder="Search questions" value="${escHtml(f.q)}" data-search></div>`;
    const selected = f.lesson === 'all' ? [] : f.lesson.split(',');
    h += `<div class="flabel">Lesson</div><div class="chips"><a class="chip ${f.lesson === 'all' ? 'on' : ''}" href="${href({ lesson: 'all' })}">All</a>` + LESSONS.map((L) => {
      const on = selected.includes(L.id);
      const next = on ? selected.filter((x) => x !== L.id) : [...selected, L.id];
      return `<a class="chip ${on ? 'on' : ''}" href="${href({ lesson: next.length ? next.join(',') : 'all' })}">${L.short}</a>`;
    }).join('') + '</div>';
    const types = [['all', 'All'], ['mc', 'Multiple choice'], ['sa', 'Short answer'], ['calc', 'Calculation'], ['recall', 'Recall checks']];
    h += `<div class="flabel">Type</div><div class="chips">` + types.map(([k, l]) => `<a class="chip ${f.type === k ? 'on' : ''}" href="${href({ type: k })}">${l}</a>`).join('') + '</div>';
    const sts = [['all', 'All'], ['new', 'New'], ['missed', 'Missed'], ['correct', 'Correct'], ['starred', 'Starred']];
    h += `<div class="flabel">Status</div><div class="chips">` + sts.map(([k, l]) => `<a class="chip ${f.status === k ? 'on' : ''}" href="${href({ status: k })}">${l}</a>`).join('') + '</div>';
    h += `<div class="row" style="margin-top:14px"><span class="summary-line grow" style="margin:0"><b>${ids.length}</b> shown</span>${ids.some((x) => isQ(x) && ['mc', 'sa'].includes(Q[x].type)) ? `<button class="btn sm" data-act="practice-list">${icon('bolt')} Practice these</button>` : ''}</div>`;
    h += ids.length ? `<div class="bank">${ids.slice(0, bankLimit).map(bankRow).join('')}</div>` : `<div class="empty">No items match these filters.</div>`;
    if (ids.length > bankLimit) h += `<button class="btn more" data-act="more">Show ${Math.min(60, ids.length - bankLimit)} more</button>`;
    return { tab: 'problems', html: h, wide: false, keepScroll: !!query._keep };
  }

  function viewItem(id) {
    const it = Q[id] || P[id]; const L = LBY[it.lesson];
    let list = []; try { list = JSON.parse(sessionStorage.getItem('sb.list') || '[]'); } catch (e) { /* none */ }
    const pos = list.indexOf(id);
    let h = '';
    if (pos >= 0) {
      const prev = list[pos - 1], next = list[pos + 1];
      h += `<div class="itemnav">${prev ? `<a class="btn sm" href="#/item/${prev}">${icon('back')} Prev</a>` : '<span></span>'}<span class="pos">${pos + 1} of ${list.length}</span>${next ? `<a class="btn sm" href="#/item/${next}">Next ${icon('next')}</a>` : '<span></span>'}</div>`;
    }
    const label = `${L.short} · ${itemLabel(id)}`;
    h += isQ(id) ? qCard(id, { label }) : pCard(id, { label });
    if (!(isQ(id) && Q[id].final)) h += `<p style="margin-top:14px"><a class="btn ghost sm" href="#/l/${L.id}/s/${it.sec}">Open §${it.sec} in the lesson ${icon('next')}</a></p>`;
    return { tab: 'problems', back: ['#/problems' + (sessionStorage.getItem('sb.bankq') || ''), 'Problems'], html: h };
  }

  // -------- review
  function viewReview(query) {
    const tab = query.tab || 'starred';
    const stars = Object.keys(S.star).filter((id) => isQ(id) || isP(id)).sort((a, b) => S.star[b] - S.star[a]);
    const missed = allItems().filter((id) => resultOf(id) === 0);
    const lists = { starred: stars, missed };
    const ids = lists[tab] || stars;
    let h = `<div class="eyebrow">Review</div><h1>Starred and missed</h1><p class="lede">Before the competition, reread the summary sheets and work through this list.</p>`;
    h += `<div class="chips" style="margin-top:14px">` + [['starred', 'Starred', stars.length], ['missed', 'Missed', missed.length]].map(([k, l, n]) => `<a class="chip ${tab === k ? 'on' : ''}" href="#/review?tab=${k}">${l} <span class="ct">${n}</span></a>`).join('') + '</div>';
    const qids = ids.filter((id) => isQ(id) && ['mc', 'sa'].includes(Q[id].type));
    if (qids.length) h += `<div class="row" style="margin:10px 0 0"><span class="grow summary-line" style="margin:0"><b>${qids.length}</b> questions can be drilled as a quick round</span><button class="btn sm primary" data-act="practice-review" data-tab="${tab}">${icon('bolt')} Drill</button></div>`;
    sessionStorage.setItem('sb.list', JSON.stringify(ids.filter((id) => isQ(id) || isP(id))));
    if (!ids.length) h += `<div class="empty">${tab === 'missed' ? 'Nothing missed yet.' : 'Nothing starred yet. Misses are starred automatically, and you can star anything with the star button.'}</div>`;
    else h += `<div class="bank">${ids.map(bankRow).join('')}</div>`;
    if (tab === 'starred' && stars.length) h += `<p style="margin-top:16px"><button class="btn sm" data-act="clear-fixed">Unstar items you've since answered correctly</button></p>`;
    return { tab: 'review', html: h };
  }

  // -------- runner (rapid round, final quiz, drills)
  function weightedPick(pool, n) {
    const w = pool.map((id) => { const r = resultOf(id); return { id, k: Math.random() ** (1 / (r === 0 ? 4 : r === undefined ? 2.5 : 1)) }; });
    return w.sort((a, b) => b.k - a.k).slice(0, n).map((x) => x.id);
  }
  function startRunner(cfg) {
    runner = { ...cfg, i: 0, results: [], started: Date.now(), answered: false, qStart: Date.now() };
    if (location.hash === '#/round/play') render(); else location.hash = '#/round/play';
  }
  let rafId = 0;
  function stopRunnerTimer() { cancelAnimationFrame(rafId); rafId = 0; }
  function tickRunner() {
    if (!runner) return;
    if (runner.mode === 'final' && runner.minutes) {
      const el = $('#rclock'); if (el) { const s = Math.floor((Date.now() - runner.started) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} / ${runner.minutes}:00`; el.style.color = s > runner.minutes * 60 ? 'var(--bad)' : ''; }
    }
    if (runner.timer && !runner.answered) {
      const frac = 1 - (Date.now() - runner.qStart) / (runner.timer * 1000);
      const bar = $('#rtimer'); if (bar) { bar.firstElementChild.style.transform = `scaleX(${Math.max(0, frac)})`; bar.classList.toggle('low', frac < 0.3); }
      if (frac <= 0) { runnerAnswer(null); return; }
    }
    rafId = requestAnimationFrame(tickRunner);
  }
  function viewRunner() {
    const R = runner;
    if (R.i >= R.ids.length) return viewRunnerDone();
    const id = R.ids[R.i]; const q = Q[id]; const L = LBY[q.lesson];
    const score = R.results.filter((x) => x.r).length;
    const title = R.mode === 'final' ? `${L.short} · Final quiz` : R.mode === 'drill' ? 'Drill' : 'Rapid round';
    let h = '<div class="runner">';
    h += `<div class="rtop"><span class="pos">${R.mode === 'final' ? 'Question' : 'Toss-up'} ${R.i + 1} of ${R.ids.length}</span>${R.mode === 'final' ? `<span class="clock" id="rclock"></span>` : ''}<span class="score">${score} correct</span></div>`;
    h += R.timer ? `<div class="timer" id="rtimer"><i></i></div>` : `<div class="bar" style="margin-bottom:14px"><i style="width:${(R.i / R.ids.length) * 100}%"></i></div>`;
    h += `<div class="eyebrow acc">${escHtml(unitName(L.unit))} · ${L.short}</div>`;
    h += `<div class="card qcard"><div class="qstem" style="font-size:18px">${q.stem}</div>`;
    if (q.type === 'mc') {
      h += '<div class="choices">' + q.choices.map((c, i) => `<button class="choice" data-act="r-choose" data-l="${LET[i]}"><span class="L">${LET[i]}</span><span>${c}</span><span class="mk"></span></button>`).join('') + '</div>';
    } else {
      h += `<div class="sa"><input class="input" id="rsa" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Short answer" enterkeyhint="done"><button class="btn primary" data-act="r-sa">Submit</button></div>`;
    }
    h += `<div id="rfb"></div></div>`;
    h += `<p class="muted" style="font-size:12.5px;margin-top:12px">Keys: <span class="kbd">W</span> <span class="kbd">X</span> <span class="kbd">Y</span> <span class="kbd">Z</span> to answer, <span class="kbd">Enter</span> for next.</p></div>`;
    return { tab: 'round', back: ['#/round', 'Quit'], htitle: title, html: h, after: () => { R.qStart = Date.now(); R.answered = false; const inp = $('#rsa'); if (inp && matchMedia('(pointer:fine)').matches) inp.focus(); tickRunner(); } };
  }
  function runnerAnswer(val) {
    const R = runner; if (!R || R.answered) return;
    R.answered = true; stopRunnerTimer();
    const id = R.ids[R.i]; const q = Q[id];
    let r;
    if (val === null) r = 0; else if (q.type === 'mc') r = val === q.answer ? 1 : 0; else r = gradeShort(val, q) ? 1 : 0;
    R.results.push({ id, r, a: val, ms: Date.now() - R.qStart });
    recordQ(id, val === null ? '' : val, r);
    if (q.type === 'mc') $$('.choice').forEach((b) => { const L = b.dataset.l; b.disabled = true; if (L === q.answer) { b.classList.add('right'); b.querySelector('.mk').innerHTML = icon('check'); } else if (L === val) { b.classList.add('wrong'); b.querySelector('.mk').innerHTML = icon('x'); } else b.classList.add('dim'); });
    const inp = $('#rsa'); if (inp) inp.disabled = true;
    const fb = $('#rfb');
    const timeUp = val === null;
    let h = `<div class="fb ${r ? 'ok' : 'bad'}"><div class="fh">${icon(r ? 'check' : 'x')}${r ? 'Correct' : timeUp ? 'Time' : 'Not quite'}</div>`;
    if (q.type === 'sa') h += `<div><b>${q.answer}</b></div>`;
    if (!r && q.explain && (q.type === 'mc' || textOf(q.explain) !== textOf(q.answer))) h += `<div>${q.type === 'mc' ? q.answer + '. ' : ''}${q.explain}</div>`;
    h += `<div class="fa">${q.type === 'sa' && !r && val ? `<button data-act="r-override">I was right</button>` : ''}</div></div>`;
    h += `<div class="pbtns" style="margin-top:12px"><button class="btn primary" data-act="r-next" id="rnext">${R.i + 1 < R.ids.length ? 'Next' : 'See results'} ${icon('next')}</button></div>`;
    fb.innerHTML = h; renderMath(fb);
    const sc = $('.rtop .score'); if (sc) sc.textContent = `${R.results.filter((x) => x.r).length} correct`;
    if (r && R.mode !== 'final') { R.auto = setTimeout(() => { if (runner === R && R.answered) runnerNext(); }, 1100); }
  }
  function runnerNext() { const R = runner; if (!R) return; clearTimeout(R.auto); R.i++; render(); }
  function viewRunnerDone() {
    const R = runner; const n = R.results.length, ok = R.results.filter((x) => x.r).length;
    if (!R.logged) { R.logged = true; S.rounds.unshift({ t: Date.now(), mode: R.mode, n, ok, lesson: R.lesson || null }); S.rounds = S.rounds.slice(0, 30); save(); }
    const secs = Math.round((Date.now() - R.started) / 1000);
    let h = `<div class="runner"><div class="eyebrow">${R.mode === 'final' ? 'Final quiz' : R.mode === 'drill' ? 'Drill' : 'Rapid round'} · results</div><div class="result-big">${ok}<span class="muted">/${n}</span></div><p class="lede">${n ? Math.round((100 * ok) / n) : 0}% correct · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}${R.minutes ? ` (target ${R.minutes}:00)` : ''}</p>`;
    const byLesson = {};
    for (const x of R.results) { const l = Q[x.id].lesson; byLesson[l] = byLesson[l] || [0, 0]; byLesson[l][1]++; if (x.r) byLesson[l][0]++; }
    if (Object.keys(byLesson).length > 1) h += `<div class="secthead"><h2>By lesson</h2></div>` + Object.entries(byLesson).map(([l, [a, b]]) => `<div class="setting"><div class="k"><b>${LBY[l].short}</b></div><span class="num">${a}/${b}</span></div>`).join('');
    const miss = R.results.filter((x) => !x.r).map((x) => x.id);
    h += `<div class="secthead"><h2>Missed</h2><span class="r">${miss.length} · starred</span></div>`;
    h += miss.length ? `<div class="bank">${miss.map(bankRow).join('')}</div>` : `<p class="muted">Clean sweep.</p>`;
    h += `<div class="actions"><button class="btn primary" data-act="r-again">${icon('bolt')} Go again</button><a class="btn" href="#/review?tab=starred">Review starred</a></div></div>`;
    sessionStorage.setItem('sb.list', JSON.stringify(miss));
    return { tab: 'round', back: [R.mode === 'final' ? `#/l/${R.lesson}` : '#/round', 'Done'], html: h };
  }

  function viewFinalStart(L) {
    const done = L.final.filter((id) => S.q[id]).length;
    let h = `<div class="kicker">${L.short}</div><h1>Final quiz</h1><p class="lede">${L.final.length} mixed questions${L.finalMinutes ? `, aim for ${L.finalMinutes} minutes` : ''}. Short answers need an exact term or number.</p>`;
    h += `<div class="actions"><button class="btn primary" data-act="final-start" data-l="${L.id}">${icon('clock')} Start the clock</button>${L.summary ? `<a class="btn" href="#/l/${L.id}/summary">Review summary first</a>` : ''}</div>`;
    if (done) h += `<div class="secthead"><h2>Last attempt</h2><span class="r">${correctN(L.final)}/${L.final.length}</span></div><div class="bank">${L.final.map(bankRow).join('')}</div>`;
    sessionStorage.setItem('sb.list', JSON.stringify(L.final));
    return { tab: 'learn', back: [`#/l/${L.id}`, L.short], html: h };
  }

  function viewRoundSetup() {
    const st = S.settings;
    const chosen = st.roundLessons || LESSONS.map((l) => l.id);
    const pool = roundPool();
    let h = `<div class="eyebrow">Rapid round</div><h1>Toss-up practice</h1><p class="lede">Random questions from the lessons you pick, weighted toward ones you've missed or haven't seen. Misses are starred.</p>`;
    h += `<div class="flabel">Lessons</div><div class="chips wrap">` + LESSONS.map((L) => `<button class="chip ${chosen.includes(L.id) ? 'on' : ''}" data-act="rl" data-l="${L.id}">${L.short}</button>`).join('') + '</div>';
    h += `<div class="setting"><div class="k"><b>Questions</b></div><div class="seg">${[10, 20, 30].map((n) => `<button class="${st.count === n ? 'on' : ''}" data-act="rset" data-k="count" data-v="${n}">${n}</button>`).join('')}</div></div>`;
    h += `<div class="setting"><div class="k"><b>Time per question</b><span>Toss-ups give about 5 seconds after the question is read.</span></div><div class="seg">${[[0, 'Off'], [5, '5s'], [10, '10s'], [20, '20s']].map(([n, l]) => `<button class="${st.timer === n ? 'on' : ''}" data-act="rset" data-k="timer" data-v="${n}">${l}</button>`).join('')}</div></div>`;
    h += `<div class="setting"><div class="k"><b>Question types</b></div><div class="seg">${[['mc', 'Multiple choice'], ['sa', 'Short answer']].map(([k, l]) => `<button class="${st.roundTypes.includes(k) ? 'on' : ''}" data-act="rtype" data-k="${k}">${l}</button>`).join('')}</div></div>`;
    h += `<div class="actions" style="margin-top:22px"><button class="btn primary block" data-act="r-start" ${pool.length ? '' : 'disabled'}>${icon('bolt')} Start · ${Math.min(st.count, pool.length)} questions</button></div><p class="muted" style="font-size:13px">${pool.length} questions in the pool.</p>`;
    if (S.rounds.length) {
      h += `<div class="secthead"><h2>Recent rounds</h2></div>` + S.rounds.slice(0, 6).map((r) => `<div class="setting"><div class="k"><b>${r.mode === 'final' ? `Final · ${LBY[r.lesson]?.short || ''}` : r.mode === 'drill' ? 'Drill' : 'Rapid round'}</b><span>${new Date(r.t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></div><span class="num">${r.ok}/${r.n}</span></div>`).join('');
    }
    return { tab: 'round', html: h };
  }
  function roundPool() {
    const st = S.settings; const chosen = new Set(st.roundLessons || LESSONS.map((l) => l.id));
    return Object.values(Q).filter((q) => chosen.has(q.lesson) && st.roundTypes.includes(q.type)).map((q) => q.id);
  }

  // -------- settings
  function viewSettings() {
    const st = S.settings;
    let h = `<div class="eyebrow">Settings</div><h1>Settings</h1>`;
    h += `<div class="setting"><div class="k"><b>Theme</b></div><div class="seg">${[['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<button class="${st.theme === k ? 'on' : ''}" data-act="theme" data-v="${k}">${l}</button>`).join('')}</div></div>`;
    h += `<div class="setting"><div class="k"><b>Back up progress</b><span>Download your answers and stars as a file. Use it to move to another device.</span></div><button class="btn sm" data-act="export">Export</button></div>`;
    h += `<div class="setting"><div class="k"><b>Restore progress</b><span>Load a backup file. This replaces progress on this device.</span></div><label class="btn sm">Import<input type="file" accept="application/json,.json" data-import hidden></label></div>`;
    h += `<div class="setting"><div class="k"><b>Reset</b><span>Clear all answers, stars and rounds on this device.</span></div><button class="btn sm" data-act="reset" style="color:var(--bad)">Reset</button></div>`;
    h += `<div class="secthead"><h2>About</h2></div><p class="muted" style="font-size:14px">Built from the LaTeX handouts in <span class="mono">content/</span>. Content updated ${new Date(D.built).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}. Works offline once loaded; add it to your home screen from the browser's share menu.</p>`;
    return { tab: '', back: ['#/', 'Learn'], html: h };
  }

  // ------------------------------------------------------------------ events
  document.addEventListener('click', (e) => {
    const zoomEl = e.target.closest('.zoom'); if (zoomEl) { zoomEl.remove(); return; }
    const t = e.target.closest('[data-act]'); if (!t) return;
    const act = t.dataset.act;
    const id = t.dataset.q || t.dataset.p || t.dataset.id;
    switch (act) {
      case 'choose': { const q = Q[id]; recordQ(id, t.dataset.l, t.dataset.l === q.answer ? 1 : 0); refresh(id); break; }
      case 'sa-check': { const inp = $(`[data-sa="${id}"]`); const v = inp.value.trim(); if (!v) { inp.focus(); return; } recordQ(id, v, gradeShort(v, Q[id]) ? 1 : 0); refresh(id); break; }
      case 'sa-show': recordQ(id, '', 0); refresh(id); break;
      case 'override': { const st = S.q[id]; st.r = +t.dataset.v; if (st.r) delete S.star[id]; else S.star[id] = Date.now(); save(); refresh(id); break; }
      case 'retry': fresh.add(id); drafts[id] = undefined; refresh(id); break;
      case 'star': setStar(id, !starred(id)); { const on = starred(id); t.classList.toggle('on', on); t.setAttribute('aria-label', on ? 'Unstar' : 'Star'); toast(on ? 'Starred for review' : 'Removed from review'); } break;
      case 'reveal': { const s = t.nextElementSibling; s.hidden = !s.hidden; t.textContent = s.hidden ? 'Show solution' : 'Hide solution'; break; }
      case 'zoom': { const img = t.querySelector('img'); const z = document.createElement('div'); z.className = 'zoom' + (innerWidth < 700 ? ' zoom-wide' : ''); z.innerHTML = `<div class="plate"><img src="${img.src}" alt=""></div>`; document.body.appendChild(z); break; }
      case 'pchoose': { const p = P[id]; recordP(id, { a: t.dataset.l, r: t.dataset.l === p.answer ? 1 : 0 }); refresh(id); break; }
      case 'pretry': { const st = S.p[id]; delete st.a; save(); refresh(id); break; }
      case 'hint': { const st = S.p[id] || {}; recordP(id, { hints: (st.hints || 0) + 1 }); refresh(id); break; }
      case 'sol': { if (openSol.has(id)) openSol.delete(id); else { openSol.add(id); const st = S.p[id] || {}; recordP(id, { sol: true }); if (P[id].checks.length && st.r == null) recordP(id, { r: 0 }); } refresh(id); break; }
      case 'grade': recordP(id, { r: +t.dataset.v }); if (+t.dataset.v === 1) { /* keep any manual star */ } refresh(id); break;
      case 'pcheck': checkProblem(id); break;
      case 'ord-add': { const d = drafts[id] = drafts[id] || []; d.push(+t.dataset.i); refresh(id); break; }
      case 'ord-del': { const d = drafts[id] || []; d.splice(+t.dataset.k, 1); refresh(id); break; }
      case 'ord-reset': drafts[id] = []; refresh(id); break;
      case 'm-pick': { const d = drafts[id] = drafts[id] || {}; d[t.dataset.i] = t.dataset.v; refresh(id); break; }
      case 'qcheck': {
        const q = Q[id];
        if (q.type === 'blank') drafts[id] = $$(`[data-blank="${id}"]`).map((i) => i.value);
        const g = gradeCheck(q); if (!g) break;
        recordQ(id, g.a, g.r);
        if (g.res) S.q[id].res = g.res;
        if (g.why) S.q[id].why = g.why;
        save(); drafts[id] = undefined; refresh(id); break;
      }
      case 'q-show': {
        const q = Q[id]; const n = q.type === 'blank' ? q.parts.filter((x) => x.t === 'blank').length : 0;
        recordQ(id, q.type === 'blank' ? Array(n).fill('') : '', 0); S.q[id].shown = true;
        if (q.type === 'blank') S.q[id].res = Array(n).fill(false);
        save(); refresh(id); break;
      }
      case 'pick': { const st = S.p[id] || {}; st.vals = st.vals || []; st.vals[+t.dataset.i] = t.dataset.v; S.p[id] = st; save(); refresh(id); break; }
      case 'recall-hide': {
        readingHidden = !readingHidden;
        $('#reading').hidden = readingHidden; $('#reading-hidden').hidden = !readingHidden; t.textContent = readingHidden ? 'Show reading' : 'Hide reading';
        if (readingHidden) $('#reading-hidden').scrollIntoView({ block: 'start', behavior: 'instant' });
        window.scrollBy(0, -70);
        break;
      }
      case 'recall-show': { readingHidden = false; $('#reading').hidden = false; $('#reading-hidden').hidden = true; const tg = $('#recall-toggle'); if (tg) tg.textContent = 'Hide reading'; break; }
      case 'more': bankLimit += 60; { const y = scrollY; render(); scrollTo(0, y); } break;
      case 'practice-list': { let list = []; try { list = JSON.parse(sessionStorage.getItem('sb.list')); } catch (er) { /* none */ } const qs = list.filter((x) => isQ(x) && ['mc', 'sa'].includes(Q[x].type)); startRunner({ mode: 'drill', ids: weightedPick(qs, Math.min(30, qs.length)), timer: 0 }); break; }
      case 'practice-review': { const tab = t.dataset.tab; const ids = tab === 'missed' ? allItems().filter((x) => resultOf(x) === 0) : Object.keys(S.star); const qs = ids.filter((x) => isQ(x) && ['mc', 'sa'].includes(Q[x].type)); startRunner({ mode: 'drill', ids: weightedPick(qs, Math.min(30, qs.length)), timer: 0 }); break; }
      case 'clear-fixed': { let n = 0; for (const k of Object.keys(S.star)) if (resultOf(k) === 1) { delete S.star[k]; n++; } save(); toast(`Unstarred ${n} item${n === 1 ? '' : 's'}`); render(); break; }
      case 'final-start': { const L = LBY[t.dataset.l]; startRunner({ mode: 'final', ids: [...L.final], timer: 0, minutes: L.finalMinutes, lesson: L.id }); break; }
      case 'r-choose': runnerAnswer(t.dataset.l); break;
      case 'r-sa': { const v = $('#rsa').value.trim(); if (v) runnerAnswer(v); break; }
      case 'r-next': runnerNext(); break;
      case 'r-override': { const R = runner; const last = R.results[R.results.length - 1]; last.r = 1; S.q[last.id].r = 1; delete S.star[last.id]; save(); t.closest('.fb').className = 'fb ok'; t.remove(); const sc = $('.rtop .score'); if (sc) sc.textContent = `${R.results.filter((x) => x.r).length} correct`; break; }
      case 'r-again': { const R = runner; if (R.mode === 'final') startRunner({ ...R, ids: [...R.ids] }); else if (R.mode === 'drill') startRunner({ mode: 'drill', ids: weightedPick(R.ids, R.ids.length), timer: 0 }); else startRound(); break; }
      case 'r-start': startRound(); break;
      case 'rl': { const all = LESSONS.map((l) => l.id); let cur = S.settings.roundLessons || all; cur = cur.includes(t.dataset.l) ? cur.filter((x) => x !== t.dataset.l) : [...cur, t.dataset.l]; S.settings.roundLessons = cur.length ? cur : all; save(); render(); break; }
      case 'rset': S.settings[t.dataset.k] = +t.dataset.v; save(); render(); break;
      case 'rtype': { let cur = S.settings.roundTypes; cur = cur.includes(t.dataset.k) ? cur.filter((x) => x !== t.dataset.k) : [...cur, t.dataset.k]; S.settings.roundTypes = cur.length ? cur : ['mc']; save(); render(); break; }
      case 'theme': S.settings.theme = t.dataset.v; save(); applyTheme(); render(); break;
      case 'export': {
        const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `scibowl-progress-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); break;
      }
      case 'reset': if (confirm('Clear all progress on this device?')) { S = blank(); save(); applyTheme(); toast('Progress cleared'); render(); } break;
      default: break;
    }
  });

  function startRound() {
    const pool = roundPool();
    startRunner({ mode: 'round', ids: weightedPick(pool, Math.min(S.settings.count, pool.length)), timer: S.settings.timer });
  }

  function checkProblem(id) {
    const p = P[id]; const st0 = S.p[id] || {};
    const vals = p.checks.map((c, i) => (c.type === 'choice' ? (st0.vals?.[i] ?? '') : ($(`[data-pin="${id}"][data-i="${i}"]`)?.value ?? '').trim()));
    const res = p.checks.map((c, i) => {
      if (c.type === 'choice') return vals[i] === '' ? { ok: false, why: 'Pick one.' } : { ok: +vals[i] === c.answer, why: '' };
      const u = parseExpr(vals[i]);
      if (u === null) return { ok: false, why: vals[i] ? 'Could not read that number. Try 2.3e8 or 2.3*10^8.' : 'Enter a value.' };
      return numFeedback(u, c.value, c.tol);
    });
    const allOk = res.every((r) => r.ok);
    recordP(id, { vals, res, r: allOk ? 1 : 0 });
    refresh(id);
    if (allOk) toast('All parts correct');
  }

  document.addEventListener('change', (e) => {
    const inp = e.target.closest('[data-import]'); if (!inp || !inp.files[0]) return;
    inp.files[0].text().then((txt) => { const s = JSON.parse(txt); if (s.v !== 1) throw new Error('bad'); S = { ...blank(), ...s }; save(); applyTheme(); toast('Progress restored'); render(); }).catch(() => toast('That file could not be read'));
  });
  document.addEventListener('input', (e) => {
    const bl = e.target.closest('[data-blank]');
    if (bl) { const d = drafts[bl.dataset.blank] = drafts[bl.dataset.blank] || []; d[+bl.dataset.i] = bl.value; }
    const nm = e.target.closest('[data-num]'); if (nm) drafts[nm.dataset.num] = nm.value;
    const pin = e.target.closest('[data-pin]');
    if (pin) { const st = S.p[pin.dataset.pin] || {}; st.vals = st.vals || []; st.vals[+pin.dataset.i] = pin.value; S.p[pin.dataset.pin] = st; save(); }
    const se = e.target.closest('[data-search]');
    if (se) {
      clearTimeout(se._t); se._t = setTimeout(() => {
        const { query } = parseHash(); const qv = se.value.trim();
        const qs = new URLSearchParams({ ...query, q: qv }); if (!qv) qs.delete('q'); qs.delete('_keep');
        history.replaceState(null, '', '#/problems?' + qs.toString()); bankLimit = 60;
        const pos = se.selectionStart; render(); const ne = $('[data-search]'); ne.focus(); ne.setSelectionRange(pos, pos);
      }, 220);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { const z = $('.zoom'); if (z) z.remove(); }
    const typing = e.target.matches('input, textarea');
    if (e.key === 'Enter' && typing) {
      if (e.target.dataset.sa) { e.preventDefault(); $(`[data-act="sa-check"][data-q="${e.target.dataset.sa}"]`)?.click(); return; }
      if (e.target.dataset.pin) { e.preventDefault(); checkProblem(e.target.dataset.pin); return; }
      if (e.target.dataset.blank || e.target.dataset.num) { e.preventDefault(); $(`[data-act="qcheck"][data-q="${e.target.dataset.blank || e.target.dataset.num}"]`)?.click(); return; }
      if (e.target.id === 'rsa') { e.preventDefault(); if (runner?.answered) runnerNext(); else $('[data-act="r-sa"]')?.click(); return; }
    }
    if (!runner || parseHash().parts[0] !== 'round') return;
    if (!typing && !runner.answered) { const k = e.key.toUpperCase(); const map = { 1: 'W', 2: 'X', 3: 'Y', 4: 'Z' }; const L = LET.includes(k) ? k : map[k]; if (L && $('.choice')) { e.preventDefault(); runnerAnswer(L); } }
    else if (runner.answered && (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight')) { e.preventDefault(); runnerNext(); }
  });

  window.addEventListener('hashchange', () => {
    const { parts } = parseHash();
    if (parts[0] === 'problems') { sessionStorage.setItem('sb.bankq', location.hash.replace(/^#\/problems/, '')); if (!location.hash.includes('_keep')) bankLimit = 60; }
    render();
  });

  // ------------------------------------------------------------------ boot
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* offline cache unavailable */ }));
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) toast('New content is available. Reload to update.'); hadController = true; });
  }
  window.SB = { parseExpr, gradeShort, S: () => S };
})();
