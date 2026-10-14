import express from "express";
import { request as httpRequest, type Server } from "node:http";
import os from "node:os";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({ db: {}, auditLogsTable: {} }));
vi.mock("../services/pcm4CodebookRegistry.js", () => ({ pcm4CodebookRegistry: {} }));
vi.mock("../services/pcm4CodebookAcceptance.js", () => ({ pcm4CodebookAcceptanceRegistry: {} }));
vi.mock("../lib/embeddedCodec.js", () => ({
  embeddedCodec: { active: false, encoderUp: false },
  nc2Encode: vi.fn(), nc2Decode: vi.fn(), nc2DecodeStrict: vi.fn(),
}));

describe("native capture request boundary before any field request", () => {
  let server: Server, base: string, bearer: string, operatorBearer: string, humanOperatorBearer: string;
  const request = globalThis.fetch;
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  const arch = Object.getOwnPropertyDescriptor(process, "arch")!;
  beforeAll(async () => {
    vi.stubEnv("SESSION_SECRET", "isolated-native-egress-fixture-secret");
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("NUCLEUS_ENCODER_URL", "https://remote-fixture.example.test");
    vi.stubEnv("NUCLEUS_DECODER_URL", "http://127.0.0.1:7341");
    vi.stubEnv("GP_AUTH_MODE", "local");
    vi.stubEnv("GP_LOCAL_OPERATOR_ACCESS", "loopback");
    for (const key of ["REPL_ID", "REPLIT_DEV_DOMAIN", "REPLIT_DEPLOYMENT"]) vi.stubEnv(key, "");
    const { generatePlatformToken, generateLocalOperatorToken } = await import("../middleware/security.js");
    bearer = generatePlatformToken("fixture", "fixture@example.test", "Fixture", "superAdmin");
    const { default: router } = await import("./nucleus-proxy.js");
    Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
    Object.defineProperty(process, "arch", { ...arch, value: "arm64" });
    vi.spyOn(os, "platform").mockReturnValue("darwin");
    vi.spyOn(os, "arch").mockReturnValue("arm64");
    const { localOperatorUser } = await import("../lib/localOperatorAccess.js");
    operatorBearer = generateLocalOperatorToken(localOperatorUser("f5fcc42a-6adc-42ba-bf4a-441fc5665c6c"));
    humanOperatorBearer = generatePlatformToken("ordinary", "ordinary@example.test", "Ordinary", "operator");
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
    vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals();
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
  it("admits the installation operator only as far as the unchanged field-destination gate", async () => {
    const forwarded = vi.fn(); vi.stubGlobal("fetch", forwarded);
    // Even optional hosted configuration must not select Clerk for this native authority.
    vi.stubEnv("CLERK_SECRET_KEY", "partial-hosted-fixture-configuration");
    try {
      const response = await request(base + "/api/nucleus/encode", {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${operatorBearer}` },
        body: JSON.stringify({ source: "native-host-telemetry", verifyRoundtrip: true }),
      });
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({ error: "native_loopback_field_services_required" });
      expect(forwarded).not.toHaveBeenCalled();
    } finally { vi.stubEnv("CLERK_SECRET_KEY", ""); }
  });
  it.each([
    { source: "native-host-telemetry" },
    { source: "native-host-telemetry", verifyRoundtrip: true, data: "synthetic input is not native" },
  ])("keeps server-input and roundtrip requirements for installation captures %#", async body => {
    const forwarded = vi.fn(); vi.stubGlobal("fetch", forwarded);
    const response = await request(base + "/api/nucleus/encode", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${operatorBearer}` },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "native_capture_requires_server_input_and_roundtrip" });
    expect(forwarded).not.toHaveBeenCalled();
  });
  it.each([
    ["ordinary account", () => humanOperatorBearer, {}, 403],
    ["tampered installation token", () => operatorBearer + "tampered", {}, 401],
    ["forwarded request", () => operatorBearer, { "x-forwarded-for": "127.0.0.1" }, 403],
    ["hostile origin", () => operatorBearer, { origin: "https://hostile.example.test" }, 403],
    ["non-loopback Host", () => operatorBearer, { host: "office.example.test" }, 403],
    ["cookie-bearing request", () => operatorBearer, { cookie: "untrusted=fixture" }, 401],
  ] as const)("denies %s without contacting a field service", async (_label, token, extra, status) => {
    const forwarded = vi.fn(); vi.stubGlobal("fetch", forwarded);
    // Raw HTTP preserves the Host header being tested; Fetch may normalize it.
    const responseStatus = await new Promise<number>((resolve, reject) => {
      const outgoing = httpRequest(base + "/api/nucleus/encode", {
        method: "POST", headers: {
          "content-type": "application/json", authorization: `Bearer ${token()}`, ...extra,
        },
      }, response => {
        response.resume();
        response.once("end", () => resolve(response.statusCode ?? 0));
        response.once("error", reject);
      });
      outgoing.once("error", reject);
      outgoing.end(JSON.stringify({ source: "native-host-telemetry", verifyRoundtrip: true }));
    });
    expect(responseStatus).toBe(status);
    expect(forwarded).not.toHaveBeenCalled();
  });
  it.each(["GP_LOCAL_OPERATOR_ACCESS", "REPL_ID"] as const)(
    "denies installation authority when %s disables native-local eligibility", async key => {
      const forwarded = vi.fn(); vi.stubGlobal("fetch", forwarded);
      vi.stubEnv(key, key === "REPL_ID" ? "hosted-fixture" : "disabled");
      try {
        const response = await request(base + "/api/nucleus/encode", {
          method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${operatorBearer}` },
          body: JSON.stringify({ source: "native-host-telemetry", verifyRoundtrip: true }),
        });
        expect(response.status).toBe(403);
        expect(forwarded).not.toHaveBeenCalled();
      } finally {
        vi.stubEnv(key, key === "REPL_ID" ? "" : "loopback");
      }
    },
  );
});
