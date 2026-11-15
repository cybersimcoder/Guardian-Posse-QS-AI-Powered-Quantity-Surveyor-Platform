#!/usr/bin/env bash
# Operator-run on the new VM as root. FORMATS ONLY the guarded new 50-GiB disk.
# No application credentials, application schema, or external database access.
set -euo pipefail
[[ "$(id -u)" == 0 ]] || { echo "STOP: root is required" >&2; exit 1; }
. /etc/os-release
[[ "$ID" == debian && "$VERSION_ID" == 12 ]] ||
  { echo "STOP: expected Debian 12" >&2; exit 1; }
DISK="/dev/disk/by-id/google-gp-cloud-pilot-data"
MOUNT="/srv/guardian-posse"
[[ -b "$DISK" ]] || { echo "STOP: missing pilot data disk" >&2; exit 1; }
[[ ! -e "$MOUNT" && ! -L "$MOUNT" ]] ||
  { echo "STOP: data mount path already exists; inspect partial state" >&2; exit 1; }
if grep -Eq '^[^#].*[[:space:]]/srv/guardian-posse[[:space:]]' /etc/fstab; then
  echo "STOP: existing data mount configuration" >&2
  exit 1
fi
if command -v pg_lsclusters >/dev/null && [[ -n "$(pg_lsclusters --no-header)" ]]; then
  echo "STOP: an existing PostgreSQL cluster was found" >&2
  exit 1
fi

BLOCK_JSON="$(lsblk --json --bytes --output NAME,TYPE,SIZE,RO,MOUNTPOINTS "$DISK")"
SIGNATURE_JSON="$(wipefs --no-act --json "$DISK")"
python3 - "$BLOCK_JSON" "$SIGNATURE_JSON" <<'DISK_GUARD'
import json, sys
devices = json.loads(sys.argv[1]).get("blockdevices", [])
signatures = json.loads(sys.argv[2]).get("signatures")
if len(devices) != 1:
    raise SystemExit("STOP: expected exactly one data disk")
disk = devices[0]
if (disk.get("type") != "disk"
        or int(disk.get("size", 0)) != 50 * 1024**3
        or disk.get("ro") not in (False, 0)
        or disk.get("children")
        or "mountpoints" not in disk
        or any(disk["mountpoints"])
        or signatures != []):
    raise SystemExit("STOP: data disk is not blank, unmounted, writable 50 GiB")
print("NEW_DATA_DISK_CONFIRMED: formatting only the new 50-GiB pilot disk")
DISK_GUARD

trap 'echo "STOP: initialization failed. Preserve partial state and report the error; do not rerun or delete anything automatically." >&2' ERR
mkfs.ext4 -L gp-pilot-data "$DISK"
install -d -m 0755 "$MOUNT"
UUID="$(blkid -s UUID -o value "$DISK")"
[[ "$UUID" =~ ^[a-fA-F0-9-]{36}$ ]]
cp --no-clobber /etc/fstab "/etc/fstab.gp-pilot.$(date +%s)"
printf 'UUID=%s %s ext4 defaults,nodev,nosuid 0 2\n' "$UUID" "$MOUNT" >> /etc/fstab
systemctl daemon-reload
mount "$MOUNT"
[[ "$(findmnt -n -o UUID --target "$MOUNT")" == "$UUID" ]]

export DEBIAN_FRONTEND=noninteractive
apt-get -o DPkg::Lock::Timeout=120 install -y --no-install-recommends postgresql-common
[[ -z "$(pg_lsclusters --no-header)" ]]
# Prevent the server package from creating an unintended main cluster on root.
if grep -Eq '^[[:space:]]*create_main_cluster[[:space:]]*=' /etc/postgresql-common/createcluster.conf; then
  echo "STOP: existing explicit cluster-creation policy; inspect it" >&2
  exit 1
fi
printf '\ncreate_main_cluster = false\n' >> /etc/postgresql-common/createcluster.conf
apt-get -o DPkg::Lock::Timeout=120 install -y --no-install-recommends postgresql-15
[[ -z "$(pg_lsclusters --no-header)" ]]
install -d -o postgres -g postgres -m 0700 "$MOUNT/postgresql"
install -d -o postgres -g postgres -m 0700 "$MOUNT/postgresql/15"
pg_createcluster 15 gppilot --datadir="$MOUNT/postgresql/15/gppilot" \
  --port=5432 --locale=C.UTF-8 --start-conf=auto \
  --pgoption="listen_addresses='127.0.0.1'" \
  --pgoption="password_encryption='scram-sha-256'" \
  -- --data-checksums --auth-local=peer --auth-host=scram-sha-256

# pg_createcluster preserves literal option tokens; parse before daemon startup.
cd /tmp
[[ "$(runuser -u postgres -- /usr/lib/postgresql/15/bin/postgres \
  -D "$MOUNT/postgresql/15/gppilot" \
  -c config_file=/etc/postgresql/15/gppilot/postgresql.conf \
  -C listen_addresses)" == 127.0.0.1 ]]
[[ "$(runuser -u postgres -- /usr/lib/postgresql/15/bin/postgres \
  -D "$MOUNT/postgresql/15/gppilot" \
  -c config_file=/etc/postgresql/15/gppilot/postgresql.conf \
  -C password_encryption)" == scram-sha-256 ]]

install -d -m 0755 /etc/systemd/system/postgresql@15-gppilot.service.d
printf '[Unit]\nRequiresMountsFor=/srv/guardian-posse\n' \
  > /etc/systemd/system/postgresql@15-gppilot.service.d/data-mount.conf
systemctl daemon-reload
systemctl enable postgresql.service
systemctl start postgresql@15-gppilot.service
pg_isready -h 127.0.0.1 -p 5432

cd /tmp
runuser -u postgres -- psql --no-psqlrc --set=ON_ERROR_STOP=1 --dbname=postgres \
  --command="SHOW data_directory;" \
  --command="SHOW listen_addresses;" \
  --command="SHOW data_checksums;" \
  --command="SHOW password_encryption;"
[[ "$(runuser -u postgres -- psql -XAt --dbname=postgres -c 'SHOW data_directory')" == "$MOUNT/postgresql/15/gppilot" ]]
[[ "$(runuser -u postgres -- psql -XAt --dbname=postgres -c 'SHOW listen_addresses')" == 127.0.0.1 ]]
[[ "$(runuser -u postgres -- psql -XAt --dbname=postgres -c 'SHOW data_checksums')" == on ]]
pg_lsclusters
df -h "$MOUNT"
echo "PILOT_DATABASE_CLUSTER_READY: loopback-only; no application schema or credentials created."
