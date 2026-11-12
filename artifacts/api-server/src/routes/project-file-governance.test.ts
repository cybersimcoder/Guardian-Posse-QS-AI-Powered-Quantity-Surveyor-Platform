import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.hoisted(() => { process.env.SESSION_SECRET = "project-file-governance-isolated-test-key"; });
import { db, pool, projectsTable } from "@workspace/db";
import router from "./project-file-governance.js";
import { generateClerkExchangeToken, generateToken } from "../middleware/security.js";
import { ensureProjectFileGovernance } from "../services/projectFileGovernanceSchema.js";
import { canonicalPf, pfHash } from "../services/projectFileGovernanceIntegrity.js";

describe("owner-bound project and file governance", () => {
  let server: Server, base: string, ownSourceId: number, foreignSourceId: number;
  const ownerId = "clerk:user_pf_governance_a", otherId = "clerk:user_pf_governance_b";
  const email = "pf-governance-a@example.invalid", otherEmail = "pf-governance-b@example.invalid";
  const token = () => generateClerkExchangeToken(email, false, "user_pf_governance_a");
  const other = () => generateClerkExchangeToken(otherEmail, true, "user_pf_governance_b");
  async function json(path: string, body?: unknown, auth = token(), method = body === undefined ? "GET" : "POST") {
    const response = await fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${auth}`, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, data: await response.json() as any, headers: response.headers };
  }
  async function file(path: string, content: string | Uint8Array, fields: Record<string, string> = {}, auth = token()) {
    const form = new FormData();
    form.append("file", new Blob([typeof content === "string" ? content : Buffer.from(content)]), "evidence.txt");
    form.append("authorized", "true");
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    const response = await fetch(`${base}${path}`, { method: "POST", headers: { Authorization: `Bearer ${auth}` }, body: form });
    return { status: response.status, data: await response.json() as any };
  }
  async function project() { return (await json("/projects", { title: "GP engineering work", purpose: "Record bounded source observations." })).data; }
  beforeAll(async () => {
    await ensureProjectFileGovernance();
    const sources = await db.insert(projectsTable).values([
      { name: "Owned QS fixture", ownerEmail: email }, { name: "Foreign QS fixture", ownerEmail: otherEmail },
    ]).returning();
    ownSourceId = sources[0].id; foreignSourceId = sources[1].id;
    const app = express().use(express.json()).use("/api/project-file-governance", router);
    server = await new Promise<Server>(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No test listener");
    base = `http://127.0.0.1:${address.port}/api/project-file-governance`;
  });
  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    for (const table of ["gp_pf_events", "gp_pf_versions"]) await pool.query(
      `DELETE FROM ${table} WHERE asset_id IN (SELECT id FROM gp_pf_assets WHERE owner_id=ANY($1::text[]))`, [[ownerId, otherId]]);
    await pool.query("DELETE FROM gp_pf_assets WHERE owner_id=ANY($1::text[]) AND kind='file'", [[ownerId, otherId]]);
    await pool.query("DELETE FROM gp_pf_assets WHERE owner_id=ANY($1::text[])", [[ownerId, otherId]]);
    await pool.query("DELETE FROM qs_projects WHERE id=ANY($1::int[])", [[ownSourceId, foreignSourceId]]);
  });
  it("rejects anonymous and legacy email-only identity without adopting cloud custody", async () => {
    expect((await fetch(base)).status).toBe(401);
    expect((await json("", undefined, generateToken(email, true))).status).toBe(403);
  });
  it("registers actual metadata, recomputable hash preimages, and no invented AI provenance", async () => {
    const response = await json("/projects", { title: "GP project", purpose: "Review the first observed record." });
    expect(response.status).toBe(201);
    const d = response.data;
    expect(d.integrity).toBe("consistent"); expect(d.asset.reviewState).toBe("unreviewed");
    expect(d.versions[0].sha256).toBe(pfHash(canonicalPf(d.versions[0].projectSnapshot)));
    expect(d.events[0].preimage.aiInvolvement).toBe("not_inferred_from_register_capture");
    expect(d.events[0].hash).toBe(pfHash(canonicalPf(d.events[0].preimage)));
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(JSON.stringify(d)).not.toContain(ownerId);
    expect((await json(`/assets/${d.asset.id}`, undefined, other())).status).toBe(404);
    expect((await json(`/assets/${d.asset.id}/export`, undefined, other())).status).toBe(404);
  });
  it("accepts any file bytes, binds parent ownership, and never retains raw content", async () => {
    const parent = await project(), raw = "private fixture content not retained in evidence export";
    const captured = await file("/files", raw, { projectId: parent.asset.id });
    expect(captured.status).toBe(201);
    const d = captured.data;
    expect(d.asset.projectId).toBe(parent.asset.id); expect(d.asset.currentVersion.sha256).toBe(pfHash(raw));
    expect(d.versions[0].projectSnapshot).toBeNull();
    expect(JSON.stringify(d)).not.toContain(raw);
    expect((await file("/files", "x", { projectId: parent.asset.id }, other())).status).toBe(404);
    expect((await file("/files", "x", { assetId: d.asset.id }, other())).status).toBe(404);
  });
  it("records exact matches and mismatches durably, targets the current version, and resets review on new capture", async () => {
    const d = (await file("/files", "first bytes")).data, id = d.asset.id, versionId = d.asset.currentVersion.id;
    const reviewed = await json(`/assets/${id}/reviews`, { versionId, decision: "reviewed", attestation: true });
    expect(reviewed.data.asset.reviewState).toBe("reviewed");
    expect(reviewed.data.events.at(-1).preimage.independentReview).toBe(false);
    const matched = await file(`/assets/${id}/verify`, "first bytes", { versionId });
    expect(matched.data.events.at(-1).preimage.match).toBe(true);
    const changed = await file(`/assets/${id}/verify`, "different bytes", { versionId });
    expect(changed.data.events.at(-1).preimage.match).toBe(false);
    expect(changed.data.integrity).toBe("consistent"); // mismatch is a recorded observation, not a broken ledger
    const next = await file("/files", "second version", { assetId: id });
    expect(next.data.versions).toHaveLength(2); expect(next.data.asset.reviewState).toBe("unreviewed");
    expect((await json(`/assets/${id}/reviews`, { versionId, decision: "reviewed", attestation: true })).status).toBe(409);
    expect((await file(`/assets/${id}/verify`, "first bytes", { versionId })).status).toBe(409);
    const reloaded = await json(`/assets/${id}`);
    expect(reloaded.data.events).toHaveLength(5); expect(reloaded.data.integrity).toBe("consistent");
  });
  it("requires explicit attestations and refuses owner injection or oversized bytes", async () => {
    expect((await json("/projects", { title: "x", purpose: "y", ownerId: otherId })).status).toBe(400);
    const d = (await file("/files", "review fixture")).data;
    expect((await json(`/assets/${d.asset.id}/reviews`, { versionId: d.asset.currentVersion.id, decision: "reviewed", attestation: false })).status).toBe(400);
    const form = new FormData(); form.set("file", new Blob(["x"]), "x.txt");
    expect((await fetch(`${base}/files`, { method: "POST", body: form, headers: { Authorization: `Bearer ${token()}` } })).status).toBe(400);
    expect((await file("/files", new Uint8Array(10 * 1024 * 1024 + 1))).status).toBe(413);
  });
  it("links only owned QS metadata, preserves source records, and captures changed metadata without claiming creation history", async () => {
    const register = await json("");
    expect(register.data.sourceProjects.some((p: any) => p.id === ownSourceId)).toBe(true);
    expect(register.data.sourceProjects.some((p: any) => p.id === foreignSourceId)).toBe(false);
    expect((await json("/projects", { title: "x", purpose: "y", platformProjectId: foreignSourceId })).status).toBe(404);
    const linked = await json("/projects", { title: "not a trusted source title", purpose: "Observe metadata", platformProjectId: ownSourceId });
    expect(linked.status).toBe(201); expect(linked.data.asset.title).toBe("Owned QS fixture");
    expect((await json("/projects", { title: "x", purpose: "y", platformProjectId: ownSourceId })).status).toBe(409);
    const id = linked.data.asset.id;
    expect((await json(`/assets/${id}/capture`, {})).data.versions).toHaveLength(1);
    await pool.query("UPDATE qs_projects SET status='paused' WHERE id=$1", [ownSourceId]);
    const changed = await json(`/assets/${id}/capture`, {});
    expect(changed.data.versions).toHaveLength(2); expect(changed.data.versions[1].projectSnapshot.status).toBe("paused");
    expect(changed.data.integrity).toBe("consistent");
    const source = await pool.query("SELECT status FROM qs_projects WHERE id=$1", [ownSourceId]);
    expect(source.rows[0].status).toBe("paused");
  });
  it("serializes concurrent captures and reviews without forking an asset chain", async () => {
    const first = (await file("/files", "concurrent baseline")).data, id = first.asset.id;
    const responses = await Promise.all([file("/files", "new A", { assetId: id }), file("/files", "new B", { assetId: id })]);
    expect(responses.map(r => r.status)).toEqual([201, 201]);
    const d = (await json(`/assets/${id}`)).data;
    expect(d.versions.map((v: any) => v.number)).toEqual([1, 2, 3]);
    expect(d.events.map((e: any) => e.sequence)).toEqual([1, 2, 3]);
    expect(d.integrity).toBe("consistent");
    const reviews = await Promise.all(["reviewed", "changes_requested"].map(decision =>
      json(`/assets/${id}/reviews`, { versionId: d.asset.currentVersion.id, decision, attestation: true })));
    expect(reviews.map(r => r.status)).toEqual([200, 200]);
    expect((await json(`/assets/${id}`)).data.integrity).toBe("consistent");
  });
  it("detects retained evidence tampering and refuses to append a review to a broken history", async () => {
    const d = await project(), id = d.asset.id;
    await pool.query("UPDATE gp_pf_versions SET sha256=$1 WHERE asset_id=$2", ["f".repeat(64), id]);
    const read = await json(`/assets/${id}`);
    expect(read.data.integrity).toBe("mismatch");
    expect((await json(`/assets/${id}/reviews`, { versionId: d.asset.currentVersion.id, decision: "reviewed", attestation: true })).status).toBe(409);
  });
});
