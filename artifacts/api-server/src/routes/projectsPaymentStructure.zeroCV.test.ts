// ── Guard test: PUT /projects/:id/payment-structure rejects contractValue ≤ 0 (ref-1018)
//
// The route already has the guard:
//   if (typeof contractValue !== "number" || contractValue <= 0)
//     return res.status(400).json({ error: "contractValue must be a positive number" });
//
// This test confirms the guard is wired correctly so that a zero (or negative)
// contractValue can NEVER overwrite a real value stored in the database.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import projectsRouter from "./projects.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", projectsRouter);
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

async function putPaymentStructure(projectId: number, body: object): Promise<{ status: number; body: unknown }> {
  await serverReady;
  const res = await fetch(`${baseUrl}/projects/${projectId}/payment-structure`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let json: unknown;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, body: json };
}

describe("PUT /projects/:id/payment-structure — zero contract value guard (#1018)", () => {
  it("rejects contractValue = 0 with 400", async () => {
    const { status, body } = await putPaymentStructure(1, {
      contractValue: 0,
      tranches: [{ label: "T1", pct: 100, status: "pending" }],
    });
    expect(status).toBe(400);
    expect((body as any)?.error).toMatch(/contractValue must be a positive number/i);
  });

  it("rejects contractValue < 0 with 400", async () => {
    const { status, body } = await putPaymentStructure(1, {
      contractValue: -1000,
      tranches: [{ label: "T1", pct: 100, status: "pending" }],
    });
    expect(status).toBe(400);
    expect((body as any)?.error).toMatch(/contractValue must be a positive number/i);
  });

  it("rejects missing contractValue (undefined → string coercion is guarded) with 400", async () => {
    const { status } = await putPaymentStructure(1, {
      tranches: [{ label: "T1", pct: 100, status: "pending" }],
    });
    // No contractValue → typeof check fails → 400
    expect(status).toBe(400);
  });

  it("rejects contractValue as a string '5000' (must be a number) with 400", async () => {
    const { status } = await putPaymentStructure(1, {
      contractValue: "5000",
      tranches: [{ label: "T1", pct: 100, status: "pending" }],
    });
    expect(status).toBe(400);
  });

  it("positive contractValue passes the guard (auth then fails — but guard is NOT triggered)", async () => {
    const { status } = await putPaymentStructure(1, {
      contractValue: 250000,
      tranches: [{ label: "T1", pct: 100, status: "pending" }],
    });
    // Auth kicks in (401) or DB lookup fails (404) — anything except 400 from the guard
    // confirms the guard passed and downstream logic ran.
    expect(status).not.toBe(400);
  });
});
