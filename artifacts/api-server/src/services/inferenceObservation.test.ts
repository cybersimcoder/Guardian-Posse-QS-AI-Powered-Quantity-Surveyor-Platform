import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { makeInferenceObservation, observeAuditPersistence, observeInferenceAttempt } from "./inferenceObservation.js";

const body = JSON.stringify({ model: "local-model", temperature: 0, max_tokens: 1200,
  response_format: { type: "json_object" }, messages: [{ role: "user", content: "private-fixture-prompt" }] });
const attempt = observeInferenceAttempt(body, 200);
const observe = (changes: Partial<Parameters<typeof makeInferenceObservation>[0]> = {}) =>
  makeInferenceObservation({ isLocal: true, attempts: [attempt],
    assistantContent: '{"draft":"private-fixture-draft"}', draft: "private-fixture-draft", ...changes });

describe("hash-only inference observations", () => {
  it("binds the actual UTF-8 request without retaining raw prompts or drafts", () => {
    expect(attempt.requestSha256).toBe(createHash("sha256").update(body).digest("hex"));
    expect(attempt.requestBytes).toBe(Buffer.byteLength(body));
    expect(attempt.temperature).toBe(0);
    expect(JSON.stringify(observe())).not.toMatch(/private-fixture-prompt|private-fixture-draft/);
  });
  it("does not invent server defaults or measured model identity from matching labels", () => {
    expect(observe({ reportedModel: "local-model" })).toMatchObject({
      modelLabelAgreement: "MATCH", modelIdentity: "UNMEASURED", weightsSha256: null,
      tokenizerSha256: null, runtimeSha256: null, networkIsolation: "NOT_VERIFIED",
      mathematicalVerification: "NOT_PERFORMED", signatureVerification: "NOT_PERFORMED",
      crossRunReproducibility: "NOT_TESTED", authority: "ADVISORY_DRAFT_ONLY",
    });
    const defaults = observeInferenceAttempt('{"model":"local-model"}', 200);
    expect(defaults.temperature).toBeNull();
    expect(defaults.seed).toBeNull();
  });
  it("binds both compatibility attempts and the actual changed JSON-mode setting", () => {
    const first = observeInferenceAttempt(body, 400);
    const adapted = JSON.parse(body); delete adapted.response_format;
    const second = observeInferenceAttempt(JSON.stringify(adapted), 200);
    const observation = observe({ attempts: [first, second] });
    expect(observation.attempts.map(a => a.jsonModeRequested)).toEqual([true, false]);
    expect(first.requestSha256).not.toBe(second.requestSha256);
    expect(observation.observationSha256).not.toBe(observe().observationSha256);
  });
  it("keeps model label differences/absence distinct from measured identity", () => {
    expect(observe({ reportedModel: "different-model" }).modelLabelAgreement).toBe("DIFFERENT");
    expect(observe().modelLabelAgreement).toBe("UNKNOWN");
    expect(observe({ reportedModel: "private\ncredential" }).reportedModel).toBeNull();
  });
  it("changes the observation checksum for changed outputs, drafts or settings", () => {
    const baseline = observe().observationSha256;
    for (const changes of [{ draft: "changed" }, { assistantContent: "changed" },
      { attempts: [{ ...attempt, temperature: 1 }] }]) {
      expect(observe(changes).observationSha256).not.toBe(baseline);
    }
  });
  it("has stable checksums after JSON object property reordering", () => {
    const reordered = Object.fromEntries(Object.entries(attempt).reverse()) as typeof attempt;
    expect(observe({ attempts: [reordered] }).observationSha256).toBe(observe().observationSha256);
  });
});

describe("request-local audit acknowledgement", () => {
  it("confirms success and exposes failure without rejecting a usable draft", async () => {
    expect(await observeAuditPersistence(async () => undefined)).toBe("RECORDED");
    expect(await observeAuditPersistence(async () => { throw new Error("private-db-detail"); })).toBe("UNAVAILABLE");
  });
  it("bounds a hung write, never retries, and safely handles a late rejection", async () => {
    let reject!: (error: Error) => void;
    const write = vi.fn(() => new Promise<void>((_, fail) => { reject = fail; }));
    expect(await observeAuditPersistence(write, 15)).toBe("OUTCOME_UNKNOWN");
    reject(new Error("late failure"));
    await Promise.resolve();
    expect(write).toHaveBeenCalledTimes(1);
  });
});
