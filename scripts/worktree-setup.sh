#!/bin/bash

# Worktree Setup Script
# Called by lefthook post-checkout hook.
# Automatically symlinks shared gitignored files from the main worktree,
# creates a per-worktree Postgres database, seeds it with dev data,
# and installs dependencies when a new worktree is created.
#
# Usage (via lefthook): bash scripts/worktree-setup.sh <prev-head>

PREV_HEAD="${1:-}"
NULL_REF="0000000000000000000000000000000000000000"

# Only run on worktree creation (prev HEAD is null ref)
if [[ "$PREV_HEAD" != "$NULL_REF" ]]; then
  exit 0
fi

WORKTREE_PATH="$(pwd)"

# Find the main worktree (first entry in worktree list)
MAIN_WORKTREE="$(git worktree list --porcelain | head -1 | sed 's/^worktree //')"

# Don't run if we ARE the main worktree
if [[ "$WORKTREE_PATH" == "$MAIN_WORKTREE" ]]; then
  exit 0
fi

echo ""
echo "==> Setting up worktree: $WORKTREE_PATH"
echo "    Main worktree:       $MAIN_WORKTREE"
echo ""

# --- Per-worktree database setup ---

# Derive a sanitized DB name from the current branch
BRANCH="$(git rev-parse --abbrev-ref HEAD)"
# Strip common prefixes (feat/, fix/, wt/, chore/, etc.)
SANITIZED="$(echo "$BRANCH" | sed -E 's#^(feat|fix|wt|chore|hotfix|release|bugfix)/##')"
# Replace non-alphanumeric chars with underscores, collapse multiples, strip leading/trailing
SANITIZED="$(echo "$SANITIZED" | sed -E 's/[^a-zA-Z0-9]+/_/g; s/^_+//; s/_+$//')"
DB_NAME="ticky_bot_${SANITIZED}"

PG_HOST="localhost"
PG_PORT="54333"
PG_USER="ticky"
export PGPASSWORD="ticky"
DATABASE_URL="postgres://${PG_USER}:${PG_USER}@${PG_HOST}:${PG_PORT}/${DB_NAME}"

echo "Creating per-worktree database: $DB_NAME"
if createdb -h "$PG_HOST" -p "$PG_PORT" -U "$PG_USER" "$DB_NAME" 2>/dev/null; then
  echo "  created $DB_NAME"
else
  echo "  database $DB_NAME already exists (or could not be created), continuing..."
fi

# --- Copy .env with overridden DATABASE_URL ---

# .env is copied (not symlinked) so each worktree has its own DATABASE_URL.
# All other env files are still symlinked from the main worktree.
if [[ -e "$MAIN_WORKTREE/.env" ]]; then
  if [[ -L "$WORKTREE_PATH/.env" || -e "$WORKTREE_PATH/.env" ]]; then
    echo "  skip .env (already exists)"
  else
    # Copy main .env but replace DATABASE_URL
    sed "s|^DATABASE_URL=.*|DATABASE_URL=${DATABASE_URL}|" "$MAIN_WORKTREE/.env" > "$WORKTREE_PATH/.env"
    echo "  copy .env (DATABASE_URL -> $DB_NAME)"
  fi
fi

# Files to symlink (relative to worktree root) — .env is handled above
FILES_TO_LINK=(
  ".env.per"
  ".env.prod"
  ".env.real"
  ".env.squire"
  ".claude/settings.local.json"
  "local.db"
)

# Directories to symlink
DIRS_TO_LINK=(
  ".automaker"
  ".devtools"
)

echo "Symlinking shared files..."

for file in "${FILES_TO_LINK[@]}"; do
  src="$MAIN_WORKTREE/$file"
  dest="$WORKTREE_PATH/$file"

  if [[ ! -e "$src" ]]; then
    continue
  fi

  mkdir -p "$(dirname "$dest")"

  if [[ -L "$dest" || -e "$dest" ]]; then
    echo "  skip $file (already exists)"
  else
    ln -s "$src" "$dest"
    echo "  link $file"
  fi
done

for dir in "${DIRS_TO_LINK[@]}"; do
  src="$MAIN_WORKTREE/$dir"
  dest="$WORKTREE_PATH/$dir"

  if [[ ! -d "$src" ]]; then
    continue
  fi

  if [[ -L "$dest" || -d "$dest" ]]; then
    echo "  skip $dir/ (already exists)"
  else
    ln -s "$src" "$dest"
    echo "  link $dir/"
  fi
done

echo ""
echo "Installing dependencies..."
PATH="$HOME/.bun/bin:$PATH" bun install

echo ""
echo "Seeding database..."
PATH="$HOME/.bun/bin:$PATH" DATABASE_URL="$DATABASE_URL" bun run "$WORKTREE_PATH/scripts/seed-db.ts"

echo ""
echo "Pruning orphaned worktree databases..."
bash "$MAIN_WORKTREE/scripts/db-prune.sh" --force

echo ""
echo "==> Worktree ready!"
echo "    Database: $DB_NAME"
echo "    URL:      $DATABASE_URL"
