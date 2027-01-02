---
paths:
    - 'eslint.config.mjs'
---

# ESLint

`eslint.config.mjs` is the source for rule names and blocks. A lint message is neutral: it says what is refused and what to do, and names no rule file and no `.claude/` path.

## Typed rules

- The base is `tsEslint.configs.recommended`; `recommendedTypeChecked` is not adopted.

## Boundaries

A lint rule is general and strict: it matches by folder, file suffix, name pattern, or a fact it reads from the code (the `@Global()` set from the module files, the kit order from the imports between the kits), so a new module, kit, queue, or class needs no edit of `eslint.config.mjs`.

- No list of modules, kits, queues, or classes kept by hand: a ban no general form holds stays a rule.
- A name of this project appears only where a ban refuses it, exempts it, or binds it alone (`analytic`); a new exemption or binding is the owner's decision.
- A ban one selector states is one entry of `restrictions`, with the files it binds, never a `no-restricted-syntax` block: a later block replaces the options of an earlier one.
- No `dependency-cruiser` runner and no derived graph of the feature modules. No lint rule refuses `Math.random`, or a constant whose name does not open with its module's prefix (`naming.md`, Identifiers).

## Move to ESLint

One bullet per ban a general form can hold and the config does not: its rule file and the ban. A ban the config takes in leaves this list, and its rule too unless `harness.md` keeps it there.

- `config.md`: an import of `@modules` in `src/configs/`.
