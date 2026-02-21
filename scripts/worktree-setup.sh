#!/bin/bash

# Worktree Setup Script
# Called by lefthook post-checkout hook.
# Automatically symlinks shared gitignored files from the main worktree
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

# Files to symlink (relative to worktree root)
FILES_TO_LINK=(
  ".env"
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
echo "==> Worktree ready!"
