// ─── Smoke guard: meeting transcript upload→download key consistency ──────────
//
// WHAT THIS PROVES
// ────────────────
// The transcript upload flow is:
//   1. POST /storage/uploads/request-url   → presigned GCS URL + objectPath
//   2. PUT  <presignedUrl>                 → client uploads directly to GCS
//   3. PATCH /meetings/:id                 → stores objectPath as transcriptFileKey
//
// The download flow is:
//   4. GET /meetings/:id/transcript-file  → DB lookup → getObjectEntityFile(key) → stream
//
// After a server restart, only the DB row survives. This suite proves that the
// objectPath returned by step 1 (derived from normalizeObjectEntityPath on the
// real presigned URL) is accepted verbatim by getObjectEntityFile in step 4 on
// a completely fresh Express instance.
//
// MOCKING STRATEGY
// ────────────────
// Only the network boundary is mocked:
//   • @google-cloud/storage — bucket/file/stream operations (no real GCS calls)
//   • global.fetch calls to the Replit sidecar (http://127.0.0.1:1106) — returns
//     a deterministic fake signed GCS URL using the real bucket/object_name params
//   • @workspace/db — returns a meeting row whose transcriptFileKey is populated
//     with the REAL objectPath derived from step 1
//
// The real ObjectStorageService, normalizeObjectEntityPath, getObjectEntityFile,
// and all their path-manipulation logic run without modification.

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";

// ── Shared test constants ─────────────────────────────────────────────────────

const FAKE_BUCKET      = "test-bucket-smoke-523";
const FAKE_PRIVATE_DIR = `/${FAKE_BUCKET}/private-dir`;
const FAKE_CONTENT     = "Speaker A: Hello world.\nSpeaker B: How are you?\n";
const FAKE_FILENAME    = "q3-kickoff-2026-07-31.txt";
const SIDECAR_BASE     = "http://127.0.0.1:1106";

// ── Mutable state for GCS file-presence and DB rows ──────────────────────────
//
// vi.hoisted ensures these are available inside vi.mock() factory closures,
// which are evaluated before ordinary module-level code.

const state = vi.hoisted(() => ({
  fileMissing: false,
  meetingRows: [] as unknown[],
}));

// ── Mock @google-cloud/storage — GCS network boundary ────────────────────────

vi.mock("@google-cloud/storage", () => {
  class FakeFile {
    constructor(
      public bucketName: string,
      public name: string,
    ) {}

    async exists() {
      return [!state.fileMissing];
    }

    async getMetadata() {
      return [{ contentType: "text/plain", size: Buffer.byteLength(FAKE_CONTENT) }];
    }

    createReadStream() {
      return Readable.from([FAKE_CONTENT]);
    }
  }

  class FakeBucket {
    constructor(public name: string) {}
    file(name: string) {
      return new FakeFile(this.name, name);
    }
  }

  class Storage {
    bucket(name: string) {
      return new FakeBucket(name);
    }
  }

  return { Storage, File: FakeFile };
});

// ── Mock @workspace/db — CRM data layer ──────────────────────────────────────

vi.mock("@workspace/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => Promise.resolve(state.meetingRows),
      }),
    }),
    insert: () => ({
      values: () => ({ returning: () => Promise.resolve([]) }),
    }),
    update: () => ({
      set: () => ({ where: () => ({ returning: () => Promise.resolve([]) }) }),
    }),
    delete: () => ({ where: () => Promise.resolve() }),
  },
  // crm.ts calls pool.query() at module-init time for column bootstrap
  pool: {
    query: () => Promise.resolve({ rows: [] }),
  },
  crmMeetings:       {},
  crmContacts:       {},
  crmDeals:          {},
  crmActivities:     {},
  crmAuditLog:       {},
  crmWorkOrders:     {},
  crmChangeOrders:   {},
  crmCommunications: {},
}));

// ── Sidecar fetch interceptor ─────────────────────────────────────────────────
//
// objectStorage.ts calls the Replit sidecar at http://127.0.0.1:1106/... to
// get a signed GCS URL. We intercept that call and return a deterministic URL
// that is structurally identical to what the real sidecar would return:
//   https://storage.googleapis.com/<bucket>/<object_name>?X-Goog-Signature=...
//
// This URL is then fed to normalizeObjectEntityPath (real code) which produces
// the /objects/... key that gets stored in the DB.

let origFetch: typeof globalThis.fetch;

beforeAll(() => {
  // Set env vars that ObjectStorageService reads lazily (not at import time)
  process.env.PRIVATE_OBJECT_DIR      = FAKE_PRIVATE_DIR;
  process.env.PUBLIC_OBJECT_SEARCH_PATHS = `/${FAKE_BUCKET}/public`;

  origFetch = globalThis.fetch;

  globalThis.fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const urlStr =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : (input as Request).url;

    if (new URL(urlStr).pathname.startsWith("/api/crm/")) {
      const { generateToken } = await import("../middleware/security.js");
      const headers = new Headers(init?.headers);
      if (!headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${generateToken("transcript-fixture@example.test", false)}`);
      }
      init = { ...init, headers };
    }

    // Intercept sidecar signed-URL requests
    if (urlStr.startsWith(SIDECAR_BASE)) {
      const body = JSON.parse((init?.body as string) ?? "{}") as {
        bucket_name: string;
        object_name: string;
      };
      // Produce a realistic signed GCS URL (real sidecar would do the same)
      const signedUrl = [
        `https://storage.googleapis.com`,
        `/${body.bucket_name}/${body.object_name}`,
        `?X-Goog-Signature=fakesig&X-Goog-Expires=900`,
      ].join("");
      return new Response(JSON.stringify({ signed_url: signedUrl }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // All other fetch calls (to the test Express server) pass through
    return origFetch(input, init);
  };
});

afterAll(() => {
  globalThis.fetch = origFetch;
});

// ── Boot helpers ──────────────────────────────────────────────────────────────

async function bootServer(): Promise<{ server: http.Server; base: string }> {
  const express = (await import("express")).default;
  // Import routers after mocks are in place
  const { default: storageRouter } = await import("./storage.js");
  const { crmRouter }              = await import("./crm.js");

  const app = express();
  app.use(express.json());
  // Mirror production mount paths
  app.use("/api", storageRouter);
  app.use("/api/crm", crmRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, base };
}

function closeServer(server: http.Server): Promise<void> {
  return new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
}

// ── Suite 1: Upload contract — derive objectPath from the real endpoint ───────
//
// POST /storage/uploads/request-url exercises the real ObjectStorageService
// path generation and normalizeObjectEntityPath logic.  The returned objectPath
// is validated and then used in subsequent suites as the transcriptFileKey.

let derivedObjectPath = "";

describe("Upload contract — objectPath derivation from POST /storage/uploads/request-url", () => {
  let server: http.Server;
  let base: string;

  // Dynamic import of crm.ts pulls in localAiConfig, aiUtils, and the full
  // ObjectStorageService chain — allow 30 s for the module graph to load.
  beforeAll(async () => {
    ({ server, base } = await bootServer());
  }, 30_000);

  afterAll(() => closeServer(server));

  it("returns 200 with uploadURL and objectPath", async () => {
    const res = await fetch(`${base}/api/storage/uploads/request-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: FAKE_FILENAME,
        size: Buffer.byteLength(FAKE_CONTENT),
        contentType: "text/plain",
      }),
    });
    expect(res.status).toBe(200);
    const { uploadURL, objectPath } = (await res.json()) as {
      uploadURL: string;
      objectPath: string;
    };
    expect(uploadURL).toContain("storage.googleapis.com");
    expect(objectPath).toMatch(/^\/objects\//);
    // Capture for use in download suites
    derivedObjectPath = objectPath;
  });

  it("objectPath starts with /objects/ (accepted by getObjectEntityFile)", () => {
    // Asserted after the upload request above sets derivedObjectPath
    expect(derivedObjectPath).toMatch(/^\/objects\//);
  });

  it("objectPath does not contain the raw GCS bucket or sidecar hostname", () => {
    expect(derivedObjectPath).not.toContain("storage.googleapis.com");
    expect(derivedObjectPath).not.toContain("127.0.0.1");
    expect(derivedObjectPath).not.toContain(FAKE_BUCKET);
  });
});

// ── Suite 2: Download — happy path (server instance A) ───────────────────────
//
// transcriptFileKey is the REAL objectPath derived from the upload contract
// test above, not a hardcoded string.

describe("GET /meetings/:id/transcript-file — happy path (server instance A)", () => {
  let server: http.Server;
  let base: string;

  // 30 s — same module-graph cost as the first bootServer() call.
  beforeAll(async () => {
    state.fileMissing = false;
    state.meetingRows = [
      {
        id: 42,
        transcriptFileKey: derivedObjectPath,
        transcriptFilename: FAKE_FILENAME,
        transcriptText: null,
        followUpRequired: false,
        contactId: null, dealId: null, workOrderId: null,
        title: "Q3 Kickoff",
        meetingType: "kickoff",
        notes: null, outcome: null,
        crtaReceiptHash: "sha256:abc",
        heldAt: new Date(), createdAt: new Date(), updatedAt: new Date(),
      },
    ];
    ({ server, base } = await bootServer());
  }, 30_000);

  afterAll(() => closeServer(server));

  it("returns 200 for a meeting whose transcriptFileKey was derived from the upload endpoint", async () => {
    const res = await fetch(`${base}/api/crm/meetings/42/transcript-file`);
    expect(res.status).toBe(200);
  });

  it("Content-Disposition is attachment with the stored filename", async () => {
    const res = await fetch(`${base}/api/crm/meetings/42/transcript-file`);
    const cd = res.headers.get("content-disposition") ?? "";
    expect(cd).toBe(`attachment; filename="${FAKE_FILENAME}"`);
  });

  it("returns the transcript body verbatim", async () => {
    const res = await fetch(`${base}/api/crm/meetings/42/transcript-file`);
    const text = await res.text();
    expect(text).toBe(FAKE_CONTENT);
  });

  it("Content-Type is text/plain", async () => {
    const res = await fetch(`${base}/api/crm/meetings/42/transcript-file`);
    expect(res.headers.get("content-type")).toContain("text/plain");
  });
});

// ── Suite 3: Restart survivability (server instance B) ───────────────────────
//
// A brand-new Express instance is booted; it shares nothing in memory with
// instance A.  The only shared state is the DB row (state.meetingRows).
// Success proves the download flow requires no in-memory state that would be
// lost on a server restart.

describe("GET /meetings/:id/transcript-file — restart survivability (server instance B)", () => {
  let serverB: http.Server;
  let baseB: string;

  // 30 s — same module-graph load cost as the first bootServer() call.
  beforeAll(async () => {
    // Ensure the meeting row still uses the upload-derived key
    state.fileMissing = false;
    // meetingRows already set by suite 2 — no change needed
    ({ server: serverB, base: baseB } = await bootServer());
  }, 30_000);

  afterAll(() => closeServer(serverB));

  it("fresh server instance resolves the upload-derived /objects/… key (simulates restart)", async () => {
    const res = await fetch(`${baseB}/api/crm/meetings/42/transcript-file`);
    expect(res.status).toBe(200);
  });

  it("Content-Disposition is correct on the restarted instance", async () => {
    const res = await fetch(`${baseB}/api/crm/meetings/42/transcript-file`);
    expect(res.headers.get("content-disposition")).toBe(
      `attachment; filename="${FAKE_FILENAME}"`,
    );
  });

  it("transcript body is identical on the restarted instance", async () => {
    const res = await fetch(`${baseB}/api/crm/meetings/42/transcript-file`);
    expect(await res.text()).toBe(FAKE_CONTENT);
  });
});

// ── Suite 4: Error paths ──────────────────────────────────────────────────────

describe("GET /meetings/:id/transcript-file — error paths", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    state.fileMissing = false;
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns 404 when the meeting has no transcriptFileKey", async () => {
    state.meetingRows = [
      {
        id: 43, transcriptFileKey: null, transcriptFilename: null,
        title: "No-file meeting", meetingType: "meeting",
        heldAt: new Date(), createdAt: new Date(), updatedAt: new Date(),
      },
    ];
    const res = await fetch(`${base}/api/crm/meetings/43/transcript-file`);
    expect(res.status).toBe(404);
  });

  it("returns 404 when the meeting row does not exist", async () => {
    state.meetingRows = [];
    const res = await fetch(`${base}/api/crm/meetings/999/transcript-file`);
    expect(res.status).toBe(404);
  });

  it("returns 404 when the key is valid but the file is absent from object storage", async () => {
    state.fileMissing = true;
    state.meetingRows = [
      {
        id: 42, transcriptFileKey: derivedObjectPath, transcriptFilename: FAKE_FILENAME,
        title: "Q3 Kickoff", meetingType: "kickoff",
        heldAt: new Date(), createdAt: new Date(), updatedAt: new Date(),
      },
    ];
    const res = await fetch(`${base}/api/crm/meetings/42/transcript-file`);
    expect(res.status).toBe(404);
    state.fileMissing = false;
  });
});
