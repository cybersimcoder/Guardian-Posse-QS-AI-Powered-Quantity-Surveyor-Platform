import express from "express";
import http from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type StoredConfig = {
  ownerId: string;
  nodeId: string;
  label: string;
  role: string;
  productIds: string[];
  revision: number;
  updatedAt: Date;
  retired: boolean;
};
type StoredChange = {
  ownerId: string;
  nodeId: string;
  revision: number;
  previousProductIds: string[];
  productIds: string[];
  action: string;
  changedAt: Date;
  actorSubject: string;
};

const { query, connect, configs, changes, enrolledNodes, verifyPlatformToken, requirePiOperatorAdmin } = vi.hoisted(() => ({
  query: vi.fn(),
  connect: vi.fn(),
  configs: new Map<string, StoredConfig>(),
  changes: [] as StoredChange[],
  enrolledNodes: [] as Array<{ owner_id: string; node_id: string; public_node_id: string | null }>,
  verifyPlatformToken: vi.fn((token: string) =>
    token === "platform-test" ? { userId: "platform-user-7", email: "private@example.test", name: "Admin", role: "operator" } : null),
  requirePiOperatorAdmin: vi.fn((req: any, res: any, next: () => void) => {
    if (req.header("x-test-admin") === "yes") next();
    else res.status(403).json({ error: "pi_operator_admin_required" });
  }),
}));
vi.mock("@workspace/db", () => ({ pool: { query, connect } }));
vi.mock("@clerk/express", () => ({
  getAuth: vi.fn((req: any) => ({ userId: req?.clerkUserId ?? null })),
  clerkClient: { users: { getUser: vi.fn() } },
}));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: vi.fn((_req: any, _res: any, next: () => void) => next()),
  verifyPlatformToken,
  verifyToken: vi.fn(() => null),
}));
vi.mock("../middleware/piOperatorAdmin.js", () => ({
  requirePiOperatorAdmin,
  requirePiGlobalOperatorAdmin: vi.fn((_req: any, _res: any, next: () => void) => next()),
}));

import piTelemetryRouter from "./pi-telemetry.js";

const configKey = (ownerId: string, nodeId: string) => `${ownerId}\0${nodeId}`;

describe("owner-scoped Pi fleet capability configuration", () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const owner = req.header("x-test-owner");
    if (owner) (req as any).clerkUserId = owner;
    (req as any).log = { error: vi.fn() };
    next();
  });
  app.use("/api", piTelemetryRouter);
  const server = http.createServer(app);
  let baseUrl = "";

  beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));

  beforeEach(() => {
    configs.clear();
    changes.splice(0);
    enrolledNodes.splice(0);
    query.mockReset().mockResolvedValue({ rows: [] });
    connect.mockReset().mockImplementation(async () => ({
      query: async (sql: string, values: unknown[] = []) => {
        if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(sql) || sql.includes("pg_advisory_xact_lock")) return { rows: [] };
        if (sql.includes("FROM pi_telemetry_node_keys k")) {
          const [ownerId, requestedId] = values as [string, string];
          return { rows: enrolledNodes.filter(row => row.owner_id === ownerId
            && (row.node_id === requestedId || row.public_node_id === requestedId)) };
        }
        if (sql.includes("FROM pi_fleet_capability_configs") && sql.includes("FOR UPDATE")) {
          const [ownerId, nodeIds] = values as [string, string[]];
          const rows = [...configs.values()].filter(row => row.ownerId === ownerId && nodeIds.includes(row.nodeId));
          return { rows: rows.map(row => ({
            node_id: row.nodeId, label: row.label, role: row.role, product_ids: row.productIds,
            revision: row.revision, updated_at: row.updatedAt, retired: row.retired,
          })) };
        }
        if (sql.includes("UPDATE pi_fleet_capability_configs SET node_id")) {
          const [ownerId, oldNodeId, newNodeId] = values as [string, string, string];
          const old = configs.get(configKey(ownerId, oldNodeId));
          if (old) {
            configs.delete(configKey(ownerId, oldNodeId));
            old.nodeId = newNodeId;
            configs.set(configKey(ownerId, newNodeId), old);
          }
          return { rows: [] };
        }
        if (sql.includes("UPDATE pi_fleet_capability_history SET node_id")) {
          const [ownerId, oldNodeId, newNodeId] = values as [string, string, string];
          changes.forEach(change => {
            if (change.ownerId === ownerId && change.nodeId === oldNodeId) change.nodeId = newNodeId;
          });
          return { rows: [] };
        }
        if (sql.includes("INSERT INTO pi_fleet_capability_configs")) {
          const [ownerId, nodeId, label, role, productIds, revision, retired] = values as [
            string, string, string, string, string, number, boolean,
          ];
          const row: StoredConfig = {
            ownerId, nodeId, label, role, productIds: JSON.parse(productIds),
            revision, updatedAt: new Date(), retired,
          };
          configs.set(configKey(ownerId, nodeId), row);
          return { rows: [{
            node_id: nodeId, label: row.label, role: row.role, product_ids: row.productIds,
            revision: row.revision, updated_at: row.updatedAt, retired: row.retired,
          }] };
        }
        if (sql.includes("INSERT INTO pi_fleet_capability_history")) {
          const [ownerId, nodeId, revision, _label, _role, actorSubject, previousProductIds, productIds, _retired, action] = values as [
            string, string, number, string, string, string, string, string, boolean, string,
          ];
          changes.push({
            ownerId, nodeId, revision, previousProductIds: JSON.parse(previousProductIds),
            productIds: JSON.parse(productIds), action, changedAt: new Date(), actorSubject,
          });
          return { rows: [] };
        }
        throw new Error(`unexpected capability query: ${sql}`);
      },
      release: vi.fn(),
    }));
    query.mockImplementation(async (sql: string, values: unknown[] = []) => {
      if (sql.includes("FROM pi_telemetry_node_keys k") && sql.includes("JOIN pi_telemetry_nodes")) {
        return {
          rows: enrolledNodes.filter(row => row.owner_id === values[0]).map(row => ({
            enrolled_node_id: row.node_id,
            public_node_id: row.public_node_id,
          })),
        };
      }
      if (sql.includes("FROM pi_fleet_capability_configs")) {
        return { rows: [...configs.values()].filter(row => row.ownerId === values[0]).map(row => ({
          node_id: row.nodeId, label: row.label, role: row.role, product_ids: row.productIds,
          revision: row.revision, updated_at: row.updatedAt, retired: row.retired,
        })) };
      }
      if (sql.includes("FROM pi_fleet_capability_history")) {
        const ownerChanges = changes.filter(row => row.ownerId === values[0]).reverse().slice(0, 201);
        return { rows: ownerChanges.map(row => ({
          ...row, node_id: row.nodeId, previous_product_ids: row.previousProductIds,
          product_ids: row.productIds, changed_at: row.changedAt, actor_subject: row.actorSubject,
        })) };
      }
      return { rows: [] }; // Table bootstrap.
    });
  });

  async function put(owner: string | null, nodeId: string, body: unknown, admin = true, authorization?: string): Promise<Response> {
    return fetch(`${baseUrl}/api/telemetry/fleet-capabilities/mine/${nodeId}`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        ...(owner ? { "x-test-owner": owner } : {}),
        ...(admin ? { "x-test-admin": "yes" } : {}),
        ...(authorization ? { authorization } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  async function get(owner: string): Promise<Response> {
    return fetch(`${baseUrl}/api/telemetry/fleet-capabilities/mine`, {
      headers: { "x-test-owner": owner },
    });
  }

  it("uses owner-scoped revision CAS and retains every successful configuration change", async () => {
    const created = await put("alice", "pi-one", {
      label: "Pi One", role: "field", productIds: ["sovereign-pi"], expectedRevision: 0,
    });
    expect(created.status).toBe(200);
    expect(await created.json()).toMatchObject({ node: { nodeId: "pi-one", revision: 1, retired: false } });

    const updated = await put("alice", "pi-one", {
      label: "Pi One", role: "field", productIds: ["sovereign-pi", "verigate"], expectedRevision: 1,
    });
    expect(updated.status).toBe(200);
    expect((await updated.json()).node.revision).toBe(2);

    const conflict = await put("alice", "pi-one", {
      label: "Stale", role: "field", productIds: [], expectedRevision: 1,
    });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ currentRevision: 2 });

    const retired = await put("alice", "pi-one", {
      label: "Pi One", role: "field", productIds: ["sovereign-pi", "verigate"],
      expectedRevision: 2, retired: true,
    });
    expect(retired.status).toBe(200);

    const ownView = await get("alice");
    expect(ownView.status).toBe(200);
    expect(ownView.headers.get("cache-control")).toBe("private, no-store");
    const ownBody = await ownView.json();
    expect(ownBody.historyTruncated).toBe(false);
    expect(ownBody.nodes).toMatchObject([{ nodeId: "pi-one", revision: 3, retired: true }]);
    expect(ownBody.changes).toMatchObject([
      { revision: 1, previousProductIds: [], productIds: ["sovereign-pi"], action: "created", actorSubject: "clerk:alice", actorLabel: "admin configuration only" },
      { revision: 2, previousProductIds: ["sovereign-pi"], productIds: ["sovereign-pi", "verigate"], action: "updated", actorSubject: "clerk:alice", actorLabel: "admin configuration only" },
      { revision: 3, action: "retired", actorSubject: "clerk:alice", actorLabel: "admin configuration only" },
    ]);
    expect(ownBody.catalog.map((item: { id: string }) => item.id)).toEqual([
      "sovereign-pi", "pen-testing-pi", "spiderclaw", "pcm-cybersecurity",
      "ai-governor", "verigate", "nucleus",
    ]);
    expect(ownBody.catalog.every((item: { controlBoundary: string }) =>
      item.controlBoundary.includes("not a purchased entitlement"))).toBe(true);

    const otherView = await get("bob");
    const otherBody = await otherView.json();
    expect(otherBody.nodes).toEqual([]);
    expect(otherBody.changes).toEqual([]);
    expect((await get("")).status).toBe(401);
  });

  it("normalizes a public node id to its distinct owner-scoped enrolled node id", async () => {
    enrolledNodes.push({
      owner_id: "clerk:alice",
      node_id: "scoped-pi:internal-abc",
      public_node_id: "pi-public-01",
    });
    configs.set(configKey("clerk:alice", "pi-public-01"), {
      ownerId: "clerk:alice",
      nodeId: "pi-public-01",
      label: "Pi public",
      role: "field",
      productIds: ["sovereign-pi"],
      revision: 4,
      updatedAt: new Date(),
      retired: false,
    });
    changes.push({
      ownerId: "clerk:alice",
      nodeId: "pi-public-01",
      revision: 4,
      previousProductIds: [],
      productIds: ["sovereign-pi"],
      action: "created",
      changedAt: new Date(),
      actorSubject: "clerk:alice",
    });

    const response = await put("alice", "pi-public-01", {
      label: "Pi public",
      role: "field",
      productIds: ["sovereign-pi"],
      expectedRevision: 4,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ node: { nodeId: "pi-public-01", revision: 5 } });
    expect(configs.has(configKey("clerk:alice", "pi-public-01"))).toBe(false);
    expect(configs.get(configKey("clerk:alice", "scoped-pi:internal-abc"))?.revision).toBe(5);
    expect(changes.every(change => change.nodeId === "scoped-pi:internal-abc")).toBe(true);

    const read = await get("alice");
    expect(read.status).toBe(200);
    const body = await read.json();
    expect(body.nodes).toMatchObject([{ nodeId: "pi-public-01", revision: 5 }]);
    expect(body.changes).toEqual(expect.arrayContaining([
      expect.objectContaining({ nodeId: "pi-public-01", revision: 4 }),
      expect.objectContaining({ nodeId: "pi-public-01", revision: 5 }),
    ]));
    const signedRoster = [{ nodeId: "pi-public-01" }];
    const joined = signedRoster.map(rosterNode => ({
      ...rosterNode,
      capability: body.nodes.find((node: { nodeId: string }) => node.nodeId === rosterNode.nodeId),
    }));
    expect(joined[0]?.capability).toMatchObject({ revision: 5, productIds: ["sovereign-pi"] });
  });

  it("rejects an ambiguous owner-scoped public alias when serializing capabilities", async () => {
    enrolledNodes.push(
      { owner_id: "clerk:alice", node_id: "scoped-pi:internal-a", public_node_id: "pi-public-shared" },
      { owner_id: "clerk:alice", node_id: "scoped-pi:internal-b", public_node_id: "pi-public-shared" },
    );
    configs.set(configKey("clerk:alice", "scoped-pi:internal-a"), {
      ownerId: "clerk:alice",
      nodeId: "scoped-pi:internal-a",
      label: "Pi A",
      role: "field",
      productIds: ["sovereign-pi"],
      revision: 1,
      updatedAt: new Date(),
      retired: false,
    });

    const response = await get("alice");
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "ambiguous_enrolled_node_identity" });
  });

  it("limits returned history to the newest 200 changes and marks truncation", async () => {
    for (let revision = 1; revision <= 205; revision++) {
      changes.push({
        ownerId: "clerk:alice",
        nodeId: "pi-one",
        revision,
        previousProductIds: [],
        productIds: ["sovereign-pi"],
        action: revision === 1 ? "created" : "updated",
        changedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, revision)),
        actorSubject: "clerk:alice",
      });
    }
    const response = await get("alice");
    const body = await response.json();
    expect(body.changes).toHaveLength(200);
    expect(body.historyTruncated).toBe(true);
    expect(body.changes[0].revision).toBe(6);
    expect(body.changes[199].revision).toBe(205);
  });

  it("rejects products outside the fixed catalog without touching persistence", async () => {
    const response = await put("alice", "pi-one", {
      label: "Pi One", role: "field", productIds: ["unknown-product"], expectedRevision: 0,
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_fleet_capability_configuration" });
    expect(query).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });

  it("fails closed when capability tables cannot be bootstrapped", async () => {
    query.mockRejectedValue(new Error("database unavailable"));
    const response = await get("alice");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "fleet_capabilities_unavailable" });
    expect(connect).not.toHaveBeenCalled();
  });

  it("does not accept a client-supplied owner field", async () => {
    const response = await put("alice", "pi-one", {
      ownerId: "bob", actorSubject: "clerk:attacker",
      label: "Pi One", role: "field", productIds: [], expectedRevision: 0,
    });
    expect(response.status).toBe(400);
    expect(connect).not.toHaveBeenCalled();
  });

  it("requires operator admin on writes even when the shared owner is authenticated", async () => {
    const response = await put("alice", "pi-one", {
      label: "Pi One", role: "field", productIds: [], expectedRevision: 0,
    }, false);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "pi_operator_admin_required" });
    expect(connect).not.toHaveBeenCalled();
  });

  it("records a platform actor subject from its verified token, not its email", async () => {
    const response = await put(null, "pi-platform", {
      label: "Platform Pi", role: "hub", productIds: ["sovereign-pi"], expectedRevision: 0,
    }, true, "Bearer platform-test");
    expect(response.status).toBe(200);
    expect(changes).toMatchObject([{ ownerId: "platform:platform-user-7", actorSubject: "platform:platform-user-7" }]);
    expect(changes[0]?.actorSubject).not.toContain("@");
  });
});