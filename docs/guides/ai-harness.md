---
title: AI Harness Guide
description: Adapting the AI harness in .claude/ after a fork.
---

# AI Harness Guide

This guide shows how to adapt the AI harness after a fork, for a contributor who maintains it in a project built from this boilerplate.

## Table of Contents

- [Related Documents](#related-documents)
- [Prerequisites](#prerequisites)
- [Steps](#steps)
- [Check the result](#check-the-result)
- [Related tasks](#related-tasks)

## Related Documents

- [AI Harness][ref-doc-ai-harness-concepts]: the flow, the rules, and the hooks these steps adapt
- [AI Harness Reference][ref-doc-ai-harness-reference]: the agents and hooks these steps touch, and the scenarios that check them
- [Domain Docs][ref-doc-domain]: how the flow reads the ADRs step 4 keeps or adds

## Prerequisites

- A project forked from this boilerplate, opened in Claude Code.
- `jq` and `python3` on the path: `check.sh` and the hooks run them.
- Node.js, pnpm, and Git at the versions [Installation][ref-doc-installation] lists, and network access: `pnpm skills:install` downloads the skills from their repositories.
- The third-party skills, installed after a clone. Until they are, `.claude/hooks/gate.sh` blocks every `/ack-*` command and names `pnpm skills:install`.

    ```bash
    pnpm skills:install
    ```

## Steps

1. Replace the no-compatibility paragraph of `AGENTS.md` (no backward compatibility, backfill, or data-migration note) for a product with clients and stored data, and the matching line in `/ack-design`.
2. Keep the owner-only commands in the `deny` list of `.claude/settings.json`, which names the commands that write to a database. Loosen them only for a database that is safe to lose.
3. Set `repository` in `.claude/hooks/jev.json` to describe the application to Jev.
4. Keep the ADRs in `docs/adr/` of the areas whose rules you keep (a layering ADR beside `layering.md`): each records a choice and the reason each rejected option lost. Add one through `/ack-harness` when a design rejects a named alternative and the choice is hard to reverse, surprising without context, and a real trade-off.
5. Keep the Stack, Layout, and Commands sections of `AGENTS.md` in step with the code as it changes.

## Check the result

- The harness check prints nothing and exits 0. It prints one line per defect: invalid JSON, a hook that does not parse or does not exist, a case in `.claude/evals/guard-bash.jsonl`, `.claude/evals/guard-write.jsonl`, or `.claude/evals/guard-pin.jsonl` that its guard answers differently, a file over its word budget, a retired name, a path that does not exist, a copied skill that is not installed, a lock entry with no commit.

    ```bash
    bash .claude/hooks/check.sh
    ```

- After a change to a skill or an agent, each of its [scenarios][ref-doc-ai-harness-reference-scenarios], run in a fresh session, matches its Expected column.

## Related tasks

- [Change a rule, a skill, or an agent][ref-doc-ai-harness-reference-commands]: `/ack-harness` writes the change from a requirement settled with the owner.

<!-- REFERENCES -->

[ref-doc-ai-harness-concepts]: ../concepts/ai-harness.md
[ref-doc-ai-harness-reference]: ../reference/ai-harness.md
[ref-doc-ai-harness-reference-scenarios]: ../reference/ai-harness.md#scenarios
[ref-doc-ai-harness-reference-commands]: ../reference/ai-harness.md#standalone-commands
[ref-doc-domain]: ../agents/domain.md
[ref-doc-installation]: ../getting-started/installation.md#prerequisites

<!-- cspell:words evals -->
