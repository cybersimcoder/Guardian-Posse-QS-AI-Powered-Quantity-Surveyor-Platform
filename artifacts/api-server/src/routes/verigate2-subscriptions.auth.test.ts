import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createHash } from "node:crypto";

const state = vi.hoisted(() => ({
  keys: [] as Array<Record<string, unknown>>,
  inserts: [] as unknown[][],
  customerEmails: [] as string[],
  checkoutSessions: [] as Array<Record<string, unknown>>,
  stripeClientCalls: 0,
  productEntitlements: {} as Record<string, { active: boolean; entitled: boolean; plan: string | null; currentPeriodEnd: string | null }>,
  unrelatedSubscriptions: {} as Record<string, { active: boolean }>,
  productEntitlementCalls: [] as Array<{ email: string; productFamily: string }>,
  genericSubscriptionCalls: [] as string[],
}));

vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.includes("INSERT INTO vg2_api_keys")) {
        state.inserts.push(params);
        state.keys.push({
          key_id: params[0],
          key_hash: params[1],
          user_email: params[2],
          tier: params[3],
          label: params[4],
          active: true,
          records_today: 0,
          records_today_reset: "2099-01-01",
        });
        return { rows: [] };
      }
      if (sql.includes("FROM vg2_api_keys WHERE key_hash = $1")) {
        return { rows: state.keys.filter(key => key.key_hash === params[0]) };
      }
      if (sql.includes("SET tier = $2")) {
        const key = state.keys.find(row => row.key_id === params[0] && row.active === true);
        if (!key) return { rows: [] };
        const today = "2099-01-01";
        const count = String(key.records_today_reset) < today ? 0 : Number(key.records_today ?? 0);
        if (params[1] === "evaluate" && count + Number(params[2]) > 500) return { rows: [] };
        key.tier = params[1];
        key.records_today = count + Number(params[2]);
        key.records_today_reset = today;
        return { rows: [{ key_id: key.key_id, user_email: key.user_email, tier: key.tier }] };
      }
      if (sql.includes("SELECT key_id, tier, label")) {
        return {
          rows: state.keys
            .filter(key => key.user_email === params[0])
            .map(({ key_id, tier, label, active }) => ({
              key_id, tier, label, active, records_today: 0, created_at: "2025-01-01", last_used_at: null,
            })),
        };
      }
      if (sql.includes("UPDATE vg2_api_keys SET active = false")) {
        const key = state.keys.find(row =>
          row.key_id === params[0] && row.user_email === params[1] && row.active === true,
        );
        if (key) key.active = false;
        return { rows: key ? [{ key_id: key.key_id }] : [] };
      }
      return { rows: [] };
    }),
  },
}));

vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    const emailByToken: Record<string, string> = {
      "session-account-a": "account-a@example.com",
      "session-account-b": "account-b@example.com",
      "session-admin": "claimed-admin@example.com",
    };
    const email = emailByToken[String(req.headers.authorization ?? "").replace(/^Bearer /, "")];
    if (!email) {
      res.status(401).json({ error: "Authentication required. Please sign in." });
      return;
    }
    req.verifiedEmail = email;
    next();
  },
}));

vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string) => email === "claimed-admin@example.com",
}));

vi.mock("../stripeStorage.js", () => ({
  stripeStorage: {
    getSubscriptionStatus: vi.fn(async (email: string) => {
      state.genericSubscriptionCalls.push(email);
      return state.unrelatedSubscriptions[email] ?? null;
    }),
    getProductEntitlementStatus: vi.fn(async (email: string, productFamily: string) => {
      state.productEntitlementCalls.push({ email, productFamily });
      return state.productEntitlements[email] ?? {
        active: false, entitled: false, plan: null, currentPeriodEnd: null,
      };
    }),
    findCustomerByEmail: vi.fn(async (email: string) => {
      state.customerEmails.push(email);
      return null;
    }),
    getOrCreateUser: vi.fn(async () => ({ stripeCustomerId: null })),
    updateUserStripe: vi.fn(async () => undefined),
  },
}));

vi.mock("../stripeClient.js", () => ({
  getUncachableStripeClient: vi.fn(async () => {
    state.stripeClientCalls += 1;
    return {
      customers: { create: vi.fn(async () => ({ id: "cus_verified_account" })) },
      checkout: {
        sessions: {
          create: vi.fn(async (params: Record<string, unknown>) => {
            state.checkoutSessions.push(params);
            return { url: "https://checkout.example/session" };
          }),
        },
      },
    };
  }),
}));

let server: http.Server;
let base: string;

beforeAll(async () => {
  vi.stubEnv("VERIGATE2_STRIPE_PRODUCT_FAMILY", "test_verigate2_family");
  const express = (await import("express")).default;
  const router = (await import("./verigate2-subscriptions.js")).default;
  const app = express();
  app.use(express.json());
  app.use(router);
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(() => {
  state.keys.length = 0;
  state.inserts.length = 0;
  state.customerEmails.length = 0;
  state.checkoutSessions.length = 0;
  state.stripeClientCalls = 0;
  state.productEntitlementCalls.length = 0;
  state.genericSubscriptionCalls.length = 0;
  for (const email of Object.keys(state.productEntitlements)) delete state.productEntitlements[email];
  for (const email of Object.keys(state.unrelatedSubscriptions)) delete state.unrelatedSubscriptions[email];
});

afterAll(() => {
  server.close();
  vi.unstubAllEnvs();
});

describe("VeriGate² subscription identity enforcement", () => {
  it("rejects anonymous requests to checkout and every key-management operation", async () => {
    const requests: Array<[string, RequestInit?]> = [
      ["/verigate2/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }],
      ["/verigate2/keys", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }],
      ["/verigate2/keys"],
      ["/verigate2/keys/vg2k_test", { method: "DELETE" }],
    ];

    for (const [path, init] of requests) {
      const response = await fetch(`${base}${path}`, init);
      expect(response.status).toBe(401);
    }
    expect(state.inserts).toHaveLength(0);
    expect(state.checkoutSessions).toHaveLength(0);
  });

  it("uses the verified account, not a forged body email, for ownership and tier", async () => {
    const response = await fetch(`${base}/verigate2/keys`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer session-account-a",
      },
      body: JSON.stringify({ email: "claimed-admin@example.com", label: "Account A key" }),
    });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.tier).toBe("evaluate");
    expect(state.inserts[0]?.[2]).toBe("account-a@example.com");
    expect(state.inserts[0]?.[3]).toBe("evaluate");
  });

  it("does not grant Standard for an unrelated active Stripe subscription", async () => {
    state.unrelatedSubscriptions["account-a@example.com"] = { active: true };

    const response = await fetch(`${base}/verigate2/keys`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer session-account-a",
      },
      body: "{}",
    });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.tier).toBe("evaluate");
    expect(state.genericSubscriptionCalls).toHaveLength(0);
    expect(state.productEntitlementCalls).toEqual([{
      email: "account-a@example.com",
      productFamily: "test_verigate2_family",
    }]);
  });

  it("grants Standard when the account has an active VeriGate² product entitlement", async () => {
    state.productEntitlements["account-a@example.com"] = {
      active: true,
      entitled: true,
      plan: "month",
      currentPeriodEnd: "2099-02-01T00:00:00.000Z",
    };

    const response = await fetch(`${base}/verigate2/keys`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer session-account-a",
      },
      body: "{}",
    });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.tier).toBe("standard");
    expect(state.inserts[0]?.[3]).toBe("standard");
    expect(state.productEntitlementCalls[0]?.productFamily).toBe("test_verigate2_family");
  });

  it("keeps Enterprise access limited to a server-verified administrator email", async () => {
    const response = await fetch(`${base}/verigate2/keys`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer session-admin",
      },
      body: JSON.stringify({ email: "account-a@example.com" }),
    });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.tier).toBe("enterprise");
    expect(state.productEntitlementCalls).toHaveLength(0);
  });

  it("fails closed when no trusted VeriGate² product-family metadata is configured", async () => {
    const secret = "vg2s_missing_family_config";
    state.keys.push({
      key_id: "vg2k_missing_family_config",
      key_hash: createHash("sha256").update(secret, "utf8").digest("hex"),
      user_email: "account-a@example.com",
      tier: "standard",
      active: true,
      records_today: 0,
      records_today_reset: "2099-01-01",
    });
    state.productEntitlements["account-a@example.com"] = {
      active: true,
      entitled: true,
      plan: "month",
      currentPeriodEnd: "2099-02-01T00:00:00.000Z",
    };

    vi.stubEnv("VERIGATE2_STRIPE_PRODUCT_FAMILY", "");
    let validated: { tier: string; keyId: string; email: string } | null = null;
    try {
      const module = await import("./verigate2-subscriptions.js");
      validated = await module.validateVg2ApiKey(`Bearer ${secret}`, 1);
    } finally {
      vi.stubEnv("VERIGATE2_STRIPE_PRODUCT_FAMILY", "test_verigate2_family");
    }

    expect(validated).toMatchObject({ tier: "evaluate", keyId: "vg2k_missing_family_config" });
    expect(state.productEntitlementCalls).toHaveLength(0);
  });

  it("downgrades canceled or expired VeriGate² keys before applying the Evaluate quota", async () => {
    const { validateVg2ApiKey } = await import("./verigate2-subscriptions.js");
    const scenarios = [
      { keyId: "vg2k_canceled", secret: "vg2s_canceled", email: "account-a@example.com" },
      { keyId: "vg2k_expired", secret: "vg2s_expired", email: "account-b@example.com" },
    ];

    for (const scenario of scenarios) {
      state.keys.push({
        key_id: scenario.keyId,
        key_hash: createHash("sha256").update(scenario.secret, "utf8").digest("hex"),
        user_email: scenario.email,
        tier: "standard",
        active: true,
        records_today: 0,
        records_today_reset: "2099-01-01",
      });
      state.unrelatedSubscriptions[scenario.email] = { active: true };
      state.productEntitlements[scenario.email] = {
        active: false,
        entitled: false,
        plan: null,
        currentPeriodEnd: "2020-01-01T00:00:00.000Z",
      };

      const validated = await validateVg2ApiKey(`Bearer ${scenario.secret}`, 1);
      expect(validated).toMatchObject({
        tier: "evaluate",
        keyId: scenario.keyId,
        email: scenario.email,
      });
      expect(state.keys.find(key => key.key_id === scenario.keyId)?.tier).toBe("evaluate");
    }
    expect(state.genericSubscriptionCalls).toHaveLength(0);
  });

  it("scopes listing and revocation to the verified account despite forged query emails", async () => {
    state.keys.push({
      key_id: "vg2k_account_a",
      user_email: "account-a@example.com",
      tier: "evaluate",
      label: "A key",
      active: true,
    });
    state.keys.push({
      key_id: "vg2k_account_b",
      user_email: "account-b@example.com",
      tier: "evaluate",
      label: "B key",
      active: true,
    });

    const list = await fetch(`${base}/verigate2/keys?email=account-a%40example.com`, {
      headers: { authorization: "Bearer session-account-b" },
    });
    const listed = await list.json();
    expect(list.status).toBe(200);
    expect(listed.keys.map((key: { key_id: string }) => key.key_id)).toEqual(["vg2k_account_b"]);

    const revoke = await fetch(`${base}/verigate2/keys/vg2k_account_a?email=account-a%40example.com`, {
      method: "DELETE",
      headers: { authorization: "Bearer session-account-b" },
    });
    expect(revoke.status).toBe(404);
    expect(state.keys.find(key => key.key_id === "vg2k_account_a")?.active).toBe(true);

    const ownRevoke = await fetch(`${base}/verigate2/keys/vg2k_account_b`, {
      method: "DELETE",
      headers: { authorization: "Bearer session-account-b" },
    });
    expect(ownRevoke.status).toBe(200);
    expect(state.keys.find(key => key.key_id === "vg2k_account_b")?.active).toBe(false);
  });

  it("returns 503 before contacting Stripe when the product-family marker is unset", async () => {
    vi.stubEnv("VERIGATE2_STRIPE_PRODUCT_FAMILY", "");
    let response: Response | undefined;
    let data: { error: string; message: string } | undefined;
    try {
      response = await fetch(`${base}/verigate2/checkout`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: "Bearer session-account-a",
        },
        body: "{}",
      });
      data = await response.json();
    } finally {
      vi.stubEnv("VERIGATE2_STRIPE_PRODUCT_FAMILY", "test_verigate2_family");
    }

    expect(response?.status).toBe(503);
    expect(data?.error).toBe("verigate2_checkout_unavailable");
    expect(data?.message).toContain("VERIGATE2_STRIPE_PRODUCT_FAMILY");
    expect(data?.message).toContain("No payment session was created");
    expect(state.stripeClientCalls).toBe(0);
    expect(state.customerEmails).toHaveLength(0);
    expect(state.checkoutSessions).toHaveLength(0);
  });

  it("creates checkout for the verified account rather than a forged body email", async () => {
    const response = await fetch(`${base}/verigate2/checkout`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer session-account-a",
      },
      body: JSON.stringify({ email: "claimed-admin@example.com" }),
    });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.url).toBe("https://checkout.example/session");
    expect(state.customerEmails).toEqual(["account-a@example.com"]);
    expect(state.checkoutSessions[0]?.metadata).toEqual({
      type: "vg2_standard",
      email: "account-a@example.com",
    });
    expect(state.checkoutSessions[0]?.line_items).toMatchObject([{
      price_data: {
        product_data: {
          metadata: { product_family: "test_verigate2_family" },
        },
      },
    }]);
    expect(state.checkoutSessions[0]?.customer).toBe("cus_verified_account");
  });
});