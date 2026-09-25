#!/usr/bin/env bash
# Operator-invoked signed Packet Squirrel PCAP handoff for an enrolled Pi2.
# This path uses the Pi2 Ed25519 identity, not KOJIE_API_KEY or PENTEST_API_KEY.
set -euo pipefail

fail() { printf 'Pi2 signed evidence upload: %s\n' "$*" >&2; exit 1; }

CAMPAIGN_ID=""
HUB_URL="${GP_PI2_EVIDENCE_HUB_URL:-}"
SOURCE_FILE=""
RETRY_STAGED=""
MOUNT_BASE=""
IDENTITY_FILE="${GP_PI2_EVIDENCE_IDENTITY_FILE:-/var/lib/sovereignpi-pi2/enrollment.json}"
PRIVATE_KEY="${GP_PI2_EVIDENCE_PRIVATE_KEY:-/etc/sovereignpi-pi2/ed25519-private.pem}"
PI2_CONFIG="${GP_PI2_EVIDENCE_CONFIG_FILE:-/etc/sovereignpi-pi2.env}"
EXPECTED_FINGERPRINT="${GP_PI2_EVIDENCE_FINGERPRINT:-}"
IDENTITY_FILE_EXPLICIT=0
PRIVATE_KEY_EXPLICIT=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --campaign-id) [[ $# -ge 2 ]] || fail "--campaign-id requires a value"; CAMPAIGN_ID="$2"; shift 2 ;;
    --hub-url) [[ $# -ge 2 ]] || fail "--hub-url requires a value"; HUB_URL="$2"; shift 2 ;;
    --file) [[ $# -ge 2 ]] || fail "--file requires a value"; SOURCE_FILE="$2"; shift 2 ;;
    --retry-staged) [[ $# -ge 2 ]] || fail "--retry-staged requires a staged PCAP path"; RETRY_STAGED="$2"; shift 2 ;;
    --mount-base) [[ $# -ge 2 ]] || fail "--mount-base requires a value"; MOUNT_BASE="$2"; shift 2 ;;
    --identity-file) [[ $# -ge 2 ]] || fail "--identity-file requires a value"; IDENTITY_FILE="$2"; IDENTITY_FILE_EXPLICIT=1; shift 2 ;;
    --private-key) [[ $# -ge 2 ]] || fail "--private-key requires a value"; PRIVATE_KEY="$2"; PRIVATE_KEY_EXPLICIT=1; shift 2 ;;
    --fingerprint) [[ $# -ge 2 ]] || fail "--fingerprint requires a value"; EXPECTED_FINGERPRINT="$2"; shift 2 ;;
    *) fail "unknown option: $1" ;;
  esac
done

[[ -n "$CAMPAIGN_ID" ]] || fail "--campaign-id is required; use an approved, owner-bound passive campaign."
[[ "$CAMPAIGN_ID" =~ ^[A-Za-z0-9][A-Za-z0-9._:-]{1,127}$ ]] || fail "invalid campaign ID."
[[ -z "$SOURCE_FILE" || -z "$RETRY_STAGED" ]] || fail "choose either --file or --retry-staged."

STAGING_DIR="${GP_PI2_EVIDENCE_STAGING_DIR:-/var/lib/sovereignpi-pi2/evidence-staging}"

check_private_file() {
  local path="$1" label="$2" mode owner
  [[ -f "$path" && ! -L "$path" && -r "$path" ]] || fail "$label must be a readable, non-symlink regular file: $path"
  mode="$(stat -c '%a' "$path" 2>/dev/null || echo 000)"
  owner="$(stat -c '%U' "$path" 2>/dev/null || echo unknown)"
  [[ "$mode" == 400 || "$mode" == 600 ]] || fail "$label must have mode 0400 or 0600: $path"
  if [[ "$path" == /etc/* || "$path" == /var/lib/* ]]; then
    [[ "$owner" == root ]] || fail "$label must be root-owned: $path"
  fi
}

check_private_file "$IDENTITY_FILE" "Pi2 identity/enrollment record"
check_private_file "$PRIVATE_KEY" "Pi2 Ed25519 private key"

IDENTITY="$(python3 - "$IDENTITY_FILE" "$EXPECTED_FINGERPRINT" <<'PY'
import json, re, sys
try:
    record = json.load(open(sys.argv[1], encoding="utf-8"))
    supplied_fingerprint = sys.argv[2].lower()
    if isinstance(record.get("key"), dict):
        kind = "sovereignpi"
        key = record["key"]
        node = key.get("nodeId")
        key_id = key.get("keyId")
        fingerprint = record.get("publicKeyFingerprintSha256")
        if key.get("algorithm") != "Ed25519" or key.get("status") != "active":
            raise ValueError("sovereignpi_enrollment_not_active_ed25519")
        hub_url = ""
        if key_id != f"{node}-ed25519":
            raise ValueError("sovereignpi_node_key_id_mismatch")
    else:
        kind = "pi-fleet"
        node = record.get("nodeId")
        key_id = record.get("keyId")
        fingerprint = record.get("publicKeyFingerprintSha256") or supplied_fingerprint
        hub_url = record.get("apiBaseUrl", "")
        if record.get("enrolled") is not True or record.get("role") not in ("sovereign", "pentest"):
            raise ValueError("pi_fleet_agent_config_not_enrolled")
        if key_id != f"{node}-ed25519":
            raise ValueError("pi_fleet_node_key_id_mismatch")
        if not supplied_fingerprint and not record.get("publicKeyFingerprintSha256"):
            raise ValueError("pi_fleet_requires_explicit_fingerprint_from_identity_status")
    if not re.fullmatch(r"[A-Za-z0-9._:-]{2,128}", node):
        raise ValueError("invalid_node_id")
    if not re.fullmatch(r"[A-Za-z0-9._:-]{4,136}", key_id):
        raise ValueError("invalid_key_id")
    if not re.fullmatch(r"[a-fA-F0-9]{64}", fingerprint):
        raise ValueError("invalid_public_key_fingerprint")
    if supplied_fingerprint and fingerprint.lower() != supplied_fingerprint:
        raise ValueError("explicit_fingerprint_conflicts_with_identity_record")
    print(node)
    print(key_id)
    print(fingerprint.lower())
    print(kind)
    print(hub_url or "-")
except Exception as exc:
    raise SystemExit(f"invalid Pi2 identity/enrollment record: {exc}")
PY
)" || fail "cannot verify a supported active Pi2 identity from $IDENTITY_FILE"
mapfile -t IDENTITY_FIELDS <<< "$IDENTITY"
[[ "${#IDENTITY_FIELDS[@]}" -eq 5 ]] || fail "Pi2 enrollment identity is incomplete."
NODE_ID="${IDENTITY_FIELDS[0]}"
KEY_ID="${IDENTITY_FIELDS[1]}"
EXPECTED_FINGERPRINT="${IDENTITY_FIELDS[2]}"
IDENTITY_FORMAT="${IDENTITY_FIELDS[3]}"
IDENTITY_HUB_URL="${IDENTITY_FIELDS[4]}"
if [[ "$IDENTITY_FORMAT" == pi-fleet && "$IDENTITY_FILE_EXPLICIT" -eq 1 && "$PRIVATE_KEY_EXPLICIT" -ne 1 ]]; then
  fail "the fleet agent key path must be explicit: pass --private-key /var/lib/pi-fleet/identity-ed25519.pem."
fi
ACTUAL_FINGERPRINT="$(openssl pkey -in "$PRIVATE_KEY" -pubout -outform DER 2>/dev/null | sha256sum | awk '{print $1}')" ||
  fail "cannot derive the Pi2 public key from the private key."
[[ "$ACTUAL_FINGERPRINT" == "$EXPECTED_FINGERPRINT" ]] ||
  fail "selected private key fingerprint does not match the enrollment identity; refusing to sign."

if [[ -z "$HUB_URL" && "$IDENTITY_FORMAT" == pi-fleet && "$IDENTITY_HUB_URL" != "-" ]]; then
  HUB_URL="$IDENTITY_HUB_URL"
fi
if [[ -z "$HUB_URL" ]]; then
  check_private_file "$PI2_CONFIG" "SovereignPi Hub config"
  HUB_URL="$(sed -n 's/^HUB_URL=//p' "$PI2_CONFIG" | head -n 1)"
fi
[[ "$HUB_URL" == http://* || "$HUB_URL" == https://* ]] || fail "Hub URL is missing or invalid; use --hub-url."
[[ "$HUB_URL" != *[$'\r\n\"']* ]] || fail "Hub URL contains unsafe characters."

normalize_endpoint() {
  local base="${HUB_URL%/}"
  while [[ "$base" == */ ]]; do base="${base%/}"; done
  case "$base" in
    */api-server/api|*/api) printf '%s/telemetry/pi2/evidence/upload' "$base" ;;
    */api-server) printf '%s/api/telemetry/pi2/evidence/upload' "$base" ;;
    *) printf '%s/api/telemetry/pi2/evidence/upload' "$base" ;;
  esac
}
UPLOAD_URL="$(normalize_endpoint)"

file_sha256() { sha256sum "$1" | awk '{print $1}'; }
file_size() { stat -c '%s' "$1"; }
sync_path() {
  python3 - "$1" <<'PY'
import os, sys
fd = os.open(sys.argv[1], os.O_RDONLY)
try:
    os.fsync(fd)
finally:
    os.close(fd)
PY
}

if [[ -n "$RETRY_STAGED" ]]; then
  [[ -f "$RETRY_STAGED" && ! -L "$RETRY_STAGED" ]] || fail "retry PCAP must be a regular, non-symlink file."
  STAGED_FILE="$(realpath -e "$RETRY_STAGED")"
  RECEIPT_FILE="${STAGED_FILE}.receipt.json"
  check_private_file "$RECEIPT_FILE" "staged signed receipt"
  python3 - "$RECEIPT_FILE" "$STAGED_FILE" "$NODE_ID" "$KEY_ID" "$CAMPAIGN_ID" "$PRIVATE_KEY" <<'PY'
import base64, hashlib, json, pathlib, re, subprocess, sys, tempfile
receipt = json.loads(pathlib.Path(sys.argv[1]).read_text())
path = pathlib.Path(sys.argv[2])
expected_keys = {
    "version", "algorithm", "nodeId", "keyId", "campaignId", "type",
    "filename", "sha256", "sizeBytes", "issuedAt", "nonce", "metadata", "signature",
}
if (receipt.get("nodeId") != sys.argv[3] or receipt.get("keyId") != sys.argv[4]
        or receipt.get("campaignId") != sys.argv[5] or receipt.get("type") != "pcap"
        or receipt.get("version") != 1 or receipt.get("algorithm") != "Ed25519"
        or receipt.get("filename") != path.name or receipt.get("metadata") is not None
        or set(receipt) != expected_keys):
    raise SystemExit("staged receipt identity/campaign does not match this retry")
body = path.read_bytes()
if receipt.get("sha256") != hashlib.sha256(body).hexdigest() or receipt.get("sizeBytes") != len(body):
    raise SystemExit("staged PCAP no longer matches its signed receipt")
if not re.fullmatch(r"[A-Fa-f0-9-]{16,80}", str(receipt.get("nonce", ""))):
    raise SystemExit("staged receipt nonce is invalid")
fields = {key: value for key, value in receipt.items() if key != "signature"}
canonical = json.dumps(fields, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
with tempfile.TemporaryDirectory() as tmp:
    pub = pathlib.Path(tmp, "public.pem")
    message = pathlib.Path(tmp, "message")
    signature = pathlib.Path(tmp, "signature")
    subprocess.run(["openssl", "pkey", "-in", sys.argv[6], "-pubout", "-out", str(pub)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    message.write_bytes(("GP-PI2-EVIDENCE-v1\0" + canonical).encode("utf-8"))
    signature.write_bytes(base64.b64decode(receipt["signature"], validate=True))
    subprocess.run(["openssl", "pkeyutl", "-verify", "-rawin", "-pubin", "-inkey", str(pub),
                    "-in", str(message), "-sigfile", str(signature)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
PY
else
  MOUNT_BASES=()
  if [[ -n "$MOUNT_BASE" ]]; then
    MOUNT_BASES=("$MOUNT_BASE")
  else
    MOUNT_BASES=("/media/pi" "/media/$USER" "/run/media/$USER" "/media" "/run/media" "/mnt" "/Volumes")
  fi
  MOUNT=""
  for base in "${MOUNT_BASES[@]}"; do
    for label in squirrel Squirrel SQUIRREL PacketSquirrel; do
      for candidate in "$base/$label" "$base"/*/"$label"; do
        if [[ -d "$candidate" && ! -L "$candidate" ]] && mountpoint -q "$candidate" 2>/dev/null; then
          MOUNT="$candidate"
          break 3
        fi
      done
    done
  done
  [[ -n "$MOUNT" ]] || fail "Packet Squirrel mount not found; mount it in Arming Mode before invoking this helper."
  [[ ! -L "$MOUNT" ]] || fail "Packet Squirrel mount must not be a symlink."
  PCAP_SOURCE="$MOUNT/loot"
  [[ -d "$MOUNT/captures" && ! -L "$MOUNT/captures" ]] && PCAP_SOURCE="$MOUNT/captures"
  [[ -d "$MOUNT/pcap" && ! -L "$MOUNT/pcap" ]] && PCAP_SOURCE="$MOUNT/pcap"
  [[ -d "$PCAP_SOURCE" && ! -L "$PCAP_SOURCE" ]] || fail "No loot/, captures/, or pcap/ directory exists at $MOUNT."

  SOURCE_REAL=""
  if [[ -n "$SOURCE_FILE" ]]; then
    [[ -f "$SOURCE_FILE" && ! -L "$SOURCE_FILE" ]] || fail "--file must name a regular, non-symlink PCAP."
    SOURCE_REAL="$(realpath -e "$SOURCE_FILE")"
  fi
  MATCHES=()
  while IFS= read -r -d '' candidate; do
    [[ -z "$SOURCE_REAL" || "$candidate" == "$SOURCE_REAL" ]] && MATCHES+=("$candidate")
  done < <(find "$PCAP_SOURCE" -type f \( -iname '*.pcap' -o -iname '*.pcapng' \) -print0)
  if [[ "${#MATCHES[@]}" -eq 0 ]]; then
    [[ -z "$SOURCE_REAL" ]] && fail "No regular PCAP/PCAPNG files found on the mounted Packet Squirrel."
    fail "--file is not a regular PCAP/PCAPNG under the detected Packet Squirrel capture directory."
  fi
  [[ "${#MATCHES[@]}" -eq 1 ]] || fail "Multiple PCAPs found; select one explicitly with --file."
  SOURCE_FILE="${MATCHES[0]}"

  [[ -L "$STAGING_DIR" ]] && fail "Evidence staging directory must not be a symlink."
  install -d -m 0700 "$STAGING_DIR"
  [[ -d "$STAGING_DIR" && ! -L "$STAGING_DIR" ]] || fail "Unsafe evidence staging directory."
  STAGING_MODE="$(stat -c '%a' "$STAGING_DIR" 2>/dev/null || echo 000)"
  [[ "$STAGING_MODE" == 700 ]] || fail "Evidence staging directory must have mode 0700."
  if [[ "$STAGING_DIR" == /var/lib/sovereignpi-pi2/* ]]; then
    [[ "$(stat -c '%U' "$STAGING_DIR" 2>/dev/null || echo unknown)" == root ]] ||
      fail "Evidence staging directory must be root-owned."
  fi
  SOURCE_NAME="$(basename "$SOURCE_FILE")"
  EXT="${SOURCE_NAME##*.}"
  EXT="$(printf '%s' "$EXT" | tr '[:upper:]' '[:lower:]')"
  case "$EXT" in pcap|pcapng) ;; *) fail "selected file extension must be .pcap or .pcapng." ;; esac
  STEM="${SOURCE_NAME%.*}"
  SAFE_STEM="$(printf '%s' "$STEM" | LC_ALL=C tr -c 'A-Za-z0-9_.-' '_' | cut -c1-55)"
  [[ -n "$SAFE_STEM" ]] || SAFE_STEM="capture"
  NONCE="$(openssl rand -hex 16)"
  GENERATED_NAME="squirrel-$(date -u +%Y%m%dT%H%M%SZ)-${SAFE_STEM}.${EXT}"
  STAGED_FILE="$STAGING_DIR/$GENERATED_NAME"
  RECEIPT_FILE="${STAGED_FILE}.receipt.json"
  TEMP_COPY="$(mktemp "$STAGING_DIR/.pi2-evidence.XXXXXX")"
  trap 'rm -f "${TEMP_COPY:-}" "${CANONICAL_FILE:-}" "${SIGNATURE_FILE:-}" "${HEADER_FILE:-}" "${RECEIPT_TMP:-}"' EXIT
  SOURCE_HASH="$(file_sha256 "$SOURCE_FILE")"
  SOURCE_SIZE="$(file_size "$SOURCE_FILE")"
  [[ "$SOURCE_SIZE" -gt 0 && "$SOURCE_SIZE" -le 104857600 ]] || fail "PCAP must be nonempty and no larger than 100 MiB."
  cp -pP "$SOURCE_FILE" "$TEMP_COPY" || fail "could not stage the Packet Squirrel PCAP."
  chmod 0600 "$TEMP_COPY"
  [[ "$(file_sha256 "$TEMP_COPY")" == "$SOURCE_HASH" && "$(file_size "$TEMP_COPY")" == "$SOURCE_SIZE" ]] ||
    fail "staged local PCAP does not match source SHA-256 and size."
  sync_path "$TEMP_COPY" || fail "could not sync staged PCAP bytes."
  ln "$TEMP_COPY" "$STAGED_FILE" 2>/dev/null || fail "staged filename collision; no file was overwritten."
  rm -f "$TEMP_COPY"
  TEMP_COPY=""
  sync_path "$STAGING_DIR" || fail "could not sync evidence staging directory."

  CANONICAL_FILE="$(mktemp "${TMPDIR:-/tmp}/gp-pi2-canonical.XXXXXX")"
  SIGNATURE_FILE="$(mktemp "${TMPDIR:-/tmp}/gp-pi2-signature.XXXXXX")"
  HEADER_FILE="$(mktemp "${TMPDIR:-/tmp}/gp-pi2-header.XXXXXX")"
  RECEIPT_TMP="$(mktemp "$STAGING_DIR/.pi2-receipt.XXXXXX")"
  python3 - "$NODE_ID" "$KEY_ID" "$CAMPAIGN_ID" "$GENERATED_NAME" "$SOURCE_HASH" "$SOURCE_SIZE" "$NONCE" "$CANONICAL_FILE" <<'PY'
import datetime, json, pathlib, sys
fields = {
    "version": 1,
    "algorithm": "Ed25519",
    "nodeId": sys.argv[1],
    "keyId": sys.argv[2],
    "campaignId": sys.argv[3],
    "type": "pcap",
    "filename": sys.argv[4],
    "sha256": sys.argv[5],
    "sizeBytes": int(sys.argv[6]),
    "issuedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
    "nonce": sys.argv[7],
    "metadata": None,
}
canonical = json.dumps(fields, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
pathlib.Path(sys.argv[8]).write_bytes(("GP-PI2-EVIDENCE-v1\0" + canonical).encode("utf-8"))
PY
  openssl pkeyutl -sign -rawin -inkey "$PRIVATE_KEY" -in "$CANONICAL_FILE" -out "$SIGNATURE_FILE" ||
    fail "could not sign Pi2 evidence receipt."
  python3 - "$CANONICAL_FILE" "$SIGNATURE_FILE" "$RECEIPT_TMP" "$HEADER_FILE" <<'PY'
import base64, json, pathlib, sys
signed = pathlib.Path(sys.argv[1]).read_bytes()
prefix = b"GP-PI2-EVIDENCE-v1\0"
fields = json.loads(signed[len(prefix):].decode("utf-8"))
fields["signature"] = base64.b64encode(pathlib.Path(sys.argv[2]).read_bytes()).decode("ascii")
receipt = json.dumps(fields, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
pathlib.Path(sys.argv[3]).write_bytes(receipt)
pathlib.Path(sys.argv[4]).write_text(base64.urlsafe_b64encode(receipt).decode("ascii").rstrip("="))
PY
  chmod 0600 "$RECEIPT_TMP"
  sync_path "$RECEIPT_TMP" || fail "could not sync signed receipt bytes."
  mv -n "$RECEIPT_TMP" "$RECEIPT_FILE" || fail "receipt filename collision; local PCAP remains staged."
  RECEIPT_TMP=""
  sync_path "$STAGING_DIR" || fail "could not sync staged receipt."
fi

if [[ -n "$RETRY_STAGED" ]]; then
  HEADER_FILE="$(mktemp "${TMPDIR:-/tmp}/gp-pi2-header.XXXXXX")"
  python3 - "$RECEIPT_FILE" "$HEADER_FILE" <<'PY'
import base64, pathlib, sys
receipt = pathlib.Path(sys.argv[1]).read_bytes()
pathlib.Path(sys.argv[2]).write_text(base64.urlsafe_b64encode(receipt).decode("ascii").rstrip("="))
PY
fi

HEADER_VALUE="$(cat "$HEADER_FILE")"
HTTP_RESPONSE_FILE="$(mktemp "${TMPDIR:-/tmp}/gp-pi2-response.XXXXXX")"
trap 'rm -f "${TEMP_COPY:-}" "${CANONICAL_FILE:-}" "${SIGNATURE_FILE:-}" "${HEADER_FILE:-}" "${RECEIPT_TMP:-}" "$HTTP_RESPONSE_FILE"' EXIT
HTTP_CODE="$(curl -sS -o "$HTTP_RESPONSE_FILE" -w '%{http_code}' --max-time 120 \
  -X POST "$UPLOAD_URL" \
  -H 'Content-Type: application/octet-stream' \
  -H "x-gp-pi2-evidence: $HEADER_VALUE" \
  --data-binary "@$STAGED_FILE" 2>/dev/null || echo 000)"
if [[ "$HTTP_CODE" != 200 && "$HTTP_CODE" != 201 ]]; then
  fail "Hub upload failed (HTTP $HTTP_CODE); verified PCAP and signed receipt remain staged for --retry-staged."
fi
ACK_RESULT="$(python3 - "$HTTP_RESPONSE_FILE" "$STAGED_FILE" "$RECEIPT_FILE" <<'PY'
import json, pathlib, sys
try:
    body = json.loads(pathlib.Path(sys.argv[1]).read_text())
    receipt = json.loads(pathlib.Path(sys.argv[3]).read_text())
    evidence = body["evidence"]
    if body.get("ok") is not True:
        raise ValueError("ack_not_ok")
    expected = {
        "type": "pcap",
        "nodeId": receipt["nodeId"],
        "campaignId": receipt["campaignId"],
        "filename": receipt["filename"],
        "sha256": receipt["sha256"],
        "sizeBytes": receipt["sizeBytes"],
    }
    for key, value in expected.items():
        if evidence.get(key) != value:
            raise ValueError(f"ack_{key}_mismatch")
    if evidence.get("storageMode") not in ("hub-local-filesystem", "app-storage"):
        raise ValueError("ack_storage_mode_missing_or_invalid")
    print("ok")
except Exception as exc:
    print(str(exc))
    raise SystemExit(1)
PY
)" || fail "Hub returned HTTP $HTTP_CODE but its owner-bound exact-byte/storage-mode acknowledgement was invalid ($ACK_RESULT); local copies remain staged."

ok_msg="Hub verified signed PCAP: $STAGED_FILE (sha256=$(file_sha256 "$STAGED_FILE") size=$(file_size "$STAGED_FILE")B; storageMode acknowledged)"
printf '%s\n' "$ok_msg"
printf 'Receipt: %s\n' "$RECEIPT_FILE"
printf 'Campaign: %s; node: %s\n' "$CAMPAIGN_ID" "$NODE_ID"