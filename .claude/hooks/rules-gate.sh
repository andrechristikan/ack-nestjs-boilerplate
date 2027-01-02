#!/usr/bin/env bash
# PostToolUse Read: records a .claude/rules/*.md or docs/adr/*.md file read whole (no offset, no limit) by this session or
# subagent.
# PreToolUse Write|Edit|MultiEdit|NotebookEdit: denies the write until every path-scoped rule rules.sh prints for the
# target has been recorded; the five unscoped rules load with CLAUDE.md and are not gated. A pin or a spec under .scratch/
# is judged by its written text: the rules of the code and run-surface files it names, docs/ and .claude/ aside (a pin's
# Files part alone when the text has one), and each ADR named by number in its Decisions to honor part, or in an ADR bullet
# when the text has no such heading.
# SessionStart compact: clears the session's own record, since a compaction may drop a rule's text; an agent's stays.
# State: one file per session and agent under ${TMPDIR:-/tmp}/claude-rules-gate/, never under the repository.
set -euo pipefail

payload=$(cat)
root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
event=$(printf '%s' "$payload" | jq -r '.hook_event_name // empty')
session=$(printf '%s' "$payload" | jq -r '.session_id // "session"')
agent=$(printf '%s' "$payload" | jq -r '.agent_id // "main"')
state="${TMPDIR:-/tmp}/claude-rules-gate/${session//[^A-Za-z0-9_-]/_}/${agent//[^A-Za-z0-9_-]/_}"

if [ "$event" = "SessionStart" ]; then
    rm -f "$state"
    exit 0
fi

path=$(printf '%s' "$payload" | jq -r '.tool_input.file_path // .tool_input.notebook_path // empty')
[ -n "$path" ] || exit 0
rel="${path#"$root"/}"
rel="${rel#.claude/worktrees/*/}"

if [ "$event" = "PostToolUse" ]; then
    case "$rel" in
        .claude/rules/*.md | docs/adr/*.md)
            partial=$(printf '%s' "$payload" | jq -r '(.tool_input.offset // .tool_input.limit) != null')
            if [ "$partial" = "false" ]; then
                mkdir -p "$(dirname "$state")"
                echo "$rel" >>"$state"
            fi
            ;;
    esac
    exit 0
fi

case "$rel" in
    /*|../*) exit 0 ;;
esac

case "$rel" in
    .scratch/quick/*.md | .scratch/*/spec.md)
        text=$(printf '%s' "$payload" | jq -r '[.tool_input.content, .tool_input.new_string, (.tool_input.edits[]?.new_string)] | map(select(. != null)) | join("\n")')
        files=$(printf '%s\n' "$text" | awk '/^- [A-Z]/{f=/^- Files:/} f')
        paths=$(printf '%s\n' "${files:-$text}" | grep -oE '(src|test|prisma|scripts|ci|\.github)/[[:alnum:]_./-]+\.[a-z]+|(eslint|vitest)\.config\.(mjs|ts)|docker-compose\.yml|(ci/)?dockerfile|\.env\.example' | sort -u || true)
        if printf '%s\n' "$text" | grep -qE '^(- |## )Decisions to honor'; then
            honored=$(printf '%s\n' "$text" | awk '/^## /{f=/^## Decisions to honor/} /^- [A-Za-z ]+[:(]/&&f!=1{f=/^- Decisions to honor/?2:0} f')
        else
            honored=$(printf '%s\n' "$text" | grep -E '^ *- [^[:alnum:]]*(ADR[- ]?)?0[0-9]{3}\b' || true)
        fi
        for n in $(printf '%s\n' "$honored" | grep -oE '\b0[0-9]{3}\b' | sort -u); do
            for adr in "$root"/docs/adr/"$n"-*.md; do [ -f "$adr" ] && adrs+="${adr#"$root"/}"$'\n'; done
        done
        subject="$rel names files and decisions"
        ;;
    *) paths=$rel; subject="$rel is bound by rules" ;;
esac

missing=$({ [ -z "$paths" ] || printf '%s\n' "$paths" | bash "$root/.claude/hooks/rules.sh"; printf '%s' "${adrs:-}"; } \
    | grep -vxE '\.claude/rules/(layering|cross-module|null-safety|naming|discipline)\.md' \
    | grep -vxFf <(sort -u "$state" 2>/dev/null; echo "$rel") || true)
[ -n "$missing" ] || exit 0

jq -cn --arg reason "$subject. This agent has not read these whole: $(printf '%s' "$missing" | tr '\n' ' '). Read each with the Read tool, no offset and no limit, then repeat the write." \
    '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$reason}}'
exit 0
