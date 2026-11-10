import express from "express";
import os from "node:os";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({ db: {}, auditLogsTable: {} }));
vi.mock("../services/pcm4CodebookRegistry.js", () => ({
  pcm4CodebookRegistry: { activate: vi.fn(), approve: vi.fn(), promote: vi.fn() },
}));
vi.mock("../services/pcm4CodebookAcceptance.js", () => ({ pcm4CodebookAcceptanceRegistry: {} }));
vi.mock("../lib/embeddedCodec.js", () => ({
  embeddedCodec: { active: false, encoderUp: false },
  nc2Encode: vi.fn(), nc2Decode: vi.fn(), nc2DecodeStrict: vi.fn(),
}));

// Synthetic host and field responses only: never captures from this machine.
describe("bounded native capture without an administrator grant", () => {
  const request = globalThis.fetch;
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  const arch = Object.getOwnPropertyDescriptor(process, "arch")!;
  let server: Server, base: string;
  let machine: string, operator: string, viewer: string, cloud: string;
  const body = { source: "native-host-telemetry", verifyRoundtrip: true };
  beforeAll(async () => {
    vi.stubEnv("SESSION_SECRET", "native-operator-capture-fixture-not-production");
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("GP_AUTH_MODE", "local");
    vi.stubEnv("GP_LOCAL_OPERATOR_ACCESS", "loopback");
    for (const key of ["REPL_ID", "REPLIT_DEV_DOMAIN", "REPLIT_DEPLOYMENT"]) vi.stubEnv(key, undefined);
    vi.stubEnv("NUCLEUS_ENCODER_URL", "http://127.0.0.1:7340");
    vi.stubEnv("NUCLEUS_DECODER_URL", "http://127.0.0.1:7341");
    vi.spyOn(os, "platform").mockReturnValue("darwin");
    vi.spyOn(os, "arch").mockReturnValue("arm64");
    Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
    Object.defineProperty(process, "arch", { ...arch, value: "arm64" });
    const security = await import("../middleware/security.js");
    const { localOperatorUser } = await import("../lib/localOperatorAccess.js");
    machine = security.generateLocalOperatorToken(localOperatorUser("11111111-1111-4111-8111-111111111111"));
    operator = security.generatePlatformToken("operator", "operator@example.test", "Operator", "operator");
    viewer = security.generatePlatformToken("viewer", "viewer@example.test", "Viewer", "viewer");
    cloud = security.generateToken("cloud-admin@example.test", true);
    const { default: router } = await import("./nucleus-proxy.js");
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      // Simulate a non-loopback resolved client without making a LAN request.
      if (req.headers["x-fixture-lan"]) Object.defineProperty(req, "ip", { value: "192.0.2.1" });
      next();
    });
    app.use("/api", router);
    await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Fixture listener unavailable");
    base = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => {
    Object.defineProperty(process, "platform", platform);
    Object.defineProperty(process, "arch", arch);
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  });
  async function send(token: string, payload = body, extra: Record<string, string> = {}, path = "/nucleus/encode") {
    return request(base + "/api" + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra },
      body: JSON.stringify(payload),
    });
  }
  it.each(["installation operator", "local human operator"])("admits %s only to the existing bounded field path", async name => {
    const forwarded = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ok: true, fixture: "synthetic-field-response-not-native-evidence",
    }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", forwarded);
    const response = await send(name === "installation operator" ? machine : operator);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({ fixture: "synthetic-field-response-not-native-evidence" });
    expect(forwarded).toHaveBeenCalledOnce();
    expect(forwarded).toHaveBeenCalledWith("http://127.0.0.1:7340/encode",
      expect.objectContaining({ redirect: "error", body: JSON.stringify(body) }));
  });
  it.each(["anonymous", "forged", "viewer", "cloud", "cookie", "LAN", "non-Mac"])("rejects %s without field execution", async kind => {
    const forwarded = vi.fn();
    vi.stubGlobal("fetch", forwarded);
    if (kind === "non-Mac") Object.defineProperty(process, "platform", { ...platform, value: "linux" });
    try {
      const token = kind === "anonymous" ? "" : kind === "forged" ? "forged" :
        kind === "viewer" ? viewer : kind === "cloud" ? cloud : operator;
      const response = await send(token, body,
        kind === "cookie" ? { cookie: "fixture=untrusted" } : kind === "LAN" ? { "x-fixture-lan": "1" } : {});
      expect([401, 403, 409]).toContain(response.status);
      expect(forwarded).not.toHaveBeenCalled();
    } finally { Object.defineProperty(process, "platform", { ...platform, value: "darwin" }); }
  });
  it.each([
    { source: "native-host-telemetry", verifyRoundtrip: false },
    { ...body, data: "client-supplied capture is forbidden" },
  ])("retains server-input and explicit-roundtrip requirements %#", async payload => {
    const forwarded = vi.fn(); vi.stubGlobal("fetch", forwarded);
    expect((await send(machine, payload)).status).toBe(400);
    expect(forwarded).not.toHaveBeenCalled();
  });
  it.each(["activate", "approve", "promote"])("does not grant the installation operator Codebook %s authority", async action => {
    const { pcm4CodebookRegistry } = await import("../services/pcm4CodebookRegistry.js");
    const response = await send(machine, body, {}, `/nucleus/codebooks/fixture/${action}`);
    expect([401, 403]).toContain(response.status);
    expect(pcm4CodebookRegistry[action as "activate"]).not.toHaveBeenCalled();
  });
});
