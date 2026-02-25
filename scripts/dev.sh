#!/bin/bash

# Determines the portless hostname based on whether we're in a worktree
# Main worktree:        ticky.localhost:1355
# Worktree "feat":      feat.ticky.localhost:1355
# Cookies are scoped to Domain=ticky.localhost so all worktrees share sessions.

WORKTREE_PATH="$(git rev-parse --show-toplevel)"
MAIN_WORKTREE="$(git worktree list --porcelain | head -1 | sed 's/^worktree //')"

if [[ "$WORKTREE_PATH" == "$MAIN_WORKTREE" ]]; then
  NAME="ticky"
else
  # Use the branch name (without prefix) to derive the worktree identifier.
  # This avoids issues where the worktree folder has the same name as the repo
  # (e.g. vibe-kanban worktrees: .../cc41-make-new-organiz/ticky-bot).
  BRANCH="$(git rev-parse --abbrev-ref HEAD)"
  # Strip common branch prefixes (e.g. "vk/cc41-task" -> "cc41-task")
  WORKTREE_NAME="${BRANCH##*/}"
  NAME="${WORKTREE_NAME}.ticky"
fi

exec bunx portless "$NAME" bun --bun vite dev
