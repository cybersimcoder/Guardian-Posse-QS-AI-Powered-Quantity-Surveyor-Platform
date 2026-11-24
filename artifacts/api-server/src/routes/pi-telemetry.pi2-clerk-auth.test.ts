import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const { getUser, poolQuery } = vi.hoisted(() => {
  const getUser = vi.fn(async (userId: string) => ({
    primaryEmailAddressId: "primary",
    emailAddresses: [{
      id: "primary",
      emailAddress: userId === "clerk-admin" ? "pi-admin@example.test" : "pi-user@example.test",
      verification: { status: "verified" },
    }],
  }));
  const poolQuery = vi.fn(async (sql: string, _params?: unknown[]) => {
    if (sql.includes("INSERT INTO pi_telemetry_bootstrap_tokens")) {
      return { rows: [{ created_at: new Date("2025-01-01T00:00:00.000Z") }] };
    }
    if (sql.includes("SELECT t.created_at, t.node_id, t.expires_at, t.consumed_at, t.enrolled_key_id")) {
      return {
        rows: [{
          created_at: new Date("2025-01-01T00:00:00.000Z"),
          node_id: "pi2-clerk-auth-test",
          expires_at: new Date("2025-01-01T00:30:00.000Z"),
          consumed_at: null,
          enrolled_key_id: null,
          enrolled_public_key_id: null,
        }],
      };
    }
    return { rows: [] };
  });
  return { getUser, poolQuery };
});

vi.mock("@clerk/express", () => ({
  getAuth: (req: { headers: Record<string, string | undefined> }) => ({
    userId: req.headers["x-test-clerk-user"] ?? null,
  }),
  clerkClient: { users: { getUser } },
}));

vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string | null) => email === "pi-admin@example.test",
  isSuperAdminEmail: () => false,
}));

vi.mock("@workspace/db", () => ({
  db: { insert: vi.fn(() => ({ values: vi.fn().mockResolvedValue(undefined) })) },
  auditLogsTable: {},
  pool: {
    query: poolQuery,
    connect: async () => ({
      query: poolQuery,
      release: vi.fn(),
    }),
  },
}));

const previousNodeEnv = process.env.NODE_ENV;
const previousSessionSecret = process.env.SESSION_SECRET;
const previousScopeMode = process.env.PI_TELEMETRY_SCOPE_MODE;
const previousDeploymentId = process.env.PI_TELEMETRY_DEPLOYMENT_ID;
const previousHubId = process.env.GP_LOCAL_HUB_ID;
const previousPlatformDescriptor = Object.getOwnPropertyDescriptor(process, "platform");
process.env.NODE_ENV = "development";
process.env.SESSION_SECRET = "pi-telemetry-clerk-auth-test-secret";
Object.defineProperty(process, "platform", { configurable: true, value: "linux" });

const { default: router } = await import("./pi-telemetry.js");

describe("Pi operator routes multi-session admin authorization", () => {
  let server: Server;
  let baseUrl: string;
  let legacyAdminToken: string;
  let platformAdminToken: string;
  let platformSuperAdminToken: string;
  let platformUserToken: string;

  it("delivers the standalone helper only to a verified owner without credentials or legacy installer side effects", async () => {
    const { generateClerkExchangeToken } = await import("../middleware/security.js");
    const path = "/api/telemetry/edge/hosted-presence/installer";
    expect((await fetch(baseUrl + path)).status).toBe(401);
    const response = await fetch(baseUrl + path, {
      headers: { authorization: `Bearer ${generateClerkExchangeToken("pi-user@example.test", false, "user_companion")}` },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-content-sha256")).toMatch(/^[a-f0-9]{64}$/);
    expect(response.headers.get("x-installer-qualification")).toContain("not-qualified");
    const source = await response.text();
    expect(source).toContain("com.guardianposse.edge-hosted-presence");
    expect(source).toContain("redirect: 'error'");
    expect(source).not.toContain("brew services restart");
    expect(source).not.toContain("pairingCredential: \"");
  });

  it("reads owner-scoped telemetry with a server-verified Clerk exchange subject, without a cookie", async () => {
    const { generateClerkExchangeToken } = await import("../middleware/security.js");
    poolQuery.mockClear();
    const token = generateClerkExchangeToken("pi-user@example.test", false, "user_fleet_owner");
    const response = await fetch(`${baseUrl}/api/telemetry/nodes`, {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(200);
    const selected = poolQuery.mock.calls.find(([sql]) => sql.includes("WHERE n.owner_id = $1"));
    expect(selected?.[1]).toEqual(["clerk:user_fleet_owner"]);
  });

  it("accepts cookie-only Clerk signed-fleet reads and scopes every key query to that owner", async () => {
    poolQuery.mockClear();
    const response = await fetch(`${baseUrl}/api/telemetry/signed-fleet/mine`, {
      headers: { "x-test-clerk-user": "user_cookie_owner" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const reads = poolQuery.mock.calls.filter(([sql]) => sql.includes("FROM pi_telemetry_node_keys k"));
    expect(reads).toHaveLength(2);
    expect(reads.every(([, values]) => values?.[0] === "clerk:user_cookie_owner")).toBe(true);
    expect(reads[1][0]).toContain("k.status = 'revoked'");
    expect(reads[1][0]).toContain("NOT EXISTS");
  });

  it("preserves retained Pi 1 identity across repeated reads and labels revoked keys without writing enrollment", async () => {
    const original = poolQuery.getMockImplementation();
    const retained = { node_id: "sovereign-pi-1", key_id: "retained-original-key", owner_id: "clerk:user_retained",
      verified_at: null, received_at: null, issued_at: null, receipt_hash: null, epoch_seq: null, payload: null };
    poolQuery.mockImplementation(async (sql, params) => {
      if (sql.includes("FROM pi_telemetry_node_keys k") && params?.[0] === "clerk:user_retained") {
        return { rows: sql.includes("k.status = 'revoked'")
          ? [{ node_id: "revoked-old-node", key_id: "revoked-key" }] : [retained] } as any;
      }
      return original ? original(sql, params) : { rows: [] };
    });
    poolQuery.mockClear();
    try {
      for (let i = 0; i < 2; i++) {
        const response = await fetch(`${baseUrl}/api/telemetry/signed-fleet/mine`, {
          headers: { "x-test-clerk-user": "user_retained" },
        });
        expect(response.status).toBe(200);
        const value = await response.json();
        expect(value.nodes).toEqual([
          expect.objectContaining({ nodeId: "sovereign-pi-1", keyId: "retained-original-key", status: "enrolled" }),
          expect.objectContaining({ nodeId: "revoked-old-node", status: "revoked", receiptHash: null }),
        ]);
      }
      expect(poolQuery.mock.calls.some(([sql]) => /(?:UPDATE|DELETE FROM|INSERT INTO) pi_telemetry_node_keys/.test(sql))).toBe(false);
    } finally { if (original) poolQuery.mockImplementation(original); }
  });

  it("keeps supported local owner scope separate and never admits anonymous or global reads", async () => {
    poolQuery.mockClear();
    const response = await fetch(`${baseUrl}/api/telemetry/signed-fleet/mine`, {
      headers: { authorization: `Bearer ${platformUserToken}` },
    });
    expect(response.status).toBe(200);
    const reads = poolQuery.mock.calls.filter(([sql]) => sql.includes("FROM pi_telemetry_node_keys k"));
    expect(reads.every(([, values]) => String(values?.[0]).startsWith("platform:"))).toBe(true);
    expect((await fetch(`${baseUrl}/api/telemetry/signed-fleet/mine`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/telemetry/signed-fleet/global`, {
      headers: { "x-test-clerk-user": "user_cookie_owner" },
    })).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/telemetry/hub-local/signed-fleet/mine`, {
      headers: { "x-test-clerk-user": "user_cookie_owner" },
    })).status).toBe(409);
  });

  it("does not turn an email-only session or conflicting Clerk identities into fleet access", async () => {
    const { generateToken, generateClerkExchangeToken } = await import("../middleware/security.js");
    const legacy = generateToken("pi-user@example.test", true);
    const response = await fetch(`${baseUrl}/api/telemetry/nodes`, {
      headers: { authorization: `Bearer ${legacy}` },
    });
    expect(response.status).toBe(403);
    const exchanged = generateClerkExchangeToken("pi-user@example.test", false, "user_fleet_owner");
    const conflict = await fetch(`${baseUrl}/api/telemetry/nodes`, {
      headers: { authorization: `Bearer ${exchanged}`, "x-test-clerk-user": "another-owner" },
    });
    expect(conflict.status).toBe(403);
    const tampered = await fetch(`${baseUrl}/api/telemetry/nodes`, {
      headers: { authorization: `Bearer ${exchanged.slice(0, -10)}xxxxxxxxxx` },
    });
    expect(tampered.status).toBe(401);
  });

  const routeCases: {
    method: "POST" | "GET";
    path: string;
    body?: object;
    successStatus: number;
  }[] = [
    {
      method: "POST",
      path: "/telemetry/pi2/bootstrap-tokens",
      body: { nodeId: "pi2-clerk-auth-test" },
      successStatus: 201,
    },
    {
      method: "GET",
      path: "/telemetry/pi2/bootstrap-tokens/test-ticket/status",
      successStatus: 200,
    },
    {
      method: "GET",
      path: "/telemetry/pi2/enrollment-kit",
      successStatus: 200,
    },
    {
      method: "GET",
      path: "/telemetry/pi2/nearby",
      successStatus: 409,
    },
  ];

  beforeAll(async () => {
    const { generatePlatformToken, generateToken } = await import("../middleware/security.js");
    legacyAdminToken = generateToken("legacy-pi-admin@example.test", true);
    platformAdminToken = generatePlatformToken(
      "offline-pi-admin",
      "offline-pi-admin@example.test",
      "Offline Pi Admin",
      "admin",
    );
    platformSuperAdminToken = generatePlatformToken(
      "offline-pi-super-admin",
      "offline-pi-super-admin@example.test",
      "Offline Pi Super Admin",
      "superAdmin",
    );
    platformUserToken = generatePlatformToken(
      "offline-pi-user",
      "offline-pi-user@example.test",
      "Offline Pi User",
      "operator",
    );
    const app = express().use(express.json()).use("/api", router);
    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
      server.on("error", reject);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind a TCP port");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousSessionSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previousSessionSecret;
    if (previousScopeMode === undefined) delete process.env.PI_TELEMETRY_SCOPE_MODE;
    else process.env.PI_TELEMETRY_SCOPE_MODE = previousScopeMode;
    if (previousDeploymentId === undefined) delete process.env.PI_TELEMETRY_DEPLOYMENT_ID;
    else process.env.PI_TELEMETRY_DEPLOYMENT_ID = previousDeploymentId;
    if (previousHubId === undefined) delete process.env.GP_LOCAL_HUB_ID;
    else process.env.GP_LOCAL_HUB_ID = previousHubId;
    if (previousPlatformDescriptor) Object.defineProperty(process, "platform", previousPlatformDescriptor);
    else Reflect.deleteProperty(process, "platform");
  });

  async function request(
    route: (typeof routeCases)[number],
    userId?: string,
    authorization?: string,
  ): Promise<number> {
    const response = await fetch(`${baseUrl}/api${route.path}`, {
      method: route.method,
      headers: {
        ...(route.body ? { "content-type": "application/json" } : {}),
        ...(userId ? { "x-test-clerk-user": userId } : {}),
        ...(authorization ? { authorization } : {}),
      },
      ...("body" in route ? { body: JSON.stringify(route.body) } : {}),
    });
    return response.status;
  }

  it.each(routeCases)("allows an authenticated Clerk admin on $method $path", async (route) => {
    expect(await request(route, "clerk-admin")).toBe(route.successStatus);
  });

  it.each(routeCases)("rejects an authenticated non-admin Clerk user on $method $path", async (route) => {
    expect(await request(route, "clerk-user")).toBe(403);
  });

  it.each(routeCases)("rejects anonymous access on $method $path", async (route) => {
    expect(await request(route)).toBe(401);
  });

  it.each(routeCases)("allows a platform administrator on $method $path", async (route) => {
    expect(await request(route, undefined, `Bearer ${platformAdminToken}`)).toBe(route.successStatus);
  });

  it.each(routeCases)("allows a platform super-admin on $method $path", async (route) => {
    expect(await request(route, undefined, `Bearer ${platformSuperAdminToken}`)).toBe(route.successStatus);
  });

  it.each(routeCases)("rejects an ordinary platform role on $method $path", async (route) => {
    // Even a separate Clerk-admin identity cannot downgrade the selected
    // platform session's ordinary role into administrator access.
    expect(await request(route, "clerk-admin", `Bearer ${platformUserToken}`)).toBe(403);
  });

  it("fails closed for legacy sessions without an explicit offline deployment identity", async () => {
    delete process.env.PI_TELEMETRY_SCOPE_MODE;
    delete process.env.PI_TELEMETRY_DEPLOYMENT_ID;
    expect(await request(routeCases[0], undefined, `Bearer ${legacyAdminToken}`)).toBe(403);
  });

  it("allows legacy administrator sessions in explicitly scoped offline mode", async () => {
    process.env.PI_TELEMETRY_SCOPE_MODE = "single-tenant";
    process.env.PI_TELEMETRY_DEPLOYMENT_ID = "pi2-clerk-auth-offline";
    expect(await request(routeCases[0], undefined, `Bearer ${legacyAdminToken}`)).toBe(201);
    if (previousScopeMode === undefined) delete process.env.PI_TELEMETRY_SCOPE_MODE;
    else process.env.PI_TELEMETRY_SCOPE_MODE = previousScopeMode;
    if (previousDeploymentId === undefined) delete process.env.PI_TELEMETRY_DEPLOYMENT_ID;
    else process.env.PI_TELEMETRY_DEPLOYMENT_ID = previousDeploymentId;
  });

  it("uses one configured deployment owner for all platform users in single-tenant mode", async () => {
    process.env.PI_TELEMETRY_SCOPE_MODE = "single-tenant";
    process.env.PI_TELEMETRY_DEPLOYMENT_ID = "shared-offline-pi";
    try {
      const readOwnerFor = async (token: string) => {
        poolQuery.mockClear();
        const response = await fetch(`${baseUrl}/api/telemetry/signed-fleet/mine`, {
          headers: { authorization: `Bearer ${token}` },
        });
        expect(response.status).toBe(200);
        const query = poolQuery.mock.calls.find(([sql]) =>
          sql.includes("COALESCE(k.public_node_id, k.node_id) AS node_id"),
        );
        return query?.[1]?.[0];
      };

      expect(await readOwnerFor(platformUserToken)).toBe("deployment:shared-offline-pi");
      expect(await readOwnerFor(platformAdminToken)).toBe("deployment:shared-offline-pi");
    } finally {
      if (previousScopeMode === undefined) delete process.env.PI_TELEMETRY_SCOPE_MODE;
      else process.env.PI_TELEMETRY_SCOPE_MODE = previousScopeMode;
      if (previousDeploymentId === undefined) delete process.env.PI_TELEMETRY_DEPLOYMENT_ID;
      else process.env.PI_TELEMETRY_DEPLOYMENT_ID = previousDeploymentId;
    }
  });

  it("does not accept action-token JWTs as offline legacy sessions", async () => {
    process.env.PI_TELEMETRY_SCOPE_MODE = "single-tenant";
    process.env.PI_TELEMETRY_DEPLOYMENT_ID = "shared-offline-pi";
    try {
      const { generateActionToken, verifyToken } = await import("../middleware/security.js");
      const actionToken = generateActionToken("legacy-pi-admin@example.test", "update_ai_timeout");
      expect(verifyToken(actionToken)).toBeNull();
      const response = await fetch(`${baseUrl}/api/telemetry/signed-fleet/mine`, {
        headers: { authorization: `Bearer ${actionToken}` },
      });
      expect(response.status).toBe(401);
    } finally {
      if (previousScopeMode === undefined) delete process.env.PI_TELEMETRY_SCOPE_MODE;
      else process.env.PI_TELEMETRY_SCOPE_MODE = previousScopeMode;
      if (previousDeploymentId === undefined) delete process.env.PI_TELEMETRY_DEPLOYMENT_ID;
      else process.env.PI_TELEMETRY_DEPLOYMENT_ID = previousDeploymentId;
    }
  });

  it("returns the explicit Mac Hub requirement to an authorized non-Mac caller", async () => {
    const response = await fetch(`${baseUrl}/api/telemetry/pi2/nearby`, {
      headers: { "x-test-clerk-user": "clerk-admin" },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "mac_hub_required" });
  });

  it("keeps the Hub-local fleet route owner-authenticated and rejects Linux before querying fleet data", async () => {
    poolQuery.mockClear();
    const response = await fetch(`${baseUrl}/api/telemetry/hub-local/signed-fleet/mine`, {
      headers: { "x-test-clerk-user": "clerk-user" },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "mac_hub_required" });
    expect(poolQuery.mock.calls.some(([sql]) =>
      sql.includes("COALESCE(k.public_node_id, k.node_id) AS node_id"),
    )).toBe(false);

    const anonymous = await fetch(`${baseUrl}/api/telemetry/hub-local/signed-fleet/mine`);
    expect(anonymous.status).toBe(401);
  });

  it("serves the Mac Hub fleet from the owner-scoped local pool with explicit evidence limits", async () => {
    Object.defineProperty(process, "platform", { configurable: true, value: "darwin" });
    process.env.GP_LOCAL_HUB_ID = "mac-hub-contract-test";
    const previousDatabaseUrl = process.env.DATABASE_URL;
    const previousPgHost = process.env.PGHOST;
    poolQuery.mockClear();
    try {
      process.env.DATABASE_URL = "postgresql://user:pass@cloud.example/fleet";
      delete process.env.PGHOST;
      const cloudResponse = await fetch(`${baseUrl}/api/telemetry/hub-local/signed-fleet/mine`, {
        headers: { "x-test-clerk-user": "clerk-user" },
      });
      expect(cloudResponse.status).toBe(503);
      expect(await cloudResponse.json()).toEqual({ error: "local_hub_database_required" });
      expect(poolQuery.mock.calls.some(([sql]) =>
        sql.includes("COALESCE(k.public_node_id, k.node_id) AS node_id"),
      )).toBe(false);

      process.env.DATABASE_URL = "postgresql://user:pass@localhost/local_hub";
      const response = await fetch(`${baseUrl}/api/telemetry/hub-local/signed-fleet/mine`, {
        headers: { "x-test-clerk-user": "clerk-user" },
      });
      expect(response.status).toBe(200);
      const body = await response.json() as Record<string, any>;
      expect(body).toMatchObject({
        hub: {
          hubId: "mac-hub-contract-test",
          observedAt: expect.any(String),
          source: "local_hub_verified_receipt_database",
        },
        evidenceClass: "hub_accepted_signed_telemetry",
        lanAdjacencyVerified: false,
        physicalLocationVerified: false,
        nodes: [],
      });
      expect(body.hub.observedAt).toBe(body.capturedAt);
      expect(body).not.toHaveProperty("hubId");
      expect(body).not.toHaveProperty("source");
      const query = poolQuery.mock.calls.find(([sql]) =>
        sql.includes("COALESCE(k.public_node_id, k.node_id) AS node_id"),
      );
      expect(query?.[1]).toEqual(["clerk:clerk-user"]);
      expect(query?.[0]).toContain("k.owner_id = $1");
    } finally {
      if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDatabaseUrl;
      if (previousPgHost === undefined) delete process.env.PGHOST;
      else process.env.PGHOST = previousPgHost;
      Object.defineProperty(process, "platform", { configurable: true, value: "linux" });
    }
  });

  it("reserves global fleet and identity views for super-admins", async () => {
    const fleetResponse = await fetch(`${baseUrl}/api/telemetry/signed-fleet`, {
      headers: { "x-test-clerk-user": "clerk-admin" },
    });
    expect(fleetResponse.status).toBe(403);
    const identitiesResponse = await fetch(`${baseUrl}/api/telemetry/node-identities`, {
      headers: { "x-test-clerk-user": "clerk-admin" },
    });
    expect(identitiesResponse.status).toBe(403);
    const platformAdminResponse = await fetch(`${baseUrl}/api/telemetry/signed-fleet/global`, {
      headers: { authorization: `Bearer ${platformAdminToken}` },
    });
    expect(platformAdminResponse.status).toBe(403);
    const superAdminResponse = await fetch(`${baseUrl}/api/telemetry/signed-fleet/global`, {
      headers: { authorization: `Bearer ${platformSuperAdminToken}` },
    });
    expect(superAdminResponse.status).toBe(200);
  });

  it("shows unassigned signed receipts only in the authorized global view without rebinding history", async () => {
    const original = poolQuery.getMockImplementation();
    const at = new Date();
    poolQuery.mockClear();
    poolQuery.mockImplementation(async (sql, params) => {
      if (sql.includes("COALESCE(k.public_node_id, k.node_id) AS node_id")) {
        return { rows: params?.[0] === null ? [{
          node_id: "historical-pi", key_id: "historical-key", owner_id: null,
          verified_at: at, received_at: at, issued_at: at,
          receipt_hash: "a".repeat(64), epoch_seq: "42", payload: { role: "sovereign-pi" },
        }] : [] } as unknown as Awaited<ReturnType<typeof poolQuery>>;
      }
      return original ? original(sql, params) : { rows: [] };
    });
    try {
      const denied = await fetch(`${baseUrl}/api/telemetry/signed-fleet/global`, {
        headers: { authorization: `Bearer ${platformAdminToken}` },
      });
      expect(denied.status).toBe(403);
      const global = await fetch(`${baseUrl}/api/telemetry/signed-fleet/global`, {
        headers: { authorization: `Bearer ${platformSuperAdminToken}` },
      });
      expect(global.status).toBe(200);
      expect(global.headers.get("cache-control")).toBe("private, no-store");
      expect((await global.json()).nodes).toEqual([expect.objectContaining({
        nodeId: "historical-pi", ownerId: null, ownership: "legacy-unscoped",
        status: "online", receiptHash: "a".repeat(64), epochSeq: 42,
      })]);
      const mine = await fetch(`${baseUrl}/api/telemetry/signed-fleet/mine`, {
        headers: { authorization: `Bearer ${platformSuperAdminToken}` },
      });
      expect(mine.status).toBe(200);
      expect((await mine.json()).nodes).toEqual([]);
      const fleetQueries = poolQuery.mock.calls.filter(([sql]) =>
        sql.includes("COALESCE(k.public_node_id, k.node_id) AS node_id"));
      expect(fleetQueries.map(([, params]) => params?.[0])).toEqual([
        null, "platform:offline-pi-super-admin", "platform:offline-pi-super-admin",
      ]);
      expect(poolQuery.mock.calls.some(([sql]) =>
        /UPDATE\s+pi_telemetry_(?:nodes|node_keys)\b/i.test(sql))).toBe(false);
    } finally {
      if (original) poolQuery.mockImplementation(original);
      else poolQuery.mockReset();
    }
  });

  it("binds enrollment tickets and fleet queries to verified account IDs", async () => {
    poolQuery.mockClear();
    const issued = await fetch(`${baseUrl}/api/telemetry/pi2/bootstrap-tokens`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-clerk-user": "clerk-admin",
      },
      body: JSON.stringify({ nodeId: "pi2-clerk-auth-test", ownerId: "attacker-selected-owner" }),
    });
    expect(issued.status).toBe(201);
    const insert = poolQuery.mock.calls.find(([sql]) =>
      sql.includes("INSERT INTO pi_telemetry_bootstrap_tokens"),
    );
    expect(insert?.[1]).toEqual(expect.arrayContaining(["clerk:clerk-admin"]));

    poolQuery.mockClear();
    const fleet = await fetch(`${baseUrl}/api/telemetry/signed-fleet/mine`, {
      headers: { "x-test-clerk-user": "clerk-user" },
    });
    expect(fleet.status).toBe(200);
    const scopedQuery = poolQuery.mock.calls.find(([sql]) =>
      sql.includes("COALESCE(k.public_node_id, k.node_id) AS node_id"),
    );
    expect(scopedQuery?.[1]).toEqual(["clerk:clerk-user"]);

    poolQuery.mockClear();
    const platformFleet = await fetch(`${baseUrl}/api/telemetry/signed-fleet/mine`, {
      headers: { authorization: `Bearer ${platformUserToken}` },
    });
    expect(platformFleet.status).toBe(200);
    const platformFleetQuery = poolQuery.mock.calls.find(([sql]) =>
      sql.includes("COALESCE(k.public_node_id, k.node_id) AS node_id"),
    );
    expect(platformFleetQuery?.[1]).toEqual(["platform:offline-pi-user"]);

    poolQuery.mockClear();
    const identities = await fetch(`${baseUrl}/api/telemetry/node-identities/mine`, {
      headers: { "x-test-clerk-user": "clerk-user" },
    });
    expect(identities.status).toBe(200);
    const identityQuery = poolQuery.mock.calls.find(([sql]) =>
      sql.includes("COALESCE(k.public_node_id, k.node_id) AS node_id"),
    );
    expect(identityQuery?.[1]).toEqual(["clerk:clerk-user"]);

    poolQuery.mockClear();
    const packets = await fetch(`${baseUrl}/api/telemetry/packets`, {
      headers: { "x-test-clerk-user": "clerk-user" },
    });
    expect(packets.status).toBe(200);
    expect(packets.headers.get("cache-control")).toBe("private, no-store");
    const packetQuery = poolQuery.mock.calls.find(([sql]) =>
      sql.includes("FROM pi_telemetry_packets p"),
    );
    expect(packetQuery?.[0]).toContain("WHERE p.owner_id = $1");
    expect(packetQuery?.[0]).toContain("ORDER BY p.id DESC");
    expect(packetQuery?.[1]).toEqual(["clerk:clerk-user", null, null, 50]);

    poolQuery.mockClear();
    for (const malformedLimit of ["0", "201", "1.5", "not-a-number", ""]) {
      const invalidLimit = await fetch(
        `${baseUrl}/api/telemetry/packets?limit=${encodeURIComponent(malformedLimit)}`,
        { headers: { "x-test-clerk-user": "clerk-user" } },
      );
      expect(invalidLimit.status).toBe(400);
      expect(await invalidLimit.json()).toMatchObject({ error: "invalid_packets_limit" });
    }
    const invalidCursor = await fetch(`${baseUrl}/api/telemetry/packets?cursor=0`, {
      headers: { "x-test-clerk-user": "clerk-user" },
    });
    expect(invalidCursor.status).toBe(400);
    expect(await invalidCursor.json()).toMatchObject({ error: "invalid_packets_cursor" });
    expect(poolQuery).not.toHaveBeenCalled();

    poolQuery.mockClear();
    const revokeResponse = await fetch(`${baseUrl}/api/telemetry/my-node-keys/pi2-clerk-auth-test/pi2-key-1234/revoke`, {
      method: "POST",
      headers: { "x-test-clerk-user": "clerk-user" },
    });
    expect(revokeResponse.status).toBe(404);
    const revokeQuery = poolQuery.mock.calls.find(([sql]) =>
      sql.includes("UPDATE pi_telemetry_node_keys"),
    );
    expect(revokeQuery?.[0]).toContain("WHERE owner_id = $1 AND public_node_id = $2 AND public_key_id = $3");
    expect(revokeQuery?.[1]).toEqual(["clerk:clerk-user", "pi2-clerk-auth-test", "pi2-key-1234"]);
  });
});