# Domain docs

How the engineering skills and the `ack-*` flow read this repository's decisions before exploring the codebase.

## Before exploring

- When no ADR touches the scope, proceed silently: flag no absence and suggest no ADR upfront.

## Flag ADR conflicts

When your output contradicts an ADR, say so explicitly, in this form:

> _Contradicts ADR-0012 (MongoDB is the only authority, and Redis a cache invalidated by a job), but worth reopening because…_
