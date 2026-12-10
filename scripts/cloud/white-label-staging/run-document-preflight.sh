#!/usr/bin/env bash
# Run from the extracted helper folder in the operator's Google Cloud Shell.
set +x
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
sha256sum --strict -c SHA256SUMS
run_dir=$(mktemp -d "$HOME/wl-document-inventory.XXXXXXXX")
nohup bash -c '
  set +x
  set +e
  python3 "$1" --output "$2/report" "${@:3}"
  code=$?
  printf "%s\n" "$code" > "$2/exit-code.tmp"
  mv "$2/exit-code.tmp" "$2/exit-code"
  exit "$code"
' bash "$PWD/cloudshell-document-preflight.py" "$run_dir" "$@" \
  >"$run_dir/run.log" 2>&1 </dev/null &
printf 'STARTED pid=%s\nResults: %s\n' "$!" "$run_dir"
printf 'You can leave this terminal. No deployment is attempted by this helper.\n'
printf 'When back: cat %q/run.log; cat %q/exit-code\n' "$run_dir" "$run_dir"
