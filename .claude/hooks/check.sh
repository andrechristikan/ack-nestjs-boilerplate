#!/usr/bin/env bash
# Harness check, run by ack-harness, the harness agent, and reader, never as a hook. Prints one line per defect and
# exits 1 when it printed any: JSON, hook syntax and exec bits, the hook files settings.json names, the answers of guard-bash.sh,
# guard-write.sh, and jev.sh guard to the cases of .claude/evals/ (payloads, never run), the Jev off block, frontmatter, word budgets, the Copilot
# digest's character limit, the path-scoped rules binding one src file (.claude/rules/harness.md), all-caps emphasis, retired names, cited paths, and the copied-skill lock.
# Copied skills (skills-lock.json) are checked for presence only: their text is not ours to hold to these rules.
set -uo pipefail

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
cd "$root" || exit 1
fail=0
bad() { echo "$1"; fail=1; }

for f in .claude/settings.json .claude/hooks/*.json .mcp.json skills-lock.json; do
    python3 -c 'import json, sys; json.load(open(sys.argv[1]))' "$f" 2>/dev/null || bad "$f: not valid JSON"
done

for f in .claude/hooks/*.sh; do
    bash -n "$f" 2>/dev/null || bad "$f: bash -n fails"
    [ -x "$f" ] || bad "$f: not executable"
done

jev_tmp=$(mktemp -d) && trap 'rm -rf "$jev_tmp"' EXIT && echo '{}' >"$jev_tmp/item.json"
for want in 'decision|owner (off).' 'phase|/ack-design' 'answer|owner (off).' 'eval|off.'; do
    IFS='|' read -r mode line <<<"$want"
    env JEV_ROUTER_ENABLED=false bash .claude/hooks/jev.sh "$mode" "$jev_tmp/item.json" "$jev_tmp/item.json" | grep -qxF "$line" \
        || bad ".claude/hooks/jev.sh: $mode with JEV_ROUTER_ENABLED=false does not print $line"
done
[ -e "$jev_tmp/jev.jsonl" ] && bad ".claude/hooks/jev.sh: a call with JEV_ROUTER_ENABLED=false appends to jev.jsonl"

python3 - <<'PY' || fail=1
import fnmatch, glob, json, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

out = []
copied = json.load(open('skills-lock.json')).get('skills', {})
skills = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob('.claude/skills/*/SKILL.md'))

for name in sorted(copied):
    if name not in skills:
        out.append(f'skills-lock.json: {name} has no .claude/skills/{name}/SKILL.md: run pnpm skills:install')
    if not copied[name].get('commit'):
        out.append(f'skills-lock.json: {name} has no commit, so pnpm skills:install cannot restore it')
for name in skills:
    if name not in copied and not name.startswith('ack-'):
        out.append(f'.claude/skills/{name}: neither an ack-* skill nor in skills-lock.json')

for path in glob.glob('.claude/evals/*.jsonl'):
    for n, line in enumerate(open(path, encoding='utf-8'), 1):
        try:
            json.loads(line)
        except ValueError:
            out.append(f'{path}:{n}: not valid JSON')

for hook in sorted(set(re.findall(r'\.claude/hooks/[\w.-]+', open('.claude/settings.json', encoding='utf-8').read()))):
    if not os.path.exists(hook):
        out.append(f'.claude/settings.json: names {hook}, which does not exist')

# A case writes the project root as /repo. Its keys but expected and agent are the call's tool_input.
def guard(job):
    name, line = job
    tool_input = json.loads(line)
    expected, agent = tool_input.pop('expected'), tool_input.pop('agent')
    payload = {'tool_input': tool_input, **({'agent_type': agent} if agent else {})}
    run = subprocess.run(['bash', f'.claude/hooks/{name}.sh'], input=json.dumps(payload), capture_output=True, text=True,
                         env={**os.environ, 'CLAUDE_PROJECT_DIR': '/repo'})
    got = json.loads(run.stdout)['hookSpecificOutput']['permissionDecision'] if run.stdout else 'pass'
    if run.returncode or run.stderr:
        got = f'exit {run.returncode} {run.stderr.strip()}'
    return got == expected or f"{agent or 'session'}: expected {expected}, got {got}: {tool_input}"

# A case is a pin's text and the route jev.sh guard prints for it.
def guard_pin(job):
    case = json.loads(job[1])
    with tempfile.NamedTemporaryFile('w', suffix='.md', encoding='utf-8') as pin:
        pin.write(case['pin'])
        pin.flush()
        run = subprocess.run(['bash', '.claude/hooks/jev.sh', 'guard', pin.name], capture_output=True, text=True)
    route = re.match(r'<jev_guard>\n([a-z]+)', run.stdout)
    got = route.group(1) if route else f'exit {run.returncode} {run.stderr.strip()}'
    return got == case['expected'] or f"expected {case['expected']}, got {got}: {case['pin'].splitlines()[0]}"

with ThreadPoolExecutor(8) as pool:
    for name, judge in (('guard-bash', guard), ('guard-write', guard), ('guard-pin', guard_pin)):
        jobs = [(name, line) for line in open(f'.claude/evals/{name}.jsonl', encoding='utf-8')]
        out += [f'.claude/evals/{name}.jsonl:{n}: {answer}' for n, answer in enumerate(pool.map(judge, jobs), 1) if answer is not True]

budgets = [('.claude/CLAUDE.md', 1200), ('AGENTS.md', 1000), ('.github/copilot-instructions.md', 500)]
budgets += [(p, 1500) for p in glob.glob('.claude/rules/*.md')]
budgets += [(p, 900) for p in glob.glob('.claude/agents/*.md')]
budgets += [(p, 1300) for p in glob.glob('.claude/skills/ack-*/SKILL.md')]
budgets += [(p, 1000) for p in glob.glob('.claude/skills/ack-*/references/*.md') + glob.glob('.claude/references/*.md')]
ours = [p for p, _ in budgets] + glob.glob('.claude/hooks/*')

for path, limit in sorted(budgets):
    words = len(open(path, encoding='utf-8').read().split())
    if words > limit:
        out.append(f'{path}: {words} words, budget {limit}')
# A Copilot code review reads the first 4000 characters of the digest (.claude/rules/harness.md).
chars = len(open('.github/copilot-instructions.md', 'rb').read())
if chars >= 4000:
    out.append(f'.github/copilot-instructions.md: {chars} characters, budget under 4000')

for path in glob.glob('.claude/agents/*.md') + glob.glob('.claude/skills/ack-*/SKILL.md'):
    text = open(path, encoding='utf-8').read()
    if not text.startswith('---\n'):
        out.append(f'{path}: frontmatter does not open on line 1')
    elif not re.search(r'^description: >-$', text.split('---')[1], re.M):
        out.append(f'{path}: description is not a folded >- scalar')
for path in glob.glob('.claude/agents/*.md'):
    head = open(path, encoding='utf-8').read().split('---')[1]
    m = re.search(r'^skills:[ \t]*(.+)$', head, re.M)
    for s in (m.group(1).split(',') if m else []):
        if s.strip() not in skills:
            out.append(f'{path}: preloads {s.strip()}, which is not under .claude/skills/')

shout = re.compile('|'.join(['NEV' + 'ER', 'ALW' + 'AYS', 'MU' + 'ST', 'HA' + 'RD']))
retired = re.compile('|'.join([
    'ack-' + 'work', 'ack-' + 'debug', 'super' + 'powers', r'`explor' + 'er`',
    r'Agent: explor' + 'er', r'jev\.sh (rou' + 'te|follow' + 'up|lev' + 'el|cla' + 'ims)', 'caveman' + ':cave',
]))
cited = re.compile(r'(?<![\w/.-])((?:\.claude|\.github|docs|scripts|ci)/[\w./-]+\.(?:md|sh|jsonl?|ya?ml|ts|mjs))(?!\w)')

for path in sorted(set(ours)):
    for n, line in enumerate(open(path, encoding='utf-8').read().splitlines(), 1):
        if shout.search(line):
            out.append(f'{path}:{n}: all-caps emphasis')
        if retired.search(line):
            out.append(f'{path}:{n}: names a retired skill, agent, or mode')
        if path.endswith('.md'):
            for ref in cited.findall(line):
                # settings.local.json is the owner's, gitignored, and absent from a fresh clone
                if not os.path.exists(ref) and not ref.endswith('.local.json'):
                    out.append(f'{path}:{n}: cites {ref}, which does not exist')

# One src file is bound by at most 17 path-scoped rules and 14000 words of them (.claude/rules/harness.md).
def seg_match(pat, segs):
    if not pat:
        return not segs
    if pat[0] == '**':
        return any(seg_match(pat[1:], segs[i:]) for i in range(len(segs) + 1))
    return bool(segs) and fnmatch.fnmatchcase(segs[0], pat[0]) and seg_match(pat[1:], segs[1:])

def glob_match(g, path):
    if '/' not in g:
        return fnmatch.fnmatchcase(os.path.basename(path), g)
    return seg_match(g.split('/'), path.split('/'))

scoped = []
for rule in sorted(glob.glob('.claude/rules/*.md')):
    text = open(rule, encoding='utf-8').read()
    head = text.split('---')[1] if text.startswith('---\n') else ''
    head = head.split('paths:', 1)[1] if 'paths:' in head else ''
    globs = [m.strip('"\'') for m in re.findall(r'^\s+-\s+(.+?)\s*$', head, re.M)]
    if globs:
        scoped.append((rule, globs, len(text.split())))
tracked = subprocess.run(['git', 'ls-files', '--cached', '--others', '--exclude-standard', 'src'], capture_output=True, text=True).stdout.split('\n')
for f in tracked:
    if not f.endswith('.ts'):
        continue
    bound = [(rule, words) for rule, globs, words in scoped if any(glob_match(g, f) for g in globs)]
    total = sum(words for _, words in bound)
    if len(bound) > 17 or total > 14000:
        out.append(f'{f}: {len(bound)} scoped rules, {total} words, budget 17 rules / 14000 words')

print('\n'.join(out), end='\n' if out else '')
sys.exit(1 if out else 0)
PY

exit "$fail"
