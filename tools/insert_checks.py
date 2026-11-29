"""Insert auto-graded recall checks into a handout's recall boxes.

    python3 tools/insert_checks.py content/day01.tex checks.txt

checks.txt format (one block per recall box, in order; lines are appended to that item):
    @1
    1 \\ck{...}\\cmc{...}{...}{...}{...}\\key{X}{...}
    2 \\ck{...}\\corder{a; b; c}\\key{}{...}
    @2
    ...
Items that already contain a \\ck or \\cblank are left alone.
"""
import re
import sys

tex_path, checks_path = sys.argv[1], sys.argv[2]
s = open(tex_path).read()

blocks = {}
cur = None
for line in open(checks_path).read().splitlines():
    if not line.strip() or line.lstrip().startswith('#'):
        continue
    m = re.match(r'@(\d+)\s*$', line)
    if m:
        cur = int(m.group(1)); blocks[cur] = {}; continue
    m = re.match(r'(\d+)\s+(.*)$', line)
    if not m or cur is None:
        sys.exit(f'bad line: {line[:60]}')
    blocks[cur].setdefault(int(m.group(1)), []).append(m.group(2))

out = []
pos = 0
box = 0
for m in re.finditer(r'\\begin\{recallbox\}(.*?)\\end\{recallbox\}', s, re.S):
    box += 1
    body = m.group(1)
    if box in blocks:
        starts = [x.start() for x in re.finditer(r'\\item(?![A-Za-z])', body)]
        endenum = body.rfind('\\end{enumerate}')
        bounds = starts + [endenum]
        new_body = body[:starts[0]]
        for i in range(len(starts)):
            item = body[bounds[i]:bounds[i + 1]]
            n = i + 1
            if n in blocks[box] and '\\ck{' not in item and '\\cblank{' not in item:
                item = item.rstrip('\n') + '\n' + '\n'.join(blocks[box][n]) + '\n'
            new_body += item
        new_body += body[endenum:]
        extra = set(blocks[box]) - set(range(1, len(starts) + 1))
        if extra:
            sys.exit(f'box {box}: no item(s) {sorted(extra)}')
        body = new_body
    out.append(s[pos:m.start(1)] + body)
    pos = m.end(1)
out.append(s[pos:])
missing = set(blocks) - set(range(1, box + 1))
if missing:
    sys.exit(f'no recall box(es) {sorted(missing)}')
open(tex_path, 'w').write(''.join(out))
print(f'{tex_path}: {box} recall boxes, filled {sum(len(v) for v in blocks.values())} items')
