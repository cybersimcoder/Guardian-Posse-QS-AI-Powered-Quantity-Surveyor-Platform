#!/usr/bin/env bash
# Read-only, Mac-Hub-local report of signed Pi receipts in the OFFLINE Hub DB.
# A LAN address, neighbor cache entry or default node ID is never identity proof.
set -euo pipefail

db_url="${GP_PI_FLEET_DB_URL:-}"
hub_id="${GP_LOCAL_HUB_ID:-}"
if [[ -n "$hub_id" && ! "$hub_id" =~ ^[A-Za-z0-9._:-]{2,128}$ ]]; then
  echo "  Pi fleet: NOT CHECKED — configured local Hub identity is invalid."
  exit 0
fi
if [[ -z "$db_url" ]]; then
  echo "  Pi fleet: NOT CHECKED — offline Hub database URL unavailable."
  exit 0
fi
if [[ -n "$hub_id" ]]; then
  echo "  Mac Hub $hub_id — local signed Pi fleet:"
fi
if ! command -v psql >/dev/null 2>&1; then
  echo "  Pi fleet: NOT CHECKED — PostgreSQL client unavailable."
  exit 0
fi

# No key material, MACs, private addresses or raw payloads leave this report.
# Role is taken only from the latest accepted, server-verified receipt signed
# by an active Ed25519 key.  An enrolled key without a receipt has unknown role.
if ! rows="$(psql -X -A -t -F $'\t' -v ON_ERROR_STOP=1 -d "$db_url" 2>/dev/null <<'SQL'
SELECT DISTINCT ON (k.node_id)
       COALESCE(p.payload->>'role', 'unverified'),
       k.node_id,
       CASE WHEN p.received_at IS NULL THEN 'enrolled_no_receipt'
            WHEN p.received_at >= NOW() - INTERVAL '150 seconds'
             AND p.received_at <= NOW()
             AND p.issued_at >= NOW() - INTERVAL '150 seconds'
             AND p.issued_at <= NOW()
              THEN 'reporting'
            ELSE 'stale' END
FROM pi_telemetry_node_keys k
LEFT JOIN LATERAL (
  SELECT payload, received_at, issued_at
  FROM pi_telemetry_packets
  WHERE node_id = k.node_id AND key_id = k.key_id
    AND owner_id IS NOT DISTINCT FROM k.owner_id
    AND accepted = TRUE AND crypto_status = 'verified'
  ORDER BY received_at DESC, id DESC
  LIMIT 1
) p ON TRUE
WHERE k.status = 'active' AND k.algorithm = 'Ed25519'
ORDER BY k.node_id, p.received_at DESC NULLS LAST, k.created_at DESC, k.key_id;
SQL
)"; then
  echo "  Pi fleet: NOT CHECKED — signed fleet tables unavailable or database query failed."
  echo "  The Hub installation result does not establish either Pi's presence."
  exit 0
fi

sovereign=0 pentest=0 unknown=0
while IFS=$'\t' read -r role node_id status; do
  [[ -n "$role" && -n "$node_id" && -n "$status" ]] || continue
  # Prevent untrusted DB text from injecting terminal control sequences.
  if [[ ! "$node_id" =~ ^[A-Za-z0-9._:-]{2,128}$ ]]; then
    echo "  Signed fleet record with invalid node ID omitted."
    continue
  fi
  case "$role" in
    sovereign|pentest)
      [[ "$role" == sovereign ]] && sovereign=$((sovereign + 1)) || pentest=$((pentest + 1))
      echo "  $role Pi $node_id: $status (active key + matching verified signed receipt)"
      ;;
    *)
      unknown=$((unknown + 1))
      echo "  Enrolled node $node_id: role unconfirmed by a verified signed receipt."
      ;;
  esac
done <<< "$rows"

[[ "$sovereign" -gt 0 ]] || echo "  Sovereign Pi: NOT OBSERVED in this offline Hub's signed fleet."
[[ "$pentest" -gt 0 ]] || echo "  Pentesting Pi: NOT OBSERVED in this offline Hub's signed fleet."
echo "  LAN connectivity alone cannot identify a Pi. Run the signed Pi installer on each Pi"
echo "  against this Hub; a fresh verified heartbeat is required for reporting status."
echo "  This is Hub-received evidence, not proof of the Pi's physical location or Wi-Fi association."