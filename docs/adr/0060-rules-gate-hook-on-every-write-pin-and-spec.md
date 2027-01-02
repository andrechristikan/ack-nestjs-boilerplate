# A hook gates every write on the rules read whole, and a pin or a spec on the rules and ADRs it names

`rules-gate.sh` denies a write until the writer has read whole every path-scoped rule binding the file. A pin or a spec waits for the rules of the files it names and for each ADR it honors, since the owner answers on that text and the build follows it.

## Considered Options

- `rules.sh` run on an agent's own word for a write: an agent told to read each rule it prints searched the rule files for keywords and read few of them whole.
- Claude Code's path-scoped loading alone: a file read through Bash loads no rule, and a new file's rules arrive after it is written.
- A `SubagentStop` hook running the gates: `coder` runs its gates and `reviewer` runs them again.
- A gate on `AskUserQuestion`: the call names no file, so the hook would keep its own record of the scope.
- A gate on the `coder` or `planner` dispatch: it comes after the owner has answered on the pin or approved the spec.
