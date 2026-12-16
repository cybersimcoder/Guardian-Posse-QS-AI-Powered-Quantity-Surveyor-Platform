import test from "node:test";
import assert from "node:assert/strict";
import { readComposerConfiguration, createComposerSessionVerifier, createComposerHandler } from "./composer-runtime.mjs";

const config = { origin: "https://composer.example.test", issuer: "https://auth.example.test" };
const base = () => ({
  VERCEL_ENV: "production", GP_COMPOSER_API_ENABLED: "1",
  GP_COMPOSER_ORIGIN: config.origin, GP_COMPOSER_CLERK_ISSUER: config.issuer,
  GP_COMPOSER_CLERK_PUBLISHABLE_KEY: "pk_live_" + Buffer.from("auth.example.test$").toString("base64"),
  GP_COMPOSER_CLERK_SECRET_KEY: "sk_live_synthetic_fixture_only",
  GP_COMPOSER_DATABASE_URL: "postgresql://fixture:synthetic@db.example.test/composer",
});
test("explicit production configuration selects only canonical authority", () => {
  assert.deepEqual(readComposerConfiguration(base()), config);
});
test("installed Clerk SDK exposes the adapter methods without a provider request", async () => {
  const { createClerkClient } = await import("@clerk/express");
  const env = base();
  const sdk = createClerkClient({ secretKey: env.GP_COMPOSER_CLERK_SECRET_KEY,
    publishableKey: env.GP_COMPOSER_CLERK_PUBLISHABLE_KEY });
  assert.equal(typeof sdk.authenticateRequest, "function");
  assert.equal(typeof sdk.users.getUser, "function");
});
for (const [name, value] of [
  ["GP_COMPOSER_API_ENABLED", undefined], ["GP_COMPOSER_API_ENABLED", "true"],
  ["VERCEL_ENV", "preview"], ["GP_AUTH_MODE", "local"],
  ["GP_LOCAL_OPERATOR_ACCESS", "0"], ["VITE_GP_LOCAL_OPERATOR_ACCESS", "0"],
  ["EPHEMERAL_DATABASE_TESTS", "1"], ["GP_COMPOSER_UNKNOWN", "1"],
  ["GP_COMPOSER_ORIGIN", "http://composer.example.test"],
  ["GP_COMPOSER_ORIGIN", "https://composer.example.test/"],
  ["GP_COMPOSER_ORIGIN", "https://127.0.0.1"],
  ["GP_COMPOSER_CLERK_ISSUER", "https://test.clerk.accounts.dev"],
  ["GP_COMPOSER_CLERK_ISSUER", "https://other.example.test"],
  ["GP_COMPOSER_CLERK_PUBLISHABLE_KEY", "pk_test_fixture"],
  ["GP_COMPOSER_CLERK_SECRET_KEY", "sk_test_fixture"],
  ["GP_COMPOSER_DATABASE_URL", "postgresql://fixture@db.example.test/composer?sslmode=disable"],
  ["GP_COMPOSER_DATABASE_URL", "https://db.example.test/composer"],
  ["GP_COMPOSER_DATABASE_URL", "postgresql://db.example.test/composer"],
  ["GP_COMPOSER_DATABASE_URL", "postgresql://fixture@db.example.test/composer"],
  ["GP_COMPOSER_DATABASE_URL", "postgresql://fixture:synthetic@db.example.test/composer%00"],
]) test(`configuration fails closed: ${name} ${value ?? "unset"}`, () => {
  assert.equal(readComposerConfiguration({ ...base(), [name]: value }), null);
});
const identity = () => ({ issuer: config.issuer, subject: "user_fixture", azp: config.origin,
  expiresAt: Date.now() / 1000 + 60, verifiedEmails: ["fixture@example.test"] });
const request = () => new Request(`${config.origin}/api/white-label-customers/me`, {
  headers: { authorization: "Bearer fixture.session.token" },
});
test("disabled handler never loads SDK/driver or inspects request", async () => {
  let loads = 0;
  const handler = createComposerHandler({ environment: () => ({}), load: () => { loads++; } });
  assert.equal((await handler(null)).status, 503);
  assert.equal(loads, 0);
});
test("concurrent requests share one lazy load; rotation fails before provider access", async () => {
  const env = base();
  let loads = 0;
  const handler = createComposerHandler({ environment: () => env, load: async () => {
    loads++;
    return { verifySession: async () => identity(),
      repository: { ready: async () => true, list: async () => [] } };
  } });
  assert.deepEqual((await Promise.all([handler(request()), handler(request())])).map(r => r.status), [200, 200]);
  assert.equal(loads, 1);
  env.GP_COMPOSER_CLERK_SECRET_KEY = "sk_live_rotated_synthetic_fixture";
  assert.equal((await handler(request())).status, 503);
  assert.equal(loads, 1);
});
test("failed initialization is generic and never retried by the instance", async () => {
  let loads = 0;
  const handler = createComposerHandler({ environment: base, load: async () => {
    loads++; throw Error("private-driver-diagnostic");
  } });
  for (let n = 0; n < 2; n++) {
    const r = await handler(request());
    assert.equal(r.status, 503);
    assert.doesNotMatch(await r.text(), /private|sk_live|postgresql/);
  }
  assert.equal(loads, 1);
});
function clerkFixture(change = {}) {
  const auth = { userId: "user_fixture", sessionId: "sess_fixture",
    sessionClaims: { iss: config.issuer, azp: config.origin, exp: Date.now() / 1000 + 60 } };
  const user = { id: "user_fixture", banned: false, locked: false,
    emailAddresses: [{ emailAddress: "verified@example.test", verification: { status: "verified" } },
      { emailAddress: "unverified@example.test", verification: { status: "unverified" } }] };
  let reads = 0;
  return {
    get reads() { return reads; },
    clerk: {
      authenticateRequest: async (req, options) => {
        assert.equal(req.headers.get("cookie"), null);
        assert.equal(req.headers.get("authorization"), "Bearer fixture.session.token");
        assert.deepEqual(options, { authorizedParties: [config.origin], acceptsToken: "session_token" });
        return { isSignedIn: change.signedIn ?? true, toAuth: () => ({ ...auth, ...change.auth }) };
      },
      users: { getUser: async id => { reads++; assert.equal(id, auth.userId); return { ...user, ...change.user }; } },
    },
  };
}
test("Clerk adapter requires session verification and issuer-side verified email; cookies never reach SDK", async () => {
  const f = clerkFixture();
  const req = new Request(request(), { headers: {
    authorization: "Bearer fixture.session.token", cookie: "__session=ignored-fixture",
  } });
  const value = await createComposerSessionVerifier(f.clerk, config)(req);
  assert.deepEqual(value.verifiedEmails, ["verified@example.test"]);
  assert.equal(value.subject, "user_fixture");
  assert.equal(f.reads, 1);
});
for (const patch of [{ signedIn: false }, { auth: { sessionId: null } },
  { auth: { sessionClaims: { iss: "https://other.example.test", azp: config.origin } } },
  { auth: { sessionClaims: { iss: config.issuer, azp: "https://other.example.test" } } },
  { user: { banned: true } }, { user: { locked: true } }, { user: { id: "user_other" } }]) {
  test("Clerk adapter denies invalid session/account state", async () => {
    const f = clerkFixture(patch);
    assert.equal(await createComposerSessionVerifier(f.clerk, config)(request()), null);
  });
}
