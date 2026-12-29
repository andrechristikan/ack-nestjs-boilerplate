#!/usr/bin/env bash
# UserPromptSubmit: blocks every typed /ack-* until each skill of skills-lock.json is on disk and the stamp
# pnpm skills:install writes, .claude/skills/.installed-lock.json, equals the lock; an unreadable lock blocks nothing.
# Then blocks a typed /ack-plan, /ack-harness, /ack-build, or /ack-review whose earlier artifact is not
# ready, naming each missing item. /ack-plan takes the spec path, the others the plan path; plan.md sits beside the spec,
# issues/*.md and review.md beside the plan. "approved" and "done" mean line 1 reads "Status: approved" or "Status: done".
# /ack-build and /ack-review need at least one ticket file.
# /ack-harness is gated on its plan only for a .scratch/<feature>/plan.md argument. Every other prompt passes.
set -uo pipefail

prompt=$(jq -r '.prompt // empty' 2>/dev/null)
read -r cmd arg _ <<<"$prompt"
case "$cmd" in /ack-*) ;; *) exit 0 ;; esac

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
missing=()
need() { missing+=("$1"); }
block() {
    jq -cn --arg r "$1" '{decision: "block", reason: $r}'
    exit 0
}
join() { printf '%s; ' "${missing[@]}" | sed 's/; $//'; }

lock="$root/skills-lock.json"
if names=$(jq -er '.skills | keys[]' "$lock" 2>/dev/null); then
    for name in $names; do
        [ -f "$root/.claude/skills/$name/SKILL.md" ] || need "$name"
    done
    [ "${#missing[@]}" -eq 0 ] || block "$cmd waits for the skills of skills-lock.json, not installed: $(join). Run pnpm skills:install."
    # Compared as JSON: the commit hook reindents the lock the CLI writes.
    [ "$(jq -c . "$lock")" = "$(jq -c . "$root/.claude/skills/.installed-lock.json" 2>/dev/null)" ] ||
        block "$cmd waits for the skills of skills-lock.json: the installed ones are not at the lock's version. Run pnpm skills:install."
fi

case "$cmd" in
    /ack-plan | /ack-build | /ack-review) ;;
    /ack-harness) case "$arg" in .scratch/*/plan.md | ./.scratch/*/plan.md | */.scratch/*/plan.md) ;; *) exit 0 ;; esac ;;
    *) exit 0 ;;
esac

status() { head -n 1 "$1" 2>/dev/null | tr -d '\r'; }
approved() { [ "$(status "$1")" = "Status: approved" ]; }
open_harness() { awk '/^## /{f=($0 ~ /^## Harness changes[[:space:]]*$/)} f&&/^[[:space:]]*- \[ \]/{n++} END{exit !n}' "$1" 2>/dev/null; }

if [ -z "$arg" ]; then
    case "$cmd" in
        /ack-plan) need "a spec path argument (.scratch/<feature>/spec.md)" ;;
        *) need "a plan path argument (.scratch/<feature>/plan.md)" ;;
    esac
else
    case "$arg" in /*) file=$arg ;; *) file=$root/${arg#./} ;; esac
    dir=$(dirname "$file")
    rel=${dir#"$root"/}
    if [ ! -f "$file" ]; then
        need "a file at $arg"
    elif [ "$cmd" = /ack-plan ]; then
        approved "$file" || need "the spec's first line Status: approved ($arg)"
        ! approved "$dir/plan.md" || need "a plan not yet approved: $rel/plan.md already opens with Status: approved"
    else
        [ "$cmd" = /ack-review ] || approved "$file" || need "the plan's first line Status: approved ($arg)"
        if [ "$cmd" != /ack-harness ]; then
            for t in "$dir"/issues/*.md; do
                [ -f "$t" ] || { need "at least one ticket file under $rel/issues/, which /ack-plan writes"; continue; }
                case "$cmd:$(status "$t")" in
                    "/ack-build:Status: approved" | "/ack-build:Status: done" | "/ack-review:Status: done") ;;
                    /ack-build:*) need "${t#"$root"/} with first line Status: approved or Status: done" ;;
                    *) need "${t#"$root"/} with first line Status: done" ;;
                esac
            done
            ! open_harness "$file" || need "every line under the plan's ## Harness changes ticked - [x] (/ack-harness $arg)"
            [ "$cmd" != /ack-review ] || [ -f "$dir/review.md" ] || need "$rel/review.md, which /ack-build writes"
        fi
    fi
fi

[ "${#missing[@]}" -gt 0 ] || exit 0
block "$cmd waits for: $(join)."
