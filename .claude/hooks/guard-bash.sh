#!/usr/bin/env bash
# PreToolUse Bash: foreground only; explore runs one read-only ls, grep, rg, find, git log, git diff, git grep, or
# git ls-files; researcher runs none; pnpm only; owner-only database commands (migration and its :seed, :remove, and
# :fresh; migration:build runs); no read of the root .env, .env.harness, .env.docker, keys/, or generated/vault/; no print
# of the session environment; no write of .claude/rules/discipline.md; no write under src/ or test/; no write of a harness
# file but from its owner (guard-write.sh); no git stash; commits, staging, and discarding work ask; docker compose down
# with volumes asks.
set -euo pipefail

decide() {
    jq -cn --arg decision "$1" --arg reason "$2" \
        '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:$decision,permissionDecisionReason:$reason}}'
    exit 0
}

payload=$(cat)

if [ "$(printf '%s' "$payload" | jq -r '.tool_input.run_in_background // false')" = "true" ]; then
    decide deny "Foreground only: no run_in_background; run the command in the foreground and wait for it (.claude/CLAUDE.md, Etiquette)."
fi

cmd=$(printf '%s' "$payload" | jq -r '.tool_input.command // empty')
[ -n "$cmd" ] || exit 0

# agent_type is absent for the session.
agent=$(printf '%s' "$payload" | jq -r '.agent_type // empty')

# A command word: after a separator, `sudo`, `env`, and `NAME=value` prefixes. Matching command words only keeps a
# quoted mention (`grep "db:migrate"`, `git log -S'add'`) out of the decisions below.
at_command_start='(^|[;&|(]|\$\()[[:space:]]*(sudo[[:space:]]+)?(env[[:space:]]+)?([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*[[:space:]]+)*'
word_end='([[:space:];&|)]|$)'

git_stash="${at_command_start}git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]+)*[[:space:]]+stash${word_end}"
if printf '%s' "$cmd" | grep -qE "$git_stash"; then
    decide deny "git stash sets the working tree aside and moves refs/stash. Compare with HEAD through git grep <pattern> HEAD -- <path> or git show HEAD:<path>."
fi

# explore runs one ls, grep, rg, find, git log, git diff, git grep, or git ls-files per call, judged on its shell words
# (quotes and backslashes resolved as the shell resolves them): no second line, backtick, or $( anywhere; outside quotes
# no separator, pipe, redirect, parenthesis (a zsh glob qualifier runs code), or brace (an expansion forges a word); no $
# outside single quotes ($'...' forges a word); no --output, which writes a file. grep reads only the paths it names, each
# under src/, test/, docs/, prisma/, scripts/, or ci/ with no .. and no .-glob (.* matches ..), an -f or --<name>=<file>
# value included; rg and git grep keep the ignore files, which hide .env*, keys/, and generated/: no rg -u, -.,
# --unrestricted, --no-ignore*, or --hidden, no git grep --no-exclude-standard. No find -exec, -execdir, -ok, -okdir,
# -delete, -rm, -fprint, -fprint0, -fprintf, or -fls, rg --pre or --hostname-bin, or git grep -O or a prefix of
# --open-files-in-pager, which run a command or write.
explore_deny() {
    decide deny "explore runs one ls, grep, rg, find, git log, git diff, git grep, or git ls-files per call: $1. Quote a pattern in single quotes, attach an option's value (-A3, --include=*.ts), give each alternative its own -e, and Read does the rest."
}
explore_path() {
    [[ $1 =~ ^(\./)?(src|test|docs|prisma|scripts|ci)(/[^[]*)?$ && $1 != *..* && $1 != *.[*?]* ]]
}
if [ "$agent" = explore ]; then
    [[ $cmd != *$'\n'* && $cmd != *'`'* && $cmd != *'$('* ]] || explore_deny 'no second line, backtick, or $( substitution'
    words=() word='' inword='' bare='' quote=''
    for ((i = 0; i < ${#cmd}; i++)); do
        c=${cmd:i:1}
        next=${cmd:i+1:1}
        if [ "$quote" = "'" ]; then
            if [ "$c" = "'" ]; then quote=''; else word+=$c; fi
        elif [ "$quote" = '"' ]; then
            if [ "$c" = '"' ]; then
                quote=''
            elif [ "$c" = '\' ] && [[ $next == '$' || $next == '`' || $next == '"' || $next == '\' ]]; then
                word+=$next i=$((i + 1))
            else
                word+=$c
                [ "$c" != '$' ] || bare+=$c
            fi
        elif [ "$c" = "'" ] || [ "$c" = '"' ]; then
            quote=$c inword=1
        elif [ "$c" = '\' ]; then
            word+=$next inword=1 i=$((i + 1))
        elif [[ $c == [[:space:]] ]]; then
            [ -z "$inword" ] || words+=("$word")
            word='' inword=''
        else
            word+=$c inword=1 bare+=$c
        fi
    done
    [ -z "$inword" ] || words+=("$word")
    [ -z "$quote" ] || explore_deny 'no unterminated quote'
    [[ $bare != *[\;\&\|\<\>\(\)\{\}\$]* ]] ||
        explore_deny 'outside quotes no separator, pipe, redirect, parenthesis, or brace, and no $ outside single quotes'
    tool="${words[0]:-} ${words[1]:-}"
    case $tool in
        'ls '* | 'grep '* | 'rg '* | 'find '* | 'git log' | 'git diff' | 'git grep' | 'git ls-files') ;;
        *) explore_deny 'no other command' ;;
    esac
    pattern_given='' pattern_seen='' operands='' skip='' paths=0
    for w in "${words[@]:1}"; do
        [[ $w != --output* ]] || explore_deny 'no --output, which writes a file'
        name=${w%%=*}
        case $tool in
            'find '*)
                case $w in
                    -exec | -execdir | -ok | -okdir | -delete | -rm | -fprint | -fprint0 | -fprintf | -fls)
                        explore_deny "no find $w, which runs a command or writes" ;;
                esac ;;
            'rg '*)
                if [[ ($w == -[!-]* && $w == *[u.]*) || $name == --unrestricted || $name == --no-ignore* || $name == --hidden ||
                    $name == --pre || $name == --hostname-bin ]]; then
                    explore_deny "no rg $w: rg keeps the ignore files and runs no program"
                fi ;;
            'git grep')
                if [[ ($w == -[!-]* && $w == *O*) || (${#name} -ge 3 && --open-files-in-pager == "$name"*) ||
                    (${#name} -ge 6 && --no-exclude-standard == "$name"*) ]]; then
                    explore_deny "no git grep $w: git grep keeps the ignore files and opens no pager"
                fi ;;
            'grep '*)
                if [ -n "$skip" ]; then
                    skip=''
                    continue
                fi
                if [ -z "$operands" ]; then
                    case $w in
                        --)
                            operands=1
                            continue ;;
                        --*=*)
                            [[ --regexp != "$name"* && --file != "$name"* ]] || pattern_given=1
                            case $name in
                                --regexp | --include | --exclude | --exclude-dir | --include-dir | --color | --colour | --context | --after-context | --before-context | --max-count | --binary-files | --label | --devices | --directories) ;;
                                *) explore_path "${w#*=}" || explore_deny "grep $name names a path under src/, test/, docs/, prisma/, scripts/, or ci/" ;;
                            esac
                            continue ;;
                        --?*)
                            [[ --regexp != "$w"* && --file != "$w"* ]] || pattern_given=1
                            [ "$w" != --regexp ] || skip=1
                            continue ;;
                        -?*)
                            [[ $w != *[ef]* ]] || pattern_given=1
                            [[ ! $w =~ ^-[EFGHLPRchilnoqrsvwx]*e$ ]] || skip=1
                            if [[ $w == *f* && -n ${w#*f} ]]; then
                                explore_path "${w#*f}" || explore_deny 'grep -f names a path under src/, test/, docs/, prisma/, scripts/, or ci/'
                            fi
                            continue ;;
                    esac
                fi
                if [ -z "$pattern_given" ] && [ -z "$pattern_seen" ]; then
                    pattern_seen=1
                    continue
                fi
                explore_path "$w" ||
                    explore_deny "grep reads only paths under src/, test/, docs/, prisma/, scripts/, or ci/ with no .., not $w; rg -n <pattern> . searches the whole repository"
                paths=$((paths + 1)) ;;
        esac
    done
    [[ $tool != 'grep '* || $paths -gt 0 ]] ||
        explore_deny 'grep names a path under src/, test/, docs/, prisma/, scripts/, or ci/; rg -n <pattern> . searches the whole repository'
fi

# researcher has no Bash tool and writes only its Output, through Write (guard-write.sh).
if [ "$agent" = researcher ]; then
    decide deny "researcher runs no Bash command: it writes only its Output, with the Write tool."
fi

if printf '%s' "$cmd" | grep -qE "${at_command_start}(npm|yarn)${word_end}"; then
    decide deny "pnpm only: package.json engines and the preinstall guard reject npm and yarn. Use pnpm install, pnpm add, pnpm run. npx is allowed."
fi

owner_prisma="${at_command_start}((npx|pnpm([[:space:]]+(exec|dlx))?)[[:space:]]+)?(([^[:space:];&|()]*/)?node_modules/\.bin/)?prisma[[:space:]]+(db|migrate|studio)${word_end}"
owner_script="${at_command_start}pnpm([[:space:]]+-[^[:space:]]+)*([[:space:]]+run)?[[:space:]]+(db:migrate|db:studio|migration(:seed|:remove|:fresh)?)${word_end}"
owner_node="${at_command_start}node([[:space:]]+[^[:space:];&|]+)*[[:space:]]+(\./)?dist/migration\.js${word_end}"
owner_shell="${at_command_start}(mongosh?|redis-cli)${word_end}"
if printf '%s' "$cmd" | grep -qE "${owner_prisma}|${owner_script}|${owner_node}|${owner_shell}"; then
    decide deny "Owner-only: db:migrate, db:studio, migration, migration:seed, migration:remove, migration:fresh, prisma db/migrate/studio (bare, npx, pnpm, pnpm exec, pnpm dlx, node_modules/.bin/prisma), node dist/migration.js, mongosh, redis-cli. Edit prisma/schema.prisma and hand back the commands the owner runs."
fi

# The root `.env` holds live credentials, `.env.harness` the harness keys (TYPESAFE_API_KEY, the MCP URLs), and
# `.env.docker` the Compose credentials: a command naming one as a path token (`.env`, `./.env`, `<dir>/.env`, `.env*`,
# `.env.harness`, `.env.docker`) or running the dotenv CLI reads it.
# `--env-file .env` (node, docker compose) hands it to a process unprinted and is stripped first; `.env.example`, any
# other `.env.<name>`, `dotenv/config`, and a quoted `\.env` pattern do not match.
env_cmd=$(printf '%s' "$cmd" | sed -E 's/--env-file(-if-exists)?(=|[[:space:]]+)[^[:space:];&|)]+//g')
env_file="(^|[[:space:]'\"\`=:(<>{,/])\.env(\.(harness|docker))?([[:space:]'\"\`);&|<>,}*?]|$)"
dotenv_cli="${at_command_start}((npx|pnpm[[:space:]]+(exec|dlx))[[:space:]]+)?dotenvx?${word_end}"
if printf '%s' "$env_cmd" | grep -qE "${env_file}|${dotenv_cli}"; then
    decide deny "The root .env, .env.harness, and .env.docker are the owner's and no agent reads them; .env.example and other .env.* files stay readable. Diagnose a boot failure from the container env (docker compose --env-file <the docker env file> --profile deps --profile apis exec -T <service> printenv, never printing a secret value) or the apis log (the same command with logs apis); hand the fix to the owner."
fi

# keys/ (JWT private keys, encryption-secret.env, the Mongo keyfile) and generated/vault/ (init.json: the Vault root
# token and unseal key) are owner-only secret stores: a command naming one as a path token (`keys/x`, `./keys/x`,
# `<dir>/keys/x`, `generated/vault`) reads it. `keys` inside another segment (`api-key/`, `api-keys/`) does not match.
secret_path="(^|[[:space:]'\"\`=:(<>{,/])(keys/|generated/vault([[:space:]'\"\`);&|<>,}*?/]|$))"
if printf '%s' "$cmd" | grep -qE "$secret_path"; then
    decide deny "keys/ (JWT private keys, encryption-secret.env) and generated/vault/ (init.json: the Vault root token and unseal key) are the owner's secret stores and no agent reads them; hand any step that needs them to the owner."
fi

# The session environment may carry credentials: a command that dumps it (bare env, printenv, set, export,
# declare -p/-x) or prints a key variable is denied. `env NAME=value cmd`, `env -u NAME cmd`, and a
# container's `docker compose exec <service> printenv` do not match.
env_dump="${at_command_start}(env|printenv([[:space:]]+[A-Za-z_][A-Za-z0-9_]*)*|set|export([[:space:]]+-p)?|declare[[:space:]]+-[A-Za-z]*[px][A-Za-z]*)[[:space:]]*([;&|)]|$)"
key_print="${at_command_start}(echo|printf)[^;&|]*\\$\\{?TYPESAFE_API_KEY"
if printf '%s' "$cmd" | grep -qE "${env_dump}|${key_print}"; then
    decide deny "The session environment may hold credentials: do not print it. Test whether a variable is set with [ -n \"\${NAME:-}\" ] && echo set."
fi

# .claude/rules/discipline.md changes through the Edit tool alone, which asks the owner: a command naming it beside a
# write form (a redirect onto it, tee, sed -i, mv, cp, rm, truncate, dd, a git checkout/restore/apply, an
# interpreter) is denied. A read (cat, grep, wc, git diff, git log, rules.sh) passes.
if printf '%s' "$cmd" | grep -qE 'rules/discipline\.md'; then
    discipline_redirect=">>?[[:space:]]*[^[:space:];&|]*rules/discipline\.md"
    discipline_tool="${at_command_start}(tee|mv|cp|rm|truncate|dd|python3?|node|perl|ruby|awk)${word_end}"
    discipline_sed="${at_command_start}sed([[:space:]]+[^[:space:];&|]+)*[[:space:]]+(-[A-Za-z]*i|--in-place)"
    discipline_git="${at_command_start}git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]+)*[[:space:]]+(checkout|restore|apply)${word_end}"
    if printf '%s' "$cmd" | grep -qE "${discipline_redirect}|${discipline_tool}|${discipline_sed}|${discipline_git}"; then
        decide deny ".claude/rules/discipline.md changes only on the owner's word: edit it with the Edit tool, which asks the owner. A Bash command that writes, moves, deletes, restores, or runs an interpreter on it is denied; cat, grep, wc, git diff, and git log read it."
    fi
fi

# src/ and test/ change through Edit and Write. A src/ or test/ path (relative, ./, or under the project root) written by
# a redirect (a > after - or = is an arrow), tee, truncate, dd of=, cp as destination, sed -i or perl -i (on a path in its
# own segment, or after xargs or find -exec), or an inline python3, node, perl, or ruby script (-, -c, -e, or stdin)
# beside a write call is denied. rm, mv, git mv, git rm, the formatters, and reads pass.
root_re=$(printf '%s' "${CLAUDE_PROJECT_DIR:-$PWD}" | sed 's/[][\.*^$+?(){}|]/\\&/g')
source_path="['\"]?(\./|${root_re}/)?(src|test)/"
source_find="${at_command_start}find([[:space:]]+[^-[:space:];&|][^[:space:];&|]*)*[[:space:]]+['\"]?(\./|${root_re}/)?(src|test)['\"]?${word_end}"
if printf '%s' "$cmd" | grep -qE "(^|[[:space:]'\"=>])(\./|${root_re}/)?(src|test)/|${source_find}"; then
    source_arg='[[:space:]]+[^[:space:];&|]+'
    source_redirect="(^|[^=-])>>?[[:space:]]*${source_path}"
    source_tool="${at_command_start}((tee|truncate)(${source_arg})*[[:space:]]+|dd(${source_arg})*[[:space:]]+of=)${source_path}"
    source_cp="${at_command_start}cp(${source_arg})*[[:space:]]+${source_path}[^[:space:];&|)]*[[:space:]]*([;&|)]|$)"
    source_inplace_flag="(sed|perl)(${source_arg})*[[:space:]]+(-[A-Za-z0-9]*i|--in-place)"
    source_inplace="${at_command_start}${source_inplace_flag}([^;&|'\"]|'[^']*'|\"[^\"]*\")*[[:space:]]${source_path}"
    source_bulk="(${at_command_start}xargs(${source_arg})*|[[:space:]]-exec(dir)?)[[:space:]]+${source_inplace_flag}"
    source_interpreter="${at_command_start}(python3?|node|perl|ruby)"
    source_inline="${source_interpreter}(${source_arg})*[[:space:]]+-([A-Za-z]*[ce])?${word_end}|${source_interpreter}([[:space:]]+-[^[:space:];&|]*)*[[:space:]]*(<<|[;&|)]|$)"
    source_write_call="open\([^)]*,[[:space:]]*(mode[[:space:]]*=[[:space:]]*)?['\"][^'\"]*[wax]|write_text|writeFile|appendFile|fs\.write"
    if printf '%s' "$cmd" | grep -qE "${source_redirect}|${source_tool}|${source_cp}|${source_inplace}|${source_bulk}" ||
        { printf '%s' "$cmd" | grep -qE "$source_inline" && printf '%s' "$cmd" | grep -qE "$source_write_call"; }; then
        decide deny "Write src/ and test/ through Edit or Write: a Bash write skips the rules gate, the write guard, the formatter, and the Stop check. rm, mv, and git mv stay in Bash."
    fi
fi

# Harness files keep the owners guard-write.sh holds: .claude/, AGENTS.md, .github/copilot-instructions.md, .github/CODEOWNERS,
# docs/agents/, and docs/adr/ are harness's, docs/*/ai-harness.md harness's and writer's. For any other caller, an owned path (relative, ./, or under
# the project root; a .claude/worktrees/<name>/ prefix is judged as its in-tree path) written by a redirect, tee,
# truncate, dd of=, cp as destination, sed -i or perl -i, an argument of mv, rm, or touch, a git
# checkout|restore|apply argument, or a python3, node, perl, or ruby write call naming it is denied. Reads pass.
owned=()
[ "$agent" = harness ] || owned+=('(\.claude|docs/agents|docs/adr)(/|[[:space:]]|$)|AGENTS\.md|\.github/(copilot-instructions\.md|CODEOWNERS)')
[ "$agent" = harness ] || [ "$agent" = writer ] || owned+=('docs/[^/[:space:]]+/ai-harness\.md')
if [ "${#owned[@]}" -gt 0 ]; then
    owned_cmd=$(printf '%s' "$cmd" | sed -E 's#\.claude/worktrees/[^/[:space:]]+/##g')
    owned_path="['\"]?(\./|${root_re}/)?($(IFS='|'; printf '%s' "${owned[*]}"))"
    owned_arg='[[:space:]]+[^[:space:];&|]+'
    owned_redirect="(^|[^=-])>[>|]?[[:space:]]*${owned_path}"
    owned_tool="${at_command_start}((tee|truncate|mv|rm|touch)(${owned_arg})*[[:space:]]+|dd(${owned_arg})*[[:space:]]+of=)${owned_path}"
    owned_cp="${at_command_start}cp(${owned_arg})*[[:space:]]+${owned_path}[^[:space:];&|)]*[[:space:]]*([;&|)]|$)"
    owned_inplace="${at_command_start}(sed|perl)(${owned_arg})*[[:space:]]+(-[A-Za-z0-9]*i|--in-place)([^;&|'\"]|'[^']*'|\"[^\"]*\")*[[:space:]]${owned_path}"
    owned_git="${at_command_start}git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]+)*[[:space:]]+(checkout|restore|apply)(${owned_arg})*[[:space:]]+${owned_path}"
    owned_in_call="[('\"[:space:]]${owned_path}"
    owned_call="open\([^)]*${owned_in_call}[^)]*,[[:space:]]*(mode[[:space:]]*=[[:space:]]*)?['\"][^'\"]*[wax]|${owned_in_call}[^'\"]*['\"]?\)\.write_text|(writeFile|appendFile|fs\.write)[A-Za-z]*\([^,)]*${owned_in_call}"
    if printf '%s' "$owned_cmd" | grep -qE "${owned_redirect}|${owned_tool}|${owned_cp}|${owned_inplace}|${owned_git}|${owned_call}"; then
        decide deny "A harness file (.claude/, AGENTS.md, .github/copilot-instructions.md, .github/CODEOWNERS, docs/agents/, docs/adr/) is written by harness alone, and docs/*/ai-harness.md by harness and writer: dispatch harness through /ack-harness, or hand the change back (.claude/rules/harness.md). A command that only reads it passes."
    fi
fi

git_write="${at_command_start}git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]+)*[[:space:]]+(commit|add|reset)${word_end}"
if printf '%s' "$cmd" | grep -qE "$git_write"; then
    decide ask "Commits and staging are the owner's call"
fi

git_discard="${at_command_start}git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]+)*[[:space:]]+((rm|mv|restore)${word_end}|checkout([[:space:]]+[^[:space:];&|)]+)*[[:space:]]+(--|\.)${word_end})"
if printf '%s' "$cmd" | grep -qE "$git_discard"; then
    decide ask "Staging and discarding work are the owner's call"
fi

compose_down_volumes="${at_command_start}((docker[[:space:]]+compose|docker-compose)([[:space:]]+[^[:space:];&|)]+)*[[:space:]]+)down([[:space:]]+[^[:space:];&|)]+)*[[:space:]]+(-[A-Za-z]*v[A-Za-z]*|--volumes(=[^[:space:];&|)]*)?)${word_end}"
if printf '%s' "$cmd" | grep -qE "$compose_down_volumes"; then
    decide ask "docker compose down with -v or --volumes deletes the named volumes mongo_data and redis_queue_data (the MongoDB data, the BullMQ queue data), and vault_data (Vault's storage) in ci/docker-compose.yml; plain down keeps them."
fi

exit 0
