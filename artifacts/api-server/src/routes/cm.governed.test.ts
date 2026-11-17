import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string) => email === "admin@example.invalid",
}));

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
  emit: vi.fn(async (input: unknown) => input),
}));
vi.mock("@workspace/db", () => ({
  db: { select: mocks.select },
  // The route's transitive modules only need a pool at module load in this
  // isolated boundary test.
  pool: { query: vi.fn(async () => ({ rows: [] })) },
}));
vi.mock("../middleware/security.js", () => ({
  verifyPlatformToken: () => null,
  localOperatorTokenRequestAllowed: () => false,
  // HTTP harness authentication boundary: production's requireAuth sets these
  // verified server-side fields from a bearer JWT; tests use fixed identities
  // without placing an email in any governance payload.
  requireAuth: (req: any, res: any, next: any) => {
    const identity = req.header("x-test-identity");
    if (!identity) return res.status(401).json({ error: "Authentication required. Please sign in." });
    req.verifiedEmail = identity === "owner" ? "owner@example.invalid" : identity === "admin" ? "admin@example.invalid" : "other@example.invalid";
    req.verifiedIsAdmin = identity === "admin";
    next();
  },
}));
vi.mock("../services/governedTrainingBridge.js", async () => {
  const actual = await vi.importActual<typeof import("../services/governedTrainingBridge.js")>(
    "../services/governedTrainingBridge.js",
  );
  return { ...actual, emitGovernedTrainingEvent: mocks.emit };
});
vi.mock("../lib/cm-attempt.js", () => ({
  beginCmAttempt: async () => true,
  authorizeCmAttempt: vi.fn(),
  replyCmAttempt: async (_req: unknown, res: any, status: number, body: unknown) => res.status(status).json(body),
}));

import { cmGovernanceTestSeam } from "./cm.js";
const { select, emit } = mocks;

function projectOwner(ownerEmail: string | null) {
  const query = {
    limit: async () => [{ ownerEmail }],
    orderBy: async () => [],
  };
  select.mockReturnValue({
    from: () => ({ where: () => query }),
  });
}

function response() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

async function requestCmRoute(
  identity?: "owner" | "admin" | "foreign",
  path = "/projects/41/cm/repositories",
  method = "GET",
  body?: unknown,
) {
  const app = express();
  app.use(express.json());
  const { default: cmRouter } = await import("./cm.js");
  app.use(cmRouter);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server address unavailable");
    return await fetch(`http://127.0.0.1:${address.port}${path}`, {
      method,
      headers: {
        ...(identity ? { "x-test-identity": identity } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

describe("CM governed mutation boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects a cross-tenant actor before a route can mutate and accepts owner/admin", async () => {
    projectOwner("owner@example.invalid");
    const foreign = response();
    await expect(cmGovernanceTestSeam.authorizeCmMutation(
      { verifiedEmail: "other@example.invalid", verifiedIsAdmin: false }, foreign, 41,
    )).resolves.toBeNull();
    expect(foreign.status).toHaveBeenCalledWith(403);
    expect(foreign.json).toHaveBeenCalledWith({ error: "project_access_denied" });

    projectOwner("owner@example.invalid");
    await expect(cmGovernanceTestSeam.authorizeCmMutation(
      { verifiedEmail: "owner@example.invalid", verifiedIsAdmin: false }, response(), 41,
    )).resolves.toBe("owner@example.invalid");
    projectOwner("owner@example.invalid");
    await expect(cmGovernanceTestSeam.authorizeCmMutation(
      { verifiedEmail: "admin@example.invalid", verifiedIsAdmin: true }, response(), 41,
    )).resolves.toBe("admin@example.invalid");
  });

  it("enforces the same scope at HTTP read endpoints: anonymous 401, foreign 403, owner/admin 200", async () => {
    await expect(requestCmRoute()).resolves.toMatchObject({ status: 401 });

    projectOwner("owner@example.invalid");
    await expect(requestCmRoute("foreign")).resolves.toMatchObject({ status: 403 });

    projectOwner("owner@example.invalid");
    await expect(requestCmRoute("owner")).resolves.toMatchObject({ status: 200 });
    projectOwner("owner@example.invalid");
    await expect(requestCmRoute("admin")).resolves.toMatchObject({ status: 200 });
  });

  it("does not create a governed event at HTTP level when validation prevents a durable mutation", async () => {
    projectOwner("owner@example.invalid");
    emit.mockClear();
    await expect(requestCmRoute(
      "owner", "/projects/41/cm/config-items", "POST", {},
    )).resolves.toMatchObject({ status: 400 });
    expect(emit).not.toHaveBeenCalled();
  });

});