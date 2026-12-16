import crypto from "node:crypto";
import { z } from "zod";
import { cryptoAttestation } from "../lib/cryptoAttest.js";
import { isEnclaveOffline } from "../enclave/config.js";
import { getEgressStats } from "../enclave/egressGuard.js";

export const sourceIds = ["synthetic-boundary", "api-runtime-posture", "installed-hub", "pentesting-pi"] as const;
const kind = z.enum(["jacob-desktop", "hub", "firewall", "router", "pentesting-pi"]);
const zone = z.enum(["management", "assessment", "restricted-proposed", "cloud-control"]);
const base = {
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  requestId: z.uuid(),
  classification: z.enum(["synthetic", "approved-non-cui"]),
  destination: z.enum(["project-store", "approved-download"]),
};
export const boundaryCommand = z.discriminatedUnion("operation", [
  z.object({ ...base, operation: z.literal("configure"), scope: z.enum(["desktop-readiness", "network-boundary-review"]),
    sources: z.array(z.enum(sourceIds)).min(1).max(4), approved: z.literal(true) }).strict(),
  z.object({ ...base, operation: z.literal("asset"), id: z.uuid().optional(), kind, zone,
    interface: z.enum(["unknown", "lan", "wan", "management", "loopback"]) }).strict(),
  z.object({ ...base, operation: z.literal("flow"), id: z.uuid().optional(), from: z.uuid(), to: z.uuid(),
    protocol: z.enum(["https", "direct-mtls", "loopback"]), purpose: z.enum(["non-cui-evidence", "identity-control", "assessment-management"]),
    allowed: z.boolean() }).strict(),
  z.object({ ...base, operation: z.literal("remove-asset"), id: z.uuid() }).strict(),
  z.object({ ...base, operation: z.literal("remove-flow"), id: z.uuid() }).strict(),
  z.object({ ...base, operation: z.literal("collect"), source: z.enum(sourceIds) }).strict(),
  z.object({ ...base, operation: z.literal("review"), id: z.uuid(),
    decision: z.enum(["reviewed", "rejected"]), rationale: z.enum(["checked-source-and-scope", "source-unavailable", "wrong-scope", "needs-independent-validation"]) }).strict(),
  z.object({ ...base, operation: z.literal("export"), id: z.uuid(), approveProjection: z.literal(true) }).strict(),
]);
export type BoundaryCommand = z.infer<typeof boundaryCommand>;
export type Asset = { id: string; kind: z.infer<typeof kind>; zone: z.infer<typeof zone>; interface: "unknown" | "lan" | "wan" | "management" | "loopback"; provenance: "operator-proposed"; updatedAt: string };
export type Flow = { id: string; from: string; to: string; protocol: "https" | "direct-mtls" | "loopback"; purpose: "non-cui-evidence" | "identity-control" | "assessment-management"; allowed: boolean; enforcement: "not-verified"; updatedAt: string };
export type Observation = { enclaveProcess: boolean; egressGuardInstalled: boolean; fipsModeActive: boolean; validatedCrypto: false; directMtls: "not-verified"; organizationApproval: "not-established" };
export type Collection = {
  id: string; source: typeof sourceIds[number]; classification: "synthetic" | "approved-non-cui"; at: string; scopeApprovalId: string;
  state: "collected" | "blocked"; reason: "fixture-not-network-evidence" | "api-host-only-not-installed-desktop" | "approved-local-reader-unavailable";
  observation: Observation | null; controls: string[];
  review: { decision: "reviewed" | "rejected"; rationale: string; at: string } | null;
};
export type BoundaryState = {
  revision: number; configuration: { scope: "desktop-readiness" | "network-boundary-review"; sources: Array<typeof sourceIds[number]>;
    classification: "synthetic" | "approved-non-cui"; approvedAt: string; approvalId: string } | null;
  assets: Asset[]; flows: Flow[]; collections: Collection[];
  history: Array<{ at: string; operation: BoundaryCommand["operation"]; recordId: string | null; command: BoundaryCommand }>;
  requests: Array<{ id: string; digest: string }>;
};
export function emptyBoundary(): BoundaryState {
  return { revision: 0, configuration: null, assets: [], flows: [], collections: [], history: [], requests: [] };
}
export function boundaryError(message: string, status = 409): never {
  throw Object.assign(new Error(message), { status });
}
/** Only boolean process facts, never allowlists, paths, filenames or keys. This is NOT host attestation. */
export function observeApiRuntime(): Observation {
  return { enclaveProcess: isEnclaveOffline(), egressGuardInstalled: getEgressStats().installed,
    fipsModeActive: cryptoAttestation().fipsModeActive, validatedCrypto: false,
    directMtls: "not-verified", organizationApproval: "not-established" };
}
export function boundaryView(state: BoundaryState, projectId: number) {
  const { requests: _privateReplayIndex, ...workspace } = state;
  return { workspace: { ...workspace, projectId }, cuiTransfer: { allowed: false, reason: "complete-boundary-qualification-and-organizational-approval-required" },
    install: { state: "pending-native-qualification", href: "/full-hub-install" },
    sourceBasis: { baseline: "CMMC Level 2 / NIST SP 800-171 Rev. 2 — 110 requirements",
      locator: "https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171r2.pdf",
      assessment: "human-independent-not-determined" },
    missingSources: ["installed-hub: approved local reader not connected", "pentesting-pi: project-bound approved observation adapter not connected"] };
}
/** No network calls, file inputs, arbitrary URLs or model calls are possible in this command boundary. */
export function applyBoundaryCommand(state: BoundaryState, command: BoundaryCommand, now: string, observe = observeApiRuntime) {
  const digest = crypto.createHash("sha256").update(JSON.stringify(command)).digest("hex");
  const previous = state.requests.find(r => r.id === command.requestId);
  if (previous) {
    if (previous.digest !== digest) boundaryError("request_id_reused_with_different_command");
    return { state, projection: command.operation === "export" ? exportProjection(state, command, now) : null };
  }
  if (command.revision !== state.revision) boundaryError("workspace_changed_reload_before_retry");
  if (command.destination !== (command.operation === "export" ? "approved-download" : "project-store")) boundaryError("destination_not_approved", 403);
  if (command.operation !== "configure" && (!state.configuration || state.configuration.classification !== command.classification)) boundaryError("scope_and_classification_approval_required", 403);
  const next = structuredClone(state);
  let recordId: string | null = null;
  let projection: unknown = null;
  switch (command.operation) {
    case "configure":
      if (command.classification === "synthetic" && command.sources.some(s => s !== "synthetic-boundary")) boundaryError("synthetic_scope_cannot_collect_live_sources", 403);
      next.configuration = { scope: command.scope, sources: [...new Set(command.sources)], classification: command.classification, approvedAt: now, approvalId: command.requestId };
      break;
    case "asset": {
      recordId = command.id ?? crypto.randomUUID();
      const index = next.assets.findIndex(a => a.id === recordId);
      if (command.id && index < 0) boundaryError("asset_not_in_workspace", 404);
      if (index < 0 && next.assets.length >= 100) boundaryError("asset_limit_reached");
      const asset: Asset = { id: recordId, kind: command.kind, zone: command.zone, interface: command.interface, provenance: "operator-proposed", updatedAt: now };
      if (index >= 0) next.assets[index] = asset; else next.assets.push(asset);
      break;
    }
    case "flow": {
      if (command.from === command.to || !next.assets.some(a => a.id === command.from) || !next.assets.some(a => a.id === command.to)) boundaryError("flow_assets_not_in_workspace", 403);
      recordId = command.id ?? crypto.randomUUID();
      const index = next.flows.findIndex(f => f.id === recordId);
      if (command.id && index < 0) boundaryError("flow_not_in_workspace", 404);
      if (index < 0 && next.flows.length >= 200) boundaryError("flow_limit_reached");
      const flow: Flow = { id: recordId, from: command.from, to: command.to, protocol: command.protocol, purpose: command.purpose, allowed: command.allowed, enforcement: "not-verified", updatedAt: now };
      if (index >= 0) next.flows[index] = flow; else next.flows.push(flow);
      break;
    }
    case "remove-asset":
      if (!next.assets.some(a => a.id === command.id)) boundaryError("asset_not_in_workspace", 404);
      next.assets = next.assets.filter(a => a.id !== command.id);
      next.flows = next.flows.filter(f => f.from !== command.id && f.to !== command.id);
      recordId = command.id; break;
    case "remove-flow":
      if (!next.flows.some(f => f.id === command.id)) boundaryError("flow_not_in_workspace", 404);
      next.flows = next.flows.filter(f => f.id !== command.id); recordId = command.id; break;
    case "collect": {
      if (!next.configuration!.sources.includes(command.source)) boundaryError("source_not_approved", 403);
      if (next.collections.length >= 500) boundaryError("collection_limit_reached");
      const synthetic = command.source === "synthetic-boundary";
      const available = synthetic || command.source === "api-runtime-posture";
      recordId = crypto.randomUUID();
      next.collections.unshift({ id: recordId, source: command.source, classification: command.classification, at: now, scopeApprovalId: next.configuration!.approvalId,
        state: available ? "collected" : "blocked",
        reason: synthetic ? "fixture-not-network-evidence" : available ? "api-host-only-not-installed-desktop" : "approved-local-reader-unavailable",
        observation: available && !synthetic ? observe() : null,
        controls: ["3.4.1", "3.13.1", "3.13.11"], review: null });
      break;
    }
    case "review": {
      const collection = next.collections.find(c => c.id === command.id);
      if (!collection) boundaryError("collection_not_in_workspace", 404);
      if (collection.classification !== command.classification) boundaryError("classification_mismatch", 403);
      if (collection.scopeApprovalId !== next.configuration?.approvalId) boundaryError("scope_changed_recollect");
      if (command.decision === "reviewed" && collection.state !== "collected") boundaryError("blocked_collection_cannot_be_accepted");
      collection.review = { decision: command.decision, rationale: command.rationale, at: now };
      recordId = collection.id; break;
    }
    case "export":
      projection = exportProjection(next, command, now); recordId = command.id; break;
  }
  next.revision++;
  next.history.unshift({ at: now, operation: command.operation, recordId, command: structuredClone(command) });
  next.requests.push({ id: command.requestId, digest });
  // Retain replay keys and history for the whole bounded workspace, never silently truncate evidence.
  if (next.requests.length > 2000) boundaryError("workspace_operation_limit_reached");
  return { state: next, projection };
}
function exportProjection(state: BoundaryState, command: Extract<BoundaryCommand, { operation: "export" }>, now: string) {
  const row = state.collections.find(c => c.id === command.id);
  if (!row || row.review?.decision !== "reviewed" || row.state !== "collected") boundaryError("reviewed_collected_projection_required");
  if (row.classification !== command.classification) boundaryError("classification_mismatch", 403);
  if (row.scopeApprovalId !== state.configuration?.approvalId) boundaryError("scope_changed_recollect");
  const age = Date.parse(now) - Date.parse(row.at);
  if (!Number.isFinite(age) || age < 0 || age > 15 * 60_000) boundaryError("observation_stale_recollect_and_review");
  // Deliberately omit identifiers, asset inventory, filenames, hashes, account, project and raw history.
  return { schema: "jacob.non-cui-projection.v1", source: row.source, classification: row.classification,
    at: row.at, reason: row.reason, observation: row.observation, controls: row.controls,
    review: row.review, cuiAuthorized: false, assessmentDetermination: false };
}
