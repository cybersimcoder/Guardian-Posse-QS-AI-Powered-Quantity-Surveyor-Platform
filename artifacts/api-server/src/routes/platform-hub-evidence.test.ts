import http, { type Server } from "node:http";
import type { AddressInfo } from "node:net";
import express, { type NextFunction, type Request, type Response } from "express";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const state: {
  missing: Set<string>;
  fail: boolean;
  failSource: "nucleus" | "inference" | null;
  nodes: Record<string, unknown>[];
  events: Record<string, unknown>[];
  nodeTotal: number;
  eventTotal: number;
} = {
  missing: new Set(),
  fail: false,
  failSource: null,
  nodes: [],
  events: [],
  nodeTotal: 0,
  eventTotal: 0,
};

const query = vi.fn(async (sql: string) => {
  if (state.fail) throw new Error("database details must not escape");
  if (
    (state.failSource === "nucleus" && sql.includes("FROM nucleus_field_nodes")) ||
    (state.failSource === "inference" && sql.includes("FROM sc_inference_audit"))
  ) {
    throw new Error("SECRET_SOURCE_QUERY_FAILURE");
  }
  if (sql.includes("to_regclass")) {
    return { rows: [{
      nodes: state.missing.has("nodes") ? null : "nucleus_field_nodes",
      receipts: state.missing.has("receipts") ? null : "nucleus_field_receipts",
      credentials: state.missing.has("credentials") ? null : "nucleus_field_credentials",
      inference: state.missing.has("inference") ? null : "sc_inference_audit",
    }] };
  }
  if (sql.includes("COUNT(*)") && sql.includes("nucleus_field_nodes")) {
    return { rows: [{ total: String(state.nodeTotal) }] };
  }
  if (sql.includes("COUNT(*)") && sql.includes("sc_inference_audit")) {
    return { rows: [{ total: String(state.eventTotal) }] };
  }
  if (sql.includes("FROM nucleus_field_nodes")) return { rows: state.nodes };
  if (sql.includes("FROM sc_inference_audit")) return { rows: state.events };
  throw new Error("unexpected test query");
});
const verifyReceipt = vi.fn();

vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: (req: Request, res: Response, next: NextFunction) => {
    if (!req.header("x-platform-user")) return res.status(401).json({ error: "platform_auth_required" });
    next();
  },
  requirePlatformAdmin: (req: Request, res: Response, next: NextFunction) =>
    ["admin", "superAdmin"].includes(req.header("x-platform-role") ?? "")
      ? next()
      : res.status(403).json({ error: "platform_admin_required" }),
}));
vi.mock("../lib/nucleusFieldReceiptVerification.js", () => ({
  verifyNucleusFieldReceipt: verifyReceipt,
}));

const {
  default: router,
  createPlatformHubEvidenceRouter,
  isMacLocalHubEvidenceAccessAllowed,
} = await import("./platform-hub-evidence.js");
let server: Server;
let baseUrl = "";
const ready = new Promise<void>((resolve) => {
  const app = express();
  app.use(createPlatformHubEvidenceRouter(() => true));
  app.use("/host-guard", router);
  server = http.createServer(app);
  server.listen(0, "127.0.0.1", () => {
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    resolve();
  });
});

beforeEach(() => {
  state.missing = new Set();
  state.fail = false;
  state.failSource = null;
  state.nodes = [];
  state.events = [];
  state.nodeTotal = 0;
  state.eventTotal = 0;
  query.mockClear();
  verifyReceipt.mockReset();
  verifyReceipt.mockResolvedValue({ status: "unknown" });
});

afterAll(async () => {
  await ready;
  await new Promise<void>((resolve, reject) =>
    server.close(error => error ? reject(error) : resolve()));
});

async function get(
  role?: string,
  authenticated = role !== undefined,
  path = "/platform/hub-evidence",
) {
  await ready;
  const headers: Record<string, string> = {};
  if (authenticated) headers["x-platform-user"] = "test-user";
  if (role) headers["x-platform-role"] = role;
  return fetch(`${baseUrl}${path}`, { headers });
}

describe("GET /platform/hub-evidence", () => {
  it("allows only Darwin with local commands enabled and a loopback address", () => {
    for (const address of ["127.0.0.1", "127.9.8.7", "::1", "::ffff:127.0.0.1", "::ffff:7f00:1"]) {
      expect(isMacLocalHubEvidenceAccessAllowed("darwin", "1", address)).toBe(true);
    }
    expect(isMacLocalHubEvidenceAccessAllowed("linux", "1", "127.0.0.1")).toBe(false);
    expect(isMacLocalHubEvidenceAccessAllowed("darwin", "0", "127.0.0.1")).toBe(false);
    expect(isMacLocalHubEvidenceAccessAllowed("darwin", undefined, "::1")).toBe(false);
    expect(isMacLocalHubEvidenceAccessAllowed("darwin", "1", "192.168.1.20")).toBe(false);
    expect(isMacLocalHubEvidenceAccessAllowed("darwin", "1", "::ffff:192.168.1.20")).toBe(false);
  });

  it("allows installation administrators to read telemetry without granting operator access", async () => {
    expect((await get(undefined, false)).status).toBe(401);
    expect((await get("operator")).status).toBe(403);
    expect((await get("viewer")).status).toBe(403);
    expect((await get("admin")).status).toBe(200);
    expect((await get("superAdmin")).status).toBe(200);
  });

  it("returns bounded, categorized evidence without identifiers or source text", async () => {
    verifyReceipt.mockResolvedValue({
      status: "verified",
      receipt: { failedBlocks: ["failed-block-id"], chainValid: true, compressionRatio: 0.42 },
    });
    state.nodes = [{
      mode: "encoder",
      active: true,
      lastHeartbeatAt: new Date(),
      sessionsTotal: "5",
      blocksTotal: "29",
      receiptId: "secret-receipt-id",
      type: "ENCODER-CRTA",
      eventTs: new Date("2026-01-02T03:04:05.000Z"),
      failedBlocks: ["failed-block-id"],
      chainValid: true,
      compressionRatio: 0.42,
      nodeId: "secret-node-id",
      nodeLabel: "secret-node-label",
      owner_email: "secret@example.test",
      public_key_fingerprint: "secret-fingerprint",
      node_signature: "secret-key",
      raw_payload: "secret-hash-prompt-response",
    }];
    state.nodeTotal = 103;
    state.events = [{
      createdAt: new Date("2026-01-03T03:04:05.000Z"),
      route: "sc-command-agent/propose secret-raw-route",
      flagged: true,
      durationMs: 120,
      tokenCount: 42,
      user_label: "secret-user-label",
      model: "secret-model",
      prompt_hash: "secret-prompt-hash",
      response_hash: "secret-response-hash",
      prompt: "secret-prompt",
      response: "secret-response",
    }];
    state.eventTotal = 25;

    const response = await get("superAdmin");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      nucleus: {
        state: "available",
        totalNodes: 103,
        truncated: true,
        nodes: [{
          role: "encoder",
          active: true,
          heartbeatStatus: "recent",
          sessionsTotal: 5,
          blocksTotal: 29,
          latestReceipt: {
            type: "ENCODER-CRTA",
            verification: "verified",
            failedBlocksCount: 1,
            chainValid: true,
            compressionRatio: 0.42,
          },
        }],
      },
      inference: {
        state: "available",
        total: 25,
        events: [{
          kind: "command-proposer",
          flagged: true,
          durationMs: 120,
          tokenCount: 42,
        }],
      },
    });
    expect(typeof body.capturedAt).toBe("string");
    expect(verifyReceipt).toHaveBeenCalledWith("secret-receipt-id");
    expect(query.mock.calls.some(([sql]) => sql.includes("FROM nucleus_field_nodes") && sql.includes("LIMIT 100"))).toBe(true);
    expect(query.mock.calls.some(([sql]) => sql.includes("FROM sc_inference_audit") && sql.includes("LIMIT 20"))).toBe(true);
    const serialized = JSON.stringify(body);
    for (const forbidden of [
      "secret-receipt-id", "secret-node-id", "secret-node-label", "secret@example.test",
      "secret-fingerprint", "secret-key", "secret-hash", "secret-raw-route",
      "secret-user-label", "secret-model", "secret-prompt", "secret-response",
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it("reports missing tables as unavailable instead of treating them as empty", async () => {
    state.missing = new Set(["nodes", "inference"]);
    const response = await get("superAdmin");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      nucleus: { state: "unavailable", totalNodes: null, truncated: false, nodes: [] },
      inference: { state: "unavailable", total: null, events: [] },
    });
    expect(query.mock.calls.some(([sql]) => sql.includes("COUNT(*)"))).toBe(false);
  });

  it("isolates source read failures and keeps the other source available", async () => {
    state.failSource = "nucleus";
    let response = await get("superAdmin");
    expect(response.status).toBe(200);
    let body = await response.json();
    expect(body.nucleus).toEqual({
      state: "unavailable",
      totalNodes: null,
      truncated: false,
      nodes: [],
    });
    expect(body.inference).toEqual({ state: "available", total: 0, events: [] });
    expect(JSON.stringify(body)).not.toContain("SECRET_SOURCE_QUERY_FAILURE");

    state.failSource = "inference";
    state.nodes = [{ mode: "encoder", active: true, lastHeartbeatAt: new Date() }];
    state.nodeTotal = 1;
    response = await get("superAdmin");
    expect(response.status).toBe(200);
    body = await response.json();
    expect(body.nucleus).toMatchObject({ state: "available", totalNodes: 1, nodes: [{ role: "encoder" }] });
    expect(body.inference).toEqual({ state: "unavailable", total: null, events: [] });
    expect(JSON.stringify(body)).not.toContain("SECRET_SOURCE_QUERY_FAILURE");
  });

  it("returns a generic 503 for unexpected database errors", async () => {
    state.fail = true;
    const response = await get("superAdmin");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "hub_evidence_unavailable" });
  });

  it("fails closed at the endpoint without DB reads and applies the host guard after auth", async () => {
    const previousFlag = process.env.SPIDERCLAW_LOCAL_COMMANDS;
    process.env.SPIDERCLAW_LOCAL_COMMANDS = "0";
    query.mockClear();
    try {
      expect((await get(undefined, false, "/host-guard/platform/hub-evidence")).status).toBe(401);
      expect((await get("operator", true, "/host-guard/platform/hub-evidence")).status).toBe(403);
      expect((await get("admin", true, "/host-guard/platform/hub-evidence")).status).toBe(404);
      const response = await get("superAdmin", true, "/host-guard/platform/hub-evidence");
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "not_found" });
      expect(query).not.toHaveBeenCalled();
    } finally {
      if (previousFlag === undefined) delete process.env.SPIDERCLAW_LOCAL_COMMANDS;
      else process.env.SPIDERCLAW_LOCAL_COMMANDS = previousFlag;
    }
  });
});