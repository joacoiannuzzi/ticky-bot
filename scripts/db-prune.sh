#!/bin/bash

# Database Pruner
# Finds and drops orphaned per-worktree databases whose worktrees no longer exist.
#
# Usage:
#   bash scripts/db-prune.sh          # dry-run (show what would be dropped)
#   bash scripts/db-prune.sh --force  # actually drop orphaned databases

PG_HOST="localhost"
PG_PORT="54333"
PG_USER="ticky"
export PGPASSWORD="ticky"
FORCE=false

if [[ "$1" == "--force" ]]; then
  FORCE=true
fi

# Get all ticky_bot_* databases (excluding the main ticky_bot)
DATABASES=$(psql -h "$PG_HOST" -p "$PG_PORT" -U "$PG_USER" -d postgres -tAc \
  "SELECT datname FROM pg_database WHERE datname LIKE 'ticky_bot_%' AND datname != 'ticky_bot' ORDER BY datname;" 2>/dev/null)

if [[ -z "$DATABASES" ]]; then
  echo "No per-worktree databases found."
  exit 0
fi

# Collect active DB names from all worktrees
ACTIVE_DBS=()
while IFS= read -r line; do
  # Extract branch from worktree list
  if [[ "$line" == branch* ]]; then
    BRANCH="${line#branch refs/heads/}"
    # Same sanitization as worktree-setup.sh
    SANITIZED="$(echo "$BRANCH" | sed -E 's#^(feat|fix|wt|chore|hotfix|release|bugfix)/##')"
    SANITIZED="$(echo "$SANITIZED" | sed -E 's/[^a-zA-Z0-9]+/_/g; s/^_+//; s/_+$//')"
    ACTIVE_DBS+=("ticky_bot_${SANITIZED}")
  fi
done < <(git worktree list --porcelain 2>/dev/null)

# Check each database
ORPHANED=()
for DB in $DATABASES; do
  FOUND=false
  for ACTIVE in "${ACTIVE_DBS[@]}"; do
    if [[ "$DB" == "$ACTIVE" ]]; then
      FOUND=true
      break
    fi
  done
  if [[ "$FOUND" == false ]]; then
    ORPHANED+=("$DB")
  fi
done

if [[ ${#ORPHANED[@]} -eq 0 ]]; then
  echo "No orphaned databases found. (${#ACTIVE_DBS[@]} active worktree DBs)"
  exit 0
fi

echo "Found ${#ORPHANED[@]} orphaned database(s):"
for DB in "${ORPHANED[@]}"; do
  echo "  - $DB"
done

if [[ "$FORCE" == false ]]; then
  echo ""
  echo "Run with --force to drop them:"
  echo "  bash scripts/db-prune.sh --force"
  exit 0
fi

echo ""
for DB in "${ORPHANED[@]}"; do
  if dropdb -h "$PG_HOST" -p "$PG_PORT" -U "$PG_USER" --if-exists "$DB" 2>/dev/null; then
    echo "  dropped $DB"
  else
    echo "  failed to drop $DB"
  fi
done

echo "Done."
