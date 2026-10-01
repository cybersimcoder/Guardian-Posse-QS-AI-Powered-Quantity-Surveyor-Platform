import express from "express";
import http from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  query,
  getClerkUser,
  listLifecycle,
  verifyPlatformToken,
  verifyToken,
} = vi.hoisted(() => ({
  query: vi.fn(),
  getClerkUser: vi.fn(),
  listLifecycle: vi.fn(),
  verifyPlatformToken: vi.fn((_token: string): any => null),
  verifyToken: vi.fn((_token: string): any => null),
}));

vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("@clerk/express", () => ({
  clerkClient: { users: { getUser: getClerkUser } },
  getAuth: vi.fn((req: any) => ({ userId: req?.clerkUserId ?? null })),
}));
vi.mock("../middleware/security.js", () => ({ verifyPlatformToken, verifyToken }));
vi.mock("./pi-telemetry.js", () => ({
  requirePiTelemetryOwner: vi.fn((req: any, res: any, next: () => void) => {
    const owner = req.header("x-test-owner");
    if (!owner) {
      res.status(401).json({ error: "sign_in_required" });
      return;
    }
    req.piTelemetryOwnerId = owner;
    next();
  }),
}));
vi.mock("../services/pentestPiLifecycle.js", () => ({
  PI_LIFECYCLE_VERIFICATION_LIMIT: 100,
  listAndVerifyPiLifecycle: listLifecycle,
}));

import piComplianceIntelligenceRouter from "./pi-compliance-intelligence.js";

describe("GET /compliance-intelligence/pi-lifecycle/mine", () => {
  const app = express();
  app.use((req, _res, next) => {
    const clerkUserId = req.header("x-test-clerk-user");
    if (clerkUserId) (req as any).clerkUserId = clerkUserId;
    next();
  });
  app.use(piComplianceIntelligenceRouter);
  const server = http.createServer(app);
  let baseUrl = "";

  beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  beforeEach(() => {
    query.mockReset();
    getClerkUser.mockReset().mockResolvedValue({
      primaryEmailAddressId: "email-1",
      emailAddresses: [{
        id: "email-1",
        emailAddress: "alice@example.test",
        verification: { status: "verified" },
      }],
    });
    listLifecycle.mockReset().mockResolvedValue({
      events: [{
        sequence: "17",
        eventType: "result",
        campaignId: "campaign-a",
        policyHash: "policy-hash",
        requestHash: "request-hash",
        cmdId: "command-a",
        nodeId: "pi2-node-a",
        status: "done",
        reasonCode: "enrolled_device_signature_verified",
        resultHash: "result-hash",
        previousHash: "previous-hash",
        eventHash: "event-hash",
        createdAt: "2026-04-10T12:00:00.000Z",
      }],
      valid: true,
      verifiedThrough: "17",
      verificationScope: "complete_ledger",
      hasMore: false,
    });
    verifyPlatformToken.mockReset().mockReturnValue(null);
    verifyToken.mockReset().mockReturnValue(null);
  });

  function setupSources() {
    query.mockImplementation(async (sql: string, values?: unknown[]) => {
      if (sql.includes("FROM fpe_pi_commands")) {
        expect(values).toEqual(["alice@example.test", 100]);
        expect(sql).toContain("lower(p.owner_email)=lower($1)");
        expect(sql).toContain("n.project_scoped_at IS NOT NULL");
        expect(sql).toContain("n.project_scoped_by IS NOT NULL");
        return { rows: [{
          command_id: "command-pi1",
          project_id: 44,
          node_id: "pi1-node-a",
          sequence: 3,
          operation: "diagnostic.run",
          status: "accepted",
          requested_by: "alice@example.test",
          approval_reference: "GP-PI-APR-1",
          proposal_hash: null,
          command_hash: "a".repeat(64),
          issued_at: "2026-04-10T11:00:00.000Z",
          expires_at: "2026-04-10T12:00:00.000Z",
          delivered_at: "2026-04-10T11:01:00.000Z",
          acknowledged_at: "2026-04-10T11:02:00.000Z",
          result_hash: null,
          created_at: "2026-04-10T11:00:00.000Z",
          total_count: 1,
        }] };
      }
      if (sql.includes("FROM pi2_campaign_owner_bindings b")) {
        expect(values).toEqual(["clerk:alice", 20]);
        expect(sql).toContain("JOIN pentest_campaign_authorizations");
        return { rows: [{
          campaign_id: "campaign-a",
          campaign_name: "Owner campaign",
          allowed_hostnames: ["gpcybersecurity.com"],
          mode: "active",
          authorization_confirmed: true,
          authorization_actor: "alice@example.test",
          exclusions: ["excluded.example.test"],
          window_start: "2026-04-10T11:00:00.000Z",
          window_end: "2026-04-10T13:00:00.000Z",
          stop_conditions: ["stop on impact"],
          approved_techniques: ["passive-review"],
          status: "approved",
          stopped_reason: null,
          authorization_hash: "policy-hash",
          operator_approved: true,
          created_at: "2026-04-10T10:00:00.000Z",
          updated_at: "2026-04-10T10:30:00.000Z",
          total_count: 1,
        }] };
      }
      if (sql.includes("FROM pi2_signed_evidence_receipts e")) {
        expect(values).toEqual(["clerk:alice", 100]);
        expect(sql).toContain("b.owner_id=e.owner_id");
        return { rows: [{
          evidence_id: "evidence-a",
          node_id: "pi2-node-a",
          campaign_id: "campaign-a",
          evidence_type: "finding",
          filename: null,
          sha256: "b".repeat(64),
          size_bytes: 84,
          receipt_hash: "c".repeat(64),
          capture_id: null,
          metadata: {
            kind: "operator-observation",
            severity: "medium",
            summary: "Signed finding summary",
            details: "Not included in this projection",
            observedAt: "2026-04-10T11:55:00.000Z",
            evidenceSha256: null,
          },
          issued_at: "2026-04-10T11:55:00.000Z",
          created_at: "2026-04-10T11:56:00.000Z",
          total_count: 1,
        }] };
      }
      throw new Error(`unexpected projection query: ${sql}`);
    });
  }

  it("projects owner-bound Pi1/Pi2 evidence with canonical draft mappings and explicit review gaps", async () => {
    setupSources();
    const response = await fetch(`${baseUrl}/compliance-intelligence/pi-lifecycle/mine`, {
      headers: { "x-test-owner": "clerk:alice", "x-test-clerk-user": "alice" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json() as Record<string, any>;
    expect(body.contract).toBe("gp.compliance-intelligence.pi-lifecycle.v1");
    expect(body.scope).toMatchObject({ type: "signed_in_owner", aggregate: false });
    expect(body.catalogBinding).toMatchObject({
      framework: "CMMC-L2 / NIST-800-171",
      controlCount: 110,
      upstreamFreshness: "not_reverified_by_this_projection",
    });
    expect(body.events.map((event: any) => event.sourceClass)).toEqual([
      "pi1_governed_command",
      "pi2_command_lifecycle",
      "pi2_signed_passive_evidence",
    ]);
    expect(body.events[0]).toMatchObject({
      approvalReference: "GP-PI-APR-1",
      commandHash: "a".repeat(64),
      terminalEvidence: "accepted_nonterminal",
      storedHashShape: "valid_sha256_shape_not_cryptographically_reverified",
      candidateMappingIds: ["pi1-remote-command-authorization-v1"],
    });
    expect(body.events[1]).toMatchObject({
      eventHash: "event-hash",
      historicallySignatureVerifiedTerminalResult: true,
      signatureVerification: "verified_at_ingress_not_reverified_here",
      signatureReverifiedByProjection: false,
      verificationStrength: "ed25519_result_signature_verified_at_ingress_not_reverified_by_projection",
      candidateMappingIds: ["pi2-lifecycle-audit-records-v1"],
    });
    expect(body.events[2]).toMatchObject({
      receiptHash: "c".repeat(64),
      trust: "owner_bound_ed25519_signature_verified_at_ingress_not_reverified_here",
      executionEvidence: false,
      finding: { summary: "Signed finding summary" },
    });
    expect(JSON.stringify(body.events)).not.toContain("Not included in this projection");
    expect(body.controlMappings).toEqual(expect.arrayContaining([
      expect.objectContaining({
        mappingId: "pi1-remote-command-authorization-v1",
        status: "provisional_not_approved",
        coverageStatus: "observed_candidate_records",
        controls: expect.arrayContaining([
          expect.objectContaining({ framework: "CMMC-L2", controlId: "AC.L2-3.1.15", nistControlId: "3.1.15" }),
          expect.objectContaining({ framework: "NIST-800-171", controlId: "3.1.15" }),
        ]),
        humanReview: { required: true, status: "not_reviewed", reviewerId: null, reviewedAt: null, decision: null },
        satisfactionStatus: "not_assessed",
        certificationStatus: "not_claimed",
      }),
      expect.objectContaining({
        mappingId: "pi2-lifecycle-audit-records-v1",
        controls: expect.arrayContaining([
          expect.objectContaining({ controlId: "AU.L2-3.3.1", nistControlId: "3.3.1" }),
          expect.objectContaining({ controlId: "AU.L2-3.3.2", nistControlId: "3.3.2" }),
        ]),
      }),
      expect.objectContaining({
        mappingId: "spiderclaw-governed-action-gap-v1",
        coverageStatus: "source_gap_no_observed_records",
        observedRecords: 0,
      }),
    ]));
    expect(body.mappingStatus).toMatchObject({
      status: "provisional_not_approved",
      humanReviewRequired: true,
      approvedMappingCount: 0,
      satisfactionStatus: "not_assessed",
      certificationStatus: "not_claimed",
    });
    expect(body.gaps).toEqual(expect.arrayContaining([
      expect.objectContaining({
        sourceClass: "pi2_command_lifecycle",
        code: "terminal_signature_verification_historical_only",
      }),
      expect.objectContaining({
        sourceClass: "spiderclaw_governed_actions",
        code: "owner_binding_and_approval_receipt_unavailable",
      }),
    ]));
    expect(listLifecycle).toHaveBeenCalledWith("campaign-a", 100);
    expect(query).toHaveBeenCalledTimes(3);
  });

  it("isolates an unavailable optional passive-evidence source from core lifecycle evidence", async () => {
    setupSources();
    query.mockImplementation(async (sql: string, values?: unknown[]) => {
      if (sql.includes("FROM fpe_pi_commands")) {
        return { rows: [{
          command_id: "command-pi1",
          project_id: 44,
          node_id: "pi1-node-a",
          sequence: 3,
          operation: "diagnostic.run",
          status: "pending",
          requested_by: "alice@example.test",
          approval_reference: "GP-PI-APR-1",
          proposal_hash: null,
          command_hash: "a".repeat(64),
          issued_at: "2026-04-10T11:00:00.000Z",
          expires_at: "2026-04-10T12:00:00.000Z",
          delivered_at: null,
          acknowledged_at: null,
          result_hash: null,
          created_at: "2026-04-10T11:00:00.000Z",
          total_count: 1,
        }] };
      }
      if (sql.includes("FROM pi2_campaign_owner_bindings b")) {
        return { rows: [{
          campaign_id: "campaign-a",
          campaign_name: "Owner campaign",
          allowed_hostnames: ["gpcybersecurity.com"],
          mode: "active",
          authorization_confirmed: true,
          authorization_actor: "alice@example.test",
          exclusions: [],
          window_start: null,
          window_end: null,
          stop_conditions: [],
          approved_techniques: [],
          status: "approved",
          stopped_reason: null,
          authorization_hash: "policy-hash",
          operator_approved: true,
          created_at: "2026-04-10T10:00:00.000Z",
          updated_at: "2026-04-10T10:30:00.000Z",
          total_count: 1,
        }] };
      }
      if (sql.includes("FROM pi2_signed_evidence_receipts e")) throw new Error("source offline");
      throw new Error(`unexpected projection query: ${sql} ${String(values)}`);
    });

    const response = await fetch(`${baseUrl}/compliance-intelligence/pi-lifecycle/mine`, {
      headers: { "x-test-owner": "clerk:alice", "x-test-clerk-user": "alice" },
    });
    expect(response.status).toBe(200);
    const body = await response.json() as Record<string, any>;
    expect(body.events.some((event: any) => event.sourceClass === "pi2_command_lifecycle")).toBe(true);
    expect(body.sources.find((source: any) => source.sourceClass === "pi2_signed_passive_evidence").status).toBe("unavailable");
    expect(body.gaps).toEqual(expect.arrayContaining([
      expect.objectContaining({
        sourceClass: "pi2_signed_passive_evidence",
        code: "source_unavailable",
      }),
      expect.objectContaining({
        sourceClass: "pi1_governed_command",
        code: "terminal_acknowledgement_not_observed",
      }),
    ]));
  });

  it("rejects deployment-wide owner identities and invalid limits before reading evidence", async () => {
    const aggregate = await fetch(`${baseUrl}/compliance-intelligence/pi-lifecycle/mine`, {
      headers: { "x-test-owner": "deployment:shared" },
    });
    expect(aggregate.status).toBe(403);
    expect(query).not.toHaveBeenCalled();

    const invalidLimit = await fetch(`${baseUrl}/compliance-intelligence/pi-lifecycle/mine?limit=101`, {
      headers: { "x-test-owner": "clerk:alice", "x-test-clerk-user": "alice" },
    });
    expect(invalidLimit.status).toBe(400);
    expect(query).not.toHaveBeenCalled();
  });
});