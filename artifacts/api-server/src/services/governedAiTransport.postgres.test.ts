import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Request } from "express";
import { canonicalize } from "@workspace/verigate-contract";
import { governorTestPreflight, assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

// Nothing that imports the application database runs before custody preflight.
let database: typeof import("@workspace/db");
let transport: typeof import("./governedAiTransport.js");
let security: typeof import("../middleware/security.js");
let audit: typeof import("../lib/inferenceAudit.js");
let governance: typeof import("../lib/governance-action.js");
beforeAll(async () => {
  await governorTestPreflight();
  database = await import("@workspace/db");
  await assertGovernorTestDatabase(database.pool);
  transport = await import("./governedAiTransport.js");
  security = await import("../middleware/security.js");
  audit = await import("../lib/inferenceAudit.js");
  governance = await import("../lib/governance-action.js");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
afterAll(async () => { await database?.pool.end(); });

describe("disposable project adapter execution receipts", () => {
  it("checks account isolation, fallback receipts, JSONB readback and keyed tamper rejection", async () => {
    const owner = `synthetic-adapter-${randomUUID()}@example.test`;
    const { rows: [project] } = await database.pool.query(
      "INSERT INTO qs_projects (name, owner_email) VALUES ($1,$2) RETURNING id",
      ["Synthetic adapter project", owner]);
    const messages = [{ role: "user" as const, content: "Synthetic non-CUI project sources, not customer data." }];
    const body = JSON.stringify({ model: "synthetic-model", max_tokens: 20, messages });
    const req = (email: string): Request => ({
      headers: { authorization: `Bearer ${security.generateToken(email, false)}` },
      method: "POST", baseUrl: "/api", path: `/projects/${project.id}/quick-ask`,
      params: { projectId: String(project.id) },
      body: { approvedNonCui: true, approvedSourcesHash: transport.inferenceFingerprint(JSON.stringify(messages)) },
    } as unknown as Request);
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("Synthetic provider failure", { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: "synthetic-completion", model: "synthetic-resolved", created: 1700000000,
        choices: [{ message: { content: "Synthetic result" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 10, completion_tokens: 3, total_tokens: 13 },
      }), { status: 200, headers: { "x-request-id": "synthetic-provider-request" } }));
    vi.stubGlobal("fetch", fetcher);
    const runId = randomUUID();
    const invoke = (request: Request, attempt: number) => transport.governedAiFetch({
      req: request, body, provider: attempt === 1 ? "grok" : "openai",
      url: "https://fixture.invalid/completions", headers: {}, timeoutMs: 1000,
      operation: "project/quick-ask", sourceRefs: [`synthetic-project:${project.id}`], runId, attempt,
    });
    await expect(invoke(req("synthetic-foreign@example.test"), 1)).rejects.toMatchObject({ status: 404 });
    expect(fetcher).not.toHaveBeenCalled();
    expect((await invoke(req(owner), 1)).status).toBe(503);
    expect((await invoke(req(owner), 2)).status).toBe(200);
    const actor = `legacy:${owner}`;
    const { rows } = await database.pool.query(
      "SELECT * FROM sc_inference_audit WHERE user_label=$1 AND receipt->'execution'->>'runId'=$2 ORDER BY id",
      [actor, runId]);
    expect(rows).toHaveLength(2);
    expect(rows.map(row => row.receipt.outcome)).toEqual(["failed", "succeeded"]);
    expect(rows.map(row => row.receipt.execution.attempt)).toEqual([1, 2]);
    for (const row of rows) {
      expect(row.receipt.execution.projectId).toBe(project.id);
      expect(row.receipt.execution.sourcesHash).toBe(req(owner).body.approvedSourcesHash);
      expect(typeof row.receipt.execution.startedAt).toBe("string");
      expect(JSON.stringify(row.receipt)).not.toContain("not customer data");
      expect(await audit.verifyInferenceRecord(row)).toMatchObject({ bindingValid: true, governance: "AUTHENTICATED" });
    }
    expect(rows[0].receipt.execution.totalTokens).toBeNull();
    expect(rows[1].receipt.execution.totalTokens).toBe(13);
    const tampered = structuredClone(rows[1]);
    tampered.receipt.execution.projectId += 1;
    expect((await audit.verifyInferenceRecord(tampered)).bindingValid).toBe(false);
    tampered.receipt_hash = governance.hashGovernanceValue(canonicalize(tampered.receipt));
    expect(await audit.verifyInferenceRecord(tampered)).toMatchObject({ bindingValid: true, governance: "UNVERIFIED" });
    const foreign = structuredClone(rows[1]);
    foreign.user_label = foreign.receipt.actor = "legacy:synthetic-foreign@example.test";
    foreign.receipt_hash = governance.hashGovernanceValue(canonicalize(foreign.receipt));
    expect((await audit.verifyInferenceRecord(foreign)).governance).toBe("UNVERIFIED");
  }, 120_000);

  it("keeps project route source previews private and excludes foreign document snippets", async () => {
    const express = (await import("express")).default;
    const http = await import("node:http");
    const owner = `synthetic-route-${randomUUID()}@example.test`;
    const { rows: [project] } = await database.pool.query(
      "INSERT INTO qs_projects (name, owner_email) VALUES ($1,$2) RETURNING id",
      ["Synthetic private project", owner]);
    await database.pool.query("INSERT INTO qs_site_brief (project_id, facility_name) VALUES ($1,$2)",
      [project.id, "SYNTHETIC_OWN_BRIEF"]);
    const addDocument = (text: string, uploadedBy: string, projectId: number) => database.pool.query(
      `INSERT INTO knowledge_bank (id,filename,file_type,document_category,extracted_text,uploaded_by,context)
       VALUES ($1,$2,'text/plain','nuclear',$3,$4,$5)`,
      [randomUUID(), "synthetic.txt", text, uploadedBy, JSON.stringify({ projectId })]);
    await addDocument("SYNTHETIC_OWN_DOCUMENT", owner, project.id);
    await addDocument("SYNTHETIC_FOREIGN_OWNER", "synthetic-foreign@example.test", project.id);
    await addDocument("SYNTHETIC_FOREIGN_PROJECT", owner, project.id + 10000);
    vi.stubEnv("AI_PROVIDER_DEFAULT", "openai");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_BASE_URL", "https://fixture.invalid");
    vi.stubEnv("AI_INTEGRATIONS_OPENAI_API_KEY", "synthetic-not-a-secret");
    vi.stubEnv("OPENAI_MODEL", "synthetic-model");
    const provider = vi.fn().mockImplementation(async () => new Response(JSON.stringify({
      id: "synthetic-route-response", model: "synthetic-model",
      choices: [{ message: { content: JSON.stringify({
        draft: "Synthetic draft", summary: "Synthetic summary", insights: [],
        suggestions: [], crossLinks: [], calculators: [], autoFill: {},
      }) }, finish_reason: "stop" }],
    })));
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (url: string | URL | Request, init?: RequestInit) =>
      String(url).startsWith("https://fixture.invalid") ? provider(url, init) : realFetch(url as string, init));
    const app = express();
    app.use(express.json());
    app.use("/api", (await import("../routes/quick-ask.js")).default);
    app.use("/api", (await import("../routes/page-intelligence.js")).default);
    app.use("/api", (await import("../routes/document-assist.js")).default);
    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${(server.address() as import("node:net").AddressInfo).port}/api`;
    const post = (path: string, body: unknown, email: string | null = owner) => realFetch(`${base}${path}`, {
      method: "POST", headers: { "Content-Type": "application/json",
        ...(email ? { Authorization: `Bearer ${security.generateToken(email, false)}` } : {}) },
      body: JSON.stringify(body),
    });
    try {
      for (const [path, body] of [
        [`/projects/${project.id}/quick-ask`, { page: "risk", question: "Synthetic question" }],
        [`/projects/${project.id}/page-intelligence`, { page: "risk" }],
        ["/document-assist", { projectId: project.id, documentType: "psdar",
          sectionId: "phase1Activities", fieldLabel: "Synthetic section" }],
      ] as const) {
        expect((await post(path, body, null)).status).toBe(401);
        const foreign = await post(path, body, "synthetic-foreign@example.test");
        expect(foreign.status).toBe(404);
        expect(await foreign.text()).not.toContain("SYNTHETIC_OWN");
        const previewResponse = await post(path, body);
        expect(previewResponse.status).toBe(409);
        const preview = await previewResponse.json() as { sourceReview: { sourcesHash: string; messages: unknown } };
        expect(provider).not.toHaveBeenCalled();
        if (path === "/document-assist") {
          const serialized = JSON.stringify(preview);
          expect(serialized).toContain("SYNTHETIC_OWN_BRIEF");
          expect(serialized).toContain("SYNTHETIC_OWN_DOCUMENT");
          expect(serialized).not.toContain("SYNTHETIC_FOREIGN");
        }
        const result = await post(path, { ...body, approvedNonCui: true,
          approvedSourcesHash: preview.sourceReview.sourcesHash });
        expect(result.status).toBe(200);
        expect(provider).toHaveBeenCalledTimes(1);
        provider.mockClear();
      }
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }, 120_000);
});
