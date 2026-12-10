import { randomUUID } from "node:crypto";
import { describe, it, expect, vi } from "vitest";
import { applyBoundaryCommand, boundaryCommand, boundaryView, emptyBoundary, type BoundaryState } from "./jacobCmmcBoundary.js";

const at = "2026-12-02T12:00:00.000Z";
function command(state: BoundaryState, body: Record<string, unknown>) {
  return boundaryCommand.parse({ requestId: randomUUID(), revision: state.revision, classification: "synthetic", destination: "project-store", ...body });
}
function configured(classification = "synthetic", sources = ["synthetic-boundary"]) {
  const state = emptyBoundary();
  return applyBoundaryCommand(state, command(state, { operation: "configure", scope: "desktop-readiness", sources, classification, approved: true }), at).state;
}
describe("Jacob bounded non-CUI command boundary", () => {
  it.each(["CUI", "cui", "sensitive", "unknown", "unclassified", undefined])("denies classification %s before effects", classification => {
    expect(() => command(emptyBoundary(), { operation: "collect", source: "synthetic-boundary", classification })).toThrow();
  });
  it.each(["content", "filename", "digest", "url", "prompt", "telemetry", "ownerEmail", "recipient", "posture", "projectId"])("rejects arbitrary %s metadata", field => {
    expect(() => command(configured(), { operation: "collect", source: "synthetic-boundary", [field]: "must-not-leave-browser" })).toThrow();
  });
  it("requires explicit approval and prevents synthetic approval from collecting live sources", () => {
    expect(() => applyBoundaryCommand(emptyBoundary(), command(emptyBoundary(), { operation: "collect", source: "synthetic-boundary" }), at)).toThrow("scope_and_classification");
    expect(() => configured("synthetic", ["api-runtime-posture"])).toThrow("synthetic_scope");
    expect(() => command(emptyBoundary(), { operation: "configure", scope: "desktop-readiness", sources: ["synthetic-boundary"], approved: false })).toThrow();
  });
  it("denies wrong destinations and unapproved sources", () => {
    const s = configured();
    expect(() => applyBoundaryCommand(s, command(s, { operation: "collect", source: "synthetic-boundary", destination: "approved-download" }), at)).toThrow("destination_not_approved");
    expect(() => applyBoundaryCommand(s, command(s, { operation: "collect", source: "installed-hub" }), at)).toThrow("source_not_approved");
  });
  it("retains an honestly blocked unavailable local reader; never uses a cloud fallback", () => {
    const network = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network forbidden"));
    const s = configured("approved-non-cui", ["installed-hub", "pentesting-pi"]);
    for (const source of ["installed-hub", "pentesting-pi"]) {
      const out = applyBoundaryCommand(s, command(s, { operation: "collect", source, classification: "approved-non-cui" }), at).state;
      expect(out.collections[0]).toMatchObject({ state: "blocked", observation: null, reason: "approved-local-reader-unavailable" });
      expect(() => applyBoundaryCommand(out, command(out, { operation: "review", id: out.collections[0].id, classification: "approved-non-cui", decision: "reviewed", rationale: "checked-source-and-scope" }), at)).toThrow("blocked_collection");
    }
    expect(network).not.toHaveBeenCalled();
    network.mockRestore();
  });
  it("keeps host observations separate from installed desktop claims and never admits CUI", () => {
    const s = configured("approved-non-cui", ["api-runtime-posture"]);
    const out = applyBoundaryCommand(s, command(s, { operation: "collect", source: "api-runtime-posture", classification: "approved-non-cui" }), at).state;
    expect(out.collections[0]).toMatchObject({ state: "collected", reason: "api-host-only-not-installed-desktop",
      observation: { validatedCrypto: false, directMtls: "not-verified", organizationApproval: "not-established" } });
    expect(boundaryView(out, 1).cuiTransfer.allowed).toBe(false);
  });
  it("saves proposals without claiming observed or enforced networking, and checks asset references", () => {
    let s = configured();
    s = applyBoundaryCommand(s, command(s, { operation: "asset", kind: "firewall", zone: "management", interface: "unknown" }), at).state;
    expect(s.assets[0]).toMatchObject({ provenance: "operator-proposed", interface: "unknown" });
    expect(() => applyBoundaryCommand(s, command(s, { operation: "flow", from: s.assets[0].id, to: randomUUID(), protocol: "direct-mtls", purpose: "non-cui-evidence", allowed: true }), at)).toThrow("flow_assets_not_in_workspace");
  });
  it("prevents duplicates, stale changes and request-ID mutation", () => {
    const s = configured(), c = command(s, { operation: "collect", source: "synthetic-boundary" });
    const first = applyBoundaryCommand(s, c, at);
    expect(applyBoundaryCommand(first.state, c, at).state.collections).toHaveLength(1);
    expect(() => applyBoundaryCommand(first.state, { ...c, requestId: randomUUID() }, at)).toThrow("workspace_changed");
    expect(() => applyBoundaryCommand(first.state, { ...c, source: "installed-hub" }, at)).toThrow("request_id_reused");
  });
  it("requires review and fresh exact-scope approval for a separate minimal projection export", () => {
    let s = configured();
    s = applyBoundaryCommand(s, command(s, { operation: "collect", source: "synthetic-boundary" }), at).state;
    const id = s.collections[0].id;
    const exportCmd = () => command(s, { operation: "export", id, approveProjection: true, destination: "approved-download" });
    expect(() => applyBoundaryCommand(s, exportCmd(), at)).toThrow("reviewed_collected");
    s = applyBoundaryCommand(s, command(s, { operation: "review", id, decision: "reviewed", rationale: "checked-source-and-scope" }), at).state;
    const out = applyBoundaryCommand(s, exportCmd(), at);
    expect(out.projection).toMatchObject({ cuiAuthorized: false, assessmentDetermination: false });
    expect(JSON.stringify(out.projection)).not.toContain(id);
    expect(() => applyBoundaryCommand(s, exportCmd(), "2026-12-02T12:16:00.000Z")).toThrow("observation_stale");
    s = applyBoundaryCommand(s, command(s, { operation: "configure", scope: "network-boundary-review", sources: ["synthetic-boundary"], approved: true }), at).state;
    expect(() => applyBoundaryCommand(s, exportCmd(), at)).toThrow("scope_changed");
  });
  it("does not mutate retained evidence when a collector is interrupted", () => {
    const s = configured("approved-non-cui", ["api-runtime-posture"]);
    const before = JSON.stringify(s);
    expect(() => applyBoundaryCommand(s, command(s, { operation: "collect", source: "api-runtime-posture", classification: "approved-non-cui" }), at, () => { throw new Error("reader interrupted"); })).toThrow("interrupted");
    expect(JSON.stringify(s)).toBe(before);
  });
});
