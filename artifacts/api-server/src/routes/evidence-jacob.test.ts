import { afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const previousSecret = process.env.SESSION_SECRET;
process.env.SESSION_SECRET = "evidence-jacob-route-test-secret";

vi.mock("@workspace/db", () => ({
  db: {},
  pool: { query: vi.fn() },
  auditLogsTable: {},
  platformUsersTable: {},
}));
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: () => false, isSuperAdminEmail: () => false }));

const { createEvidenceJacobRouter, fingerprintJacobQuestion } = await import("./evidence-jacob.js");
const { generateClerkExchangeToken } = await import("../middleware/security.js");

afterAll(() => {
  if (previousSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = previousSecret;
});

describe("POST /evidence/jacob/ask activity persistence", () => {
  it("records an owner-scoped fingerprint, cited sources and needs_human_review without storing raw question text", async () => {
    const recorded: any[] = [];
    const generatedAt = new Date("2026-12-11T12:00:00.000Z");
    const app = express();
    app.use(express.json());
    app.use(createEvidenceJacobRouter({
      draftAnswer: async () => ({
        answer: "Gather signed access policies and verify with a reviewer.",
        gather: ["Access policy"],
        examine: "Review final approved policy.",
        interview: "Interview IT lead.",
        test: "Verify account lockout.",
        gaps: ["Verify current edition."],
        sourceIds: ["l2-guide", "nist-800-171", "cmmc-rule"],
        notice: "AI preparation advice only.",
        generatedAt,
        assessmentDecision: false,
        evidenceRead: false,
        providerMode: "hosted",
      }),
      recordAnswer: async (entry) => { recorded.push(entry); },
    }));

    const server = http.createServer(app);
    await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
    try {
      const { port } = server.address() as AddressInfo;
      const token = generateClerkExchangeToken("Alice@Example.com", false, "user_alice");
      const question = "What evidence should we prepare for CMMC Level 2 access control?";
      const res = await fetch(`http://127.0.0.1:${port}/evidence/jacob/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          track: "cmmc-l2",
          topicId: "scope",
          question,
          publicQuestionConfirmed: true,
        }),
      });
      expect(res.status).toBe(200);
      expect(recorded).toHaveLength(1);
      expect(recorded[0]).toEqual({
        ownerEmail: "alice@example.com",
        track: "cmmc-l2",
        topicId: "scope",
        questionFingerprint: fingerprintJacobQuestion(question),
        sourceIds: ["l2-guide", "nist-800-171", "cmmc-rule"],
        reviewStatus: "needs_human_review",
        providerMode: "hosted",
        createdAt: generatedAt,
      });
      expect(JSON.stringify(recorded[0])).not.toContain(question);
    } finally {
      await new Promise<void>(r => server.close(() => r()));
    }
  });
});
