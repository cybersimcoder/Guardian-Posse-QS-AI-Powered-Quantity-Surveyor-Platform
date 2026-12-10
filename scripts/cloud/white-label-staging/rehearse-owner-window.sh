#!/usr/bin/env bash
# Run with bash in the operator's authenticated Google Cloud Shell.
set +x
set -euo pipefail
umask 077

fail() { printf 'STOP: %s\n' "$*" >&2; exit 1; }
if [[ ${1-} != --vm ]]; then
  ssh=(gcloud compute ssh gp-wl-staging-vm --project=white-label-platform-515500
    --zone=us-central1-a --tunnel-through-iap
    --ssh-key-file="$HOME/.ssh/google_compute_engine" --ssh-key-expire-after=10m)
  script=$(cat -- "${BASH_SOURCE[0]}")
  if [[ ${1-} == --full ]]; then
    dir=$(dirname -- "${BASH_SOURCE[0]}")
    printf -v script 'full=1\ndb_source=%q\nauthority_source=%q\nflow_source=%q\n%s' \
      "$(cat -- "$dir/rehearsal-db.sh")" "$(cat -- "$dir/rehearsal-authority.mjs")" \
      "$(cat -- "$dir/rehearsal-full-flow.sh")" "$script"
  elif [[ $# != 0 ]]; then
    fail 'expected no argument or --full'
  fi
  preflight='for port in 18448 18449; do
    listeners=$(ss -H -ltn "sport = :$port") || exit 1
    if [ -z "$listeners" ]; then printf "%s\n" "$port"; exit 0; fi
  done
  printf "busy\n"
  ss -H -ltn "( sport = :18448 or sport = :18449 )" >&2'
  port=$("${ssh[@]}" --command="$preflight" -- -T -o ControlMaster=no \
    -o ControlPath=none -o ClearAllForwardings=yes) || fail 'read-only Clerk port check failed'
  case $port in
    18448|18449) echo "WL_CLERK_REHEARSAL_PORT_SELECTED=$port" ;;
    busy) fail 'both rehearsal ports are occupied; no forward or staging change was made' ;;
    *) fail 'unexpected output from the Clerk port check; no forward was opened' ;;
  esac
  printf -v remote 'sudo -n bash -c %q -- --vm %q' "$script" "$port"
  rc=0
  "${ssh[@]}" --command="$remote" -- -tt -o ControlMaster=no -o ControlPath=none \
    -o ExitOnForwardFailure=yes -o ServerAliveInterval=20 -o ServerAliveCountMax=3 \
    -R "127.0.0.1:$port:api.clerk.com:443" || rc=$?
  if [[ $rc == 255 ]]; then
    echo 'SSH failed. Checking the previously working port and current route without opening a forward.'
    "${ssh[@]}" --command='sudo -n ss -H -ltnp "( sport = :18448 or sport = :18449 )"; sudo -n grep -F proxy_pass /etc/gp-wl-staging/nginx.conf; systemctl is-active gp-wl-staging-auth-shadow.service || true' || true
  fi
  exit "$rc"
fi

clerk_port=${2-}
[[ $# == 2 && ( $clerk_port == 18448 || $clerk_port == 18449 ) ]] || fail 'invalid rehearsal port'
cfg=/etc/gp-wl-staging
conf=$cfg/nginx.conf
authority=$cfg/authority.json
settings=$cfg/auth-shadow.env
record=$cfg/synthetic-owner-candidate.json
node=/opt/gp-wl-staging/pilot/bin/node
bundle=/opt/gp-wl-staging/auth-shadow
closed=gp-wl-staging-closed.service
proxy=gp-wl-staging-nginx.service
candidate=gp-wl-staging-auth-shadow.service
timer=gp-wl-owner-window-rollback
dropdir=/run/systemd/system/$candidate.d
drop=$dropdir/80-owner-window.conf
host=pilot-staging.guardianposse.com
base=http://127.0.0.1:18447
api=/api/white-label-pilot
[[ $EUID == 0 && $(hostname -s) == gp-wl-staging-vm ]] || fail 'wrong VM or privilege'
exec 8>/run/gp-wl-owner-window.lock
flock -n 8 || fail 'another owner window is running'
for unit in "$closed" "$proxy"; do systemctl is-active --quiet "$unit" || fail "$unit inactive"; done
for unit in "$candidate" "$timer.timer" "$timer.service"; do
  ! systemctl is-active --quiet "$unit" || fail "$unit already active"
done
[[ ! -e $dropdir && ! -L $dropdir ]] || fail 'candidate override already exists'
[[ -f $conf && ! -L $conf && $(grep -Fc 'proxy_pass http://127.0.0.1:18444;' "$conf") == 1 ]] || fail 'expected closed proxy route'
[[ -f $settings && ! -L $settings && $(stat -c %u:%a "$settings") == 0:600 ]] || fail 'unsafe Clerk settings'
[[ -f $authority && ! -L $authority && $(stat -c %U:%G:%a "$authority") == root:gp-wl-staging:640 ]] || fail 'unexpected authority custody'
[[ $(ss -H -ltn "sport = :$clerk_port" | awk '{print $4}') == "127.0.0.1:$clerk_port" ]] || fail 'expected a single loopback-only Clerk forward'
(cd "$bundle"; sha256sum --quiet -c MANIFEST.sha256) || fail 'candidate manifest mismatch'
[[ -f $bundle/white-label-auth-shadow.service ]] || fail 'candidate unit absent'
unit_path=$(systemctl show -p FragmentPath --value "$candidate")
cmp -s "$unit_path" "$bundle/white-label-auth-shadow.service" || fail 'candidate unit differs from package'
[[ -z $(systemctl show -p DropInPaths --value "$candidate") ]] || fail 'unexpected candidate override'

curl_local=(curl -q --noproxy '*' --connect-timeout 3 --max-time 10 -sS)
clerk=("${curl_local[@]}" --connect-to "api.clerk.com:443:127.0.0.1:$clerk_port")
check_status() {
  local expected=$1 code
  shift
  code=$("${curl_local[@]}" -o /dev/null -w '%{http_code}' "$@")
  [[ $code == "$expected" ]] || fail "expected HTTP $expected, got $code"
}
check_status 403 -H "Host: $host" "http://127.0.0.1:18444$api/workspace"
check_status 421 -H 'Host: wrong.example.invalid' http://127.0.0.1:18444/healthz
[[ $("${clerk[@]}" -o /dev/null -w '%{http_code}' https://api.clerk.com/v1/users) == 401 ]] || fail 'Clerk forward did not return expected unauthenticated status'
read_staged_owner() {
  "$node" -e '
    const fs = require("node:fs");
    const [record, authority] = process.argv.slice(1).map(path => JSON.parse(fs.readFileSync(path, "utf8")));
    const owner = record.owner;
    if (typeof record.deploymentId !== "string" || record.deploymentId !== authority.deploymentId ||
        record.workspace !== "synthetic-staging" || record.workspace !== authority.workspace ||
        typeof record.verifiedAt !== "string" || !Number.isFinite(Date.parse(record.verifiedAt)) ||
        typeof owner?.subject !== "string" || !/^user_[A-Za-z0-9]{8,75}$/.test(owner.subject) ||
        typeof owner?.email !== "string" || !/^[^@\s]+@[^@\s]+$/.test(owner.email) || owner.email.length > 254) process.exit(1);
    process.stdout.write(owner.subject + "\n" + owner.email);
  ' "$record" "$authority" 2>/dev/null
}
if [[ -e $record || -L $record ]]; then
  [[ -f $record && ! -L $record && $(stat -c %u:%a "$record") == 0:600 ]] || fail 'unsafe staged owner record'
  staged=$(read_staged_owner) || fail 'staged owner record does not match this deployment'
  subject=${staged%%$'\n'*}
  email=${staged#*$'\n'}
  unset staged
  echo WL_STAGED_SYNTHETIC_OWNER_LOADED
else
  read -r -s -t 120 -p 'Same synthetic Clerk user ID (hidden): ' subject; echo
  read -r -s -t 120 -p 'Same synthetic verified primary email (hidden): ' email; echo
fi
[[ $subject =~ ^user_[A-Za-z0-9]{8,75}$ && $email =~ ^[^@[:space:]]+@[^@[:space:]]+$ && ${#email} -le 254 ]] || fail 'invalid identity format'
secret=$(sed -n 's/^CLERK_SECRET_KEY=//p' "$settings")
[[ $secret =~ ^sk_test_[A-Za-z0-9_-]{8,400}$ ]] || fail 'expected dedicated development Clerk settings'
verify_staging_owner() {
  [[ $1 =~ ^user_[A-Za-z0-9]{8,75}$ && $2 =~ ^[^@[:space:]]+@[^@[:space:]]+$ && ${#2} -le 254 ]] ||
    return 1
  printf 'header = "Authorization: Bearer %s"\n' "$secret" | "${clerk[@]}" \
  --config - -f "https://api.clerk.com/v1/users/$1" | OWNER_ID="$1" OWNER_EMAIL="$2" \
  "$node" -e '
    const fs = require("node:fs");
    try {
      const u = JSON.parse(fs.readFileSync(0, "utf8"));
      const a = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
      const p = u.email_addresses?.find(e => e.id === u.primary_email_address_id);
      if (u.id !== process.env.OWNER_ID || p?.verification?.status !== "verified" ||
          p.email_address?.toLowerCase() !== process.env.OWNER_EMAIL.toLowerCase() ||
          a.host !== "pilot-staging.guardianposse.com" || a.workspace !== "synthetic-staging" ||
          a.suspended !== true || a.owner?.subject !== "synthetic_unassigned" ||
          a.hub !== null || a.support !== null || a.checkpoint?.count !== 0 ||
          a.checkpoint?.head !== "0".repeat(64)) process.exit(1);
      process.stdout.write(JSON.stringify({...a,suspended:false,
        owner:{subject:u.id,email:p.email_address.toLowerCase()}}));
    } catch { process.exit(1); }
  ' "$authority"
}
verified=$(verify_staging_owner "$subject" "$email") || fail 'Clerk identity or closed staging authority did not match'
if [[ ${full:-0} == 1 ]]; then
  source /dev/stdin <<< "$db_source"
  source /dev/stdin <<< "$flow_source"
  full_verify_additional_accounts "$subject" "$email"
fi
unset subject email secret
echo WL_SYNTHETIC_OWNER_VERIFIED_NOT_ADMITTED

work=$(mktemp -d /run/gp-wl-owner-window.XXXXXXXX)
chown root:gp-wl-staging "$work"
chmod 0750 "$work"
cp -p -- "$conf" "$work/closed.conf"
sed 's@proxy_pass http://127\.0\.0\.1:18444;@proxy_pass http://127.0.0.1:18447;@' "$conf" > "$work/open.conf"
nginx -t -c "$work/open.conf"
duration=10min
[[ ${full:-0} != 1 ]] || duration=30min
write_override() {
  printf '[Service]\nEnvironment=WL_PILOT_AUTH_SHADOW=0\nEnvironment=WL_PILOT_AUTHORITY_FILE=%s/authority.json\nEnvironment=CLERK_API_URL=https://api.clerk.com:%s\nRuntimeMaxSec=%s\n' "$work" "$clerk_port" "$duration"
  if [[ $# == 1 ]]; then
    case $1 in wl_rehearsal|wl_rehearsal_restore|wl_rehearsal_stale) ;; *) fail 'unexpected DB name';; esac
    printf 'Environment=WL_PILOT_DATABASE_URL=postgresql://gp-wl-staging@localhost/%s?host=%s/socket\n' "$1" "$db_work"
  fi
}
write_override > "$work/override.conf"
cat > "$work/restore.sh" <<'RESTORE'
set -euo pipefail
work=$(dirname -- "$0")
conf=/etc/gp-wl-staging/nginx.conf
candidate=gp-wl-staging-auth-shadow.service
dropdir=/run/systemd/system/$candidate.d
drop=$dropdir/80-owner-window.conf
exec 9>"$work/config.lock"
flock -x 9
systemctl stop "$candidate"
db_stop=0
if [[ -f $work/disposable-unit ]]; then
  read -r db_unit < "$work/disposable-unit"
  if [[ $db_unit =~ ^gp-wl-rehearsal-db\.[A-Za-z0-9]{8}\.service$ ]]; then
    systemctl stop "$db_unit" || db_stop=1
  else
    db_stop=1
  fi
fi
rm -f -- "$work/authority.json" "$work/authority.next" "$work/identity.next"
if cmp -s "$work/open.conf" "$conf"; then
  tmp=$(mktemp /etc/gp-wl-staging/nginx.restore.XXXXXXXX)
  cp -p -- "$work/closed.conf" "$tmp"
  mv -T -- "$tmp" "$conf"
fi
cmp -s "$work/closed.conf" "$conf" || { echo 'STOP: unexpected proxy config; candidate stopped'; exit 1; }
nginx -t -c "$conf"
systemctl kill --kill-who=main --signal=HUP gp-wl-staging-nginx.service
if [[ -e $drop || -L $drop ]]; then
  [[ ! -L $drop ]] && cmp -s "$work/override.conf" "$drop" || { echo 'STOP: unexpected override; candidate stopped'; exit 1; }
  rm -- "$drop"
fi
if [[ -d $dropdir ]]; then rmdir -- "$dropdir"; fi
systemctl daemon-reload
! systemctl is-active --quiet "$candidate" || exit 1
echo WL_CLOSED_BROWSER_ROUTE_RESTORED
(( db_stop == 0 )) || { echo 'STOP: check disposable database shutdown; closed route was restored' >&2; exit 1; }
RESTORE

# Independent restore survives loss of the operator SSH session. The transient
# service must not inherit the interactive run's lock.
systemd-run --quiet --on-active="$duration" --unit="$timer" /bin/bash "$work/restore.sh" 8>&-
finish() {
  local rc=$?
  trap - EXIT
  if bash "$work/restore.sh" 8>&-; then
    systemctl stop "$timer.timer"
    check_status 403 -H "Host: $host" "http://127.0.0.1:18444$api/workspace"
    echo WL_CLOSED_LOOPBACK_DENIAL_VERIFIED
  else
    exit 1
  fi
  exit "$rc"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
(
  flock -x 9
  systemctl is-active --quiet "$timer.timer" || fail 'rollback timer not active'
  if [[ ${full:-0} == 1 ]]; then
    full_prepare_disposable_db
    write_override wl_rehearsal > "$work/override.conf"
    printf '%s\n' "$authority_source" > "$work/authority-helper.mjs"
  fi
  printf '%s\n' "$verified" > "$work/authority.next"
  chown root:gp-wl-staging "$work/authority.next"
  chmod 0640 "$work/authority.next"
  mv -T -- "$work/authority.next" "$work/authority.json"
  mkdir -m 0755 -- "$dropdir"
  install -m 0644 -- "$work/override.conf" "$drop"
  systemctl daemon-reload
  systemctl start "$candidate"
  health=
  for i in {1..15}; do
    health=$("${curl_local[@]}" -f -H "Host: $host" "$base/healthz" 2>/dev/null) && break
    sleep 1
  done
  [[ $health == *'"customerReady":false'* ]] || fail 'candidate health not confirmed'
  check_status 403 -H "Host: $host" "$base$api/workspace"
  check_status 403 -H "Host: $host" "$base$api/support"
  check_status 421 -H 'Host: wrong.example.invalid' "$base/healthz"
  check_status 421 -H "Host: $host" -H 'Origin: https://wrong.example.invalid' "$base$api/workspace"
  check_status 404 -H "Host: $host" "$base/api/admin"
  "${curl_local[@]}" -H "Host: $host" -D "$work/headers" -o "$work/denial.json" "$base$api/workspace"
  grep -qi '^cache-control: private, no-store' "$work/headers" || fail 'missing no-store'
  "$node" -e 'const d=JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8")); if(Object.keys(d).length!==1 || d.error!=="pilot_owner_required") process.exit(1)' "$work/denial.json"
  echo WL_STAGING_LOOPBACK_DENIALS_VERIFIED
  cmp -s "$work/closed.conf" "$conf" || fail 'closed proxy config changed'
  tmp=$(mktemp "$cfg/nginx.owner.XXXXXXXX")
  cp -p -- "$work/open.conf" "$tmp"
  mv -T -- "$tmp" "$conf"
  systemctl kill --kill-who=main --signal=HUP "$proxy"
) 9>"$work/config.lock"
unset verified
if [[ ${full:-0} == 1 ]]; then
  full_rehearsal
  exit
fi
echo WL_OWNER_BROWSER_WINDOW_OPEN
echo "On the approved Mac, sign in at https://$host/ with the verified synthetic account."
echo 'Expected: Synthetic staging pilot, Read-only evidence, no current Hub, no checkpointed evidence.'
read -r -t 360 -p 'Type owner-pass only after seeing all four indicators; otherwise press Enter: ' observed
[[ $observed == owner-pass ]] || fail 'owner workspace not witnessed'
echo WL_OWNER_ADMISSION_OPERATOR_WITNESSED
(
  flock -x 9
  systemctl is-active --quiet "$timer.timer" || fail 'rollback already started'
  "$node" -e 'const fs=require("node:fs"); const a=JSON.parse(fs.readFileSync(process.argv[1],"utf8")); a.suspended=true; process.stdout.write(JSON.stringify(a)+"\n")' \
    "$work/authority.json" > "$work/authority.next"
  chown root:gp-wl-staging "$work/authority.next"
  chmod 0640 "$work/authority.next"
  mv -T -- "$work/authority.next" "$work/authority.json"
) 9>"$work/config.lock"
echo WL_OWNER_TEST_AUTHORITY_SUSPENDED
echo 'Without signing out yet, reload the browser. Confirm Sign out and “No evidence is shown.”'
echo 'If checking the Network panel, the workspace request should return 403. Do not copy headers or tokens.'
read -r -t 120 -p 'After observing denial and signing out, type revoked-pass, or press Enter: ' observed
[[ $observed == revoked-pass ]] || fail 'signed-in revocation not witnessed'
echo WL_OWNER_REVOCATION_OPERATOR_WITNESSED
echo "After rollback, open https://$host$api/workspace on the Mac and verify pilot_installation_closed."
