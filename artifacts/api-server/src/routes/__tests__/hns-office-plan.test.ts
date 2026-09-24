import { beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => {
  const deployments = new Map<string, string>([["owned-home", "owner@example.com"], ["unowned-home", ""]]);
  const profiles = new Map<string, Record<string, unknown>>();
  const piLinks = new Map<string, string>();
  const receipts = new Map<string, { homeId: string; nodeId: string; role: string; receivedAt: Date; verifiedAt: Date; receiptHash: string; active: boolean; accepted: boolean }>();
  const execute = vi.fn(async (query: { strings: string[]; values: unknown[] }) => {
    const text = query.strings.join(" ");
    const [homeId] = query.values as [string];
    if (text.includes("SELECT owner_email FROM hns_deployments")) {
      const owner = deployments.get(homeId);
      return { rows: owner === undefined ? [] : [{ owner_email: owner }] };
    }
    if (text.includes("SELECT home_id FROM hns_deployments")) {
      const email = String(query.values[0]);
      return { rows: [...deployments.entries()].filter(([, owner]) => owner === email).map(([id]) => ({ home_id: id })) };
    }
    if (text.includes("SELECT DISTINCT k.node_id")) {
      const home = String(query.values[0]);
      return { rows: [...receipts.values()].filter(receipt =>
        receipt.homeId === home && receipt.role === "sovereign" && receipt.active && receipt.accepted,
      ).map(receipt => ({ node_id: receipt.nodeId })) };
    }
    if (text.includes("INSERT INTO hns_office_pi_links")) {
      piLinks.set(homeId, String(query.values[1]));
      return { rows: [] };
    }
    if (text.includes("DELETE FROM hns_office_pi_links")) {
      piLinks.delete(homeId);
      return { rows: [] };
    }
    if (text.includes("SELECT node_id FROM hns_office_pi_links")) {
      return { rows: piLinks.has(homeId) ? [{ node_id: piLinks.get(homeId) }] : [] };
    }
    if (text.includes("FROM pi_telemetry_node_keys k")) {
      const receipt = receipts.get(String(query.values[1]));
      return { rows: receipt && receipt.nodeId === query.values[1] && receipt.homeId === query.values[0]
        && receipt.role === "sovereign" && receipt.active && receipt.accepted
        ? [{ received_at: receipt.receivedAt, verified_at: receipt.verifiedAt, receipt_hash: receipt.receiptHash }] : [] };
    }
    if (text.includes("SELECT home_id, target_users")) {
      const profile = profiles.get(homeId);
      return { rows: profile ? [profile] : [] };
    }
    if (text.includes("INSERT INTO hns_office_plan_profiles")) {
      const record = {
        home_id: homeId,
        target_users: query.values[1],
        router_model: query.values[2],
        ap_model: query.values[3],
        access_point_count: query.values[4],
        estimated_clients_per_ap: query.values[5],
        dhcp_pool_size: query.values[6],
        wifi_security: query.values[7],
        guest_isolation: query.values[8],
      };
      profiles.set(homeId, record);
      return { rows: [record] };
    }
    if (text.includes("INSERT INTO hns_deployments")) {
      if (!deployments.has(homeId)) deployments.set(homeId, String(query.values[1] ?? ""));
      return { rows: [] };
    }
    return { rows: [] };
  });
  return {
    deployments,
    profiles,
    piLinks,
    receipts,
    execute,
    clerkUsers: new Map<string, unknown>(),
    clerkGetUser: vi.fn(async (userId: string) => {
      const user = fixture.clerkUsers.get(userId);
      if (!user) throw new Error("Unknown Clerk user");
      return user;
    }),
  };
});

vi.mock("@workspace/db", () => ({
  db: { execute: fixture.execute },
}));

vi.mock("drizzle-orm", () => ({
  sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings: [...strings], values }),
}));

vi.mock("../../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: () => void) => {
    const bearer = req.headers?.authorization;
    const email = typeof bearer === "string" && bearer.startsWith("Bearer platform:")
      ? bearer.slice("Bearer platform:".length)
      : "";
    if (!email) {
      res.status(401).json({ error: "Authentication required." });
      return;
    }
    req.verifiedEmail = email;
    next();
  },
  requireSuperAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => req.clerkAuth ?? {},
  clerkClient: { users: { getUser: fixture.clerkGetUser } },
}));

const { default: router } = await import("../hns.js");

type MockResponse = {
  statusCode: number;
  body: unknown;
  status: (code: number) => MockResponse;
  json: (value: unknown) => MockResponse;
};

function response(): MockResponse {
  const result: MockResponse = {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(value) {
      this.body = value;
      return this;
    },
  };
  return result;
}

async function invoke(method: "get" | "put", homeId: string, email: string, body?: unknown) {
  const layer = (router as any).stack.find((entry: any) =>
    entry.route?.path === "/hns/office/:homeId" && entry.route.methods[method],
  );
  const handler = layer.route.stack.at(-1).handle as (req: unknown, res: MockResponse) => Promise<void>;
  const res = response();
  await handler({
    params: { homeId },
    body,
    verifiedEmail: email,
  }, res);
  return res;
}

async function invokeAuthenticated(
  method: "get" | "put" | "post" | "delete",
  path: string,
  req: Record<string, any>,
) {
  const layer = (router as any).stack.find((entry: any) =>
    entry.route?.path === path && entry.route.methods[method],
  );
  const res = response();
  for (const routeLayer of layer.route.stack) {
    let advanced = false;
    let continueRoute!: () => void;
    const nextCalled = new Promise<void>((resolve) => { continueRoute = resolve; });
    const result = routeLayer.handle(req, res, () => {
      advanced = true;
      continueRoute();
    });
    if (result && typeof result.then === "function") await result;
    if (!advanced) break;
    await nextCalled;
  }
  return res;
}

const validProfile = {
  targetUsers: 32,
  routerModel: "Office router",
  apModel: "Ceiling AP",
  accessPointCount: 4,
  estimatedClientsPerAp: 18,
  dhcpPoolSize: 120,
  wifiSecurity: "wpa3-personal",
  guestIsolation: "configured",
};

describe("HNS owner-scoped office PLAN profile API", () => {
  beforeEach(() => {
    fixture.profiles.clear();
    fixture.piLinks.clear();
    fixture.receipts.clear();
    fixture.clerkUsers.clear();
    fixture.clerkGetUser.mockClear();
  });

  it("rejects unknown and unowned homes, and returns null for an owner without a profile", async () => {
    const unknown = await invoke("get", "not-a-home", "owner@example.com");
    expect(unknown.statusCode).toBe(404);

    const unowned = await invoke("get", "unowned-home", "owner@example.com");
    expect(unowned.statusCode).toBe(403);

    const notOwner = await invoke("get", "owned-home", "other@example.com");
    expect(notOwner.statusCode).toBe(403);

    const owner = await invoke("get", "owned-home", "OWNER@example.com");
    expect(owner.statusCode).toBe(200);
    expect(owner.body).toEqual({ ok: true, office: null });
  });

  it("validates a complete record, defaults targetUsers, and persists/upserts the plan", async () => {
    const first = await invoke("put", "owned-home", "owner@example.com", {
      ...validProfile,
      targetUsers: undefined,
    });
    expect(first.statusCode).toBe(200);
    expect((first.body as any).office).toEqual({
      homeId: "owned-home",
      ...validProfile,
      targetUsers: 50,
    });

    const readBack = await invoke("get", "owned-home", "owner@example.com");
    expect(readBack.body).toEqual(first.body);

    const updated = await invoke("put", "owned-home", "owner@example.com", {
      ...validProfile,
      targetUsers: 44,
      accessPointCount: null,
      estimatedClientsPerAp: null,
      dhcpPoolSize: null,
      wifiSecurity: "wpa2-enterprise",
      guestIsolation: "not-configured",
    });
    expect((updated.body as any).office).toMatchObject({
      targetUsers: 44,
      accessPointCount: null,
      estimatedClientsPerAp: null,
      dhcpPoolSize: null,
      wifiSecurity: "wpa2-enterprise",
      guestIsolation: "not-configured",
    });
  });

  it("rejects invalid ranges, text lengths, enums, incomplete records, and extra fields", async () => {
    const invalidRecords = [
      { ...validProfile, targetUsers: 0 },
      { ...validProfile, routerModel: "r".repeat(121) },
      { ...validProfile, apModel: 42 },
      { ...validProfile, accessPointCount: 101 },
      { ...validProfile, estimatedClientsPerAp: 0 },
      { ...validProfile, dhcpPoolSize: 10001 },
      { ...validProfile, wifiSecurity: "open" },
      { ...validProfile, guestIsolation: "enabled" },
      { ...validProfile, passphrase: "must-not-be-accepted" },
      { ...validProfile, deviceMac: "00:11:22:33:44:55" },
      { ...validProfile, ownerEmail: "person@example.com" },
      (() => {
        const { apModel: _apModel, ...missingField } = validProfile;
        return missingField;
      })(),
    ];
    for (const input of invalidRecords) {
      const result = await invoke("put", "owned-home", "owner@example.com", input);
      expect(result.statusCode).toBe(400);
    }
  });

  it("does not fabricate device/client observations or claim active protection", async () => {
    await invoke("put", "owned-home", "owner@example.com", {
      ...validProfile,
      estimatedClientsPerAp: 18,
    });
    const result = await invoke("get", "owned-home", "owner@example.com");
    const serialized = JSON.stringify(result.body);
    expect(serialized).toContain('"estimatedClientsPerAp":18');
    expect(serialized).not.toMatch(/observed|live|active|protected|devices|clientCount/i);
  });

  it("links by owner only and reports only fresh accepted signed receipts bound to the same home", async () => {
    const req = (homeId = "owned-home", email = "owner@example.com", body?: unknown) => ({
      params: { homeId }, headers: { authorization: `Bearer platform:${email}` }, body,
    });
    const route = "/hns/office/:homeId/pi";
    expect((await invokeAuthenticated("get", route, req("owned-home", "other@example.com"))).statusCode).toBe(403);
    expect((await invokeAuthenticated("put", route, req("owned-home", "other@example.com", { nodeId: "pi-office" }))).statusCode).toBe(403);
    expect((await invokeAuthenticated("put", route, req("owned-home", "owner@example.com", { nodeId: "192.168.1.1", token: "bad" }))).statusCode).toBe(400);
    const linked = await invokeAuthenticated("put", route, req("owned-home", "owner@example.com", { nodeId: "pi-office" }));
    expect((linked.body as any).pi).toMatchObject({ nodeId: "pi-office", status: "unconfirmed", receiptHash: null });
    const receipt = {
      nodeId: "pi-office", homeId: "other-home", role: "sovereign",
      receivedAt: new Date(), verifiedAt: new Date(), receiptHash: "receipt-1", active: true, accepted: true,
    };
    fixture.receipts.set("pi-office", receipt);
    expect((await invokeAuthenticated("get", route, req())).body).toMatchObject({ pi: { status: "unconfirmed" } });
    receipt.homeId = "owned-home";
    receipt.role = "pentest";
    expect((await invokeAuthenticated("get", route, req())).body).toMatchObject({ pi: { status: "unconfirmed" } });
    receipt.role = "sovereign";
    receipt.accepted = false;
    expect((await invokeAuthenticated("get", route, req())).body).toMatchObject({ pi: { status: "unconfirmed" } });
    receipt.accepted = true;
    receipt.active = false;
    expect((await invokeAuthenticated("get", route, req())).body).toMatchObject({ pi: { status: "unconfirmed" } });
    receipt.active = true;
    expect((await invokeAuthenticated("get", route, req())).body).toMatchObject({ pi: { status: "reporting", receiptHash: "receipt-1" } });
    receipt.receivedAt = new Date(Date.now() - 180_000);
    expect((await invokeAuthenticated("get", route, req())).body).toMatchObject({ pi: { status: "stale" } });
    expect((await invokeAuthenticated("delete", route, req())).body).toEqual({ ok: true, pi: null });
    expect((await invokeAuthenticated("get", route, req())).body).toEqual({ ok: true, pi: null, candidates: ["pi-office"] });
  });

  it("shows only the verified owner's Home IDs and only matching signed Pi candidates", async () => {
    const req = (email?: string) => ({
      headers: email ? { authorization: `Bearer platform:${email}` } : {},
    });
    expect((await invokeAuthenticated("get", "/hns/office-homes", req())).statusCode).toBe(401);
    expect((await invokeAuthenticated("get", "/hns/office-homes", req("owner@example.com"))).body)
      .toEqual({ ok: true, homeIds: ["owned-home"] });
    expect((await invokeAuthenticated("get", "/hns/office-homes", req("other@example.com"))).body)
      .toEqual({ ok: true, homeIds: [] });
    fixture.receipts.set("pi-office", {
      nodeId: "pi-office", homeId: "owned-home", role: "sovereign",
      receivedAt: new Date(), verifiedAt: new Date(), receiptHash: "receipt-1", active: true, accepted: true,
    });
    const ownerReq = { ...req("owner@example.com"), params: { homeId: "owned-home" } };
    expect((await invokeAuthenticated("get", "/hns/office/:homeId/pi", ownerReq)).body)
      .toMatchObject({ candidates: ["pi-office"] });
    expect((await invokeAuthenticated("get", "/hns/office/:homeId/pi", {
      ...req("other@example.com"), params: { homeId: "owned-home" },
    })).statusCode).toBe(403);
  });

  it("binds Clerk deployment ownership and permits the same owner via platform JWT", async () => {
    fixture.clerkUsers.set("clerk-owner", {
      primaryEmailAddressId: "primary",
      emailAddresses: [{
        id: "primary",
        emailAddress: "Owner@Example.com",
        verification: { status: "verified" },
      }],
    });

    const deployed = await invokeAuthenticated("post", "/hns/deploy", {
      clerkAuth: { userId: "clerk-owner" },
      body: { homeId: "clerk-created-home" },
      headers: {},
    });
    expect(deployed.statusCode).toBe(200);
    expect(fixture.deployments.get("clerk-created-home")).toBe("owner@example.com");

    const unclaimedRedeploy = await invokeAuthenticated("post", "/hns/deploy", {
      clerkAuth: { userId: "clerk-owner" },
      body: { homeId: "unowned-home" },
      headers: {},
    });
    expect(unclaimedRedeploy.statusCode).toBe(403);
    expect(fixture.deployments.get("unowned-home")).toBe("");

    const saved = await invokeAuthenticated("put", "/hns/office/:homeId", {
      params: { homeId: "clerk-created-home" },
      headers: { authorization: "Bearer platform:owner@example.com" },
      body: validProfile,
    });
    expect(saved.statusCode).toBe(200);

    const loaded = await invokeAuthenticated("get", "/hns/office/:homeId", {
      params: { homeId: "clerk-created-home" },
      clerkAuth: { userId: "clerk-owner" },
      headers: {},
    });
    expect(loaded.statusCode).toBe(200);
    expect((loaded.body as any).office).toMatchObject({
      homeId: "clerk-created-home",
      routerModel: validProfile.routerModel,
    });

    const platformDeployment = await invokeAuthenticated("post", "/hns/deploy", {
      headers: { authorization: "Bearer platform:platform@example.com" },
      body: { homeId: "platform-created-home" },
    });
    expect(platformDeployment.statusCode).toBe(200);
    expect(fixture.deployments.get("platform-created-home")).toBe("platform@example.com");
  });

  it("rejects anonymous mutation, unverified Clerk primary email, and spoofed email headers", async () => {
    const anonymous = await invokeAuthenticated("put", "/hns/office/:homeId", {
      params: { homeId: "owned-home" },
      headers: { "x-user-email": "owner@example.com" },
      body: validProfile,
    });
    expect(anonymous.statusCode).toBe(401);
    expect(fixture.profiles.has("owned-home")).toBe(false);

    fixture.clerkUsers.set("unverified-owner", {
      primaryEmailAddressId: "primary",
      emailAddresses: [{
        id: "primary",
        emailAddress: "owner@example.com",
        verification: { status: "unverified" },
      }, {
        id: "secondary",
        emailAddress: "owner@example.com",
        verification: { status: "verified" },
      }],
    });
    const unverified = await invokeAuthenticated("post", "/hns/deploy", {
      clerkAuth: { userId: "unverified-owner" },
      headers: { "x-user-email": "owner@example.com" },
      body: { homeId: "must-not-be-created" },
    });
    expect(unverified.statusCode).toBe(401);
    expect(fixture.deployments.has("must-not-be-created")).toBe(false);
  });
});