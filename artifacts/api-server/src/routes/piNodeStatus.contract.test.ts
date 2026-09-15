// ─── Contract: /api/pi-node/status response shape ────────────────────────────
//
// WHAT THIS PROVES
// ────────────────
// The PiNodeStatusData interface in guardian-qs/src/pages/hub.tsx declares the
// exact shape the PiNodeStatusCard component expects from GET /api/pi-node/status.
// A silent rename (e.g. hardware.hwTier → hardware.tier) would blank the
// homepage without any TypeScript error since the frontend fetch is untyped at
// runtime.
//
// This contract test boots the real pi-node-status router against a mocked `fs`
// module and verifies:
//   A. Full-data response: all required top-level and nested fields are present
//      with the correct types.
//   B. Empty-Pi response: every nullable field is null; ok is still true;
//      dataQuality flags all sources as false.
//   C. Patch recency badge: green / amber / red logic is exercised correctly.
//
// MOCKING STRATEGY
// ────────────────
// vi.hoisted() creates stable mock-function references that are shared across
// all suites.  The vi.mock("fs") factory closes over those same references so
// every import of "fs" — inside the router and inside the test file — sees the
// same vi.fn() instances throughout the entire test run.

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

// ── Stable mock-function references (must be hoisted before any import) ───────
const mockReadFileSync = vi.hoisted(() => vi.fn());
const mockReaddirSync  = vi.hoisted(() => vi.fn());
const mockExistsSync   = vi.hoisted(() => vi.fn());

// ── fs mock — factory closes over the hoisted vi.fn() instances ───────────────
vi.mock("fs", async (importOriginal) => {
  const original = await importOriginal<typeof import("fs")>();
  return {
    ...original,
    default: {
      ...(original as any).default,
      readFileSync: mockReadFileSync,
      readdirSync:  mockReaddirSync,
      existsSync:   mockExistsSync,
    },
    readFileSync: mockReadFileSync,
    readdirSync:  mockReaddirSync,
    existsSync:   mockExistsSync,
  };
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function bootServer(): Promise<{ server: http.Server; base: string }> {
  const express = (await import("express")).default;
  const { default: piNodeRouter } = await import("./pi-node-status.js");

  const app = express();
  app.use(express.json());
  // Replicate production mount: app.use("/api", router) + router.use("/pi-node", piNodeStatusRouter)
  // Routes in pi-node-status.ts are relative to "/pi-node" (e.g. "/status", "/fleet", "/heartbeat").
  const outerRouter = express.Router();
  outerRouter.use("/pi-node", piNodeRouter);
  app.use("/api", outerRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, base };
}

function closeServer(s: http.Server): Promise<void> {
  return new Promise<void>((res, rej) => s.close((e) => (e ? rej(e) : res())));
}

// PiNodeStatusData — mirrors the interface in guardian-qs/src/pages/hub.tsx
interface PiNodeStatusData {
  ok: boolean;
  generatedAt: string;
  hardware: {
    tier: string | null;
    totalRamMb: number | null;
    boardModel: string | null;
    cryptoOffload: boolean | null;
    profiledAt: string | null;
  };
  codebook: {
    tier: string | null;
    hash: string | null;
    adaptedAt: string | null;
  };
  patch: {
    currentVersion: string | null;
    lastPatchTs: string | null;
    lastPatchStatus: string | null;
    recencyStatus: "green" | "amber" | "red" | "unknown";
  };
  network: { deviceCount: number };
  dataQuality: Record<string, boolean>;
}

// ─── Test data fixtures ───────────────────────────────────────────────────────

const MOCK_HW_PROFILE = {
  piModel:     "Raspberry Pi 4 Model B Rev 1.4",
  generatedAt: "2026-07-15T08:00:00.000Z",
  derived:     { hwTier: "standard" },
  memory:      { totalMb: 4096 },
  crypto:      { offload: false },
};

const MOCK_CODEBOOK_PROFILE = {
  hwTier:       "standard",
  codebookHash: "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f67890",
  adaptedAt:    "2026-07-15T09:00:00.000Z",
};

const MOCK_SDEP_RECEIPT = {
  networkDeviceCount: 3,
  receipts: { "SDEP-CR": "mock-receipt-hash" },
};

function recentTs(): string {
  return new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(); // 2 h ago → green
}
function agingTs(): string {
  return new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(); // 3 d ago → amber
}
function oldTs(): string {
  return new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(); // 10 d ago → red
}

// ─── Suite A: Full-data response ─────────────────────────────────────────────

describe("A — /api/pi-node/status full-data response shape contract", () => {
  let server: http.Server;
  let base: string;
  let body: PiNodeStatusData;

  beforeAll(async () => {
    mockExistsSync.mockImplementation((p: string) => {
      if (String(p).includes("/var/gp/receipts")) return true;
      return false;
    });

    mockReadFileSync.mockImplementation((p: string | Buffer | URL | number) => {
      const s = String(p);
      if (s === "/tmp/gp-hw-profile.json")          return JSON.stringify(MOCK_HW_PROFILE);
      if (s.includes("codebook-profile.json"))      return JSON.stringify(MOCK_CODEBOOK_PROFILE);
      if (s.includes("/var/gp/receipts/sdep-cr-"))  return JSON.stringify(MOCK_SDEP_RECEIPT);
      if (s.endsWith("current-version"))            return "1.2.3";
      if (s.endsWith("last-patch-ts"))              return recentTs();
      if (s.endsWith("last-patch-status"))          return "ok";
      throw Object.assign(new Error(`ENOENT: ${s}`), { code: "ENOENT" });
    });

    mockReaddirSync.mockImplementation((p: string) => {
      if (String(p).includes("/var/gp/receipts")) {
        return ["sdep-cr-2026-07-15T08-00-00.json"];
      }
      return [];
    });

    ({ server, base } = await bootServer());
    const res = await fetch(`${base}/api/pi-node/status`);
    body = (await res.json()) as PiNodeStatusData;
  });

  afterAll(() => closeServer(server));

  it("returns HTTP 200", async () => {
    const res = await fetch(`${base}/api/pi-node/status`);
    expect(res.status).toBe(200);
  });

  it("ok is true", () => {
    expect(body.ok).toBe(true);
  });

  it("generatedAt is an ISO-8601 string", () => {
    expect(typeof body.generatedAt).toBe("string");
    expect(new Date(body.generatedAt).toISOString()).toBe(body.generatedAt);
  });

  it("hardware object is present", () => {
    expect(body.hardware).toBeDefined();
    expect(typeof body.hardware).toBe("object");
  });

  it("hardware.tier is a non-null string", () => {
    expect(body.hardware.tier).not.toBeNull();
    expect(typeof body.hardware.tier).toBe("string");
    expect(body.hardware.tier).toBe("standard");
  });

  it("hardware.totalRamMb is a number", () => {
    expect(typeof body.hardware.totalRamMb).toBe("number");
    expect(body.hardware.totalRamMb).toBe(4096);
  });

  it("hardware.boardModel is a non-null string", () => {
    expect(body.hardware.boardModel).not.toBeNull();
    expect(typeof body.hardware.boardModel).toBe("string");
  });

  it("hardware.cryptoOffload is a boolean", () => {
    expect(typeof body.hardware.cryptoOffload).toBe("boolean");
  });

  it("hardware.profiledAt is a date string matching the fixture", () => {
    expect(typeof body.hardware.profiledAt).toBe("string");
    expect(body.hardware.profiledAt).toBe(MOCK_HW_PROFILE.generatedAt);
  });

  it("codebook object is present", () => {
    expect(body.codebook).toBeDefined();
  });

  it("codebook.tier matches hwTier from profile", () => {
    expect(body.codebook.tier).toBe("standard");
  });

  it("codebook.hash is a non-null string matching the fixture", () => {
    expect(typeof body.codebook.hash).toBe("string");
    expect(body.codebook.hash).toBe(MOCK_CODEBOOK_PROFILE.codebookHash);
  });

  it("codebook.adaptedAt matches the fixture timestamp", () => {
    expect(typeof body.codebook.adaptedAt).toBe("string");
    expect(body.codebook.adaptedAt).toBe(MOCK_CODEBOOK_PROFILE.adaptedAt);
  });

  it("patch object is present", () => {
    expect(body.patch).toBeDefined();
  });

  it("patch.currentVersion is a non-null string", () => {
    expect(typeof body.patch.currentVersion).toBe("string");
    expect(body.patch.currentVersion).toBe("1.2.3");
  });

  it("patch.lastPatchTs is a non-null string", () => {
    expect(typeof body.patch.lastPatchTs).toBe("string");
  });

  it("patch.lastPatchStatus is a non-null string", () => {
    expect(typeof body.patch.lastPatchStatus).toBe("string");
    expect(body.patch.lastPatchStatus).toBe("ok");
  });

  it("patch.recencyStatus is 'green' for a patch within 24 h", () => {
    expect(body.patch.recencyStatus).toBe("green");
  });

  it("patch.recencyStatus is one of the four valid literals", () => {
    expect(["green", "amber", "red", "unknown"]).toContain(body.patch.recencyStatus);
  });

  it("network.deviceCount is a number matching the fixture", () => {
    expect(typeof body.network.deviceCount).toBe("number");
    expect(body.network.deviceCount).toBe(3);
  });

  it("dataQuality is present and is an object", () => {
    expect(body.dataQuality).toBeDefined();
    expect(typeof body.dataQuality).toBe("object");
  });

  it("dataQuality contains only boolean values", () => {
    for (const [key, val] of Object.entries(body.dataQuality)) {
      expect(typeof val, `dataQuality.${key} should be boolean`).toBe("boolean");
    }
  });

  it("dataQuality.hwProfile is true when hwProfile is present", () => {
    expect(body.dataQuality["hwProfile"]).toBe(true);
  });

  it("dataQuality.codebookProfile is true when codebook is present", () => {
    expect(body.dataQuality["codebookProfile"]).toBe(true);
  });

  it("dataQuality.patchState is true when patch files are present", () => {
    expect(body.dataQuality["patchState"]).toBe(true);
  });

  it("dataQuality.sdepReceipt is true when a receipt was found", () => {
    expect(body.dataQuality["sdepReceipt"]).toBe(true);
  });
});

// ─── Suite B: Empty-Pi (fresh node, no files written yet) ────────────────────

describe("B — /api/pi-node/status empty-Pi (fresh node with no data files)", () => {
  let server: http.Server;
  let base: string;
  let body: PiNodeStatusData;

  beforeAll(async () => {
    mockExistsSync.mockImplementation(() => false);
    mockReaddirSync.mockReturnValue([] as any);
    mockReadFileSync.mockImplementation((..._args: any[]) => {
      throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    });

    ({ server, base } = await bootServer());
    const res = await fetch(`${base}/api/pi-node/status`);
    body = (await res.json()) as PiNodeStatusData;
  });

  afterAll(() => closeServer(server));

  it("returns HTTP 200 even when all source files are absent", async () => {
    const res = await fetch(`${base}/api/pi-node/status`);
    expect(res.status).toBe(200);
  });

  it("ok is true", () => {
    expect(body.ok).toBe(true);
  });

  it("hardware.tier is null when hw-profile is absent", () => {
    expect(body.hardware.tier).toBeNull();
  });

  it("hardware.totalRamMb is null", () => {
    expect(body.hardware.totalRamMb).toBeNull();
  });

  it("hardware.boardModel is null", () => {
    expect(body.hardware.boardModel).toBeNull();
  });

  it("hardware.cryptoOffload is null", () => {
    expect(body.hardware.cryptoOffload).toBeNull();
  });

  it("hardware.profiledAt is null", () => {
    expect(body.hardware.profiledAt).toBeNull();
  });

  it("codebook.tier is null", () => {
    expect(body.codebook.tier).toBeNull();
  });

  it("codebook.hash is null", () => {
    expect(body.codebook.hash).toBeNull();
  });

  it("codebook.adaptedAt is null", () => {
    expect(body.codebook.adaptedAt).toBeNull();
  });

  it("patch.currentVersion is null", () => {
    expect(body.patch.currentVersion).toBeNull();
  });

  it("patch.lastPatchTs is null", () => {
    expect(body.patch.lastPatchTs).toBeNull();
  });

  it("patch.recencyStatus is 'unknown' when no patch timestamp exists", () => {
    expect(body.patch.recencyStatus).toBe("unknown");
  });

  it("network.deviceCount is 0 with no receipt", () => {
    expect(body.network.deviceCount).toBe(0);
  });

  it("dataQuality.hwProfile is false", () => {
    expect(body.dataQuality["hwProfile"]).toBe(false);
  });

  it("dataQuality.codebookProfile is false", () => {
    expect(body.dataQuality["codebookProfile"]).toBe(false);
  });

  it("dataQuality.patchState is false", () => {
    expect(body.dataQuality["patchState"]).toBe(false);
  });

  it("dataQuality.sdepReceipt is false", () => {
    expect(body.dataQuality["sdepReceipt"]).toBe(false);
  });
});

// ─── Suite D: GET /api/pi-node/fleet ─────────────────────────────────────────

describe("D — GET /api/pi-node/fleet response shape", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns ok:true and a non-empty nodes array seeded with the 7 SovereignPi nodes", async () => {
    const res = await fetch(`${base}/api/pi-node/fleet`);
    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(typeof body.generatedAt).toBe("string");
    expect(Array.isArray(body.nodes)).toBe(true);
    const nodes = body.nodes as unknown[];
    expect(nodes.length).toBe(7);
  });

  it("each node has id, name, tier, firmwareVersion, lastHeartbeatTs, online fields", async () => {
    const res = await fetch(`${base}/api/pi-node/fleet`);
    const body = await res.json() as { nodes: Record<string, unknown>[] };
    for (const node of body.nodes) {
      expect(typeof node.id).toBe("string");
      expect(typeof node.name).toBe("string");
      expect(typeof node.tier).toBe("string");
      expect(typeof node.online).toBe("boolean");
      // firmwareVersion and lastHeartbeatTs are null until a heartbeat arrives
      expect(node.firmwareVersion === null || typeof node.firmwareVersion === "string").toBe(true);
      expect(node.lastHeartbeatTs === null || typeof node.lastHeartbeatTs === "string").toBe(true);
    }
  });

  it("seed nodes with no heartbeat are online:false", async () => {
    const res = await fetch(`${base}/api/pi-node/fleet`);
    const body = await res.json() as { nodes: Array<{ lastHeartbeatTs: string | null; online: boolean }> };
    const neverSeen = body.nodes.filter((n) => n.lastHeartbeatTs === null);
    expect(neverSeen.length).toBeGreaterThan(0);
    for (const node of neverSeen) {
      expect(node.online).toBe(false);
    }
  });
});

// ─── Suite E: POST /api/pi-node/heartbeat ────────────────────────────────────

describe("E — POST /api/pi-node/heartbeat", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns 400 when id is missing", async () => {
    const res = await fetch(`${base}/api/pi-node/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Test Node" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as { ok: boolean };
    expect(body.ok).toBe(false);
  });

  it("registers a known node and sets it online:true", async () => {
    const res = await fetch(`${base}/api/pi-node/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "hub-pi", name: "GP-HUB-Pi Pro", tier: "turbo", firmware_version: "1.2.3" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; node: Record<string, unknown> };
    expect(body.ok).toBe(true);
    expect(body.node.id).toBe("hub-pi");
    expect(body.node.online).toBe(true);
    expect(body.node.firmwareVersion).toBe("1.2.3");
    expect(typeof body.node.lastHeartbeatTs).toBe("string");
  });

  it("a heartbeated node appears as online in GET /api/pi-node/fleet", async () => {
    // Post heartbeat for an ad-hoc node
    await fetch(`${base}/api/pi-node/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "mint-pi", tier: "standard" }),
    });
    const fleetRes = await fetch(`${base}/api/pi-node/fleet`);
    const fleet = await fleetRes.json() as { nodes: Array<{ id: string; online: boolean }> };
    const mintNode = fleet.nodes.find((n) => n.id === "mint-pi");
    expect(mintNode).toBeDefined();
    expect(mintNode!.online).toBe(true);
  });

  it("acknowledges an ad-hoc node without adding it to the canonical seven-row fleet", async () => {
    const res = await fetch(`${base}/api/pi-node/heartbeat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: "site-b-harvest-pi", name: "Site B HARVEST-Pi", tier: "standard" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; node: { id: string } };
    expect(body.ok).toBe(true);
    expect(body.node.id).toBe("site-b-harvest-pi");

    // Verify it now appears in fleet
    const fleetRes = await fetch(`${base}/api/pi-node/fleet`);
    const fleet = await fleetRes.json() as { nodes: Array<{ id: string }> };
    expect(fleet.nodes).toHaveLength(7);
    expect(fleet.nodes.some((n) => n.id === "site-b-harvest-pi")).toBe(false);
  });
});

// ─── Suite C: Patch recency badge values ─────────────────────────────────────

describe("C — /api/pi-node/status patch recency badge logic", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  async function fetchWithPatchTs(ts: string): Promise<PiNodeStatusData> {
    mockExistsSync.mockImplementation(() => false);
    mockReaddirSync.mockReturnValue([] as any);
    mockReadFileSync.mockImplementation((p: any) => {
      const s = String(p);
      if (s.endsWith("current-version"))   return "1.0.0";
      if (s.endsWith("last-patch-ts"))     return ts;
      if (s.endsWith("last-patch-status")) return "ok";
      throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    });

    const res = await fetch(`${base}/api/pi-node/status`);
    return (await res.json()) as PiNodeStatusData;
  }

  it("recencyStatus is 'green' for a patch timestamp within 24 h", async () => {
    const body = await fetchWithPatchTs(recentTs());
    expect(body.patch.recencyStatus).toBe("green");
  });

  it("recencyStatus is 'amber' for a patch timestamp 1–7 days old", async () => {
    const body = await fetchWithPatchTs(agingTs());
    expect(body.patch.recencyStatus).toBe("amber");
  });

  it("recencyStatus is 'red' for a patch timestamp older than 7 days", async () => {
    const body = await fetchWithPatchTs(oldTs());
    expect(body.patch.recencyStatus).toBe("red");
  });
});
