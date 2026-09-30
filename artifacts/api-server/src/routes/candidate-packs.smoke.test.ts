// ── Module-integrity smoke: candidate-packs route ─────────────────────────────────────
// Ensures the module loads and exports a router without crashing.
import { afterEach, describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { clerkClient } from "@clerk/express";

afterEach(() => vi.restoreAllMocks());

describe("candidate-packs route — module integrity", () => {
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
    expect(source).toContain("router.use(optionalAuth, requirePackOwner)");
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
