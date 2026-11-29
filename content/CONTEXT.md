# Science Bowl Study Materials — Context for Building an Interactive Learning Site

## Goal
Turn these LaTeX handouts into a website with interactive lessons, where quizzes are interleaved with the reading. The handouts were written to prepare one student for the **Berkeley Science Bowl (Dec 5, 2026)**. The student covers most categories for his team (everything except chemistry): physics, Earth & space, some biology, some math, and the Energy category.

## The learning method (the site should enforce this loop)
The student finds rereading too passive and writing notes too slow. Each section follows this loop:

1. **Read to answer**: 2–4 target questions shown *before* the section, so he reads with a purpose.
2. **Theory**: textbook-style and detailed. Assumes no background. Every formula gets a variable table plus a "What the formula says" explanation.
3. **Close and recall**: prompts he answers out loud from memory, then checks. On the site, hide the theory and reveal it afterward.
4. **Check yourself**: questions in Science Bowl format, either **W/X/Y/Z multiple choice** or **short answer**. Misses get **starred**.
5. **Summary sheet**: one page per handout that acts as his notes. Before the competition he rereads only the summary and his starred items.

Newer handouts (Optics, Gravitation) replace "Check yourself" with **worked example pages**: 2–3 problems with blank work space, with solutions on the *next page* so he tries first and flips after. On the site, use a "try it, then reveal solution" interaction.

Concepts matter as much as facts. Recall prompts mix "what is X" with "why/derive/explain" questions.

## Student preferences
- Clean, plain, uncluttered design. It should not look AI-generated.
- He likes detail in the theory, but wants study aids (summaries, cheat sheets) terse.
- For math, show hints before full solutions.
- Science Bowl format: multiple choice uses W, X, Y, Z (not A–D). Short answers expect an exact term or number.

## Files
| File | Topic | Structure |
|---|---|---|
| `day01.tex` | Photons & quantum light: EM waves, photons, blackbody, photoelectric effect, Compton, pair production | read-to-answer → theory → recall → MCQ quiz per section; summary; 15-Q final quiz; answer key |
| `day02.tex` | Stars: stellar structure, distance & magnitudes, OBAFGKM, HR diagram, stellar evolution, remnants, famous stars | same as Day 1 |
| `day03.tex` | Electrostatics: charge, Coulomb, field, Gauss, potential, capacitors | same as Day 1 |
| `optics.tex` | Optics, complete: nature of light, plane/curved mirrors, refraction, lenses/eye/instruments, wave optics & polarization | theory → recall → example pages (22 problems) → solution pages; summary |
| `gravity.tex` | Gravitation & orbits (AP Physics C level): Newton's law, shell theorem, U & escape speed, circular orbits, Kepler's laws, orbit types/tides/Lagrange points | same as Optics (18 problems) |
| `sbstyle.tex` | Shared LaTeX preamble with colors and box styles | — |
| `pdf/` | Compiled PDFs of each handout | — |

## How to parse the LaTeX
Each handout `\input`s `sbstyle.tex`. Key macros and environments:

- `\section{...}` / `\subsection{...}`: lesson and sub-lesson boundaries.
- `readfor` env: the "Read to answer" target questions (an itemize).
- `recallbox` env: the "Close and recall" prompts (an enumerate).
- `keybox[Title]` env: key equations box. It usually holds a display equation plus a tabular of variable meanings.
- `tipbox[Title]` env: Science Bowl tips and rapid-fire facts.
- `exbox` env: worked example *inside the theory* (Days 1–3).
- `quizbox[Title]` env: a quiz block. Inside it:
  - `\q{question text}` is a numbered question. A global counter `qn` runs continuously through a handout's section quizzes and resets for the final quiz.
  - `\mc{W}{X}{Y}{Z}` gives the four MC options for the preceding `\q`.
  - `\sa` marks the preceding `\q` as short answer.
- **Answer key** (Days 1–3): an unnumbered `\section*{Answer key}` at the end. Its `enumerate` items match the quiz numbering in order, with section quizzes first and then the final quiz. Format: `Letter. one-line explanation`, or just the answer for short answer.
- `example{Title}` env (Optics, Gravitation): a practice problem. The title gives the type ("Calculation", "Short answer", "Multiple choice").
- `solbox{Solution N}` env: the solution to Example N. `\ans{...}` gives the final answer.
- `\probpage{...}` / `\solpage{...}`: page breaks between problems and solutions.
- `summarybox[Title]` env: the summary sheet.
- `\term{x}` is a bolded key term. Collect these into a glossary or flashcard list if useful.
- Diagrams are TikZ/pgfplots. Re-create them as SVG, or render the PDFs' figures. They include ray diagrams, the HR diagram, blackbody curves, orbit ellipses, field lines and circuit symbols.

## Suggested site features (the student asked for interactive lessons with quizzes in between)
- One lesson per `\section`. Show the read-to-answer box first, then the theory in chunks.
- Recall step: a "hide content" mode with recall prompts and a "show answer / reveal section" button.
- Inline quizzes after each section: W/X/Y/Z buttons with instant feedback and the answer-key explanation. Short-answer questions get a text box plus a reveal.
- Example problems: show the problem with a "Show hint" option where natural, then "Reveal solution".
- **Star/miss tracking** that persists (local storage is fine). Add a "review my starred items" mode.
- A summary-sheet page per handout. Add a final-quiz mode per handout, and possibly a mixed timed round across all topics in buzzer style.
- Render math with KaTeX or MathJax.

## Topics not yet written (from the original daily plan)
Modern physics (Bohr atom/spectra/de Broglie, special relativity, nuclear, particle physics), circuits, magnetism, induction & EM waves, minerals & rocks, plate tectonics/earthquakes, meteorology, galaxies & cosmology, solar system, oceanography & geologic time, thermodynamics & waves, the Energy category, biology quick hits, Science Bowl–style math. New handouts in the same format may be added later, so the site should make it easy to drop in another `.tex` file.
