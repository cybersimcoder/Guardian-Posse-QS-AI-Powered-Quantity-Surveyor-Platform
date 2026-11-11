import { beforeEach, describe, expect, it, vi } from "vitest";
const fixtures = vi.hoisted(() => ({
  subject: null as string | null,
  getUser: vi.fn(), mint: vi.fn(), resolve: vi.fn(),
}));
vi.mock("@clerk/express", () => ({ clerkClient: { users: { getUser: fixtures.getUser } } }));
vi.mock("../lib/cloudSession.js", () => ({ getCloudSession: () => ({ userId: fixtures.subject }) }));
vi.mock("../middleware/security.js", () => ({ generateClerkExchangeToken: fixtures.mint }));
vi.mock("../services/clerkEmailIdentity.js", () => ({ resolveClerkEmailIdentity: fixtures.resolve }));
import { clerkExchange } from "./clerk-exchange.js";

async function invoke() {
  const res = {
    code: 200, body: undefined as any, headers: {} as Record<string, string>,
    status(code: number) { this.code = code; return this; },
    json(body: unknown) { this.body = body; return this; },
    setHeader(name: string, value: string) { this.headers[name] = value; },
  };
  const req = {
    body: { userId: "user_clientSpoof", email: "spoof@example.test", isAdmin: true },
    headers: { "x-user-email": "spoof@example.test" }, log: { warn: vi.fn() },
  };
  await clerkExchange(req as any, res as any, vi.fn());
  return { res, req };
}
beforeEach(() => {
  vi.resetAllMocks();
  fixtures.subject = null;
  fixtures.getUser.mockResolvedValue({});
  fixtures.resolve.mockReturnValue({ email: "verified@example.test", isAdmin: false });
  fixtures.mint.mockReturnValue("synthetic-token-fixture");
});
describe("extracted Clerk exchange parity; provider and token mint mocked", () => {
  it("rejects header/body identity without a verified Clerk subject", async () => {
    const { res } = await invoke();
    expect(res.code).toBe(401);
    expect(fixtures.getUser).not.toHaveBeenCalled();
    expect(fixtures.mint).not.toHaveBeenCalled();
  });
  it("passes only the verified subject to lookup and the existing identity resolver to minting", async () => {
    fixtures.subject = "user_verifiedFixture";
    const { res } = await invoke();
    expect(res.code).toBe(200);
    expect(fixtures.getUser).toHaveBeenCalledWith("user_verifiedFixture");
    expect(fixtures.mint).toHaveBeenCalledWith("verified@example.test", false, "user_verifiedFixture");
    expect(res.body.email).toBe("verified@example.test");
    expect(res.body.isAdmin).toBe(false);
  });
  it("preserves the resolver's administrator result rather than the body claim", async () => {
    fixtures.subject = "user_verifiedFixture";
    fixtures.resolve.mockReturnValue({ email: "verified@example.test", isAdmin: true });
    expect((await invoke()).res.body.isAdmin).toBe(true);
  });
  it("does not mint when no verified email is resolved", async () => {
    fixtures.subject = "user_verifiedFixture";
    fixtures.resolve.mockReturnValue({ email: null, isAdmin: false });
    expect((await invoke()).res.code).toBe(403);
    expect(fixtures.mint).not.toHaveBeenCalled();
  });
  it.each([
    [404, 401, "clerk_verification_failed"], [429, 429, "clerk_identity_rate_limited"],
    [401, 503, "clerk_identity_unavailable"], [403, 503, "clerk_identity_unavailable"],
    [500, 503, "clerk_identity_unavailable"], [undefined, 503, "clerk_identity_unavailable"],
  ])("preserves provider status mapping without fallback identity", async (upstream, expected, code) => {
    fixtures.subject = "user_verifiedFixture";
    fixtures.getUser.mockRejectedValue({ status: upstream, message: "fixture detail withheld" });
    const { res } = await invoke();
    expect(res.code).toBe(expected);
    expect(res.body.error).toBe(code);
    expect(fixtures.mint).not.toHaveBeenCalled();
    if (expected === 429) expect(res.headers["Retry-After"]).toBe("60");
    else expect(res.headers["Retry-After"]).toBeUndefined();
  });
});
