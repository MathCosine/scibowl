"""Insert "Check yourself" quiz boxes and a final quiz into a handout.

    python3 tools/insert_quizzes.py content/optics.tex quizzes.txt

quizzes.txt:
    @after-recall 2          quiz box placed right after the 2nd recall box
    \\q{...}\\mc{...}{...}{...}{...}\\key{X}{...}
    @after-text Some unique text in the file
    ...
    @final 7                 final quiz section (aim for 7 minutes) before \\end{document}
    ...
"""
import re
import sys

tex_path, quiz_path = sys.argv[1], sys.argv[2]
s = open(tex_path).read()
blocks = []
for line in open(quiz_path).read().splitlines():
    if not line.strip() or line.lstrip().startswith('#'):
        continue
    if line.startswith('@'):
        kind, _, arg = line[1:].partition(' ')
        blocks.append([kind, arg.strip(), []])
    else:
        blocks[-1][2].append(line)


def quizbox(lines, title=None):
    head = '\\begin{quizbox}' + (f'[{title}]' if title else '')
    return '\n' + head + '\n' + '\n'.join(lines) + '\n\\end{quizbox}\n'


inserts = []  # (position, text)
for kind, arg, lines in blocks:
    if kind == 'after-recall':
        ends = [m.end() for m in re.finditer(r'\\end\{recallbox\}', s)]
        inserts.append((ends[int(arg) - 1], '\n' + quizbox(lines)))
    elif kind == 'after-text':
        i = s.index(arg)
        j = s.index('\n', i)
        # move past the end of the environment that contains the marker, if any
        k = s.find('\\end{tipbox}', i)
        pos = k + len('\\end{tipbox}') if k >= 0 and k - i < 6000 else j
        inserts.append((pos, '\n' + quizbox(lines)))
    elif kind == 'final':
        text = ('\n\\newpage\n\\section{Final quiz}\nMixed and timed: aim for ' + arg +
                ' minutes. Short-answer questions need an exact term or number.\n' +
                quizbox(['\\setcounter{qn}{0}'] + lines, 'Final quiz'))
        inserts.append((s.rindex('\\end{document}'), text + '\n'))
    else:
        sys.exit('unknown block ' + kind)

for pos, text in sorted(inserts, reverse=True):
    s = s[:pos] + text + s[pos:]
open(tex_path, 'w').write(s)
print(f'{tex_path}: inserted {len(inserts)} blocks')
