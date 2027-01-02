#!/usr/bin/env bash
# Run by the ack-trace mod (.claude/skills/ack-trace/), never as a settings hook: a settings hook's message opens with the
# name of its event. Standard input is the SubagentStop or Stop payload.
# Prints one block of what the agent, or the session since its last Stop, had in context, built from its transcript: the
# rules, ADRs, and skills whose whole text entered it, and the rules its dispatch pasted that did not. Appends the same
# record to .scratch/trace.jsonl. Prints nothing for an agent with no type (an internal one) and for a session that read
# no path-scoped rule, ADR, or skill.
# State: the byte each session's last Stop reached, under ${TMPDIR:-/tmp}/claude-trace/, never under the repository.
set -euo pipefail

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
# The script comes on descriptor 3: standard input holds the payload.
python3 /dev/fd/3 "$root" 3<<'PY'
import glob, json, os, re, sys, time

root = sys.argv[1]
payload = json.load(sys.stdin)
general = {'layering', 'cross-module', 'null-safety', 'naming', 'discipline'}


def text_of(content):
    if isinstance(content, str):
        return content
    return '\n'.join(text_of(b.get('text') or b.get('content') or '') for b in content or [] if isinstance(b, dict))


def body(path):
    with open(path, encoding='utf-8') as f:
        text = f.read()
    return (text.split('---\n', 2)[2] if text.startswith('---\n') else text).strip()


def scan(path, start=0):
    """The repository files whose whole text entered the context from byte start on, the first user text, and the end byte."""
    patterns = ('.claude/rules/*.md', 'docs/adr/*.md', '.claude/skills/*/SKILL.md')
    bodies = {os.path.relpath(p, root): body(p) for pattern in patterns for p in glob.glob(os.path.join(root, pattern))}
    found, reads, prompt = set(), {}, None
    with open(path, encoding='utf-8', errors='replace') as f:
        f.seek(start)
        while line := f.readline():
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            attachment = entry.get('attachment') or {}
            kind = attachment.get('type')
            content = (entry.get('message') or {}).get('content')
            text = ''
            if kind == 'nested_memory':
                found.add(os.path.relpath(attachment['path'], root))
            elif kind == 'instructions':
                found.update(os.path.relpath(item['path'], root) for item in attachment['files'])
            elif kind == 'hook_additional_context':
                text = '\n'.join(attachment['content'])
            elif entry.get('type') == 'user':
                # A Read result numbers its lines.
                text = re.sub(r'^ *\d+\t', '', text_of(content), flags=re.M)
                prompt = text if prompt is None else prompt
                # A failed Read put no text in context.
                for b in content if isinstance(content, list) else []:
                    if b.get('type') == 'tool_result' and b.get('is_error'):
                        reads.pop(b['tool_use_id'], None)
            elif entry.get('type') == 'assistant' and isinstance(content, list):
                # A file the agent edits after reading it no longer matches its text on disk.
                reads.update(
                    (b['id'], os.path.relpath(b['input']['file_path'], root)) for b in content
                    if b.get('type') == 'tool_use' and b['name'] == 'Read' and 'file_path' in b['input'] and not {'offset', 'limit'} & b['input'].keys()
                )
            if text:
                found.update(name for name, whole in bodies.items() if whole in text)
                found.update(f'.claude/skills/{s}/SKILL.md' for s in re.findall(r'^Base directory for this skill: .*/\.claude/skills/([\w-]+)$', text, re.M))
        return found.union(reads.values()), prompt or '', f.tell()


def record(agent, task, found, prompt=''):
    def names(pattern, paths):
        return sorted({m.group(1) for m in map(re.compile(pattern).fullmatch, paths) if m})
    rule = r'\.claude/rules/([\w-]+)\.md'
    rules = names(rule, found)
    # A dispatch pastes its rules beside the label, or one per line under it, blank lines allowed.
    pasted = re.findall(rule, '\n'.join(re.findall(r'^Rules to read:.*(?:\n+\.claude/rules/.*)*', prompt, re.M)))
    return {
        'time': time.strftime('%Y-%m-%dT%H:%M:%S%z'), 'session': payload['session_id'], 'agent': agent, 'task': task,
        'rules': rules, 'adrs': names(r'docs/adr/(\d{4})-.*\.md', found), 'skills': names(r'\.claude/skills/([\w-]+)/SKILL\.md', found),
        'not_read': sorted(set(pasted) - set(rules)),
    }


def block(r):
    scoped = [name for name in r['rules'] if name not in general]
    reader = 'session' if r['agent'] == 'session' else f"agent {r['agent']}"
    lines = [f"read by {reader} ({r['task']})" if r['task'] else f'read by {reader}']
    lines.append(f"rules: {len(r['rules']) - len(scoped)} general + {len(scoped)}" + (f": {', '.join(scoped)}" if scoped else ''))
    lines += [f"{label}: {', '.join(r[key])}" for label, key in (('ADRs', 'adrs'), ('skills', 'skills'), ('not read', 'not_read')) if r[key]]
    return '\n  '.join(lines)


if payload['hook_event_name'] == 'SubagentStop':
    transcript = payload.get('agent_transcript_path') or ''
    if not payload.get('agent_type') or not os.path.exists(transcript):
        sys.exit(0)
    meta = re.sub(r'\.jsonl$', '.meta.json', transcript)
    task = json.load(open(meta, encoding='utf-8')).get('description', '') if os.path.exists(meta) else ''
    found, prompt, _ = scan(transcript)
    shown = record(payload['agent_type'], task, found, prompt)
else:
    seen = os.path.join(os.environ.get('TMPDIR') or '/tmp', 'claude-trace', re.sub(r'[^\w-]', '_', payload['session_id']) + '.seen')
    os.makedirs(os.path.dirname(seen), exist_ok=True)
    start = int(open(seen).read()) if os.path.exists(seen) else 0
    found, _, end = scan(payload['transcript_path'], start)
    with open(seen, 'w') as f:
        f.write(str(end))
    shown = record('session', '', found)
    if not (set(shown['rules']) - general or shown['adrs'] or shown['skills']):
        sys.exit(0)

log = os.path.join(root, '.scratch', 'trace.jsonl')
os.makedirs(os.path.dirname(log), exist_ok=True)
with open(log, 'a', encoding='utf-8') as f:
    f.write(json.dumps(shown) + '\n')
print(block(shown))
PY
