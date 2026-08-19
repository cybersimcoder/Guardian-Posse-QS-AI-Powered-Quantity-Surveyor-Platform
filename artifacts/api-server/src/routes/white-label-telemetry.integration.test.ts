import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  userId: null as string | null,
  email: "member@brown.example",
  memberAllowed: false,
  desktopBootstrapFails: false,
  cloudBootstrapFails: false,
  query: vi.fn(),
}));

vi.mock("@clerk/express", () => ({
  getAuth: () => ({ userId: harness.userId, sessionClaims: {} }),
  clerkClient: {
    users: {
      getUser: async () => ({
        primaryEmailAddressId: "email-primary",
        emailAddresses: [{
          id: "email-primary",
          emailAddress: harness.email,
          verification: { status: "verified" },
        }],
      }),
    },
  },
}));

vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: () => false,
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
  harness.email = "member@brown.example";
  harness.memberAllowed = false;
  harness.desktopBootstrapFails = false;
  harness.cloudBootstrapFails = false;
  harness.query.mockReset();
  harness.query.mockImplementation(async (sqlValue: unknown) => {
    const sql = String(sqlValue);
    if (sql.includes("FROM white_label_partners")) return { rows: [partner], rowCount: 1 };
    if (sql.includes("FROM white_label_workspace_members")) {
      return { rows: harness.memberAllowed ? [{ allowed: true }] : [], rowCount: harness.memberAllowed ? 1 : 0 };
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

describe("white-label telemetry workspace authorization", () => {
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