#!/usr/bin/env bash
# UserPromptSubmit: blocks a typed /ack-plan, /ack-harness, /ack-build, or /ack-review whose earlier artifact is not
# ready, naming each missing item. /ack-plan takes the spec path, the others the plan path; plan.md sits beside the spec,
# issues/*.md and review.md beside the plan. "approved" and "done" mean line 1 reads "Status: approved" or "Status: done".
# /ack-harness is gated only for a .scratch/<feature>/plan.md argument. Every other prompt passes.
set -uo pipefail

prompt=$(jq -r '.prompt // empty' 2>/dev/null)
read -r cmd arg _ <<<"$prompt"
case "$cmd" in
    /ack-plan | /ack-build | /ack-review) ;;
    /ack-harness) case "$arg" in .scratch/*/plan.md | ./.scratch/*/plan.md | */.scratch/*/plan.md) ;; *) exit 0 ;; esac ;;
    *) exit 0 ;;
esac

root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"
missing=()
need() { missing+=("$1"); }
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
                [ -f "$t" ] || continue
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
reason="$cmd waits for: $(printf '%s; ' "${missing[@]}" | sed 's/; $//')."
jq -cn --arg r "$reason" '{decision: "block", reason: $r}'
exit 0
