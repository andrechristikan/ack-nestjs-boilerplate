# Lint is general and strict: a new module, kit, queue, or class needs no edit of its config

A list of modules or kits kept by hand in `eslint.config.mjs` makes each new one wait for a lint edit, and drifts from the code in between. The config matches by folder, file suffix, name pattern, or a fact it reads from the code, so new code is bound from its first line and a breach still fails the lint. A ban no such form holds stays a rule, since a list would bring the edit back.

## Considered Options

- The levels, the kits, or the `@Global()` set written in the config: the list drifts from the code, and every new module or kit edits it.
- The levels in a separate data file: the names only move to another file.
- A level left to the reviewer: a breach passes the lint and waits for a review.
- Lint deriving the graph of every feature module: about 230 lines of config for what the boot and the reviewer catch.
- `dependency-cruiser` as a second runner: a separate script and pre-commit step where the plugin runs inside `pnpm lint`.
