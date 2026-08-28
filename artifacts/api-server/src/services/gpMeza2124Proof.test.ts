import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  runMeza2124Proof,
} from "./gpMeza2124Proof.js";
import {
  digest,
  MEZA_FILING_INPUTS,
  mezaCandidateBindingDigest,
} from "./gpMeza2124Shared.js";
import {
  Meza21PathProvenanceGate,
  type Meza21PathRequest,
} from "./gpMeza21PathProvenance.js";
import {
  Meza22EgressSelector,
  type Meza22Request,
} from "./gpMeza22EgressSelector.js";
import {
  Meza24TrustBudgetChain,
  type Meza24Grant,
  type Meza24TransferRequest,
} from "./gpMeza24TrustHandoff.js";

const now = 1_704_067_200_000;
const clock = () => now;

function pathRequest(pathId = "path-test"): Meza21PathRequest {
  return {
    pathId,
    scope: "scope-a",
    declaredPath: ["a", "b"],
    observedPath: ["a", "b"],
    nodes: [
      { nodeId: "a", interfaceId: "if-a", scope: "scope-a" },
      { nodeId: "b", interfaceId: "if-b", scope: "scope-a" },
    ],
    policyEdges: [
      { edgeId: "ab", fromNodeId: "a", toNodeId: "b", policyId: "p-ab", allowed: true },
    ],
    observationWindow: { startMs: now - 10, endMs: now + 10 },
    observedAtMs: now,
    observationComplete: true,
    predecessorDigest: digest("predecessor"),
    candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-21"),
  };
}

function grant(grantId = "grant-test"): Meza24Grant {
  return {
    grantId,
    scope: ["READ", "SEAL"],
    budget: 10,
    expiresAtMs: now + 1_000,
    predecessorDigest: digest(`origin:${grantId}`),
    revoked: false,
    parentReceiptHash: null,
    parentGrantId: null,
    consumed: false,
    candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-24"),
  };
}

function transfer(
  source: Meza24Grant,
  overrides: Partial<Meza24TransferRequest> = {},
): Meza24TransferRequest {
  return {
    transferId: `transfer:${source.grantId}`,
    grantId: source.grantId,
    relayId: "relay-test",
    requestedScope: ["READ"],
    requestedSpend: source.budget,
    nowMs: now,
    predecessorDigest: source.predecessorDigest,
    parentReceiptHash: source.parentReceiptHash,
    relayReady: true,
    candidateBindingDigest: source.candidateBindingDigest,
    ...overrides,
  };
}

describe("GP-MEZA-21 through GP-MEZA-24 deterministic proof", () => {
  it("covers all decisions and reproduces the same hash-bound record", () => {
    const first = runMeza2124Proof();
    const second = runMeza2124Proof();
    expect(first).toEqual(second);
    expect(Object.values(first.invariants).every(Boolean)).toBe(true);
    const { recordHash, ...body } = first;
    expect(recordHash).toBe(digest(body));
    expect(first.targetExecution).toBe(false);
    expect(first.stateDurability).toBe("process-lifetime-bounded");
    expect(first.legalConclusion).toBe(false);
    expect(first.complianceCertification).toBe(false);
  });

  it("binds every candidate to the current immutable disclosure bytes", () => {
    for (const filing of Object.values(MEZA_FILING_INPUTS)) {
      const bytes = readFileSync(resolve(process.cwd(), "../..", filing.sourcePath));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(filing.sourceSha256);
    }
  });

  it("preserves declared and observed paths separately with transition reasons", () => {
    const gate = new Meza21PathProvenanceGate(clock);
    const result = gate.evaluate({
      ...pathRequest(),
      observedPath: ["a", "c"],
      nodes: [
        ...pathRequest().nodes,
        { nodeId: "c", interfaceId: "if-c", scope: "scope-a" },
      ],
      policyEdges: [
        ...pathRequest().policyEdges,
        { edgeId: "ac", fromNodeId: "a", toNodeId: "c", policyId: "p-ac", allowed: true },
      ],
    });
    expect(result.decision).toBe("DEGRADED");
    expect(result.receipt.graph.declaredPath).toEqual(["a", "b"]);
    expect(result.receipt.graph.observedPath).toEqual(["a", "c"]);
    expect(result.receipt.graph.transitions[0].reason).toBe("DECLARED_OBSERVED_MISMATCH");
    expect(result.handoff).toBeNull();
  });

  it("denies nodes outside the scoped graph", () => {
    const gate = new Meza21PathProvenanceGate(clock);
    const result = gate.evaluate({
      ...pathRequest(),
      nodes: pathRequest().nodes.map((node) =>
        node.nodeId === "b" ? { ...node, scope: "scope-other" } : node,
      ),
    });
    expect(result.decision).toBe("DENIED");
    expect(result.receipt.reason).toBe("PATH_NODE_OUT_OF_SCOPE");
  });

  it("expires observations before the window and rejects inverted windows", () => {
    const gate = new Meza21PathProvenanceGate(clock);
    expect(gate.evaluate({
      ...pathRequest("too-early"),
      observedAtMs: now - 20,
    }).decision).toBe("EXPIRED");
    expect(gate.evaluate({
      ...pathRequest("inverted"),
      observationWindow: { startMs: now + 10, endMs: now - 10 },
    }).decision).toBe("EXPIRED");
  });

  it("records every rejected egress alternative and never broadens authorization", () => {
    const pathGate = new Meza21PathProvenanceGate(clock);
    const path = pathGate.evaluate(pathRequest());
    const selector = new Meza22EgressSelector(
      (handoff) => pathGate.verifyHandoff(handoff),
    );
    const request: Meza22Request = {
      requestId: "egress-test",
      destination: "dest-a",
      dataClass: "CUI",
      trustContext: "HIGH",
      maxCost: 10,
      allowedDestinations: ["dest-a"],
      candidates: [
        {
          routeId: "preferred",
          destination: "dest-a",
          dataClass: "CUI",
          trustContext: "HIGH",
          cost: 10,
          authorized: true,
          available: false,
        },
        {
          routeId: "broader",
          destination: "dest-a",
          dataClass: "PUBLIC",
          trustContext: "LOW",
          cost: 1,
          authorized: true,
          available: true,
        },
      ],
      predecessorDigest: path.receipt.receiptHash,
      pathHandoff: path.handoff,
      requestedAtMs: now,
      validUntilMs: now + 1_000,
      candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-22"),
    };
    const result = selector.select(request);
    expect(result.decision).toBe("DENIED");
    expect(result.selectedRoute).toBeNull();
    expect(result.receipt.rejectedAlternatives).toEqual([
      { routeId: "preferred", reasons: ["UNAVAILABLE"] },
      {
        routeId: "broader",
        reasons: ["DATA_CLASS_MISMATCH", "TRUST_CONTEXT_MISMATCH"],
      },
    ]);
  });

  it("treats MEZA-21 context as provenance, not route authority", () => {
    const pathGate = new Meza21PathProvenanceGate(clock);
    const path = pathGate.evaluate(pathRequest());
    const selector = new Meza22EgressSelector(
      (handoff) => pathGate.verifyHandoff(handoff),
    );
    const result = selector.select({
      requestId: "no-authority",
      destination: "dest-a",
      dataClass: "CUI",
      trustContext: "HIGH",
      maxCost: 10,
      allowedDestinations: ["dest-a"],
      candidates: [{
        routeId: "route-a",
        destination: "dest-a",
        dataClass: "CUI",
        trustContext: "HIGH",
        cost: 1,
        authorized: false,
        available: true,
      }],
      predecessorDigest: path.receipt.receiptHash,
      pathHandoff: path.handoff,
      requestedAtMs: now,
      validUntilMs: now + 1_000,
      candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-22"),
    });
    expect(result.decision).toBe("DENIED");
    expect(result.receipt.reason).toBe("NO_ELIGIBLE_ROUTE");
  });

  it("never returns an actionable route with an expired decision", () => {
    const pathGate = new Meza21PathProvenanceGate(clock);
    const path = pathGate.evaluate(pathRequest("expired-egress-path"));
    const selector = new Meza22EgressSelector(
      (handoff) => pathGate.verifyHandoff(handoff),
    );
    const result = selector.select({
      requestId: "expired-egress",
      destination: "dest-a",
      dataClass: "CUI",
      trustContext: "HIGH",
      maxCost: 10,
      allowedDestinations: ["dest-a"],
      candidates: [{
        routeId: "otherwise-eligible",
        destination: "dest-a",
        dataClass: "CUI",
        trustContext: "HIGH",
        cost: 1,
        authorized: true,
        available: true,
      }],
      predecessorDigest: path.receipt.receiptHash,
      pathHandoff: path.handoff!,
      requestedAtMs: now,
      validUntilMs: now,
      candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-22"),
    });
    expect(result.decision).toBe("EXPIRED");
    expect(result.selectedRoute).toBeNull();
    expect(result.receipt.selectedRouteId).toBeNull();
  });
});

describe("GP-MEZA-24 trust-budget state machine", () => {
  it("cannot reset a consumed or revoked grant by reissuing its identifier", () => {
    const chain = new Meza24TrustBudgetChain(clock);
    const source = grant("collision-safe");
    chain.issue(source);
    const first = chain.transfer(transfer(source));
    expect(first.decision).toBe("ACCEPTED");
    expect(() => chain.issue(source)).toThrow("already exists");

    const revoked = grant("revoked-collision");
    chain.issue(revoked);
    chain.revoke(revoked.grantId);
    expect(() => chain.issue(revoked)).toThrow("already exists");
    expect(chain.transfer(transfer(revoked)).receipt.reason).toBe("GRANT_REVOKED");
  });

  it("keeps retired identifiers unavailable after payload eviction", () => {
    const chain = new Meza24TrustBudgetChain(clock, 8, 1, 8);
    const retired = grant("retired-id");
    chain.issue(retired);
    const replacement = grant("replacement-id");
    chain.issue(replacement);
    expect(chain.getChain(retired.grantId)).toBeNull();
    expect(() => chain.issue(retired)).toThrow("already exists");
  });

  it("rejects child identifier collisions before consuming the source", () => {
    const chain = new Meza24TrustBudgetChain(clock);
    const source = grant("parent");
    chain.issue(source);
    const request = transfer(source, { transferId: "child" });
    chain.issue(grant(`${source.grantId}:${request.transferId}`));
    const result = chain.transfer(request);
    expect(result.decision).toBe("DENIED");
    expect(result.receipt.reason).toBe("CHILD_GRANT_ID_COLLISION");
    expect(chain.getChain(source.grantId)?.grant.consumed).toBe(false);
  });
  it("permits only one transfer to consume a predecessor", async () => {
    const chain = new Meza24TrustBudgetChain(clock);
    const source = grant("atomic");
    chain.issue(source);
    const results = await Promise.all(
      [1, 2, 3].map((ordinal) =>
        Promise.resolve().then(() =>
          chain.transfer(transfer(source, { transferId: `atomic-${ordinal}` })),
        ),
      ),
    );
    expect(results.filter((result) => result.decision === "ACCEPTED")).toHaveLength(1);
    expect(results.filter((result) => result.decision === "DENIED")).toHaveLength(2);
  });

  it("returns unused authority without expanding child scope", () => {
    const chain = new Meza24TrustBudgetChain(clock);
    const source = grant("remainder");
    chain.issue(source);
    const first = chain.transfer(transfer(source, {
      requestedScope: ["READ"],
      requestedSpend: 4,
    }));
    expect(first.decision).toBe("DEGRADED");
    expect(first.receipt.returnedBudget).toBe(6);
    expect(first.remainingGrant?.scope).toEqual(["READ"]);
    const child = first.remainingGrant!;
    const expanded = chain.transfer(transfer(child, {
      transferId: "expanded-child",
      requestedScope: ["SEAL"],
      requestedSpend: 1,
    }));
    expect(expanded.decision).toBe("DENIED");
    expect(expanded.receipt.reason).toBe("REQUESTED_SCOPE_OUT_OF_REMAINDER");
  });

  it("fails closed on revocation and requires a receipt to close", () => {
    const revokedChain = new Meza24TrustBudgetChain(clock);
    const revoked = grant("revoked");
    revokedChain.issue(revoked);
    revokedChain.revoke(revoked.grantId);
    expect(revokedChain.transfer(transfer(revoked)).receipt.reason).toBe("GRANT_REVOKED");

    const chain = new Meza24TrustBudgetChain(clock);
    const source = grant("closure");
    chain.issue(source);
    const result = chain.transfer(transfer(source));
    expect(chain.close(source.grantId, null)).toBe("UNRESOLVED");
    expect(chain.close(source.grantId, result.receipt.receiptHash)).toBe("ACCEPTED");
    expect(chain.getChain(source.grantId)?.closed).toBe(true);
    expect(chain.transfer(transfer(source, { transferId: "after-close" })).receipt.reason)
      .toBe("GRANT_CLOSED");
    expect(chain.revoke(source.grantId)).toBe(false);
  });

  it("cannot close a chain with a denied or deferred receipt", () => {
    const deferredChain = new Meza24TrustBudgetChain(clock);
    const deferred = grant("deferred-close");
    deferredChain.issue(deferred);
    const deferredResult = deferredChain.transfer(
      transfer(deferred, { relayReady: false }),
    );
    expect(deferredChain.close(deferred.grantId, deferredResult.receipt.receiptHash))
      .toBe("DENIED");

    const deniedChain = new Meza24TrustBudgetChain(clock);
    const denied = grant("denied-close");
    deniedChain.issue(denied);
    const deniedResult = deniedChain.transfer(
      transfer(denied, { requestedScope: ["ADMIN"] }),
    );
    expect(deniedChain.close(denied.grantId, deniedResult.receipt.receiptHash))
      .toBe("DENIED");
  });

  it("bounds receipts and invalidates unavailable parent evidence", () => {
    const chain = new Meza24TrustBudgetChain(clock, 2, 10, 10);
    const source = grant("bounded-parent");
    chain.issue(source);
    const first = chain.transfer(transfer(source, { requestedSpend: 4 }));
    const child = first.remainingGrant!;
    chain.transfer(transfer(grant("missing-1"), { transferId: "missing-1" }));
    chain.transfer(transfer(grant("missing-2"), { transferId: "missing-2" }));
    expect(chain.getReceipts()).toHaveLength(2);
    const childResult = chain.transfer(transfer(child, {
      transferId: "child-after-eviction",
      requestedSpend: 1,
    }));
    expect(childResult.decision).toBe("UNRESOLVED");
    expect(childResult.receipt.reason).toBe("PARENT_RECEIPT_UNAVAILABLE");
  });
});