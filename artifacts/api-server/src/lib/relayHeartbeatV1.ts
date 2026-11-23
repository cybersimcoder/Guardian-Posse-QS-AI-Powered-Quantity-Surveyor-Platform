import { createHash, createHmac, randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { encrypt } from "./dbCrypto.js";

export const heartbeatRecovery = { protocol: "unqualified", state: "idle", lastAcknowledgedAt: null as string | null, reason: "No sequenced heartbeat observed." };
// Both origins were witnessed advertising v1 for the existing pinned identity.
// This does not change the configured origin or transfer custody between them.
export const supportsSequencedOrigin = (origin: string) =>
  origin === "https://gpcybersecurity.com" || origin === "https://ai-comic-art.replit.app";
export type HeartbeatPayload = { relay_id: string; tenant_id: string; protocol_version: "relay-heartbeat.v1"; heartbeat_id: string; heartbeat_seq: number; sent_at: string };
export function heartbeatToken(payload: HeartbeatPayload, key: string, now = Date.now()) {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const seconds = Math.floor(now / 1000);
  const unsigned = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ relay_id: payload.relay_id, tenant_id: payload.tenant_id, iat: seconds, exp: seconds + 300 })}`;
  return `${unsigned}.${createHmac("sha256", key).update(unsigned).digest("base64url")}`;
}
export function admittedHeartbeatAck(value: unknown, request: HeartbeatPayload, now = Date.now()) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const b = value as Record<string, unknown>;
  if (b.success !== true || b.acknowledged !== true || b.protocol_version !== request.protocol_version ||
      b.relay_id !== request.relay_id || b.tenant_id !== request.tenant_id ||
      b.heartbeat_id !== request.heartbeat_id || b.heartbeat_seq !== request.heartbeat_seq ||
      typeof b.received_at !== "string") return null;
  const received = Date.parse(b.received_at);
  if (!Number.isFinite(received) || now - received > 90_000 || received - now > 60_000) return null;
  // No pending command is admitted, executed or acknowledged by this adapter.
  // Nested VeriGate labels are not independently verified receipt signatures.
  return { success: true, acknowledged: true, protocol_version: request.protocol_version,
    relay_id: request.relay_id, tenant_id: request.tenant_id,
    heartbeat_id: request.heartbeat_id, heartbeat_seq: request.heartbeat_seq, received_at: b.received_at };
}
let schema: Promise<void> | undefined;
async function initialize() {
  if (!process.env.PLATFORM_ENCRYPTION_KEY?.trim()) throw new Error("Encrypted heartbeat custody unavailable.");
  schema ??= pool.query(`CREATE TABLE IF NOT EXISTS gp_relay_heartbeat_bindings (
    binding_hash text PRIMARY KEY, owner_hash text NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gp_relay_heartbeat_outbox (
    heartbeat_id uuid PRIMARY KEY, binding_hash text NOT NULL, sequence bigint NOT NULL,
    request_envelope text NOT NULL, request_digest text NOT NULL,
    status text NOT NULL CHECK(status IN ('pending','accepted','uncertain','rejected')),
    acknowledgement_envelope text, created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS gp_relay_heartbeat_binding_state_idx ON gp_relay_heartbeat_outbox(binding_hash,status);
  CREATE INDEX IF NOT EXISTS gp_relay_heartbeat_binding_seq_idx ON gp_relay_heartbeat_outbox(binding_hash,sequence DESC)
  `).then(() => {}).catch(e => { schema = undefined; throw e; });
  await schema;
}
async function jsonRequest(origin: string, endpoint: string, init: RequestInit) {
  const response = await fetch(origin + endpoint, { ...init, redirect: "error", signal: AbortSignal.timeout(10_000) });
  if (!response.headers.get("content-type")?.includes("application/json")) throw new Error("Receiver returned non-JSON.");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Receiver body absent.");
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) {
      const part = await reader.read(); if (part.done) break;
      size += part.value.byteLength;
      if (size > 1024 * 1024) { await reader.cancel(); throw new Error("Receiver response exceeded limit."); }
      chunks.push(part.value);
    }
  } finally { reader.releaseLock(); }
  return { status: response.status, body: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
}

/** One persistent, cross-process serialized heartbeat. Never dispatches commands.
 * An ambiguous previous attempt remains uncertain; advancing remote sequence is
 * not retroactive proof of that attempt's exact acknowledgement. */
export async function sequencedHeartbeat(input: {
  origin: string; relayId: string; credential: string; operatorKey: string; allowed: () => boolean;
}): Promise<"accepted" | "busy" | "failed"> {
  let client: Awaited<ReturnType<typeof pool.connect>> | undefined;
  let locked = false;
  let authRejected = false;
  const binding = createHash("sha256").update(JSON.stringify([input.origin, input.relayId])).digest("hex");
  const lock = `gp-heartbeat:${binding}`;
  try {
    if (!supportsSequencedOrigin(input.origin) || !input.relayId || !input.credential || !input.operatorKey || !input.allowed()) throw new Error("Unavailable");
    await initialize(); client = await pool.connect();
    const claim = await client.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS held", [lock]);
    if (!claim.rows[0].held) return "busy";
    locked = true;
    const contract = await jsonRequest(input.origin, `/local-agent/api/relay/connection-contract/${encodeURIComponent(input.relayId)}`,
      { headers: { "X-Operator-Key": input.operatorKey, Accept: "application/json" } });
    const c = contract.body;
    authRejected = contract.status === 401 || contract.status === 403;
    if (contract.status !== 200 || c.relay_id !== input.relayId || typeof c.tenant_id !== "string" || !c.tenant_id ||
        c.checkin?.protocol_version !== "relay-heartbeat.v1" || !Number.isSafeInteger(c.next_sequence) || c.next_sequence < 1 ||
        c.endpoints?.checkin !== "/local-agent/api/relay/checkin") throw new Error("Contract unavailable");
    heartbeatRecovery.protocol = "relay-heartbeat.v1";
    const ownerHash = createHash("sha256").update(c.tenant_id).digest("hex");
    await client.query("INSERT INTO gp_relay_heartbeat_bindings(binding_hash,owner_hash) VALUES($1,$2) ON CONFLICT DO NOTHING", [binding, ownerHash]);
    const owner = await client.query("SELECT owner_hash FROM gp_relay_heartbeat_bindings WHERE binding_hash=$1", [binding]);
    if (owner.rows[0]?.owner_hash !== ownerHash) throw new Error("Receiver ownership changed; operator review required.");
    const last = await client.query("SELECT max(sequence)::text AS sequence FROM gp_relay_heartbeat_outbox WHERE binding_hash=$1 AND status='accepted'", [binding]);
    if (last.rows[0]?.sequence !== null && last.rows[0]?.sequence !== undefined &&
        BigInt(last.rows[0].sequence) >= BigInt(c.next_sequence)) throw new Error("Receiver sequence regressed; no reset authorized.");
    // A process can die after receiver acceptance but before retaining its ack.
    // Keep that uncertainty rather than replaying or declaring duplicate success.
    await client.query("UPDATE gp_relay_heartbeat_outbox SET status='uncertain',updated_at=now() WHERE binding_hash=$1 AND status='pending'", [binding]);
    const payload: HeartbeatPayload = { relay_id: input.relayId, tenant_id: c.tenant_id, protocol_version: "relay-heartbeat.v1",
      heartbeat_id: randomUUID(), heartbeat_seq: c.next_sequence, sent_at: new Date().toISOString() };
    const preimage = JSON.stringify(payload);
    await client.query(`INSERT INTO gp_relay_heartbeat_outbox(heartbeat_id,binding_hash,sequence,request_envelope,request_digest,status)
      VALUES($1,$2,$3,$4,$5,'pending')`, [payload.heartbeat_id, binding, payload.heartbeat_seq,
      encrypt(preimage), createHash("sha256").update(preimage).digest("hex")]);
    if (!input.allowed()) throw new Error("Authority stopped");
    const result = await jsonRequest(input.origin, "/local-agent/api/relay/checkin", { method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ...payload, token: heartbeatToken(payload, input.credential),
        capabilities_active: ["intelligence_reporting"], status: "active" }) });
    const ack = result.status === 200 ? admittedHeartbeatAck(result.body, payload) : null;
    authRejected = result.status === 401 || result.status === 403;
    await client.query(`UPDATE gp_relay_heartbeat_outbox SET status=$2,acknowledgement_envelope=$3,updated_at=now() WHERE heartbeat_id=$1`,
      [payload.heartbeat_id, ack ? "accepted" : result.status >= 400 && result.status < 500 ? "rejected" : "uncertain",
        ack ? encrypt(JSON.stringify(ack)) : null]);
    if (!ack) throw new Error("Acknowledgement not admitted");
    heartbeatRecovery.state = "accepted"; heartbeatRecovery.lastAcknowledgedAt = ack.received_at;
    heartbeatRecovery.reason = "Exact tenant/relay/heartbeat/sequence acknowledgement retained. Commands were not executed; evidence custody is separate.";
    return "accepted";
  } catch (error) {
    heartbeatRecovery.state = authRejected ? "authentication-blocked" : "recovery-required";
    const safeReasons = ["Receiver ownership changed; operator review required.", "Receiver sequence regressed; no reset authorized.",
      "Encrypted heartbeat custody unavailable.", "Contract unavailable", "Authority stopped", "Acknowledgement not admitted"];
    heartbeatRecovery.reason = authRejected
      ? "Receiver rejected authentication. Automatic heartbeat attempts paused; use approved existing-connection recovery. No credential rotation or new identity."
      : error instanceof Error && safeReasons.includes(error.message) ? error.message
      : "Heartbeat not proven; pending attempts remain recoverable. Credentials and identity were not replaced.";
    return "failed";
  } finally {
    if (client) {
      let destroy = false;
      if (locked) { try { await client.query("SELECT pg_advisory_unlock(hashtextextended($1,0))", [lock]); } catch { destroy = true; } }
      client.release(destroy);
    }
  }
}

export async function heartbeatCustodySummary(origin: string, relayId: string | null) {
  if (!relayId) return { available: false as const };
  const binding = createHash("sha256").update(JSON.stringify([origin, relayId])).digest("hex");
  try {
    const result = await pool.query<{ status: string; count: number }>(
      "SELECT status,count(*)::int AS count FROM gp_relay_heartbeat_outbox WHERE binding_hash=$1 GROUP BY status", [binding]);
    return { available: true as const, states: Object.fromEntries(result.rows.map(row => [row.status, row.count])) };
  } catch { return { available: false as const }; }
}
