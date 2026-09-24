import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const { getUser } = vi.hoisted(() => ({
  getUser: vi.fn(async (userId: string) => ({
    primaryEmailAddressId: "primary",
    emailAddresses: [{
      id: "primary",
      emailAddress: userId === "clerk-admin" ? "pi-admin@example.test" : "pi-user@example.test",
      verification: { status: "verified" },
    }],
  })),
}));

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
    query: vi.fn(async (sql: string) => {
      if (sql.includes("INSERT INTO pi_telemetry_bootstrap_tokens")) {
        return { rows: [{ created_at: new Date("2025-01-01T00:00:00.000Z") }] };
      }
      if (sql.includes("SELECT created_at, node_id, expires_at, consumed_at, enrolled_key_id")) {
        return {
          rows: [{
            created_at: new Date("2025-01-01T00:00:00.000Z"),
            node_id: "pi2-clerk-auth-test",
            expires_at: new Date("2025-01-01T00:30:00.000Z"),
            consumed_at: null,
            enrolled_key_id: null,
          }],
        };
      }
      return { rows: [] };
    }),
  },
}));

const previousNodeEnv = process.env.NODE_ENV;
const previousSessionSecret = process.env.SESSION_SECRET;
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
    {
      method: "GET",
      path: "/telemetry/signed-fleet",
      successStatus: 200,
    },
    {
      method: "GET",
      path: "/telemetry/node-identities",
      successStatus: 200,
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

  it("continues to allow legacy administrator sessions", async () => {
    expect(await request(routeCases[0], undefined, `Bearer ${legacyAdminToken}`)).toBe(201);
  });

  it("returns the explicit Mac Hub requirement to an authorized non-Mac caller", async () => {
    const response = await fetch(`${baseUrl}/api/telemetry/pi2/nearby`, {
      headers: { "x-test-clerk-user": "clerk-admin" },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "mac_hub_required" });
  });
});