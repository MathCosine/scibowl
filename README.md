# Science Bowl Prep

An interactive study site built from the Berkeley Science Bowl LaTeX handouts. Each lesson follows the handout method:

1. **Read to answer**: target questions shown before the section.
2. **Theory**, with the key-equation, tip and worked-example boxes. Worked examples hide their solutions until you tap.
3. **Close and recall**: hide the reading, answer the prompts out loud, mark each one *Got it* or *Shaky*.
4. **Check yourself**: W/X/Y/Z multiple choice and short answer with instant feedback. Misses are starred.
5. **Problems**: calculation problems with hints, auto-checked numeric answers and full solutions.

Other pages: a **problem bank** (filter by lesson, type and status), **review** (starred, missed, shaky recall), **rapid round** (timed toss-ups across lessons) and a **final quiz** and **summary sheet** per lesson. Progress is stored in the browser. The site works offline after the first visit and can be added to a phone's home screen.

## Layout

```
content/        LaTeX handouts (the source of truth) and lessons.json (order, units, figure mapping)
tools/          build.mjs + tex.mjs (LaTeX -> site data), figure extraction from the PDFs
docs/           the website served by GitHub Pages
  data/content.js   generated: do not edit by hand
  fig/              figures cropped from the handout PDFs
  pdf/              original handout PDFs
```

## Building

```bash
npm install
npm run build      # regenerates docs/data/content.js and docs/sw.js
npm run serve      # http://localhost:8080
```

The build checks every formula with KaTeX and every question for an answer, and fails with a list of problems if anything is off.

## Adding a handout

1. Put the `.tex` file in `content/`. It should `\input{sbstyle}` like the others.
2. Add an entry to `content/lessons.json` (`id`, `file`, `unit`, `short`, optional `pdf`).
3. Run `npm run build`.

The converter understands `\section`, `\subsection`, `readfor`, `recallbox`, `keybox`, `tipbox`, `exbox`, `quizbox` with `\q`/`\mc`/`\sa`, `example`/`solbox` with `\ans`, `summarybox`, a final quiz section, and an `Answer key` section. A few extra macros (defined as no-ops in `sbstyle.tex`, so PDFs still compile) feed the site:

| Macro | Where | What it does on the site |
|---|---|---|
| `\hint{...}` | in an `example` | hint revealed before the solution (repeatable) |
| `\numans[label]{2.26e8}{m/s}` | in an `example` | numeric answer box, checked to 2% (`[label@5]` for 5%) |
| `\level{1\|2\|3}` | in an `example` | Toss-up / Bonus / AP C tag |
| `\key{Y}{why}` | after `\mc` or `\sa` | inline answer and explanation (no separate answer key needed) |
| `\accept{alt; alt}` | after `\sa` | other accepted short answers |
| `\sitefig{name}`, `\widget{name}` | anywhere | hand-drawn or interactive figure from `docs/assets/widgets.js` |

TikZ figures can't be compiled here, so each `tikzpicture` is matched by position to an image in `docs/fig/` (cropped from the PDF with `tools/figures.py` and `tools/figspec.json`) or to a widget set in `lessons.json`.

## Publishing with GitHub Pages

Settings → Pages → *Deploy from a branch* → pick the branch and the `/docs` folder. The site is fully static.
