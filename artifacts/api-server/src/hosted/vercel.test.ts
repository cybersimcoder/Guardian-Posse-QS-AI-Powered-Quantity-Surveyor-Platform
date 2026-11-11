import { describe, expect, it, vi } from "vitest";
import { canonicalHostedOrigins, createHostedHandler, readHostedConfiguration } from "./vercel.js";

const origin = "https://governor.example.test";
function environment(): NodeJS.ProcessEnv {
  // Synthetic presence markers only. No credential/provider is used here.
  return Object.fromEntries([
    ["GP_HOSTED_GOVERNOR_ENABLED", "1"],
    ["GP_HOSTED_GOVERNOR_ORIGINS", JSON.stringify([origin])],
    ["GP_HOSTED_GOVERNOR_ARTIFACT_DIGEST", "0".repeat(64)],
    ...["SESSION_SECRET", "CLERK_SECRET_KEY", "CLERK_PUBLISHABLE_KEY", "DATABASE_URL", "AUDIT_SIGNING_KEY"]
      .map(name => [name, "synthetic-presence-only"]),
  ]);
}
function response() {
  return {
    headersSent: false, statusCode: 200, body: undefined as unknown,
    setHeader: vi.fn(), end: vi.fn(),
    status(code: number) { this.statusCode = code; return this; },
    json(value: unknown) { this.body = value; return this; },
  };
}
async function request(handler: ReturnType<typeof createHostedHandler>) {
  const res = response();
  await handler({} as any, res as any, vi.fn());
  return res;
}
describe("default-off hosted Governor entrypoint (fixture-only)", () => {
  it.each([undefined, "0"])("does not import the application while disabled", async flag => {
    const load = vi.fn();
    const env = environment(); env.GP_HOSTED_GOVERNOR_ENABLED = flag;
    const res = await request(createHostedHandler(load, () => env));
    expect(res.statusCode).toBe(503);
    expect(load).not.toHaveBeenCalled();
  });
  it.each(["yes", "true", " 1", "2"])("rejects ambiguous enablement without importing", async flag => {
    const env = environment(); env.GP_HOSTED_GOVERNOR_ENABLED = flag;
    const load = vi.fn();
    expect((await request(createHostedHandler(load, () => env))).statusCode).toBe(503);
    expect(load).not.toHaveBeenCalled();
  });
  it.each(["SESSION_SECRET", "CLERK_SECRET_KEY", "CLERK_PUBLISHABLE_KEY", "DATABASE_URL", "AUDIT_SIGNING_KEY"])(
    "requires configuration presence for %s without printing its value", name => {
      const env = environment(); delete env[name];
      expect(readHostedConfiguration(env).ok).toBe(false);
    });
  it.each([
    ["GP_AUTH_MODE", "local"], ["GP_AUTH_MODE", "unknown"],
    ["GP_LOCAL_OPERATOR_ACCESS", "loopback"], ["SPIDERCLAW_LOCAL_COMMANDS", "1"],
    ["AUDIT_KEY_AUTHORITY", "aws-kms"], ["AUDIT_KEY_AUTHORITY", "unknown"],
    ["AUDIT_HMAC_ALG", "unknown"], ["AUDIT_REQUIRE_PQC", "yes"],
    ["EPHEMERAL_DATABASE_TESTS", "1"], ["GOVERNANCE_TEST_SIGNING_KEY", "synthetic-presence-only"],
  ])("rejects unsupported profile %s", (name, value) => {
    const env = environment(); env[name] = value;
    expect(readHostedConfiguration(env).ok).toBe(false);
  });
  it.each([20, 24, 26])("does not qualify untested Node %s", major => {
    expect(readHostedConfiguration(environment(), major).ok).toBe(false);
  });
  it("rejects both inherited CI selectors before any application loading", async () => {
    const env = environment();
    env.EPHEMERAL_DATABASE_TESTS = "1";
    env.GOVERNANCE_TEST_SIGNING_KEY = "synthetic-presence-only";
    const load = vi.fn();
    const res = await request(createHostedHandler(load, () => env));
    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ ok: false, error: "hosted_governor_profile_unsupported" });
    expect(load).not.toHaveBeenCalled();
  });
  it("requires both PQC records when the existing PQC requirement is selected", () => {
    const env = environment(); env.AUDIT_REQUIRE_PQC = "1";
    expect(readHostedConfiguration(env).ok).toBe(false);
    env.AUDIT_PQC_PUBLIC_KEY = "synthetic-presence-only";
    expect(readHostedConfiguration(env).ok).toBe(false);
    env.AUDIT_PQC_SECRET_KEY = "synthetic-presence-only";
    expect(readHostedConfiguration(env).ok).toBe(true);
  });
  it("returns only public configuration, not credential material", () => {
    const selected = readHostedConfiguration(environment());
    expect(selected).toEqual({ ok: true, configuration: { origins: [origin], artifactDigest: "0".repeat(64) } });
  });
  it.each([undefined, "", "bad", "A".repeat(64)])("requires a canonical artifact pin before loading", async pin => {
    const env = environment(); env.GP_HOSTED_GOVERNOR_ARTIFACT_DIGEST = pin;
    const load = vi.fn();
    expect((await request(createHostedHandler(load, () => env))).statusCode).toBe(503);
    expect(load).not.toHaveBeenCalled();
  });
  it("requires restart instead of reusing the application after an artifact pin changes", async () => {
    const env = environment(), app = vi.fn((_q, res) => res.json({ ok: true }));
    const handler = createHostedHandler(async () => app, () => env);
    await request(handler);
    env.GP_HOSTED_GOVERNOR_ARTIFACT_DIGEST = "1".repeat(64);
    expect((await request(handler)).statusCode).toBe(503);
    expect(app).toHaveBeenCalledTimes(1);
  });
  it.each([
    "", "{}", "[]", "null", '["http://example.test"]', '["https://*.vercel.app"]',
    '["https://user:pass@example.test"]', '["https://example.test/path"]',
    '["https://example.test/"]', '["https://localhost"]',
    '["https://127.0.0.1"]', JSON.stringify([origin, origin]),
    JSON.stringify(Array.from({ length: 17 }, (_, n) => `https://p${n}.example.test`)),
  ])("rejects malformed, wildcard, noncanonical or oversized origin selections", raw => {
    expect(canonicalHostedOrigins(raw)).toBeNull();
  });
  it("loads once for concurrent requests and honors a later disable", async () => {
    const env = environment(), app = vi.fn((_q, res) => res.status(200).json({ ok: true }));
    const load = vi.fn(async () => app);
    const handler = createHostedHandler(load, () => env);
    const results = await Promise.all([request(handler), request(handler)]);
    expect(results.map(result => result.statusCode)).toEqual([200, 200]);
    expect(load).toHaveBeenCalledTimes(1);
    env.GP_HOSTED_GOVERNOR_ENABLED = "0";
    expect((await request(handler)).statusCode).toBe(503);
    expect(app).toHaveBeenCalledTimes(2);
  });
  it("fails closed after a configuration change rather than reusing old origin policy", async () => {
    const env = environment(), app = vi.fn((_q, res) => res.json({ ok: true }));
    const load = vi.fn(async () => app), handler = createHostedHandler(load, () => env);
    await request(handler);
    env.GP_HOSTED_GOVERNOR_ORIGINS = '["https://other.example.test"]';
    const res = await request(handler);
    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ ok: false, error: "hosted_governor_restart_required" });
    expect(app).toHaveBeenCalledTimes(1);
  });
  it("sanitizes load failures and does not retry a poisoned initialization", async () => {
    const load = vi.fn(async () => { throw new Error("fixture private detail"); });
    const handler = createHostedHandler(load, environment);
    const res = await request(handler);
    expect(res.body).toEqual({ ok: false, error: "hosted_governor_unavailable" });
    await request(handler);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
