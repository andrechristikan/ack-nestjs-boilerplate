# A hook gates every write on the rules read whole

`rules-gate.sh` denies a write until the writer has read whole every path-scoped rule binding the file.

## Considered Options

- `rules.sh` run on an agent's own word for a write: an agent told to read each rule it prints searched the rule files for keywords and read few of them whole.
- Claude Code's path-scoped loading alone: a file read through Bash loads no rule, and a new file's rules arrive after it is written.
- A `SubagentStop` hook running the gates: `coder` runs its gates and `/ack-review` runs them again.
