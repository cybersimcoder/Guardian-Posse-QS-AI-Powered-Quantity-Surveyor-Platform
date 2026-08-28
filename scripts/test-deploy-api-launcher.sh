#!/bin/sh
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
PORT_TO_TEST="${DEPLOY_LAUNCHER_TEST_PORT:-18981}"
STABILITY_SECONDS="${DEPLOY_LAUNCHER_STABILITY_SECONDS:-5}"
LOG_FILE="$(mktemp)"
HEALTH_FILE="$(mktemp)"
PID=""
RUNTIME_LINK_CREATED=0

cleanup() {
  if [ -n "$PID" ]; then
    kill "$PID" 2>/dev/null || true
    wait "$PID" 2>/dev/null || true
  fi
  if [ "$RUNTIME_LINK_CREATED" -eq 1 ]; then
    rm -f "$ROOT/deploy/runtime-node"
  fi
  rm -f "$LOG_FILE" "$HEALTH_FILE"
}
trap cleanup EXIT INT TERM

# Mirror the publish build hook: resolve Node while the build environment still
# has its configured PATH, then prove startup works after PATH is stripped.
if [ ! -x "$ROOT/deploy/runtime-node" ]; then
  ln -sfn "$(command -v node)" "$ROOT/deploy/runtime-node"
  RUNTIME_LINK_CREATED=1
fi

# Reproduce the autoscale runner's minimal PATH and launch from outside the
# workspace. The launcher must locate both the bundle and runtime without
# relying on the runner's current directory or interactive development shell.
cd /tmp
env -i \
  HOME="${HOME:-/tmp}" \
  PATH="/usr/bin:/bin" \
  PORT="$PORT_TO_TEST" \
  NODE_ENV="production" \
  "$ROOT/deploy/run-api-server" >"$LOG_FILE" 2>&1 &
PID=$!

i=0
while [ "$i" -lt 30 ]; do
  if ! kill -0 "$PID" 2>/dev/null; then
    cat "$LOG_FILE" >&2
    echo "FAIL: deploy API launcher exited before opening port $PORT_TO_TEST" >&2
    exit 1
  fi
  if curl -fs --max-time 5 \
    -o "$HEALTH_FILE" \
    "http://127.0.0.1:${PORT_TO_TEST}/api/healthz" 2>/dev/null &&
    grep -q '"uptime"' "$HEALTH_FILE"; then
    curl -fs --max-time 5 "http://127.0.0.1:${PORT_TO_TEST}/api" >/dev/null
    if command -v ss >/dev/null 2>&1; then
      ss -ltn | grep -Eq "[:.]${PORT_TO_TEST}[[:space:]]"
    fi
    stable=0
    while [ "$stable" -lt "$STABILITY_SECONDS" ]; do
      sleep 1
      if ! kill -0 "$PID" 2>/dev/null; then
        cat "$LOG_FILE" >&2
        echo "FAIL: deploy launcher became healthy, then exited during the ${STABILITY_SECONDS}s stability window" >&2
        exit 1
      fi
      curl -fs --max-time 5 "http://127.0.0.1:${PORT_TO_TEST}/api/healthz" >/dev/null
      stable=$((stable + 1))
    done
    echo "PASS: deploy launcher opened $PORT_TO_TEST; health stayed 2xx for ${STABILITY_SECONDS}s"
    exit 0
  fi
  i=$((i + 1))
  sleep 1
done

cat "$LOG_FILE" >&2
echo "FAIL: deploy API launcher did not become healthy on $PORT_TO_TEST" >&2
exit 1