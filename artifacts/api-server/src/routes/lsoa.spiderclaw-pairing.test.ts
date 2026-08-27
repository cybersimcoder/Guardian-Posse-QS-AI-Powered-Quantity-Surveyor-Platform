import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

vi.mock("@workspace/db", () => ({ pool: { query: vi.fn() } }));
vi.mock("../lib/mailer.js", () => ({ sendMail: vi.fn() }));
vi.mock("./lsoa-seal.js", () => ({
  buildPreSeal: vi.fn(),
  verifyLink: vi.fn(),
  sha256: (value: string) => value,
}));

import { pool } from "@workspace/db";
import lsoaRouter from "./lsoa.js";

type Ticket = { sessionId: string; used: boolean; expired: boolean };
const tickets = new Map<string, Ticket>();
const pairings = new Set<string>();

function setupPool(): void {
  vi.mocked(pool.query).mockImplementation((sql: unknown, values?: unknown[]) => {
    const query = String(sql);
    if (query.includes("CREATE TABLE") || query.includes("ALTER TABLE")) {
      return Promise.resolve({ rows: [], rowCount: 0 }) as never;
    }
    if (query === "SELECT session_id FROM lsoa_sessions WHERE session_id=$1") {
      return Promise.resolve({ rows: [{ session_id: values?.[0] }], rowCount: 1 }) as never;
    }
    if (query.includes("INSERT INTO lsoa_spiderclaw_pairing_tickets")) {
      tickets.set(String(values?.[0]), { sessionId: String(values?.[1]), used: false, expired: false });
      return Promise.resolve({ rows: [], rowCount: 1 }) as never;
    }
    if (query.includes("WITH node_lock AS")) {
      const [nodeId, ticketHash] = values as [string, string, string];
      const ticket = tickets.get(ticketHash);
      if (!ticket || ticket.used || ticket.expired || pairings.has(nodeId)) {
        return Promise.resolve({ rows: [], rowCount: 0 }) as never;
      }
      ticket.used = true;
      pairings.add(nodeId);
      return Promise.resolve({ rows: [{ session_id: ticket.sessionId }], rowCount: 1 }) as never;
    }
    if (query === "SELECT 1 FROM lsoa_spiderclaw_pairings WHERE node_id=$1") {
      const paired = pairings.has(String(values?.[0]));
      return Promise.resolve({ rows: paired ? [{ "?column?": 1 }] : [], rowCount: paired ? 1 : 0 }) as never;
    }
    return Promise.resolve({ rows: [], rowCount: 0 }) as never;
  });
}

async function withApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  app.use("/api", lsoaRouter);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

async function issueTicket(base: string): Promise<string> {
  const response = await fetch(`${base}/api/lsoa/spiderclaw/pairing/tickets`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-key": "test-admin-key" },
    body: JSON.stringify({ sessionId: "test-session-001" }),
  });
  expect(response.status).toBe(201);
  return (await response.json() as { ticket: string }).ticket;
}

async function enroll(base: string, ticket: string, nodeId: string): Promise<Response> {
  return fetch(`${base}/api/lsoa/spiderclaw/pairing/enroll`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ticket}` },
    body: JSON.stringify({ nodeId }),
  });
}

beforeEach(() => {
  process.env.ADMIN_KEY = "test-admin-key";
  tickets.clear();
  pairings.clear();
  setupPool();
});

afterEach(() => {
  delete process.env.ADMIN_KEY;
  vi.clearAllMocks();
});

describe("LSOA SpiderClaw pairing tickets", () => {
  it("rejects an expired ticket without returning a credential", async () => {
    await withApp(async (base) => {
      const ticket = await issueTicket(base);
      tickets.get(ticket)!.expired = true;
      const response = await enroll(base, ticket, "node-expired");
      const body = await response.json() as Record<string, unknown>;
      expect(response.status).toBe(401);
      expect(body).not.toHaveProperty("credential");
    });
  });

  it("consumes a ticket exactly once and never returns the credential again", async () => {
    await withApp(async (base) => {
      const ticket = await issueTicket(base);
      const first = await enroll(base, ticket, "node-once");
      const firstBody = await first.json() as Record<string, unknown>;
      expect(first.status).toBe(201);
      expect(firstBody.credential).toEqual(expect.any(String));

      const second = await enroll(base, ticket, "node-replay");
      const secondBody = await second.json() as Record<string, unknown>;
      expect(second.status).toBe(401);
      expect(secondBody).not.toHaveProperty("credential");
    });
  });

  it("reports a node conflict without consuming a valid ticket or exposing a credential", async () => {
    await withApp(async (base) => {
      pairings.add("node-conflict");
      const ticket = await issueTicket(base);
      const response = await enroll(base, ticket, "node-conflict");
      const body = await response.json() as Record<string, unknown>;
      expect(response.status).toBe(409);
      expect(body).not.toHaveProperty("credential");
      expect(tickets.get(ticket)?.used).toBe(false);
    });
  });
});