# Domain docs

How the engineering skills and the `ack-*` flow read this repository's decisions before exploring the codebase.

## Before exploring

- This repository is single-context: its decisions are the ADRs in `docs/adr/`, one numbered file each.
- Read the ADRs that touch the area you are about to work in.
- When no ADR touches it, proceed silently: flag no absence and suggest no ADR upfront.

## Flag ADR conflicts

When your output contradicts an ADR, say so explicitly, in this form:

> _Contradicts ADR-0012 (MongoDB is the only authority, and Redis a cache invalidated by a job), but worth reopening because…_
