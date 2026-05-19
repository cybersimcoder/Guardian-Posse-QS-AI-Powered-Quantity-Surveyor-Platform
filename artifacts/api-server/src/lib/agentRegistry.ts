/**
 * Agent Registry — in-memory status board for the intelligence layer.
 *
 * Each long-running background worker (Guardian Posse relay, recruiting
 * scheduler, etc.) registers itself here and emits heartbeats. Request/response
 * AI routes (watchdog, triad, page-intelligence, nuclear-ai, compliance-review,
 * document-assist) are registered as "on-demand" agents — their health is
 * derived from whether the route is mounted and the AI client is configured.
 */

export type AgentKind = "background" | "on-demand";
export type AgentStatus = "ok" | "degraded" | "down" | "unknown";

export interface AgentHealth {
  id: string;
  kind: AgentKind;
  status: AgentStatus;
  lastHeartbeat: string | null;
  uptimeSec: number | null;
  metrics: Record<string, number | string | boolean | null>;
  lastError: { ts: string; message: string } | null;
  description: string;
}

interface AgentRecord {
  id: string;
  kind: AgentKind;
  description: string;
  registeredAt: number;
  lastHeartbeatAt: number | null;
  metrics: Record<string, number | string | boolean | null>;
  lastError: { ts: number; message: string } | null;
  staleAfterMs: number;
  statusOverride?: AgentStatus;
}

const agents = new Map<string, AgentRecord>();

export function registerAgent(opts: {
  id: string;
  kind: AgentKind;
  description: string;
  staleAfterMs?: number;
}): void {
  const existing = agents.get(opts.id);
  agents.set(opts.id, {
    id: opts.id,
    kind: opts.kind,
    description: opts.description,
    registeredAt: existing?.registeredAt ?? Date.now(),
    lastHeartbeatAt: existing?.lastHeartbeatAt ?? null,
    metrics: existing?.metrics ?? {},
    lastError: existing?.lastError ?? null,
    staleAfterMs: opts.staleAfterMs ?? 120_000,
    statusOverride: existing?.statusOverride,
  });
}

export function heartbeat(
  id: string,
  metrics: Record<string, number | string | boolean | null> = {},
): void {
  const rec = agents.get(id);
  if (!rec) return;
  rec.lastHeartbeatAt = Date.now();
  rec.metrics = { ...rec.metrics, ...metrics };
}

export function reportAgentError(id: string, message: string): void {
  const rec = agents.get(id);
  if (!rec) return;
  rec.lastError = { ts: Date.now(), message: message.slice(0, 500) };
}

export function setAgentStatus(id: string, status: AgentStatus | undefined): void {
  const rec = agents.get(id);
  if (!rec) return;
  rec.statusOverride = status;
}

function deriveStatus(rec: AgentRecord): AgentStatus {
  if (rec.statusOverride) return rec.statusOverride;
  if (rec.kind === "on-demand") return "ok";
  if (rec.lastHeartbeatAt == null) return "unknown";
  const age = Date.now() - rec.lastHeartbeatAt;
  if (age > rec.staleAfterMs * 2) return "down";
  if (age > rec.staleAfterMs) return "degraded";
  return "ok";
}

function snapshot(rec: AgentRecord): AgentHealth {
  return {
    id: rec.id,
    kind: rec.kind,
    status: deriveStatus(rec),
    lastHeartbeat: rec.lastHeartbeatAt ? new Date(rec.lastHeartbeatAt).toISOString() : null,
    uptimeSec: Math.floor((Date.now() - rec.registeredAt) / 1000),
    metrics: { ...rec.metrics },
    lastError: rec.lastError
      ? { ts: new Date(rec.lastError.ts).toISOString(), message: rec.lastError.message }
      : null,
    description: rec.description,
  };
}

export function getAgentHealth(id: string): AgentHealth | null {
  const rec = agents.get(id);
  return rec ? snapshot(rec) : null;
}

export function listAgentHealth(): AgentHealth[] {
  return Array.from(agents.values()).map(snapshot).sort((a, b) => a.id.localeCompare(b.id));
}

// ── Default agent definitions ────────────────────────────────────────────────
// Called once at server boot so /api/agents/health returns a populated roster
// even before any background worker emits its first heartbeat.
export function registerDefaultAgents(): void {
  registerAgent({
    id: "guardian-posse-relay",
    kind: "background",
    description: "Cross-platform task relay to gpcybersecurity.com (register, checkin, result).",
    staleAfterMs: 90_000,
  });
  registerAgent({
    id: "recruiting-scheduler",
    kind: "background",
    description: "Periodic recruiting board ingest (Greenhouse, Ashby, SmartRecruiters, etc.).",
    staleAfterMs: 13 * 60 * 60 * 1000, // 13h (refresh runs every 12h)
  });
  registerAgent({
    id: "watchdog",
    kind: "on-demand",
    description: "Project watchdog AI route.",
  });
  registerAgent({
    id: "triad",
    kind: "on-demand",
    description: "Triad multi-agent project AI route.",
  });
  registerAgent({
    id: "page-intelligence",
    kind: "on-demand",
    description: "Page-intelligence contextual AI route.",
  });
  registerAgent({
    id: "nuclear-ai",
    kind: "on-demand",
    description: "Nuclear-domain AI assistant route.",
  });
  registerAgent({
    id: "compliance-review",
    kind: "on-demand",
    description: "Document compliance review AI route.",
  });
  registerAgent({
    id: "document-assist",
    kind: "on-demand",
    description: "Document intelligence + Q&A AI route.",
  });
}
