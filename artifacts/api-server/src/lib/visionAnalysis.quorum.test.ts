import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./localAiConfig.js", () => ({
  resolveOpenAICompatEndpoint: () => ({ baseUrl: "https://openai.invalid/v1", apiKey: "fixture", model: "fixture", isLocal: false }),
  resolveLocalTimeoutMs: () => 100,
}));

let replies: Record<string, unknown>;
let openaiCalls: number;
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("XAI_API_KEY", "");
  vi.stubEnv("AI_INTEGRATIONS_GEMINI_BASE_URL", "https://google.invalid");
  vi.stubEnv("AI_INTEGRATIONS_GEMINI_API_KEY", "fixture");
  vi.stubEnv("AI_INTEGRATIONS_ANTHROPIC_BASE_URL", "https://anthropic.invalid");
  vi.stubEnv("AI_INTEGRATIONS_ANTHROPIC_API_KEY", "fixture");
  replies = {};
  openaiCalls = 0;
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const provider = url.includes("openai.invalid") ? `openai${++openaiCalls}`
      : url.includes("google.invalid") ? "google" : "anthropic";
    if (!Object.hasOwn(replies, provider)) return new Response("", { status: 503 });
    const text = JSON.stringify(replies[provider]);
    const body = provider.startsWith("openai") ? { choices: [{ message: { content: text } }] }
      : provider === "google" ? { candidates: [{ content: { parts: [{ text }] } }] }
      : { content: [{ type: "text", text }] };
    return Response.json(body);
  }));
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const result = (value = 10, confidence = 0.9) => ({ value, confidence, reasoning: "Fixture only", flags: [] });
const run = async () => (await import("./visionAnalysis.js")).analyzeImageWithTriad("data:image/png;base64,AA==", "test objects", "count");

describe("independent vision-provider quorum", () => {
  it("rejects all-offline results instead of a fabricated zero measurement", async () => {
    await expect(run()).rejects.toMatchObject({ code: "VISION_QUORUM_UNAVAILABLE" });
  });
  it("never duplicates one live response into a quorum", async () => {
    replies.google = result();
    await expect(run()).rejects.toMatchObject({ code: "VISION_QUORUM_UNAVAILABLE" });
  });
  it("two personas on one provider do not form an independent quorum", async () => {
    replies.openai1 = result(); replies.openai2 = result();
    await expect(run()).rejects.toMatchObject({ code: "VISION_QUORUM_UNAVAILABLE" });
  });
  it("accepts actual responses from two independent providers and marks offline agents", async () => {
    replies.google = result(); replies.anthropic = result();
    const consensus = await run();
    expect(consensus.value).toBe(10);
    expect(consensus.agents.filter(agent => agent.value >= 0)).toHaveLength(2);
    expect(consensus.agents.filter(agent => agent.model.includes("[offline]"))).toHaveLength(2);
    expect(fetch).toHaveBeenCalledWith("https://google.invalid/models/gemini-2.5-flash:generateContent", expect.any(Object));
  });
  it("preserves an explicitly reported zero confidence", async () => {
    replies.google = result(0, 0); replies.anthropic = result(0, 0);
    expect((await run()).confidence).toBe(0);
  });
  it.each([-1, "Infinity", null])("rejects invalid measurements %s", async value => {
    replies.google = { ...result(), value }; replies.anthropic = result();
    await expect(run()).rejects.toMatchObject({ code: "VISION_QUORUM_UNAVAILABLE" });
  });
  it("does not call a nonzero outlier unanimous when the median is zero", async () => {
    replies.openai1 = result(0); replies.openai2 = result(0);
    replies.google = result(0); replies.anthropic = result(10);
    expect((await run()).agreementLevel).toBe("DISPUTED");
  });
  it.each([undefined, "not-a-number", -0.1, 1.5])("rejects invalid confidence %s", async confidence => {
    replies.google = { ...result(), confidence }; replies.anthropic = result();
    await expect(run()).rejects.toMatchObject({ code: "VISION_QUORUM_UNAVAILABLE" });
  });
});
