# Issue tracker: local markdown

Specs, plans, and tickets for this repository live as markdown files under `.scratch/`, which git ignores.

## Conventions

- One feature per folder: `.scratch/<feature>/`.
- The spec is `.scratch/<feature>/spec.md`.
- Tickets are one file each at `.scratch/<feature>/issues/<NN>-<slug>.md`, numbered from `01`, never one combined tickets file.
- `.scratch/<feature>/plan.md` is the index of the tickets: one table row per ticket file.
- The first line of a spec, a plan, and a ticket is `Status: ready-for-agent`, and `Status: approved` once the owner approves it. A built ticket's first line is `Status: done`.
- Comments and conversation history append to the bottom of the file under a `## Comments` heading.

## When a skill says "publish to the issue tracker"

Write the file at its location under Conventions, creating the folder if needed. A new ticket also gets its row in `plan.md`.

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The owner normally passes the path or the ticket number.

## When a skill closes a ticket

Set the ticket's first line to `Status: done`, and its `plan.md` row's `Status` to `done`.
