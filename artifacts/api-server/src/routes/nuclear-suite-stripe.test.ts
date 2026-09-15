import express from "express";
import { describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";

const mocks = vi.hoisted(() => ({
  stripe: {
    prices: {
      list: vi.fn(),
      retrieve: vi.fn(),
    },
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

import nuclearSuiteRouter from "./nuclear-suite-stripe.js";

const approvedProduct = {
  id: "prod_nuclear",
  active: true,
  name: "Kojie Nuclear Calculator Suite",
  description: "Nuclear calculators",
  metadata: { product_family: "nuclear_calculator_suite" },
};
const approvedPrice = {
  id: "price_monthly",
  active: true,
  type: "recurring",
  unit_amount: 4900,
  currency: "usd",
  recurring: { interval: "month", interval_count: 1 },
  product: approvedProduct,
} as any;

function app() {
  const server = express();
  server.use(express.json());
  server.use(nuclearSuiteRouter);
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

describe("Nuclear Calculator Suite Stripe routes", () => {
  it("only lists active recurring prices from the approved product family", async () => {
    mocks.stripe.prices.list.mockResolvedValueOnce({
      data: [
        approvedPrice,
        { ...approvedPrice, id: "price_other", product: { ...approvedProduct, metadata: {} } },
        { ...approvedPrice, id: "price_one_time", type: "one_time" },
      ],
    });

    const response = await call("GET", "/stripe/nuclear-suite/plans");
    expect(response.status).toBe(200);
    expect(response.body.plans).toHaveLength(1);
    expect(response.body.plans[0].price_id).toBe("price_monthly");
  });

  it("uses verified identity and rejects an unapproved checkout price", async () => {
    mocks.stripe.prices.retrieve.mockResolvedValueOnce({
      ...approvedPrice,
      product: { ...approvedProduct, metadata: { product_family: "other_product" } },
    });

    const response = await call("POST", "/stripe/nuclear-suite/checkout", {
      priceId: "price_attacker",
      email: "attacker@example.com",
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("price_not_approved_for_nuclear_suite");
    expect(mocks.stripe.customers.create).not.toHaveBeenCalled();
    expect(mocks.stripe.prices.retrieve).toHaveBeenCalledWith("price_attacker", { expand: ["product"] });
  });

  it("does not put an email in return URLs or trust a body email", async () => {
    mocks.stripe.prices.retrieve.mockResolvedValueOnce(approvedPrice);
    mocks.storage.getUser.mockResolvedValueOnce(null);
    mocks.storage.findCustomerByEmail.mockResolvedValueOnce(null);
    mocks.stripe.customers.create.mockResolvedValueOnce({ id: "cus_verified" });
    mocks.storage.getOrCreateUser.mockResolvedValueOnce({ email: "verified@example.com" });
    mocks.stripe.checkout.sessions.create.mockResolvedValueOnce({ url: "https://checkout.stripe.test/session" });

    const response = await call("POST", "/stripe/nuclear-suite/checkout", {
      priceId: "price_monthly",
      email: "attacker@example.com",
    });

    expect(response.status).toBe(200);
    expect(mocks.stripe.customers.create).toHaveBeenCalledWith({ email: "verified@example.com" });
    const session = mocks.stripe.checkout.sessions.create.mock.calls[0][0];
    expect(session.success_url).toContain("/kojie-tools/nuclear-suite?checkout=success");
    expect(session.success_url).not.toContain("attacker@example.com");
    expect(session.metadata).toEqual({ product_family: "nuclear_calculator_suite" });
  });
});