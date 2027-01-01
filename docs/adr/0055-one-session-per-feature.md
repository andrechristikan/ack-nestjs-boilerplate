# A feature runs in one session, and the owner decides when to compact it

The owner-typed skills of one feature run in one session. Each skill starts from the files the previous one wrote, so a compaction between two skills loses nothing the next one needs.

## Considered Options

- A fresh session per command: the owner settles a feature in one conversation.
- A hook that suggests `/compact` at a skill boundary: a hook here denies, asks, checks, records what was read, or gives an agent a skill's text, and a suggestion is none of these.
- A hook that blocks the command: the owner decides when a summary is safe.
- A lower automatic compaction threshold: it can fall in the middle of a skill.
- A session model per phase: the main session runs on opus, high.
- A main-session model picked from one month's pricing: the owner ran that model for a limited time, and the harness names no model the owner does not always run.
