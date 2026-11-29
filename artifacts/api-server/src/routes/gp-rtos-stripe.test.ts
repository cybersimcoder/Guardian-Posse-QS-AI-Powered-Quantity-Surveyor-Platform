import express from "express";
import { describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
import { assertReleaseContent } from "../lib/releaseContentGate.js";

vi.mock("../lib/releaseContentGate.js", () => ({ assertReleaseContent: vi.fn() }));

const mocks = vi.hoisted(() => ({
  stripe: {
    prices: { list: vi.fn(), retrieve: vi.fn() },
    customers: { create: vi.fn() },
    checkout: { sessions: { create: vi.fn() } },
    billingPortal: { sessions: { create: vi.fn() } },
  },
  storage: {
    getUser: vi.fn(),
    findCustomerByEmail: vi.fn(),
    getOrCreateUser: vi.fn(),
    updateUserStripe: vi.fn(),
    getProductEntitlementStatus: vi.fn(),
  },
}));

vi.mock("../stripeClient.js", () => ({
  getUncachableStripeClient: vi.fn(async () => mocks.stripe),
}));
vi.mock("../stripeStorage.js", () => ({ stripeStorage: mocks.storage }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    (req as express.Request & { verifiedEmail?: string }).verifiedEmail = "verified@example.com";
    next();
  },
}));

import gpRtosRouter from "./gp-rtos-stripe.js";

const approvedProduct = {
  id: "prod_gp_rtos",
  active: true,
  name: "GP_RTOS Edge",
  description: "Governed edge node",
  metadata: { product_family: "gp_rtos_sovereign_compliance" },
};
const approvedPrice = {
  id: "price_gp_rtos_monthly",
  active: true,
  type: "recurring",
  unit_amount: 99000,
  currency: "usd",
  recurring: { interval: "month", interval_count: 1 },
  product: approvedProduct,
} as any;

function app() {
  const server = express();
  server.use(express.json());
  server.use(gpRtosRouter);
  return server;
}

async function call(
  method: string,
  path: string,
  body?: Record<string, string>,
): Promise<{ status: number; body: any }> {
  const server = app().listen(0, "127.0.0.1");
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const port = (server.address() as AddressInfo).port;
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

describe("GP_RTOS Stripe routes", () => {
  it("blocks developer download when retained release bytes fail inspection", async () => {
    vi.mocked(assertReleaseContent).mockImplementationOnce(() => { throw new Error("blocked"); });
    const response = await call("GET", "/gp-rtos/releases/developer");
    expect(response.status).toBe(503);
    expect(response.body.error).toBe("release_content_review_required");
  });

  it("blocks entitled Edge download when its actual archive fails inspection", async () => {
    mocks.storage.getProductEntitlementStatus.mockResolvedValueOnce({ active: true });
    vi.mocked(assertReleaseContent).mockImplementationOnce(() => { throw new Error("blocked"); });
    const response = await call("GET", "/gp-rtos/releases/edge");
    expect(response.status).toBe(503);
    expect(response.body.error).toBe("release_content_review_required");
  });

  it("lists only active recurring GP_RTOS product-family prices", async () => {
    mocks.stripe.prices.list.mockResolvedValueOnce({
      data: [
        approvedPrice,
        { ...approvedPrice, id: "price_other", product: { ...approvedProduct, metadata: {} } },
        { ...approvedPrice, id: "price_one_time", type: "one_time" },
      ],
    });
    const response = await call("GET", "/stripe/gp-rtos/plans");
    expect(response.status).toBe(200);
    expect(response.body.plans).toHaveLength(1);
    expect(response.body.plans[0].price_id).toBe("price_gp_rtos_monthly");
  });

  it("rejects an arbitrary Stripe price outside the approved family", async () => {
    mocks.stripe.prices.retrieve.mockResolvedValueOnce({
      ...approvedPrice,
      product: { ...approvedProduct, metadata: { product_family: "other" } },
    });
    const response = await call("POST", "/stripe/gp-rtos/checkout", {
      priceId: "price_attacker",
      email: "attacker@example.com",
    });
    expect(response.status).toBe(400);
    expect(response.body.error).toBe("price_not_approved_for_gp_rtos");
    expect(mocks.stripe.customers.create).not.toHaveBeenCalled();
  });

  it("uses verified identity and the GP_RTOS return route", async () => {
    mocks.stripe.prices.retrieve.mockResolvedValueOnce(approvedPrice);
    mocks.storage.getUser.mockResolvedValueOnce(null);
    mocks.storage.findCustomerByEmail.mockResolvedValueOnce(null);
    mocks.stripe.customers.create.mockResolvedValueOnce({ id: "cus_verified" });
    mocks.storage.getOrCreateUser.mockResolvedValueOnce({ email: "verified@example.com" });
    mocks.stripe.checkout.sessions.create.mockResolvedValueOnce({ url: "https://checkout.stripe.test/session" });

    const response = await call("POST", "/stripe/gp-rtos/checkout", {
      priceId: "price_gp_rtos_monthly",
      email: "attacker@example.com",
    });
    expect(response.status).toBe(200);
    expect(mocks.stripe.customers.create).toHaveBeenCalledWith({ email: "verified@example.com" });
    const session = mocks.stripe.checkout.sessions.create.mock.calls[0][0];
    expect(session.success_url).toContain("/guardianposse-grid/gp-rtos?checkout=success");
    expect(session.success_url).not.toContain("attacker@example.com");
    expect(session.metadata).toEqual({ product_family: "gp_rtos_sovereign_compliance" });
  });

  it("fails closed when an inactive account requests the Edge package", async () => {
    mocks.storage.getProductEntitlementStatus.mockResolvedValueOnce({
      active: false,
      plan: null,
    });
    const response = await call("GET", "/gp-rtos/releases/edge");
    expect(response.status).toBe(403);
    expect(response.body.error).toBe("gp_rtos_edge_entitlement_required");
    expect(mocks.storage.getProductEntitlementStatus).toHaveBeenCalledWith(
      "verified@example.com",
      "gp_rtos_sovereign_compliance",
    );
  });
});