# A decision

Policy: `.claude/rules/authoring.md`, Decisions.

1. Test the choice against the bar: hard to reverse, surprising without context, and the result of a real trade-off. A choice that fails a test gets an ADR only on the owner's word.
2. Write the rule sentence first, in the rule that owns the concept: the chosen option, and as a prohibition each rejected option the chosen sentence does not already make wrong. A consequence that binds code is a rule sentence, never an ADR line.
3. Read the ADRs in `docs/adr/` on the same choice. A changed decision: write a new ADR and delete the old one; no superseded ADR stays.
4. Write `docs/adr/NNNN-<slug>.md`, four digits, the highest number plus one, the slug kebab-case from the title:

```markdown
# <the decision, naming the chosen option>

<One to three sentences: the context, the decision, and why.>

## Considered Options

- <rejected option>: <why, one sentence>
```

5. `## Considered Options` only when a rejected option is worth remembering. No date, status, owner quote, or confidential name.
6. Take each reason from a source the owner names.
