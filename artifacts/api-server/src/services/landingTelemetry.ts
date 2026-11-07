import { createHash, randomUUID } from "node:crypto";
import type { LandingTelemetry, LandingTelemetryEvent } from "@workspace/api-zod";

// Public by construction: no tenant queries, identifiers, payloads, hostnames,
// addresses, signing material or raw receipt hashes enter this observation store.
// It is an ephemeral API-process window, not the durable governance ledger.
const startedAt = new Date().toISOString();
const WINDOW_MS = 15 * 60_000;
const MAX_EVENTS = 128;
const FRESH_MS = 150_000;
const events: LandingTelemetryEvent[] = [];
const lastSeen = new Map<string, string>();
let observedEvents = 0;
const POLICY_ID = "gp.public-metadata-only.v1";

function append(event: Omit<LandingTelemetryEvent, "id" | "occurredAt">): void {
  const occurredAt = new Date().toISOString();
  events.push({ id: randomUUID(), occurredAt, ...event });
  if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
  lastSeen.set(event.kind, occurredAt);
  observedEvents = Math.min(Number.MAX_SAFE_INTEGER, observedEvents + 1);
}

/** Receives only transport facts, never req/res objects or request bodies. */
export function observePublicBoundary(method: string, path: string, status: number): void {
  if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].includes(method) ||
      !Number.isInteger(status) || status < 200 || status > 599) return;
  const clean = path.replace(/^\/api(?=\/)/, "");
  if (!/^\/(?:auth|agentic|desktop\/agent|pi-telemetry|guardian-governor|enclave)(?:\/|$)/.test(clean)) return;
  // Health and our publication requests cannot manufacture security activity.
  if (/(?:^|\/)(?:health|healthz|status|heartbeat-status)(?:\/|$)/.test(clean)) return;
  const denied = status === 401 || status === 403 || status === 429;
  append({
    kind: "cybersecurity",
    label: denied ? "API boundary denied a request" : status >= 500
      ? "API boundary reported an error" : "API boundary response observed",
    policy: "HTTP boundary observation; application authorization remains unchanged",
    decision: `HTTP ${status}`,
    receipt: "Process observation retained in this live window",
    assurance: "Observed HTTP response, not an attack verdict or proof of device identity",
  });
}

/** Called only after the existing durable governance append has completed. */
export function observePublicGovernorTransition(outcome: string): void {
  const labels: Record<string, string> = {
    requested: "Governed action requested",
    allowed: "Governed action authorized",
    executed: "Governed execution recorded",
    denied: "Governed action denied",
    failed: "Governed action failed",
    expired: "Governed authority expired",
    interrupted: "Governed action interrupted",
  };
  if (!Object.hasOwn(labels, outcome)) return;
  append({
    kind: "governance", label: labels[outcome],
    policy: "Project-scoped Governor policy and authority",
    decision: outcome.toUpperCase(),
    receipt: "Durable governance receipt appended",
    assurance: "Committed receipt observation; not public chain verification or a compliance determination",
  });
}

/** Task context is operator-reported; this must never imply measured WCET. */
export function observePublicRtosContext(keyed: boolean): void {
  append({
    kind: "rtos", label: "RTOS task-context receipt recorded",
    policy: "Task priority, stack and scheduler context",
    decision: "CONTEXT_RECORDED",
    receipt: keyed === true ? "Keyed task-context receipt stored" : "Unkeyed task-context receipt stored",
    assurance: "Recorded task context only; bounded execution, target timing and hardware enforcement are not verified",
  });
}

export function canonicalPublicTelemetry(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalPublicTelemetry).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.keys(value).sort().map(key =>
      `${JSON.stringify(key)}:${canonicalPublicTelemetry((value as Record<string, unknown>)[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

export function landingTelemetrySnapshot(now = new Date()): LandingTelemetry {
  const current = now.getTime();
  const recent = events.filter(event => {
    const age = current - Date.parse(event.occurredAt);
    return age >= 0 && age <= WINDOW_MS;
  });
  const definitions = [
    ["cybersecurity", "Cybersecurity signals",
      "Allowlisted API-boundary response observations; no network packet contents or attack attribution"],
    ["governance", "AI governance & compliance evidence",
      "Post-commit Governor receipt observations; no customer payloads, certification or inferred compliance"],
    ["rtos", "Bounded RTOS receipt scope",
      "Recorded task-context receipts; qualified bounded timing and target-hardware evidence are not asserted"],
  ] as const;
  const projection = {
    policyId: POLICY_ID,
    policy: "Publish approved metadata only; exclude identities, payloads, network addresses and raw receipt material",
    decision: "APPROVED_FIELDS_ONLY",
    receiptKind: "SHA-256 snapshot checksum",
    assurance: "Unsigned projection checksum, not a governance-chain signature or RTOS execution receipt",
  };
  const unsigned = {
    schemaVersion: "gp.public-telemetry.v1",
    generatedAt: now.toISOString(), startedAt, refreshAfterMs: 5000, windowSeconds: WINDOW_MS / 1000,
    environment: process.env.NODE_ENV === "development" ? "Sandbox API host" : "Platform API host",
    scope: "Live metadata-only observations from this API process since startup. No customer content, identities or remote-device attestation are published.",
    runtime: {
      uptimeSeconds: Math.floor(process.uptime()),
      memoryMiB: Math.round(process.memoryUsage().rss / 1024 / 1024),
      observedEvents,
    },
    sources: definitions.map(([id, label, scope]) => {
      const lastObservedAt = lastSeen.get(id) ?? null;
      const age = lastObservedAt ? current - Date.parse(lastObservedAt) : null;
      return { id, label, scope, count: recent.filter(event => event.kind === id).length,
        lastObservedAt,
        state: age === null ? "awaiting_events" as const
          : age >= 0 && age <= FRESH_MS ? "active" as const : "stale" as const };
    }),
    events: recent.slice(-20).reverse(),
    projection,
  };
  return { ...unsigned, projection: { ...projection,
    digest: createHash("sha256").update(canonicalPublicTelemetry(unsigned)).digest("hex") } };
}
