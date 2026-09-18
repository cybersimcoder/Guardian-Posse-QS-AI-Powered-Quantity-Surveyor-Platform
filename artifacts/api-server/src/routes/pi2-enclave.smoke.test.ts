import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import express from "express";
import http from "node:http";

vi.mock("@workspace/db", () => ({
  db: { execute: vi.fn().mockResolvedValue({ rows: [] }) },
  pool: { query: vi.fn().mockResolvedValue({ rows: [] }) },
}));

let server: http.Server;
let base = "";

function get(path: string): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(new URL(path, base), res => {
      let text = "";
      res.on("data", chunk => { text += chunk; });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, text }));
    });
    req.on("error", reject);
    req.end();
  });
}

describe("pi2-enclave route — module integrity", () => {
  beforeAll(async () => {
    process.env.SESSION_SECRET = "pi2-enclave-test-secret";
    const router = (await import("./pi2-enclave.js")).default;
    const app = express();
    app.use("/api/pi2-enclave", router);
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });

  afterAll(() => server?.close());

  it("exports a callable (Router)", async () => {
    const mod = await import("./pi2-enclave.js");
    expect(typeof mod.default).toBe("function");
  });

  it("generates a cloud/reverse-proxy-safe script and uses the authenticated bundle route", async () => {
    const r = await get("/api/pi2-enclave/install-script?hubUrl=https%3A%2F%2Fhub.example%2Fapi-server%2Fapi");
    expect(r.status).toBe(200);
    expect(r.text).toContain("HUB_API_BASE='https://hub.example/api-server/api'");
    expect(r.text).toContain("bundle-download?sessionId=${SESSION_ID}&download=1");
    expect(r.text).not.toContain("/bundles/pentest-bundle.tar.gz");
    expect(r.text).toContain('--from-hub="${HUB_API_BASE}"');
    expect(r.text).toContain('--api-key-file="${API_KEY_FILE}"');
    expect(r.text).toContain("API key file must be mode 0400 or 0600");
    expect(r.text).toContain("Local Node API: not installed (remote-Hub mode)");
    expect(r.text).not.toContain('echo "  API:      http://');
  });

  it("rejects shell metacharacters in hubUrl", async () => {
    const r = await get("/api/pi2-enclave/install-script?hubUrl=http%3A%2F%2Fhub.example%2F%24%28id%29");
    expect(r.status).toBe(400);
  });

  it("verifies bundle size and SHA-256 before streaming", async () => {
    const source = await import("node:fs/promises");
    const routeSource = await source.readFile(new URL("./pi2-enclave.ts", import.meta.url), "utf8");
    expect(routeSource).toContain("declaredSize !== actualSize");
    expect(routeSource).toContain("actualHash !== declaredHash");
    expect(routeSource).toContain("Pi2 bundle hash mismatch; refusing to stream");
  });

  it("is mounted once beneath the shared API prefix", async () => {
    const source = await import("node:fs/promises");
    const routeIndex = await source.readFile(new URL("./index.ts", import.meta.url), "utf8");
    expect(routeIndex).toContain('router.use("/pi2-enclave", pi2EnclaveRouter)');
    expect(routeIndex).not.toContain('router.use("/api/pi2-enclave", pi2EnclaveRouter)');
  });

  it("requires enrolled receipt evidence before classifying a fresh node as verified online", async () => {
    const { classifyOperationalNode } = await import("./pi2-enclave.js");
    const now = Date.parse("2026-09-18T20:00:00.000Z");
    const baseNode = {
      node_id: "pi2-field-1",
      role: "field",
      label: "Pi 2",
      status: "online",
      ip_address: "10.0.0.3",
      last_seen: "2026-09-18T19:59:30.000Z",
      registered_at: "2026-09-18T19:00:00.000Z",
      last_verified_seq: null,
      last_verified_receipt_hash: null,
      last_verified_at: null,
      active_key_count: 0,
    };

    expect(classifyOperationalNode(baseNode, now).state).toBe("reachable_unverified");
    expect(classifyOperationalNode({
      ...baseNode,
      last_verified_seq: 41,
      last_verified_receipt_hash: "a".repeat(64),
      last_verified_at: "2026-09-18T19:59:20.000Z",
      active_key_count: 1,
    }, now).state).toBe("verified_online");
  });

  it("never treats an enrolled identity with a stale heartbeat as online", async () => {
    const { classifyOperationalNode } = await import("./pi2-enclave.js");
    const assessment = classifyOperationalNode({
      node_id: "pi2-field-1",
      role: "field",
      label: "Pi 2",
      status: "online",
      ip_address: "10.0.0.3",
      last_seen: "2026-09-18T19:55:00.000Z",
      registered_at: "2026-09-18T19:00:00.000Z",
      last_verified_seq: 41,
      last_verified_receipt_hash: "a".repeat(64),
      last_verified_at: "2026-09-18T19:54:50.000Z",
      active_key_count: 1,
    }, Date.parse("2026-09-18T20:00:00.000Z"));

    expect(assessment.state).toBe("stale");
    expect(assessment.identity).toBe("verified");
  });

  it("allows active action authority only inside a complete approved window", async () => {
    const { assessCampaignAuthorization } = await import("./pi2-enclave.js");
    const assessment = assessCampaignAuthorization({
      campaign_id: "campaign-1",
      campaign_name: "Approved production assessment",
      allowed_hostnames: ["gpcybersecurity.com"],
      mode: "active",
      authorization_confirmed: true,
      authorization_actor: "verified-operator",
      exclusions: ["customer data"],
      window_start: "2026-09-18T19:00:00.000Z",
      window_end: "2026-09-18T21:00:00.000Z",
      stop_conditions: ["unexpected service degradation"],
      approved_techniques: ["tls-audit"],
      status: "approved",
      stopped_reason: null,
      authorization_hash: "a".repeat(64),
      operator_approved: true,
      created_at: "2026-09-18T18:00:00.000Z",
      updated_at: "2026-09-18T18:00:00.000Z",
    }, Date.parse("2026-09-18T20:00:00.000Z"));

    expect(assessment.state).toBe("execution_binding_unavailable");
    expect(assessment.actionAllowed).toBe(false);
  });

  it("blocks active authority when any required limit is missing", async () => {
    const { assessCampaignAuthorization } = await import("./pi2-enclave.js");
    const assessment = assessCampaignAuthorization({
      campaign_id: "campaign-2",
      campaign_name: "Incomplete assessment",
      allowed_hostnames: ["gpcybersecurity.com"],
      mode: "active",
      authorization_confirmed: true,
      authorization_actor: "verified-operator",
      exclusions: [],
      window_start: "2026-09-18T19:00:00.000Z",
      window_end: "2026-09-18T21:00:00.000Z",
      stop_conditions: ["unexpected service degradation"],
      approved_techniques: ["tls-audit"],
      status: "approved",
      stopped_reason: null,
      authorization_hash: "b".repeat(64),
      operator_approved: true,
      created_at: "2026-09-18T18:00:00.000Z",
      updated_at: "2026-09-18T18:00:00.000Z",
    }, Date.parse("2026-09-18T20:00:00.000Z"));

    expect(assessment.state).toBe("incomplete");
    expect(assessment.actionAllowed).toBe(false);
  });
});
