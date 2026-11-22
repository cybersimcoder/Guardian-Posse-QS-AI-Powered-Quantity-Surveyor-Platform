#!/usr/bin/env bash
# Sourced by the dedicated staging rehearsal, never by the installed DB unit.
rehearsal_db_init() {
  local deployment=$1
  [[ $EUID == 0 && $(hostname -s) == gp-wl-staging-vm ]] || fail 'wrong DB rehearsal host'
  [[ $deployment =~ ^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$ ]] || fail 'invalid rehearsal deployment'
  pg=/usr/lib/postgresql/15/bin
  [[ -x $pg/postgres && -r /opt/gp-wl-staging/pilot/share/schema.sql ]] ||
    fail 'installed PostgreSQL or reviewed pilot schema missing'
  db_work=$(mktemp -d /run/gp-wl-rehearsal-db.XXXXXXXX)
  chmod 0755 "$db_work"
  db_unit=${db_work##*/}.service
  printf '%s\n' "$db_work" > "$work/disposable-path"
  install -d -m 0700 -o postgres -g postgres "$db_work/data"
  install -d -m 0755 -o postgres -g postgres "$db_work/socket"
  install -d -m 0700 "$db_work/custody"
  runuser -u postgres -- "$pg/initdb" -D "$db_work/data" --auth-local=peer --auth-host=reject \
    --no-instructions >/dev/null
  cat > "$db_work/data/pg_hba.conf" <<'HBA'
local all postgres peer
local wl_rehearsal,wl_rehearsal_restore,wl_rehearsal_stale gp-wl-staging peer
local all all reject
HBA
  systemd-run --quiet --unit="$db_unit" --property=User=postgres \
    --property=NoNewPrivileges=yes --property=ProtectSystem=strict \
    --property=ProtectHome=yes --property=RestrictAddressFamilies=AF_UNIX \
    --property="ReadWritePaths=$db_work/data $db_work/socket" \
    --property=RuntimeMaxSec=35min \
    "$pg/postgres" -D "$db_work/data" -c listen_addresses= -c "unix_socket_directories=$db_work/socket"
  printf '%s\n' "$db_unit" > "$work/disposable-unit"
  admin=(runuser -u postgres -- "$pg/psql" -X -w -h "$db_work/socket" -v ON_ERROR_STOP=1)
  for _ in {1..15}; do
    [[ $("${admin[@]}" -qAt -d postgres -c 'SELECT 1' 2>/dev/null) == 1 ]] && break
    sleep 1
  done
  [[ $("${admin[@]}" -qAt -d postgres -c 'SHOW listen_addresses') == "" ]] ||
    fail 'disposable rehearsal database has a TCP listener'
  [[ $("${admin[@]}" -qAt -d postgres -c 'SHOW data_directory') == "$db_work/data" ]] ||
    fail 'disposable cluster identity mismatch'
  "${admin[@]}" -q -d postgres <<'SQL'
CREATE ROLE wl_rehearsal_custodian NOLOGIN;
CREATE ROLE "gp-wl-staging" LOGIN;
CREATE DATABASE wl_rehearsal OWNER wl_rehearsal_custodian;
REVOKE ALL ON DATABASE wl_rehearsal FROM PUBLIC;
GRANT CONNECT ON DATABASE wl_rehearsal TO "gp-wl-staging";
SQL
  # Root reads the staged schema; the PostgreSQL OS account may not traverse
  # the installed package directory. Apply the DDL as the DB custodian.
  {
    printf '%s\n' 'SET ROLE wl_rehearsal_custodian;'
    cat /opt/gp-wl-staging/pilot/share/schema.sql
  } | "${admin[@]}" -q -d wl_rehearsal
  "${admin[@]}" -q -d wl_rehearsal -v deployment="$deployment" <<'SQL'
SET ROLE wl_rehearsal_custodian;
INSERT INTO wl_pilot_binding (deployment_id, workspace, name)
VALUES (:'deployment', 'synthetic-staging', 'Synthetic staging pilot');
GRANT SELECT ON wl_pilot_binding, wl_pilot_evidence TO "gp-wl-staging";
GRANT INSERT ON wl_pilot_evidence, wl_pilot_support_audit TO "gp-wl-staging";
SQL
  [[ $(runuser -u gp-wl-staging -- "$pg/psql" -XwAt -h "$db_work/socket" \
    -d wl_rehearsal -c 'SELECT workspace FROM wl_pilot_binding') == synthetic-staging ]] ||
    fail 'disposable DB runtime role readback failed'
  echo WL_DISPOSABLE_SOCKET_DATABASE_VERIFIED
}

rehearsal_db_dump() {
  local label=$1 path
  [[ $label == before || $label == checkpoint ]] || fail 'invalid dump label'
  path=$db_work/custody/$label.dump
  (set -o noclobber; runuser -u postgres -- "$pg/pg_dump" -w -h "$db_work/socket" \
    -Fc --dbname=wl_rehearsal > "$path")
  (cd -- "$db_work/custody"; sha256sum "$label.dump" > "$label.sha256")
}

rehearsal_db_restore() {
  local label=$1 target=$2
  [[ $label:$target == before:wl_rehearsal_stale || $label:$target == checkpoint:wl_rehearsal_restore ]] ||
    fail 'restore target is outside the disposable rehearsal'
  (cd -- "$db_work/custody"; sha256sum --quiet -c "$label.sha256")
  "${admin[@]}" -q -d postgres -v target="$target" <<'SQL'
CREATE DATABASE :"target" OWNER wl_rehearsal_custodian;
REVOKE ALL ON DATABASE :"target" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"target" TO "gp-wl-staging";
SQL
  # Root holds the dump; postgres only receives it on stdin.
  runuser -u postgres -- "$pg/pg_restore" -w -h "$db_work/socket" \
    --exit-on-error --single-transaction -d "$target" < "$db_work/custody/$label.dump"
}
