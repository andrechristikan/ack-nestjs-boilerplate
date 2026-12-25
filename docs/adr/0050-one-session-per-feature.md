# A feature runs in one session, with a compaction suggested at a skill boundary

The owner-typed skills of one feature run in one session, and a hook suggests `/compact` at a skill boundary once the context is large.

## Considered Options

- A fresh session per command: the owner settles a feature in one conversation.
- A hook that blocks the command: the owner decides when a summary is safe.
- A lower automatic compaction threshold: it can fall in the middle of a skill.
- A session model per phase: the main session runs on opus, high.
- A main-session model picked from one month's pricing: the owner ran that model for a limited time, and the harness names no model the owner does not always run.
