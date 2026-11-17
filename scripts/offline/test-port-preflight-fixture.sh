#!/usr/bin/env bash
# Shared synthetic listener fixture for installer tests. Never install services.
gp_test_install_port_probe_fixture() {
  local root="$1" bin="$2" here
  here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  mkdir -p "$root/scripts/offline/lib"
  cp "$here/check-hub-port-collisions.sh" "$root/scripts/offline/"
  cp "$here/lib/hub-port-config.sh" "$root/scripts/offline/lib/"
  # Installer flow fixtures do not provision real keys or read the caller's
  # signing environment. The provisioner's own tests cover key custody.
  printf 'process.exit(0);\n' > "$root/scripts/offline/provision-nucleus-chain-key.cjs"
  printf '#!/bin/sh\nexit 0\n' > "$bin/ss"
  printf '#!/bin/sh\nexit 1\n' > "$bin/lsof"
  chmod +x "$bin/ss" "$bin/lsof"
}
