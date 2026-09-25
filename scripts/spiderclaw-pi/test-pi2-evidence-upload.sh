#!/usr/bin/env bash
# Offline fixture for the Pi2 key-signed PCAP handoff. No Hub, hardware,
# capture, shared API key, or active target is used.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$SCRIPT_DIR/pi2-evidence-upload.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

STUB="$TMP/bin"
MOUNTS="$TMP/mounts"
SQUIRREL="$MOUNTS/pi/squirrel"
CAPTURES="$SQUIRREL/captures"
mkdir -p "$STUB" "$CAPTURES/subdir" "$TMP/state"

openssl genpkey -algorithm Ed25519 -out "$TMP/private.pem"
openssl pkey -in "$TMP/private.pem" -pubout -out "$TMP/public.pem"
chmod 0600 "$TMP/private.pem"
FINGERPRINT="$(openssl pkey -in "$TMP/private.pem" -pubout -outform DER | sha256sum | awk '{print $1}')"
python3 - "$TMP/enrollment.json" "$FINGERPRINT" <<'PY'
import json, pathlib, sys
pathlib.Path(sys.argv[1]).write_text(json.dumps({
    "key": {
        "nodeId": "fixture-node",
        "keyId": "fixture-node-ed25519",
        "algorithm": "Ed25519",
        "status": "active",
    },
    "publicKeyFingerprintSha256": sys.argv[2],
}, separators=(",", ":")))
PY
chmod 0600 "$TMP/enrollment.json"
cat > "$TMP/pi2.env" <<'ENV'
HUB_URL=http://fixture-hub
NODE_ID=fixture-node
KEY_ID=fixture-node-ed25519
ENV
chmod 0600 "$TMP/pi2.env"
python3 - "$TMP/agent.json" <<'PY'
import json, pathlib, sys
pathlib.Path(sys.argv[1]).write_text(json.dumps({
    "apiBaseUrl": "http://fixture-hub",
    "nodeId": "fixture-node",
    "keyId": "fixture-node-ed25519",
    "role": "pentest",
    "label": "Fixture Pentesting Pi",
    "enrolled": True,
}, separators=(",", ":")))
PY
chmod 0600 "$TMP/agent.json"
openssl genpkey -algorithm Ed25519 -out "$TMP/wrong-private.pem"
chmod 0600 "$TMP/wrong-private.pem"

# Harmless static fixture bytes; not recorded from any network.
printf '\324\303\262\241signed-fixture-pcap\n' > "$CAPTURES/subdir/session.pcap"
cat > "$STUB/mountpoint" <<'MOUNTPOINT_STUB'
#!/usr/bin/env bash
[[ "${1:-}" == -q ]] && shift
[[ "${1:-}" == "$TEST_MOUNT" ]]
MOUNTPOINT_STUB
chmod +x "$STUB/mountpoint"

cat > "$STUB/curl" <<'CURL_STUB'
#!/usr/bin/env bash
set -euo pipefail
response=""
body_file=""
receipt_header=""
url=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    -o) response="$2"; shift 2 ;;
    -w) shift 2 ;;
    --max-time) shift 2 ;;
    -X) shift 2 ;;
    -H)
      case "$2" in
        x-gp-pi2-evidence:*) receipt_header="${2#x-gp-pi2-evidence: }" ;;
        Content-Type:*) ;;
        *) printf 'unexpected-header %s\n' "$2" >&2; exit 2 ;;
      esac
      shift 2
      ;;
    --data-binary) body_file="${2#@}"; shift 2 ;;
    *) url="$1"; shift ;;
  esac
done
[[ "$url" == "http://fixture-hub/api/telemetry/pi2/evidence/upload" ]]
[[ -s "$body_file" && -n "$receipt_header" ]]

python3 - "$receipt_header" "$body_file" "$response" "$TEST_PUBLIC_KEY" "$TEST_MODE" "$TEST_CALLS" <<'PY'
import base64, datetime, hashlib, json, pathlib, re, subprocess, sys, tempfile
encoded, body_path, response_path, public_key, mode, calls = sys.argv[1:]
receipt = json.loads(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
expected_keys = {
    "version", "algorithm", "nodeId", "keyId", "campaignId", "type",
    "filename", "sha256", "sizeBytes", "issuedAt", "nonce", "metadata", "signature",
}
assert set(receipt) == expected_keys
assert receipt["version"] == 1 and receipt["algorithm"] == "Ed25519"
assert receipt["nodeId"] == "fixture-node" and receipt["keyId"] == "fixture-node-ed25519"
assert receipt["campaignId"] == "fixture-campaign" and receipt["type"] == "pcap"
assert receipt["metadata"] is None
assert re.fullmatch(r"[A-Fa-f0-9-]{16,80}", receipt["nonce"])
datetime.datetime.fromisoformat(receipt["issuedAt"].replace("Z", "+00:00"))
body = pathlib.Path(body_path).read_bytes()
assert receipt["sha256"] == hashlib.sha256(body).hexdigest()
assert receipt["sizeBytes"] == len(body)
assert re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,179}\.(pcap|pcapng)", receipt["filename"], re.I)

fields = {key: value for key, value in receipt.items() if key != "signature"}
canonical = json.dumps(fields, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
with tempfile.TemporaryDirectory() as tmp:
    message = pathlib.Path(tmp, "message")
    signature = pathlib.Path(tmp, "signature")
    message.write_bytes(("GP-PI2-EVIDENCE-v1\0" + canonical).encode("utf-8"))
    signature.write_bytes(base64.b64decode(receipt["signature"]))
    subprocess.run([
        "openssl", "pkeyutl", "-verify", "-rawin", "-pubin", "-inkey", public_key,
        "-in", str(message), "-sigfile", str(signature),
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
with open(calls, "a", encoding="utf-8") as log:
    log.write(receipt["nonce"] + "\n")

evidence = {
    "type": "pcap", "nodeId": receipt["nodeId"], "campaignId": receipt["campaignId"],
    "filename": receipt["filename"], "sha256": receipt["sha256"],
    "sizeBytes": receipt["sizeBytes"], "storageMode": "app-storage",
}
if mode == "bad-digest":
    evidence["sha256"] = "0" * 64
if mode == "missing-storage":
    evidence.pop("storageMode")
pathlib.Path(response_path).write_text(json.dumps({"ok": True, "evidence": evidence}))
print("503" if mode == "interrupted" else "201")
PY
CURL_STUB
chmod +x "$STUB/curl"

run_upload() {
  local mode="$1" stage="$2"
  env -u KOJIE_API_KEY -u PENTEST_API_KEY \
    TEST_MODE="$mode" TEST_CALLS="$TMP/calls" TEST_PUBLIC_KEY="$TMP/public.pem" \
    TEST_MOUNT="$SQUIRREL" \
    GP_PI2_EVIDENCE_CONFIG_FILE="$TMP/pi2.env" \
    GP_PI2_EVIDENCE_STAGING_DIR="$stage" \
    PATH="$STUB:$PATH" \
    bash "$SCRIPT" --campaign-id fixture-campaign --identity-file "$TMP/enrollment.json" \
      --private-key "$TMP/private.pem" --fingerprint "$FINGERPRINT" --mount-base "$MOUNTS"
}

PASS=0
FAIL=0
assert() {
  local label="${!#}"
  local -a check=("${@:1:$#-1}")
  if "${check[@]}"; then echo "  PASS  $label"; PASS=$((PASS + 1))
  else echo "  FAIL  $label" >&2; FAIL=$((FAIL + 1))
  fi
}

if run_upload good "$TMP/stage-good" >"$TMP/good.out" 2>&1; then RC=0; else RC=$?; fi
assert test "$RC" -eq 0 "signed PCAP fixture upload succeeds"
assert grep -Fq 'storageMode acknowledged' "$TMP/good.out" "success requires exact receipt and storageMode acknowledgement"
GOOD_PCAP="$(find "$TMP/stage-good" -type f -name '*.pcap' | head -n 1)"
assert test -n "$GOOD_PCAP" "verified source PCAP is staged locally"
assert test -f "$GOOD_PCAP.receipt.json" "canonical signed receipt is retained beside staged PCAP"

if run_upload interrupted "$TMP/stage-retry" >"$TMP/interrupted.out" 2>&1; then RC=0; else RC=$?; fi
assert test "$RC" -ne 0 "interrupted transfer is reported as failure"
RETRY_PCAP="$(find "$TMP/stage-retry" -type f -name '*.pcap' | head -n 1)"
assert test -n "$RETRY_PCAP" "interrupted transfer retains verified local PCAP"
assert test -f "$RETRY_PCAP.receipt.json" "interrupted transfer retains the same signed nonce for safe retry"
if env -u KOJIE_API_KEY -u PENTEST_API_KEY TEST_MODE=good TEST_CALLS="$TMP/calls" \
  TEST_PUBLIC_KEY="$TMP/public.pem" TEST_MOUNT="$SQUIRREL" \
  GP_PI2_EVIDENCE_CONFIG_FILE="$TMP/pi2.env" \
  GP_PI2_EVIDENCE_STAGING_DIR="$TMP/stage-retry" PATH="$STUB:$PATH" \
  bash "$SCRIPT" --campaign-id fixture-campaign --identity-file "$TMP/enrollment.json" \
    --private-key "$TMP/private.pem" --fingerprint "$FINGERPRINT" \
    --retry-staged "$RETRY_PCAP" >"$TMP/retry.out" 2>&1; then
  RC=0
else
  RC=$?
fi
assert test "$RC" -eq 0 "staged evidence can retry with its original signed receipt"
assert test "$(wc -l < "$TMP/calls" | tr -d ' ')" -eq 3 "initial send, interrupted attempt, and retry each reached the fixture"
assert test "$(tail -n 2 "$TMP/calls" | uniq | wc -l | tr -d ' ')" -eq 1 "retry reuses a stable nonce rather than creating a second receipt"

if run_upload bad-digest "$TMP/stage-bad-digest" >"$TMP/bad-digest.out" 2>&1; then RC=0; else RC=$?; fi
assert test "$RC" -ne 0 "mismatched digest acknowledgement is rejected"
if run_upload missing-storage "$TMP/stage-missing-storage" >"$TMP/missing-storage.out" 2>&1; then RC=0; else RC=$?; fi
assert test "$RC" -ne 0 "acknowledgement without owner-scoped storageMode is rejected"

if env -u KOJIE_API_KEY -u PENTEST_API_KEY TEST_MODE=good TEST_CALLS="$TMP/calls" \
  TEST_PUBLIC_KEY="$TMP/public.pem" TEST_MOUNT="$SQUIRREL" \
  GP_PI2_EVIDENCE_CONFIG_FILE="$TMP/pi2.env" \
  GP_PI2_EVIDENCE_STAGING_DIR="$TMP/stage-no-campaign" PATH="$STUB:$PATH" \
  bash "$SCRIPT" --identity-file "$TMP/enrollment.json" --private-key "$TMP/private.pem" \
    --fingerprint "$FINGERPRINT" --mount-base "$MOUNTS" >"$TMP/no-campaign.out" 2>&1; then
  RC=0
else
  RC=$?
fi
assert test "$RC" -ne 0 "campaign ID is mandatory"

if env -u KOJIE_API_KEY -u PENTEST_API_KEY TEST_MODE=good TEST_CALLS="$TMP/calls" \
  TEST_PUBLIC_KEY="$TMP/public.pem" TEST_MOUNT="$TMP/not-mounted" \
  GP_PI2_EVIDENCE_CONFIG_FILE="$TMP/pi2.env" \
  GP_PI2_EVIDENCE_STAGING_DIR="$TMP/stage-unmounted" PATH="$STUB:$PATH" \
  bash "$SCRIPT" --campaign-id fixture-campaign --identity-file "$TMP/enrollment.json" \
    --private-key "$TMP/private.pem" --fingerprint "$FINGERPRINT" \
    --mount-base "$MOUNTS" >"$TMP/unmounted.out" 2>&1; then
  RC=0
else
  RC=$?
fi
assert test "$RC" -ne 0 "unmounted fixture path is rejected before upload"

if env -u KOJIE_API_KEY -u PENTEST_API_KEY TEST_MODE=good TEST_CALLS="$TMP/calls" \
  TEST_PUBLIC_KEY="$TMP/public.pem" TEST_MOUNT="$SQUIRREL" \
  GP_PI2_EVIDENCE_STAGING_DIR="$TMP/stage-fleet" PATH="$STUB:$PATH" \
  bash "$SCRIPT" --campaign-id fixture-campaign --identity-file "$TMP/agent.json" \
    --private-key "$TMP/private.pem" --fingerprint "$FINGERPRINT" \
    --mount-base "$MOUNTS" >"$TMP/fleet.out" 2>&1; then
  RC=0
else
  RC=$?
fi
assert test "$RC" -eq 0 "installed pi-fleet agent.json and identity key format is supported explicitly"
assert grep -Fq 'Hub verified signed PCAP' "$TMP/fleet.out" "fleet-configured Hub URL and exact identity are used"

python3 - "$TMP/agent.json" "$TMP/agent-wrong-keyid.json" <<'PY'
import json, pathlib, sys
record = json.loads(pathlib.Path(sys.argv[1]).read_text())
record["keyId"] = "wrong-ed25519"
pathlib.Path(sys.argv[2]).write_text(json.dumps(record, separators=(",", ":")))
PY
chmod 0600 "$TMP/agent-wrong-keyid.json"
if env -u KOJIE_API_KEY -u PENTEST_API_KEY TEST_MODE=good TEST_CALLS="$TMP/calls" \
  TEST_PUBLIC_KEY="$TMP/public.pem" TEST_MOUNT="$SQUIRREL" \
  GP_PI2_EVIDENCE_STAGING_DIR="$TMP/stage-wrong-keyid" PATH="$STUB:$PATH" \
  bash "$SCRIPT" --campaign-id fixture-campaign --identity-file "$TMP/agent-wrong-keyid.json" \
    --private-key "$TMP/private.pem" --fingerprint "$FINGERPRINT" \
    --mount-base "$MOUNTS" >"$TMP/wrong-keyid.out" 2>&1; then
  RC=0
else
  RC=$?
fi
assert test "$RC" -ne 0 "fleet config with a mismatched key ID is rejected before upload"

if env -u KOJIE_API_KEY -u PENTEST_API_KEY TEST_MODE=good TEST_CALLS="$TMP/calls" \
  TEST_PUBLIC_KEY="$TMP/public.pem" TEST_MOUNT="$SQUIRREL" \
  GP_PI2_EVIDENCE_STAGING_DIR="$TMP/stage-fleet-no-fingerprint" PATH="$STUB:$PATH" \
  bash "$SCRIPT" --campaign-id fixture-campaign --identity-file "$TMP/agent.json" \
    --private-key "$TMP/private.pem" --mount-base "$MOUNTS" >"$TMP/fleet-no-fingerprint.out" 2>&1; then
  RC=0
else
  RC=$?
fi
assert test "$RC" -ne 0 "fleet agent config without a trusted expected fingerprint fails closed"

if env -u KOJIE_API_KEY -u PENTEST_API_KEY TEST_MODE=good TEST_CALLS="$TMP/calls" \
  TEST_PUBLIC_KEY="$TMP/public.pem" TEST_MOUNT="$SQUIRREL" \
  GP_PI2_EVIDENCE_STAGING_DIR="$TMP/stage-wrong-key" PATH="$STUB:$PATH" \
  bash "$SCRIPT" --campaign-id fixture-campaign --identity-file "$TMP/agent.json" \
    --private-key "$TMP/wrong-private.pem" --fingerprint "$FINGERPRINT" \
    --mount-base "$MOUNTS" >"$TMP/wrong-key.out" 2>&1; then
  RC=0
else
  RC=$?
fi
assert test "$RC" -ne 0 "private key fingerprint mismatch fails before upload"

printf '\nPi2 signed evidence fixture: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -eq 0 ]]