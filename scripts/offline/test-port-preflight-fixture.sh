#!/usr/bin/env bash
# Shared synthetic listener fixture for installer tests. Never install services.
gp_test_install_port_probe_fixture() {
  local root="$1" bin="$2" here
  here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  mkdir -p "$root/scripts/offline/lib"
  cp "$here/check-hub-port-collisions.sh" "$root/scripts/offline/"
  cp "$here/lib/hub-port-config.sh" "$root/scripts/offline/lib/"
  printf '#!/bin/sh\nexit 0\n' > "$bin/ss"
  printf '#!/bin/sh\nexit 1\n' > "$bin/lsof"
  chmod +x "$bin/ss" "$bin/lsof"
}
