/** Synthetic, in-memory workflow. These objects are NEVER execution approvals. */
export type Choice = "approve" | "reject" | "request-evidence";
export type Request = {
  id: string; title: string; action: string; target: string; risk: "low" | "high";
  policy: string; impact: string; recovery: string; expiresAt: string;
  evidence: readonly { id: string; title: string; scope: string; available: boolean }[];
  blockers: readonly string[];
  source: "fixture";
};
export const SCENARIO_START = "2026-10-31T12:00:00.000Z";
export const requests: readonly Request[] = [
  {
    id: "FX-RESYNC-01", title: "Review receipt resync", source: "fixture", risk: "low",
    action: "Propose retry of the fixture receipt outbox; preserve chain sequence and replay checkpoints.",
    target: "Fixture Hub / receipt outbox", policy: "fixture-review-policy.v1",
    impact: "Rehearsal only. No real receipt is sent or changed.",
    recovery: "If custody disagrees, stop and preserve the queue for manual review.",
    expiresAt: "2026-10-31T12:10:00.000Z",
    evidence: [
      { id: "FX-OUTBOX-01", title: "Synthetic outbox summary", scope: "Fixture · 3 queued records, not live telemetry", available: true },
      { id: "FX-CHECKPOINT-01", title: "Synthetic checkpoint summary", scope: "Fixture · no persistent store opened", available: true },
    ], blockers: [],
  },
  {
    id: "FX-RESTART-02", title: "Review stopped Hub service", source: "fixture", risk: "high",
    action: "Proposed restart of a named fixture service, not the entire Hub.",
    target: "Fixture Hub / receipt-relay", policy: "fixture-review-policy.v1",
    impact: "Unknown: current health and dependency evidence are missing.",
    recovery: "No repair may proceed until impact and recovery evidence are reviewed.",
    expiresAt: "2026-10-31T12:10:00.000Z",
    evidence: [
      { id: "FX-FAULT-02", title: "Synthetic fault report", scope: "Fixture · reported condition, not measured health", available: true },
      { id: "FX-HEALTH-02", title: "Current dependency and health record", scope: "Missing · no Hub adapter connected", available: false },
    ], blockers: ["Live service adapter unavailable", "Impact and recovery evidence incomplete"],
  },
  {
    id: "FX-ISABELLE-03", title: "Review Isabelle source evidence", source: "fixture", risk: "high",
    action: "Review a synthetic source declaration; do not execute a proof.",
    target: "Fixture Mac / Isabelle session evidence", policy: "fixture-review-policy.v1",
    impact: "No proof executable, local directory or kernel log has been accessed.",
    recovery: "Keep source-only evidence separate until a trusted result intake exists.",
    expiresAt: "2026-10-31T12:10:00.000Z",
    evidence: [
      { id: "FX-SOURCE-03", title: "Synthetic session source declaration", scope: "Source-only fixture · not a completed proof", available: true },
      { id: "FX-KERNEL-03", title: "Completed kernel session receipt", scope: "Missing · completion and provenance unvalidated", available: false },
    ], blockers: ["No authenticated local Isabelle adapter", "No validated kernel result"],
  },
  {
    id: "FX-EXPIRED-04", title: "Review expired diagnostic request", source: "fixture", risk: "low",
    action: "Proposed read-only diagnostic of a fixture Hub.",
    target: "Fixture Hub / health summary", policy: "fixture-review-policy.v1",
    impact: "Rehearsal only. A stale request must not become an approval.",
    recovery: "Obtain a new request and review its current evidence.",
    expiresAt: "2026-10-31T11:59:00.000Z",
    evidence: [{ id: "FX-STALE-04", title: "Synthetic stale health summary", scope: "Fixture · expired request", available: true }],
    blockers: [],
  },
];

export function sandboxEnabled(dev: boolean, flag: string | undefined) {
  return dev && flag === "1";
}
export function canonicalRequest(request: Request): string {
  return JSON.stringify(request);
}
export async function digestRequest(request: Request): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalRequest(request)));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
export type Decision = {
  requestId: string; requestDigest: string; choice: Choice; reason: string;
  scenarioAt: string; reviewer: "fixture-reviewer-not-authenticated";
  source: "fixture"; authority: "none"; executionAuthorized: false;
};
export function approvalBlockers(request: Request, scenarioAt: string): string[] {
  const blockers = [...request.blockers];
  if (request.source !== "fixture") blockers.push("Only synthetic fixtures are supported");
  if (!Number.isFinite(Date.parse(scenarioAt)) || !Number.isFinite(Date.parse(request.expiresAt)) ||
      Date.parse(scenarioAt) >= Date.parse(request.expiresAt)) blockers.push("Request expired at the scenario clock");
  if (!request.evidence.length || request.evidence.some(item => !item.available)) blockers.push("Required evidence is missing");
  return blockers;
}
export function recordDecision(input: {
  request: Request; choice: Choice; reason: string; reviewedDigest: string;
  currentDigest: string; scenarioAt: string; decisions: readonly Decision[];
}): Decision {
  const { request, choice, reviewedDigest, currentDigest, scenarioAt, decisions } = input;
  if (request.source !== "fixture") throw Error("Only synthetic fixtures are supported");
  if (!["approve", "reject", "request-evidence"].includes(choice)) throw Error("Unsupported rehearsal decision");
  if (!/^[a-f0-9]{64}$/.test(reviewedDigest) || reviewedDigest !== currentDigest)
    throw Error("Request changed or its digest is unavailable; review it again");
  if (!Number.isFinite(Date.parse(scenarioAt))) throw Error("Invalid scenario clock");
  if (decisions.some(item => item.requestId === request.id)) throw Error("This request already has a rehearsal decision");
  const reason = input.reason.trim();
  if (reason.length < 10 || reason.length > 500) throw Error("Enter a rehearsal reason of 10–500 characters");
  if (choice === "approve" && approvalBlockers(request, scenarioAt).length)
    throw Error("Approval rehearsal blocked: evidence or freshness requirements are unmet");
  return {
    requestId: request.id, requestDigest: reviewedDigest, choice, reason, scenarioAt,
    reviewer: "fixture-reviewer-not-authenticated", source: "fixture",
    authority: "none", executionAuthorized: false,
  };
}
export function rehearsalReport(decisions: readonly Decision[], scenarioAt: string) {
  return {
    schema: "gp.lsoa.oversight-rehearsal.v1", source: "fixture", authority: "none",
    executionAuthorized: false, kernelChecked: false, nativeHardwareVerified: false,
    scenarioAt, clock: "synthetic-not-wall-clock",
    persistence: "memory-only-reset-on-reload", decisions,
  };
}
