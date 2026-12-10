#!/usr/bin/env bash
# Run only on the approved Debian 12 staging VM from a verified extracted package.
set -euo pipefail
export LC_ALL=C
src=$(cd -- "$(dirname -- "$0")/.." && pwd -P)
cd /
disk=/dev/disk/by-id/google-gp-wl-staging-data
mountpoint=/srv/gpwlstaging
dest=/opt/gp-wl-staging/pilot
sys=/etc/systemd/system
cfg=/etc/gp-wl-staging
pg=/usr/lib/postgresql/15/bin
socket=/run/gp-wl-staging-pg
service=gp-wl-staging-closed.service
dbunit=gp-wl-staging-postgres.service
mountunit=srv-gpwlstaging.mount
mode=${1:---check}
[[ $# -le 1 && ( "$mode" == --check || "$mode" == --install ) && $EUID == 0 ]] ||
  { echo 'Run as root with --check or --install.' >&2; exit 2; }
fail() { printf 'STOP: %s\n' "$*" >&2; exit 1; }
for tool in blkid blockdev curl dpkg findmnt lsblk mkfs.ext4 pg_lsclusters runuser ss systemctl wipefs; do
  command -v "$tool" >/dev/null || fail "missing prerequisite: $tool"
done

grep -qx 'VERSION_ID="12"' /etc/os-release && [[ $(dpkg --print-architecture) == amd64 ]] ||
  fail 'expected Debian 12 amd64'
[[ $(hostname -s) == gp-wl-staging-vm ]] || fail 'unexpected guest hostname'
[[ -x "$pg/initdb" && -x "$pg/postgres" && -x "$pg/pg_isready" && -x "$pg/psql" ]] ||
  fail 'offline PostgreSQL 15 server and client prerequisites are missing'
getent passwd postgres >/dev/null || fail 'PostgreSQL system identity missing'
[[ -z $(pg_lsclusters --no-header) ]] || fail 'another Debian PostgreSQL cluster exists'
! getent passwd gp-wl-staging >/dev/null && ! getent group gp-wl-staging >/dev/null ||
  fail 'pilot service identity already exists'
for p in "$dest" "$cfg" "$mountpoint" "$sys/$mountunit" "$sys/$dbunit" "$sys/$service"; do
  [[ ! -e "$p" && ! -L "$p" ]] || fail "occupied path: $p"
done
[[ -z $(ss -H -ltn '( sport = :18444 or sport = :5432 )') ]] || fail 'listener already occupied'

(cd "$src"; sha256sum --strict -c MANIFEST.sha256 >/dev/null)
[[ -f "$src/public/workspace.html" && ! -e "$src/public/index.html" ]] || fail 'not the restricted Composer build'
[[ $("$src/bin/node" --version) == v22.23.5 ]] || fail 'unexpected bundled Node runtime'
[[ -L "$disk" && -b "$disk" ]] || fail 'dedicated Google data disk not found'
[[ $(blockdev --getsize64 "$disk") == 53687091200 ]] || fail 'dedicated disk capacity does not match'
if [[ $(lsblk -ndo TYPE "$disk") != disk || $(lsblk -nr -o TYPE "$disk") != disk ||
      -n $(lsblk -nr -o MOUNTPOINTS "$disk") ]]; then
  fail 'dedicated disk has child devices or mount points'
fi
if ! signatures=$(wipefs --no-act --noheadings --output TYPE "$disk") || [[ -n "$signatures" ]]; then
  fail 'existing disk signature or probe error; refusing to format'
fi
root_device=$(findmnt -n -o SOURCE /)
[[ -b "$root_device" ]] || fail 'cannot resolve root device'
if lsblk -srnp -o NAME "$root_device" | grep -Fx "$(readlink -f "$disk")" >/dev/null; then
  fail 'selected disk is part of the root filesystem'
fi
echo 'CLOSED_INSTALL_PREFLIGHT_OK: verified package, Debian PostgreSQL and empty dedicated disk.'
[[ "$mode" == --install ]] || exit 0
trap 'echo "STOP: installation did not complete. Review partial host state; do not rerun or format again." >&2' ERR

# The only destructive operation is formatting the independently verified new disk.
mkfs.ext4 -q -L gp_wl_staging "$disk"
uuid=$(blkid -s UUID -o value "$disk")
[[ "$uuid" =~ ^[0-9a-f-]{36}$ ]] || fail 'filesystem UUID unavailable'
install -d -m 0755 "$mountpoint" "$dest" "$cfg"
cat >"$sys/$mountunit" <<EOF
[Unit]
Description=Dedicated staging data disk
[Mount]
What=/dev/disk/by-uuid/$uuid
Where=$mountpoint
Type=ext4
Options=nodev,nosuid
[Install]
WantedBy=local-fs.target
EOF
systemctl daemon-reload
systemctl start "$mountunit"
[[ $(findmnt -n -o UUID --target "$mountpoint") == "$uuid" ]] || fail 'wrong staging mount'
groupadd --system gp-wl-staging
useradd --system --gid gp-wl-staging --shell /usr/sbin/nologin --no-create-home gp-wl-staging
install -d -m 0700 -o postgres -g postgres "$mountpoint/postgres"
runuser -u postgres -- "$pg/initdb" --pgdata="$mountpoint/postgres" --auth-local=peer --auth-host=reject --no-instructions >/dev/null
cat >"$mountpoint/postgres/pg_hba.conf" <<'HBA'
local all postgres peer
local wl_staging gp-wl-staging peer
local all all reject
HBA
cat >"$sys/$dbunit" <<EOF
[Unit]
Description=Dedicated closed staging PostgreSQL instance
RequiresMountsFor=$mountpoint
After=$mountunit
[Service]
User=postgres
Group=postgres
RuntimeDirectory=gp-wl-staging-pg
RuntimeDirectoryMode=0755
ExecStart=$pg/postgres -D $mountpoint/postgres -c listen_addresses= -c unix_socket_directories=$socket
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=$mountpoint/postgres $socket
RestrictAddressFamilies=AF_UNIX
[Install]
WantedBy=multi-user.target
EOF
cp -R -- "$src"/{bin,public,share} "$dest/"
chown -R root:root "$dest"
# A private staging umask must not carry into the installed runtime.
find "$dest" -type d -exec chmod 0755 {} +
find "$dest" -type f -exec chmod 0644 {} +
chmod 0755 "$dest/bin/node"
install -m 0644 "$src/share/white-label-closed.service" "$sys/$service"
id=$(cat /proc/sys/kernel/random/uuid)
printf '{"host":"pilot-staging.guardianposse.com","workspace":"synthetic-staging","deploymentId":"%s","suspended":true,"owner":{"subject":"synthetic_unassigned","email":"unassigned@example.invalid"},"hub":null,"support":null,"checkpoint":{"count":0,"head":"%064d"}}\n' \
  "$id" 0 > "$cfg/authority.json"
chown root:gp-wl-staging "$cfg/authority.json"
chmod 0640 "$cfg/authority.json"
systemctl daemon-reload
systemctl start "$dbunit"
for ((i=0;i<15;i++)); do "$pg/pg_isready" -q -h "$socket" && break; sleep 1; done
"$pg/pg_isready" -q -h "$socket" || fail 'dedicated PostgreSQL did not start'
admin=(runuser -u postgres -- "$pg/psql" -X -h "$socket" -v ON_ERROR_STOP=1)
"${admin[@]}" -d postgres <<'SQL'
CREATE ROLE wl_staging_custodian NOLOGIN;
CREATE ROLE "gp-wl-staging" LOGIN;
CREATE DATABASE wl_staging OWNER wl_staging_custodian;
REVOKE ALL ON DATABASE wl_staging FROM PUBLIC;
GRANT CONNECT ON DATABASE wl_staging TO "gp-wl-staging";
SQL
"${admin[@]}" -d wl_staging -v deployment_id="$id" <<'SQL'
SET ROLE wl_staging_custodian;
\i /opt/gp-wl-staging/pilot/share/schema.sql
INSERT INTO wl_pilot_binding (deployment_id, workspace, name)
VALUES (:'deployment_id', 'synthetic-staging', 'Synthetic staging pilot');
GRANT SELECT ON wl_pilot_binding, wl_pilot_evidence TO "gp-wl-staging";
GRANT INSERT ON wl_pilot_evidence, wl_pilot_support_audit TO "gp-wl-staging";
SQL
readback=$(runuser -u gp-wl-staging -- "$pg/psql" -XAt -h "$socket" -d wl_staging \
  -c "SELECT workspace FROM wl_pilot_binding WHERE singleton")
[[ "$readback" == synthetic-staging ]] || fail 'runtime-role binding readback failed'
systemctl start "$service"
for ((i=0;i<15;i++)); do
  curl -fsS -H 'Host: pilot-staging.guardianposse.com' http://127.0.0.1:18444/healthz >/dev/null 2>&1 && break
  sleep 1
done
curl -fsS -H 'Host: pilot-staging.guardianposse.com' http://127.0.0.1:18444/healthz
test "$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: pilot-staging.guardianposse.com' \
  http://127.0.0.1:18444/api/white-label-pilot/workspace)" == 403
test "$(curl -s -o /dev/null -w '%{http_code}' -H 'Host: wrong.example.invalid' http://127.0.0.1:18444/healthz)" == 421
systemctl enable "$mountunit" "$dbunit" "$service"
echo 'CLOSED_INSTALL_VERIFIED: local synthetic database, loopback health and denied owner access.'
