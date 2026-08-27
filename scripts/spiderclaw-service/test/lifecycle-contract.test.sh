#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/runtime" "$TMP/bin"; printf '#!/usr/bin/env bash\nexit 0\n' >"$TMP/runtime/run-api.sh"; chmod +x "$TMP/runtime/run-api.sh"
cat >"$TMP/bin/systemctl" <<'EOF'
#!/usr/bin/env bash
case "$1" in is-active) exit 3;; *) exit 0;; esac
EOF
chmod +x "$TMP/bin/systemctl"
env PATH="$TMP/bin:$PATH" SPIDERCLAW_PLATFORM=linux SPIDERCLAW_ARCH=x86_64 SPIDERCLAW_SERVICE_ROOT="$TMP/root" SPIDERCLAW_INSTALL_DIR="$TMP/runtime" "$ROOT/servicectl.sh" install
test -f "$TMP/root/etc/systemd/system/spiderclaw.service"
grep -Fq 'KillMode=control-group' "$TMP/root/etc/systemd/system/spiderclaw.service"
output="$(env PATH="$TMP/bin:$PATH" SPIDERCLAW_PLATFORM=linux SPIDERCLAW_ARCH=x86_64 SPIDERCLAW_SERVICE_ROOT="$TMP/root" SPIDERCLAW_INSTALL_DIR="$TMP/runtime" "$ROOT/servicectl.sh" status || true)"
grep -Fq '"ready":false' <<<"$output"
if env PATH="$TMP/bin:$PATH" SPIDERCLAW_PLATFORM=macos SPIDERCLAW_ARCH=x86_64 SPIDERCLAW_DRY_RUN=1 "$ROOT/servicectl.sh" status >/dev/null 2>&1; then exit 1; fi
if env PATH="$TMP/bin:$PATH" SPIDERCLAW_PLATFORM=linux SPIDERCLAW_ARCH=i686 SPIDERCLAW_DRY_RUN=1 "$ROOT/servicectl.sh" status >/dev/null 2>&1; then exit 1; fi
echo "native SpiderClaw lifecycle contract tests passed"