#!/usr/bin/env bash
# PreToolUse Bash: foreground only; explore runs one read-only ls, grep, rg, find, git log, git diff, git grep, or
# git ls-files; researcher runs none; pnpm only; owner-only database commands, on the host or in a container (migration
# and its :seed, :remove, and :fresh; migration:build runs); no read of the root .env, .env.harness, .env.docker, keys/,
# or generated/vault/; no print of the session environment; no write of .claude/rules/discipline.md; no write under src/
# or test/; no write of a harness file but from its owner (guard-write.sh); no write of a repository .md file from
# writer; no git stash; a git command that commits, stages, pushes, pulls, tags, moves a branch, or discards work asks,
# behind a global option (git -C . push) too; docker compose down with volumes asks.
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

# A command word: after a separator, then any run of `sudo`, `env`, `NAME=value`, and `timeout` with its options and
# duration. Matching command words only keeps a quoted mention (`grep "db:migrate"`, `git log -S'add'`) out of the
# decisions below.
timeout_prefix='timeout([[:space:]]+(-[ks]|--kill-after|--signal)[[:space:]]+[^[:space:];&|]+|[[:space:]]+-[^[:space:];&|]+)*[[:space:]]+[0-9.]+[smhd]?'
command_prefix="((sudo|env|[A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*|${timeout_prefix})[[:space:]]+)*"
at_command_start='(^|[;&|(]|\$\()[[:space:]]*'"$command_prefix"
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

owner_prisma="((npx|pnpm([[:space:]]+(exec|dlx))?)[[:space:]]+)?(([^[:space:];&|()]*/)?node_modules/\.bin/)?prisma[[:space:]]+(db|migrate|studio)"
owner_script="pnpm([[:space:]]+-[^[:space:]]+)*([[:space:]]+run)?[[:space:]]+(db:migrate|db:studio|migration(:seed|:remove|:fresh)?)"
owner_node="node([[:space:]]+[^[:space:];&|]+)*[[:space:]]+(\./)?dist/migration\.js"
owner_command="(${owner_prisma}|${owner_script}|${owner_node}|mongosh?|redis-cli)"
# In a container the command follows the service, container, or image of a docker exec or run, bare or as a command word
# of its sh -c string. A listed option takes the next word as its value, so that word is not the service.
container_word="([^[:space:];&|'\"]|'[^']*'|\"[^\"]*\")+"
container_name="([^-[:space:];&|'\"]|'[^']*'|\"[^\"]*\")(${container_word})?"
container_value_option="(-[A-Za-z]*[euwvplm]|--(env|env-file|env-from-file|user|workdir|index|detach-keys|volume|publish|name|network|label|mount|entrypoint|platform|pull|hostname|add-host|memory|cpus))"
container_run="docker(-compose|[[:space:]]+(compose|container))?([[:space:]]+-${container_word}([[:space:]]+${container_name})?)*[[:space:]]+(exec|run)([[:space:]]+${container_value_option}[[:space:]]+${container_word}|[[:space:]]+-${container_word})*[[:space:]]+${container_name}[[:space:]]+"
container_shell="([^[:space:];&|]*/)?(ba|a)?sh([[:space:]]+-[^[:space:];&|]+)*[[:space:]]+-[A-Za-z]*c[[:space:]]+('([^']*[;&|(])?|\"([^\"]*[;&|(])?)[[:space:]]*"
owner_host="${at_command_start}${owner_command}${word_end}"
owner_container="${at_command_start}${container_run}(${container_shell})?${command_prefix}${owner_command}([[:space:];&|)'\"]|$)"
# The shell joins a line ending in a backslash with the next.
if printf '%s' "${cmd//$'\\\n'/ }" | grep -qE "${owner_host}|${owner_container}"; then
    decide deny "Owner-only, on the host or in a container: db:migrate, db:studio, migration, migration:seed, migration:remove, migration:fresh, prisma db/migrate/studio (bare, npx, pnpm, pnpm exec, pnpm dlx, node_modules/.bin/prisma), node dist/migration.js, mongosh, redis-cli. Edit prisma/schema.prisma and hand back the commands the owner runs."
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
        decide deny "Write src/ and test/ through Edit or Write: a Bash write skips the rules gate, the write guard, the formatter, and the Stop check. rm and mv stay in Bash."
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

# writer changes a .md file of the repository through Edit and Write, which skills-gate.sh follows. A redirect, tee,
# truncate, dd of=, cp as destination, sed -i or perl -i, or a python3, node, perl, or ruby write call onto one is denied:
# a simple variable, a for list, cd, bash -c, and a script file the command runs are followed. rm, mv, the formatters,
# reads, and a path outside the repository pass.
# shortcut: a target built inside a script is judged by the .md paths the script names, until one is misjudged.
if [ "$agent" = writer ]; then
    code=0
    printf '%s' "$cmd" | python3 /dev/fd/3 "${CLAUDE_PROJECT_DIR:-$PWD}" 3<<'PY' || code=$?
import os, re, sys

root = sys.argv[1]
command = sys.stdin.read()
HEREDOC = re.compile(r"(?<!<)<<-?[ \t]*(['\"]?)(\w+)\1([^\n]*)\n(.*?)(?:^[ \t]*\2[ \t]*$|\Z)", re.S | re.M)
TOKEN = re.compile(r"""(?P<skip>\#[^\n]*|\d*>&[\d-])|(?P<redirect>&?>>?[|&]?|<+)|(?P<end>[\n;&|()])
    |(?P<word>(?:\\.|'[^']*'|"(?:\\.|[^"\\])*"|[^\s;&|()<>'"\\])+)""", re.S | re.X)
PIECE = re.compile(r"""'([^']*)'|"((?:\\.|[^"\\])*)"|\\(.)|([^'"\\]+)""", re.S)
PREFIX = re.compile(r'sudo|env|do|then|else|if|while|!|\{|\w+=.*|timeout|-.*|[\d.]+[smhd]?', re.S)
WRITE = re.compile(r"""open\(\s*((?:[^,()]|\([^()]*\))+),\s*(?:mode\s*=\s*)?['"][rbt]*[wax+]
    |([\w.]+|\([^()]*\))\.(?:write_text\(|open\(\s*['"][wax])
    |(?:writeFile|appendFile)(?:Sync)?\(\s*([^,]+),""", re.X)
bodies, files, known = [], {}, {'CLAUDE_PROJECT_DIR': root}


def markdown(path, cwd):
    full = os.path.normpath(os.path.join(cwd, path))
    return path.endswith('.md') and path[0] not in '$~{' and full.startswith(root + '/')


def judge(paths, cwd):
    if any(markdown(path, cwd) for path in paths):
        sys.exit(3)


def plain(word):
    out = ''
    for single, double, escaped, bare in PIECE.findall(word):
        text = re.sub(r'\$(?:(\w+)|\{(\w+)\})', lambda m: known.get(m[1] or m[2], m[0]), double + bare)
        out += single + escaped + (re.sub(r'\\([$`"\\])', r'\1', text) if double else text)
    return out


def script(text, cwd):
    for call in WRITE.finditer(text):
        target = next(g for g in call.groups() if g).strip()
        assigned = re.findall(rf'\b{target}\s*=(?!=)\s*([^\n;]+)', text) if re.fullmatch(r'\w+', target) else []
        literal = re.findall(r"""['"]([^'"]*\.\w+|/[^'"]+)['"]""", assigned[-1] if assigned else target)
        judge(literal[-1:] if literal and literal[-1][0] != '{' else re.findall(r"""[^\s'"`(){},=]*\.md\b""", text), cwd)


def run(words, targets, cwd):
    body = '\n'.join(bodies[int(w[1:])] for w in words if w[0] == '\0')
    words = [w for w in words if w[0] != '\0']
    judge(targets, cwd)
    files.update({os.path.join(cwd, target): body for target in targets})
    if words[:1] == ['for'] and len(words) > 3:
        known[words[1]] = next((w for w in words[3:] if markdown(w, cwd)), words[3])
        return cwd
    while words and PREFIX.fullmatch(words[0]):
        name, assigns, value = words.pop(0).partition('=')
        if assigns:
            known[name] = value
    if not words:
        return cwd
    name, args = os.path.basename(words[0]), words[1:]
    if name == 'cd':
        return os.path.join(cwd, os.path.expanduser(args[0])) if args else '~'
    if name in ('bash', 'sh', 'zsh'):
        walk(args[args.index('-c') + 1] if '-c' in args[:-1] else body, cwd)
    elif name in ('tee', 'truncate'):
        judge(args, cwd)
    elif name == 'dd':
        judge([a[3:] for a in args if a.startswith('of=')], cwd)
    elif name == 'cp' and args:
        folder = args[-1].endswith('/') or os.path.isdir(os.path.join(cwd, args[-1]))
        judge([os.path.join(args[-1], os.path.basename(a)) for a in args[:-1]] if folder else args[-1:], cwd)
    editor = next((i for i, w in enumerate(words) if w in ('sed', 'perl')), len(words))
    flags = words[editor + 1:]
    if (editor == 0 or name in ('xargs', 'find')) and any(re.match(r'-[A-Za-z0-9]*i|--in-place', f) for f in flags):
        judge(flags, cwd)
        # The files of xargs, find -exec, or an unresolved variable are named elsewhere in the command.
        if (editor or any(re.fullmatch(r'\$\w*|\$\{\w+\}', f) for f in flags)) and re.search(r'\.md\b|\bdocs\b', command):
            sys.exit(3)
    elif re.fullmatch(r'python[\d.]*|node|perl|ruby', name):
        text = '\n'.join([*args, body])
        path = os.path.join(cwd, next((a for a in args if a[0] != '-'), ''))
        if path in files:
            text += '\n' + files[path]
        elif os.path.isfile(path):
            with open(path, encoding='utf-8', errors='replace') as f:
                text += '\n' + f.read()
        script(text, cwd)
    return cwd


def walk(text, cwd):
    words, targets, outer, redirect = [], [], [], ''
    for token in [*TOKEN.finditer(text), None]:
        kind = token.lastgroup if token else 'end'
        if kind == 'word':
            word = plain(token[0])
            if word and not redirect:
                words.append(word)
            elif word and '>' in redirect:
                targets.append(word)
            redirect = ''
        elif kind == 'redirect':
            redirect = token[0]
        elif kind == 'end':
            cwd, words, targets, redirect = run(words, targets, cwd), [], [], ''
            if token and token[0] == '(':
                outer.append(cwd)
            elif token and token[0] == ')' and outer:
                cwd = outer.pop()


def heredoc(match):
    bodies.append(match[4])
    return f' \0{len(bodies) - 1} {match[3]}\n'


walk(HEREDOC.sub(heredoc, command), root)
PY
    if [ "$code" = 3 ]; then
        decide deny "writer changes a .md file of the repository through Edit or Write: a Bash write skips the write guard and the reread check of skills-gate.sh. rm, mv, and a command that only reads it stay in Bash."
    fi
fi

git_write="${at_command_start}git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+|[[:space:]]+-[^[:space:]]+)*[[:space:]]+(commit|add|reset|push|clean|merge|rebase|cherry-pick|revert|pull|tag|checkout|switch)${word_end}"
if printf '%s' "$cmd" | grep -qE "$git_write"; then
    decide ask "Committing, staging, pushing, pulling, tagging, moving a branch, and discarding work are the owner's call"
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
