#!/usr/bin/env bash
# Transient probe; optional explicit mode creates only a dedicated local account.
set -euo pipefail
[[ "$(id -u)" == 0 ]] || { echo "STOP: root is required" >&2; exit 1; }
[[ "$(hostname)" == gp-cloud-pilot-1 ]] || { echo "STOP: wrong target host" >&2; exit 1; }
IDENTITY=(--property=DynamicUser=yes)
case "${1:-dynamic}" in
  dynamic) ;;
  --prepare-dedicated-account)
    exec 9>/run/lock/gp-cloud-runtime-account.lock
    flock -n 9 || { echo "STOP: another account qualification is running" >&2; exit 1; }
    IDS="$(/usr/bin/python3 -I - <<'PYACCOUNT'
from pathlib import Path
import subprocess
import sys

name = "gp-cloud-runtime"
comment = "Guardian Posse cloud pilot runtime"
def rows(path):
    return [line.split(":") for line in Path(path).read_text().splitlines() if line]
def stop(message):
    raise SystemExit("STOP: " + message)
def validate():
    users, groups, shadows = rows("/etc/passwd"), rows("/etc/group"), rows("/etc/shadow")
    matches = [u for u in users if u[0] == name]
    if len(matches) != 1:
        stop("expected exactly one local runtime account")
    u = matches[0]
    uid, gid = int(u[2]), int(u[3])
    if not (1 <= uid < 1000 and 1 <= gid < 1000):
        stop("runtime account must have non-root system UID/GID")
    if u[4:] != [comment, "/nonexistent", "/usr/sbin/nologin"]:
        stop("existing runtime account configuration differs")
    if sum(int(x[2]) == uid for x in users) != 1:
        stop("runtime UID is shared")
    own = [g for g in groups if int(g[2]) == gid]
    if len(own) != 1 or own[0][0] != name or own[0][3]:
        stop("runtime group must be dedicated and have no listed members")
    if any(int(x[3]) == gid and x[0] != name for x in users):
        stop("runtime primary group is shared")
    if any(name in g[3].split(",") for g in groups):
        stop("runtime account has listed group memberships")
    locks = [s[1] for s in shadows if s[0] == name]
    if len(locks) != 1 or not locks[0].startswith(("!", "*")):
        stop("runtime password must be locked")
    if Path("/nonexistent").exists():
        stop("configured no-home path unexpectedly exists")
    return uid, gid

if not Path("/usr/sbin/nologin").is_file():
    stop("nologin executable is missing")
if not any(u[0] == name for u in rows("/etc/passwd")):
    if any(g[0] == name for g in rows("/etc/group")):
        stop("runtime group name already exists without the account")
    # useradd also refuses identity-service name collisions; never modify them.
    subprocess.run([
        "/usr/sbin/useradd", "--system", "--user-group", "--no-create-home",
        "--home-dir", "/nonexistent", "--shell", "/usr/sbin/nologin",
        "--comment", comment, name
    ], check=True, env={"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LANG": "C"}, timeout=20)
uid, gid = validate()
print("DEDICATED_ACCOUNT_CHECKED: no login, locked password, no home or extra local groups", file=sys.stderr)
print(uid, gid)
PYACCOUNT
)"
    read -r RUNTIME_UID RUNTIME_GID <<<"$IDS"
    IDENTITY=(--property="User=$RUNTIME_UID" --property="Group=$RUNTIME_GID"
              --property=SupplementaryGroups=)
    printf 'PROBE_IDENTITY: dedicated local UID=%s GID=%s\n' "$RUNTIME_UID" "$RUNTIME_GID"
    ;;
  *) echo "STOP: unsupported probe mode" >&2; exit 1 ;;
esac
UNIT="gp-cloud-egress-check-$(date +%s)-$$"
if systemd-run \
  --unit="$UNIT" \
  --wait --collect --service-type=exec \
  --property=TimeoutStartSec=10s \
  --property=RuntimeMaxSec=20s \
  --property=StandardOutput=journal \
  --property=StandardError=journal \
  "${IDENTITY[@]}" \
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
