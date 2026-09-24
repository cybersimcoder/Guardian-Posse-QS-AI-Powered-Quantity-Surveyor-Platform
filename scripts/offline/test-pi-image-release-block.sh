#!/usr/bin/env bash
set -euo pipefail
script="$(cd "$(dirname "$0")" && pwd)/build-pi-image.sh"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
cat >"$tmp/curl" <<'SH'
#!/usr/bin/env bash
echo "network download attempted" >&2
exit 79
SH
chmod +x "$tmp/curl"
if PATH="$tmp:$PATH" bash "$script" >"$tmp/out" 2>&1; then
  echo "unverified Pi image builder passed the release gate" >&2
  exit 1
fi
grep -q 'RELEASE BLOCKED' "$tmp/out"
if grep -q 'network download attempted' "$tmp/out"; then
  echo "Pi builder fetched before release rejection" >&2
  exit 1
fi
if bash "$script" --development-only --version '../escape' >"$tmp/out" 2>&1; then
  echo "unsafe version was accepted" >&2
  exit 1
fi
grep -q 'invalid version' "$tmp/out"
echo "legacy Pi image is blocked as customer release media"