#!/usr/bin/env bash
# Every commit must carry a "Ponytail-Review:" trailer (.githooks/commit-msg asks for it; hooks can be skipped, so
# this re-checks). Only this branch's own commits count: merges, and what they bring in, are skipped.
# Commits from before the hook existed are exempt only while the base branch lacks it too.
# Usage: scripts/check-trailers.sh <base-ref> [<head>]
set -euo pipefail
base=${1:?base ref}
head=${2:-HEAD}
git cat-file -e "$base:.githooks/commit-msg" 2>/dev/null && enforced=1 || enforced=0
for c in $(git rev-list --no-merges --first-parent "$base..$head"); do
  [ "$enforced" = 1 ] || git cat-file -e "$c:.githooks/commit-msg" 2>/dev/null || continue
  git log -1 --format=%B "$c" | git interpret-trailers --parse | grep -q '^Ponytail-Review: .' || { echo "commit $c has no Ponytail-Review trailer" >&2; exit 1; }
done
