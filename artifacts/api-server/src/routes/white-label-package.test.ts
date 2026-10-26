import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { registerWhiteLabelPackageRoutes } from "./white-label-package.js";

const mocks = vi.hoisted(() => ({ query: vi.fn(), connect: vi.fn(), member: true }));
vi.mock("@workspace/db", () => ({ pool: { query: mocks.query, connect: mocks.connect } }));
vi.mock("../lib/sovereignPackage.js", () => ({
  sovereignPackageManifest: { packageId: "full-package", manifestVersion: "test", components: [{ id: "spiderclaw", deliveryMode: "native-service" }, { id: "verigate" }] },
  canonicalJson: JSON.stringify,
}));
vi.mock("./sc-skill-packs.js", () => ({
  spiderclawSkillCatalog: () => [{ id: "existing-pack", name: "Existing pack", description: "Preserved catalogue" }],
}));
let server: Server;
let url: string;
const records = new Map<string, any>();
let pending: { slug: string; record: any } | null;
let released = 0;
let revoked = false;
const transaction = {
  query: vi.fn(async (sql: string, args?: any[]) => {
    if (sql.includes("white_label_workspace_members")) return { rowCount: revoked ? 0 : 1 };
    if (sql.includes("SELECT slug FROM")) return { rowCount: 1 };
    if (sql.includes("INSERT INTO")) pending = { slug: args![0], record: { details: JSON.parse(args![2]), created_at: new Date() } };
    if (sql === "COMMIT" && pending) { records.set(pending.slug, pending.record); pending = null; }
    if (sql === "ROLLBACK") pending = null;
    return { rows: [], rowCount: 1 };
  }),
  release: () => { released++; },
};
beforeAll(async () => {
  const router = express.Router();
  registerWhiteLabelPackageRoutes(router, {
    ready: Promise.resolve(),
    authenticatedMember: async (req, res, slug) => {
      if (req.headers["x-member"] !== slug) { res.status(403).json({ error: "workspace_membership_required" }); return null; }
      return { identity: { email: "owner@example.test", provider: "clerk", clerkUserId: "verified-subject" },
        member: { id: 1, email: "owner@example.test", role: String(req.headers["x-role"] ?? "superuser"), status: "active", last_seen: null } };
    },
    requireSuperuser: (res, member) => {
      if (member.role === "superuser") return true;
      res.status(403).json({ error: "workspace_superuser_required" }); return false;
    },
  });
  const app = express(); app.use(express.json()); app.use(router);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });
beforeEach(() => {
  records.clear(); pending = null; revoked = false; released = 0;
  mocks.connect.mockResolvedValue(transaction);
  mocks.query.mockImplementation(async (sql: string, args: any[]) => ({
    rows: sql.includes("SELECT slug,name") ? [{ slug: args[0], name: "Customer workspace" }]
      : records.has(args[0]) ? [records.get(args[0])] : [],
  }));
});
const get = (slug: string, member = slug) => fetch(`${url}/white-label-customers/${slug}/package-manifest`, { headers: { "x-member": member } });
async function settings(body: any, role = "superuser") {
  return fetch(`${url}/white-label-customers/one/spiderclaw-settings`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-member": "one", "x-role": role }, body: JSON.stringify(body),
  });
}
async function validBody() {
  const snapshot = await (await get("one")).json();
  return { enabled: true, roleIds: ["evidence-collector"], skillPackIds: ["existing-pack"], manifestDigest: snapshot.manifestDigest, confirm: true };
}
describe("workspace package and SpiderClaw control plane", () => {
  it("returns the complete source manifest only within verified membership", async () => {
    expect((await get("one", "two")).status).toBe(403);
    const response = await get("one"); const body = await response.json();
    expect(body.manifest.components).toHaveLength(2);
    expect(body.workspace.slug).toBe("one");
    expect(body.spiderclaw).toMatchObject({ desiredState: "not_configured", runtimeState: "not_observed", required: true });
  });
  it("saves, reloads and edits required settings without activating hardware or another workspace", async () => {
    const body = await validBody();
    expect((await settings(body)).status).toBe(200);
    expect((await (await get("one")).json()).spiderclaw).toMatchObject({ desiredState: "enabled", roleIds: ["evidence-collector"], runtimeState: "not_observed" });
    expect((await (await get("two")).json()).spiderclaw.desiredState).toBe("not_configured");
    await settings({ ...body, roleIds: ["local-ai-reviewer"] });
    expect((await (await get("one")).json()).spiderclaw.roleIds).toEqual(["local-ai-reviewer"]);
    expect(records.get("one").details.runtimeActivated).toBe(false);
  });
  it("rejects viewers, missing approval, unknown skills, extra authority fields and stale manifests", async () => {
    const body = await validBody();
    expect((await settings(body, "viewer")).status).toBe(403);
    expect((await settings({ ...body, confirm: false })).status).toBe(400);
    expect((await settings({ ...body, enabled: false })).status).toBe(400);
    expect((await settings({ ...body, skillPackIds: ["invented"] })).status).toBe(400);
    expect((await settings({ ...body, activateNative: true })).status).toBe(400);
    expect((await settings({ ...body, manifestDigest: "0".repeat(64) })).status).toBe(409);
    expect(records.size).toBe(0);
  });
  it("rechecks authority under transaction locks and rolls back revoked access", async () => {
    const body = await validBody(); revoked = true;
    expect((await settings(body)).status).toBe(403);
    expect(transaction.query).toHaveBeenCalledWith("ROLLBACK");
    expect(records.size).toBe(0); expect(released).toBe(1);
  });
});
