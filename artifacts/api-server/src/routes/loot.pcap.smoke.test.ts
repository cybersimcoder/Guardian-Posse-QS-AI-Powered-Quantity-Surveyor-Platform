// ─── Smoke guard: PCAP upload → list → download chain ────────────────────────
//
// This suite verifies the end-to-end path that loot-sync.sh drives in production:
//
//   Pi field node (Packet Squirrel / SharkJack)
//     └─ POST /pcap/upload  (Authorization: Bearer <key>, raw binary body)
//           ↓  Hub saves file to PCAP_DIR
//     └─ GET  /pcap/list    (public — dashboard poll)
//           ↓  file appears with filename, sizeBytes, sha256Partial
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
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

// ── 1. Bootstrap temp directory and env vars BEFORE importing loot.ts ─────────

const tmpPcapDir = mkdtempSync(join(tmpdir(), "gp-pcap-test-"));
const TEST_API_KEY = "pcap-smoke-test-key-e2e-abc123";

process.env["PCAP_DIR"] = tmpPcapDir;
process.env["KOJIE_API_KEY"] = TEST_API_KEY;

// ── 2. Dynamic import so the module sees the env vars above ───────────────────

const { lootRouter } = await import("./loot.js");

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
  auth?: { kind: "bearer" | "xApiKey"; key: string },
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
): Promise<{ status: number; body: unknown }> {
  await serverReady;
  const headers: Record<string, string> = { "Content-Type": "application/octet-stream" };
  if (auth?.kind === "bearer")  headers["Authorization"] = `Bearer ${auth.key}`;
  if (auth?.kind === "xApiKey") headers["x-api-key"] = auth.key;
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
  auth?: { kind: "bearer" | "xApiKey"; key: string },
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

  it("POST /pcap/upload with Authorization: Bearer accepts the binary and returns metadata", async () => {
    const { status, body } = await uploadPcap(filename, FAKE_CONTENT, BEARER_AUTH);
    const b = body as { ok: boolean; filename: string; sizeBytes: number; sha256Partial: string };
    expect(status).toBe(200);
    expect(b.ok).toBe(true);
    expect(b.filename).toBe(filename);
    expect(b.sizeBytes).toBe(FAKE_CONTENT.length);
    expect(b.sha256Partial).toMatch(/^[0-9a-f]{64}$/);
  });

  it("GET /pcap/list (public) shows the uploaded file", async () => {
    const { status, body } = await apiGet("/pcap/list");
    expect(status).toBe(200);
    const b = body as { ok: boolean; pcaps: { filename: string; sizeBytes: number; sha256Partial: string; capturedAt: string }[] };
    expect(b.ok).toBe(true);
    const entry = b.pcaps.find(p => p.filename === filename);
    expect(entry, `${filename} should appear in pcap list after upload`).toBeDefined();
    expect(entry!.sizeBytes).toBe(FAKE_CONTENT.length);
    expect(entry!.sha256Partial).toMatch(/^[0-9a-f]{64}$/);
    expect(entry!.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("GET /pcap/download/:filename with Authorization: Bearer streams exact bytes", async () => {
    const { status, bytes, headers } = await downloadPcap(filename, BEARER_AUTH);
    expect(status).toBe(200);
    expect(headers.get("content-type")).toContain("application/vnd.tcpdump.pcap");
    expect(headers.get("content-disposition")).toContain("attachment");
    expect(Buffer.from(bytes)).toEqual(FAKE_CONTENT);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 2: Upload with x-api-key, download with x-api-key (direct API callers)
// ─────────────────────────────────────────────────────────────────────────────

describe("PCAP chain — upload (x-api-key) → download (x-api-key)", () => {
  const filename = "sharkjack-1752002000.pcap";

  it("POST /pcap/upload with x-api-key header is accepted", async () => {
    const { status, body } = await uploadPcap(filename, FAKE_CONTENT, XAPIKEY_AUTH);
    expect(status).toBe(200);
    expect((body as { ok: boolean }).ok).toBe(true);
  });

  it("GET /pcap/download/:filename with x-api-key streams exact bytes", async () => {
    const { status, bytes } = await downloadPcap(filename, XAPIKEY_AUTH);
    expect(status).toBe(200);
    expect(Buffer.from(bytes)).toEqual(FAKE_CONTENT);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 3: sha256Partial is a hex digest (not full-file claim)
// ─────────────────────────────────────────────────────────────────────────────

describe("PCAP list — sha256Partial field is a 64-char hex partial fingerprint", () => {
  it("pcap/list entry uses sha256Partial (not sha256) and is valid hex", async () => {
    const { body } = await apiGet("/pcap/list");
    const b = body as { pcaps: Record<string, unknown>[] };
    const entry = b.pcaps[0]!;
    // Field must be named sha256Partial, not sha256 (sha256 would mislead consumers
    // into treating a 64-KiB-head digest as a full-file hash)
    expect("sha256" in entry).toBe(false);
    expect("sha256Partial" in entry).toBe(true);
    expect(entry["sha256Partial"]).toMatch(/^[0-9a-f]{64}$/);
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
    const { status } = await downloadPcap(filename);
    expect([401, 503]).toContain(status);
  });

  it("GET /pcap/download/:filename with wrong Bearer key → 401 or 503", async () => {
    const { status } = await downloadPcap(filename, { kind: "bearer", key: "bad-key" });
    expect([401, 503]).toContain(status);
  });

  it("GET /pcap/download/:filename with wrong x-api-key → 401 or 503", async () => {
    const { status } = await downloadPcap(filename, { kind: "xApiKey", key: "bad-key" });
    expect([401, 503]).toContain(status);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 5: Path-traversal and filename validation
// ─────────────────────────────────────────────────────────────────────────────

describe("PCAP upload — filename validation (path-traversal guard)", () => {
  // Note: path.basename() on "../../shadow.pcap" yields "shadow.pcap" which
  // IS a valid filename — the traversal is neutralised, not rejected.
  // These cases are ones where the filename itself is invalid after basename.
  const badFilenames: [string, string][] = [
    ["../etc/passwd",           "traversal — no .pcap extension"],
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

describe("PCAP download — path-traversal guard", () => {
  const badFilenames: [string, string][] = [
    ["../etc/passwd",     "traversal with .."],
    ["capture.txt",       "wrong extension"],
    ["capture.exe",       "wrong extension .exe"],
    [".pcap",             "bare .pcap"],
  ];

  for (const [name, label] of badFilenames) {
    it(`rejects download of "${name}" — ${label}`, async () => {
      const { status } = await downloadPcap(name, BEARER_AUTH);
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
    const { status } = await downloadPcap("ghost-99999999.pcap", BEARER_AUTH);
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
