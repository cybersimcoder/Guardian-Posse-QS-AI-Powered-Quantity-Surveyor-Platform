import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { platform, arch } from "node:os";
import { pool } from "@workspace/db";

export const HUB_AGENT_IDS = Array.from({ length: 12 }, (_, index) =>
  `GPGV-${String(index + 1).padStart(2, "0")}`);
const FORMAT = "gp.hub.bounded-check.v1";
const TTL = 24 * 60 * 60 * 1000;
export type HubAgentCheck = {
  format: typeof FORMAT;
  ownerScope: string;
  runId: string;
  agentId: string;
  observedAt: string;
  status: "passed" | "blocked";
  detail: string;
  inputDigest: string;
  scope: "local-read-only-diagnostic";
};
type Health = { role: "encoder" | "decoder"; healthy: boolean; reason: string };

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).sort().map(key =>
      `${JSON.stringify(key)}:${canonical(object[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function tag(check: HubAgentCheck): string {
  const key = process.env.SESSION_SECRET;
  if (!key) throw new Error("hub_receipt_key_unavailable");
  return createHmac("sha256", key).update(FORMAT + "\n" + canonical(check)).digest("hex");
}

/** Fixed loopback reads only: no supplied URLs, redirects, credentials or commands. */
export async function probeNucleus(role: Health["role"]): Promise<Health> {
  try {
    const response = await fetch(`http://127.0.0.1:${role === "encoder" ? 7340 : 7341}/health`, {
      redirect: "error", signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) {
      await response.body?.cancel();
      return { role, healthy: false, reason: `http_${response.status}` };
    }
    const reader = response.body?.getReader();
    if (!reader) return { role, healthy: false, reason: "empty_response" };
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    try {
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        bytes += next.value.byteLength;
        if (bytes > 8192) throw new Error("oversized_health");
        chunks.push(next.value);
      }
    } finally { await reader.cancel(); }
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const healthy = body?.role === role && (body.status === "ok" || body.ok === true);
    return { role, healthy, reason: healthy ? "role_health_observed" : "role_or_health_mismatch" };
  } catch {
    return { role, healthy: false, reason: "health_read_unavailable" };
  }
}

export function isNativeMacHub(): boolean {
  return platform() === "darwin" && arch() === "arm64";
}

/** These are bounded diagnostic operations, NOT implementations of the missing full agent controls. */
export function assessHubAgents(ownerScope: string, health: Health[], now = new Date()): HubAgentCheck[] {
  const observedAt = now.toISOString();
  const runId = randomUUID();
  const digest = createHash("sha256").update(canonical({ ownerScope, health, observedAt })).digest("hex");
  const intake = health.length === 2 && health.some(item => item.healthy);
  const bothHealthy = health.length === 2 && health.every(item => item.healthy);
  // Execute a defined, versioned priority rule over the actual observations.
  const priority = health.map(item => ({ role: item.role, weight: item.healthy ? 1 : 3 }))
    .sort((a, b) => b.weight - a.weight || a.role.localeCompare(b.role));
  const results: Array<[boolean, string]> = [
    [intake, intake
      ? "Intake correlated bounded loopback role observations and committed their input digest."
      : "No valid Nucleus role-health observation was available for intake."],
    [intake, intake
      ? `Diagnostic weighting v1 executed (healthy=1, unavailable=3): ${priority.map(p => `${p.role}=${p.weight}`).join(", ")}. Not an approved enterprise threat-scoring policy.`
      : "Diagnostic weighting requires at least one accepted intake observation."],
    [false, "No owner-bound FAM-STA threat-analysis receipt adapter is configured. Health is not threat evidence."],
    [false, "No owner-bound FAM-SVC vulnerability-assessment receipt adapter is configured. No scan was launched."],
    [false, "No approved configuration baseline and drift receipt adapter is configured. Filesystem presence is not a drift check."],
    [false, "No independently verified peer-verdict receipt adapter is configured. Two healthy services do not prove peer vetting."],
    [false, "No memory-integrity monitor receipt adapter is configured. Memory usage is not integrity evidence."],
    [bothHealthy, bothHealthy
      ? "Watchdog sampled both literal-loopback Nucleus role-health endpoints with bounded deadlines and response sizes. Point-in-time liveness only."
      : `Watchdog incomplete: ${health.filter(item => !item.healthy).map(item => `${item.role}: ${item.reason}`).join("; ") || "missing health samples"}.`],
    [false, "No independently approved council-verdict receipt adapter is configured. Diagnostics do not authorize corrective changes."],
    [false, "No independently verified platform-attestation receipt adapter is configured. Darwin ARM64 detection is not hardware attestation."],
    [true, "Hub audit-storage handoff: this run is returned only after atomic write and keyed read-back verification. Not a remote receiver acknowledgement."],
    [bothHealthy, bothHealthy
      ? "Service declaration committed the observed encoder/decoder liveness and this collector's limits. Not fleet or production-readiness certification."
      : "Service declaration blocked: both expected Nucleus roles have not been observed healthy."],
  ];
  return results.map(([passed, detail], index) => ({
    format: FORMAT, ownerScope, runId, agentId: HUB_AGENT_IDS[index]!,
    observedAt, status: passed ? "passed" : "blocked", detail, inputDigest: digest,
    scope: "local-read-only-diagnostic",
  }));
}

export function verifyHubAgentEvent(event: {
  user_email?: unknown; metadata?: unknown; created_at?: unknown;
}): HubAgentCheck | null {
  try {
    const metadata = event.metadata as Record<string, unknown>;
    const check = metadata?.hubAgentCheck as HubAgentCheck | undefined;
    const receipt = metadata?.receiptId;
    if (!check || check.format !== FORMAT || check.scope !== "local-read-only-diagnostic"
        || check.ownerScope !== event.user_email || !HUB_AGENT_IDS.includes(check.agentId)
        || metadata.agentId !== check.agentId || !["passed", "blocked"].includes(check.status)
        || typeof check.detail !== "string" || typeof check.runId !== "string"
        || !/^[a-f0-9]{64}$/.test(check.inputDigest) || typeof receipt !== "string") return null;
    const expected = `gpgv-local:${tag(check)}`;
    if (receipt.length !== expected.length ||
        !timingSafeEqual(Buffer.from(receipt), Buffer.from(expected))) return null;
    const time = new Date(check.observedAt).getTime();
    const stored = new Date(event.created_at as string).getTime();
    if (!Number.isFinite(time) || Math.abs(time - stored) > 1000
        || time > Date.now() + 1000 || Date.now() - time > TTL) return null;
    return check;
  } catch { return null; }
}

export function hubAgentRows(events: Array<any>): Array<Record<string, unknown>> {
  const latest = new Map<string, Record<string, unknown>>();
  for (const event of events) {
    const metadata = event.metadata as Record<string, any> | undefined;
    const agentId = metadata?.agentId;
    if (!metadata?.hubAgentCheck && event.event_type !== "hivemind_bounded_check") continue;
    if (!HUB_AGENT_IDS.includes(agentId) || latest.has(agentId)) continue;
    const check = verifyHubAgentEvent(event);
    if (!check) {
      latest.set(agentId, {
        agentId, eventId: event.id, observedAt: null, status: "unverifiable",
        detail: "Latest stored check is stale or cannot be authenticated. Collect a fresh check; older results are not substituted.",
        receipt: null, scope: "local-read-only-diagnostic",
      });
      continue;
    }
    latest.set(check.agentId, {
      agentId: check.agentId, eventId: event.id, observedAt: check.observedAt,
      status: check.status, detail: check.detail, runId: check.runId,
      receipt: event.metadata.receiptId, scope: check.scope,
    });
  }
  return [...latest.values()];
}

export async function readHubAgentEvents(ownerScope: string): Promise<Array<any>> {
  const result = await pool.query(
    `SELECT id,event_type,user_email,metadata,
       to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at FROM qs_audit_logs
     WHERE user_email=$1 AND event_type='hivemind_bounded_check'
     ORDER BY created_at DESC,id DESC LIMIT 120`, [ownerScope]);
  return result.rows;
}

/** One transaction; no partial successful receipts if persistence or verification fails. */
export async function collectHubAgentEvidence(ownerScope: string): Promise<void> {
  if (!isNativeMacHub()) throw new Error("native_mac_hub_required");
  if (!process.env.SESSION_SECRET) throw new Error("hub_receipt_key_unavailable");
  const health = await Promise.all([probeNucleus("encoder"), probeNucleus("decoder")]);
  const checks = assessHubAgents(ownerScope, health);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ids: number[] = [];
    for (const check of checks) {
      const metadata = { agentId: check.agentId, receiptId: `gpgv-local:${tag(check)}`, hubAgentCheck: check };
      const inserted = await client.query(
        `INSERT INTO qs_audit_logs(event_type,user_email,method,path,status_code,metadata,created_at)
         VALUES('hivemind_bounded_check',$1,'POST','/platform/hub-governor/agent-evidence',200,$2::jsonb,
           $3::timestamptz AT TIME ZONE 'UTC')
         RETURNING id`, [ownerScope, JSON.stringify(metadata), check.observedAt]);
      ids.push(inserted.rows[0].id);
    }
    const saved = await client.query(
      `SELECT id,user_email,metadata,
        to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at
        FROM qs_audit_logs WHERE user_email=$1 AND id=ANY($2::int[])`,
      [ownerScope, ids]);
    if (saved.rows.length !== 12 || saved.rows.some(row => !verifyHubAgentEvent(row))) {
      throw new Error("hub_receipt_readback_failed");
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
