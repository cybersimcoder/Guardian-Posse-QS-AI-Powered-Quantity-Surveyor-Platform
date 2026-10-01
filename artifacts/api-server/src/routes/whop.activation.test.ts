import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  release: vi.fn(),
  connect: vi.fn(),
  whopFetch: vi.fn(),
}));

vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => req.clerkAuth ?? {},
  clerkClient: { users: { getUser: vi.fn() } },
}));
vi.mock("@workspace/db", () => ({
  pool: { connect: mocks.connect },
}));
vi.mock("../services/whopClient.js", () => ({
  whopFetch: mocks.whopFetch,
}));
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: () => false,
}));
vi.mock("../services/clerkEmailIdentity.js", () => ({
  resolveClerkEmailIdentity: () => ({ isAdmin: false }),
}));
vi.mock("../middleware/security.js", () => ({
  optionalAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import whopRouter from "./whop.js";

const checkoutConfigId = "ch_server_created_123";
const companyId = process.env.WHOP_COMPANY_ID ?? "biz_zZRPw0dOeSuWYS";
const talentScoutPlanId = process.env.WHOP_PLAN_TALENT_SCOUT ?? "plan_LYNghcysjSh9S";
const talentScoutProductId = process.env.WHOP_PRODUCT_TALENT_SCOUT ?? "prod_cSTbjkYxnNAou";

function checkoutRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: checkoutConfigId,
    company_id: companyId,
    metadata: { user_key: "user_alice", product_key: "talent-scout" },
    plan: { id: talentScoutPlanId },
    ...overrides,
  };
}

function paidPayment(overrides: Record<string, unknown> = {}) {
  return {
    id: "pay_paid_123",
    status: "paid",
    checkout_configuration_id: checkoutConfigId,
    plan: { id: talentScoutPlanId },
    product: { id: talentScoutProductId },
    auto_refunded: false,
    refunded_at: null,
    refunded_amount: null,
    ...overrides,
  };
}

async function sendRequest(
  path: string,
  options: {
    userId?: string;
    clerkAuth?: Record<string, unknown>;
    verifiedClerkUserId?: string;
    verifiedEmail?: string;
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
  } = {}
) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    if (options.clerkAuth) (req as any).clerkAuth = options.clerkAuth;
    else if (options.userId) (req as any).clerkAuth = { userId: options.userId };
    if (options.verifiedClerkUserId) {
      (req as any).verifiedClerkUserId = options.verifiedClerkUserId;
    }
    if (options.verifiedEmail) (req as any).verifiedEmail = options.verifiedEmail;
    next();
  });
  app.use("/api/whop", whopRouter);
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/whop${path}`;

  try {
    const response = await fetch(url, {
      method: options.method ?? "POST",
      headers: {
        "Content-Type": "application/json",
        Connection: "close",
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close(error => error ? reject(error) : resolve())
    );
  }
}

describe("Whop payment activation", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("writes canonical owner/product metadata when creating a checkout config", async () => {
    mocks.whopFetch.mockResolvedValueOnce({
      id: checkoutConfigId,
      purchase_url: "https://whop.com/checkout/test",
    });

    const response = await sendRequest("/checkout", {
      userId: "user_alice",
      body: { planId: talentScoutPlanId, productKey: "talent-scout" },
    });

    expect(response.status).toBe(200);
    expect(mocks.whopFetch).toHaveBeenCalledWith(
      "/api/v1/checkout_configurations",
      "POST",
      expect.objectContaining({
        plan_id: talentScoutPlanId,
        metadata: { user_key: "user_alice", product_key: "talent-scout" },
      })
    );
  });

  it("uses the canonical Clerk subject ahead of custom claims, email, and caller fields", async () => {
    mocks.whopFetch.mockResolvedValueOnce({
      id: checkoutConfigId,
      purchase_url: "https://whop.com/checkout/test",
    });

    const response = await sendRequest("/checkout", {
      clerkAuth: {
        userId: "user_canonical",
        sessionClaims: { userId: "user_custom_claim", email: "claims@example.com" },
      },
      verifiedEmail: "attacker@example.com",
      body: {
        planId: talentScoutPlanId,
        productKey: "talent-scout",
        userKey: "user_body",
        email: "body@example.com",
      },
    });

    expect(response.status).toBe(200);
    expect(mocks.whopFetch).toHaveBeenCalledWith(
      "/api/v1/checkout_configurations",
      "POST",
      expect.objectContaining({
        metadata: { user_key: "user_canonical", product_key: "talent-scout" },
      })
    );
  });

  it("uses the server-verified Clerk JWT subject when there is no Clerk cookie context", async () => {
    mocks.whopFetch.mockResolvedValueOnce({
      id: checkoutConfigId,
      purchase_url: "https://whop.com/checkout/test",
    });

    const response = await sendRequest("/checkout", {
      verifiedClerkUserId: "user_verified_jwt",
      verifiedEmail: "untrusted-or-legacy@example.com",
      body: { planId: talentScoutPlanId, productKey: "talent-scout" },
    });

    expect(response.status).toBe(200);
    expect(mocks.whopFetch).toHaveBeenCalledWith(
      "/api/v1/checkout_configurations",
      "POST",
      expect.objectContaining({
        metadata: { user_key: "user_verified_jwt", product_key: "talent-scout" },
      })
    );
  });

  it("retains the session-claims fallback when the canonical Clerk subject is unavailable", async () => {
    mocks.whopFetch.mockResolvedValueOnce({
      id: checkoutConfigId,
      purchase_url: "https://whop.com/checkout/test",
    });

    const response = await sendRequest("/checkout", {
      clerkAuth: { sessionClaims: { userId: "user_claim_fallback" } },
      body: { planId: talentScoutPlanId, productKey: "talent-scout" },
    });

    expect(response.status).toBe(200);
    expect(mocks.whopFetch).toHaveBeenCalledWith(
      "/api/v1/checkout_configurations",
      "POST",
      expect.objectContaining({
        metadata: { user_key: "user_claim_fallback", product_key: "talent-scout" },
      })
    );
  });

  it("preserves a fully bound legacy checkout without accepting another owner's payment", async () => {
    mocks.whopFetch
      .mockResolvedValueOnce(checkoutRecord({
        metadata: { userKey: "user_alice", productKey: "talent-scout" },
      }))
      .mockResolvedValueOnce({ data: [paidPayment()] });
    mocks.connect.mockResolvedValue({ query: mocks.query, release: mocks.release });

    const response = await sendRequest("/activate", {
      userId: "user_alice",
      body: { checkoutConfigId, productKey: "talent-scout" },
    });

    expect(response.status).toBe(200);
    expect(mocks.connect).toHaveBeenCalledOnce();
  });

  it("grants only when the signed-in user's server-created checkout has a paid configured plan/product", async () => {
    mocks.whopFetch
      .mockResolvedValueOnce(checkoutRecord())
      .mockResolvedValueOnce({ data: [paidPayment()] });
    mocks.connect.mockResolvedValue({ query: mocks.query, release: mocks.release });

    const response = await sendRequest("/activate", {
      userId: "user_alice",
      body: { checkoutConfigId, productKey: "talent-scout" },
    });

    expect(response).toEqual({ status: 200, body: { success: true, productKey: "talent-scout" } });
    expect(mocks.whopFetch).toHaveBeenNthCalledWith(
      1,
      `/api/v1/checkout_configurations/${checkoutConfigId}`,
      "GET"
    );
    expect(mocks.whopFetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining(`checkout_configuration_ids[]=${checkoutConfigId}`),
      "GET"
    );
    expect(mocks.query).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO whop_memberships"),
      ["user_alice", "talent-scout", checkoutConfigId, talentScoutPlanId]
    );
    expect(mocks.release).toHaveBeenCalledOnce();
  });

  it("rejects cross-account replay before looking up payments or writing membership", async () => {
    mocks.whopFetch.mockResolvedValueOnce(checkoutRecord());

    const response = await sendRequest("/activate", {
      userId: "user_bob",
      body: { checkoutConfigId, productKey: "talent-scout" },
    });

    expect(response).toEqual({ status: 403, body: { error: "checkout_not_owned" } });
    expect(mocks.whopFetch).toHaveBeenCalledOnce();
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("rejects a checkout created for a different product", async () => {
    mocks.whopFetch.mockResolvedValueOnce(checkoutRecord());

    const response = await sendRequest("/activate", {
      userId: "user_alice",
      body: { checkoutConfigId, productKey: "legal-ai" },
    });

    expect(response).toEqual({ status: 403, body: { error: "checkout_not_owned" } });
    expect(mocks.whopFetch).toHaveBeenCalledOnce();
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("rejects missing or ambiguous ownership metadata", async () => {
    for (const metadata of [
      { product_key: "talent-scout" },
      { user_key: "user_alice", product_key: "talent-scout", userKey: "user_bob" },
    ]) {
      mocks.whopFetch.mockResolvedValueOnce(checkoutRecord({ metadata }));

      const response = await sendRequest("/activate", {
        userId: "user_alice",
        body: { checkoutConfigId, productKey: "talent-scout" },
      });

      expect(response).toEqual({ status: 403, body: { error: "checkout_not_owned" } });
      expect(mocks.connect).not.toHaveBeenCalled();
    }
    expect(mocks.whopFetch).toHaveBeenCalledTimes(2);
  });

  it("rejects a checkout configured for a different plan", async () => {
    mocks.whopFetch.mockResolvedValueOnce(checkoutRecord({ plan: { id: "plan_wrong" } }));

    const response = await sendRequest("/activate", {
      userId: "user_alice",
      body: { checkoutConfigId, productKey: "talent-scout" },
    });

    expect(response).toEqual({ status: 403, body: { error: "checkout_plan_mismatch" } });
    expect(mocks.whopFetch).toHaveBeenCalledOnce();
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("rejects a missing or unpaid matching payment", async () => {
    for (const payments of [[], [paidPayment({ status: "open" })]]) {
      mocks.whopFetch
        .mockResolvedValueOnce(checkoutRecord())
        .mockResolvedValueOnce({ data: payments });

      const response = await sendRequest("/activate", {
        userId: "user_alice",
        body: { checkoutConfigId, productKey: "talent-scout" },
      });

      expect(response).toEqual({
        status: 402,
        body: { error: "payment_not_found", detail: "No completed payment for this checkout" },
      });
      expect(mocks.connect).not.toHaveBeenCalled();
    }
    expect(mocks.whopFetch).toHaveBeenCalledTimes(4);
  });

  it("rejects paid records for another plan or product and refuses refunded payments", async () => {
    const invalidPayments = [
      paidPayment({ plan: { id: "plan_wrong" } }),
      paidPayment({ product: { id: "prod_wrong" } }),
      paidPayment({ refunded_at: "2025-01-01T00:00:00.000Z" }),
    ];

    for (const payment of invalidPayments) {
      mocks.whopFetch
        .mockResolvedValueOnce(checkoutRecord())
        .mockResolvedValueOnce({ data: [payment] });

      const response = await sendRequest("/activate", {
        userId: "user_alice",
        body: { checkoutConfigId, productKey: "talent-scout" },
      });

      expect(response).toEqual({ status: 403, body: { error: "paid_plan_mismatch" } });
      expect(mocks.connect).not.toHaveBeenCalled();
    }
    expect(mocks.whopFetch).toHaveBeenCalledTimes(6);
  });

  it("does not accept client-supplied email or owner fields in place of authenticated identity", async () => {
    const response = await sendRequest("/activate", {
      body: {
        checkoutConfigId,
        productKey: "talent-scout",
        userKey: "user_alice",
        email: "alice@example.com",
      },
    });

    expect(response).toEqual({ status: 401, body: { error: "auth_required" } });
    expect(mocks.whopFetch).not.toHaveBeenCalled();
    expect(mocks.connect).not.toHaveBeenCalled();
  });

  it("rejects a Whop response that identifies a different checkout or company", async () => {
    for (const overrides of [{ id: "ch_other" }, { company_id: "biz_other" }]) {
      mocks.whopFetch.mockResolvedValueOnce(checkoutRecord(overrides));

      const response = await sendRequest("/activate", {
        userId: "user_alice",
        body: { checkoutConfigId, productKey: "talent-scout" },
      });

      expect(response).toEqual({ status: 403, body: { error: "invalid_checkout" } });
      expect(mocks.connect).not.toHaveBeenCalled();
    }
    expect(mocks.whopFetch).toHaveBeenCalledTimes(2);
  });
});