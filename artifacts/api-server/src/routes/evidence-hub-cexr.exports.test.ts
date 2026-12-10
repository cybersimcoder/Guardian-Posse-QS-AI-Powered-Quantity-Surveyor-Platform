import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdirSync, writeFileSync } from "node:fs";
import ExcelJS from "exceljs";

const fixture = vi.hoisted(() => ({ query: vi.fn(), auth: vi.fn(), mail: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query: fixture.query } }));
vi.mock("../middleware/security.js", () => ({ requireAuth: fixture.auth }));
vi.mock("./evidence-hub-trend.js", () => ({ ensureSnapshotTableReady: async () => {} }));
vi.mock("./evidence-hub-eccl.js", () => ({ ecclTableReady: Promise.resolve() }));
vi.mock("../lib/mailer.js", () => ({ sendMail: fixture.mail }));
import { cexrRouter } from "./evidence-hub-cexr.js";

let server: Server | undefined;
beforeEach(() => {
  fixture.auth.mockReset().mockImplementation((_req, _res, next) => next());
  fixture.mail.mockReset();
  fixture.query.mockReset().mockImplementation(async (sql: string) => {
    if (sql.includes("COUNT(*) AS count")) return { rows: [{ count: "2" }] };
    if (sql.includes("snapshot_date::text")) return { rows: [{
      hub_id: "cmmc-hub", score: 50, met: 1, partial: 1, not_met: 0, na: 0,
      total_controls: 2, overdue_count: 0, snapshot_date: "2026-12-05",
    }] };
    return { rows: [] };
  });
});
afterEach(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
    server = undefined;
  }
  vi.restoreAllMocks();
});
async function request(path: string) {
  const app = express();
  app.use("/api/evidence-hub/cexr", cexrRouter);
  server = createServer(app);
  await new Promise<void>(resolve => server!.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return fetch(`http://127.0.0.1:${port}/api/evidence-hub/cexr/${path}`);
}

describe("overall executive report exports with synthetic sources", () => {
  it("renders the real printable route with paper-safe text and repeated table headers", async () => {
    const response = await request("print");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain("Compliance Executive Report");
    expect(html).toContain("CMMC Level 2");
    expect(html).toContain("50%");
    expect(html).toContain(".section td { color: #1E293B !important; }");
    expect(html).toContain(".header *, .footer * { color: #0F172A !important; }");
    expect(html).toContain("thead { display: table-header-group; }");
    expect(fixture.auth).toHaveBeenCalledOnce();
    expect(fixture.mail).not.toHaveBeenCalled();
    const preview = new URL("../../../../generated-artifacts/evidence-report-preview.html", import.meta.url);
    mkdirSync(new URL(".", preview), { recursive: true });
    writeFileSync(preview,
      html.replace("<body>", '<body><p style="padding:12px;color:#0f172a;background:#eef2f6">Synthetic layout verification — not customer evidence.</p>'));
  });
  it("returns an actual readable Excel workbook from the export route", async () => {
    const response = await request("export.xlsx");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain(".xlsx");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(Buffer.from(await response.arrayBuffer()));
    expect(workbook.worksheets.length).toBeGreaterThanOrEqual(2);
    const values = workbook.worksheets.flatMap(sheet =>
      sheet.getSheetValues().map(row => JSON.stringify(row))).join("\n");
    expect(values).toContain("CMMC Level 2");
    expect(fixture.auth).toHaveBeenCalledOnce();
    expect(fixture.mail).not.toHaveBeenCalled();
  });
  it("does not return a report when its source read fails", async () => {
    fixture.query.mockRejectedValue(new Error("Synthetic source unavailable"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await request("print");
    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.text()).not.toContain("<!DOCTYPE");
  });
});
