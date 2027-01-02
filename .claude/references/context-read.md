# Context read

The reads the session runs before its first question to the owner: `/ack-design` and `/ack-quick` run every step, `/ack-plan` and `/ack-review` steps 1 to 3 over the paths in scope. A fact these reads answer is not put to the owner. The read is done when every step that applies has run.

1. Read the code in scope, located with `explore`, and read whole with the Read tool each rule `bash .claude/hooks/rules.sh <the paths in scope>` prints.
2. List `docs/adr/`, read whole with the Read tool each ADR whose title touches the scope, then name each by number and title. No ADR touches the scope, or an output contradicts one: `.claude/references/domain.md`.
3. Read the history of the paths in scope:
    - Run `git log --oneline -n 20 -- <the paths in scope>`.
    - Find the specs, pins, and tickets under `.scratch/` that name a path in scope with `grep -rlF -- <path> .scratch/` (where each kind lives: `.claude/CLAUDE.md`, Work artifacts), and read their `## Owner decisions` and `## Deviations`.
    - An older owner decision that a rule or an ADR now contradicts goes to the owner as a question.
4. Read the `docs/concepts/` pages on the scope (`docs/readme.md` indexes them); where a page and the code differ, the code is right.
5. Follow `.claude/skills/ponytail/SKILL.md` at level `ultra`: challenge each part of the request the need does not justify.
