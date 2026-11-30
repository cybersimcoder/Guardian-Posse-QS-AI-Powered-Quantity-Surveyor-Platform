import { beforeEach, describe, expect, it, vi } from "vitest";
import { AskEvidenceJacobBody } from "@workspace/api-zod";
import { CMMC_L2_PRACTICES, EVIDENCE_REFERENCES, EVIDENCE_TOPICS, EVIDENCE_TRACKS, coachReferences } from "@workspace/cmmc-l2-practices";
const { complete, endpoint } = vi.hoisted(() => ({ complete: vi.fn(), endpoint: vi.fn() }));
vi.mock("openai", () => ({ default: class { chat = { completions: { create: complete } }; } }));
vi.mock("../lib/localAiConfig.js", () => ({ resolveOpenAICompatEndpoint: endpoint }));
import { buildEvidenceJacobContext, draftEvidenceJacobAnswer, validateEvidenceJacobDraft } from "./evidenceJacob.js";

const input = { question: "How should I prepare operating evidence?", track: "cmmc-l2", topicId: "scope", publicQuestionConfirmed: true } as const;
const draft = { answer: "Ask the owner for approved scope and operating records.", gather: ["Approved boundary"], examine: "Inspect approved scope.", interview: "Ask the boundary owner.", test: "Demonstrate a scoped workflow with authorized synthetic material.", gaps: ["The actual scope and operative objectives have not been reviewed."], sourceIds: ["l2-guide"] };
beforeEach(() => { complete.mockReset(); endpoint.mockReturnValue({ apiKey: "synthetic-test", baseUrl: "http://localhost:11434/v1", model: "local-test", isLocal: true }); });
describe("Jacob evidence preparation boundary", () => {
  it("requires explicit public-only confirmation and rejects private-context fields", () => {
    expect(AskEvidenceJacobBody.strict().safeParse({ ...input, publicQuestionConfirmed: false }).success).toBe(false);
    expect(AskEvidenceJacobBody.strict().safeParse({ ...input, evidence: ["private"] }).success).toBe(false);
    expect(AskEvidenceJacobBody.strict().safeParse({ ...input, projectId: 1 }).success).toBe(false);
    expect(AskEvidenceJacobBody.safeParse({ ...input, topicId: "made-up" }).success).toBe(false);
    expect(AskEvidenceJacobBody.safeParse({ ...input, question: "x".repeat(1001) }).success).toBe(false);
  });
  it("covers all track/topic references without inventing a source", () => {
    expect(new Set(EVIDENCE_REFERENCES.map(row => row.id)).size).toBe(EVIDENCE_REFERENCES.length);
    const ids = new Set(EVIDENCE_REFERENCES.map(row => row.id));
    for (const track of EVIDENCE_TRACKS) for (const topic of EVIDENCE_TOPICS) {
      expect([...track.sourceIds, ...topic.sourceIds].every(id => ids.has(id))).toBe(true);
      expect(coachReferences(track.id, topic.id).length).toBeGreaterThan(0);
    }
    expect(EVIDENCE_REFERENCES.find(row => row.id === "fedramp-legacy")?.review).toBe("legacy");
  });
  it("includes only the public selected requirement, not canned MET or platform mechanisms", () => {
    const context = buildEvidenceJacobContext({ ...input, requirementId: CMMC_L2_PRACTICES[0]!.id });
    expect(context.requirement?.text).toBe(CMMC_L2_PRACTICES[0]!.requirement);
    expect(context.requirement).not.toHaveProperty("status");
    expect(context.requirement).not.toHaveProperty("platformEvidence");
    expect(() => buildEvidenceJacobContext({ ...input, requirementId: "invented" })).toThrow("valid Level 2");
    expect(() => buildEvidenceJacobContext({ ...input, track: "fedramp", requirementId: CMMC_L2_PRACTICES[0]!.id })).toThrow("valid Level 2");
  });
  it("rejects unknown sources, missing gaps and claimed credentials instead of issuing findings", () => {
    const context = buildEvidenceJacobContext(input);
    expect(() => validateEvidenceJacobDraft({ ...draft, sourceIds: ["invented-rule"] }, context)).toThrow("unsupported source");
    expect(() => validateEvidenceJacobDraft({ ...draft, gaps: [] }, context)).toThrow("incomplete");
    expect(() => validateEvidenceJacobDraft({ ...draft, answer: "I am a certified CCA." }, context)).toThrow("unsupported authority");
    expect(() => validateEvidenceJacobDraft({ ...draft, status: "MET" }, context)).toThrow("incomplete");
  });
  it("returns local preparation advice with explicit unaccepted boundaries", async () => {
    complete.mockResolvedValue({ choices: [{ message: { content: JSON.stringify(draft) }, finish_reason: "stop" }] });
    const result = await draftEvidenceJacobAnswer(input);
    expect(result).toMatchObject({ providerMode: "local", evidenceRead: false, assessmentDecision: false, sourceIds: ["l2-guide"] });
    expect(result.notice).toContain("not a CCA credential");
    expect(result.gaps.at(-1)).toContain("coverage is selective");
    const request = complete.mock.calls[0]![0];
    expect(request.max_completion_tokens).toBe(8192);
    expect(request.messages[0].content).not.toContain('"platformEvidence"');
    expect(request.messages[0].content).toContain("locator supplies no operative clause text");
  });
  it("fails explicitly when the provider is absent or the answer is invalid, without fallback", async () => {
    endpoint.mockReturnValue({ apiKey: "", isLocal: false });
    await expect(draftEvidenceJacobAnswer(input)).rejects.toMatchObject({ status: 503 });
    expect(complete).not.toHaveBeenCalled();
    endpoint.mockReturnValue({ apiKey: "synthetic", isLocal: true });
    complete.mockResolvedValue({ choices: [{ message: { content: "not JSON" }, finish_reason: "stop" }] });
    await expect(draftEvidenceJacobAnswer(input)).rejects.toMatchObject({ status: 503 });
    expect(complete).toHaveBeenCalledTimes(1);
  });
});
