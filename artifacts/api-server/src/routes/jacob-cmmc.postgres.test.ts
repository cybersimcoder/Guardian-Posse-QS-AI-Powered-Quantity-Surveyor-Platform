import { randomUUID, createHash } from "node:crypto";
import type { Server } from "node:http";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { applyBoundaryCommand, boundaryCommand } from "../services/jacobCmmcBoundary.js";
import { transactBoundary } from "../services/jacobCmmcStore.js";

vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: () => void) => {
    if (!req.headers["x-fixture-actor"]) return res.status(401).json({ error: "auth_required" });
    req.verifiedEmail = req.headers["x-fixture-actor"]; next();
  },
  getUserEmail: (req: any) => req.verifiedEmail,
  getApiAuditActor: (req: any) => ({ kind: req.headers["x-fixture-kind"] ?? "authenticated-account",
    source: req.headers["x-fixture-source"] ?? "verified-account", subject: req.verifiedEmail }),
}));
const OWNER = "jacob-boundary-fixture@example.test", OTHER = "jacob-boundary-other@example.test";
describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("Jacob boundary with isolated PostgreSQL and synthetic inputs", () => {
  let server: Server, base: string, projectId: number, otherProject: number;
  const request = (path: string, body?: unknown, actor = OWNER, extra: Record<string, string> = {}) => fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-fixture-actor": actor, ...extra },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const url = () => `/jacob-cmmc/projects/${projectId}`;
  const cmd = (revision: number, fields: Record<string, unknown>) => ({ revision, requestId: randomUUID(),
    classification: "synthetic", destination: "project-store", ...fields });
  beforeAll(async () => {
    if (process.env.EPHEMERAL_DATABASE_TESTS !== "1") throw new Error("disposable database required");
    const projects = await pool.query(`INSERT INTO qs_projects(name,owner_email) VALUES
      ('Synthetic Jacob boundary fixture',$1),('Other synthetic boundary',$2) RETURNING id`, [OWNER, OTHER]);
    [projectId, otherProject] = projects.rows.map(r => r.id);
    const { default: router } = await import("./jacob-cmmc.js");
    const app = express(); app.use(express.json()); app.use(router);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("missing listener");
    base = `http://127.0.0.1:${address.port}`;
  }, 30_000);
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    if (projectId) await pool.query("DELETE FROM qs_projects WHERE id=ANY($1::int[])", [[projectId, otherProject]]);
    await pool.end();
  });
  it("denies anonymous, another owner, another project and automatic installation authority", async () => {
    expect((await fetch(base + url())).status).toBe(401);
    expect((await request(url(), undefined, OTHER)).status).toBe(403);
    expect((await request(`/jacob-cmmc/projects/${otherProject}`)).status).toBe(403);
    expect((await request(url(), undefined, OWNER, { "x-fixture-kind": "installation-operator" })).status).toBe(403);
  });
  it("persists approved scope, topology, collection, review and history across separate reloads", async () => {
    let revision = (await (await request(url())).json()).workspace.revision;
    expect(revision).toBe(0);
    async function write(fields: Record<string, unknown>) {
      const response = await request(url(), cmd(revision, fields));
      expect(response.status).toBe(200);
      const body = await response.json(); revision = body.workspace.revision; return body.workspace;
    }
    await write({ operation: "configure", scope: "network-boundary-review", sources: ["synthetic-boundary"], approved: true });
    await write({ operation: "asset", kind: "hub", zone: "management", interface: "lan" });
    let saved = await write({ operation: "asset", kind: "pentesting-pi", zone: "assessment", interface: "management" });
    await write({ operation: "flow", from: saved.assets[0].id, to: saved.assets[1].id, protocol: "https", purpose: "assessment-management", allowed: false });
    const collect = cmd(revision, { operation: "collect", source: "synthetic-boundary" });
    const first = await request(url(), collect); expect(first.status).toBe(200);
    saved = (await first.json()).workspace; revision = saved.revision;
    expect((await request(url(), collect)).status).toBe(200); // exact retry, no second effect
    await write({ operation: "review", id: saved.collections[0].id, decision: "reviewed", rationale: "checked-source-and-scope" });
    const reloaded = (await (await request(url())).json()).workspace;
    expect(reloaded).toMatchObject({ revision, assets: [{ provenance: "operator-proposed" }, { zone: "assessment" }], flows: [{ enforcement: "not-verified", allowed: false }] });
    expect(reloaded.collections).toHaveLength(1);
    expect(reloaded.collections[0].review.decision).toBe("reviewed");
    expect(reloaded.history).toHaveLength(6);
    // Same email from a different trust system receives a separate empty workspace.
    const separate = await (await request(url(), undefined, OWNER, { "x-fixture-source": "platform-session" })).json();
    expect(separate.workspace.revision).toBe(0);
    expect(separate.workspace.collections).toEqual([]);
    expect((await request(url(), cmd(0, { operation: "collect", source: "synthetic-boundary" }))).status).toBe(409);
  });
  it("rejects controlled/unclassified payloads, forged posture and wrong recipient without storing them", async () => {
    const before = (await (await request(url())).json()).workspace;
    for (const extra of [{ classification: "cui" }, { classification: "unknown" }, { recipient: OTHER }, { posture: { verified: true } }, { content: "synthetic prohibited field" }]) {
      expect((await request(url(), cmd(before.revision, { operation: "collect", source: "synthetic-boundary", ...extra }))).status).toBe(400);
    }
    expect((await (await request(url())).json()).workspace).toEqual(before);
  });
  it("rolls back interrupted collection without a partial save or lost prior history", async () => {
    const before = (await (await request(url())).json()).workspace;
    const account = createHash("sha256").update(JSON.stringify(["verified-account", OWNER])).digest("hex");
    await expect(transactBoundary(projectId, OWNER, account, state => {
      applyBoundaryCommand(state, boundaryCommand.parse(cmd(state.revision, { operation: "collect", source: "synthetic-boundary" })), new Date().toISOString());
      throw new Error("synthetic interrupted collector");
    })).rejects.toThrow("interrupted collector");
    expect((await (await request(url())).json()).workspace).toEqual(before);
  });
});
