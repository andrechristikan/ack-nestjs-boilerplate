# The code follows the rule, never the count of sites

Where code and a rule differ, the code changes, and a convention change is a rule through `/ack-harness` first. The rules stay the normative source, and a rule holds no narration a `docs/` page states.

## Considered Options

- Rewording a rule to what most sites do: a site count measures what was written, not what is right, and an audit would then ratify each drift it finds.
- Domain rules moved into `docs/`: `writer` writes a page against the code, so a page follows a defect where a rule corrects it, and `reviewer` loses its standard; no page loads by path, and no hook gates an edit on one.
- A further trim of rules against `docs/`: the full run removed 67 words of 34,583, and what reads as narration carries a consequence, a choice, or a decision-backed fact.
- `docs/` pages printed by `rules.sh` and gated by `rules-gate.sh`: a page runs two to five times its rule's words for the same facts, against the word budget of one `src/` file, and a document carries no obligation.
- Changing the code first: the rules are the source `coder` and `reviewer` work from.
- Editing `.claude/**` directly: the edit skips the `harness` check.
