import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("@workspace/db", () => ({ db: {}, auditLogsTable: {}, pool: { query: vi.fn() } }));
vi.mock("../services/pcm4CodebookRegistry.js", () => ({ pcm4CodebookRegistry: {} }));
vi.mock("../services/pcm4CodebookAcceptance.js", () => ({ pcm4CodebookAcceptanceRegistry: {} }));
vi.mock("../lib/embeddedCodec.js", () => ({
  embeddedCodec: { active: false, encoderUp: false },
  nc2Encode: vi.fn(), nc2Decode: vi.fn(), nc2DecodeStrict: vi.fn(),
}));
describe("owner-scoped automatic bandwidth readback", () => {
  let server: Server, base: string, bearer: string, other: string;
  const request = globalThis.fetch;
  const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
  const arch = Object.getOwnPropertyDescriptor(process, "arch")!;
  beforeAll(async () => {
    vi.stubEnv("SESSION_SECRET", "isolated-bandwidth-fixture-secret");
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("NUCLEUS_ENCODER_URL", "http://127.0.0.1:7340");
    vi.stubEnv("NUCLEUS_DECODER_URL", "http://127.0.0.1:7341");
    const { generatePlatformToken } = await import("../middleware/security");
    bearer = generatePlatformToken("bandwidth-a", "a@example.test", "Fixture A", "superAdmin");
    other = generatePlatformToken("bandwidth-b", "b@example.test", "Fixture B", "superAdmin");
    Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
    Object.defineProperty(process, "arch", { ...arch, value: "arm64" });
    const { default: router } = await import("./nucleus-proxy");
    const app = express(); app.use(express.json()); app.use("/api", router);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(async () => {
    vi.unstubAllEnvs(); vi.unstubAllGlobals();
    Object.defineProperty(process, "platform", platform); Object.defineProperty(process, "arch", arch);
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  const read = (token?: string) => request(base + "/api/nucleus/bandwidth-measurement", {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  it("denies unauthenticated reads", async () => { expect((await read()).status).toBe(401); });
  it("automatically exposes a successful native proxy observation only to the same owner", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ok: true, source: "native-host-telemetry", originalBytes: 100,
      roundtrip: { verified: true, exactBytes: true, chainValid: true,
        inputSha256: "a".repeat(64), restoredSha256: "a".repeat(64), payloadSha256: "b".repeat(64),
        applicationPayloadBytes: 200, netPayloadSavingsPercent: -100 },
      receipt: { sourceReceiptId: "encoder-fixture" }, decoderReceipt: { sourceReceiptId: "decoder-fixture" },
    }), { status: 200, headers: { "content-type": "application/json" } })));
    const response = await request(base + "/api/nucleus/encode", {
      method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${bearer}` },
      body: JSON.stringify({ source: "native-host-telemetry", verifyRoundtrip: true }),
    });
    expect(response.status).toBe(200);
    const mine = await read(bearer);
    expect(mine.headers.get("cache-control")).toBe("private, no-store");
    expect(await mine.json()).toMatchObject({
      status: "recent", storage: "process-memory",
      measurement: { inputBytes: 100, applicationPayloadBytes: 200, wireBytes: null, pcmAcceptance: "UNVERIFIED" },
    });
    expect(await (await read(other)).json()).toMatchObject({ status: "unavailable", measurement: null });
  });
});
