import { describe, it, expect, afterEach } from "vitest";
import {
  resolveOpenAICompatEndpoint,
  adaptChatBodyForEndpoint,
  withoutJsonMode,
  extractJsonObject,
  resolveLocalTimeoutMs,
} from "./localAiConfig.js";

const ORIGINAL_ENV = { ...process.env };

describe("localAiConfig", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  describe("resolveOpenAICompatEndpoint", () => {
    it("resolves to the hosted (non-local) endpoint by default", () => {
      delete process.env.AI_PROVIDER_DEFAULT;
      const endpoint = resolveOpenAICompatEndpoint();
      expect(endpoint.isLocal).toBe(false);
      expect(endpoint.model).toBe(process.env.OPENAI_MODEL ?? "gpt-5");
    });

    it("resolves to Ollama defaults when AI_PROVIDER_DEFAULT=local with no overrides", () => {
      process.env.AI_PROVIDER_DEFAULT = "local";
      delete process.env.AI_LOCAL_BASE_URL;
      delete process.env.AI_LOCAL_API_KEY;
      delete process.env.AI_LOCAL_MODEL;
      const endpoint = resolveOpenAICompatEndpoint();
      expect(endpoint.isLocal).toBe(true);
      expect(endpoint.baseUrl).toBe("http://localhost:11434/v1");
      expect(endpoint.apiKey).toBe("ollama");
      expect(endpoint.model).toBe("llama3.1");
    });

    it("honors AI_LOCAL_* overrides for LM Studio / mlx_lm.server", () => {
      process.env.AI_PROVIDER_DEFAULT = "local";
      process.env.AI_LOCAL_BASE_URL = "http://localhost:1234/v1";
      process.env.AI_LOCAL_API_KEY = "lm-studio";
      process.env.AI_LOCAL_MODEL = "qwen2.5-14b-instruct";
      const endpoint = resolveOpenAICompatEndpoint();
      expect(endpoint.baseUrl).toBe("http://localhost:1234/v1");
      expect(endpoint.apiKey).toBe("lm-studio");
      expect(endpoint.model).toBe("qwen2.5-14b-instruct");
    });

    it("forceLocal overrides even when AI_PROVIDER_DEFAULT is unset", () => {
      delete process.env.AI_PROVIDER_DEFAULT;
      const endpoint = resolveOpenAICompatEndpoint({ forceLocal: true });
      expect(endpoint.isLocal).toBe(true);
    });
  });

  describe("resolveLocalTimeoutMs", () => {
    it("falls back to the caller's default when AI_LOCAL_TIMEOUT_MS is unset", () => {
      delete process.env.AI_LOCAL_TIMEOUT_MS;
      expect(resolveLocalTimeoutMs(120_000)).toBe(120_000);
      expect(resolveLocalTimeoutMs(60_000)).toBe(60_000);
    });

    it("applies the override uniformly across different route defaults", () => {
      process.env.AI_LOCAL_TIMEOUT_MS = "300000";
      expect(resolveLocalTimeoutMs(120_000)).toBe(300_000);
      expect(resolveLocalTimeoutMs(60_000)).toBe(300_000);
      expect(resolveLocalTimeoutMs(150_000)).toBe(300_000);
    });

    it("ignores a non-numeric override and falls back to the default", () => {
      process.env.AI_LOCAL_TIMEOUT_MS = "not-a-number";
      expect(resolveLocalTimeoutMs(120_000)).toBe(120_000);
    });

    it("ignores a zero or negative override and falls back to the default", () => {
      process.env.AI_LOCAL_TIMEOUT_MS = "0";
      expect(resolveLocalTimeoutMs(120_000)).toBe(120_000);
      process.env.AI_LOCAL_TIMEOUT_MS = "-5000";
      expect(resolveLocalTimeoutMs(120_000)).toBe(120_000);
    });
  });

  describe("adaptChatBodyForEndpoint", () => {
    it("leaves the body untouched for a hosted endpoint", () => {
      const hosted = resolveOpenAICompatEndpoint();
      const body = { max_completion_tokens: 1200 };
      expect(adaptChatBodyForEndpoint(body, hosted)).toBe(body);
    });

    it("rewrites max_completion_tokens to max_tokens for a local endpoint", () => {
      process.env.AI_PROVIDER_DEFAULT = "local";
      const local = resolveOpenAICompatEndpoint();
      const adapted = adaptChatBodyForEndpoint({ max_completion_tokens: 1200, model: "llama3.1" }, local);
      expect(adapted.max_tokens).toBe(1200);
      expect(adapted.max_completion_tokens).toBeUndefined();
      expect(adapted.model).toBe("llama3.1");
    });

    it("does not clobber an already-present max_tokens", () => {
      process.env.AI_PROVIDER_DEFAULT = "local";
      const local = resolveOpenAICompatEndpoint();
      const adapted = adaptChatBodyForEndpoint({ max_completion_tokens: 1200, max_tokens: 500 }, local);
      expect(adapted.max_tokens).toBe(500);
    });
  });

  describe("withoutJsonMode", () => {
    it("strips response_format and leaves everything else intact", () => {
      const body = { model: "llama3.1", response_format: { type: "json_object" }, messages: [] };
      const stripped = withoutJsonMode(body);
      expect(stripped.response_format).toBeUndefined();
      expect(stripped.model).toBe("llama3.1");
      expect(stripped.messages).toEqual([]);
    });

    it("is a no-op when response_format is absent", () => {
      const body = { model: "llama3.1" };
      expect(withoutJsonMode(body)).toEqual({ model: "llama3.1" });
    });
  });

  describe("extractJsonObject", () => {
    it("parses pure JSON directly (hosted GPT-5 json_object mode)", () => {
      const result = extractJsonObject('{"draft":"hello","confidence":"high"}');
      expect(result).toEqual({ draft: "hello", confidence: "high" });
    });

    it("recovers JSON wrapped in a ```json fence with preamble text", () => {
      const content = 'Sure, here you go:\n\n```json\n{"draft":"hello"}\n```\n';
      expect(extractJsonObject(content)).toEqual({ draft: "hello" });
    });

    it("recovers JSON with no fence but surrounding prose", () => {
      const content = 'Here is the draft: {"draft":"hello"} — let me know if you need changes.';
      expect(extractJsonObject(content)).toEqual({ draft: "hello" });
    });

    it("throws when no JSON object is present at all", () => {
      expect(() => extractJsonObject("I cannot help with that request.")).toThrow();
    });
  });
});
