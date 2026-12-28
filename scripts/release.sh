#!/bin/bash
# Puts one file where people download it: scripts/release.sh <file> <what it is>
# There is one Release, always the newest, so a link to a file never changes.
set -euo pipefail

gh release view newest >/dev/null 2>&1 ||
  gh release create newest --title 'The newest apps' --notes-file .github/release.md --target "$GITHUB_SHA" ||
  gh release view newest >/dev/null # Another job was first.
gh release upload newest "$1#$2, made from ${GITHUB_SHA:0:12}" --clobber
gh release edit newest --notes-file .github/release.md
gh api -X PATCH "repos/$GITHUB_REPOSITORY/git/refs/tags/newest" -f sha="$GITHUB_SHA" -F force=true --silent
