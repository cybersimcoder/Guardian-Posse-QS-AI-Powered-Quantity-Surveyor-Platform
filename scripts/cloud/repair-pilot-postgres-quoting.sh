#!/usr/bin/env bash
# Fix only the known quoting error in the existing pilot; never reinitialize it.
set -euo pipefail
[[ "$(id -u)" == 0 ]]
CONFIG="/etc/postgresql/15/gppilot/postgresql.conf"
DATA="/srv/guardian-posse/postgresql/15/gppilot"
[[ -f "$DATA/PG_VERSION" && "$(cat "$DATA/PG_VERSION")" == 15 ]]
mountpoint -q /srv/guardian-posse
if systemctl is-active --quiet postgresql@15-gppilot.service; then
  echo "STOP: PostgreSQL is already active; inspect before editing" >&2
  exit 1
fi
install -d -m 0700 /var/backups/guardian-posse
BACKUP="$(mktemp -d /var/backups/guardian-posse/postgresql-quote-fix.XXXXXX)"
cp --preserve=all "$CONFIG" "$BACKUP/postgresql.conf"
echo "Configuration backup: $BACKUP/postgresql.conf"
python3 - "$CONFIG" <<'CONFIG_FIX'
from pathlib import Path
import re, sys
target = Path(sys.argv[1])
if target.is_symlink() or not target.is_file():
    raise SystemExit("STOP: expected a regular configuration file")
lines = target.read_text().splitlines(keepends=True)
for name, expected in {
    "listen_addresses": "127.0.0.1",
    "password_encryption": "scram-sha-256",
}.items():
    matches = [i for i, line in enumerate(lines)
               if re.match(r"^\s*" + name + r"\s*=", line)]
    if len(matches) != 1:
        raise SystemExit("STOP: missing or duplicate setting: " + name)
    i = matches[0]
    value = lines[i].split("=", 1)[1].split("#", 1)[0].strip()
    if value not in (expected, "'" + expected + "'"):
        raise SystemExit("STOP: unexpected current setting: " + name)
    lines[i] = name + " = '" + expected + "'\n"
# Opening the existing file in place preserves its owner and permissions.
target.write_text("".join(lines))
print("Updated only the two known settings with explicit string quotes.")
CONFIG_FIX

cd /tmp
for SETTING in listen_addresses password_encryption; do
  runuser -u postgres -- /usr/lib/postgresql/15/bin/postgres \
    -D "$DATA" -c "config_file=$CONFIG" -C "$SETTING"
done
systemctl reset-failed postgresql@15-gppilot.service
systemctl start postgresql@15-gppilot.service
pg_isready -h 127.0.0.1 -p 5432
for SETTING in data_directory listen_addresses data_checksums password_encryption; do
  runuser -u postgres -- psql -X --set=ON_ERROR_STOP=1 \
    --dbname=postgres --command="SHOW $SETTING;"
done
[[ "$(runuser -u postgres -- psql -XAt --dbname=postgres -c 'SHOW listen_addresses')" == 127.0.0.1 ]]
[[ "$(runuser -u postgres -- psql -XAt --dbname=postgres -c 'SHOW data_directory')" == "$DATA" ]]
[[ "$(runuser -u postgres -- psql -XAt --dbname=postgres -c 'SHOW data_checksums')" == on ]]
[[ "$(runuser -u postgres -- psql -XAt --dbname=postgres -c 'SHOW password_encryption')" == scram-sha-256 ]]
pg_lsclusters
echo "PILOT_DATABASE_CLUSTER_READY: existing data preserved; no application started."
