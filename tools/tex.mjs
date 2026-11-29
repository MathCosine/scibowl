// A small converter for the subset of LaTeX used by the Science Bowl handouts.
// It understands the macros and environments defined in content/sbstyle.tex and
// turns a handout into plain data (HTML strings with math left as TeX for KaTeX).

export const warnings = [];
let CTX = '';
const warn = (msg) => { const m = `${CTX}: ${msg}`; if (!warnings.includes(m)) warnings.push(m); };

// ---------------------------------------------------------------- low level

export function stripComments(src) {
  return src.split('\n').map((line) => {
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '\\') { i++; continue; }
      if (line[i] === '%') return line.slice(0, i);
    }
    return line;
  }).join('\n');
}

const isLetter = (c) => /[A-Za-z@]/.test(c || '');

// Read a command name at s[i] === '\\'. Returns [name, nextIndex].
function readCmd(s, i) {
  let j = i + 1;
  if (isLetter(s[j])) { while (isLetter(s[j])) j++; return [s.slice(i + 1, j), j]; }
  return [s[j] || '', j + 1];
}

// index of the closing $ for math opened at i (skips escaped \$)
function mathEnd(s, i) {
  for (let k = i + 1; k < s.length; k++) { if (s[k] === '\\') { k++; continue; } if (s[k] === '$') return k; }
  return -1;
}

function skipWs(s, i) { while (i < s.length && /\s/.test(s[i])) i++; return i; }

// Read a {...} group starting at or after i (whitespace allowed). Returns [content, next] or null.
function readGroup(s, i, allowWs = true) {
  let j = allowWs ? skipWs(s, i) : i;
  if (s[j] !== '{') return null;
  let depth = 0;
  for (let k = j; k < s.length; k++) {
    const c = s[k];
    if (c === '\\') { k++; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return [s.slice(j + 1, k), k + 1]; }
  }
  throw new Error('Unbalanced braces near: ' + s.slice(j, j + 60));
}

// Read an optional [...] argument at i (no whitespace skipping beyond spaces).
function readOpt(s, i) {
  let j = i; while (s[j] === ' ' || s[j] === '\t') j++;
  if (s[j] !== '[') return null;
  let depth = 0;
  for (let k = j; k < s.length; k++) {
    const c = s[k];
    if (c === '\\') { k++; continue; }
    if (c === '{') depth++; else if (c === '}') depth--;
    else if (c === ']' && depth === 0) return [s.slice(j + 1, k), k + 1];
  }
  return null;
}

// Find matching \end{name} for an env whose body starts at i.
function findEnd(s, i, name) {
  const open = `\\begin{${name}}`, close = `\\end{${name}}`;
  let depth = 1, k = i;
  while (k < s.length) {
    const a = s.indexOf(open, k), b = s.indexOf(close, k);
    if (b < 0) throw new Error(`Missing ${close}`);
    if (a >= 0 && a < b) { depth++; k = a + open.length; }
    else { depth--; if (depth === 0) return [b, b + close.length]; k = b + close.length; }
  }
  throw new Error(`Missing ${close}`);
}

// Split at top-level occurrences of a separator predicate (outside braces, math and nested envs).
function splitTop(s, matcher) {
  const parts = []; let depth = 0, env = 0, inMath = false, last = 0;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '\\') {
      if (s.startsWith('\\begin{', k)) env++;
      else if (s.startsWith('\\end{', k)) env--;
      if (!depth && !env && !inMath) {
        const m = matcher(s, k);
        if (m) { parts.push(s.slice(last, k)); k += m - 1; last = k + 1; continue; }
      }
      k++; continue;
    }
    if (c === '$') { inMath = !inMath; continue; }
    if (c === '{') depth++; else if (c === '}') depth--;
    else if (!depth && !env && !inMath) {
      const m = matcher(s, k);
      if (m) { parts.push(s.slice(last, k)); k += m - 1; last = k + 1; }
    }
  }
  parts.push(s.slice(last));
  return parts;
}

export const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------------------------------------------------------------- block parsing

const ENV_OPT = new Set(['keybox', 'tipbox', 'exbox', 'quizbox', 'summarybox', 'itemize', 'enumerate', 'tikzpicture', 'tcolorbox', 'axis', 'scope']);
const ENV_ARGS = { example: 1, solbox: 1, tabular: 1, multicols: 1 };
// block-level commands and their argument shapes: g = {group}, o = [optional], s = optional star
const BLOCK_CMDS = {
  section: 'sg', subsection: 'sg', probpage: 'g', solpage: 'g',
  q: 'g', mc: 'gggg', sa: '', accept: 'g', key: 'gg', hint: 'g', numans: 'ogg', level: 'g',
  ans: 'g', setcounter: 'gg', sitefig: 'g', widget: 'g', figcaption: 'g',
  ck: 'g', cmc: 'gggg', csa: '', corder: 'g', cmatch: 'g', cblank: 'g', choice: 'ogg',
  newpage: '', vfill: '', medskip: '', smallskip: '', bigskip: '', columnbreak: '', clearpage: '',
};
const IGNORE_BLOCK = new Set(['newpage', 'vfill', 'medskip', 'smallskip', 'bigskip', 'columnbreak', 'clearpage', 'setcounter']);

export function parseBlocks(s) {
  const out = []; let buf = '';
  const flush = () => {
    for (const para of buf.split(/\n[ \t]*\n/)) {
      const t = para.trim();
      if (t && !/^(\\(noindent|par|small|footnotesize|centering|medskip|smallskip)\s*)+$/.test(t)) out.push({ t: 'p', tex: t });
    }
    buf = '';
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '$') { // copy inline math verbatim so commands inside are not treated as blocks
      const j = mathEnd(s, i); if (j < 0) throw new Error('Unclosed $ near ' + s.slice(i, i + 50));
      buf += s.slice(i, j + 1); i = j + 1; continue;
    }
    if (c !== '\\') { buf += c; i++; continue; }
    const [name, j] = readCmd(s, i);
    if (name === '\\') { buf += '\\\\'; i = j; continue; }
    if (name === '[') {
      const k = s.indexOf('\\]', j); flush(); out.push({ t: 'dm', tex: s.slice(j, k).trim() }); i = k + 2; continue;
    }
    if (name === 'begin') {
      const [env, k0] = readGroup(s, j, false);
      let k = k0, opt = null, args = [];
      if (ENV_OPT.has(env)) { const o = readOpt(s, k); if (o) { opt = o[0]; k = o[1]; } }
      for (let n = 0; n < (ENV_ARGS[env] || 0); n++) { const g = readGroup(s, k); args.push(g[0]); k = g[1]; }
      const [b0, b1] = findEnd(s, k, env);
      flush();
      if (['equation*', 'align*', 'equation', 'align', 'gather*'].includes(env)) {
        const inner = s.slice(k, b0).trim();
        out.push({ t: 'dm', tex: env.startsWith('align') ? `\\begin{aligned}${inner}\\end{aligned}` : inner });
      } else out.push({ t: 'env', name: env, opt, args, body: s.slice(k, b0) });
      i = b1; continue;
    }
    if (name in BLOCK_CMDS) {
      const shape = BLOCK_CMDS[name]; let k = j; const args = []; let star = false, opt = null;
      for (const p of shape) {
        if (p === 's') { if (s[k] === '*') { star = true; k++; } }
        else if (p === 'o') { const o = readOpt(s, k); if (o) { opt = o[0]; k = o[1]; } }
        else { const g = readGroup(s, k); if (!g) throw new Error(`\\${name} missing argument near ${s.slice(i, i + 80)}`); args.push(g[0]); k = g[1]; }
      }
      flush();
      if (!IGNORE_BLOCK.has(name) || name === 'setcounter') out.push({ t: 'cmd', name, args, star, opt });
      i = k; continue;
    }
    buf += s.slice(i, j); i = j;
  }
  flush();
  return out;
}

// ---------------------------------------------------------------- inline conversion

const SYMBOLS = {
  textperiodcentered: '·', ldots: '…', dots: '…', S: '§', o: 'ø', O: 'Ø', ss: 'ß', aa: 'å', AA: 'Å',
  textendash: '–', textemdash: '—', textdegree: '°', copyright: '©', textbar: '|', textasciitilde: '~',
  quad: ' ', qquad: '  ', newline: '<br>', hfill: ' ', noindent: '', par: ' ', centering: '',
  small: '', footnotesize: '', scriptsize: '', tiny: '', normalsize: '', large: '', Large: '', LARGE: '', huge: '',
  itshape: '', smallskip: '', medskip: '', bigskip: '', columnbreak: '', raggedright: '', protect: '',
  textbackslash: '\\', relax: '', null: '', today: '',
};
const WRAP = { textbf: 'b', emph: 'em', textit: 'i', underline: 'u', textsuperscript: 'sup', textsubscript: 'sub', texttt: 'code' };
const PASS = new Set(['text', 'mbox', 'textrm', 'textsf', 'textnormal', 'textup', 'makebox']);
const DROP1 = new Set(['color', 'hspace', 'vspace', 'label', 'phantom', 'vphantom', 'hphantom', 'needspace', 'pagestyle', 'thispagestyle', 'input', 'usetikzlibrary']);
const ACCENTS = { '"': '̈', "'": '́', '`': '̀', '^': '̂', '~': '̃', '=': '̄', '.': '̇', c: '̧', v: '̌', u: '̆', H: '̋' };

export const termsFound = [];

export function inline(s) {
  let out = '', i = 0;
  let boldDepthOpen = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '$') {
      const j = mathEnd(s, i);
      if (j < 0) { warn('unclosed $ in: ' + s.slice(i, i + 40)); out += esc(s.slice(i)); break; }
      out += `<span class="m">${esc(s.slice(i + 1, j))}</span>`; i = j + 1; continue;
    }
    if (c === '\\') {
      const [name, j] = readCmd(s, i);
      if (name === '(') { const k = s.indexOf('\\)', j); out += `<span class="m">${esc(s.slice(j, k))}</span>`; i = k + 2; continue; }
      if (name === '\\') { out += '<br>'; i = j; const o = readOpt(s, i); if (o) i = o[1]; continue; }
      if (name === '[') { const k = s.indexOf('\\]', j); out += `<span class="dm">${esc(s.slice(j, k).trim())}</span>`; i = k + 2; continue; }
      if ('%&$#_{}'.includes(name) && name.length === 1) { out += esc(name); i = j; continue; }
      if (name === ' ' || name === '\n') { out += ' '; i = j; continue; }
      if (name === ',' || name === ';' || name === ':') { out += ' '; i = j; continue; }
      if (name === '!' || name === '/' || name === '-') { i = j; continue; }
      if (name in ACCENTS && (name.length === 1)) {
        let k = j, ch;
        const g = readGroup(s, k, false);
        if (g) { ch = g[0]; k = g[1]; } else { k = skipWs(s, k); ch = s[k]; k++; }
        out += (ch === '\\i' ? 'i' : ch) + ACCENTS[name]; i = k; continue;
      }
      if (name in SYMBOLS) {
        out += SYMBOLS[name]; let k = j;
        if (s.startsWith('{}', k)) k += 2;
        else if (/^[A-Za-z]/.test(name) && s[k] === ' ' && SYMBOLS[name] && SYMBOLS[name].trim()) k++;
        i = k; continue;
      }
      if (name === 'bfseries') { out += '<b>'; boldDepthOpen++; i = j; continue; }
      if (name === 'term') {
        const [g, k] = readGroup(s, j); const h = inline(g); termsFound.push(h);
        out += `<b class="term">${h}</b>`; i = k; continue;
      }
      if (name in WRAP) { const [g, k] = readGroup(s, j); out += `<${WRAP[name]}>${inline(g)}</${WRAP[name]}>`; i = k; continue; }
      if (name === 'textsc') { const [g, k] = readGroup(s, j); out += `<span class="sc">${inline(g)}</span>`; i = k; continue; }
      if (PASS.has(name)) { const [g, k] = readGroup(s, j); out += inline(g); i = k; continue; }
      if (DROP1.has(name)) { const g = readGroup(s, j); i = g ? g[1] : j; continue; }
      if (name === 'renewcommand' || name === 'setlength' || name === 'newcommand') {
        let k = j; for (let n = 0; n < 2; n++) { const g = readGroup(s, k); if (g) k = g[1]; } i = k; continue;
      }
      if (name === 'rule') { let k = j; const o = readOpt(s, k); if (o) k = o[1]; for (let n = 0; n < 2; n++) { const g = readGroup(s, k); if (g) k = g[1]; } i = k; continue; }
      if (name === 'href') { const [u, k1] = readGroup(s, j); const [t, k2] = readGroup(s, k1); out += `<a href="${esc(u)}" target="_blank" rel="noopener">${inline(t)}</a>`; i = k2; continue; }
      if (name === 'dfrac' || name === 'frac') { warn('fraction outside math'); }
      warn(`unknown inline command \\${name}`);
      out += esc(name); i = j; continue;
    }
    if (c === '{') {
      const [g, k] = readGroup(s, i, false);
      if (/^\s*\\(bfseries|Large|LARGE|large)\b/.test(g) && /\\bfseries/.test(g)) out += `<b>${inline(g.replace(/\\bfseries/, ''))}</b>`;
      else out += inline(g);
      i = k; continue;
    }
    if (c === '}') { i++; continue; }
    if (c === '~') { out += ' '; i++; continue; }
    if (s.startsWith('---', i)) { out += '—'; i += 3; continue; }
    if (s.startsWith('--', i)) { out += '–'; i += 2; continue; }
    if (s.startsWith('``', i)) { out += '“'; i += 2; continue; }
    if (s.startsWith("''", i)) { out += '”'; i += 2; continue; }
    if (c === '`') { out += '‘'; i++; continue; }
    if (c === "'") { out += '’'; i++; continue; }
    if (c === '<') { out += '&lt;'; i++; continue; }
    if (c === '>') { out += '&gt;'; i++; continue; }
    if (c === '&') { out += '&amp;'; i++; continue; }
    if (c === '\n') { out += ' '; i++; continue; }
    out += c; i++;
  }
  while (boldDepthOpen-- > 0) out += '</b>';
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

// ---------------------------------------------------------------- lists and tables

export function splitItems(body) {
  const parts = splitTop(body, (s, k) => (s.startsWith('\\item', k) && !isLetter(s[k + 5])) ? 5 : 0);
  return parts.slice(1).map((p) => {
    let t = p; const o = readOpt(t, 0); if (o && /^\s*\[/.test(t)) t = t.slice(o[1]);
    return t.trim();
  });
}

function tableHtml(spec, body, cls = '') {
  const cols = (spec.replace(/[@>]\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, '').match(/[lcrp]/g) || []);
  let rows = splitTop(body, (s, k) => (s[k] === '\\' && s[k + 1] === '\\') ? 2 : 0);
  let header = 0; const parsed = [];
  for (let r of rows) {
    r = r.replace(/^\s*\[[^\]]*\]/, '');
    const hadMid = /\\midrule/.test(r);
    r = r.replace(/\\(toprule|bottomrule|hline)/g, '');
    if (hadMid) { header = parsed.length; r = r.replace(/\\midrule/g, ''); }
    if (!r.trim()) continue;
    parsed.push(splitTop(r, (s, k) => s[k] === '&' ? 1 : 0).map((cell) => inline(cell.trim())));
  }
  const head = parsed.slice(0, header), rest = parsed.slice(header);
  const td = (tag, cells) => cells.map((h, ci) => `<${tag}${cols[ci] === 'c' ? ' class="c"' : ''}>${h}</${tag}>`).join('');
  let h = `<div class="tbl"><table${cls ? ` class="${cls}"` : ''}>`;
  if (head.length) h += '<thead>' + head.map((r) => `<tr>${td('th', r)}</tr>`).join('') + '</thead>';
  h += '<tbody>' + rest.map((r) => `<tr>${td('td', r)}</tr>`).join('') + '</tbody></table></div>';
  return h;
}

// ---------------------------------------------------------------- block HTML

export function listItemsHtml(body) {
  return splitItems(body).map((it) => {
    const bl = parseBlocks(it);
    if (bl.length === 1 && bl[0].t === 'p') return inline(bl[0].tex);
    return blocksHtml(bl);
  });
}

// figure hook supplied by the builder: (kind, payload) => html
let figHook = () => '';
export function setFigureHook(fn) { figHook = fn; }

export function blocksHtml(blocks) {
  let h = '';
  for (const b of blocks) {
    if (b.t === 'p') { const x = inline(b.tex); if (x) h += `<p>${x}</p>`; continue; }
    if (b.t === 'dm') { h += `<div class="dm">${esc(b.tex)}</div>`; continue; }
    if (b.t === 'cmd') {
      if (b.name === 'subsection') h += `<h3>${inline(b.args[0])}</h3>`;
      else if (b.name === 'sitefig' || b.name === 'widget') h += figHook(b.name, b.args[0]);
      else warn(`block command \\${b.name} out of place`);
      continue;
    }
    if (b.t !== 'env') continue;
    const body = b.body;
    switch (b.name) {
      case 'itemize': h += '<ul>' + listItemsHtml(body).map((x) => `<li>${x}</li>`).join('') + '</ul>'; break;
      case 'enumerate': h += '<ol>' + listItemsHtml(body).map((x) => `<li>${x}</li>`).join('') + '</ol>'; break;
      case 'center': case 'flushleft': case 'multicols': case 'minipage': h += blocksHtml(parseBlocks(body)); break;
      case 'tabular': h += tableHtml(b.args[0], body); break;
      case 'tikzpicture': h += figHook('tikz', body); break;
      case 'keybox': h += box('key', b.opt ?? 'Key equations', varTables(body)); break;
      case 'tipbox': h += box('tip', b.opt ?? 'Science Bowl tip', blocksHtml(parseBlocks(body))); break;
      case 'exbox': h += workedHtml(b.opt ?? 'Worked example', body); break;
      case 'tcolorbox': break;
      default: warn(`unhandled environment ${b.name}`); h += blocksHtml(parseBlocks(body));
    }
  }
  return h;
}

function box(kind, title, inner) {
  return `<div class="box ${kind}"><div class="box-t">${inline(title)}</div>${inner}</div>`;
}

// keyboxes: render 2-column "symbol & meaning" tabulars as variable lists
function varTables(body) {
  const bl = parseBlocks(body);
  return bl.map((b) => {
    if (b.t === 'env' && b.name === 'tabular' && (b.args[0].match(/[lcrp]/g) || []).length === 2) return tableHtml(b.args[0], b.body, 'vars');
    return blocksHtml([b]);
  }).join('');
}

// Worked examples inside the theory: split into problem / solution pairs.
function workedHtml(title, body) {
  const re = /\\textbf\{(Problem[^}]*|Solution[^}]*)\}/g;
  const marks = []; let m;
  while ((m = re.exec(body))) marks.push({ kind: m[1].startsWith('Problem') ? 'p' : 's', label: m[1], at: m.index, end: re.lastIndex });
  if (!marks.length || !marks.some((x) => x.kind === 's')) return box('worked', title, blocksHtml(parseBlocks(body)));
  let h = `<div class="box worked"><div class="box-t">${inline(title)}</div>`;
  for (let n = 0; n < marks.length; n++) {
    const seg = body.slice(marks[n].end, n + 1 < marks.length ? marks[n + 1].at : body.length);
    const label = inline(marks[n].label.replace(/\.$/, ''));
    if (marks[n].kind === 'p') h += `<div class="wk-p"><span class="wk-l">${label}.</span> ${blocksHtml(parseBlocks(seg)).replace(/^<p>/, '').replace(/<\/p>$/, '')}</div>`;
    else h += `<button class="reveal" data-act="reveal">Show solution</button><div class="wk-s" hidden><span class="wk-l">Solution.</span> ${blocksHtml(parseBlocks(seg)).replace(/^<p>/, '').replace(/<\/p>$/, '')}</div>`;
  }
  return h + '</div>';
}

// ---------------------------------------------------------------- preamble macros (for KaTeX)

export function preambleMacros(pre) {
  const macros = {};
  const re = /\\(?:re)?newcommand\s*\{\\([A-Za-z]+)\}\s*\{/g; let m;
  while ((m = re.exec(pre))) {
    const g = readGroup(pre, m.index + m[0].length - 1, false);
    if (g && !/[#]/.test(g[0]) && !['dayheader'].includes(m[1])) macros['\\' + m[1]] = g[0];
  }
  return macros;
}

export { readGroup, readOpt, splitTop, findEnd };
export { splitItems as splitListItems };
export function setContext(c) { CTX = c; }
