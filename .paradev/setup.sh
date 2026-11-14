#!/bin/sh
# Runs in each new Paradev workspace (a git worktree). Worktrees only contain
# git-tracked files, so dependencies and the untracked env file are set up here.
# Docs: https://docs.paradev.com/setup-teardown-scripts
set -eu

pnpm install --frozen-lockfile

# .env.local is gitignored. Copy it from the root repo checkout.
# SUPERSET_ROOT_PATH is set by Paradev and points at that checkout.
src="${SUPERSET_ROOT_PATH:-}/.env.local"
if [ -f "$src" ] && [ ! -e .env.local ]; then
  cp "$src" .env.local
elif [ ! -e .env.local ]; then
  echo "warning: no .env.local at the root repo; create it from .env.example" >&2
fi
