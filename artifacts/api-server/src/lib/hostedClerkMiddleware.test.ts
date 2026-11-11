import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import type { RequestHandler } from "express";

const sdk = vi.hoisted(() => ({ clerkMiddleware: vi.fn(), getAuth: vi.fn() }));
vi.mock("@clerk/express", () => sdk);
import { createHostedClerkMiddleware } from "./hostedClerkMiddleware.js";

const origins = ["https://governor.example.test"];
beforeEach(() => {
  sdk.clerkMiddleware.mockReset();
  sdk.getAuth.mockReset();
  vi.stubEnv("GP_AUTH_MODE", "clerk");
  vi.stubEnv("CLERK_SECRET_KEY", "");
  vi.stubEnv("CLERK_PUBLISHABLE_KEY", "");
});
afterEach(() => {
  try {
    expect(sdk.getAuth).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});

describe("hosted Clerk middleware boundary (mocked SDK only)", () => {
  for (const mode of ["local", " local "]) {
    it.each(["", "synthetic-retained-configuration"])(
      `rejects explicit ${JSON.stringify(mode)} mode before SDK construction with key %s`,
      key => {
        vi.stubEnv("GP_AUTH_MODE", mode);
        vi.stubEnv("CLERK_SECRET_KEY", key);
        expect(() => createHostedClerkMiddleware(origins))
          .toThrow("hosted_governor_offline_identity_mode");
        expect(sdk.clerkMiddleware).not.toHaveBeenCalled();
      },
    );
  }

  it("returns the SDK decorator unchanged with an exact defensive origin copy", () => {
    const decorate: RequestHandler = (_req, _res, next) => next();
    sdk.clerkMiddleware.mockReturnValue(decorate);
    const input = [...origins];
    expect(createHostedClerkMiddleware(input)).toBe(decorate);
    expect(sdk.clerkMiddleware).toHaveBeenCalledExactlyOnceWith({ authorizedParties: origins });
    const options = sdk.clerkMiddleware.mock.calls[0]![0];
    expect(options.authorizedParties).not.toBe(input);
    input.push("https://not-approved.example.test");
    expect(options.authorizedParties).toEqual(origins);
  });

  it("does not infer local authority from absent keys or suppress SDK errors", () => {
    vi.stubEnv("GP_AUTH_MODE", "");
    sdk.clerkMiddleware.mockImplementation(() => { throw new Error("synthetic hosted configuration error"); });
    expect(() => createHostedClerkMiddleware(origins)).toThrow("synthetic hosted configuration error");
    expect(sdk.clerkMiddleware).toHaveBeenCalledExactlyOnceWith({ authorizedParties: origins });
  });
});
