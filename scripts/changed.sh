#!/bin/bash
# Which of the three apps has to be made again? Each file on the Release says which commit it was made from, so this
# compares with that and not with the last push. A run that was cancelled or failed never loses a change.
set -euo pipefail

SHARED=(packages pnpm-lock.yaml pnpm-workspace.yaml ':!packages/core/prove' ':!packages/**/*.test.ts')
released=$(gh release view newest --json assets -q '.assets[] | .name + " " + .label' 2>/dev/null || true)

changed() {
  local app=$1 file=$2 from
  shift 2
  from=$(grep "^$file " <<<"$released" | grep -oE '[0-9a-f]{12}$' || true)
  if [ -n "$from" ] && git diff --quiet "$from" HEAD -- "$@" "${SHARED[@]}" 2>/dev/null; then
    echo "$app=false"
  else
    echo "$app=true"
  fi
}

changed extension stillmine-extension.zip apps/extension scripts/outside.ts
changed android stillmine.apk apps/mobile ':!apps/mobile/modules/*/ios/*'
changed iphone stillmine-iphone-simulator.zip apps/mobile ':!apps/mobile/modules/*/android/*'
