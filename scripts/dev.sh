#!/bin/bash

# Determines the portless hostname based on whether we're in a worktree
# Main worktree:        ticky.localhost:1355
# Worktree "feat":      ticky-feat.localhost:1355

WORKTREE_PATH="$(git rev-parse --show-toplevel)"
MAIN_WORKTREE="$(git worktree list --porcelain | head -1 | sed 's/^worktree //')"

if [[ "$WORKTREE_PATH" == "$MAIN_WORKTREE" ]]; then
  NAME="ticky"
else
  WORKTREE_NAME="$(basename "$WORKTREE_PATH")"
  NAME="ticky-${WORKTREE_NAME}"
fi

exec bunx portless "$NAME" bun --bun vite dev
