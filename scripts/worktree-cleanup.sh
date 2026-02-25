#!/bin/bash

# Worktree Cleanup Script
# Drops the per-worktree Postgres database when a worktree is removed.
#
# Usage:
#   bash scripts/worktree-cleanup.sh <worktree-path-or-branch>
#
# Examples:
#   bash scripts/worktree-cleanup.sh /path/to/ticky-bot-worktree/cool-thing
#   bash scripts/worktree-cleanup.sh wt/cool-thing
#   bash scripts/worktree-cleanup.sh feat/cool-thing

INPUT="${1:-}"

if [[ -z "$INPUT" ]]; then
  echo "Usage: worktree-cleanup.sh <worktree-path-or-branch>"
  echo "  Drops the per-worktree database for the given worktree or branch."
  exit 1
fi

# If the input looks like a path, extract the branch from the worktree
if [[ "$INPUT" == /* || "$INPUT" == ./* ]]; then
  BRANCH="$(git -C "$INPUT" rev-parse --abbrev-ref HEAD 2>/dev/null)"
  if [[ -z "$BRANCH" ]]; then
    echo "Error: could not determine branch for worktree at $INPUT"
    exit 1
  fi
else
  BRANCH="$INPUT"
fi

# Sanitize branch name to DB name (same logic as worktree-setup.sh)
SANITIZED="$(echo "$BRANCH" | sed -E 's#^(feat|fix|wt|chore|hotfix|release|bugfix)/##')"
SANITIZED="$(echo "$SANITIZED" | sed -E 's/[^a-zA-Z0-9]+/_/g; s/^_+//; s/_+$//')"
DB_NAME="ticky_bot_${SANITIZED}"

PG_HOST="localhost"
PG_PORT="54333"
PG_USER="ticky"
export PGPASSWORD="ticky"

echo "Dropping per-worktree database: $DB_NAME"
if dropdb -h "$PG_HOST" -p "$PG_PORT" -U "$PG_USER" --if-exists "$DB_NAME" 2>/dev/null; then
  echo "  dropped $DB_NAME"
else
  echo "  failed to drop $DB_NAME (may not exist or Postgres is not running)"
fi
