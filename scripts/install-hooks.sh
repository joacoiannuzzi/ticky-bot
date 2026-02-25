#!/bin/bash

# Installs custom git hooks that don't depend on lefthook.
# Called from postinstall in package.json.

HOOKS_DIR="$(git rev-parse --git-common-dir)/hooks"

# post-checkout: worktree setup
# Runs worktree-setup.sh when a new worktree is created.
# This is a plain git hook (not lefthook) because lefthook
# requires node_modules, which doesn't exist yet in a new worktree.
cat > "$HOOKS_DIR/post-checkout" << 'HOOK'
#!/bin/bash

PREV_HEAD="$1"

# Find the repo root for this worktree
DIR="$(git rev-parse --show-toplevel)"

if [ -f "$DIR/scripts/worktree-setup.sh" ]; then
  bash "$DIR/scripts/worktree-setup.sh" "$PREV_HEAD"
fi

# Also run lefthook if available
if command -v lefthook >/dev/null 2>&1; then
  lefthook run "post-checkout" "$@"
fi
HOOK

chmod +x "$HOOKS_DIR/post-checkout"
