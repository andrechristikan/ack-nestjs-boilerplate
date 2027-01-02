# A workspace has one owner

A workspace has exactly one owner, changed by a transfer and never by a role update, and an admin blocks or deactivates an owner like any other user.

## Considered Options

- Refusing a block or deactivation while the user owns a workspace with members: an abusive account could not be stopped until its holder cooperated.
- Several owners, or a promotion to owner by a role update: one owner gives a transfer, a self-deletion, and a block a single row to check.
