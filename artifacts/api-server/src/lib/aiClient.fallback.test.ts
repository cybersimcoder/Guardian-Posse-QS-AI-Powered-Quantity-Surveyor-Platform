import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chatWithFallback } from "./aiClient.js";

const fetchMock = vi.fn();
const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

beforeEach(() => {
  fetchMock.mockReset();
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
  it.each(["", "not JSON", "```json\n{}\n```"])("retries unusable primary output %j", async content => {
    fetchMock.mockResolvedValueOnce(reply(content)).mockResolvedValueOnce(reply('{"ok":true}'));
    const result = await chatWithFallback([{ role: "user", content: "Synthetic check" }], "openai", "grok-fast", { jsonMode: true });
    expect(result.provider).toBe("grok-fast");
    expect(result.json).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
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
});
