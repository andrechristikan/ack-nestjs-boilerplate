#!/usr/bin/env bash
# PreToolUse Bash, for every caller: denies what the default mode runs with no prompt and settings.json does not deny, a
# reader on the root .env by wildcard and a redirect into the root src/ or test/, a pin, or a spec under .scratch/. A comment,
# quoted text, and a heredoc body are not judged. Each form has a case in .claude/evals/guard-bash.jsonl, which check.sh runs.
# shortcut: unjudged until a common command hides there: a quoted redirect target with a space or a variable, and all after a
# heredoc's or here-string's line, an unpaired quote, a cd to a quoted $(...), or a cd out of the project in a closed subshell.
set -euo pipefail

deny() {
    jq -cn --arg reason "$1" \
        '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$reason}}'
    exit 0
}

cmd=$(jq -r '.tool_input.command // empty')
cmd=$(sed -E "/^[[:space:]]*#/!{/<<-?[[:space:]]*[\"'\\]?[A-Za-z_]/q;}" <<<"$cmd")
cmd=${cmd//$'\n'/$'\r'}
# A quoted plain word loses its quotes, other quoted text, an escape, or a comment up to its line's end (\r) becomes /, and an
# unpaired quote ends the command. One pass reads quotes and comments, so neither opens inside the other.
word='[[:alnum:]_.~/-]+'
cmd=$(sed -E -e "s#\"($word)\"#\1#g; s#'($word)'#\1#g" -e "s%\\\\.|\"(\\\\.|[^\"\\])*\"|'[^']*'|(^|[[:space:]])#[^"$'\r'"]*%\\2/%g" -e "s#[\"'].*##" <<<"$cmd")
cmd=${cmd//$'\r'/;}
root="${CLAUDE_PROJECT_DIR:-$PWD}"
prefix="$root/"
cmd=${cmd//"$prefix"/}
cmd=${cmd//.env.example/example}

# After the last cd to an absolute path outside the project, to ~, or to a variable, no relative path is the project's.
outside='^(.*[;&(])?[[:space:]]*cd[[:space:]]+(([/~]|[$][[:alpha:]_{])[^[:space:];&|)]*)'
if [[ $cmd =~ $outside ]] && [ "${BASH_REMATCH[2]}" != "$root" ]; then cmd=${BASH_REMATCH[1]}; fi

reader='(^|[;&|(])[[:space:]]*(cat|head|tail|grep|wc|cut)([[:space:]]+[^[:space:];&|<>]+)*[[:space:]]+(\./)?\.env(\.[^[:space:];&|<>]*)?[*?]([[:space:];&|<>)]|$)'
[[ ! $cmd =~ $reader ]] || deny "The root .env, .env.harness, and .env.docker are the owner's secrets and no agent reads them, by wildcard either; name .env.example, and hand a step that needs a secret to the owner."
redirect='>\|?[[:space:]]*(\./)?((src|test)/|\.scratch/(quick/[^/[:space:];&|<>)]+\.md|[^/[:space:];&|<>)]+/spec\.md)([[:space:];&|<>)]|$))'
[[ ! $cmd =~ $redirect ]] || deny "Write src/, test/, a pin (.scratch/quick/), and a spec (.scratch/<feature>/spec.md) through Edit or Write: a redirect skips the rules gate and the write guard."
