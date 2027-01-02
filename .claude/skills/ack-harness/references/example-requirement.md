New names in this example, not in the checkout: the `.claude/settings.local.json` case arm in `guard-write.sh`, its deny reason, and its case in `.claude/evals/guard-write.jsonl`.

# Example: a settled requirement

Step 1 of `SKILL.md` ends with a requirement in this shape: the before/after table, Files, Changes, Expected outcomes, Decisions, and `## Open`, one bullet per question still open, for a requirement settled for a later run. Step 2 writes from it, and step 3 checks each expected outcome.

```markdown
# Harness requirement: guard-write.sh denies a write to the local settings file

## Before and after

| Agent or skill | Before    | After     |
| -------------- | --------- | --------- |
| `advisor`      | unchanged | unchanged |
| `coder`        | unchanged | unchanged |
| `debugger`     | unchanged | unchanged |
| `explore`      | unchanged | unchanged |
| `harness`      | unchanged | unchanged |
| `planner`      | unchanged | unchanged |
| `reader`       | unchanged | unchanged |
| `researcher`   | unchanged | unchanged |
| `reviewer`     | unchanged | unchanged |
| `tester`       | unchanged | unchanged |
| `writer`       | unchanged | unchanged |
| `/ack-build`   | unchanged | unchanged |
| `/ack-design`  | unchanged | unchanged |
| `/ack-doc`     | unchanged | unchanged |
| `/ack-harness` | unchanged | unchanged |
| `/ack-plan`    | unchanged | unchanged |
| `/ack-pr`      | unchanged | unchanged |
| `/ack-quick`   | unchanged | unchanged |
| `/ack-review`  | unchanged | unchanged |
| `/ack-spec`    | unchanged | unchanged |

## Files

- Edited: `.claude/evals/guard-write.jsonl`, `.claude/hooks/guard-write.sh`.
- Left alone: `.claude/settings.json` (its `PreToolUse` entry with matcher `Write|Edit|MultiEdit|NotebookEdit` already runs the hook).

## Changes

- `.claude/evals/guard-write.jsonl` gains, before the arm is written, `{"expected":"deny","agent":"harness","file_path":".claude/settings.local.json","content":"x"}`.
- The first `case "$rel"` block gains an arm for `.claude/settings.local.json` that calls `deny` with: `.claude/settings.local.json holds the owner's local settings. Hand the change to the owner.`
- The header comment on line 2 names the owner's local settings among the denied paths.

## Expected outcomes

- `bash -n .claude/hooks/guard-write.sh` exit 0, and `test -x .claude/hooks/guard-write.sh` exit 0.
- `echo '{"tool_input":{"file_path":".claude/settings.local.json"}}' | bash .claude/hooks/guard-write.sh` prints one JSON line holding `"permissionDecision":"deny"`, exit 0.
- `echo '{"tool_input":{"file_path":".claude/settings.json"}}' | bash .claude/hooks/guard-write.sh` prints one JSON line holding `"permissionDecision":"deny"`, its reason naming a harness file, exit 0.
- `bash .claude/hooks/check.sh` prints nothing, exit 0, with the new case in `.claude/evals/guard-write.jsonl`.
- `jq . .claude/settings.json .claude/hooks/*.json` exit 0.
- No all-caps emphasis; no retired skill named; no other file changed.

## Decisions

- Deny, with no ask.
- The deny reason names the owner as the one who edits the file.
```

A requirement settled through `diagnose` takes the same shape, its Changes the findings the owner kept.
