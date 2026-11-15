#!/usr/bin/env bash
# Target qualification only: transient unit, no application or persistent config.
set -euo pipefail
[[ "$(id -u)" == 0 ]] || { echo "STOP: root is required" >&2; exit 1; }
[[ "$(hostname)" == gp-cloud-pilot-1 ]] || { echo "STOP: wrong target host" >&2; exit 1; }
UNIT="gp-cloud-egress-check-$(date +%s)-$$"
if systemd-run \
  --unit="$UNIT" \
  --wait --collect --service-type=exec \
  --property=TimeoutStartSec=10s \
  --property=RuntimeMaxSec=20s \
  --property=StandardOutput=journal \
  --property=StandardError=journal \
  --property=DynamicUser=yes \
  --property=NoNewPrivileges=yes \
  --property=PrivateTmp=yes \
  --property=ProtectSystem=strict \
  --property=ProtectHome=yes \
  --property=IPAddressDeny=any \
  --property=IPAddressAllow=localhost \
  --property='RestrictAddressFamilies=AF_UNIX AF_INET' \
  /usr/bin/python3 -I -c '
print("PROBE_PYTHON_STARTED", flush=True)
import faulthandler
faulthandler.enable()
faulthandler.dump_traceback_later(8, exit=True)
import errno
print("PROBE_STEP=socket_import", flush=True)
import socket

print("PROBE_STEP=loopback_connect", flush=True)
with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as database:
    database.settimeout(3)
    database.connect(("127.0.0.1", 5432))
    print("LOOPBACK_DATABASE_CONNECT_ALLOWED", flush=True)

print("PROBE_STEP=external_send", flush=True)
try:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as outgoing:
        outgoing.settimeout(3)
        outgoing.sendto(b"", ("203.0.113.1", 443))
except OSError as error:
    if error.errno not in (errno.EACCES, errno.EPERM):
        raise SystemExit("FAIL: external send failed without proving policy denial: " + str(error))
    print("EXTERNAL_IPV4_SEND_DENIED_BY_POLICY", flush=True)
else:
    raise SystemExit("FAIL: external IPv4 send was allowed")

print("PROBE_STEP=ipv6_socket", flush=True)
try:
    with socket.socket(socket.AF_INET6, socket.SOCK_STREAM):
        pass
except OSError as error:
    if error.errno not in (errno.EAFNOSUPPORT, errno.EACCES, errno.EPERM):
        raise SystemExit("FAIL: unexpected IPv6 error: " + str(error))
    print("IPV6_SOCKET_UNAVAILABLE", flush=True)
else:
    raise SystemExit("FAIL: IPv6 sockets remain available outside the intended family restriction")

faulthandler.cancel_dump_traceback_later()
print("PILOT_TRANSIENT_EGRESS_PROBE_PASSED: application remains stopped; no permanent gate installed.", flush=True)
'
then
  RESULT=0
else
  RESULT=$?
fi
printf '\n=== PROBE JOURNAL: %s ===\n' "$UNIT"
journalctl --unit="$UNIT" --no-pager --lines=80 --output=cat
exit "$RESULT"
