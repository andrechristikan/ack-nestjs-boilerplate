#!/usr/bin/env bash
# Prints the git tree id of the working tree: uncommitted and untracked files in, ignored files out. Run by the session in
# ack-build, ack-review, and ack-quick, never as a hook. git add runs on a copy of the index: the owner's staged set stays as it is.
set -euo pipefail

cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel)}"
index=$(mktemp)
trap 'rm -f "$index"' EXIT
cp "$(git rev-parse --git-path index)" "$index"
export GIT_INDEX_FILE="$index"
git add -A
git write-tree
