import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto, createHash } from "node:crypto";
import { parseLocalProjects, registerLocalGovernorProject } from "./local-governor-client";
import { canonicalGovernance, parseGovernanceEvidence, verifyGovernanceChain } from "./hub-governance-telemetry";
const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const requestId = "10000000-0000-4000-8000-000000000001";
const project = { id: 9, name: "Local", createdAt: "2026-10-04T12:00:00.000Z" };
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
function evidence() {
  const preimage = { projectId: 9, sequence: 1, eventType: "local.project.create", outcome: "recorded",
    proposalId: null, agentId: null, toolId: null, action: null, policyDigest: null, policyVersion: null,
    actor: `platform:${owner}`, payloadHash: "a".repeat(64),
    detail: { identityDomain: "platform", ownerUserId: owner }, predecessorHash: "0".repeat(64),
    createdAt: project.createdAt };
  const receiptHash = createHash("sha256").update(canonicalGovernance(preimage)).digest("hex");
  return { exportFormat: "guardian-local-governor-v1", identityDomain: "platform", ownerUserId: owner,
    projectId: 9, proposals: [], approvals: [], receipts: [{ ...preimage, receiptHash, id: 1 }],
    chainHead: receiptHash, disclaimer: "Registration only; not enforcement." };
}
describe("local Governor client custody", () => {
  beforeEach(() => vi.stubGlobal("crypto", webcrypto));
  afterEach(() => vi.unstubAllGlobals());
  it("accepts only the current owner and explicit local list namespace", () => {
    expect(parseLocalProjects({ identityDomain: "platform", ownerUserId: owner, projects: [project] }, owner)).toEqual([project]);
    expect(() => parseLocalProjects({ identityDomain: "platform", ownerUserId: other, projects: [project] }, owner)).toThrow(/another account/);
    expect(() => parseLocalProjects([{ id: 9, name: "Clerk project" }], owner)).toThrow();
    expect(() => parseLocalProjects({ identityDomain: "platform", ownerUserId: owner, projects: [project], truncated: true }, owner)).toThrow(/bounded view/);
  });
  it("binds local receipt identity and timestamp without interpreting it as a Clerk or execution receipt", async () => {
    expect((await verifyGovernanceChain(parseGovernanceEvidence(evidence(), 9, owner))).status).toBe("consistent");
    expect(() => parseGovernanceEvidence(evidence(), 9, other)).toThrow(/namespace mismatch/);
    expect(() => parseGovernanceEvidence(evidence(), 9)).toThrow(/different identity domain/);
    const changed = evidence(); changed.receipts[0].createdAt = "2026-10-05T12:00:00.000Z";
    expect((await verifyGovernanceChain(parseGovernanceEvidence(changed, 9, owner))).status).toBe("invalid");
    const claimed = evidence(); claimed.receipts[0].outcome = "executed";
    expect(() => parseGovernanceEvidence(claimed, 9, owner)).toThrow(/namespace mismatch/);
  });
  it("registers with bearer only, exact idempotency inputs and server-owned identity fields absent", async () => {
    const fetcher = vi.fn(async () => json({ identityDomain: "platform", ownerUserId: owner, project, replayed: false }, 201));
    vi.stubGlobal("fetch", fetcher);
    expect(await registerLocalGovernorProject("", owner, async () => "fixture-token", "Local", requestId)).toEqual(project);
    const [url, options] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/platform/hub-governor/projects"); expect(options.credentials).toBe("omit");
    expect(JSON.parse(options.body as string)).toEqual({ name: "Local", requestId });
    expect((options.headers as Record<string, string>).Authorization).toBe("Bearer fixture-token");
  });
  it("does not fall back to cookies and rejects foreign successful responses", async () => {
    const fetcher = vi.fn(async () => json({ identityDomain: "platform", ownerUserId: other, project, replayed: false }));
    vi.stubGlobal("fetch", fetcher);
    await expect(registerLocalGovernorProject("", owner, async () => null, "Local", requestId)).rejects.toThrow(/session required/);
    expect(fetcher).not.toHaveBeenCalled();
    await expect(registerLocalGovernorProject("", owner, async () => "fixture", "Local", requestId)).rejects.toThrow(/another account/);
  });
  it("surfaces role denial and rejects oversized bodies", async () => {
    vi.stubGlobal("fetch", async () => json({ error: "denied" }, 403));
    await expect(registerLocalGovernorProject("", owner, async () => "fixture", "Local", requestId)).rejects.toThrow(/role cannot/);
    vi.stubGlobal("fetch", async () => json({ oversized: "x".repeat(70000) }));
    await expect(registerLocalGovernorProject("", owner, async () => "fixture", "Local", requestId)).rejects.toThrow(/too large/);
  });
});