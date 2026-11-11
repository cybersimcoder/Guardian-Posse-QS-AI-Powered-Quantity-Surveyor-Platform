import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({ db: {}, auditLogsTable: {} }));
vi.mock("../services/pcm4CodebookRegistry.js", () => ({ pcm4CodebookRegistry: {} }));
vi.mock("../services/pcm4CodebookAcceptance.js", () => ({ pcm4CodebookAcceptanceRegistry: {} }));
vi.mock("../lib/embeddedCodec.js", () => ({
  embeddedCodec: { active: false, encoderUp: false },
  nc2Encode: vi.fn(), nc2Decode: vi.fn(), nc2DecodeStrict: vi.fn(),
}));

describe("native capture request boundary before any field request", () => {
  let server: Server, base: string, bearer: string;
  const request = globalThis.fetch;
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  const arch = Object.getOwnPropertyDescriptor(process, "arch")!;
  beforeAll(async () => {
    vi.stubEnv("SESSION_SECRET", "isolated-native-egress-fixture-secret");
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("NUCLEUS_ENCODER_URL", "https://remote-fixture.example.test");
    vi.stubEnv("NUCLEUS_DECODER_URL", "http://127.0.0.1:7341");
    const { generatePlatformToken } = await import("../middleware/security.js");
    bearer = generatePlatformToken("fixture", "fixture@example.test", "Fixture", "superAdmin");
    const { default: router } = await import("./nucleus-proxy.js");
    Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
    Object.defineProperty(process, "arch", { ...arch, value: "arm64" });
    const app = express();
    app.use(express.json());
    app.use("/api", router);
    await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
    const address = server.address();
    if (!address || typeof address === "string") throw Error("Fixture listener unavailable");
    base = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => {
    Object.defineProperty(process, "platform", platform);
    Object.defineProperty(process, "arch", arch);
    await new Promise<void>(resolve => server.close(() => resolve()));
    vi.unstubAllEnvs(); vi.unstubAllGlobals();
  });
  it.each([
    [{ source: "native-host-telemetry", verifyRoundtrip: true }, 409, "native_loopback_field_services_required"],
    [{ source: "native-host-telemetry" }, 400, "native_capture_requires_server_input_and_roundtrip"],
    [{ source: "native-host-telemetry", verifyRoundtrip: true, data: "not live" }, 400, "native_capture_requires_server_input_and_roundtrip"],
  ])("denies unsupported native input/destination without forwarding %#", async (body, status, error) => {
    const forwarded = vi.fn(); vi.stubGlobal("fetch", forwarded);
    const response = await request(base + "/api/nucleus/encode", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ ok: false, error });
    expect(forwarded).not.toHaveBeenCalled();
  });
  it("does not follow a redirect from a configured field service", async () => {
    const forwarded = vi.fn().mockRejectedValue(new TypeError("Fixture redirect prohibited"));
    vi.stubGlobal("fetch", forwarded);
    const response = await request(base + "/api/nucleus/encode", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
      body: JSON.stringify({ source: "manual", data: "fixture", verifyRoundtrip: true }),
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false });
    expect(forwarded).toHaveBeenCalledWith(
      "https://remote-fixture.example.test/encode", expect.objectContaining({ redirect: "error" }),
    );
  });
});
