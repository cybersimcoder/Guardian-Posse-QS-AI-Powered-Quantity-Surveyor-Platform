// ── Module-integrity smoke: candidate-packs route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { afterEach, describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { clerkClient } from "@clerk/express";
import { db } from "@workspace/db";

afterEach(() => vi.restoreAllMocks());

describe("candidate-packs route — module integrity", () => {
  it("does not intercept public job listings but still rejects anonymous pack access", async () => {
    const { default: express } = await import("express");
    const { default: router } = await import("./candidate-packs.js");
    const app = express();
    app.use(router);
    app.get("/recruiting/jobs", (_req, res) => res.json({ public: true }));
    const server = app.listen(0, "127.0.0.1");
    try {
      await new Promise<void>(resolve => server.once("listening", resolve));
      const base = `http://127.0.0.1:${(server.address() as any).port}`;
      const jobs = await fetch(`${base}/recruiting/jobs`);
      expect(jobs.status).toBe(200);
      expect(await jobs.json()).toEqual({ public: true });
      const packs = await fetch(`${base}/recruiting/candidate-packs`);
      expect(packs.status).toBe(401);
      expect(await packs.json()).toEqual({ error: "auth_required" });
    } finally { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
  });
  it("rejects stale snapshot imports without overwriting another session's pack notes", async () => {
    const { default: router } = await import("./candidate-packs.js");
    const execute = vi.spyOn(db, "execute");
    // Table bootstrap is idempotent and uses this same connection; no real
    // customer data or database writes occur in this handler fixture.
    execute.mockResolvedValue({ rows: [] } as any);
    const handler = (router as any).stack.find((l: any) =>
      l.route?.path === "/recruiting/candidate-packs/:id" && l.route.methods.put).route.stack[0].handle;
    execute.mockImplementation(async (query: any) => {
      const { PgDialect } = await import("drizzle-orm/pg-core");
      const rendered = new PgDialect().sqlToQuery(query);
      if (rendered.sql.includes("SELECT id FROM candidate_packs")) return { rows: [{ id: 9 }] } as any;
      if (rendered.sql.includes("UPDATE candidate_packs")) {
        expect(rendered.sql).toContain("description IS NOT DISTINCT FROM");
        expect(rendered.sql).toContain("user_id IN");
        expect(rendered.params).toContain("old notes");
        expect(rendered.params).toContain("fixture-owner@example.invalid");
      }
      return { rows: [] } as any;
    });
    const response = { statusCode: 200, body: null as any,
      status(code: number) { this.statusCode = code; return this; },
      json(body: any) { this.body = body; return this; } };
    await handler({ params: { id: "9" }, body: { description: "old notes\nSCOUT", expected_description: "old notes" },
      packOwner: { id: "fixture-owner@example.invalid", ids: ["fixture-owner@example.invalid"], email: "fixture-owner@example.invalid" } }, response);
    expect(response.statusCode).toBe(409);
    expect(response.body.error).toContain("The pack changed");
  });
  it("exports a callable (Router)", async () => {
    const mod = await import("./candidate-packs.js");
    const router = mod.default ?? mod[Object.keys(mod).find(k => typeof mod[k] === "function") ?? ""];
    expect(router).toBeDefined();
    expect(typeof router).toBe("function");
  });

  it("limits Resume Vault candidate reads to the signed-in owner's uploaded records and metadata", () => {
    const source = readFileSync(new URL("./candidate-packs.ts", import.meta.url), "utf8");
    const endpoint = source.slice(
      source.indexOf('router.get("/recruiting/candidate-packs/:id/resume-vault"'),
      source.indexOf('router.post("/recruiting/candidate-packs/:id/resume-vault/:resumeId"'),
    );

    expect(endpoint).toContain("r.owner_key = ${ownerEmail}");
    expect(endpoint).toContain("r.is_self_apply = FALSE");
    expect(endpoint).toContain("r.filename");
    expect(endpoint).not.toContain("r.extracted_text");
    expect(endpoint).not.toContain("SELECT *");
    expect(endpoint).toContain("LIMIT ${pageSize} OFFSET");
    expect(endpoint).toContain("hasMore: page * pageSize < total");
    expect(endpoint).not.toContain("r.fit_score");
  });

  it("requires verified owner auth for every pack and member endpoint and never assigns legacy default packs", () => {
    const source = readFileSync(new URL("./candidate-packs.ts", import.meta.url), "utf8");
    expect(source).toContain('router.use("/recruiting/candidate-packs", optionalAuth, requirePackOwner)');
    expect(source).toContain('res.status(401).json({ error: "auth_required" })');
    expect(source).toContain("const ids = [...new Set([clerkId, email].filter(Boolean))]");
    expect(source).toContain("user_id IN (${ownerSql(owner)})");
    expect(source).not.toContain('?? "default"');
    expect(source).not.toContain("UPDATE candidate_packs SET user_id");
    expect(source).toContain("packs created by the older req.auth.userId implementation remain owned");
  });

  it("rejects anonymous requests and scopes a verified email owner to their own identity aliases", async () => {
    const { default: router } = await import("./candidate-packs.js");
    const guards = (router as any).stack
      .filter((layer: any) => layer.name === "optionalAuth" || layer.name === "requirePackOwner")
      .map((layer: any) => layer.handle as Function);
    expect(guards).toHaveLength(2);

    const response = {
      statusCode: 200,
      body: null as any,
      status(code: number) { this.statusCode = code; return this; },
      json(body: any) { this.body = body; return this; },
    };
    const anonymousRequest: any = { headers: {} };
    await new Promise<void>(resolve => guards[0](anonymousRequest, response, resolve));
    await guards[1](anonymousRequest, response, () => {});
    expect(response.statusCode).toBe(401);
    expect(response.body).toEqual({ error: "auth_required" });

    vi.spyOn(clerkClient.users, "getUserList").mockRejectedValueOnce(new Error("Clerk lookup unavailable"));
    const ownerRequest: any = { headers: {}, verifiedEmail: "Owner@Example.com" };
    await guards[1](ownerRequest, response, () => {});
    expect(ownerRequest.packOwner).toEqual({
      id: "owner@example.com",
      ids: ["owner@example.com"],
      email: "owner@example.com",
    });
  });

  it("does not convert a Resume Vault scout fit score into a pack BEM score", () => {
    const source = readFileSync(new URL("./candidate-packs.ts", import.meta.url), "utf8");
    const addVaultMember = source.slice(
      source.indexOf('router.post("/recruiting/candidate-packs/:id/resume-vault/:resumeId"'),
      source.indexOf("// Update pack meta"),
    );
    expect(addVaultMember).not.toContain("fit_score");
    expect(addVaultMember).toContain("NULL, NULL, ${sortOrder}");
    expect(source).not.toContain("SET bem_score = NULL");
  });

  it("persists exact resume membership and enforces duplicate prevention for null-contact uploads", () => {
    const source = readFileSync(new URL("./candidate-packs.ts", import.meta.url), "utf8");
    expect(source).toContain("ADD COLUMN IF NOT EXISTS resume_id INTEGER REFERENCES recruiting_resumes(id)");
    expect(source).toContain("CREATE UNIQUE INDEX IF NOT EXISTS candidate_pack_members_pack_resume_unique");
    expect(source).toContain("WHERE resume_id IS NOT NULL");
    expect(source).toContain("(pack_id, resume_id, contact_id, pipeline_row_id");
    expect(source).toContain("${packId}, ${resumeId}, ${resume.contact_id ?? null}");
    expect(source).toContain('constraint === "candidate_pack_members_pack_resume_unique"');
    expect(source).toContain('res.status(409).json({ error: "Candidate resume already in pack" })');
  });
});
