import { Router, type Request } from "express";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pool } from "@workspace/db";
import { requireAuth, requirePlatformAuth } from "../middleware/security.js";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import { collectHubAgentEvidence, hubAgentRows, isNativeMacHub, readHubAgentEvents, verifyHubAgentEvent } from "../services/hubAgentEvidence.js";
import { sovereignPackageManifest } from "../lib/sovereignPackage.js";
import { TRACKED_FRAMEWORKS } from "../services/regUpdateTracker.js";
import { relayState } from "../lib/guardianPosseRelay.js";

/** Values intentionally distinguish observation from a declaration or a failure. */
export type ProvenanceState = "live" | "local-evidence" | "curated-reference" | "stale" | "unavailable";

type Signal = {
  provenance: ProvenanceState;
  source: string;
  observedAt: string | null;
  [key: string]: unknown;
};

const STALE_MS = 24 * 60 * 60 * 1000;

function iso(value: unknown): string | null {
  if (!value) return null;
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function stale(at: string | null): boolean {
  return !at || Date.now() - new Date(at).getTime() > STALE_MS;
}

function unavailable(source: string, detail: string): Signal {
  return { provenance: "unavailable", source, observedAt: null, detail };
}

function receiptReference(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const record = metadata as Record<string, unknown>;
  for (const key of ["receiptId", "receipt_id", "crtaHash", "crta_hash", "bodyDigest", "body_digest"]) {
    if (typeof record[key] === "string" && record[key]) return record[key] as string;
  }
  return null;
}

function receiptHash(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const record = metadata as Record<string, unknown>;
  for (const key of ["crtaHash", "crta_hash", "bodyDigest", "body_digest", "hash"]) {
    if (typeof record[key] === "string" && record[key]) return record[key] as string;
  }
  return null;
}

/** Pure shaper: activity is reported only when the persisted audit record has a receipt reference. */
export function receiptBackedWatchback(events: Array<{ id: unknown; event_type: unknown; created_at: unknown; metadata: unknown }>): Signal {
  const backed = events.filter(event =>
    /watchdog|watchback|hivemind/i.test(String(event.event_type ?? ""))
    && receiptReference(event.metadata),
  );
  const observedAt = backed.map(event => iso(event.created_at)).filter((value): value is string => !!value)
    .sort().at(-1) ?? null;
  if (!backed.length) {
    return unavailable("tenant-scoped audit receipts", "No receipt-backed HiveMind/watchback activity is available for this tenant.");
  }
  return {
    provenance: stale(observedAt) ? "stale" : "local-evidence",
    source: "tenant-scoped audit receipts",
    observedAt,
    receiptBackedEventCount: backed.length,
    events: backed.slice(0, 20).map(event => ({
      eventId: event.id,
      eventType: event.event_type,
      observedAt: iso(event.created_at),
      receiptReference: receiptReference(event.metadata),
    })),
  };
}

function workspaceArtifactPath(path: string): string | null {
  return [
    resolve(process.cwd(), path),
    resolve(process.cwd(), "..", path),
    resolve(process.cwd(), "../..", path),
  ].find(existsSync) ?? null;
}

export function packageEvidence(): Signal {
  const observedAt = new Date().toISOString();
  const sharedRecordPath = workspaceArtifactPath(
    sovereignPackageManifest.sharedRuntimeDeliveryIntegrityPath,
  );
  if (!sharedRecordPath) {
    throw new Error("Shared runtime integrity record is unavailable.");
  }
  const sharedRecordBytes = readFileSync(sharedRecordPath);
  const sharedRecordSha256 = createHash("sha256").update(sharedRecordBytes).digest("hex");
  if (sharedRecordSha256 !== sovereignPackageManifest.sharedRuntimeDeliveryIntegritySha256) {
    throw new Error("Shared runtime integrity record does not match the manifest trust root.");
  }
  const sharedRecord = JSON.parse(sharedRecordBytes.toString("utf8")) as {
    componentIds: string[];
    artifacts: Array<{ kind: string; path: string; sha256?: string }>;
  };
  const artifacts = sovereignPackageManifest.components.flatMap(component =>
    (
      sharedRecord.componentIds.includes(component.id)
        ? [
            ...sharedRecord.artifacts,
            ...(component.id === "spiderclaw"
              ? (component.deliveryIntegrity?.artifacts ?? []).filter(artifact =>
                  ["package-archive", "checksum", "manifest"].includes(artifact.kind))
              : []),
          ]
        : component.deliveryIntegrity?.artifacts ?? []
    ).map(artifact => {
      const path = workspaceArtifactPath(artifact.path);
      const actualSha256 = path
        ? createHash("sha256").update(readFileSync(path)).digest("hex")
        : null;
      return {
        componentId: component.id,
        kind: artifact.kind,
        path: artifact.path,
        exists: Boolean(path),
        expectedSha256: artifact.sha256 ?? null,
        actualSha256,
        integrity: !path ? "unavailable" : !artifact.sha256 ? "metadata-only"
          : actualSha256 === artifact.sha256 ? "verified" : "mismatch",
      };
    }),
  );
  return {
    provenance: "local-evidence",
    source: "sovereign package manifest and local artifact filesystem",
    observedAt,
    manifestVersion: sovereignPackageManifest.manifestVersion,
    sharedRuntimeIntegrityRecord: {
      path: sovereignPackageManifest.sharedRuntimeDeliveryIntegrityPath,
      sha256: sharedRecordSha256,
      trustRootVerified: true,
    },
    artifacts,
  };
}

async function regulations(): Promise<Signal> {
  const declared = sovereignPackageManifest.regulationPacks.map(pack => ({
    id: pack.id, name: pack.name, version: pack.version, source: pack.source,
    metadataSha256: pack.metadataSha256,
  }));
  try {
    const [states, events] = await Promise.all([
      pool.query("SELECT framework_id, last_version, last_checked_at FROM reg_tracker_state"),
      pool.query("SELECT id, framework_id, change_type, detected_at FROM reg_update_events ORDER BY detected_at DESC LIMIT 20"),
    ]);
    const observedAt = states.rows.map(row => iso(row.last_checked_at)).filter((value): value is string => !!value)
      .sort().at(-1) ?? null;
    return {
      provenance: observedAt ? (stale(observedAt) ? "stale" : "local-evidence") : "curated-reference",
      source: "sovereign package manifest; reg-tracker persisted state",
      observedAt,
      declarations: declared,
      tracker: { configuredFrameworks: TRACKED_FRAMEWORKS.length, states: states.rows, recentEvents: events.rows },
    };
  } catch (error) {
    // Declarations remain truthful even when the optional live tracker is absent.
    return {
      provenance: "curated-reference",
      source: "sovereign package manifest regulation-pack declarations",
      observedAt: null,
      declarations: declared,
      tracker: unavailable("reg-tracker persisted state", error instanceof Error ? error.message : "Regulation tracker unavailable"),
    };
  }
}

async function tenantAudit(email: string): Promise<{ events: any[]; signal: Signal }> {
  try {
    const result = await pool.query(
      `SELECT id, event_type, user_email, path, status_code, metadata,
         to_char(created_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at
       FROM qs_audit_logs WHERE user_email = $1
       AND COALESCE(NULLIF(metadata->>'receiptId',''),NULLIF(metadata->>'receipt_id',''),
         NULLIF(metadata->>'crtaHash',''),NULLIF(metadata->>'crta_hash',''),
         NULLIF(metadata->>'bodyDigest',''),NULLIF(metadata->>'body_digest','')) IS NOT NULL
       ORDER BY created_at DESC, id DESC LIMIT 100`,
      [email],
    );
    const events = result.rows;
    const observedAt = iso(events[0]?.created_at);
    return {
      events,
      signal: {
        provenance: observedAt ? (stale(observedAt) ? "stale" : "local-evidence") : "unavailable",
        source: "tenant-scoped audit logs (SIEM receipt bridge input)",
         storageAvailable: true,
        observedAt,
        eventCount: events.length,
        receiptLinkedEventCount: events.filter(event => receiptReference(event.metadata)).length,
        events: events.slice(0, 20).map(event => ({
          eventId: event.id, eventType: event.event_type, observedAt: iso(event.created_at),
          receiptReference: receiptReference(event.metadata),
        })),
      },
    };
  } catch (error) {
    return { events: [], signal: { ...unavailable("tenant-scoped audit logs", "Audit log storage unavailable"), storageAvailable: false } };
  }
}

async function tenantPackageRuns(email: string): Promise<Signal> {
  try {
    const result = await pool.query(
      `SELECT run_id, state, receipt_json, updated_at FROM sovereign_package_runs
       WHERE owner_scope = $1 ORDER BY updated_at DESC LIMIT 20`,
      [email],
    );
    const observedAt = iso(result.rows[0]?.updated_at);
    return {
      provenance: observedAt ? (stale(observedAt) ? "stale" : "local-evidence") : "unavailable",
      source: "tenant-scoped sovereign package execution receipts",
      observedAt,
      runs: result.rows.map(row => ({
        runId: row.run_id, state: row.state, observedAt: iso(row.updated_at),
        hasReceipt: Boolean(row.receipt_json), receipt: row.receipt_json ?? null,
      })),
    };
  } catch (error) {
    return unavailable("tenant-scoped sovereign package execution receipts", error instanceof Error ? error.message : "Execution receipt storage unavailable");
  }
}

function relayEvidence(isAdmin: boolean): Signal {
  if (!isAdmin) {
    return unavailable(
      "Guardian Posse relay runtime",
      "Global relay telemetry is available only to an authenticated administrator; no tenant-scoped relay record is stored.",
    );
  }
  const observedAt = relayState.lastCheckin?.toISOString() ?? null;
  return {
    provenance: relayState.online && relayState.registered && observedAt && !stale(observedAt)
      ? "live" : observedAt ? "stale" : "unavailable",
    source: "administrator-scoped Guardian Posse relay runtime check-in",
    observedAt,
    registered: relayState.registered,
    online: relayState.online,
    relayId: relayState.relayId ?? null,
    lastEvidenceAt: relayState.lastEvidenceAt?.toISOString() ?? null,
  };
}

function parsedReceipt(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === "object") return value as Record<string, unknown>;
  try { return JSON.parse(String(value)) as Record<string, unknown>; } catch { return null; }
}

/** Render-ready component rows derived from observed artifact and tenant receipt evidence only. */
export function packageRows(packageSignal: Signal, runs: unknown): Array<Record<string, unknown>> {
  const artifacts = Array.isArray(packageSignal.artifacts) ? packageSignal.artifacts as Array<Record<string, unknown>> : [];
  const runRows = runs && typeof runs === "object" && Array.isArray((runs as Signal).runs)
    ? (runs as Signal).runs as Array<Record<string, unknown>> : [];
  return sovereignPackageManifest.components.map(component => {
    const componentArtifacts = artifacts.filter(artifact => artifact.componentId === component.id);
    const gaps = componentArtifacts.filter(artifact => artifact.integrity !== "verified")
      .map(artifact => `${String(artifact.kind)}: ${String(artifact.integrity)}`);
    const receiptRun = runRows.find(run => {
      const receipt = parsedReceipt(run.receipt_json ?? run.receipt);
      const results = receipt?.componentResults;
      return Array.isArray(results) && results.some((result: any) => result?.id === component.id
        && ["installed", "completed", "ready"].includes(String(result?.status).toLowerCase()));
    });
    const state: ProvenanceState = gaps.length ? "unavailable"
      : receiptRun ? "local-evidence"
        : componentArtifacts.length ? "local-evidence" : "unavailable";
    return {
      component: component.name,
      identity: { id: component.id, version: component.version },
      deliveryMode: component.deliveryMode,
      targetSupport: { platforms: component.platforms, architectures: component.architecture },
      state,
      gaps: gaps.length ? gaps : receiptRun ? [] : ["No tenant readiness receipt observed."],
    };
  });
}

/** Render-ready declarations; tracker data only affects freshness, never certification. */
export function regulationRows(signal: Signal): Array<Record<string, unknown>> {
  const tracker = signal.tracker as Record<string, unknown> | undefined;
  const states = Array.isArray(tracker?.states) ? tracker!.states as Array<Record<string, unknown>> : [];
  return sovereignPackageManifest.regulationPacks.map(pack => {
    const disciplines = sovereignPackageManifest.disciplines.filter(discipline => discipline.regulationPackIds.includes(pack.id));
    const matched = states.filter(row => {
      const framework = String(row.framework_id ?? "").toLowerCase();
      return framework.includes(pack.id) || framework.includes(String(pack.source).toLowerCase().split(/[\s/]+/)[0]);
    });
    const observedAt = matched.map(row => iso(row.last_checked_at)).filter((value): value is string => !!value).sort().at(-1) ?? null;
    return {
      pack: pack.name,
      framework: pack.source,
      version: pack.version,
      mappedIntent: disciplines.map(discipline => discipline.name),
      provenance: observedAt ? (stale(observedAt) ? "stale" : "local-evidence") : "curated-reference",
      source: observedAt ? "sovereign package declaration; reg-tracker persisted state" : "sovereign package regulation-pack declaration",
      observedAt,
      freshness: observedAt ? (stale(observedAt) ? "stale" : "current-observation") : "declaration-only",
      exclusions: [...new Set([
        pack.supersession,
        ...disciplines.flatMap(discipline => discipline.exclusions),
      ])],
    };
  });
}

/** Do not leak anonymous/shared or unreceipted records: visible events retain tenant identity and receipt linkage. */
export function renderableEvents(events: Array<any>): Array<Record<string, unknown>> {
  return events.filter(event =>
    typeof event.user_email === "string"
    && event.user_email.length > 0
    && receiptReference(event.metadata),
  ).map(event => ({
    eventId: event.id,
    eventType: event.event_type,
    receipt: receiptReference(event.metadata),
    hash: receiptHash(event.metadata),
    source: "tenant-scoped audit logs",
    time: iso(event.created_at),
    receiptKind: event.metadata?.workflowRecord?.receiptKind ??
      (event.metadata?.hubAgentCheck ? "local-keyed-diagnostic" : "stored-reference-only"),
    details: event.metadata?.workflowRecord ?? event.metadata?.hubAgentCheck ?? null,
  }));
}

const RECOGNIZED_AGENT_IDS = new Set([
  "GPGV-01", "GPGV-02", "GPGV-03", "GPGV-04", "GPGV-05", "GPGV-06",
  "GPGV-07", "GPGV-08", "GPGV-09", "GPGV-10", "GPGV-11", "GPGV-12",
]);

/** Agent rows require both explicit stored identity and a receipt; never derive either from event type. */
export function receiptBackedAgents(events: Array<any>): Array<Record<string, unknown>> {
  const checks = hubAgentRows(events);
  const checkedIds = new Set(checks.map(check => check.agentId));
  return events.flatMap(event => {
    const metadata = event.metadata && typeof event.metadata === "object" ? event.metadata as Record<string, unknown> : {};
    const agentId = metadata.agentId ?? metadata.agent_id;
    const receipt = receiptReference(metadata);
    if (!/watchdog|watchback|hivemind/i.test(String(event.event_type ?? ""))
      || typeof event.user_email !== "string" || !event.user_email
      || typeof agentId !== "string" || !RECOGNIZED_AGENT_IDS.has(agentId) || !receipt) return [];
    if (metadata.hubAgentCheck) {
      const check = verifyHubAgentEvent(event);
      if (!check || check.status !== "passed"
          || checks.find(row => row.agentId === agentId)?.eventId !== event.id) return [];
    } else if (checkedIds.has(agentId)) return [];
    return [{ agentId, eventId: event.id, eventType: event.event_type, receipt, source: "tenant-scoped audit receipt", observedAt: iso(event.created_at) }];
  });
}

function signalRows(values: Array<[string, string, Signal]>): Array<Record<string, unknown>> {
  return values.map(([id, label, signal]) => ({
    id, label, state: signal.provenance, source: signal.source, observedAt: signal.observedAt,
    detail: typeof signal.detail === "string" ? signal.detail : null,
  }));
}

export const operationalConvergenceRouter = Router();
async function sendSummary(req: Request, res: import("express").Response) {
  const platformId = (req as any).platformUserId;
  const email = typeof platformId === "string" && platformId
    ? `platform:${platformId}` : String((req as any).verifiedEmail ?? "").trim().toLowerCase();
  const isAdmin = (req as any).verifiedIsAdmin === true;
  if (!email) return res.status(401).json({ error: "authenticated_tenant_required" });
  const [regulationPacks, audit, packageRuns, checkStorage] = await Promise.all([
    regulations(), tenantAudit(email), tenantPackageRuns(email),
    readHubAgentEvents(email).then(events => ({ events, available: true }))
      .catch(() => ({ events: [] as any[], available: false })),
  ]);
  let packageSignal: Signal;
  try {
    packageSignal = packageEvidence();
  } catch (error) {
    packageSignal = unavailable(
      "sovereign package manifest and local artifact filesystem",
      error instanceof Error ? error.message : "Package evidence unavailable",
    );
  }
  return res.json({
    generatedAt: new Date().toISOString(),
    tenant: { identity: email },
    package: packageSignal,
    packageRuns,
    regulationPacks,
    logsAndSiem: audit.signal,
    // log_agg_events has no tenant owner column; deliberately do not expose it.
    logAggregation: unavailable("log_agg_events", "Unavailable for tenant summary: persisted log aggregation records have no tenant boundary."),
    relay: relayEvidence(isAdmin),
    hiveMindWatchback: receiptBackedWatchback(audit.events),
    signals: signalRows([
      ["package", "Sovereign package artifacts", packageSignal],
      ["package-runs", "Tenant package readiness receipts", packageRuns],
      ["regulations", "Regulation declarations and tracker", regulationPacks],
      ["audit-siem", "Tenant audit and SIEM linkage", audit.signal],
      ["log-aggregation", "Tenant log aggregation", unavailable("log_agg_events", "No tenant boundary")],
      ["relay", "Guardian Posse relay", relayEvidence(isAdmin)],
      ["hivemind-watchback", "HiveMind/watchback", receiptBackedWatchback(audit.events)],
    ]),
    packages: packageRows(packageSignal, packageRuns),
    regulations: regulationRows(regulationPacks),
    events: renderableEvents(audit.events),
    agents: receiptBackedAgents([
      ...checkStorage.events,
      ...audit.events.filter(event => event.event_type !== "hivemind_bounded_check"),
    ]),
    agentChecks: hubAgentRows(checkStorage.events),
    agentEvidenceRuntime: {
      nativeMacHub: isNativeMacHub(),
      storageAvailable: checkStorage.available,
      scope: "local-read-only-diagnostic",
      detail: "Local keyed diagnostic receipts, not independent signatures, full agent-control qualification, or certification.",
    },
  });
}
operationalConvergenceRouter.get("/operational-convergence/summary", requireAuth, sendSummary);

function isolatedPlatformSession(req: Request, res: import("express").Response, next: import("express").NextFunction) {
  if (req.headers.cookie) return res.status(401).json({ error: "platform_cookie_isolation_required" });
  requirePlatformAuth(req, res, () => {
    const subject = (req as any).platformUserId;
    if (typeof subject !== "string" || !/^[a-zA-Z0-9_-]{1,256}$/.test(subject)) {
      return res.status(401).json({ error: "platform_token_invalid" });
    }
    next();
  });
}
operationalConvergenceRouter.get("/platform/hub-governor/agent-evidence", isolatedPlatformSession, sendSummary);
operationalConvergenceRouter.post(
  "/platform/hub-governor/agent-evidence",
  isolatedPlatformSession,
  rateLimit({ windowMs: 60_000, limit: 6, standardHeaders: "draft-7", legacyHeaders: false }),
  async (req, res) => {
    if (!["operator", "admin", "superAdmin"].includes((req as any).platformRole)) {
      return res.status(403).json({ error: "local_hub_operator_required" });
    }
    if (!z.object({ confirmed: z.literal(true) }).strict().safeParse(req.body).success) {
      return res.status(400).json({ error: "confirm_read_only_evidence_collection" });
    }
    if (!isNativeMacHub()) return res.status(409).json({ error: "native_mac_hub_required" });
    try {
      await collectHubAgentEvidence(`platform:${(req as any).platformUserId}`);
      return await sendSummary(req, res);
    } catch {
      return res.status(503).json({ error: "hub_evidence_collection_unavailable" });
    }
  },
);

export default operationalConvergenceRouter;