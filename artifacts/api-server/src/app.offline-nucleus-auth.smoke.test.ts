import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import type { Server } from "node:http";

describe("offline Nucleus local-session auth through both Clerk passes", () => {
  let server: Server;
  let base: string;
  let token: string;
  let codec: typeof import("./lib/embeddedCodec.js");
  const syntheticSecret = "offline-nucleus-test-only-signing-secret-not-a-real-key";

  beforeAll(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SESSION_SECRET", syntheticSecret);
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("CLERK_PUBLISHABLE_KEY", "");
    // Ensure security's process-local JWT key sees only this synthetic key.
    vi.resetModules();
    const security = await import("./middleware/security.js");
    token = security.generatePlatformToken(
      "offline-codec-operator", "codec-operator@example.test", "Test Operator", "operator",
    );
    codec = await import("./lib/embeddedCodec.js");
    const { default: app } = await import("./app.js");
    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
      server.once("error", reject);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server not listening");
    base = `http://127.0.0.1:${address.port}`;
  }, 120000);

  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) =>
      server.close(error => error ? reject(error) : resolve()));
    vi.unstubAllEnvs();
  });

  function post(route: string, body: unknown, bearer?: string, cookie?: string) {
    return fetch(`${base}/api${route}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  it.each(["/nucleus/compress-transfer", "/nucleus/decode"])(
    "denies anonymous %s with 401 rather than missing-Clerk 500", async route => {
      const response = await post(route, {});
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: "platform_auth_required" });
    },
  );

  it("rejects forged, expired, wrong-key and non-platform tokens", async () => {
    const claims = {
      sub: "not-an-operator", email: "invalid@example.test", role: "operator", source: "platform",
    };
    const invalid = [
      "not-a-token",
      jwt.sign(claims, "a-different-synthetic-key"),
      jwt.sign(claims, syntheticSecret, { expiresIn: -1 }),
      jwt.sign({ ...claims, source: "clerk" }, syntheticSecret),
    ];
    for (const badToken of invalid) {
      const response = await post("/nucleus/compress-transfer", { data: "test" }, badToken);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: "platform_token_invalid" });
    }
  });

  it("rejects cookie/bearer identity mixing", async () => {
    const response = await post("/nucleus/compress-transfer", { data: "test" }, token, "__session=other");
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "platform_cookie_isolation_required" });
  });

  it("routes local agent evidence through both Clerk passes without anonymous access", async () => {
    const read = await fetch(`${base}/api/platform/hub-governor/agent-evidence`);
    expect(read.status).toBe(401);
    expect(await read.json()).toMatchObject({ error: "platform_auth_required" });
    const write = await post("/platform/hub-governor/agent-evidence", { confirmed: true });
    expect(write.status).toBe(401);
    const forged = await post("/platform/hub-governor/agent-evidence", { confirmed: true }, "not-a-token");
    expect(forged.status).toBe(401);
    const mixed = await post("/platform/hub-governor/agent-evidence", { confirmed: true }, token, "fake=cookie");
    expect(mixed.status).toBe(401);
  });

  it("denies viewer collection and rejects supplied identities or fabricated results", async () => {
    const security = await import("./middleware/security.js");
    const viewer = security.generatePlatformToken("test-viewer", "viewer@example.test", "Viewer", "viewer");
    expect((await post("/platform/hub-governor/agent-evidence", { confirmed: true }, viewer)).status).toBe(403);
    expect((await post("/platform/hub-governor/agent-evidence", {
      confirmed: true, ownerScope: "someone-else", agentId: "GPGV-12", status: "passed",
    }, token)).status).toBe(400);
  });

  it("does not collect native Mac evidence on the cloud Linux test host", async () => {
    const response = await post("/platform/hub-governor/agent-evidence", { confirmed: true }, token);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "native_mac_hub_required" });
  });

  it("routes exact local learning reads through both Clerk passes without granting anonymous access", async () => {
    for (const suffix of ["candidates", "posture-packs", "targets", "compression-trials", "bundle-census"]) {
      const response = await fetch(`${base}/api/platform/hub-governor/learning/${suffix}`);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: "platform_auth_required" });
    }
  });

  it("denies local learning cookie mixing and non-administrator writes before touching records", async () => {
    const security = await import("./middleware/security.js");
    const viewer = security.generatePlatformToken("learning-test-viewer", "viewer@example.test", "Viewer", "viewer");
    const mixed = await post("/platform/hub-governor/learning/posture-packs", {}, token, "fake=cookie");
    expect(mixed.status).toBe(401);
    expect((await post("/platform/hub-governor/learning/candidates/glc_a/review", { disposition: "rejected" }, viewer)).status).toBe(403);
    expect((await post("/platform/hub-governor/learning/posture-packs", { candidateId: "glc_a", targetId: "other" }, viewer)).status).toBe(403);
  });

  it("restores UTF-8 and NUL bytes with field-service mode inactive, without activating it", async () => {
    const old = { active: codec.embeddedCodec.active, decoderUp: codec.embeddedCodec.decoderUp };
    codec.embeddedCodec.active = false;
    codec.embeddedCodec.decoderUp = false;
    try {
      const data = "NC2 disposable source test.\n".repeat(32) + "café 日本語 🛡️\0Odd-tail!";
      const encode = await post("/nucleus/compress-transfer", {
        data, label: "gp-hub-qualification-source-test",
      }, token);
      expect(encode.status).toBe(200);
      const encoded = await encode.json();
      expect(encoded.algorithm).toBe("nc2-lz77-v2");
      expect(encoded.originalBytes).toBe(Buffer.byteLength(data));
      const decode = await post("/nucleus/decode", {
        mode: "nc2", compressed: encoded.compressed,
      }, token);
      expect(decode.status).toBe(200);
      const decoded = await decode.json();
      expect(decoded.ok).toBe(true);
      expect(Buffer.from(decoded.data)).toEqual(Buffer.from(data));
      expect(codec.embeddedCodec.active).toBe(false);
      expect(codec.embeddedCodec.decoderUp).toBe(false);
    } finally {
      Object.assign(codec.embeddedCodec, old);
    }
  });

  it("rejects malformed NC2 rather than returning permissive restoration", async () => {
    for (const compressed of ["!!!!", "/gAB", "/gABCg=="]) {
      const response = await post("/nucleus/decode", { mode: "nc2", compressed }, token);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: "invalid_or_oversized_nc2_payload" });
    }
  });

  it("leaves hosted Clerk decoration unchanged when a key is configured", async () => {
    const { handleOfflineNucleusAuth } = await import("./middleware/offlineNucleusAuth.js");
    vi.stubEnv("CLERK_SECRET_KEY", "test-only-configured-marker");
    try {
      expect(handleOfflineNucleusAuth(
        { method: "POST", originalUrl: "/api/nucleus/decode" } as any, {} as any, vi.fn(),
      )).toBe(false);
    } finally {
      vi.stubEnv("CLERK_SECRET_KEY", "");
    }
  });
});

describe("exact offline Nucleus route boundary", () => {
  it.each([
    "/api/nucleus/compress-transfer", "/api/nucleus/decode",
    "/api-server/api/nucleus/decode", "/api/nucleus/decode?test=1",
  ])("matches only intended POST %s", async url => {
    const { isOfflineNucleusCodecPath } = await import("./middleware/offlineNucleusAuth.js");
    expect(isOfflineNucleusCodecPath("POST", url)).toBe(true);
  });
  it.each([
    ["GET", "/api/nucleus/decode"], ["DELETE", "/api/nucleus/decode"],
    ["POST", "/api/nucleus/decode/"], ["POST", "/api/nucleus/decode/private"],
    ["POST", "/api/nucleus/field-server/start"], ["POST", "/api/nucleus/session/reset"],
    ["POST", "/api/nucleus/%64ecode"], ["POST", "/api/nucleus//decode"],
    ["POST", "/api/spiderclaw/agent/command/execute"],
  ])("does not broaden access for %s %s", async (method, url) => {
    const { isOfflineNucleusCodecPath } = await import("./middleware/offlineNucleusAuth.js");
    expect(isOfflineNucleusCodecPath(method, url)).toBe(false);
  });
});
