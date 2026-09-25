// ─── Integration test: PCAP chain through the production middleware stack ──────
//
// This suite supplements the router-level smoke tests (loot.pcap.smoke.test.ts)
// by mounting the full production middleware stack:
//
//   express.raw()   for /loot/pcap/upload  (before express.text())
//   express.json()
//   express.text()  for application/octet-stream  ← the problematic parser
//   Clerk-bypass stub — rejects ALL requests that are NOT in the LOOT_RE bypass
//   lootRouter at its production path /api-server/api/loot
//
// If the LOOT_RE exemption is missing from the bypass, the stub would send 403
// for every request and all tests below would fail — exactly what would happen
// in production when a Pi2 node (no browser session) uploads PCAP bytes.
//
// env-var bootstrapping: same pattern as loot.pcap.smoke.test.ts — set env
// vars before the dynamic import so loot.ts + security.ts pick up test values.

import { tmpdir } from "node:os";
import crypto from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express, { type Request, type Response, type NextFunction } from "express";

// ── 1. Bootstrap env vars BEFORE importing loot.ts ────────────────────────────

const tmpPcapDir = mkdtempSync(join(tmpdir(), "gp-pcap-integ-"));
const TEST_API_KEY = "pcap-integ-test-key-bearer-xyz";
const TEST_SESSION_SECRET = "pcap-integration-session-secret-with-sufficient-entropy";

process.env["PCAP_DIR"]       = tmpPcapDir;
process.env["KOJIE_API_KEY"]  = TEST_API_KEY;
process.env["SESSION_SECRET"] = TEST_SESSION_SECRET;

const { lootRouter } = await import("./loot.js");
const { generatePlatformToken } = await import("../middleware/security.js");
const PLATFORM_SUPERADMIN =
  `Bearer ${generatePlatformToken("pcap-integ-superadmin", "ops@example.test", "Integration Admin", "superAdmin")}`;
const PLATFORM_ADMIN =
  `Bearer ${generatePlatformToken("pcap-integ-admin", "admin@example.test", "Integration Admin", "admin")}`;

// ── 2. LOOT_RE — mirrors the pattern defined in app.ts ─────────────────────────
// This is the same regex added to app.ts. If the production regex changes,
// update this too (or import it if it becomes exported).

const LOOT_RE = /^\/(api|api-server\/api)\/loot(\/|$)/;

// ── 3. Stub Clerk middleware — simulates the production Clerk gate ─────────────
// The global PCAP read routes enforce a GP platform-superadmin token after
// the production Clerk bypass. Machine API keys are deliberately not readers.
function stubClerkGate(req: Request, res: Response, next: NextFunction): void {
  if (LOOT_RE.test(req.originalUrl.split("?")[0])) {
    return next(); // loot routes bypass Clerk — both passes in app.ts
  }
  res.status(403).json({ error: "clerk_not_bypassed", path: req.originalUrl });
}

// ── 4. Build the integration app — production middleware order ─────────────────

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();

  // express.raw() for the upload path — registered BEFORE express.text()
  // exactly as in app.ts, to prevent the octet-stream text parser from
  // consuming the request body before the upload handler runs.
  app.use("/api-server/api/loot/pcap/upload",
    express.raw({ type: "*/*", limit: "100mb" }));

  // Global body parsers in production order
  app.use(express.json({ limit: "2mb" }));
  app.use(express.text({
    type: ["text/plain", "application/octet-stream", "application/xer"],
    limit: "50mb",
  }));

  // Clerk bypass stub (both passes — mirrors app.ts's two Clerk middleware blocks)
  app.use(stubClerkGate);
  app.use(stubClerkGate);

  // Mount lootRouter at the production path prefix
  app.use("/api-server/api/loot", lootRouter);
  app.use("/api/loot", lootRouter);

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
  await new Promise<void>((res, rej) =>
    server?.close(e => (e ? rej(e) : res())),
  );
  try { rmSync(tmpPcapDir, { recursive: true, force: true }); } catch { /* ignore */ }
});

// ── helpers ───────────────────────────────────────────────────────────────────

const PCAP_BASE = "/api-server/api/loot";

async function integrUpload(
  filename: string,
  body: Buffer,
  auth?: string,
): Promise<{ status: number; body: unknown }> {
  await serverReady;
  const headers: Record<string, string> = { "Content-Type": "application/octet-stream" };
  if (auth) headers["Authorization"] = auth;
  const enc = encodeURIComponent(filename);
  const res = await fetch(`${baseUrl}${PCAP_BASE}/pcap/upload?filename=${enc}`, {
    method: "POST", headers, body,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function integrList(
  auth: string | null = PLATFORM_SUPERADMIN,
  base = PCAP_BASE,
): Promise<{ status: number; body: unknown }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${base}/pcap/list`, {
    headers: auth ? { Authorization: auth } : {},
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function integrDownload(
  filename: string,
  auth: string | null = PLATFORM_SUPERADMIN,
): Promise<{ status: number; bytes: Uint8Array; headers: Headers }> {
  await serverReady;
  const headers: Record<string, string> = {};
  if (auth) headers["Authorization"] = auth;
  const res = await fetch(
    `${baseUrl}${PCAP_BASE}/pcap/download/${encodeURIComponent(filename)}`,
    { headers },
  );
  return { status: res.status, bytes: new Uint8Array(await res.arrayBuffer()), headers: res.headers };
}

// Minimal pcap global header (little-endian magic + metadata)
const PCAP_MAGIC = Buffer.from([0xd4, 0xc3, 0xb2, 0xa1]);
const FAKE_PCAP  = Buffer.concat([
  PCAP_MAGIC,
  Buffer.from([0x02, 0x00, 0x04, 0x00]),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
  Buffer.from([0x00, 0x00, 0x04, 0x00]),
  Buffer.from([0x01, 0x00, 0x00, 0x00]),
  Buffer.alloc(64, 0xcd),
]);

const BEARER = `Bearer ${TEST_API_KEY}`;
const INTEG_FILENAME = "squirrel-integ-1752010000.pcap";

// ─────────────────────────────────────────────────────────────────────────────
// Suite 1: LOOT_RE bypass and superadmin access to global PCAP records
// ─────────────────────────────────────────────────────────────────────────────

describe("Integration — Clerk bypass: loot routes are exempt", () => {
  it("POST /pcap/upload with Bearer key is NOT blocked by Clerk stub → 200", async () => {
    const { status, body } = await integrUpload(INTEG_FILENAME, FAKE_PCAP, BEARER);
    const b = body as { ok: boolean; filename: string; sizeBytes: number; sha256: string; duplicate: boolean };
    expect(status).toBe(200);
    expect(b.ok).toBe(true);
    expect(b.sizeBytes).toBe(FAKE_PCAP.length);
    expect(b.sha256).toBe(crypto.createHash("sha256").update(FAKE_PCAP).digest("hex"));
    expect(b.duplicate).toBe(false);
  });

  it("GET /pcap/list with GP superadmin token → 200", async () => {
    const { status, body } = await integrList();
    expect(status).toBe(200);
    expect((body as { ok: boolean }).ok).toBe(true);
  });

  it("GET /pcap/download/:filename with GP superadmin token → 200", async () => {
    const { status, headers } = await integrDownload(INTEG_FILENAME, PLATFORM_SUPERADMIN);
    expect(status).toBe(200);
    expect(headers.get("content-type")).toContain("application/vnd.tcpdump.pcap");
  });

  it("GET /api/loot/pcap/list works through the production API prefix", async () => {
    const { status, body } = await integrList(PLATFORM_SUPERADMIN, "/api/loot");
    expect(status).toBe(200);
    expect((body as { ok: boolean }).ok).toBe(true);
  });

  it("a non-loot path IS blocked by the Clerk stub → 403", async () => {
    // Confirms the stub Clerk gate works: non-loot paths are rejected.
    await serverReady;
    const res = await fetch(`${baseUrl}/api-server/api/some-other-route`);
    expect(res.status).toBe(403);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 2: Upload → list → download integrity through the full stack
// ─────────────────────────────────────────────────────────────────────────────

describe("Integration — upload → list → download chain (production middleware)", () => {
  const filename = "squirrel-integ-chain-1752011000.pcap";

  it("upload with Bearer key lands in PCAP_DIR (bytes not consumed by express.text)", async () => {
    const { status, body } = await integrUpload(filename, FAKE_PCAP, BEARER);
    const b = body as { ok: boolean; sizeBytes: number; sha256: string };
    // If express.text() consumed the body first, sizeBytes would be 0 (empty file)
    expect(status).toBe(200);
    expect(b.sizeBytes).toBe(FAKE_PCAP.length); // body was NOT consumed by text parser
    expect(b.sha256).toBe(crypto.createHash("sha256").update(FAKE_PCAP).digest("hex"));
  });

  it("uploaded file appears in GP-superadmin /pcap/list", async () => {
    const { body } = await integrList();
    const b = body as { pcaps: { filename: string; sizeBytes: number; sha256: string }[] };
    const entry = b.pcaps.find(p => p.filename === filename);
    expect(entry, `${filename} must appear in pcap list`).toBeDefined();
    expect(entry!.sizeBytes).toBe(FAKE_PCAP.length);
    expect(entry!.sha256).toBe(crypto.createHash("sha256").update(FAKE_PCAP).digest("hex"));
    expect("sha256Partial" in entry!).toBe(false);
  });

  it("downloaded bytes match the original PCAP exactly", async () => {
    const { status, bytes } = await integrDownload(filename);
    expect(status).toBe(200);
    expect(Buffer.from(bytes)).toEqual(FAKE_PCAP);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 3: Auth gates in production stack
// ─────────────────────────────────────────────────────────────────────────────

describe("Integration — auth gates through production middleware", () => {
  it("POST /pcap/upload with no auth → 401 or 503", async () => {
    const { status } = await integrUpload("noop.pcap", FAKE_PCAP);
    expect([401, 503]).toContain(status);
  });

  it("GET /pcap/list with no auth → 401", async () => {
    const { status } = await integrList(null);
    expect(status).toBe(401);
  });

  it("GET /pcap/list rejects the shared machine key → 401", async () => {
    const { status } = await integrList(BEARER);
    expect(status).toBe(401);
  });

  it("GET /pcap/list rejects a non-superadmin platform role → 403", async () => {
    const { status } = await integrList(PLATFORM_ADMIN);
    expect(status).toBe(403);
  });

  it("GET /pcap/download/:filename with no auth → 401", async () => {
    const { status } = await integrDownload(INTEG_FILENAME, null);
    expect(status).toBe(401);
  });

  it("GET /pcap/download/:filename rejects the shared machine key → 401", async () => {
    const { status } = await integrDownload(INTEG_FILENAME, BEARER);
    expect(status).toBe(401);
  });

  it("GET /pcap/download/:filename with non-superadmin platform role → 403", async () => {
    const { status } = await integrDownload(INTEG_FILENAME, PLATFORM_ADMIN);
    expect(status).toBe(403);
  });

  it("GET /pcap/download/:filename with invalid Bearer → 401", async () => {
    const { status } = await integrDownload(INTEG_FILENAME, "Bearer wrong-key-xyz");
    expect(status).toBe(401);
  });
});
