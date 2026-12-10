import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  userId: null as string | null,
  claimUserId: null as string | null,
  email: "member@brown.example",
  adminEmail: false,
  memberAllowed: false,
  identityUnavailable: false,
  desktopBootstrapFails: false,
  cloudBootstrapFails: false,
  desktopStatusRows: [] as unknown[],
  query: vi.fn(),
}));

vi.mock("@clerk/express", () => ({
  getAuth: () => ({ userId: harness.userId, sessionClaims: { userId: harness.claimUserId } }),
  clerkClient: {
    users: {
      getUser: async () => {
        if (harness.identityUnavailable) throw new Error("identity provider unavailable");
        return ({
        primaryEmailAddressId: "email-primary",
        emailAddresses: [{
          id: "email-primary",
          emailAddress: harness.email,
          verification: { status: "verified" },
        }],
        });
      },
    },
  },
}));

vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: () => harness.adminEmail,
}));

vi.mock("@workspace/db", () => ({
  pool: {
    query: (...args: unknown[]) => harness.query(...args),
  },
}));

vi.mock("./desktop-agent.js", () => ({
  ensureDesktopTelemetryTables: async () => {
    if (harness.desktopBootstrapFails) throw new Error("desktop bootstrap failed");
  },
}));

vi.mock("./pi-telemetry.js", () => ({
  ensurePiTelemetryTables: async () => {
    if (harness.cloudBootstrapFails) throw new Error("cloud bootstrap failed");
  },
}));

vi.mock("./white-label-registry.js", () => ({
  whiteLabelRegistryReady: Promise.resolve(),
}));

const partner = {
  slug: "brown-federal-services",
  name: "Brown Federal Services",
  abbrev: "BF",
  tagline: "Federal Intelligence, Proven at Every Step",
  primary_color: "#1A6FD6",
  secondary_color: "#C0CEDD",
  bg_color: "#050D1A",
  logo_svg: null,
  contact_email: null,
  status: "active",
  pi_nodes: ["cloud-approved"],
  desktop_nodes: ["desktop-approved", "desktop-pending"],
};

let server: Server;
let baseUrl = "";

beforeAll(async () => {
  harness.query.mockResolvedValue({ rows: [], rowCount: 0 });
  const { default: router } = await import("./white-label-telemetry.js");
  const app = express();
  app.use(express.json());
  app.use(router);
  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

beforeEach(() => {
  harness.userId = null;
  harness.claimUserId = null;
  harness.email = "member@brown.example";
  harness.adminEmail = false;
  harness.memberAllowed = false;
  harness.identityUnavailable = false;
  harness.desktopBootstrapFails = false;
  harness.cloudBootstrapFails = false;
  harness.desktopStatusRows = [];
  harness.query.mockReset();
  harness.query.mockImplementation(async (sqlValue: unknown) => {
    const sql = String(sqlValue);
    if (sql.includes("FROM white_label_partners")) return { rows: [partner], rowCount: 1 };
    if (sql.includes("FROM white_label_workspace_members")) {
      return { rows: harness.memberAllowed ? [{ allowed: true }] : [], rowCount: harness.memberAllowed ? 1 : 0 };
    }
    if (sql.includes("FROM unnest($1::text[]) AS assigned(node_id)")) {
      return { rows: harness.desktopStatusRows, rowCount: harness.desktopStatusRows.length };
    }
    if (sql.includes("FROM desktop_agents")) {
      return {
        rows: [{
          node_id: "desktop-approved",
          hostname: "BFS Workstation",
          platform: "win32",
          last_seen: new Date(),
          last_payload: { fw: { enabled: true }, net: { peerCount: 3 }, proc: { count: 41 } },
        }],
        rowCount: 1,
      };
    }
    if (sql.includes("FROM pi_telemetry_nodes")) {
      return {
        rows: [{
          node_id: "cloud-approved",
          role: "relay",
          label: "Secure Cloud Relay",
          last_seen: new Date(),
          status: "online",
        }],
        rowCount: 1,
      };
    }
    if (sql.includes("FROM desktop_telemetry") && sql.includes("LIMIT")) {
      return {
        rows: [{
          id: 11,
          node_id: "desktop-approved",
          type: "full",
          payload: { fw: { enabled: true } },
          crta_hash: "desktop-hash",
          prev_hash: "GENESIS",
          invention: "DCSAFP",
          gp: 1431,
          ts: new Date(),
        }],
        rowCount: 1,
      };
    }
    if (sql.includes("FROM pi_telemetry_packets") && sql.includes("LIMIT")) {
      return {
        rows: [{
          id: 22,
          node_id: "cloud-approved",
          epoch_seq: 7,
          payload: { summary: "Cloud relay heartbeat received" },
          crta_hash: "cloud-hash",
          verified: true,
          accepted: true,
          crypto_status: "verified",
          received_at: new Date(),
        }],
        rowCount: 1,
      };
    }
    if (sql.includes("LEFT JOIN pi_telemetry_node_keys")) {
      return {
        rows: [{
          id: 22,
          node_id: "cloud-approved",
          epoch_seq: 7,
          payload: { summary: "Cloud relay heartbeat received" },
          crta_hash: "cloud-hash",
          verified: true,
          accepted: true,
          crypto_status: "verified",
          received_at: new Date("2026-08-19T14:00:00.000Z"),
          receipt_version: 1,
          key_id: "cloud-approved-key",
          issued_at: new Date("2026-08-19T14:00:00.000Z"),
          prev_receipt_hash: "GENESIS",
          signature: "c2lnbmF0dXJl",
          receipt_hash: "cloud-hash",
          crypto_error: null,
          verified_at: new Date("2026-08-19T14:00:01.000Z"),
          public_key_pem: "-----BEGIN PUBLIC KEY-----\\nfixture\\n-----END PUBLIC KEY-----",
          key_algorithm: "Ed25519",
          key_status: "active",
        }],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 0 };
  });
});

it("requires active workspace membership even for a verified platform-admin email", async () => {
  harness.userId = "platform-admin-user";
  harness.email = "operator@gp.example";
  harness.adminEmail = true;
  const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/desktop-status`);
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "workspace_access_required" });
});

describe("white-label telemetry workspace authorization", () => {
  it("reports identity-provider failure as unavailable rather than denying the signed-in account", async () => {
    harness.userId = "user_member";
    harness.identityUnavailable = true;
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/telemetry`);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "workspace_identity_service_unavailable" });
    expect(harness.query.mock.calls.some(([sql]) => String(sql).includes("FROM white_label_workspace_members"))).toBe(false);
  });

  it("rejects a claim-only user ID without a verified Clerk auth userId", async () => {
    harness.claimUserId = "claim-only-user";
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/telemetry`);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "authentication_required" });
  });

  it("rejects anonymous telemetry reads", async () => {
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/telemetry`);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "authentication_required" });
  });

  it("rejects signed-in users who are not assigned to the workspace", async () => {
    harness.userId = "user-unassigned";
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/telemetry`);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "workspace_access_required" });
  });

  it("returns only the assigned desktop and cloud node scopes", async () => {
    harness.userId = "user-assigned";
    harness.memberAllowed = true;
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/telemetry?limit=20`);
    expect(response.status).toBe(200);

    const body = await response.json() as {
      sources: Array<{ id: string; sourceType: string }>;
      events: Array<{ id: string; verificationStatus: string }>;
    };
    expect(body.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "desktop-approved", sourceType: "desktop" }),
      expect.objectContaining({ id: "desktop-pending", sourceType: "desktop", status: "unknown" }),
      expect.objectContaining({ id: "cloud-approved", sourceType: "cloud-relay" }),
    ]));
    expect(body.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "desktop:11", verificationStatus: "legacy" }),
      expect.objectContaining({ id: "cloud:22", verificationStatus: "verified" }),
    ]));

    const desktopQuery = harness.query.mock.calls.find(([sql]) => String(sql).includes("FROM desktop_agents"));
    const cloudQuery = harness.query.mock.calls.find(([sql]) => String(sql).includes("FROM pi_telemetry_nodes"));
    expect(desktopQuery?.[1]).toEqual([["desktop-approved", "desktop-pending"]]);
    expect(cloudQuery?.[1]).toEqual([["cloud-approved"]]);
  });

  it("exports independently checkable proof material only inside the assigned node scope", async () => {
    harness.userId = "user-assigned";
    harness.memberAllowed = true;
    const response = await fetch(
      `${baseUrl}/white-label-workspaces/brown-federal-services/telemetry/events/cloud%3A22/proof`,
    );
    expect(response.status).toBe(200);

    const body = await response.json() as {
      event: { sourceId: string };
      verification: {
        status: string;
        independentlyVerifiable: boolean;
        canonicalPayload: string | null;
        publicKeyPem: string | null;
      };
    };
    expect(body.event.sourceId).toBe("cloud-approved");
    expect(body.verification).toEqual(expect.objectContaining({
      status: "verified",
      independentlyVerifiable: true,
      publicKeyPem: expect.stringContaining("BEGIN PUBLIC KEY"),
      canonicalPayload: expect.stringContaining('"nodeId":"cloud-approved"'),
    }));

    const proofQuery = harness.query.mock.calls.find(([sql]) => String(sql).includes("LEFT JOIN pi_telemetry_node_keys"));
    expect(proofQuery?.[1]).toEqual([22, ["cloud-approved"]]);
  });

  it("keeps healthy cloud telemetry visible when desktop initialization fails", async () => {
    harness.userId = "user-assigned";
    harness.memberAllowed = true;
    harness.desktopBootstrapFails = true;
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/telemetry`);
    expect(response.status).toBe(200);

    const body = await response.json() as {
      sources: Array<{ id: string; status: string }>;
      events: Array<{ id: string }>;
      errors: Array<{ source: string }>;
    };
    expect(body.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "cloud-approved" }),
      expect.objectContaining({ id: "desktop-approved", status: "unknown" }),
    ]));
    expect(body.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "cloud:22" }),
    ]));
    expect(body.events.some((event) => event.id.startsWith("desktop:"))).toBe(false);
    expect(body.errors).toEqual([
      expect.objectContaining({ source: "desktop" }),
    ]);
  });

  it("keeps healthy desktop telemetry visible when cloud initialization fails", async () => {
    harness.userId = "user-assigned";
    harness.memberAllowed = true;
    harness.cloudBootstrapFails = true;
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/telemetry`);
    expect(response.status).toBe(200);

    const body = await response.json() as {
      sources: Array<{ id: string; status: string }>;
      events: Array<{ id: string }>;
      errors: Array<{ source: string }>;
    };
    expect(body.sources).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "desktop-approved" }),
      expect.objectContaining({ id: "cloud-approved", status: "unknown" }),
    ]));
    expect(body.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "desktop:11" }),
    ]));
    expect(body.events.some((event) => event.id.startsWith("cloud:"))).toBe(false);
    expect(body.errors).toEqual([
      expect.objectContaining({ source: "cloud" }),
    ]);
  });

  it("returns a total-failure response when every configured telemetry family is unavailable", async () => {
    harness.userId = "user-assigned";
    harness.memberAllowed = true;
    harness.desktopBootstrapFails = true;
    harness.cloudBootstrapFails = true;
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/telemetry`);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "workspace_telemetry_unavailable" });
  });
});

describe("white-label desktop workspace status", () => {
  it("uses the same authenticated workspace boundary", async () => {
    const anonymous = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/desktop-status`);
    expect(anonymous.status).toBe(401);

    harness.userId = "user-unassigned";
    const unassigned = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/desktop-status`);
    expect(unassigned.status).toBe(403);
  });

  it("returns only registry-assigned desktop nodes with honest derived status", async () => {
    harness.userId = "user-assigned";
    harness.memberAllowed = true;
    harness.desktopStatusRows = [{
      node_id: "desktop-approved",
      hostname: "BFS Workstation",
      platform: "win32",
      agent_version: "1.2.3",
      last_seen: new Date(),
      auth_mode: "node-credential",
      integrity_verified: true,
      credential_status: "active",
      credential_created_at: new Date(),
      credential_last_used_at: new Date(),
    }, {
      node_id: "desktop-pending",
      hostname: null,
      platform: null,
      agent_version: null,
      last_seen: null,
      auth_mode: null,
      integrity_verified: null,
      credential_status: null,
      credential_created_at: null,
      credential_last_used_at: null,
    }];
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/desktop-status`);
    expect(response.status).toBe(200);
    const body = await response.json() as {
      nodes: Array<{ source: { nodeId: string }; state: string; runtime: { guiRunning: string }; freshness: { ageMs: number | null } }>;
    };
    expect(body.nodes).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: expect.objectContaining({ nodeId: "desktop-approved" }), state: "online" }),
      expect.objectContaining({ source: expect.objectContaining({ nodeId: "desktop-pending" }), state: "not-enrolled" }),
    ]));
    expect(body.nodes.every((node) => ["desktop-approved", "desktop-pending"].includes(node.source.nodeId))).toBe(true);
    expect(body.nodes[0]?.runtime.guiRunning).toBe("not-asserted");
    expect(body.nodes[0]?.freshness.ageMs).not.toBeNull();
    const statusQuery = harness.query.mock.calls.find(([sql]) => String(sql).includes("FROM unnest($1::text[]) AS assigned(node_id)"));
    expect(statusQuery?.[1]).toEqual([["desktop-approved", "desktop-pending"]]);
  });

  it("does not bleed desktop assignments across workspace slugs", async () => {
    harness.userId = "user-assigned";
    harness.memberAllowed = true;
    harness.query.mockImplementation(async (sqlValue: unknown, values?: unknown[]) => {
      const sql = String(sqlValue);
      if (sql.includes("FROM white_label_partners")) {
        return { rows: [{ ...partner, slug: String(values?.[0]), desktop_nodes: ["other-workspace-node"] }], rowCount: 1 };
      }
      if (sql.includes("FROM white_label_workspace_members")) return { rows: [{ allowed: true }], rowCount: 1 };
      if (sql.includes("FROM unnest($1::text[]) AS assigned(node_id)")) {
        return { rows: [{
          node_id: "other-workspace-node", hostname: null, platform: null, agent_version: null,
          last_seen: null, auth_mode: null, integrity_verified: null, credential_status: null,
          credential_created_at: null, credential_last_used_at: null,
        }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const response = await fetch(`${baseUrl}/white-label-workspaces/other-workspace/desktop-status`);
    const body = await response.json() as { nodes: Array<{ source: { nodeId: string } }> };
    expect(response.status).toBe(200);
    expect(body.nodes.map((node) => node.source.nodeId)).toEqual(["other-workspace-node"]);
    const statusQuery = harness.query.mock.calls.find(([sql]) => String(sql).includes("FROM unnest($1::text[]) AS assigned(node_id)"));
    expect(statusQuery?.[1]).toEqual([["other-workspace-node"]]);
  });

  it("reports empty assignment and unavailable data explicitly", async () => {
    harness.userId = "user-assigned";
    harness.memberAllowed = true;
    // The configured partner has nodes; failing the desktop registry query must
    // not turn a missing observation into an offline/running claim.
    harness.query.mockImplementation(async (sqlValue: unknown) => {
      const sql = String(sqlValue);
      if (sql.includes("FROM white_label_partners")) return { rows: [partner], rowCount: 1 };
      if (sql.includes("FROM white_label_workspace_members")) return { rows: [{ allowed: true }], rowCount: 1 };
      if (sql.includes("FROM unnest($1::text[]) AS assigned(node_id)")) throw new Error("database unavailable");
      return { rows: [], rowCount: 0 };
    });
    const unavailable = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/desktop-status`);
    expect(unavailable.status).toBe(503);
    const unavailableBody = await unavailable.json() as { nodes: Array<{ state: string }> };
    expect(unavailableBody.nodes).toEqual([
      expect.objectContaining({ state: "unavailable" }),
      expect.objectContaining({ state: "unavailable" }),
    ]);
  });

  it("returns an explicit empty assigned-node view without querying agent data", async () => {
    harness.userId = "user-assigned";
    harness.memberAllowed = true;
    harness.query.mockImplementation(async (sqlValue: unknown) => {
      const sql = String(sqlValue);
      if (sql.includes("FROM white_label_partners")) {
        return { rows: [{ ...partner, desktop_nodes: [] }], rowCount: 1 };
      }
      if (sql.includes("FROM white_label_workspace_members")) return { rows: [{ allowed: true }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
    const response = await fetch(`${baseUrl}/white-label-workspaces/brown-federal-services/desktop-status`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(expect.objectContaining({
      summary: expect.objectContaining({ assignedNodeCount: 0 }),
      nodes: [],
      errors: [],
    }));
    expect(harness.query.mock.calls.some(([sql]) => String(sql).includes("FROM unnest($1::text[]) AS assigned(node_id)"))).toBe(false);
  });
});