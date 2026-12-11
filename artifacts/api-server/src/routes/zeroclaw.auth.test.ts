import { afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

const previousSecret = process.env.SESSION_SECRET;
process.env.SESSION_SECRET = "zeroclaw-auth-test-secret-only";

vi.mock("@workspace/db", () => ({
  db: {},
  pool: { query: vi.fn(async () => ({ rows: [] })), connect: vi.fn() },
  platformUsersTable: {},
}));
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string) => email.toLowerCase() === "admin@example.com",
  isSuperAdminEmail: () => false,
}));

const { createZeroClawRouter } = await import("./zeroclaw.js");
const { generateClerkExchangeToken, generatePlatformToken } = await import("../middleware/security.js");

afterAll(() => {
  if (previousSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = previousSecret;
});

interface FakePlatform {
  id: string;
  name: string;
  slug: string;
  token: string;
  enrolled_at: string;
  last_seen: string | null;
  event_count: number;
  chain_head: string;
  status: string;
  owner_email: string | null;
}

function makeFakeDb(initial: FakePlatform[] = []) {
  const platforms = new Map<string, FakePlatform>(initial.map(p => [p.id, { ...p }]));
  const receipts: Array<Record<string, unknown>> = [];

  const query = vi.fn(async (sql: string, params: any[] = []) => {
    const s = sql.trim();
    if (s.startsWith("SELECT * FROM zc_platforms WHERE id = $1")) {
      const row = platforms.get(params[0]);
      return { rows: row ? [{ ...row }] : [] };
    }
    if (s.startsWith("SELECT id, token, status FROM zc_platforms WHERE id = $1")) {
      const row = platforms.get(params[0]);
      return { rows: row ? [{ id: row.id, token: row.token, status: row.status }] : [] };
    }
    if (s.startsWith("INSERT INTO zc_platforms")) {
      const [id, name, slug, token, enrolled_at, last_seen, event_count, chain_head, status, owner_email] = params;
      const existing = platforms.get(id);
      platforms.set(id, {
        id,
        name,
        slug,
        token,
        enrolled_at: existing?.enrolled_at ?? enrolled_at,
        last_seen: existing?.last_seen ?? last_seen,
        event_count: existing?.event_count ?? event_count,
        chain_head: existing?.chain_head ?? chain_head,
        status: existing?.status ?? status,
        owner_email: existing?.owner_email ?? owner_email ?? null,
      });
      return { rows: [] };
    }
    if (s.startsWith("INSERT INTO zc_receipts")) {
      receipts.push({ platform_id: params[0], receipt_id: params[1], event_type: params[2] });
      return { rows: [] };
    }
    if (s.startsWith("UPDATE zc_platforms")) {
      const [chain_head, last_seen, id] = params;
      const row = platforms.get(id);
      if (row) {
        row.chain_head = chain_head;
        row.last_seen = last_seen;
        row.event_count += 1;
        row.status = "active";
      }
      return { rows: [] };
    }
    return { rows: [] };
  }) as any;

  const connect = vi.fn(async () => ({
    query,
    release: vi.fn(),
  })) as any;

  return { query, connect, platforms, receipts };
}

async function withServer(
  db: ReturnType<typeof makeFakeDb>,
  accounts: Record<string, { active: boolean; email: string; role?: string } | Error>,
  fn: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use(createZeroClawRouter({
    query: db.query,
    connect: db.connect,
    lookupPlatformAccount: async (id) => {
      const a = accounts[id];
      if (a instanceof Error) throw a;
      return a ? { ...a, role: a.role ?? "operator" } : null;
    },
  }));
  const server = http.createServer(app);
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  try {
    const { port } = server.address() as AddressInfo;
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>(r => server.close(() => r()));
  }
}

describe("POST /zeroclaw/platforms/enroll auth and ownership", () => {
  it("rejects unauthenticated and forged requests with 401", async () => {
    const db = makeFakeDb();
    await withServer(db, {}, async (base) => {
      const r1 = await fetch(`${base}/zeroclaw/platforms/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platformId: "pi-alpha", platformName: "Pi Alpha" }),
      });
      expect(r1.status).toBe(401);
      expect(db.platforms.size).toBe(0);

      const forged = jwt.sign({ email: "owner@example.com" }, "wrong-secret");
      const r2 = await fetch(`${base}/zeroclaw/platforms/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${forged}` },
        body: JSON.stringify({ platformId: "pi-alpha" }),
      });
      expect(r2.status).toBe(401);
    });
  });

  it("allows an authorized operator to enroll, blocks a different non-admin owner with 403, and keeps heartbeats working", async () => {
    const db = makeFakeDb();
    const ownerToken = generateClerkExchangeToken("owner@example.com", false, "user_owner");
    const otherToken = generateClerkExchangeToken("other@example.com", false, "user_other");
    const adminToken = generateClerkExchangeToken("admin@example.com", true, "user_admin");

    await withServer(db, {}, async (base) => {
      // Valid enroll by owner
      const enrollRes = await fetch(`${base}/zeroclaw/platforms/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ platformId: "pi-alpha", platformName: "Pi Alpha" }),
      });
      expect(enrollRes.status).toBe(200);
      const enrolled = await enrollRes.json() as any;
      expect(enrolled.ok).toBe(true);
      expect(enrolled.ownerEmail).toBe("owner@example.com");
      expect(typeof enrolled.token).toBe("string");

      // Wrong-owner re-enroll is rejected with 403
      const wrongOwnerRes = await fetch(`${base}/zeroclaw/platforms/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${otherToken}` },
        body: JSON.stringify({ platformId: "pi-alpha", platformName: "Hijacked" }),
      });
      expect(wrongOwnerRes.status).toBe(403);
      const wrongBody = await wrongOwnerRes.json() as any;
      expect(wrongBody.error).toBe("platform_owner_mismatch");

      // Admin can still re-enroll
      const adminRes = await fetch(`${base}/zeroclaw/platforms/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ platformId: "pi-alpha", platformName: "Pi Alpha Updated" }),
      });
      expect(adminRes.status).toBe(200);

      // Signed heartbeat from enrolled platform continues to work without an operator session
      const hbRes = await fetch(`${base}/zeroclaw/platforms/heartbeat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platformId: "pi-alpha", token: enrolled.token, eventType: "heartbeat" }),
      });
      expect(hbRes.status).toBe(200);
      const hb = await hbRes.json() as any;
      expect(hb.ok).toBe(true);
      expect(hb.platformId).toBe("pi-alpha");
      expect(db.receipts.length).toBe(1);
    });
  });

  it("refuses a disabled local account with 403", async () => {
    const db = makeFakeDb();
    const localToken = generatePlatformToken("u-disabled", "local@example.com", "Local", "operator");
    await withServer(db, { "u-disabled": { active: false, email: "local@example.com" } }, async (base) => {
      const res = await fetch(`${base}/zeroclaw/platforms/enroll`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localToken}` },
        body: JSON.stringify({ platformId: "pi-local" }),
      });
      expect(res.status).toBe(403);
      expect((await res.json() as any).error).toBe("platform_account_changed");
    });
  });
});

describe("POST /zeroclaw/train auth", () => {
  const trainPayload = {
    docTitle: "CMMC L2 Access Policy",
    category: "cmmc-l2",
    verticals: ["defense"],
    isCui: false,
  };

  it("rejects unauthenticated requests with 401", async () => {
    const db = makeFakeDb();
    await withServer(db, {}, async (base) => {
      const res = await fetch(`${base}/zeroclaw/train`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(trainPayload),
      });
      expect(res.status).toBe(401);
    });
  });

  it("requires an administrator for global coverage and never promotes heartbeat credentials to training authority", async () => {
    const db = makeFakeDb([{
      id: "pi-1",
      name: "Pi 1",
      slug: "pi-1",
      token: "scoped-platform-token-1234567890",
      enrolled_at: "2026-12-01T00:00:00.000Z",
      last_seen: null,
      event_count: 0,
      chain_head: "0123456789abcdef",
      status: "enrolled",
      owner_email: "owner@example.com",
    }]);
    const localToken = generatePlatformToken("u-ok", "op@example.com", "Operator", "operator");

    await withServer(db, { "u-ok": { active: true, email: "op@example.com" } }, async (base) => {
      // Ordinary operators cannot update global coverage.
      const opRes = await fetch(`${base}/zeroclaw/train`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localToken}` },
        body: JSON.stringify(trainPayload),
      });
      expect(opRes.status).toBe(403);

      const adminRes = await fetch(`${base}/zeroclaw/train`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${generateClerkExchangeToken("admin@example.com", true, "user_admin")}` },
        body: JSON.stringify(trainPayload),
      });
      expect(adminRes.status).toBe(200);

      // Valid scoped platform credential
      const platRes = await fetch(`${base}/zeroclaw/train`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Platform-Id": "pi-1",
          "X-Platform-Token": "scoped-platform-token-1234567890",
        },
        body: JSON.stringify(trainPayload),
      });
      expect(platRes.status).toBe(401);

      // Wrong platform credential -> 403
      const badPlatRes = await fetch(`${base}/zeroclaw/train`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Platform-Id": "pi-1",
          "X-Platform-Token": "wrong-token-00000000000000000000",
        },
        body: JSON.stringify(trainPayload),
      });
      expect(badPlatRes.status).toBe(401);
    });
  });
});
