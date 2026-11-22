#!/usr/bin/env bash
# Loaded only by rehearse-owner-window.sh --full.
full_verify_additional_accounts() {
  local old_id=$1 old_email=${2,,} label id email binding replacement_id replacement_email
  for label in replacement support; do
    read -r -s -t 120 -p "Synthetic $label Clerk user ID (hidden): " id; echo
    read -r -s -t 120 -p "Synthetic $label verified primary email (hidden): " email; echo
    [[ $id != "$old_id" && ${email,,} != "$old_email" ]] || fail 'each account must be distinct'
    binding=$(verify_staging_owner "$id" "$email") || fail "Clerk did not verify the $label account"
    if [[ $label == replacement ]]; then
      replacement_id=$id replacement_email=${email,,} replacement_binding=$binding
    else
      [[ $id != "$replacement_id" && ${email,,} != "$replacement_email" ]] || fail 'support must be separate from replacement'
      support_binding=$binding
    fi
    echo "WL_ADDITIONAL_SYNTHETIC_ACCOUNT_VERIFIED=$label"
  done
}

full_prepare_disposable_db() {
  local deployment
  deployment=$(cat /proc/sys/kernel/random/uuid)
  rehearsal_db_init "$deployment"
  rehearsal_db_dump before
  verified=$(printf '%s\n' "$verified" | "$node" -e '
    const a=JSON.parse(require("node:fs").readFileSync(0,"utf8"));
    a.deploymentId=process.argv[1]; a.suspended=false; process.stdout.write(JSON.stringify(a));' "$deployment")
}

full_expect() {
  local answer
  read -r -t "$1" -p "After checking, type $2 or press Enter to stop: " answer
  [[ $answer == "$2" ]] || fail "$2 was not witnessed"
}

full_in_window() {
  systemctl is-active --quiet "$timer.timer" && systemctl is-active --quiet "$candidate" ||
    fail 'the rehearsal window has closed'
}

full_locked() (
  exec 9>"$work/config.lock"
  flock -x 9
  full_in_window
  "$@"
)

full_publish_authority() {
  local bytes=$1
  printf '%s\n' "$bytes" > "$work/authority.next"
  chown root:gp-wl-staging "$work/authority.next"
  chmod 0640 "$work/authority.next"
  mv -T -- "$work/authority.next" "$work/authority.json"
}

full_update() {
  local mode=$1 result
  result=$(REBIND_JSON="${replacement_binding:-}" SUPPORT_JSON="${support_binding:-}" "$node" -e '
    const [path,mode,ticket]=process.argv.slice(1);
    const a=JSON.parse(require("node:fs").readFileSync(path,"utf8"));
    const readBinding=key=>JSON.parse(process.env[key]).owner;
    switch(mode){
      case "suspend": a.suspended=true; a.support=null; break;
      case "resume": a.suspended=false; break;
      case "replace":
        if(!a.suspended || a.support!==null) process.exit(1);
        a.owner=readBinding("REBIND_JSON"); break;
      case "lease":
        if(a.suspended || a.support!==null) process.exit(1);
        a.support={identity:readBinding("SUPPORT_JSON"),ticket,
          startsAt:new Date().toISOString(),expiresAt:new Date(Date.now()+120_000).toISOString()};
        break;
      case "remove-lease": a.support=null; break;
      default: process.exit(1);
    }
    process.stdout.write(JSON.stringify(a));' "$work/authority.json" "$mode" "${support_ticket:-}")
  full_publish_authority "$result"
}

full_read_public_line() {
  local line
  read -r -t 150 -p "$1 " line
  [[ ${#line} -le 8000 && $line == \{*\} && $line != *'PRIVATE KEY'* && $line != *'"signature"'* ]] ||
    fail 'expected only the one-line public JSON'
  printf '%s\n' "$line" > "$2"
}

full_read_rows() {
  case $1 in wl_rehearsal|wl_rehearsal_restore|wl_rehearsal_stale) ;; *) fail 'unexpected DB name';; esac
  "${admin[@]}" -qAt -d "$1" > "$work/rows.json" <<'SQL'
SELECT coalesce(json_agg(json_build_object(
  'id',id,'hubId',hub_id,'kind',kind,'outcome',outcome,
  'observedAt',observed_at,'receivedAt',received_at,'digest',digest) ORDER BY ordinal),'[]'::json)
FROM wl_pilot_evidence;
SQL
}

full_enroll() {
  local phase=$1 result
  result=$("$node" "$work/authority-helper.mjs" enroll "$work/authority.json" "$phase" \
    "$work/registration.json" "$work/$phase.approval")
  full_publish_authority "$result"
}

full_seal() {
  local phase=$1 database=$2 result
  full_read_rows "$database"
  result=$("$node" "$work/authority-helper.mjs" checkpoint "$work/authority.json" \
    "$work/$phase.approval" "$work/rows.json")
  full_publish_authority "$result"
  echo "WL_EXACT_EVIDENCE_CHECKPOINT_VERIFIED=$phase"
}

full_change_database() {
  local db=$1
  cmp -s -- "$drop" "$work/override.conf" || fail 'unexpected candidate override'
  systemctl stop "$candidate"
  write_override "$db" > "$work/override.conf"
  install -m 0644 -- "$work/override.conf" "$drop"
  systemctl daemon-reload
  systemctl start "$candidate"
}

full_rotate_owner_and_hub() {
  systemctl stop "$candidate"
  full_enroll replacement
  full_update replace
  systemctl start "$candidate"
}

full_mac_projection() {
  local phase=$1
  echo "On the Mac: node synthetic-hub-sender.mjs prepare REHEARSAL_DIR $phase $rehearsal_deployment"
  full_read_public_line "Review and paste the one-line $phase approval JSON:" "$work/$phase.approval"
  full_expect 75 "approve-$phase"
  if [[ $phase == replacement ]]; then
    full_locked full_rotate_owner_and_hub
  else
    full_locked full_enroll "$phase"
  fi
}

full_rehearsal() {
  local audit expected_subject expiry end receipt receipt_dir
  read -r db_work < "$work/disposable-path"
  pg=/usr/lib/postgresql/15/bin
  admin=(runuser -u postgres -- "$pg/psql" -X -w -h "$db_work/socket" -v ON_ERROR_STOP=1)
  rehearsal_deployment=$("$node" -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8")).deploymentId' "$work/authority.json")
  echo WL_COMBINED_BROWSER_WINDOW_OPEN
  echo "On the Mac, sign in at https://$host/ with the replacement account first, in a separate browser profile."
  echo 'Confirm the still-unassigned account is denied. Keep separate profiles for original owner, replacement, and support.'
  full_expect 180 wrong-account-denied
  echo WL_WRONG_ACCOUNT_DENIAL_OPERATOR_WITNESSED

  echo 'Initialize the synthetic Hub sender on the allowlisted Mac. Transfer only its public registration JSON.'
  full_read_public_line 'Paste the public registration JSON:' "$work/registration.json"
  echo 'Compare the public key fingerprints with the Mac sender and approve only the fixture shown there.'
  full_locked full_update suspend
  full_mac_projection initial
  full_locked full_update resume
  echo 'On the Mac, send the initial projection and expect 201; resubmit the exact same bytes and expect 409.'
  echo 'Before checkpointing, confirm the original owner sees no checkpointed evidence.'
  full_expect 150 initial-retained-unpublished
  full_locked full_update suspend
  full_locked full_seal initial wl_rehearsal
  full_locked full_update resume
  echo 'As the original owner, confirm one checkpointed item. Compare its id, digest, and observed timestamp with the approval.'
  full_expect 120 initial-visible
  echo WL_APPROVED_EVIDENCE_OPERATOR_WITNESSED

  full_locked full_update suspend
  echo 'Reload the original-owner profile while signed in; it must be denied. Send the initial Hub projection and expect 403.'
  full_expect 120 suspended-denial
  full_mac_projection replacement
  full_locked full_update resume
  echo 'Confirm old-owner denial and replacement-owner read-only access. Probe the retired initial key for 403, then send the new projection for 201.'
  echo "On the Mac: node synthetic-hub-sender.mjs probe-retired REHEARSAL_DIR initial $rehearsal_deployment"
  full_expect 150 replacement-denials-and-admission
  echo WL_OWNER_AND_HUB_REPLACEMENT_OPERATOR_WITNESSED
  full_locked full_update suspend
  full_locked full_seal replacement wl_rehearsal

  full_locked systemctl stop "$candidate"
  # Candidate was intentionally stopped, but rollback can still claim the lock.
  (
    exec 9>"$work/config.lock"; flock -x 9
    systemctl is-active --quiet "$timer.timer" || fail 'rollback already started'
    rehearsal_db_dump checkpoint
    rehearsal_db_restore before wl_rehearsal_stale
    rehearsal_db_restore checkpoint wl_rehearsal_restore
    full_read_rows wl_rehearsal_restore
    "$node" "$work/authority-helper.mjs" check-restore "$work/authority.json" "$work/rows.json" >/dev/null
    full_read_rows wl_rehearsal_stale
    if "$node" "$work/authority-helper.mjs" check-restore "$work/authority.json" "$work/rows.json" >/dev/null 2>&1; then
      fail 'pre-checkpoint restore unexpectedly matched current authority'
    fi
    full_change_database wl_rehearsal_restore
  )
  echo WL_ISOLATED_RESTORE_CHECKPOINT_VERIFIED
  # The restore does not itself inherit an eligible Hub key: only the already
  # rotated key can remain bound, and ingress resumes with Hub authority revoked.
  full_locked full_revoke_hub_before_resume
  full_locked full_update resume
  echo 'On the restored copy, confirm the replacement owner sees both checkpointed items and the old owner is denied.'
  echo 'Probe both retired keys for 403. No Hub is assigned after recovery.'
  full_expect 150 restored-owner-and-revocations
  echo WL_RESTORED_OWNER_VIEW_OPERATOR_WITNESSED

  echo 'Sign in as the distinct support user in its own profile now. Workspace evidence must be denied.'
  full_expect 150 support-profile-ready
  support_ticket="staging-$(cat /proc/sys/kernel/random/uuid)"
  full_locked full_update lease
  expiry=$("$node" -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8")).support.expiresAt' "$work/authority.json")
  echo "Support lease: $support_ticket; expires at $expiry."
  echo "In the support profile call https://$host$api/support once. Expect the exact ticket and HTTP 200; evidence remains denied."
  full_expect 100 support-allowed
  end=$(date -u -d "$expiry" +%s)
  while (( $(date +%s) < end + 1 )); do sleep 1; done
  full_in_window
  echo 'Repeat the support call in the same profile. It must now return 403.'
  full_expect 90 support-expired
  expected_subject=$(printf '%s\n' "$support_binding" | "$node" -p 'JSON.parse(require("node:fs").readFileSync(0,"utf8")).owner.subject')
  audit=$("${admin[@]}" -qAt -d wl_rehearsal_restore -v ticket="$support_ticket" -v subject="$expected_subject" -v expiry="$expiry" <<'SQL'
SELECT count(*) FROM wl_pilot_support_audit
WHERE ticket=:'ticket' AND subject=:'subject' AND accessed_at < :'expiry'::timestamptz;
SQL
)
  [[ $audit == 1 && $("${admin[@]}" -qAt -d wl_rehearsal_restore -c 'SELECT count(*) FROM wl_pilot_support_audit') == 1 ]] ||
    fail 'expected exactly one retained support audit and no post-expiry audit'
  receipt_dir=$cfg/rehearsal-evidence
  if [[ ! -e $receipt_dir && ! -L $receipt_dir ]]; then install -d -m 0700 -- "$receipt_dir"; fi
  [[ -d $receipt_dir && ! -L $receipt_dir && $(stat -c %u:%a "$receipt_dir") == 0:700 ]] ||
    fail 'unexpected rehearsal evidence custody'
  receipt=$("${admin[@]}" -qAt -d wl_rehearsal_restore -v ticket="$support_ticket" -v expiry="$expiry" <<'SQL'
SELECT json_build_object('deploymentId',deployment_id,'ticket',ticket,'accessedAt',accessed_at,
  'expiresAt',:'expiry','auditRows',1,'subjectMatched',true)
FROM wl_pilot_support_audit WHERE ticket=:'ticket';
SQL
)
  [[ -n $receipt ]] || fail 'missing support audit projection'
  (set -o noclobber; printf '%s\n' "$receipt" > "$receipt_dir/$support_ticket.json")
  full_locked full_update remove-lease
  full_locked full_update suspend
  echo WL_SUPPORT_EXPIRY_AND_DURABLE_AUDIT_VERIFIED
  echo 'Sign out of the three synthetic profiles. After rollback, verify pilot_installation_closed from the Mac.'
}

full_revoke_hub_before_resume() {
  local result
  result=$("$node" -e '
    const a=JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8"));
    if(!a.suspended) process.exit(1);
    a.hub=null; process.stdout.write(JSON.stringify(a));' "$work/authority.json")
  full_publish_authority "$result"
}
