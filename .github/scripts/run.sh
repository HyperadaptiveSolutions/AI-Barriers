#!/usr/bin/env bash
# Runs a test command and, if it fails, turns the failures into GitHub
# annotations, so the reason is readable from the check run without the log.
# Usage: .github/scripts/run.sh "<label>" <command...>
label="$1"; shift
out=$(mktemp)
"$@" 2>&1 | tee "$out"; status=${PIPESTATUS[0]}
summary=$(grep -E '^# (tests|pass|fail|todo)' "$out" | tr '\n' ' ')
echo "::notice title=${label}::${summary:-no summary}"
if [ "$status" -ne 0 ]; then
  grep -nE '^not ok' "$out" | grep -v '# TODO' | head -8 | while read -r line; do
    n=$(echo "$line" | cut -d: -f1)
    detail=$(sed -n "$((n+1)),$((n+40))p" "$out" | grep -E "error:|Error|expected|actual|message" | head -4 | tr '\n' ' ' | cut -c1-600)
    echo "::error title=${label}::$(echo "$line" | cut -d: -f2-) | ${detail}"
  done
  [ -z "$(grep -E '^not ok' "$out")" ] && echo "::error title=${label}::$(tail -15 "$out" | tr '\n' ' ' | cut -c1-900)"
fi
exit "$status"
