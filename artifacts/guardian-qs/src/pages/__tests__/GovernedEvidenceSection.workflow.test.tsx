import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { GovernedEvidenceSection } from "@/components/sovereign-hub/GovernedEvidenceSection";
import { evidenceSession } from "@/lib/hubAgentEvidenceClient";
import { learningRequest } from "@/lib/governedLearningClient";
import { EventsPanel } from "../SovereignHubPage";

vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server", getStoredToken: () => localStorage.getItem("hosted_token") }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
let candidate: any, packs: any[], requests: Array<{ url: string; options: RequestInit }>, failCandidates: boolean;
beforeEach(() => {
  localStorage.clear(); localStorage.setItem("platform_token", "test-only-local-token");
  candidate = { candidateId: "glc_a", ownerScope: "platform:test", sourceId: "test-reference",
    sourceClass: "curated-reference", sourceType: "regulation_pack_manifest",
    disposition: "awaiting-review", evidenceStatus: "curated-reference", sourceDigest: "e".repeat(64),
    evidenceRefs: ["retained-reference-hash"], dataHash: null, configHash: null, modelHash: null, reviewRecord: null };
  packs = []; requests = []; failCandidates = false;
  vi.stubGlobal("fetch", vi.fn(async (url: string, options: RequestInit) => {
    requests.push({ url, options });
    if (url.endsWith("/candidates") && failCandidates) return new Response(JSON.stringify({ error: "platform_auth_required" }), { status: 401 });
    if (url.endsWith("/review")) {
      const body = JSON.parse(options.body as string);
      candidate = { ...candidate, disposition: body.disposition, reviewRecord: { reason: body.reason } };
      return new Response(JSON.stringify({ candidate }));
    }
    if (url.endsWith("/posture-packs") && options.method === "POST") {
      const body = JSON.parse(options.body as string);
      packs = [{ packId: "glp_a", candidateId: body.candidateId, targetId: body.targetId,
        targetFingerprint: "a".repeat(64), receiptState: "STAGED", readiness: "NOT_OBSERVED",
        currentCandidateDisposition: candidate.disposition, canonicalStagedBytesHash: "b".repeat(64),
        integrity: "checksum-verified", sourceDigest: candidate.sourceDigest, linkedPreparationId: null }];
      return new Response(JSON.stringify({ pack: packs[0], created: true }));
    }
    const result = url.endsWith("/candidates") ? { candidates: [candidate], sources: [{ source: "legal-verify", state: "unavailable" }] }
      : url.endsWith("/targets") ? { targets: [{ id: "target-a", name: "Explicit target", fingerprint: "a".repeat(64), status: "ACTIVE" }],
        permissions: { canReview: true, canStage: true }, state: "available" }
      : url.endsWith("/posture-packs") ? { packs }
      : url.endsWith("/compression-trials") ? { trials: [] }
      : { state: "unavailable" };
    return new Response(JSON.stringify(result));
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function mount() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <GovernedEvidenceSection session={evidenceSession(true)} />
  </QueryClientProvider>);
}
describe("Hub evidence review and pack controls", () => {
  it("keeps source and trial errors visible even when their record lists are empty", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.endsWith("/compression-trials")) return new Response(JSON.stringify({ error: "Trial storage unavailable" }), { status: 503 });
      const result = url.endsWith("/candidates") ? { candidates: [], sources: [{ source: "legal-verify", state: "unavailable" }] }
        : url.endsWith("/targets") ? { targets: [], permissions: { canReview: false, canStage: false }, state: "available" }
        : url.endsWith("/posture-packs") ? { packs: [] } : { state: "unavailable" };
      return new Response(JSON.stringify(result));
    }));
    mount();
    await screen.findByText(/legal-verify: unavailable/);
    await screen.findByText(/compression trials unavailable:/);
    expect(screen.queryByText("NO CANDIDATES OBSERVED FOR THIS OWNER")).toBeNull();
    expect(screen.queryByText("NO PACKS STAGED")).toBeNull();
  });
  it("shows candidate authentication failure instead of a false empty state", async () => {
    failCandidates = true; mount();
    await screen.findByText(/candidates unavailable: Authentication failed/);
    expect(screen.queryByText("NO CANDIDATES OBSERVED FOR THIS OWNER")).toBeNull();
  });
  it("requires explicit review confirmation and target choice, then refreshes the staged result", async () => {
    mount(); await screen.findByText("test-reference");
    fireEvent.click(await screen.findByRole("button", { name: /Approve for preparation/ }));
    expect(requests.some(r => r.url.endsWith("/review"))).toBe(false);
    fireEvent.change(screen.getByLabelText("Review reason for glc_a"), { target: { value: "Review of metadata only" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm preparation approval" }));
    await screen.findByText("approved-for-preparation");
    expect((screen.getByTestId("button-stage-glc_a") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Target for glc_a"), { target: { value: "target-a" } });
    fireEvent.click(screen.getByTestId("button-stage-glc_a"));
    await screen.findByTestId("text-packid-glp_a");
    expect(screen.getByText(/Checksum: checksum-verified/)).toBeTruthy();
    const review = requests.find(r => r.url.endsWith("/review"))!;
    expect(JSON.parse(review.options.body as string)).toMatchObject({ reason: "Review of metadata only", expectedDisposition: "awaiting-review" });
    expect(requests.every(r => r.options.credentials === "omit")).toBe(true);
    expect(requests.every(r => r.url.includes("/platform/hub-governor/learning/"))).toBe(true);
    expect(screen.getByText(/legal-verify: unavailable/)).toBeTruthy();
    cleanup(); mount();
    await screen.findByTestId("text-packid-glp_a");
  });
  it("isolates session changes before sending a mutation", async () => {
    const oldSession = evidenceSession(true);
    localStorage.setItem("platform_token", "another-test-only-token");
    await expect(learningRequest(oldSession, "/posture-packs", { candidateId: "glc_a", targetId: "target-a" })).rejects.toThrow("Session changed");
    expect(requests).toHaveLength(0);
  });
  it("allows hosted cookie auth without inventing a bearer and keys cookie subjects separately", async () => {
    localStorage.clear();
    const first = evidenceSession(false, "test-subject-a");
    await learningRequest(first, "/candidates");
    expect(requests[0].options.credentials).toBe("same-origin");
    expect(requests[0].options.headers).not.toHaveProperty("Authorization");
    const second = evidenceSession(false, "test-subject-b");
    expect(second.key).not.toBe(first.key);
    await expect(learningRequest(first, "/posture-packs", { candidateId: "glc_a", targetId: "target-a" })).rejects.toThrow("Session changed");
  });
  it("filters ledger events and exposes exact references with their bounded receipt kind", () => {
    render(<EventsPanel events={[
      { eventId: "one", eventType: "governed_learning_candidate_review", receipt: "gl-event:checksum", hash: "c".repeat(64),
        source: "tenant-scoped audit logs", time: "2026-10-06T00:00:00Z", receiptKind: "checksum-bound-workflow-record", details: { action: "candidate_review" } },
      { eventId: "two", eventType: "hivemind_bounded_check", receipt: "gpgv-local:keyed", hash: null, source: "audit", time: null },
    ]} />);
    fireEvent.change(screen.getByLabelText("Filter event ledger"), { target: { value: "candidate_review" } });
    expect(screen.getByText("1 matching events")).toBeTruthy();
    expect(screen.queryByText(/hivemind_bounded_check ·/)).toBeNull();
    expect(screen.getByText("Kind: checksum-bound-workflow-record")).toBeTruthy();
    expect(screen.getByText(`Hash: ${"c".repeat(64)}`)).toBeTruthy();
  });
});
