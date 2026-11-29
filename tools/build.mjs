// Build docs/data/content.js from the LaTeX handouts listed in content/lessons.json.
//   node tools/build.mjs
// To add a handout: drop the .tex file in content/ and add an entry to content/lessons.json.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import katex from 'katex';
import {
  stripComments, parseBlocks, blocksHtml, inline, listItemsHtml, esc, preambleMacros,
  setFigureHook, setContext, warnings, termsFound, readGroup, splitItems,
} from './tex.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CONTENT = path.join(ROOT, 'content');
const DOCS = path.join(ROOT, 'docs');
const manifest = JSON.parse(fs.readFileSync(path.join(CONTENT, 'lessons.json'), 'utf8'));
const WIDGET_SRC = fs.readFileSync(path.join(ROOT, 'docs', 'assets', 'widgets.js'), 'utf8');
const figspec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'figspec.json'), 'utf8'));

const errors = [];
const err = (m) => errors.push(m);

const questions = {};   // id -> question
const problems = {};    // id -> problem
const lessons = [];

const LETTERS = ['W', 'X', 'Y', 'Z'];
const BASE_MACROS = { '\\term': '\\textbf{#1}', '\\Me': 'M_{\\oplus}', '\\Re': 'R_{\\oplus}' };

function cleanText(html) { return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); }

// "Rayleigh--Jeans law." -> "Rayleigh–Jeans law"; strips trailing period and parenthetical notes
function shortAnswer(html) {
  let t = html.replace(/\s*\([^)]*\)\s*\.?\s*$/, '').replace(/\.\s*$/, '').trim();
  return t;
}

for (const entry of manifest.lessons) {
  const file = path.join(CONTENT, entry.file);
  if (!fs.existsSync(file)) { err(`missing ${entry.file}`); continue; }
  setContext(entry.file);
  const raw = stripComments(fs.readFileSync(file, 'utf8'));
  const bi = raw.indexOf('\\begin{document}'), ei = raw.indexOf('\\end{document}');
  const pre = raw.slice(0, bi), body = raw.slice(bi + '\\begin{document}'.length, ei);
  const macros = preambleMacros(pre);
  const id = entry.id;
  const figmap = entry.figures || {};
  let tikzN = 0;

  setFigureHook((kind, payload) => {
    let key;
    if (kind === 'tikz') { tikzN++; key = `${id}-${tikzN}`; }
    else key = payload.trim();
    const spec = { ...(figmap[key] || {}) };
    if (kind === 'sitefig' && !spec.svg && !spec.widget) spec.svg = key;
    if (kind === 'widget' && !spec.widget) spec.widget = key;
    for (const w of [spec.svg, spec.widget].filter(Boolean)) if (!WIDGET_SRC.includes(`W['${w}']`) && !WIDGET_SRC.includes(`W.${w} =`)) err(`${entry.file}: widgets.js has no figure "${w}"`);
    const parts = [];
    const img = spec.image === false ? null : (figspec[key] ? `fig/${key}.webp` : (spec.image || null));
    if (spec.widget) parts.push(`<div class="widget" data-widget="${spec.widget}"></div>`);
    if (spec.svg) parts.push(`<div class="svgfig" data-svg="${spec.svg}"></div>`);
    if (img && !(spec.widget && spec.replace)) parts.push(`<button class="fig-img" data-act="zoom" aria-label="Enlarge figure"><img src="${img}" alt="${esc(spec.alt || '')}" loading="lazy"></button>`);
    if (!parts.length) { err(`${entry.file}: no figure for ${key}`); return ''; }
    const cap = spec.caption ? `<figcaption>${spec.caption}</figcaption>` : '';
    return `<figure class="fig" data-fig="${key}">${parts.join('')}${cap}</figure>`;
  });

  const nodes = parseBlocks(body);
  const L = {
    id, file: entry.file, unit: entry.unit, short: entry.short, pdf: entry.pdf || null, isNew: !!entry.isNew,
    title: entry.short, kicker: '', topics: '', intro: '', sections: [], summary: null, final: [], finalMinutes: null,
    macros: { ...BASE_MACROS, ...macros }, terms: [],
  };
  let mode = 'intro', sec = null, quizN = 0, finalN = 0, skipNextList = false;
  const answerKey = { sec: [], final: [] };
  const exByNum = {};
  const termStart = termsFound.length;

  const pushBlock = (b) => {
    if (mode === 'intro') {
      if (b.t === 'p' && /^\\textbf\{How to use/.test(b.tex)) { skipNextList = true; return; }
      if (skipNextList && b.t === 'env' && (b.name === 'enumerate' || b.name === 'itemize')) { skipNextList = false; return; }
      L.intro += blocksHtml([b]);
    } else if (mode === 'section') sec.html += blocksHtml([b]);
    else if (mode === 'final' && b.t === 'p') {
      const m = b.tex.match(/aim for (\d+) minutes/); if (m) L.finalMinutes = +m[1];
    }
  };

  function parseQuiz(qbody, target) {
    const qn = parseBlocks(qbody);
    let cur = null;
    for (const n of qn) {
      if (n.t === 'cmd' && n.name === 'setcounter') continue;
      if (n.t === 'cmd' && n.name === 'q') {
        const isFinal = target === 'final';
        const num = isFinal ? ++finalN : ++quizN;
        const qid = `${id}-${isFinal ? 'f' : 'q'}${num}`;
        cur = { id: qid, lesson: id, sec: isFinal ? null : sec.num, final: isFinal, num, type: 'sa', stem: inline(n.args[0]), choices: null, answer: null, accept: [], explain: '' };
        questions[qid] = cur;
        if (isFinal) L.final.push(qid); else sec.quiz.push(qid);
        continue;
      }
      if (!cur) { if (n.t === 'p' && !n.tex.trim()) continue; err(`${entry.file}: content in quizbox before \\q`); continue; }
      if (n.t === 'cmd' && n.name === 'mc') { cur.type = 'mc'; cur.choices = n.args.map(inline); }
      else if (n.t === 'cmd' && n.name === 'sa') cur.type = 'sa';
      else if (n.t === 'cmd' && n.name === 'accept') cur.accept.push(...n.args[0].split(';').map((x) => x.trim()).filter(Boolean));
      else if (n.t === 'cmd' && n.name === 'key') {
        const a = n.args[0].trim();
        if (cur.type === 'mc') cur.answer = a.toUpperCase();
        else cur.answer = inline(a);
        cur.explain = inline(n.args[1]);
      } else if (n.t === 'p' || n.t === 'dm') cur.stem += (n.t === 'dm' ? `<div class="dm">${esc(n.tex)}</div>` : ' ' + inline(n.tex));
      else err(`${entry.file}: unexpected ${n.t} ${n.name || ''} in quizbox`);
    }
  }

  // A recall prompt, optionally followed by auto-graded checks (\ck, \cmc, \csa, \corder, \cmatch, \cblank, \numans, \key, \accept)
  function parseRecallItem(itemTex) {
    const idx = sec.recall.length;
    const prompt = []; const checks = []; let cur = null;
    const newCheck = (stem) => {
      const k = checks.length;
      const cid = `${id}-r${sec.num}-${idx + 1}${k ? String.fromCharCode(97 + k) : ''}`;
      cur = { id: cid, lesson: id, sec: sec.num, recall: true, prompt: idx, num: idx + 1, type: null, stem: stem || '', choices: null, answer: null, accept: [], explain: '' };
      if (questions[cid]) err(`duplicate ${cid}`);
      questions[cid] = cur; checks.push(cid);
    };
    for (const x of parseBlocks(itemTex)) {
      if (x.t !== 'cmd') { if (checks.length) err(`${entry.file} §${sec.num}: text after a recall check`); else prompt.push(x); continue; }
      const a = x.args;
      switch (x.name) {
        case 'ck': newCheck(inline(a[0])); break;
        case 'cmc': if (!cur) newCheck(''); cur.type = 'mc'; cur.choices = a.map(inline); break;
        case 'csa': if (!cur) newCheck(''); cur.type = 'sa'; break;
        case 'corder': if (!cur) newCheck(''); cur.type = 'order'; cur.items = a[0].split(';').map((t) => inline(t.trim())).filter(Boolean); cur.answer = 'order'; break;
        case 'cmatch': if (!cur) newCheck(''); cur.type = 'match'; cur.pairs = a[0].split(';').map((t) => t.trim()).filter(Boolean).map((t) => { const [l, r] = t.split('::'); if (r == null) err(`${cur.id}: match pair "${t}" needs ::`); return [inline(l.trim()), inline((r || '').trim())]; }); cur.answer = 'match'; break;
        case 'cblank': {
          if (!cur || cur.type) newCheck('');
          cur.type = 'blank'; cur.parts = []; let last = 0; const re = /\[\[([\s\S]+?)\]\]/g; let m;
          while ((m = re.exec(a[0]))) {
            if (m.index > last) cur.parts.push({ t: 'text', html: inline(a[0].slice(last, m.index)) });
            const alts = m[1].split('|').map((t) => t.trim());
            cur.parts.push({ t: 'blank', html: inline(alts[0]), alts: alts.map((t) => cleanText(inline(t))) });
            last = re.lastIndex;
          }
          if (last < a[0].length) cur.parts.push({ t: 'text', html: inline(a[0].slice(last)) });
          if (!cur.parts.some((p) => p.t === 'blank')) err(`${cur.id}: \\cblank has no [[blank]]`);
          cur.stem = cur.stem || cur.parts.map((p) => (p.t === 'text' ? p.html : '_____')).join(' ');
          cur.answer = 'blank'; break;
        }
        case 'numans': {
          if (!cur) newCheck('');
          const [label, tol] = (x.opt || '').split('@');
          cur.type = 'num'; cur.value = Number(a[0].trim()); cur.unit = a[1].trim() ? inline(a[1].trim()) : ''; cur.tol = tol ? +tol : 2; cur.label = label ? inline(label) : '';
          if (!Number.isFinite(cur.value)) err(`${cur.id}: bad number ${a[0]}`);
          cur.answer = String(cur.value); break;
        }
        case 'key': {
          if (!cur) { err(`${entry.file} §${sec.num}: \\key before \\ck`); break; }
          const k0 = a[0].trim();
          if (cur.type === 'mc') cur.answer = k0.toUpperCase(); else if (cur.type === 'sa') cur.answer = inline(k0);
          cur.explain = inline(a[1]); break;
        }
        case 'accept': if (cur) cur.accept.push(...a[0].split(';').map((t) => t.trim()).filter(Boolean)); break;
        default: err(`${entry.file} §${sec.num}: unexpected \\${x.name} in recall item`);
      }
    }
    for (const cid of checks) {
      const q = questions[cid];
      if (!q.type) err(`${cid}: check has no type`);
      if (q.type === 'mc' && !['W', 'X', 'Y', 'Z'].includes(q.answer)) err(`${cid}: needs \\key{W|X|Y|Z}`);
      if (q.type === 'sa' && !q.answer) err(`${cid}: short answer needs \\key{answer}{why}`);
    }
    sec.recall.push({ html: blocksHtml(prompt).replace(/^<p>([\s\S]*)<\/p>$/, '$1'), checks });
  }

  function parseExample(title, ebody) {
    const tt = cleanText(inline(title));
    const m = tt.match(/Example\s+(\d+)\s*(?:·\s*(.*))?$/);
    if (!m) { err(`${entry.file}: bad example title "${tt}"`); return; }
    const num = +m[1]; const kindLabel = (m[2] || 'Problem').trim();
    const kind = /multiple/i.test(kindLabel) ? 'mc' : /short/i.test(kindLabel) ? 'sa' : 'calc';
    const pid = `${id}-e${num}`;
    const p = { id: pid, lesson: id, sec: sec.num, num, kind, kindLabel, stem: '', choices: null, answer: null, hints: [], checks: [], level: null, solution: '', final: '' };
    for (const n of parseBlocks(ebody)) {
      if (n.t === 'cmd') {
        if (n.name === 'mc') { p.choices = n.args.map(inline); }
        else if (n.name === 'hint') p.hints.push(blocksHtml(parseBlocks(n.args[0])).replace(/^<p>([\s\S]*)<\/p>$/, '$1'));
        else if (n.name === 'numans') {
          const [label, tol] = (n.opt || '').split('@');
          const value = Number(n.args[0].trim());
          if (!Number.isFinite(value)) err(`${pid}: bad numans value ${n.args[0]}`);
          p.checks.push({ label: label ? inline(label.trim()) : '', value, unit: n.args[1].trim() ? inline(n.args[1].trim()) : '', tol: tol ? +tol : 2 });
        } else if (n.name === 'choice') {
          const options = n.args[0].split(';').map((t) => t.trim()).filter(Boolean);
          const answer = options.findIndex((o) => o === n.args[1].trim());
          if (answer < 0) err(`${pid}: \\choice answer "${n.args[1]}" is not one of the options`);
          p.checks.push({ type: 'choice', label: n.opt ? inline(n.opt.trim()) : '', options: options.map(inline), answer });
        } else if (n.name === 'level') p.level = +n.args[0];
        else if (n.name === 'sitefig' || n.name === 'widget') p.stem += blocksHtml([n]);
        else err(`${pid}: unexpected \\${n.name}`);
      } else p.stem += blocksHtml([n]);
    }
    if (problems[pid]) err(`duplicate ${pid}`);
    problems[pid] = p; exByNum[num] = p; sec.examples.push(pid);
  }

  function parseSolution(title, sbody) {
    const m = cleanText(inline(title)).match(/Solution\s+(\d+)/);
    if (!m) { err(`${entry.file}: bad solution title ${title}`); return; }
    const p = exByNum[+m[1]];
    if (!p) { err(`${entry.file}: solution ${m[1]} has no example`); return; }
    let h = '';
    for (const n of parseBlocks(sbody)) {
      if (n.t === 'cmd' && n.name === 'ans') p.final = inline(n.args[0]);
      else if (n.t === 'cmd' && n.name === 'hint') p.hints.push(inline(n.args[0]));
      else h += blocksHtml([n]);
    }
    p.solution = h;
    if (p.kind === 'mc') {
      const lm = cleanText(p.final).match(/^([WXYZ])\)/);
      if (lm) p.answer = lm[1]; else err(`${p.id}: MC solution lacks letter`);
    }
  }

  for (const n of nodes) {
    if (n.t === 'env' && n.name === 'tcolorbox' && mode === 'intro' && !L.kicker) {
      // title banner: {\small kicker}\\ {\LARGE\bfseries title}\\ {\small topics}
      const groups = []; let k = 0; const b = n.body.replace(/\\color\{[^}]*\}/g, '');
      while (k < b.length) { if (b[k] === '{') { const g = readGroup(b, k, false); groups.push(g[0]); k = g[1]; } else k++; }
      if (groups.length >= 2) {
        L.kicker = cleanText(inline(groups[0])); L.title = cleanText(inline(groups[1])); L.topics = inline(groups[2] || '');
      }
      continue;
    }
    if (n.t === 'cmd' && n.name === 'section') {
      const title = n.args[0];
      if (n.star && /Answer key/i.test(title)) { mode = 'key'; continue; }
      if (/^Summary sheet/i.test(title)) { mode = 'summary'; continue; }
      if (/^Final quiz/i.test(title)) { mode = 'final'; continue; }
      mode = 'section';
      sec = { num: L.sections.length + 1, title: inline(title), readfor: [], html: '', recall: [], quiz: [], examples: [] };
      L.sections.push(sec); continue;
    }
    if (n.t === 'cmd' && (n.name === 'probpage' || n.name === 'solpage' || n.name === 'setcounter')) continue;
    if (mode === 'key') {
      if (n.t === 'env' && n.name === 'multicols') {
        let target = 'sec';
        for (const kb of parseBlocks(n.body)) {
          if (kb.t === 'p' && /Final quiz/.test(kb.tex)) target = 'final';
          if (kb.t === 'env' && kb.name === 'enumerate') answerKey[target].push(...listItemsHtml(kb.body));
        }
      }
      continue;
    }
    if (n.t === 'env') {
      if (n.name === 'readfor' && sec) { sec.readfor = parseBlocks(n.body).filter((b) => b.t === 'env').flatMap((b) => listItemsHtml(b.body)); continue; }
      if (n.name === 'recallbox' && sec) {
        for (const lb of parseBlocks(n.body)) {
          if (lb.t !== 'env' || !['enumerate', 'itemize'].includes(lb.name)) continue;
          for (const itemTex of splitItems(lb.body)) parseRecallItem(itemTex);
        }
        continue;
      }
      if (n.name === 'quizbox') { parseQuiz(n.body, mode === 'final' ? 'final' : 'sec'); continue; }
      if (n.name === 'example') { parseExample(n.args[0], n.body); continue; }
      if (n.name === 'solbox') { parseSolution(n.args[0], n.body); continue; }
      if (n.name === 'summarybox') { L.summary = { title: inline(n.opt || 'Summary'), html: blocksHtml(parseBlocks(n.body)) }; continue; }
    }
    if (mode === 'summary' || mode === 'final') { pushBlock(n); continue; }
    pushBlock(n);
  }

  // apply answer key (handouts with a separate key section)
  const secQs = L.sections.flatMap((s) => s.quiz);
  if (answerKey.sec.length || answerKey.final.length) {
    if (answerKey.sec.length !== secQs.length) err(`${entry.file}: answer key has ${answerKey.sec.length} section answers for ${secQs.length} questions`);
    if (answerKey.final.length !== L.final.length) err(`${entry.file}: answer key has ${answerKey.final.length} final answers for ${L.final.length} questions`);
    const apply = (qid, item) => {
      const q = questions[qid]; if (!q || !item) return;
      const t = cleanText(item);
      if (q.type === 'mc') {
        const m = t.match(/^([WXYZ])\.\s*([\s\S]*)$/);
        if (!m) { err(`${qid}: key "${t}" lacks a letter`); return; }
        if (!q.answer) q.answer = m[1];
        if (!q.explain) q.explain = item.replace(/^\s*[WXYZ]\.\s*/, '');
      } else {
        if (!q.answer) q.answer = shortAnswer(item);
        if (!q.explain) {
          // keep only what the key adds beyond the bare answer, e.g. "(about 73% by mass)"
          q.explain = item.startsWith(q.answer) ? item.slice(q.answer.length).trim() : item;
          if (/^\s*\.?\s*$/.test(cleanText(q.explain))) q.explain = '';
          q.explain = q.explain.replace(/\.\s*$/, '');
        }
      }
    };
    secQs.forEach((qid, i) => apply(qid, answerKey.sec[i]));
    L.final.forEach((qid, i) => apply(qid, answerKey.final[i]));
  }
  for (const qid of [...secQs, ...L.final]) {
    const q = questions[qid];
    if (!q.answer) err(`${qid}: no answer`);
    if (q.type === 'mc' && !LETTERS.includes(q.answer)) err(`${qid}: answer "${q.answer}" is not W/X/Y/Z`);
    if (q.type === 'mc' && (!q.choices || q.choices.length !== 4)) err(`${qid}: needs 4 choices`);
  }
  for (const s of L.sections) for (const pid of s.examples) {
    const p = problems[pid];
    if (!p.solution && !p.final) err(`${pid}: no solution`);
    if (p.kind === 'mc' && !p.answer) err(`${pid}: no MC answer`);
  }
  L.terms = [...new Set(termsFound.slice(termStart).map(cleanText))];
  lessons.push(L);
}

// ---------------------------------------------------------------- validate math with KaTeX
let mathCount = 0;
const checkMath = (html, where, macros) => {
  const re = /<(span|div) class="(m|dm)">([\s\S]*?)<\/\1>/g; let m;
  while ((m = re.exec(html))) {
    mathCount++;
    const tex = m[3].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    try { katex.renderToString(tex, { throwOnError: true, displayMode: m[2] === 'dm', macros: { ...macros } }); }
    catch (e) { err(`${where}: KaTeX: ${e.message.split('\n')[0]} in "${tex.slice(0, 80)}"`); }
  }
};
for (const L of lessons) {
  checkMath(L.intro + (L.summary?.html || ''), L.id, L.macros);
  for (const s of L.sections) checkMath(s.html + s.readfor.join('') + s.recall.map((r) => r.html).join('') + s.title, `${L.id} §${s.num}`, L.macros);
}
for (const q of Object.values(questions)) checkMath(q.stem + (q.choices || []).join('') + q.explain + (q.answer || '') + (q.items || []).join('') + (q.pairs || []).flat().join('') + (q.parts || []).map((p) => p.html).join('') + (q.unit || ''), q.id, lessons.find((l) => l.id === q.lesson).macros);
for (const p of Object.values(problems)) checkMath(p.stem + (p.choices || []).join('') + p.solution + p.final + p.hints.join('') + p.checks.map((c) => (c.label || '') + (c.unit || '') + (c.options || []).join('')).join(''), p.id, lessons.find((l) => l.id === p.lesson).macros);

// ---------------------------------------------------------------- write output
const data = { built: new Date().toISOString(), units: manifest.units, event: manifest.event, lessons, questions, problems };
const js = '/* generated by tools/build.mjs; do not edit */\nwindow.SB_DATA = ' + JSON.stringify(data).replace(/</g, '\\u003c') + ';\n';
fs.mkdirSync(path.join(DOCS, 'data'), { recursive: true });
fs.writeFileSync(path.join(DOCS, 'data', 'content.js'), js);

// service worker precache list
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const st = fs.statSync(p); if (st.isDirectory()) { if (f !== 'pdf') walk(p); } else if (!/\.(map|md)$|^sw\.js$|LICENSE/.test(f)) files.push(path.relative(DOCS, p).split(path.sep).join('/')); } };
walk(DOCS);
const hash = crypto.createHash('sha1');
for (const f of files.sort()) hash.update(f + fs.readFileSync(path.join(DOCS, f)).length + crypto.createHash('sha1').update(fs.readFileSync(path.join(DOCS, f))).digest('hex'));
const version = hash.digest('hex').slice(0, 10);
const swTpl = fs.readFileSync(path.join(ROOT, 'tools', 'sw.template.js'), 'utf8');
fs.writeFileSync(path.join(DOCS, 'sw.js'), swTpl.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')], null, 0)));

// ---------------------------------------------------------------- report
const nq = Object.keys(questions).length, np = Object.keys(problems).length;
console.log(`lessons ${lessons.length} · questions ${nq} · problems ${np} · math ${mathCount} · ${(js.length / 1024).toFixed(0)} KB · sw ${version}`);
for (const L of lessons) {
  const qs = L.sections.reduce((a, s) => a + s.quiz.length, 0), ex = L.sections.reduce((a, s) => a + s.examples.length, 0);
  const rc = L.sections.reduce((a, s) => a + s.recall.length, 0), rk = L.sections.reduce((a, s) => a + s.recall.filter((r) => r.checks.length).length, 0);
  console.log(`  ${L.id.padEnd(11)} §${L.sections.length}  recall ${rk}/${rc}  quiz ${qs}  final ${L.final.length}  problems ${ex}`);
}
if (warnings.length) { console.log('\nwarnings:'); for (const w of warnings) console.log('  ' + w); }
if (errors.length) { console.log('\nerrors:'); for (const e of errors) console.log('  ' + e); process.exitCode = 1; }
