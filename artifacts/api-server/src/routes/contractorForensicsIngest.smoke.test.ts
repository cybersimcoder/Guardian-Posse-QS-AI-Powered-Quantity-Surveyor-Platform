// ─── Smoke guard: contractor-forensics /ingest text-extraction pipeline ────────
//
// WHAT THIS PROVES
// ────────────────
// The extractPdfText() helper went through four broken states before landing on
// the correct import pattern:
//
//   createRequire(import.meta.url) → "pdf-parse/lib/pdf-parse.js"
//
// The root index.js of pdf-parse runs a self-test that opens
// ./test/data/05-versions-space.pdf, which throws ENOENT in any non-dev
// environment.  The lib/ entry skips that self-test entirely.
//
// This suite exercises the POST /contractor-forensics/ingest HTTP endpoint
// end-to-end (real pdf-parse, real mammoth, no AI call) to confirm:
//   1. A multi-page PDF (14 pages) extracts text from ALL pages — not just the
//      first (would regress if the { max: 0 } option were accidentally removed).
//   2. A DOCX file extracts text correctly via mammoth.
//   3. A CSV/TXT file is returned verbatim as UTF-8 text.
//   4. The endpoint returns the correct docType heuristic for an invoice.
//   5. An unsupported extension gets a 400 (not a 500 or silent empty).
//   6. An empty/binary-only file returns 422 rather than producing a bogus result.
//
// MOCKING STRATEGY
// ────────────────
// Only @workspace/db is mocked — localAiConfig.ts imports it at module load
// time (for AI-timeout override reads) but the /ingest route never touches the
// DB.  No AI provider is called during ingest; those calls only happen in the
// /contractor-forensics (analysis) and /detect endpoints.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

// ── Stub @workspace/db BEFORE importing the router ────────────────────────────
// localAiConfig.ts reads the DB at module load time to cache the AI-timeout
// override.  We resolve the promise immediately with no rows so the router
// boots without a real DB connection.

vi.mock("@workspace/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve([]),
        }),
      }),
    }),
  },
  platformSettingsTable: {},
}));

// ── Minimal DOCX fixture ──────────────────────────────────────────────────────
//
// A valid OOXML ZIP containing a single-page word/document.xml with invoice
// text.  Generated offline with Python's zipfile module so the test has no
// build-time dependency on pdfkit, docx, or any other generator library.
// Content: "INVOICE #1001 / Vendor: Acme Corp / Total: $12,345.00 / Bill To: Project Owner"

const MINIMAL_DOCX_B64 =
  "UEsDBBQAAAAIACGTAV15bjPX6AAAAK0BAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbH1QyU7DMBD9" +
  "FWuuKHHggBCK0wPLETiUDxjZk8SqN3nc0v49Tlt6QIXjzFv1+tXeO7GjzDYGBbdtB4KCjsaGSc" +
  "Hn+rV5AMEFg0EXAyk4EMNq6NeHRCyqNrCCuZT0KCXrmTxyGxOFiowxeyz1zJNMqDc4kbzrunup" +
  "YygUSlMWDxj6Zxpx64p42df3qUcmxyCeTsQlSwGm5KzGUnG5C+ZXSnNOaKvyyOHZJr6pBJBXEx" +
  "bk74Cz7r0Ok60h8YG5vKGvLPkVs5Em6q2vyvZ/mys94zhaTRf94pZy1MRcF/euvSAebfjpL49z" +
  "D99QSwMEFAAAAAgAIZMBXZv9N+qtAAAAKQEAAAsAAABfcmVscy8ucmVsc43POw7CMAwG4KtE3mla" +
  "BoRQ0y4IqSsqB7ASN61oHkrCo7cnAwNFDIy2f3+W6/ZpZnanECdnBVRFCYysdGqyWsClP232wG" +
  "JCq3B2lgQsFKFt6jPNmPJKHCcfWTZsFDCm5A+cRzmSwVg4TzZPBhcMplwGzT3KK2ri27Lc8fBp" +
  "wNpknRIQOlUB6xdP/9huGCZJRydvhmz6ceIrkWUMmpKAhwuKq3e7yCzwpuarF5sXUEsDBBQAAAAI" +
  "ACGTAV04qJtv4wAAAHwBAAARAAAAd29yZC9kb2N1bWVudC54bWyFkE9PwzAMxb9KFHaEJh1/hKK2" +
  "E0wg7cJ2KLuHxGydkjhyAmXfnmYckBDSLj/Lz35PspvFl3fsEygNGFpeV5IzCAbtEHYtf+2fr+" +
  "45S1kHqx0GaPkREl90zagsmg8PIbMpICQ1tnyfc1RCJLMHr1OFEcI0e0fyOk8t7cSIZCOhgZSm" +
  "fO/EXMo74fUQeIl8Q3ssNRZQQe5WL9v1avnELmop60YUqZBOjH+3txAskmIPxgNbIsWzjh6zdorN" +
  "6vnl9c1tJeVZx+PgHOtRsQ3hAUxm6zEA/WtL03hD4iT8HCd+H9d9A1BLAwQUAAAACAAhkwFd6f" +
  "nBk3sAAACbAAAAHAAAAHdvcmQvX3JlbHMvZG9jdW1lbnQueG1sLnJlbHNVzEEOAiEMheGrkO4d0I" +
  "UxBpidBzB6gGamApEphBKjt5elLl/+vM/O7y2rFzVJhR3sJwOKeClr4uDgfrvsTqCkI6+YC5OD" +
  "DwnM3l4pYx8XiamKGgaLg9h7PWstS6QNZSqVeJRHaRv2MVvQFZcnBtIHY466/Rrgrf5D/RdQSwEC" +
  "FAMUAAAACAAhkwFdeW4z1+gAAACtAQAAEwAAAAAAAAAAAAAAgAEAAAAAW0NvbnRlbnRfVHlwZXNd" +
  "LnhtbFBLAQIUAxQAAAAIACGTAV2b/TfqrQAAACkBAAALAAAAAAAAAAAAAACAARkBAABfcmVscy8u" +
  "cmVsc1BLAQIUAxQAAAAIACGTAV04qJtv4wAAAHwBAAARAAAAAAAAAAAAAACAAe8BAAB3b3JkL2Rv" +
  "Y3VtZW50LnhtbFBLAQIUAxQAAAAIACGTAV3p+cGTewAAAJsAAAAcAAAAAAAAAAAAAACAAQEDAAB3" +
  "b3JkL19yZWxzL2RvY3VtZW50LnhtbC5yZWxzUEsFBgAAAAAEAAQAAwEAALYDAAAAAA==";

// ── PDF fixture path ───────────────────────────────────────────────────────────
//
// 01-valid.pdf from pdf-parse's own test suite: 14 pages, ~82 KB of
// extracted text — ideal for the all-pages assertion.

const PDF_FIXTURE_PATH = resolve(
  __dirname,
  "../../../../node_modules/.pnpm/pdf-parse@1.1.1/node_modules/pdf-parse/test/data/01-valid.pdf",
);

// ── Boot helpers ──────────────────────────────────────────────────────────────

async function bootServer(): Promise<{ server: http.Server; base: string }> {
  const express = (await import("express")).default;
  const { default: forensicsRouter } = await import("./contractor-forensics.js");

  const app = express();
  app.use(express.json({ limit: "20mb" }));
  app.use("/api", forensicsRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, base };
}

function closeServer(server: http.Server): Promise<void> {
  return new Promise<void>((res, rej) =>
    server.close((err) => (err ? rej(err) : res())),
  );
}

// ─────────────────────────────────────────────────────────────────────────────

describe("POST /api/contractor-forensics/ingest — PDF extraction", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns 200 for a valid multi-page PDF", async () => {
    const pdfBuf = readFileSync(PDF_FIXTURE_PATH);
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "test-invoice.pdf",
        contentBase64: pdfBuf.toString("base64"),
      }),
    });
    expect(res.status).toBe(200);
  });

  it("extracts text from ALL 14 pages (charCount > 50 000)", async () => {
    // If max:0 were missing or set to 1 the 14-page fixture would yield
    // < 8 000 chars (only the first page). The { max: 0 } option instructs
    // pdf-parse to read every page, producing ~82 000 chars total.
    const pdfBuf = readFileSync(PDF_FIXTURE_PATH);
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "multipage.pdf",
        contentBase64: pdfBuf.toString("base64"),
      }),
    });
    const body = await res.json() as {
      charCount: number;
      wordCount: number;
      text: string;
    };
    // Confirm all-pages extraction: text from a 14-page academic PDF should
    // be well above 50 000 characters.
    expect(body.charCount).toBeGreaterThan(50_000);
    expect(body.wordCount).toBeGreaterThan(5_000);
  });

  it("returns non-empty excerpt and filename in the response", async () => {
    const pdfBuf = readFileSync(PDF_FIXTURE_PATH);
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "multipage.pdf",
        contentBase64: pdfBuf.toString("base64"),
      }),
    });
    const body = await res.json() as {
      filename: string;
      excerpt: string;
      financialSignals: string[];
    };
    expect(body.filename).toBe("multipage.pdf");
    expect(body.excerpt.length).toBeGreaterThan(10);
  });

  it("does NOT throw ENOENT (confirms lib/ entry-point avoids the pdf-parse self-test)", async () => {
    // The root pdf-parse index.js tries to open
    // ./test/data/05-versions-space.pdf at import time and throws ENOENT in
    // any environment where that relative path doesn't exist.  If the import
    // pattern regresses, the server returns 500 with "ENOENT" in the message.
    const pdfBuf = readFileSync(PDF_FIXTURE_PATH);
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "enoent-guard.pdf",
        contentBase64: pdfBuf.toString("base64"),
      }),
    });
    const text = await res.text();
    expect(text).not.toContain("ENOENT");
    expect(res.status).toBe(200);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe("POST /api/contractor-forensics/ingest — DOCX extraction", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns 200 for a valid DOCX file", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "acme-invoice.docx",
        contentBase64: MINIMAL_DOCX_B64,
      }),
    });
    expect(res.status).toBe(200);
  });

  it("extracts the vendor name and invoice number from DOCX body text", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "acme-invoice.docx",
        contentBase64: MINIMAL_DOCX_B64,
      }),
    });
    const body = await res.json() as {
      text: string;
      charCount: number;
      wordCount: number;
    };
    expect(body.text).toContain("Acme Corp");
    expect(body.text).toContain("1001");
    expect(body.charCount).toBeGreaterThan(10);
    expect(body.wordCount).toBeGreaterThan(3);
  });

  it("classifies the DOCX as Invoice based on heuristic text match", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "acme-invoice.docx",
        contentBase64: MINIMAL_DOCX_B64,
      }),
    });
    const body = await res.json() as { docType: string };
    expect(body.docType).toBe("Invoice");
  });

  it("extracts the dollar amount as a financial signal", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "acme-invoice.docx",
        contentBase64: MINIMAL_DOCX_B64,
      }),
    });
    const body = await res.json() as { financialSignals: string[] };
    // The fixture contains "$12,345.00"
    expect(body.financialSignals.some((s) => s.includes("12,345"))).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe("POST /api/contractor-forensics/ingest — CSV extraction", () => {
  let server: http.Server;
  let base: string;

  const CSV_CONTENT = [
    "Vendor,Invoice,Amount,Date",
    "Acme Corp,INV-001,$5000.00,2026-01-15",
    "BuildRight LLC,INV-002,$12500.50,2026-01-22",
    "NuClear Services,INV-003,$75000.00,2026-02-01",
  ].join("\n");

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns 200 for a CSV file", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "spend-report.csv",
        contentBase64: Buffer.from(CSV_CONTENT, "utf-8").toString("base64"),
      }),
    });
    expect(res.status).toBe(200);
  });

  it("returns the CSV content verbatim as the extracted text", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "spend-report.csv",
        contentBase64: Buffer.from(CSV_CONTENT, "utf-8").toString("base64"),
      }),
    });
    const body = await res.json() as { text: string; charCount: number };
    expect(body.text).toBe(CSV_CONTENT);
    expect(body.charCount).toBe(CSV_CONTENT.length);
  });

  it("extracts dollar amount signals from CSV rows", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "spend-report.csv",
        contentBase64: Buffer.from(CSV_CONTENT, "utf-8").toString("base64"),
      }),
    });
    const body = await res.json() as { financialSignals: string[] };
    // CSV contains $5000.00, $12500.50, $75000.00
    expect(body.financialSignals.length).toBeGreaterThan(0);
  });

  it("also accepts .tsv extension", async () => {
    const tsv = CSV_CONTENT.replace(/,/g, "\t");
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "spend-report.tsv",
        contentBase64: Buffer.from(tsv, "utf-8").toString("base64"),
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as { text: string };
    expect(body.text).toBe(tsv);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe("POST /api/contractor-forensics/ingest — error paths", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns 400 when filename is missing", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contentBase64: Buffer.from("hello").toString("base64"),
      }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toMatch(/filename/i);
  });

  it("returns 400 when contentBase64 is missing", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: "test.csv" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toMatch(/contentBase64/i);
  });

  it("returns 400 for an unsupported file extension (.xlsx)", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "spreadsheet.xlsx",
        contentBase64: Buffer.from("PK fake xlsx").toString("base64"),
      }),
    });
    expect(res.status).toBe(400);
    const body = await res.json() as { error: string };
    expect(body.error).toMatch(/unsupported/i);
  });

  it("returns 422 for a CSV that decodes to only whitespace", async () => {
    const res = await fetch(`${base}/api/contractor-forensics/ingest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: "empty.csv",
        contentBase64: Buffer.from("   \n\t\n   ", "utf-8").toString("base64"),
      }),
    });
    expect(res.status).toBe(422);
    const body = await res.json() as { error: string };
    expect(body.error).toMatch(/Could not extract/i);
  });
});
