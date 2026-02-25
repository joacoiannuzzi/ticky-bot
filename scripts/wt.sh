#!/bin/bash

# Git Worktree Helper
# Creates a git worktree in a sibling directory with a wt/<name> branch.
#
# Usage:
#   bash scripts/wt.sh <name> [base-branch]
#
# Arguments:
#   <name>         - worktree name (e.g., "my-feature")
#   [base-branch]  - branch to base off of (defaults to current HEAD)
#
# Examples:
#   bun run wt my-feature
#   bun run wt my-feature main

NAME="${1:-}"

if [[ -z "$NAME" ]]; then
  echo "Usage: bun run wt <name> [base-branch]"
  echo "Creates a git worktree next to the repo root."
  echo "  <name>         - worktree name suffix"
  echo "  [base-branch]  - base branch (defaults to current HEAD)"
  exit 1
fi

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || { echo "Not a git repository"; exit 1; }

WT_DIR="${ROOT}/.worktrees/${NAME}"
BASE_BRANCH="${2:-HEAD}"

mkdir -p "$(dirname "$WT_DIR")"

git worktree add -b "wt/${NAME}" "$WT_DIR" "$BASE_BRANCH" && \
  echo "" && \
  echo "Worktree created at: $WT_DIR" && \
  echo "To enter it, run:" && \
  echo "  cd $WT_DIR"
