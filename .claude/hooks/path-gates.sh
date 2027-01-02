#!/usr/bin/env bash
# Prints the gates for the changed paths given as arguments, one command per line, from the path table of the case
# below. Run by reviewer, harness, and writer, never as a hook; CI and the commit gates run every gate whatever this prints.
# Markdown runs pnpm lint:docs whole, since a renamed heading breaks links in other pages, and cspell on the changed files.
set -uo pipefail

code=0 full=0 docs=0 harness=0 tests="" md=""
for p in "$@"; do
    p="${p#./}"
    case "$p" in
        .scratch/*) ;; # no gate reads it
        .claude/* | .mcp.json | AGENTS.md | .github/CODEOWNERS) harness=1 ;;
        .github/copilot-instructions.md) harness=1 docs=1 md="$md $p" ;;
        src/* | test/*)
            code=1
            if [[ "$p" =~ ^(src|test/unit)/(modules|common)/([^/]+)/ ]]; then
                tests="$tests test/unit/${BASH_REMATCH[2]}/${BASH_REMATCH[3]}"
            else
                full=1
            fi
            ;;
        docs/*.md | README.md | SECURITY.md | CONTRIBUTING.md | CODE_OF_CONDUCT.md | LICENSE.md | .github/*.md) docs=1 md="$md $p" ;;
        *) code=1 full=1 docs=1 harness=1 ;;
    esac
done

if [ "$code" = 1 ]; then
    printf '%s\n' 'pnpm typecheck' 'pnpm lint' 'pnpm deadcode' 'pnpm spell'
    if [ "$full" = 1 ]; then
        echo 'pnpm test'
    else
        for t in $(printf '%s\n' $tests | sort -u); do echo "pnpm test $t"; done
    fi
fi
[ "$docs" = 1 ] && echo 'pnpm lint:docs'
# pnpm spell already covers the markdown.
[ "$docs" = 1 ] && [ "$code" = 0 ] && echo "pnpm exec cspell lint --config cspell.json --no-must-find-files --no-progress$md"
[ "$harness" = 1 ] && echo 'bash .claude/hooks/check.sh'
exit 0
