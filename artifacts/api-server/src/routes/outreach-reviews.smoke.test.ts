import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import { createHash } from "node:crypto";

const { execute, txExecute, txInsert, insert } = vi.hoisted(() => ({
  execute: vi.fn(),
  txExecute: vi.fn(),
  txInsert: vi.fn(() => ({ values: vi.fn().mockResolvedValue([]) })),
  insert: vi.fn(() => ({ values: vi.fn().mockResolvedValue([]) })),
}));
vi.mock("@workspace/db", () => ({
  db: { execute, transaction: vi.fn(async (fn: any) => fn({ execute: txExecute, insert: txInsert })), insert },
  recruiterMessagesTable: {},
  auditLogsTable: {},
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    const who = req.headers["x-test-user"];
    if (!who) { res.status(401).json({ error: "Authentication required." }); return; }
    req.verifiedEmail = who;
    req.verifiedIsAdmin = who === "reviewer@example.com";
    next();
  },
}));

import router from "./outreach-reviews.js";

function app() {
  const value = express();
  value.use(express.json());
  value.use(router);
  return value;
}

async function request(method: string, path: string, body?: unknown, user?: string) {
  const server = app().listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const address = server.address() as http.AddressInfo;
  try {
    return await fetch(`http://127.0.0.1:${address.port}${path}`, {
      method, headers: { "content-type": "application/json", ...(user ? { "x-test-user": user } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } finally { server.close(); }
}

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

describe("outreach review adversarial request behavior", () => {
  beforeEach(() => {
    execute.mockReset();
    txExecute.mockReset();
    insert.mockClear();
    // The first three statements are durable bootstrap DDL. Subsequent values
    // are selected by each test's explicit mock implementation.
    execute.mockResolvedValue({ rows: [] });
  });

  it("rejects anonymous requests before any SQL", async () => {
    const response = await request("GET", "/recruiting/outreach-reviews");
    expect(response.status).toBe(401);
    expect(execute).not.toHaveBeenCalled();
  });

  it("does not let an authenticated owner request another owner's message", async () => {
    txExecute.mockResolvedValue({ rows: [] });
    execute.mockImplementation(async (query: any) => {
      const text = JSON.stringify(query);
      if (text.includes("SELECT m.id")) return { rows: [] };
      return { rows: [] };
    });
    const response = await request("POST", "/recruiting/outreach-reviews/request-review",
      { messageId: 99, reviewerEmail: "reviewer@example.com" }, "owner@example.com");
    expect(response.status).toBe(404);
    expect(insert).not.toHaveBeenCalled();
    const queryText = txExecute.mock.calls.map((call: any[]) => JSON.stringify(call[0])).find((text: string) => text.includes("owner_email")) ?? "";
    expect(queryText).toContain("owner_email");
  });

  it("only permits admin queue access and binds queue SQL to the verified reviewer", async () => {
    expect((await request("GET", "/recruiting/outreach-reviews/queue", undefined, "owner@example.com")).status).toBe(403);
    execute.mockResolvedValue({ rows: [] });
    const response = await request("GET", "/recruiting/outreach-reviews/queue", undefined, "reviewer@example.com");
    expect(response.status).toBe(200);
    const queueQuery = JSON.stringify(execute.mock.calls.at(-1)?.[0]);
    expect(queueQuery).toContain("reviewer_email");
  });

  it("rejects a decision by a different admin reviewer", async () => {
    execute.mockResolvedValue({ rows: [] });
    const response = await request("POST", "/recruiting/outreach-reviews/12/decision",
      { decision: "approve" }, "other-admin@example.com");
    expect(response.status).toBe(403);
  });

  it("approves only an unchanged draft and has no mail side effect", async () => {
    const subject = "Hello";
    const body = "Draft body";
    execute.mockResolvedValue({ rows: [] }); // bootstrap
    txExecute
      .mockResolvedValueOnce({ rows: [{ subject_hash: hash(subject), body_hash: hash(body), subject, body_md: body, message_id: 7 }] })
      .mockResolvedValueOnce({ rows: [{ id: 12, message_id: 7, status: "approved" }] });
    const response = await request("POST", "/recruiting/outreach-reviews/12/decision",
      { decision: "approve" }, "reviewer@example.com");
    expect(response.status).toBe(200);
    expect(txExecute.mock.calls[0][0].queryChunks.some((chunk: any) => String(chunk.value ?? "").includes("FOR UPDATE"))).toBe(true);
    expect(txInsert).toHaveBeenCalled(); // audit provenance only; no email service is imported/called
  });
});