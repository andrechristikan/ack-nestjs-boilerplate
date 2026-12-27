#!/usr/bin/env bash
# SessionStart startup|resume|clear|compact: adds the session's voice, caveman lite, as additionalContext.
set -euo pipefail

jq -cn --arg context 'The session speaks caveman lite: rule 1 (Answer first: the answer, then the reason, then the next step) and rule 2 (Kill ceremony: no greeting, hedging, pleasantry, recap, or closer) of .claude/skills/caveman/SKILL.md, and none of its other rules. Every reply keeps full sentences with their articles. Every file, commit, doc, ticket, spec, review.md, dispatch, and question to the owner stays in full prose.' \
    '{hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:$context}}'
