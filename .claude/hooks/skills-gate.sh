#!/usr/bin/env bash
# SubagentStart: adds to an agent of .claude/agents/ the body of each injected skill, then the skills contract.
# SubagentStop: blocks once when the hand-back has no Skills: section or the section has no line for a default skill, and
# for writer, with humanizer installed, when a .md file it wrote with Edit or Write got no whole Read after the last edit
# (no limit, no offset past 1), or when it wrote one and its humanizer line says the pass was not run.
# Default skills: the agent file's skills: line, plus its injected ones: each copied skill (skills-lock.json) its body cites
# by path whose frontmatter sets disable-model-invocation: true, which skills: cannot preload. One not on disk is named at
# start with the command that installs it, and needs no line at stop.
# An agent whose file does not hold the exact line "name: <agent_type>" (a built-in agent) exits 0 silently.
set -euo pipefail

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
# The script comes on descriptor 3: standard input holds the payload.
python3 /dev/fd/3 "$root" 3<<'PY'
import json, os, re, sys

root = sys.argv[1]
payload = json.load(sys.stdin)
agent = payload.get('agent_type') or ''


def split(path):
    with open(os.path.join(root, path), encoding='utf-8') as f:
        _, head, body = f.read().split('---\n', 2)
    return head, body.strip()


agent_file = f'.claude/agents/{agent}.md'
if not re.fullmatch(r'[\w-]+', agent) or not os.path.exists(os.path.join(root, agent_file)):
    sys.exit(0)
head, body = split(agent_file)
if f'name: {agent}' not in head.splitlines():
    sys.exit(0)

line = re.search(r'^skills:[ \t]*(.+)$', head, re.M)
defaults = [s.strip() for s in line.group(1).split(',')] if line else []
with open(os.path.join(root, 'skills-lock.json'), encoding='utf-8') as f:
    copied = json.load(f)['skills']
cited = [name for name in re.findall(r'\.claude/skills/([\w-]+)/SKILL\.md', body) if name in copied]
absent = [name for name in dict.fromkeys(defaults + cited) if not os.path.exists(os.path.join(root, f'.claude/skills/{name}/SKILL.md'))]
defaults = [name for name in defaults if name not in absent]
injected = {}
for name in cited:
    if name not in absent and name not in injected:
        skill_head, skill_body = split(f'.claude/skills/{name}/SKILL.md')
        if 'disable-model-invocation: true' in skill_head.splitlines():
            injected[name] = skill_body
defaults += [name for name in injected if name not in defaults]
if not defaults and not absent:
    sys.exit(0)

if payload.get('hook_event_name') == 'SubagentStart':
    contract = (
        f'These skills are already loaded and in force: {", ".join(defaults)}. None needs a tool call. '
        + ('Where caveman and ultracave differ, ultracave governs the hand-back. ' if {'caveman', 'ultracave'} <= set(defaults) else '')
        + 'End the hand-back with a `Skills:` section, one line per skill above, '
        'each opening with the skill\'s name, then what it was applied to and the result.'
    ) if defaults else ''
    install = f'These skills are not installed: {", ".join(absent)}. Hand back `pnpm skills:install`, which installs them.' if absent else ''
    context = '\n\n'.join(filter(None, [*injected.values(), contract, install]))
    print(json.dumps({'hookSpecificOutput': {'hookEventName': 'SubagentStart', 'additionalContext': context}}))
    sys.exit(0)

if payload.get('stop_hook_active') or not defaults:
    sys.exit(0)

problems = []
lines = {}
parts = re.split(r'^[ \t#*_`-]*Skills(?:[*_`]*:[*_`]*|[*_`]*[ \t]*$)', payload.get('last_assistant_message') or '', flags=re.M)
if len(parts) == 1:
    problems.append(f'The hand-back has no `Skills:` section. It takes one line for each of: {", ".join(defaults)}.')
else:
    lines = {s: re.search(rf'^(?:[\s>|*_`+#-]|\d+[.)])*{re.escape(s)}(?![\w-])[\s*_`:]*(.*)', parts[-1], re.M | re.I) for s in defaults}
    missing = [s for s, line in lines.items() if not line]
    if missing:
        problems.append(f'The `Skills:` section has no line for: {", ".join(missing)}.')

if agent == 'writer' and 'humanizer' not in absent:
    calls, failed = {}, set()
    with open(payload['agent_transcript_path'], encoding='utf-8') as f:
        for entry in map(json.loads, f):
            content = (entry.get('message') or {}).get('content')
            for block in content if isinstance(content, list) else []:
                if block.get('type') == 'tool_use':
                    # A transcript can repeat a call: the first position counts.
                    calls.setdefault(block['id'], block)
                elif block.get('type') == 'tool_result' and block.get('is_error'):
                    failed.add(block['tool_use_id'])
    unread = {}
    for call_id, call in calls.items():
        path = call['input'].get('file_path') or ''
        if call_id in failed or not path.endswith('.md'):
            continue
        if call['name'] in ('Edit', 'Write'):
            unread[path] = True
        elif call['name'] == 'Read' and path in unread and 'limit' not in call['input'] and str(call['input'].get('offset', 0)) in ('0', '1'):
            unread[path] = False
    skipped = [path for path, pending in unread.items() if pending and os.path.exists(path)]
    if skipped:
        problems.append(
            'These files got no whole Read after the last edit: ' + ', '.join(skipped)
            + '. Run the `humanizer` file-mode pass on each: Read it whole, no offset and no limit, and rewrite what matches its patterns.'
        )

    admitted = lines.get('humanizer')
    if any(map(os.path.exists, unread)) and admitted and re.search(r"not run|didn['\u2019]t run|skipped", admitted[1], re.I):
        problems.append(
            'The `humanizer` line says its pass was not run, and a markdown file was written. Run the file-mode pass now, '
            'a short or factual edit included, and report what it changed.'
        )

if problems:
    # The caller receives the last message alone.
    problems.append('Then send the whole hand-back again, its `Skills:` section last.')
    print(json.dumps({'decision': 'block', 'reason': ' '.join(problems)}))
PY
