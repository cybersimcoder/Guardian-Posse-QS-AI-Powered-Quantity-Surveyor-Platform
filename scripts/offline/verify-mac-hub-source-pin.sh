#!/usr/bin/env bash
# Read-only source provenance gate; never fetches, resets, installs or starts.
set -euo pipefail
# Git's index tags are ASCII protocol bytes. Locale-sensitive Bash ranges can
# include ordinary uppercase H in [a-z] (notably stock macOS Bash).
export LC_ALL=C
export PATH="/usr/bin:/bin:$PATH"
root="${1:-}"
pin="${2:-}"
fail() { echo "ERROR: $1" >&2; exit 1; }
[[ "$pin" =~ ^([0-9a-fA-F]{40}|[0-9a-fA-F]{64})$ ]] ||
  fail "An independently reviewed full Git commit is required."
[ -n "$root" ] && [ -d "$root" ] || fail "Checkout directory is missing."
# Ignore caller Git redirection; inspect the actual destination checkout.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_ALTERNATE_OBJECT_DIRECTORIES
export GIT_NO_REPLACE_OBJECTS=1
if [ -x /usr/bin/git ]; then git_bin=/usr/bin/git; else
  git_bin="$(command -v git)" || fail "Git is required before installation."
fi
root="$(cd -P "$root" && pwd -P)" || fail "Cannot resolve checkout."
top="$("$git_bin" -C "$root" rev-parse --show-toplevel 2>/dev/null)" ||
  fail "Destination is not a Git checkout."
[ "$top" = "$root" ] || fail "Destination must be the checkout root."
head="$("$git_bin" -C "$root" rev-parse --verify HEAD 2>/dev/null)" ||
  fail "Source HEAD is unavailable."
pin="$(printf '%s' "$pin" | tr 'A-F' 'a-f')" || fail "Cannot normalize commit."
[ "$head" = "$pin" ] || fail "Source HEAD does not match the reviewed commit."
flags="$("$git_bin" -C "$root" ls-files -v)" || fail "Cannot inspect index visibility."
while IFS= read -r row; do
  case "$row" in
    [a-zS]" "*) fail "Index flags can hide source changes; use a fresh complete checkout." ;;
  esac
done <<< "$flags"
changes="$("$git_bin" -C "$root" status --porcelain --untracked-files=normal --ignore-submodules=none)" ||
  fail "Cannot inspect source state."
[ -z "$changes" ] || fail "Checkout has modified or untracked files; preserve it and use a clean destination."
echo "SOURCE_PIN_VERIFIED $head"