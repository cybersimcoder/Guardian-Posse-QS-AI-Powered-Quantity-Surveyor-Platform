// ─── Smoke guard: PCAP upload → list → download chain ────────────────────────
//
// This suite verifies the end-to-end path that loot-sync.sh drives in production:
//
//   Pi field node (Packet Squirrel / SharkJack)
//     └─ POST /pcap/upload  (Authorization: Bearer <key>, raw binary body)
//           ↓  Hub saves file to PCAP_DIR
//     └─ GET  /pcap/list    (GP platform superadmin only)
//           ↓  file appears with filename, sizeBytes, full-file sha256
//     └─ GET  /pcap/download/:filename  (Authorization: Bearer <key>)
//           ↓  exact bytes streamed back, Content-Type: application/vnd.tcpdump.pcap
//
// Auth protocol:
//   • loot-sync.sh and the LootViewer frontend send  Authorization: Bearer <key>
//   • Direct API callers may send  x-api-key: <key>
//   • requireApiKey in security.ts accepts both; both are exercised here.
//
// Deployment note:
//   In a single-machine deployment the Hub and Pi share /var/gp/pcap and loot-sync.sh
//   writes directly to PCAP_DIR. In a two-machine deployment, loot-sync.sh calls
//   POST /pcap/upload to transfer each binary to the Hub. Both modes produce
//   identical state in PCAP_DIR by the time GET /pcap/list is called.
//
// env-var bootstrapping:
//   loot.ts and security.ts read PCAP_DIR / KOJIE_API_KEY at module evaluation.
//   We set process.env before the dynamic import so the consts pick up test values.
//   Vitest gives each test file its own module registry, so the dynamic import
//   always evaluates loot.ts fresh within this file.

import { tmpdir } from "node:os";
import crypto from "node:crypto";
import fs from "node:fs";
import { mkdtempSync, writeFileSync, readFileSync, symlinkSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

// ── 1. Bootstrap temp directory and env vars BEFORE importing loot.ts ─────────

const tmpPcapDir = mkdtempSync(join(tmpdir(), "gp-pcap-test-"));
const TEST_API_KEY = "pcap-smoke-test-key-e2e-abc123";
const TEST_SESSION_SECRET = "pcap-smoke-session-secret-with-sufficient-entropy";

process.env["PCAP_DIR"] = tmpPcapDir;
process.env["KOJIE_API_KEY"] = TEST_API_KEY;
process.env["SESSION_SECRET"] = TEST_SESSION_SECRET;

// ── 2. Dynamic import so the module sees the env vars above ───────────────────

const { lootRouter } = await import("./loot.js");
const { generatePlatformToken } = await import("../middleware/security.js");
const SUPERADMIN_AUTH = {
  kind: "bearer" as const,
  key: generatePlatformToken("pcap-superadmin", "ops@example.test", "PCAP Test Admin", "superAdmin"),
};
const PLATFORM_ADMIN_AUTH = {
  kind: "bearer" as const,
  key: generatePlatformToken("pcap-admin", "admin@example.test", "PCAP Test Admin", "admin"),
};

// ── 3. Minimal Express server (mirrors the production middleware chain for
//       loot routes: express.json + express.raw for binary upload + lootRouter)

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  // Mirror the production middleware order from app.ts:
  //   1. express.raw() on the upload path — MUST come before express.text()
  //      so the Buffer is captured before the octet-stream text parser runs.
  //   2. express.json() for structured endpoints.
  //   3. express.text() for octet-stream (would otherwise consume upload body).
  // The upload handler reads req.body (Buffer) when express.raw() ran, or
  // falls back to streaming chunks when it didn't (e.g. tests without this
  // middleware). This mirrors the production path exactly.
  app.use("/pcap/upload", express.raw({ type: "*/*", limit: "100mb" }));
  app.use(express.json());
  app.use(express.text({ type: ["text/plain", "application/octet-stream"], limit: "50mb" }));
  app.use("/", lootRouter);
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

async function apiGet(
  path: string,
  auth: { kind: "bearer" | "xApiKey"; key: string } | null = SUPERADMIN_AUTH,
): Promise<{ status: number; body: unknown; headers: Headers }> {
  await serverReady;
  const headers: Record<string, string> = {};
  if (auth?.kind === "bearer")  headers["Authorization"] = `Bearer ${auth.key}`;
  if (auth?.kind === "xApiKey") headers["x-api-key"] = auth.key;
  const res = await fetch(`${baseUrl}${path}`, { headers });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body, headers: res.headers };
}

async function uploadPcap(
  filename: string,
  body: Buffer,
  auth?: { kind: "bearer" | "xApiKey"; key: string },
  expected?: { sha256?: string; sizeBytes?: number },
): Promise<{ status: number; body: unknown }> {
  await serverReady;
  const headers: Record<string, string> = { "Content-Type": "application/octet-stream" };
  if (auth?.kind === "bearer")  headers["Authorization"] = `Bearer ${auth.key}`;
  if (auth?.kind === "xApiKey") headers["x-api-key"] = auth.key;
  if (expected?.sha256) headers["X-PCAP-SHA256"] = expected.sha256;
  if (expected?.sizeBytes !== undefined) headers["X-PCAP-Size"] = String(expected.sizeBytes);
  const encoded = encodeURIComponent(filename);
  const res = await fetch(`${baseUrl}/pcap/upload?filename=${encoded}`, {
    method: "POST",
    headers,
    body,
  });
  const resBody = await res.json().catch(() => ({}));
  return { status: res.status, body: resBody };
}

async function downloadPcap(
  filename: string,
  auth: { kind: "bearer" | "xApiKey"; key: string } | null = SUPERADMIN_AUTH,
): Promise<{ status: number; bytes: Uint8Array; headers: Headers }> {
  await serverReady;
  const reqHeaders: Record<string, string> = {};
  if (auth?.kind === "bearer")  reqHeaders["Authorization"] = `Bearer ${auth.key}`;
  if (auth?.kind === "xApiKey") reqHeaders["x-api-key"] = auth.key;
  const res = await fetch(`${baseUrl}/pcap/download/${encodeURIComponent(filename)}`, {
    headers: reqHeaders,
  });
  const bytes = new Uint8Array(await res.arrayBuffer());
  return { status: res.status, bytes, headers: res.headers };
}

// ── Fake PCAP payload ─────────────────────────────────────────────────────────
// Minimal valid pcap global header (24 bytes, little-endian) so a real analyser
// could open it. The binary content is what matters for the integrity test.
const PCAP_MAGIC   = Buffer.from([0xd4, 0xc3, 0xb2, 0xa1]); // LE magic
const FAKE_CONTENT = Buffer.concat([
  PCAP_MAGIC,
  Buffer.from([0x02, 0x00, 0x04, 0x00]), // version_major=2, version_minor=4
  Buffer.from([0x00, 0x00, 0x00, 0x00]), // thiszone (UTC)
  Buffer.from([0x00, 0x00, 0x00, 0x00]), // sigfigs
  Buffer.from([0x00, 0x00, 0x04, 0x00]), // snaplen = 262144
  Buffer.from([0x01, 0x00, 0x00, 0x00]), // network = LINKTYPE_ETHERNET
  // Dummy packet payload so size > 0 after header
  Buffer.alloc(64, 0xab),
]);

const BEARER_AUTH  = { kind: "bearer"  as const, key: TEST_API_KEY };
const XAPIKEY_AUTH = { kind: "xApiKey" as const, key: TEST_API_KEY };

// ─────────────────────────────────────────────────────────────────────────────
// Suite 1: Upload → list → download (the real loot-sync.sh chain)
// ─────────────────────────────────────────────────────────────────────────────

describe("PCAP chain — upload (Bearer) → list → download (Bearer)", () => {
  const filename = "squirrel-1752001000.pcap";

  it("POST /pcap/upload with Authorization: Bearer accepts the binary and returns its full digest", async () => {
    const { status, body } = await uploadPcap(filename, FAKE_CONTENT, BEARER_AUTH);
    const b = body as { ok: boolean; filename: string; sizeBytes: number; sha256: string; duplicate: boolean };
    expect(status).toBe(200);
    expect(b.ok).toBe(true);
    expect(b.filename).toBe(filename);
    expect(b.sizeBytes).toBe(FAKE_CONTENT.length);
    expect(b.sha256).toBe(crypto.createHash("sha256").update(FAKE_CONTENT).digest("hex"));
    expect(b.duplicate).toBe(false);
    expect((body as { retentionNotice: string }).retentionNotice).toMatch(/Autoscale instance disk is not durable/);
  });

  it("GET /pcap/list (GP superadmin) shows the uploaded file", async () => {
    const { status, body } = await apiGet("/pcap/list");
    expect(status).toBe(200);
    const b = body as { ok: boolean; pcaps: { filename: string; sizeBytes: number; sha256: string; capturedAt: string }[] };
    expect(b.ok).toBe(true);
    const entry = b.pcaps.find(p => p.filename === filename);
    expect(entry, `${filename} should appear in pcap list after upload`).toBeDefined();
    expect(entry!.sizeBytes).toBe(FAKE_CONTENT.length);
    expect(entry!.sha256).toBe(crypto.createHash("sha256").update(FAKE_CONTENT).digest("hex"));
    expect(entry!.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("GET /pcap/download/:filename with Authorization: Bearer streams exact bytes", async () => {
    const { status, bytes, headers } = await downloadPcap(filename);
    expect(status).toBe(200);
    expect(headers.get("content-type")).toContain("application/vnd.tcpdump.pcap");
    expect(headers.get("content-disposition")).toContain("attachment");
    expect(Buffer.from(bytes)).toEqual(FAKE_CONTENT);
  });
});

describe("hosted legacy PCAP upload boundary", () => {
  it("does not acknowledge the unscoped shared-key route on a hosted runtime", async () => {
    const priorDeployment = process.env.REPLIT_DEPLOYMENT;
    process.env.REPLIT_DEPLOYMENT = "1";
    const filename = "hosted-legacy-must-not-save.pcap";
    try {
      const response = await uploadPcap(filename, FAKE_CONTENT, BEARER_AUTH);
      expect(response.status).toBe(410);
      expect((response.body as { durableStorage: boolean }).durableStorage).toBe(false);
      expect(fs.existsSync(join(tmpPcapDir, filename))).toBe(false);
    } finally {
      if (priorDeployment === undefined) delete process.env.REPLIT_DEPLOYMENT;
      else process.env.REPLIT_DEPLOYMENT = priorDeployment;
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 2: Machine API key may upload, but does not authorize PCAP reads.
// ─────────────────────────────────────────────────────────────────────────────

describe("PCAP access — machine upload key is not a read credential", () => {
  const filename = "sharkjack-1752002000.pcap";

  it("POST /pcap/upload with x-api-key header is accepted", async () => {
    const { status, body } = await uploadPcap(filename, FAKE_CONTENT, XAPIKEY_AUTH);
    expect(status).toBe(200);
    expect((body as { ok: boolean }).ok).toBe(true);
  });

  it("GET /pcap/download/:filename rejects x-api-key and streams bytes only for GP superadmin", async () => {
    const denied = await downloadPcap(filename, XAPIKEY_AUTH);
    expect(denied.status).toBe(401);
    const allowed = await downloadPcap(filename);
    expect(allowed.status).toBe(200);
    expect(Buffer.from(allowed.bytes)).toEqual(FAKE_CONTENT);
  });
});

describe("PCAP upload — immutable, verified, idempotent persistence", () => {
  const filename = "squirrel-v1-fixture-1752002999.pcap";
  const originalHash = crypto.createHash("sha256").update(FAKE_CONTENT).digest("hex");

  it("accepts an identical retry and acknowledges exact size plus full SHA-256", async () => {
    const first = await uploadPcap(filename, FAKE_CONTENT, BEARER_AUTH, {
      sha256: originalHash,
      sizeBytes: FAKE_CONTENT.length,
    });
    const retry = await uploadPcap(filename, FAKE_CONTENT, BEARER_AUTH, {
      sha256: originalHash,
      sizeBytes: FAKE_CONTENT.length,
    });
    expect(first.status).toBe(200);
    expect(retry.status).toBe(200);
    expect(retry.body).toMatchObject({
      ok: true,
      filename,
      sizeBytes: FAKE_CONTENT.length,
      sha256: originalHash,
      duplicate: true,
    });
  });

  it("rejects a different capture under the same filename without changing the original", async () => {
    const replacement = Buffer.concat([FAKE_CONTENT, Buffer.from("different capture")]);
    const response = await uploadPcap(filename, replacement, BEARER_AUTH, {
      sha256: crypto.createHash("sha256").update(replacement).digest("hex"),
      sizeBytes: replacement.length,
    });
    expect(response.status).toBe(409);
    const saved = await downloadPcap(filename);
    expect(saved.status).toBe(200);
    expect(Buffer.from(saved.bytes)).toEqual(FAKE_CONTENT);
  });

  it("rejects size/hash mismatch before creating a file", async () => {
    const wrongSize = await uploadPcap("squirrel-v1-wrong-size.pcap", FAKE_CONTENT, BEARER_AUTH, {
      sha256: originalHash,
      sizeBytes: FAKE_CONTENT.length + 1,
    });
    const wrongHash = await uploadPcap("squirrel-v1-wrong-hash.pcap", FAKE_CONTENT, BEARER_AUTH, {
      sha256: "0".repeat(64),
      sizeBytes: FAKE_CONTENT.length,
    });
    expect(wrongSize.status).toBe(422);
    expect(wrongHash.status).toBe(422);
    expect((await downloadPcap("squirrel-v1-wrong-size.pcap")).status).toBe(404);
    expect((await downloadPcap("squirrel-v1-wrong-hash.pcap")).status).toBe(404);
  });

  it("rejects an empty PCAP instead of acknowledging an empty file", async () => {
    expect((await uploadPcap("squirrel-v1-empty.pcap", Buffer.alloc(0), BEARER_AUTH)).status).toBe(400);
  });

  it("does not acknowledge an identical retry until the parent directory fsync succeeds", async () => {
    const retryName = "squirrel-v1-fsync-retry.pcap";
    const originalFsync = fs.fsyncSync.bind(fs);
    let directorySyncs = 0;
    const fsyncSpy = vi.spyOn(fs, "fsyncSync").mockImplementation((fd: number) => {
      if (fs.fstatSync(fd).isDirectory()) {
        directorySyncs += 1;
        if (directorySyncs === 1) throw new Error("fixture directory fsync failure");
      }
      return originalFsync(fd);
    });
    try {
      const first = await uploadPcap(retryName, FAKE_CONTENT, BEARER_AUTH, {
        sha256: originalHash,
        sizeBytes: FAKE_CONTENT.length,
      });
      expect(first.status).toBe(500);

      const retry = await uploadPcap(retryName, FAKE_CONTENT, BEARER_AUTH, {
        sha256: originalHash,
        sizeBytes: FAKE_CONTENT.length,
      });
      expect(retry.status).toBe(200);
      expect(retry.body).toMatchObject({ ok: true, duplicate: true, sha256: originalHash });
      expect(directorySyncs).toBe(2);
    } finally {
      fsyncSpy.mockRestore();
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 3: full SHA-256 metadata is accurate for the complete PCAP file.
// ─────────────────────────────────────────────────────────────────────────────

describe("PCAP list — sha256 is the full-file digest", () => {
  it("pcap/list entry uses a full sha256 digest and does not label it partial", async () => {
    const { body } = await apiGet("/pcap/list");
    const b = body as { pcaps: Record<string, unknown>[] };
    const entry = b.pcaps.find((row) => row["filename"] === "squirrel-1752001000.pcap")!;
    expect("sha256Partial" in entry).toBe(false);
    expect(entry["sha256"]).toBe(crypto.createHash("sha256").update(FAKE_CONTENT).digest("hex"));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 4: Auth gates — upload and download reject missing / wrong keys
// ─────────────────────────────────────────────────────────────────────────────

describe("PCAP upload — auth gates", () => {
  it("POST /pcap/upload with no auth → 401 or 503", async () => {
    const { status } = await uploadPcap("noop-99.pcap", FAKE_CONTENT);
    expect([401, 503]).toContain(status);
  });

  it("POST /pcap/upload with wrong Bearer key → 401 or 503", async () => {
    const { status } = await uploadPcap("noop-99.pcap", FAKE_CONTENT, {
      kind: "bearer",
      key: "wrong-key",
    });
    expect([401, 503]).toContain(status);
  });

  it("POST /pcap/upload with wrong x-api-key → 401 or 503", async () => {
    const { status } = await uploadPcap("noop-99.pcap", FAKE_CONTENT, {
      kind: "xApiKey",
      key: "wrong-key",
    });
    expect([401, 503]).toContain(status);
  });
});

describe("PCAP download — auth gates", () => {
  const filename = "squirrel-1752001000.pcap"; // uploaded in Suite 1

  it("GET /pcap/download/:filename with no auth → 401 or 503", async () => {
    const { status } = await downloadPcap(filename, null);
    expect(status).toBe(401);
  });

  it("GET /pcap/download/:filename rejects the shared API key", async () => {
    const { status } = await downloadPcap(filename, BEARER_AUTH);
    expect(status).toBe(401);
  });

  it("GET /pcap/download/:filename with wrong x-api-key → 401", async () => {
    const { status } = await downloadPcap(filename, { kind: "xApiKey", key: "bad-key" });
    expect(status).toBe(401);
  });

  it("GET /pcap/download/:filename rejects a platform admin who is not superadmin", async () => {
    const { status } = await downloadPcap(filename, PLATFORM_ADMIN_AUTH);
    expect(status).toBe(403);
  });
});

describe("Global loot metadata — GP superadmin only", () => {
  it("rejects public requests, shared machine keys, and Clerk-style bearer tokens", async () => {
    expect((await apiGet("/pcap/list", null)).status).toBe(401);
    expect((await apiGet("/pcap/list", BEARER_AUTH)).status).toBe(401);
    expect((await apiGet("/pcap/list", XAPIKEY_AUTH)).status).toBe(401);
    expect((await apiGet("/pcap/list", { kind: "bearer", key: "clerk-user-token" })).status).toBe(401);
    expect((await apiGet("/list", null)).status).toBe(401);
    expect((await apiGet("/list", BEARER_AUTH)).status).toBe(401);
  });

  it("rejects a platform admin who is not a GP superadmin", async () => {
    expect((await apiGet("/pcap/list", PLATFORM_ADMIN_AUTH)).status).toBe(403);
  });

  it("allows GP superadmin requests", async () => {
    expect((await apiGet("/pcap/list", SUPERADMIN_AUTH)).status).toBe(200);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 5: Path-traversal and filename validation
// ─────────────────────────────────────────────────────────────────────────────

describe("PCAP upload — filename validation (path-traversal guard)", () => {
  // Traversal input is rejected, not silently normalised to a different name.
  const badFilenames: [string, string][] = [
    ["../etc/passwd",           "traversal — no .pcap extension"],
    ["../../shadow.pcap",       "traversal with valid PCAP extension"],
    ["capture.txt",             "wrong extension .txt"],
    ["capture.sh",              "wrong extension .sh"],
    ["capture",                 "no extension"],
    [".pcap",                   "bare .pcap (no stem)"],
  ];

  for (const [name, label] of badFilenames) {
    it(`rejects upload of "${name}" — ${label}`, async () => {
      const { status } = await uploadPcap(name, FAKE_CONTENT, BEARER_AUTH);
      expect(status).toBe(400);
    });
  }
});

describe("PCAP upload — existing symlink collision", () => {
  it("never follows or replaces a symlink at the final filename", async () => {
    const protectedPath = join(tmpPcapDir, "protected-target.pcap");
    const symlinkPath = join(tmpPcapDir, "squirrel-symlink-collision.pcap");
    writeFileSync(protectedPath, Buffer.from("original bytes"));
    symlinkSync(protectedPath, symlinkPath);
    const response = await uploadPcap("squirrel-symlink-collision.pcap", FAKE_CONTENT, BEARER_AUTH);
    expect(response.status).toBe(409);
    expect(readFileSync(protectedPath)).toEqual(Buffer.from("original bytes"));
  });
});

describe("PCAP download — path-traversal guard", () => {
  const badFilenames: [string, string][] = [
    ["../etc/passwd",     "traversal with .."],
    ["capture.txt",       "wrong extension"],
    ["capture.exe",       "wrong extension .exe"],
    [".pcap",             "bare .pcap"],
  ];

  for (const [name, label] of badFilenames) {
    it(`rejects download of "${name}" — ${label}`, async () => {
      const { status } = await downloadPcap(name);
      expect([400, 404]).toContain(status);
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 6: Edge cases
// ─────────────────────────────────────────────────────────────────────────────

describe("PCAP edge cases", () => {
  it("upload + list of 21 PCAPs — all appear (no head-20 truncation)", async () => {
    // Regression guard: loot-sync.sh previously capped uploads at head -20.
    // Upload 21 distinct files and confirm all 21 appear in /pcap/list.
    const names: string[] = [];
    for (let i = 1; i <= 21; i++) {
      const filename = `batch-cap-${String(i).padStart(3, "0")}-1752000000.pcap`;
      names.push(filename);
      const { status } = await uploadPcap(filename, FAKE_CONTENT, BEARER_AUTH);
      expect(status, `upload of ${filename} should return 200`).toBe(200);
    }
    const { body } = await apiGet("/pcap/list");
    const listed = (body as { pcaps: { filename: string }[] }).pcaps.map(p => p.filename);
    for (const name of names) {
      expect(listed, `${name} must appear in /pcap/list`).toContain(name);
    }
  });

  it("GET /pcap/download of a non-existent file → 404", async () => {
    const { status } = await downloadPcap("ghost-99999999.pcap");
    expect(status).toBe(404);
  });

  it("GET /pcap/list excludes non-.pcap files placed directly in PCAP_DIR", async () => {
    // Write a stray non-PCAP file — it must NOT appear in the listing
    writeFileSync(join(tmpPcapDir, "stray.txt"), "not a pcap");
    const { body } = await apiGet("/pcap/list");
    const b = body as { pcaps: { filename: string }[] };
    expect(b.pcaps.every(p => p.filename.endsWith(".pcap") || p.filename.endsWith(".pcapng"))).toBe(true);
    rmSync(join(tmpPcapDir, "stray.txt"));
  });

  it("GET /pcap/list returns ok:true with empty array and note when PCAP_DIR is absent", async () => {
    // Temporarily remove the directory to exercise the !existsSync branch
    rmSync(tmpPcapDir, { recursive: true, force: true });
    try {
      const { status, body } = await apiGet("/pcap/list");
      const b = body as { ok: boolean; pcaps: unknown[]; note?: string };
      expect(status).toBe(200);
      expect(b.ok).toBe(true);
      expect(Array.isArray(b.pcaps)).toBe(true);
      expect(b.pcaps.length).toBe(0);
      expect(typeof b.note).toBe("string");
    } finally {
      mkdtempSync(tmpPcapDir.slice(0, tmpPcapDir.lastIndexOf("/") + 1));
    }
  });
});
