import express from "express";
import type { Request } from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  nodes: new Map<string, { workspace: string; secret: string }>(),
  writes: 0,
}));
vi.mock("@clerk/express", () => ({
  // Simulates the server-verified Clerk context populated from a browser cookie.
  getAuth: (req: Request) => ({ userId: req.headers.cookie?.match(/session=(user_\w+)/)?.[1] ?? null }),
  clerkClient: { users: { getUser: async (id: string) => ({
    primaryEmailAddressId: "primary", emailAddresses: [{
      id: "primary", emailAddress: `${id}@test.example`, verification: { status: "verified" },
    }],
  }) } },
}));
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string) => ["user_admin@test.example", "user_viewer@test.example"].includes(email),
  isSuperAdminEmail: () => false,
}));
vi.mock("./white-label-registry.js", () => ({ whiteLabelRegistryReady: Promise.resolve() }));
vi.mock("@workspace/db", () => {
  const query = async (sql: string, values?: unknown[]) => {
    if (sql.includes("FROM white_label_partners")) {
      return { rows: [{ slug: values?.[0], name: "Workspace" }] };
    }
    if (sql.includes("FROM white_label_workspace_members")) {
      return { rows: values?.[0] === "workspace-a" && ["user_admin", "user_viewer"].includes(String(values?.[1]))
        ? [{ allowed: true, role: values?.[1] === "user_admin" ? "superuser" : "viewer" }] : [] };
    }
    if (sql.includes("RETURNING arc_hmac_secret")) {
      state.writes++;
      expect(sql).toContain("WHERE wup_node_states.wl_id IS NOT DISTINCT FROM EXCLUDED.wl_id");
      const [id, secret, workspace] = values as string[];
      const existing = state.nodes.get(id);
      if (existing && existing.workspace !== workspace) return { rows: [] };
      if (!existing || sql.includes("arc_hmac_secret = EXCLUDED.arc_hmac_secret")) {
        state.nodes.set(id, { workspace, secret });
      }
      return { rows: [{ arc_hmac_secret: state.nodes.get(id)!.secret }] };
    }
    return { rows: [] };
  };
  return { pool: { query, connect: async () => ({ query, release() {} }) },
    db: { insert: () => ({ values: async () => {} }) }, auditLogsTable: {} };
});

let server: Server;
let url: string;
beforeAll(async () => {
  const router = (await import("./arc.js")).default;
  const app = express().use(express.json()).use(router);
  await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/arc/enroll`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });
const post = (user: string | null, nodeId: string, forceReenroll = false, wlId = "workspace-a") =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json", ...(user ? { cookie: `session=${user}` } : {}) },
    body: JSON.stringify({ nodeId, forceReenroll, wlId }) });

describe("ARC Composer cookie-session enrollment and rotation", () => {
  it("allows a server-verified administrator with workspace-superuser membership to enroll and explicitly rotate", async () => {
    const enrolled = await post("user_admin", "retained-pi-1");
    expect(enrolled.status).toBe(200);
    const first = await enrolled.json();
    expect(first.nodeArcSecret).toMatch(/^[a-f0-9]{64}$/);
    expect((await post("user_admin", "retained-pi-1")).status).toBe(409);
    expect(state.nodes.get("retained-pi-1")?.secret).toBe(first.nodeArcSecret);
    const rotated = await post("user_admin", "retained-pi-1", true);
    expect(rotated.status).toBe(200);
    expect((await rotated.json()).nodeArcSecret).not.toBe(first.nodeArcSecret);
  });

  it("denies anonymous, non-admin, viewer and foreign workspace requests before any enrollment write", async () => {
    const before = state.writes;
    for (const force of [false, true]) {
      expect((await post(null, "forbidden", force)).status).toBe(401);
      expect((await post("user_regular", "forbidden", force)).status).toBe(403);
      expect((await post("user_viewer", "forbidden", force)).status).toBe(403);
      expect((await post("user_admin", "forbidden", force, "workspace-b")).status).toBe(403);
    }
    expect(state.writes).toBe(before);
  });

  it("preserves another workspace's retained secret even for an admin of the requested workspace", async () => {
    state.nodes.set("other-pi", { workspace: "workspace-b", secret: "unchanged-private-secret" });
    for (const force of [false, true]) {
      const response = await post("user_admin", "other-pi", force);
      expect(response.status).toBe(409);
      const body = await response.json();
      expect(body).not.toHaveProperty("nodeArcSecret");
      expect(body.error).toContain("credential rotation cannot change workspace custody");
      expect(body.error).not.toContain("forceReenroll:true");
      expect(state.nodes.get("other-pi")).toEqual({ workspace: "workspace-b", secret: "unchanged-private-secret" });
    }
  });
});
