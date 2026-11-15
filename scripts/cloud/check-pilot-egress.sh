#!/usr/bin/env bash
# Target qualification only: transient unit, no application or persistent config.
set -euo pipefail
[[ "$(id -u)" == 0 ]] || { echo "STOP: root is required" >&2; exit 1; }
[[ "$(hostname)" == gp-cloud-pilot-1 ]] || { echo "STOP: wrong target host" >&2; exit 1; }
systemd-run \
  --unit="gp-cloud-egress-check-$(date +%s)-$$" \
  --pipe --wait --collect \
  --property=RuntimeMaxSec=20s \
  --property=DynamicUser=yes \
  --property=NoNewPrivileges=yes \
  --property=PrivateTmp=yes \
  --property=ProtectSystem=strict \
  --property=ProtectHome=yes \
  --property=IPAddressDeny=any \
  --property=IPAddressAllow=localhost \
  --property='RestrictAddressFamilies=AF_UNIX AF_INET' \
  /usr/bin/python3 -I -c '
import errno
import socket

with socket.create_connection(("127.0.0.1", 5432), timeout=3):
    print("LOOPBACK_DATABASE_CONNECT_ALLOWED", flush=True)

try:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as outgoing:
        outgoing.sendto(b"", ("203.0.113.1", 443))
except OSError as error:
    if error.errno not in (errno.EACCES, errno.EPERM):
        raise SystemExit("FAIL: external send failed without proving policy denial: " + str(error))
    print("EXTERNAL_IPV4_SEND_DENIED_BY_POLICY", flush=True)
else:
    raise SystemExit("FAIL: external IPv4 send was allowed")

try:
    with socket.socket(socket.AF_INET6, socket.SOCK_STREAM):
        pass
except OSError as error:
    if error.errno not in (errno.EAFNOSUPPORT, errno.EACCES, errno.EPERM):
        raise SystemExit("FAIL: unexpected IPv6 error: " + str(error))
    print("IPV6_SOCKET_UNAVAILABLE", flush=True)
else:
    raise SystemExit("FAIL: IPv6 sockets remain available outside the intended family restriction")

print("PILOT_TRANSIENT_EGRESS_PROBE_PASSED: application remains stopped; no permanent gate installed.", flush=True)
'
