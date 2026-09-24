import { describe, expect, it, vi } from "vitest";
import {
  canDraftGovernanceWorkspace,
  governanceDraftProjection,
  pentestDraftProjection,
  pentestKeyAuthorized,
  requestGrokDraft,
  scopePentestFindings,
} from "./perplexityGrokDraft.js";

const allowedFrameworks = new Set(["NIST AI RMF", "NIST SP 800-53"]);
const digest = "a".repeat(64);

describe("safe Grok draft projections", () => {
  it("enforces owner-only governance authorization even for an admin caller", () => {
    expect(canDraftGovernanceWorkspace("owner@example.test", "owner@example.test")).toBe(true);
    expect(canDraftGovernanceWorkspace("owner@example.test", "admin@example.test")).toBe(false);
  });

  it("projects only allowlisted governance metadata and never raw document content", () => {
    const projection = governanceDraftProjection({
      reportType: "SSP",
      postureFrameworks: ["NIST AI RMF", "untrusted framework secret", "NIST AI RMF"],
      allowedFrameworks,
      findings: [{ title: "private finding description" }],
      evidenceReferences: [{ email: "private@example.test" }],
      revisionSha256: digest,
    });
    expect(projection).toEqual({
      reportType: "SSP",
      postureFrameworks: ["NIST AI RMF"],
      findingCount: 1,
      evidenceReferenceCount: 1,
      revisionSha256: digest,
    });
    expect(JSON.stringify(projection)).not.toMatch(/private|secret|example\.test/);
  });

  it("filters Pi findings locally and exposes only coarse counts and a hash of evidence hashes", () => {
    const findings = [
      { engagementId: "chosen", severity: "critical", evidenceHash: digest, title: "private title" },
      { engagementId: "other", severity: "high", evidenceHash: "b".repeat(64), title: "other title" },
      { engagementId: "chosen", severity: "medium", evidenceHash: "c".repeat(64), description: "private text" },
    ];
    const scoped = scopePentestFindings(findings, "chosen");
    const projection = pentestDraftProjection(scoped);
    expect(projection).toEqual({
      recentMatchingFindingCount: 2,
      sourceScope: "RECENT_IN_MEMORY_SAMPLE_NOT_FULL_ENGAGEMENT",
      countsByCoarseSeverity: { critical_high: 1, medium: 1, low_info: 0 },
      evidenceHashCount: 2,
      evidenceHashesSha256: expect.stringMatching(/^[a-f0-9]{64}$/),
    });
    expect(JSON.stringify(projection)).not.toMatch(/chosen|other|private|title|description|[bc]{64}/);
  });

  it("rejects missing and incorrect Pi credentials", () => {
    expect(pentestKeyAuthorized("", "Bearer key")).toBe(false);
    expect(pentestKeyAuthorized("secret", "")).toBe(false);
    expect(pentestKeyAuthorized("secret", "Bearer wrong")).toBe(false);
    expect(pentestKeyAuthorized("secret", "Bearer secret")).toBe(true);
  });
});

describe("Perplexity Grok provider boundary", () => {
  it("sends only bounded projection metadata and extracts either supported response form", async () => {
    const proxy = vi.fn(async (_path: string, init: RequestInit) => {
      const sent = JSON.parse(String(init.body));
      expect(_path).toBe("/v1/agent");
      expect(sent.model).toBe("xai/grok-4.6");
      expect(sent.input).not.toMatch(/owner@example|private title|private text|chosen/);
      return new Response(JSON.stringify({ output: [{ content: [{ text: "Draft text" }] }] }), { status: 200 });
    });
    const result = await requestGrokDraft({ findingCount: 1, digest }, proxy);
    expect(result).toMatchObject({
      provider: "perplexity",
      model: "xai/grok-4.6",
      draft: "Draft text",
      computerPacket: {
        label: "NOT_SENT_TO_COMPUTER",
        status: "DRAFT_ONLY",
        projection: { findingCount: 1, digest },
      },
    });
    expect(result.inputSha256).toMatch(/^[a-f0-9]{64}$/);

    const outputText = await requestGrokDraft({ findingCount: 0 }, async () =>
      new Response(JSON.stringify({ output_text: "Direct draft" }), { status: 200 }));
    expect(outputText.draft).toBe("Direct draft");
  });

  it("fails explicitly on provider HTTP and malformed replies", async () => {
    await expect(requestGrokDraft({}, async () => new Response("provider error", { status: 503 })))
      .rejects.toMatchObject({ code: "provider_http_error" });
    await expect(requestGrokDraft({}, async () => new Response("not json", { status: 200 })))
      .rejects.toMatchObject({ code: "provider_malformed_reply" });
    await expect(requestGrokDraft({}, async () => new Response(JSON.stringify({ output: [] }), { status: 200 })))
      .rejects.toMatchObject({ code: "provider_malformed_reply" });
    await expect(requestGrokDraft({}, async () => new Response("x".repeat(65_000), { status: 200 })))
      .rejects.toMatchObject({ code: "provider_malformed_reply" });
    await expect(requestGrokDraft({}, async () => new Response(
      JSON.stringify({ error: { type: "insufficient_quota" } }), { status: 401 },
    ))).rejects.toMatchObject({ code: "provider_quota_exhausted", status: 503 });
  });

  it("rejects metadata over the bounded provider-input limit without calling the provider", async () => {
    const proxy = vi.fn();
    await expect(requestGrokDraft({ text: "x".repeat(9_000) }, proxy))
      .rejects.toMatchObject({ code: "provider_request_failed", status: 413 });
    expect(proxy).not.toHaveBeenCalled();
  });

  it("fails explicitly when the provider request times out or cannot be made", async () => {
    await expect(requestGrokDraft({}, async () => { throw new Error("offline"); }))
      .rejects.toMatchObject({ code: "provider_request_failed", status: 502 });
    vi.useFakeTimers();
    try {
      let providerSignal: AbortSignal | undefined;
      const timed = expect(requestGrokDraft({}, async (_path, init) => {
        providerSignal = init.signal;
        return new Promise<Response>(() => {});
      }))
        .rejects.toMatchObject({ code: "provider_timeout", status: 504 });
      await vi.advanceTimersByTimeAsync(30_001);
      await timed;
      expect(providerSignal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});