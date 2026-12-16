import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chatWithFallback as runChat, chat } from "./aiClient.js";
import { inferenceRequests } from "./inferenceRequestContext.js";
import { inferenceFingerprint } from "../services/governedAiTransport.js";
import type { Request } from "express";

const governance = vi.hoisted(() => ({ append: vi.fn(), log: vi.fn() }));
vi.mock("./governance-action.js", () => ({ appendGovernanceAction: governance.append }));
vi.mock("./inferenceAudit.js", () => ({ logInference: governance.log }));
vi.mock("./spiderclawIdentity.js", () => ({ spiderclawInferenceActor: () => "clerk:synthetic" }));
const messages = [{ role: "user" as const, content: "Synthetic check" }];
const chatWithFallback = (...args: Parameters<typeof runChat>) => inferenceRequests.run({
  headers: { authorization: "Bearer synthetic" },
  params: {}, body: { approvedNonCui: true, approvedSourcesHash: inferenceFingerprint(JSON.stringify(messages)) },
  method: "POST", path: "/synthetic", baseUrl: "/api",
} as Request, () => runChat(...args));

const fetchMock = vi.fn();
const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

beforeEach(() => {
  fetchMock.mockReset();
  governance.append.mockResolvedValue({ rowId: 1 });
  governance.log.mockResolvedValue({ status: "RECORDED", governance: "LINKED" });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("AI_PROVIDER_DEFAULT", "");
  vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "https://openai.example.test");
  vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "synthetic");
  vi.stubEnv("AI_INTEGRATIONS_OPENROUTER_BASE_URL", "https://router.example.test");
  vi.stubEnv("AI_INTEGRATIONS_OPENROUTER_API_KEY", "synthetic");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("structured AI output fallback", () => {
  it.each(["", "not JSON", "```json\n{}\n```", "null"])("retries unusable primary output %j", async content => {
    fetchMock.mockResolvedValueOnce(reply(content)).mockResolvedValueOnce(reply('{"ok":true}'));
    const result = await chatWithFallback([{ role: "user", content: "Synthetic check" }], "openai", "grok-fast", { jsonMode: true });
    expect(result.provider).toBe("grok-fast");
    expect(result.json).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(governance.log.mock.calls.map(([args]) => args.execution.attempt)).toEqual([1, 2]);
    expect(governance.log.mock.calls[0][0].execution.runId).toBe(governance.log.mock.calls[1][0].execution.runId);
    expect(governance.log.mock.calls[0][0].outcome).toBe("failed");
  });
  it("does not retry a valid primary response", async () => {
    fetchMock.mockResolvedValueOnce(reply('{"ok":true}'));
    const result = await chatWithFallback([{ role: "user", content: "Synthetic check" }], "openai", "grok-fast", { jsonMode: true });
    expect(result.provider).toBe("openai");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("fails explicitly when both providers return unusable JSON", async () => {
    fetchMock.mockResolvedValueOnce(reply("")).mockResolvedValueOnce(reply("invalid"));
    await expect(chatWithFallback([{ role: "user", content: "Synthetic check" }], "openai", "grok-fast", { jsonMode: true }))
      .rejects.toThrow("invalid JSON");
  });
  it("pins every fallback to local even when cloud credentials exist", async () => {
    vi.stubEnv("AI_PROVIDER_DEFAULT", "local");
    fetchMock.mockResolvedValueOnce(reply("")).mockResolvedValueOnce(reply('{"ok":true}'));
    const result = await chatWithFallback(messages, "grok", "openai", { jsonMode: true });
    expect(result.provider).toBe("local");
    expect(fetchMock.mock.calls.every(([url]) => url.startsWith("http://localhost:11434/"))).toBe(true);
    expect(governance.log.mock.calls.map(([args]) => args.execution.provider)).toEqual(["local", "local"]);
  });
  it("does not retry when governance recording is unavailable", async () => {
    governance.log.mockResolvedValueOnce({ status: "UNAVAILABLE" });
    fetchMock.mockResolvedValueOnce(reply('{"ok":true}'));
    await expect(chatWithFallback(messages, "openai", "grok", { jsonMode: true }))
      .rejects.toThrow("governance record");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("does not let an explicit cloud pin override installed local mode", async () => {
    vi.stubEnv("AI_PROVIDER_DEFAULT", "local");
    fetchMock.mockResolvedValueOnce(reply("Synthetic local answer"));
    const result = await inferenceRequests.run({
      headers: { authorization: "Bearer synthetic" }, params: {}, body: {},
      method: "POST", path: "/synthetic", baseUrl: "/api",
    } as Request, () => chat(messages, { provider: "grok", pinProvider: true }));
    expect(result.provider).toBe("local");
    expect(fetchMock.mock.calls[0][0]).toContain("localhost:11434");
  });
});
