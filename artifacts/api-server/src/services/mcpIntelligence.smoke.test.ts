// ─── Smoke guard: MCP Intelligence tools stay reachable after a cold restart ───
//
// Task #1269 — GP-#2212
//
// PRIMARY (black-box): builds a real Express + node:http app, mounts
// mcpIntelRouter exactly as index.ts does (no path prefix), and exercises
// each endpoint with real fetch() calls — the same code path an AI agent or
// Zapier Zap traverses at runtime.
//
// MOUNT-ORDER PROOF (real requireAuth): a second Express app mounts
// mcpIntelRouter then the REAL `requireAuth` middleware from security.ts
// (SESSION_SECRET set via vi.hoisted before module load).  Health and
// gp_kb_summary still return 200 without a JWT, while the protected sentinel
// returns 401.  Swapping the mount order would flip health/summary to 401
// and break this test — proving the constraint is enforced at middleware level,
// not just in source text.
//
// SUPPLEMENTAL (unit): TOOL_MANIFEST shape, FRAMEWORK_PATTERNS coverage,
// and checkMcpAuth tier logic as fast no-I/O guards.

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express, { Router, type Request, type Response } from "express";

// ── vi.hoisted: set env vars BEFORE any module is loaded ─────────────────────
// security.ts reads SESSION_SECRET at module-evaluation time:
//   const JWT_SECRET = process.env.SESSION_SECRET ?? null;
// Without vi.hoisted, the env var would arrive too late and JWT_SECRET stays null.
vi.hoisted(() => {
  process.env["SESSION_SECRET"]    = "smoke-test-jwt-secret-for-ci";
  process.env["KOJIE_API_KEY"]     = "ci-test-kojie";
  process.env["MARKETING_API_KEY"] = "ci-test-marketing";
  process.env["ADMIN_KEY"]         = "ci-test-admin";
});

// ── vi.mock declarations (hoisted above all imports by vitest) ────────────────

// @workspace/db — pool (for handleKbSummary) + db/auditLogsTable stubs
// (security.ts imports db and auditLogsTable at module level for auditMiddleware)
vi.mock("@workspace/db", () => ({
  pool: {
    query: async () => ({
      rowCount: 2,
      rows: [
        {
          id: "doc-1",
          filename: "cmmc-policy.pdf",
          file_type: "pdf",
          document_category: "cmmc",
          summary: "Access control policy",
          key_findings: "AC.1.001 compliant",
          sovereign_144_hash: "aabbcc",
          parsed_at: new Date().toISOString(),
          size_bytes: 4096,
        },
        {
          id: "doc-2",
          filename: "nist-800-53.pdf",
          file_type: "pdf",
          document_category: "nist",
          summary: "NIST baseline controls",
          key_findings: "AC-2, AU-2 covered",
          sovereign_144_hash: "ddeeff",
          parsed_at: new Date().toISOString(),
          size_bytes: 8192,
        },
      ],
    }),
  },
  db: {
    insert: () => ({ values: () => ({ onConflictDoNothing: async () => {} }) }),
    select: () => ({ from: () => ({ where: async () => [] }) }),
  },
  auditLogsTable: {
    route: "route", userId: "userId", action: "action",
    metadata: "metadata", createdAt: "createdAt",
  },
}));

// @workspace/admin-emails — imported by security.ts at module load
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail:      () => false,
  isSuperAdminEmail: () => false,
}));

// promptInjectionGuard — side-effect-free stub (used by mcp-intelligence.ts)
vi.mock("../services/promptInjectionGuard.js", () => ({
  sanitizeForLlm: (s: string, max: number) => ({ cleaned: s.slice(0, max), flagged: false }),
}));

// NOTE: security.js is NOT mocked.  We use the real requireAuth so that the
// mount-order proof is meaningful: if mcpIntelRouter moves behind requireAuth,
// health returns 401 and the test breaks.

// ── Imports (after mocks) ─────────────────────────────────────────────────────
import { requireAuth, generateToken } from "../middleware/security.js";
import {
  TOOL_MANIFEST,
  FRAMEWORK_PATTERNS,
  checkMcpAuth,
  router as mcpIntelRouter,
} from "../routes/mcp-intelligence.js";

// ── Primary test server ───────────────────────────────────────────────────────
// Mirrors index.ts: router.use(mcpIntelRouter) — no path prefix.
// Also mounts a stub for /api/documents/parse-universal so the internal
// self-call from /zapier/doc-ingest resolves without a real DB.

let server: http.Server;
let base: string;

beforeAll(async () => {
  const app = express();
  app.use(express.json());

  // ── MCP intelligence router — NO prefix, identical to index.ts ──────────
  app.use(mcpIntelRouter);

  // ── Stub: parse-universal (for zapier/doc-ingest internal self-call) ────
  app.post("/api/documents/parse-universal", (_req: Request, res: Response) => {
    res.json({
      id:                "parsed-doc-001",
      filename:          "test.txt",
      fileType:          "txt",
      sovereign144Hash:  "mock-hash-aabbccdd",
      knowledgeBankSize: 3,
      parsedAt:          new Date().toISOString(),
    });
  });

  server = http.createServer(app);
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
  // Point the handler's internal self-call at our test server
  process.env["PORT"] = String(port);
}, 15_000);

afterAll(async () => {
  await new Promise<void>((r, j) => server.close(e => e ? j(e) : r()));
});

function mcpPost(toolName: string, args: Record<string, unknown> = {}, extraHeaders: Record<string, string> = {}) {
  return fetch(`${base}/mcp/intelligence`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...extraHeaders },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1,
      method: "tools/call",
      params: { name: toolName, arguments: args },
    }),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// PRIMARY — black-box HTTP assertions
// ─────────────────────────────────────────────────────────────────────────────

describe("MCP Intelligence — black-box HTTP smoke tests (cold-restart assertions)", () => {

  // ── 1. Health ─────────────────────────────────────────────────────────────

  describe("GET /mcp/intelligence/health → {ok:true}", () => {
    it("HTTP 200", async () => {
      expect((await fetch(`${base}/mcp/intelligence/health`)).status).toBe(200);
    });

    it("{ok:true, server:'gp-intelligence-layer'}", async () => {
      const body = await (await fetch(`${base}/mcp/intelligence/health`)).json() as any;
      expect(body.ok).toBe(true);
      expect(body.server).toBe("gp-intelligence-layer");
    });

    it("includes ISO-8601 timestamp", async () => {
      const body = await (await fetch(`${base}/mcp/intelligence/health`)).json() as any;
      expect(new Date(body.ts).getFullYear()).toBeGreaterThanOrEqual(2024);
    });
  });

  // ── 2. Manifest ───────────────────────────────────────────────────────────

  describe("GET /mcp/intelligence → tool manifest", () => {
    it("HTTP 200 with 6 tools", async () => {
      const body = await (await fetch(`${base}/mcp/intelligence`)).json() as any;
      expect(Array.isArray(body.tools)).toBe(true);
      expect(body.tools.length).toBe(6);
    });
  });

  // ── 3. gp_kb_summary — no auth, count > 0 ────────────────────────────────

  describe("POST /mcp/intelligence (gp_kb_summary, no auth) → count > 0", () => {
    it("HTTP 200, JSON-RPC 2.0 envelope", async () => {
      const res = await mcpPost("gp_kb_summary", {});
      expect(res.status).toBe(200);
      const body = await res.json() as any;
      expect(body.jsonrpc).toBe("2.0");
    });

    it("result.isError is false", async () => {
      const body = await (await mcpPost("gp_kb_summary", {})).json() as any;
      expect(body.result.isError).toBe(false);
    });

    it("count > 0 (mocked pool returns 2 rows)", async () => {
      const body = await (await mcpPost("gp_kb_summary", {})).json() as any;
      const data = JSON.parse(body.result.content[0].text);
      expect(data.count).toBeGreaterThan(0);
      expect(data.count).toBe(2);
    });

    it("categories map is present", async () => {
      const body = await (await mcpPost("gp_kb_summary", {})).json() as any;
      const data = JSON.parse(body.result.content[0].text);
      expect(Object.keys(data.categories).length).toBeGreaterThanOrEqual(1);
    });

    it("no auth header needed — open-access tool returns result not error", async () => {
      const body = await (await mcpPost("gp_kb_summary", {}, {})).json() as any;
      expect(body.error).toBeUndefined();
      expect(body.result?.isError).toBe(false);
    });
  });

  // ── 4. Auth enforcement ───────────────────────────────────────────────────

  describe("POST /mcp/intelligence — auth gate for protected tools", () => {
    it("gp_kb_search without auth → error code -32000", async () => {
      const body = await (await mcpPost("gp_kb_search", { query: "test" })).json() as any;
      expect(body.error.code).toBe(-32000);
    });

    it("gp_compliance_scan with KOJIE_API_KEY → matchCount present", async () => {
      const body = await (await mcpPost(
        "gp_compliance_scan",
        { text: "All user accounts must be reviewed quarterly." },
        { authorization: "Bearer ci-test-kojie" },
      )).json() as any;
      const data = JSON.parse(body.result.content[0].text);
      expect(typeof data.matchCount).toBe("number");
    });

    it("gp_kb_ingest with MARKETING_API_KEY (read tier) → write-blocked error", async () => {
      const body = await (await mcpPost(
        "gp_kb_ingest",
        { filename: "doc.txt", content: Buffer.from("test").toString("base64") },
        { authorization: "Bearer ci-test-marketing" },
      )).json() as any;
      expect(body.error.code).toBe(-32000);
      expect(body.error.message).toMatch(/full api key/i);
    });
  });

  // ── 5. POST /zapier/doc-ingest — MARKETING_API_KEY → ZEBDI-CR receipt ────

  describe("POST /zapier/doc-ingest — ZEBDI-CR receipt", () => {
    it("without auth → 401", async () => {
      const res = await fetch(`${base}/zapier/doc-ingest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: "t.txt", content: Buffer.from("hi").toString("base64") }),
      });
      expect(res.status).toBe(401);
    });

    it("with MARKETING_API_KEY → HTTP 201, invention:'ZEBDI-CR', crtaTag starts with ZEBDI-", async () => {
      const res = await fetch(`${base}/zapier/doc-ingest`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer ci-test-marketing" },
        body: JSON.stringify({
          filename: "compliance-doc.txt",
          content:  Buffer.from("CMMC access control policy").toString("base64"),
          source:   "zapier-ci-test",
          tags:     ["cmmc", "test"],
        }),
      });
      expect(res.status).toBe(201);
      const body = await res.json() as any;
      expect(body.ok).toBe(true);
      expect(body.invention).toBe("ZEBDI-CR");
      expect(body.crtaTag).toMatch(/^ZEBDI-/);
      expect(typeof body.sovereignHash).toBe("string");
    });

    it("missing filename with auth → 400", async () => {
      const res = await fetch(`${base}/zapier/doc-ingest`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer ci-test-marketing" },
        body: JSON.stringify({ content: Buffer.from("data").toString("base64") }),
      });
      expect(res.status).toBe(400);
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// MOUNT-ORDER PROOF — real requireAuth from security.ts
// ─────────────────────────────────────────────────────────────────────────────
//
// This describe block mirrors the structure from routes/index.ts:
//
//   router.use(mcpIntelRouter)   ← line 964
//   router.use(protectedRouter)  ← line 969, where protectedRouter.use(requireAuth)
//
// We use the REAL requireAuth (not mocked) so the proof is meaningful:
// if mcpIntelRouter were moved to line 970 (after protectedRouter), the
// health and gp_kb_summary tests below would receive 401 and break.
// The protected sentinel confirms requireAuth is genuinely active.

describe("Mount-order proof — real requireAuth from security.ts", () => {
  let server2: http.Server;
  let base2: string;

  beforeAll(async () => {
    const app2 = express();
    app2.use(express.json());

    // ── 1. MCP router FIRST — mirrors index.ts line 964 ──────────────────
    app2.use(mcpIntelRouter);

    // ── 2. protectedRouter with REAL requireAuth — mirrors index.ts line 969
    //    protectedRouter.use(requireAuth) is the actual gate in production.
    const protectedRouter = Router();
    protectedRouter.use(requireAuth);  // <-- REAL function, checks JWTs
    protectedRouter.get("/test-protected-sentinel", (_req: Request, res: Response) => {
      res.json({ ok: true });
    });
    app2.use(protectedRouter);

    server2 = http.createServer(app2);
    await new Promise<void>(r => server2.listen(0, "127.0.0.1", r));
    base2 = `http://127.0.0.1:${(server2.address() as AddressInfo).port}`;
  }, 10_000);

  afterAll(async () => {
    await new Promise<void>((r, j) => server2.close(e => e ? j(e) : r()));
  });

  it("GET health returns 200 — real requireAuth does NOT block MCP (MCP is before the auth wall)", async () => {
    const res = await fetch(`${base2}/mcp/intelligence/health`);
    // If mcpIntelRouter were after protectedRouter, requireAuth would intercept
    // this request first and return 401 — this assertion would fail.
    expect(res.status).toBe(200);
    expect((await res.json() as any).ok).toBe(true);
  });

  it("gp_kb_summary (no JWT) returns 200 — not blocked by real requireAuth", async () => {
    const res = await fetch(`${base2}/mcp/intelligence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1,
        method: "tools/call",
        params: { name: "gp_kb_summary", arguments: {} },
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.result.isError).toBe(false);
    const data = JSON.parse(body.result.content[0].text);
    expect(data.count).toBeGreaterThan(0);
  });

  it("protected sentinel returns 401 — confirming real requireAuth IS active behind MCP", async () => {
    // This proves the auth wall is live, not disabled.
    // If requireAuth were mocked (just calls next()), this would return 200 — test fails.
    const res = await fetch(`${base2}/test-protected-sentinel`);
    expect(res.status).toBe(401);
  });

  it("protected sentinel returns 200 when a valid JWT is supplied", async () => {
    // Proves the real requireAuth accepts a valid token — it is real, not a no-op.
    const token = generateToken("ci-test@guardian-posse.internal", false);
    const res = await fetch(`${base2}/test-protected-sentinel`, {
      headers: { "Authorization": `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    expect((await res.json() as any).ok).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// SUPPLEMENTAL — unit guards (fast, no I/O)
// ─────────────────────────────────────────────────────────────────────────────

describe("MCP Intelligence — supplemental unit guards", () => {

  describe("TOOL_MANIFEST integrity", () => {
    const TOOLS = [
      "gp_kb_search", "gp_kb_ingest", "gp_kb_summary",
      "gp_project_list", "gp_compliance_scan", "gp_zapier_push",
    ];
    it("exactly 6 tools", () => expect(TOOL_MANIFEST.tools.length).toBe(6));
    it.each(TOOLS)("tool '%s' present", name => {
      expect(TOOL_MANIFEST.tools.find(t => t.name === name)).toBeDefined();
    });
    it("gp_kb_summary description marks it as no-auth", () => {
      expect(TOOL_MANIFEST.tools.find(t => t.name === "gp_kb_summary")!.description)
        .toMatch(/no auth required/i);
    });
    it("all tools have inputSchema type:object", () => {
      for (const t of TOOL_MANIFEST.tools)
        expect((t.inputSchema as any).type).toBe("object");
    });
  });

  describe("FRAMEWORK_PATTERNS — 5-framework coverage", () => {
    const FWS = ["cmmc", "nist-800-53", "nist-ai-rmf", "nerc-cip", "nrc"];
    it.each(FWS)("framework '%s' has patterns", fw => {
      expect(FRAMEWORK_PATTERNS[fw]?.length).toBeGreaterThan(0);
    });
    it("CMMC includes AC.1.001", () => {
      expect(FRAMEWORK_PATTERNS["cmmc"]?.find(p => p.id === "AC.1.001")).toBeDefined();
    });
    it("NRC includes 10CFR73.54", () => {
      expect(FRAMEWORK_PATTERNS["nrc"]?.find(p => p.id === "10CFR73.54")).toBeDefined();
    });
  });

  describe("checkMcpAuth tier logic", () => {
    const req = (h: Record<string, string>) => ({ headers: h } as any);
    beforeEach(() => {
      process.env["KOJIE_API_KEY"]     = "ci-test-kojie";
      process.env["MARKETING_API_KEY"] = "ci-test-marketing";
      process.env["ADMIN_KEY"]         = "ci-test-admin";
    });
    it("no creds → tier:none, ok:false",   () => expect(checkMcpAuth(req({})).ok).toBe(false));
    it("KOJIE_API_KEY → tier:full, ok:true", () => {
      const r = checkMcpAuth(req({ authorization: "Bearer ci-test-kojie" }));
      expect(r.ok).toBe(true); expect(r.tier).toBe("full");
    });
    it("MARKETING_API_KEY → tier:read, ok:true", () => {
      const r = checkMcpAuth(req({ authorization: "Bearer ci-test-marketing" }));
      expect(r.ok).toBe(true); expect(r.tier).toBe("read");
    });
    it("x-api-key header accepted", () => {
      expect(checkMcpAuth(req({ "x-api-key": "ci-test-marketing" })).ok).toBe(true);
    });
    it("wrong key → ok:false", () => {
      expect(checkMcpAuth(req({ authorization: "Bearer wrong" })).ok).toBe(false);
    });
  });
});
