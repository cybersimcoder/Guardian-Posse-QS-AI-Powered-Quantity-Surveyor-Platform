import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import jwt from "jsonwebtoken";
import type { Server } from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("offline Nucleus local-session auth through both Clerk passes", () => {
  let server: Server;
  let base: string;
  let token: string;
  let codec: typeof import("./lib/embeddedCodec.js");
  const syntheticSecret = "offline-nucleus-test-only-signing-secret-not-a-real-key";
  let fixtureRoot: string;

  beforeAll(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SESSION_SECRET", syntheticSecret);
    vi.stubEnv("NUCLEUS_FIELD_CHAIN_KEY", "synthetic-nucleus-stream-key-not-session-key");
    vi.stubEnv("CLERK_SECRET_KEY", "");
    vi.stubEnv("CLERK_PUBLISHABLE_KEY", "");
    fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "gp-offline-governance-read-"));
    vi.stubEnv("SPIDERCLAW_STATE_DIR", path.join(fixtureRoot, "spiderclaw"));
    vi.stubEnv("PCM4_CODEBOOK_REGISTRY_PATH", path.join(fixtureRoot, "codebooks.json"));
    vi.stubEnv("PCM4_CODEBOOK_ACCEPTANCE_PATH", path.join(fixtureRoot, "acceptance.json"));
    // Ensure security's process-local JWT key sees only this synthetic key.
    vi.resetModules();
    const security = await import("./middleware/security.js");
    // Full-app import starts two legacy white-label bootstraps concurrently.
    // Prime their shared fixture table only in the disposable database so the
    // unrelated PostgreSQL catalog race cannot hide Nucleus auth/report checks.
    if (process.env.EPHEMERAL_DATABASE_TESTS === "1") {
      const { pool } = await import("@workspace/db");
      await pool.query(`CREATE TABLE IF NOT EXISTS white_label_workspace_members (
        id SERIAL PRIMARY KEY, partner_slug TEXT NOT NULL, clerk_user_id TEXT, email TEXT,
        role TEXT NOT NULL DEFAULT 'viewer', status TEXT NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CHECK (clerk_user_id IS NOT NULL OR email IS NOT NULL))`);
    }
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

  it("dispatches canonical and legacy signed events without a browser session through both Clerk passes", async () => {
    for (const prefix of ["/api", "/api-server/api"]) {
      for (const namespace of ["nucleus", "neurpac"]) {
        for (const event of ["heartbeat", "receipt"]) {
          const response = await fetch(`${base}${prefix}/${namespace}/field/${event}`, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
          });
          expect(response.status).toBe(400);
          expect(await response.json()).toMatchObject({ ok: false, error: "invalid signed event schema" });
          expect(response.headers.get("location")).toBeNull();
        }
      }
    }
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) =>
      server.close(error => error ? reject(error) : resolve()));
    vi.unstubAllEnvs();
    if (fixtureRoot) fs.rmSync(fixtureRoot, { recursive: true, force: true });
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

  it("explicit offline mode reaches local denials rather than Clerk across API families", async () => {
    const previousMode = process.env.GP_AUTH_MODE;
    vi.stubEnv("GP_AUTH_MODE", "local");
    try {
      for (const prefix of ["/api", "/api-server/api"]) {
        for (const route of [
          "/verigate/relay-status", "/verigate/operational-evidence",
          "/nucleus/codebooks/status", "/spiderclaw/health",
          "/legal-verify/contract-reviews",
        ]) {
          const response = await fetch(base + prefix + route);
          expect(response.status, prefix + route).toBe(401);
          const body = await response.json();
          expect(JSON.stringify(body)).not.toMatch(/publishableKey|secretKey|clerkMiddleware/i);
        }
        const exchange = await fetch(base + prefix + "/auth/clerk-exchange", {
          method: "POST", headers: { "content-type": "application/json" }, body: "{}",
        });
        expect(exchange.status).toBe(401);
      }
    } finally {
      if (previousMode === undefined) delete process.env.GP_AUTH_MODE;
      else process.env.GP_AUTH_MODE = previousMode;
    }
  });

  it.each(["/nucleus/encode", "/nucleus/compress-transfer", "/nucleus/decode"])(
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

  it("admits an authenticated manual encode to validation, not missing-Clerk middleware", async () => {
    const response = await post("/nucleus/encode", {}, token);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false, error: 'Request body must include a "data" field' });
  });

  it("does not collect Mac OS telemetry on a hosted Linux API", async () => {
    const response = await post("/nucleus/encode", { source: "native-host-telemetry", verifyRoundtrip: true }, token);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: "native_mac_loopback_required" });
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

  it.each([false, true])("restores NC2 UTF-8 and NUL bytes without field services when embedded active=%s", async active => {
    const old = { active: codec.embeddedCodec.active, decoderUp: codec.embeddedCodec.decoderUp };
    codec.embeddedCodec.active = active;
    codec.embeddedCodec.decoderUp = active;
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
      expect(codec.embeddedCodec.active).toBe(active);
      expect(codec.embeddedCodec.decoderUp).toBe(active);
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

  it("automatically retains API failures and isolates reports across verified local accounts", async () => {
    const failed = await post("/nucleus/compress-transfer", {}, token);
    expect(failed.status).toBe(400);
    const failure = await failed.json();
    expect(failure.failureReport?.retention).toBe("RETAINED");
    expect(failure.failureReport.document).toMatchObject({
      provenance: "API_OBSERVATION", pcmAcceptance: "UNVERIFIED", effectiveInputBytesPerSecond: null,
    });
    const list = await fetch(`${base}/api/nucleus/failure-reports`, { headers: { authorization: `Bearer ${token}` } });
    expect(list.status).toBe(200);
    const rows = (await list.json()).reports;
    expect(rows.some((r: any) => r.document.observation.attemptId === failure.failureReport.document.observation.attemptId)).toBe(true);
    const { generatePlatformToken } = await import("./middleware/security.js");
    const other = generatePlatformToken("other-report-operator", "other@example.test", "Other Operator", "operator");
    const isolated = await fetch(`${base}/api/nucleus/failure-reports`, { headers: { authorization: `Bearer ${other}` } });
    expect((await isolated.json()).reports).toEqual([]);
    const anonymous = await fetch(`${base}/api/nucleus/failure-reports`);
    expect(anonymous.status).toBe(401);
  });

  it("retains browser observations idempotently and rejects content or owner injection", async () => {
    const observation = {
      attemptId: "12345678-1234-4234-8234-123456789abc", source: "native-host-telemetry",
      codec: "field", operation: "encode", stage: "transport", errorCode: "TRANSPORT_UNAVAILABLE",
      httpStatus: null, durationMs: 123, inputBytes: null, payloadBytes: null, inputSha256: null, payloadSha256: null,
    };
    const first = await post("/nucleus/failure-reports", observation, token);
    expect(first.status).toBe(201);
    const retained = await first.json();
    expect(retained.document.provenance).toBe("BROWSER_OBSERVATION");
    const retry = await post("/nucleus/failure-reports", observation, token);
    expect(await retry.json()).toEqual(retained);
    expect((await post("/nucleus/failure-reports", { ...observation, data: "never retain raw payload" }, token)).status).toBe(400);
    expect((await post("/nucleus/failure-reports", { ...observation, ownerKey: "injected" }, token)).status).toBe(400);
    expect((await post("/nucleus/failure-reports", { ...observation, httpStatus: 500 }, token)).status).toBe(409);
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

  it.each([
    "/spiderclaw/health", "/spiderclaw/governance/journal/verify", "/nucleus/codebooks/status",
  ])("denies anonymous governance read %s before both missing-Clerk passes", async route => {
    for (const prefix of ["/api", "/api-server/api"]) {
      const response = await fetch(`${base}${prefix}${route}`);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: "platform_auth_required" });
    }
  });

  it.each([
    "/spiderclaw/health", "/spiderclaw/governance/journal/verify", "/nucleus/codebooks/status",
  ])("does not turn a codec operator into a governance super-admin for %s", async route => {
    const response = await fetch(`${base}/api${route}`, { headers: { authorization: `Bearer ${token}` } });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: "platform_super_admin_required" });
  });

  it("keeps authenticated native governance reads unavailable on the Linux/cloud host", async () => {
    const security = await import("./middleware/security.js");
    const nativeToken = security.generatePlatformToken(
      "native-read-test", "native-super@example.test", "Native Read Test", "superAdmin",
    );
    for (const route of ["/spiderclaw/health", "/spiderclaw/governance/journal/verify", "/nucleus/codebooks/status"]) {
      const response = await fetch(`${base}/api${route}`, {
        headers: { authorization: `Bearer ${nativeToken}` },
      });
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: "not_found" });
    }
  });

  it.each(["", "test-only-configured-marker"])("serves native read routes with optional Clerk secret %s without key decoration", async key => {
    const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
    const arch = Object.getOwnPropertyDescriptor(process, "arch")!;
    const oldCodec = { active: codec.embeddedCodec.active, encoderUp: codec.embeddedCodec.encoderUp };
    const security = await import("./middleware/security.js");
    const nativeToken = security.generatePlatformToken(
      "local-native-read-fixture", "local-native@example.test", "Fixture", "superAdmin",
    );
    try {
      vi.stubEnv("CLERK_SECRET_KEY", key);
      vi.stubEnv("CLERK_PUBLISHABLE_KEY", "");
      // Make the execution boundary explicit; never contact configured field
      // endpoints while simulating native host eligibility in an HTTP test.
      Object.assign(codec.embeddedCodec, { active: true, encoderUp: true });
      Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
      Object.defineProperty(process, "arch", { ...arch, value: "arm64" });
      for (const route of ["/spiderclaw/health", "/spiderclaw/governance/journal/verify", "/nucleus/codebooks/status"]) {
        const anonymous = await fetch(`${base}/api${route}`);
        expect(anonymous.status).toBe(401);
        expect(await anonymous.json()).toMatchObject({ error: "platform_auth_required" });
        const response = await fetch(`${base}/api${route}`, {
          headers: { authorization: `Bearer ${nativeToken}` },
        });
        expect([200, 409]).toContain(response.status);
        expect(response.headers.get("cache-control")).toBe("private, no-store");
        const body = await response.json() as Record<string, unknown>;
        expect(body.error).toBeUndefined();
        if (route === "/nucleus/codebooks/status") {
          expect(body.codebooks).toEqual([]);
          expect(body.activeCodebook).toBeNull();
        }
      }
      const invalidOperatorCapture = await fetch(`${base}/api/nucleus/encode`, {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ source: "native-host-telemetry" }),
      });
      expect(invalidOperatorCapture.status).toBe(400);
      expect(await invalidOperatorCapture.json()).toMatchObject({ error: "native_capture_requires_server_input_and_roundtrip" });
      const capture = await fetch(`${base}/api/nucleus/encode`, {
        method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${nativeToken}` },
        body: JSON.stringify({ source: "native-host-telemetry", verifyRoundtrip: true }),
      });
      // This harness deliberately has embedded mode, not native field services.
      // Passing auth must not substitute embedded/synthetic execution for a live witness.
      expect(capture.status).toBe(409);
      expect(await capture.json()).toMatchObject({ error: "native_field_roundtrip_requires_field_services" });
    } finally {
      Object.assign(codec.embeddedCodec, oldCodec);
      vi.stubEnv("CLERK_SECRET_KEY", "");
      Object.defineProperty(process, "platform", platform);
      Object.defineProperty(process, "arch", arch);
    }
  });
});

describe("exact offline Nucleus route boundary", () => {
  it.each([
    "/api/nucleus/compress-transfer", "/api/nucleus/decode",
     "/api/nucleus/encode",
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
