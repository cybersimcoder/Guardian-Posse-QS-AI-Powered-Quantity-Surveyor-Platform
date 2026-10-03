import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const previousNodeEnv = process.env.NODE_ENV;
const previousSessionSecret = process.env.SESSION_SECRET;
const previousClerkSecret = process.env.CLERK_SECRET_KEY;
const previousClerkPublishableKey = process.env.CLERK_PUBLISHABLE_KEY;

describe("full app offline platform Pi authentication", () => {
  let server: Server;
  let baseUrl: string;
  let ownerToken: string;
  let superAdminToken: string;
  let platformAdminToken: string;

  beforeAll(async () => {
    process.env.NODE_ENV = "development";
    process.env.SESSION_SECRET = "full-app-platform-pi-auth-smoke-secret";
    delete process.env.CLERK_SECRET_KEY;
    delete process.env.CLERK_PUBLISHABLE_KEY;

    const [{ default: app }, { generatePlatformToken }] = await Promise.all([
      import("./app.js"),
      import("./middleware/security.js"),
    ]);
    ownerToken = generatePlatformToken("offline-owner-a", "owner-a@example.test", "Owner A", "operator");
    superAdminToken = generatePlatformToken(
      "offline-global-superadmin",
      "superadmin@example.test",
      "Offline Super Admin",
      "superAdmin",
    );
    platformAdminToken = generatePlatformToken(
      "offline-admin-a",
      "admin-a@example.test",
      "Offline Admin",
      "admin",
    );

    await new Promise<void>((resolve, reject) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
      server.on("error", reject);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test app did not bind a TCP port");
    baseUrl = `http://127.0.0.1:${address.port}`;
  }, 60_000);

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    }
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousSessionSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previousSessionSecret;
    if (previousClerkSecret === undefined) delete process.env.CLERK_SECRET_KEY;
    else process.env.CLERK_SECRET_KEY = previousClerkSecret;
    if (previousClerkPublishableKey === undefined) delete process.env.CLERK_PUBLISHABLE_KEY;
    else process.env.CLERK_PUBLISHABLE_KEY = previousClerkPublishableKey;
  });

  async function get(path: string, token: string): Promise<Response> {
    return fetch(`${baseUrl}/api${path}`, {
      headers: { authorization: `Bearer ${token}` },
    });
  }

  async function postUnauthenticated(path: string): Promise<Response> {
    return fetch(`${baseUrl}/api${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
  }

  it("lets platform-only offline accounts reach exact owner and global fleet routes", async () => {
    expect((await get("/telemetry/signed-fleet/mine", ownerToken)).status).toBe(200);
    expect((await get("/telemetry/node-identities/mine", ownerToken)).status).toBe(200);
    expect((await get("/telemetry/signed-fleet/global", superAdminToken)).status).toBe(200);
    expect((await get("/telemetry/node-identities/global", superAdminToken)).status).toBe(200);
    expect((await get("/telemetry/signed-fleet/global", platformAdminToken)).status).toBe(403);
  });

  it("lets Edge machine writes reach their route-level ticket and signature validation", async () => {
    const enroll = await postUnauthenticated("/telemetry/edge/enroll");
    expect(enroll.status).toBe(400);
    expect(await enroll.json()).toMatchObject({ error: "invalid_edge_enrollment_request" });

    const heartbeat = await postUnauthenticated("/telemetry/edge/signed-heartbeat");
    expect(heartbeat.status).toBe(400);
    expect(await heartbeat.json()).toMatchObject({ error: "invalid_signed_edge_heartbeat" });
  });

  it("reaches native local discovery with platform auth but never probes from the cloud host", async () => {
    const local = await get("/telemetry/lan-discovery", ownerToken);
    expect(local.status).toBe(409);
    expect(await local.json()).toMatchObject({ error: "mac_hub_required" });
    const probe = (token: string, fields: unknown) => fetch(`${baseUrl}/api/telemetry/lan-discovery/probe`, {
      method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(fields),
    });
    expect((await probe(ownerToken, { interface: "en5", ip: "10.0.0.2", port: 8080 })).status).toBe(403);
    const native = await probe(platformAdminToken, { interface: "en5", ip: "10.0.0.2", port: 8080 });
    expect(native.status).toBe(409);
    expect(await native.json()).toMatchObject({ error: "mac_hub_required" });
    expect((await probe(platformAdminToken, { interface: "en5", ip: "10.0.0.2", port: 8080, command: "ignored" })).status).toBe(400);
  });

  it("serves the hosted companion through the full app only with a verified exchange owner", async () => {
    const { generateClerkExchangeToken } = await import("./middleware/security.js");
    const url = "/telemetry/edge/hosted-presence/installer";
    expect((await get(url)).status).toBe(401);
    const token = generateClerkExchangeToken("companion-smoke@example.test", false, "user_companion_smoke");
    const download = await get(url, token);
    expect(download.status).toBe(200);
    expect(download.headers.get("x-installer-qualification")).toContain("not-qualified");
    expect(await download.text()).toContain("com.guardianposse.edge-hosted-presence");
    expect((await get("/telemetry/nodes", token)).status).toBe(200);
  });
});