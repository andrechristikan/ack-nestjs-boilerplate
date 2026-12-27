# Admin lists are offset, every other list is cursor with no count

An admin list pages by offset with its total, and every other list pages by cursor and counts nothing.

## Considered Options

- Offset everywhere: a user-facing list would pay for a count and a deep skip.
- Cursor everywhere: a back-office table needs page jumps and totals, over sets small enough to count.
