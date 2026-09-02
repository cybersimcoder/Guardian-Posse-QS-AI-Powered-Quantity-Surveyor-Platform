// ── Smoke guard: relay routes ─────────────────────────────────────────────────
//
// Only liveness is public. Relay identity, posture, callback paths, and
// upstream proxy data all require an authenticated identity.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import relayRouter, { bartrBarnPayloadHash, bartrBarnReceiptTag } from "./relay.js";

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
});
