// ── Smoke guard: relay routes ─────────────────────────────────────────────────
//
// Only liveness is public. Relay identity, posture, callback paths, and
// upstream proxy data all require an authenticated identity.

import { describe, it, expect, afterAll, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import relayRouter, { bartrBarnPayloadHash, bartrBarnReceiptTag } from "./relay.js";
import { generateToken } from "../middleware/security.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", relayRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => {
    server = s;
    baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    resolve();
  });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) =>
    server?.close(e => (e ? reject(e) : resolve())),
  );
});

async function request(path: string, init?: RequestInit): Promise<{ status: number }> {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${path}`, init)).status };
}

describe("relay routes — boundary smoke", () => {
  it("GET /relay/health → 200", async () => {
    expect((await request("/relay/health")).status).toBe(200);
  });

  it("publishes the hash-only BartrBarn receipt contract", async () => {
    await serverReady;
    const response = await fetch(`${baseUrl}/relay/bartrbarn/contract`);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.version).toBe("bartrbarn-receipt-v1");
    expect(body.evidenceEffect).toBe("governance_evidence_only");
    expect(body.complianceEffect).toBe("none");
  });

  it("hides sensitive relay posture and identity from anonymous callers", async () => {
    expect((await request("/relay/status")).status).toBe(401);
    expect((await request("/relay/identity")).status).toBe(401);
  });

  it("rejects unsigned callback writes before they can reach project data", async () => {
    const response = await request("/qs/agent-result", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ task_id: "job-1", project_id: 1, tenant_id: "owner@example.com" }),
    });
    expect([401, 503]).toContain(response.status);
  });

  it("rejects unsigned BartrBarn receipts before persistence", async () => {
    const response = await request("/relay/bartrbarn/receipt", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenant_id: "owner@example.com" }),
    });
    expect([401, 503]).toContain(response.status);
  });

  it("binds BartrBarn tags to canonical lifecycle facts and predecessor", () => {
    const payloadSha256 = bartrBarnPayloadHash({
      tenantId: "owner@example.com",
      tradeId: "trade-1",
      eventId: "event-1",
      eventType: "listing.created",
      tradeState: "listed",
      itemFingerprint: "a".repeat(64),
      valuationSnapshotHash: null,
      receiptId: "receipt-1",
      issuedAt: "2026-09-02T14:00:00.000Z",
      prevReceiptTag: null,
    });
    const genesisTag = bartrBarnReceiptTag(payloadSha256, null);
    const chainedTag = bartrBarnReceiptTag(payloadSha256, "b".repeat(64));
    expect(payloadSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(genesisTag).toMatch(/^[a-f0-9]{64}$/);
    expect(chainedTag).not.toBe(genesisTag);
  });

  it("requires a user session for GP proxy data reads", async () => {
    expect((await request("/relay/gp/portfolio")).status).toBe(401);
  });

  it("gates the fixed GP catalog to admins and never fetches upstream for metadata or unknown paths", async () => {
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "");
    vi.stubEnv("KOJIE_API_KEY", "unrelated-kojie-key");
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "gp-readonly-v2");
    const originalFetch = globalThis.fetch;
    let gpFetches = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith("https://gpcybersecurity.com/")) {
        gpFetches += 1;
        throw new Error("must not fetch GP for catalog or unknown paths");
      }
      return originalFetch(input, init);
    });
    try {
      expect((await request("/relay/gp/services")).status).toBe(401);
      const userToken = generateToken("user@example.com", false);
      expect((await request("/relay/gp/services", {
        headers: { authorization: `Bearer ${userToken}` },
      })).status).toBe(403);

      const adminToken = generateToken("admin@example.com", true);
      await serverReady;
      const catalogResponse = await fetch(`${baseUrl}/relay/gp/services`, {
        headers: { authorization: `Bearer ${adminToken}` },
      });
      const catalog = await catalogResponse.json();
      expect(catalogResponse.status).toBe(200);
      expect(catalog.contractVersion).toBe("gp-readonly-v2");
      expect(catalog.protocol).toBe("gp-readonly-v2");
      expect(catalog.readOnly).toBe(true);
      expect(catalog.services).toHaveLength(10);
      expect(catalog.services.every((entry: any) => entry.path.startsWith("/relay/gp/"))).toBe(true);
      expect(catalog.services.slice(0, 5).every((entry: any) =>
        entry.capabilityState === "key_missing" && entry.protocol === "legacy-hmac",
      )).toBe(true);
      expect(catalog.services.slice(5).every((entry: any) =>
        entry.capabilityState === "configuration_required" && entry.protocol === "gp-readonly-v2",
      )).toBe(true);
      expect(JSON.stringify(catalog)).not.toContain("test-secret");

      expect((await request("/relay/gp/not-enumerated", {
        headers: { authorization: `Bearer ${adminToken}` },
      })).status).toBe(404);
      expect(gpFetches).toBe(0);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it("reports local v2 configuration for the five expansion services without probing upstream", async () => {
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "private-read-key");
    vi.stubEnv("KOJIE_API_KEY", "unrelated-kojie-key");
    vi.stubEnv("GP_RELAY_ID", "relay-test");
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "gp-readonly-v2");
    const originalFetch = globalThis.fetch;
    let gpFetches = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith("https://gpcybersecurity.com/")) {
        gpFetches += 1;
        throw new Error("catalog must not probe GP");
      }
      return originalFetch(input, init);
    });
    try {
      await serverReady;
      const response = await fetch(`${baseUrl}/relay/gp/services`, {
        headers: { authorization: `Bearer ${generateToken("admin@example.com", true)}` },
      });
      const catalog = await response.json();
      expect(response.status).toBe(200);
      expect(catalog.protocol).toBe("gp-readonly-v2");
      expect(catalog.services.slice(0, 5).every((entry: any) =>
        entry.protocol === "legacy-hmac" && entry.capabilityState === "legacy_read_configured",
      )).toBe(true);
      expect(catalog.services.slice(5).every((entry: any) =>
        entry.protocol === "gp-readonly-v2" && entry.capabilityState === "gp_readonly_v2_configured",
      )).toBe(true);
      expect(JSON.stringify(catalog)).not.toContain("private-read-key");
      expect(JSON.stringify(catalog)).not.toContain("unrelated-kojie-key");
      expect(gpFetches).toBe(0);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
