/**
 * Authorized non-sensitive heartbeat qualification only.
 * Run: pnpm --filter @workspace/api-server exec tsx scripts/qualify-relay-recovery.ts --confirm-heartbeat
 * Never invokes Fleet provisioning, rotates credentials, or executes commands.
 */
import { createHash } from "node:crypto";
import { pool } from "@workspace/db";
import { decrypt } from "../src/lib/dbCrypto.js";
import { readDatabaseRelayCredential } from "../src/lib/relayCredentialDatabase.js";
import { admittedHeartbeatAck, heartbeatToken, sequencedHeartbeat, supportsSequencedOrigin } from "../src/lib/relayHeartbeatV1.js";

async function main() {
  if (!process.argv.includes("--confirm-heartbeat")) throw new Error("Explicit --confirm-heartbeat required.");
  const origin = (process.env.GP_RELAY_BASE || "https://gpcybersecurity.com").replace(/\/+$/, "");
  const relayId = process.env.GP_RELAY_ID, operator = process.env.RELAY_OPERATOR_KEY;
  if (!supportsSequencedOrigin(origin) || !relayId || !operator) throw new Error("Pinned connection configuration required.");
  const credential = await readDatabaseRelayCredential(origin, relayId);
  if (!credential) throw new Error("Existing retained credential required; no Fleet fallback.");
  const result = await sequencedHeartbeat({ origin, relayId, credential, operatorKey: operator, allowed: () => true });
  if (result !== "accepted") throw new Error("Fresh-process heartbeat was not acknowledged.");
  const binding = createHash("sha256").update(JSON.stringify([origin, relayId])).digest("hex");
  const lock = `gp-heartbeat:${binding}`, client = await pool.connect();
  let held = false, destroy = false;
  try {
    held = (await client.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS held", [lock])).rows[0].held;
    if (!held) throw new Error("Worker busy; no replay test performed.");
    const row = (await client.query(`SELECT request_envelope,acknowledgement_envelope FROM gp_relay_heartbeat_outbox
      WHERE binding_hash=$1 AND status='accepted' ORDER BY sequence DESC LIMIT 1`, [binding])).rows[0];
    const request = JSON.parse(decrypt(row.request_envelope));
    const retainedAck = admittedHeartbeatAck(JSON.parse(decrypt(row.acknowledgement_envelope)), request);
    if (!retainedAck) throw new Error("Retained acknowledgement rejected.");
    const readSequence = async () => {
      const response = await fetch(`${origin}/local-agent/api/relay/connection-contract/${encodeURIComponent(relayId)}`,
        { headers: { "X-Operator-Key": operator }, redirect: "error", signal: AbortSignal.timeout(10000) });
      const c = await response.json();
      if (!response.ok || c.relay_id !== relayId || c.tenant_id !== request.tenant_id || !Number.isSafeInteger(c.next_sequence)) throw new Error("Receiver readback unavailable.");
      return c.next_sequence as number;
    };
    const before = await readSequence();
    const repeated = await fetch(`${origin}/local-agent/api/relay/checkin`, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000), headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, token: heartbeatToken(request, credential), capabilities_active: ["intelligence_reporting"], status: "active" }),
    });
    const body = await repeated.json(), after = await readSequence();
    const replayRejected = repeated.status === 409 && body.error === "heartbeat_replay_rejected";
    const report = { observedAt: new Date().toISOString(), origin, freshProcessRecoveredCredential: true,
      usedEnvironmentCredential: false, fleetLookupPerformed: false, exactLocalAckReadback: true,
      receiverSequenceAdvanced: before > request.heartbeat_seq, duplicateHeartbeatRejected: replayRejected,
      duplicateChangedReceiverSequence: after !== before, receiverReturnsOriginalAckOnRetry: false,
      receiverRestartWitnessed: false, businessEvidenceCustodyQualified: false, commandsExecuted: false };
    console.log(JSON.stringify(report, null, 2));
    if (!replayRejected || after !== before) process.exitCode = 1;
  } finally {
    if (held) { try { await client.query("SELECT pg_advisory_unlock(hashtextextended($1,0))", [lock]); } catch { destroy = true; } }
    client.release(destroy);
  }
}
main().catch(() => { console.error("Relay qualification failed; no secret values emitted."); process.exitCode = 1; }).finally(() => pool.end());
