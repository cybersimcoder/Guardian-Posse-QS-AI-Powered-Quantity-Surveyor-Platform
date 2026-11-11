import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { resolveMultiAppProductionConfig } from "./multi-app-production-config.ts";

const key = `pk_live_${Buffer.from("auth.production.example$").toString("base64")}`;
const origin = "https://production.example";
const fixture = {
  PROD: true, DEV: false, VITE_GP_MULTI_APP_PRODUCTION_AUTH: "1",
  VITE_GP_MULTI_APP_ORIGIN: origin,
  VITE_GP_MULTI_APP_CLERK_ISSUER: "https://auth.production.example",
  VITE_GP_AUTH_MODE: "clerk", VITE_GP_CLERK_TRANSPORT: "direct", VITE_CLERK_PUBLISHABLE_KEY: key,
};
test("canonical full-interface production fixture passes without reading SDKs or mutating inputs", () => {
  const before = { ...fixture };
  assert.deepEqual(resolveMultiAppProductionConfig(fixture, origin), { enabled: true, error: null });
  assert.deepEqual(fixture, before);
});
test("default-off browser check preserves local and existing customer modes", () => {
  for (const input of [{}, { VITE_GP_AUTH_MODE: "local" }, { VITE_GP_CUSTOMER_WORKSPACE: "1" },
    { VITE_GP_MULTI_APP_PRODUCTION_AUTH: "0" }]) {
    assert.deepEqual(resolveMultiAppProductionConfig(input, "http://localhost:5190"),
      { enabled: false, error: null });
  }
});
for (const [name, value] of [
  ["PROD", false], ["PROD", undefined], ["DEV", true], ["DEV", undefined],
  ["VITE_GP_MULTI_APP_PRODUCTION_AUTH", "true"],
  ["VITE_GP_MULTI_APP_PRODUCTION_AUTH", undefined], ["VITE_GP_MULTI_APP_PRODUCTION_AUTH", "0"],
  ["VITE_GP_MULTI_APP_ORIGIN", undefined], ["VITE_GP_MULTI_APP_ORIGIN", "http://production.example"],
  ["VITE_GP_MULTI_APP_ORIGIN", origin + "/path"], ["VITE_GP_MULTI_APP_ORIGIN", origin + "?value=1"],
  ["VITE_GP_MULTI_APP_ORIGIN", "https://production..example"],
  ["VITE_GP_MULTI_APP_ORIGIN", "https://user:password@production.example"],
  ["VITE_GP_MULTI_APP_ORIGIN", "https://production.example:444"],
  ["VITE_GP_MULTI_APP_CLERK_ISSUER", undefined],
  ["VITE_GP_MULTI_APP_CLERK_ISSUER", "https://different.example"],
  ["VITE_GP_MULTI_APP_CLERK_ISSUER", "https://auth.production.example/path"],
  ["VITE_GP_AUTH_MODE", "local"], ["VITE_GP_AUTH_MODE", undefined],
  ["VITE_GP_CLERK_TRANSPORT", "managed"], ["VITE_GP_CLERK_TRANSPORT", undefined],
  ["VITE_GP_LOCAL_OPERATOR_ACCESS", "loopback"], ["VITE_GP_LOCAL_OPERATOR_ACCESS", "disabled"],
  ["VITE_CLERK_PROXY_URL", ""], ["VITE_CLERK_PROXY_URL", "/api/__clerk"],
  ["VITE_GP_CUSTOMER_WORKSPACE", "1"], ["VITE_GP_CUSTOMER_WORKSPACE", "0"],
  ["VITE_GP_CUSTOMER_ORIGIN", origin],
  ["VITE_CLERK_PUBLISHABLE_KEY", undefined], ["VITE_CLERK_PUBLISHABLE_KEY", "pk_test_synthetic"],
  ["VITE_CLERK_PUBLISHABLE_KEY", "pk_live_A"],
  ["VITE_CLERK_PUBLISHABLE_KEY", `pk_live_${Buffer.from("auth.other.example$").toString("base64")}`],
]) {
  test(`browser production configuration refuses ${name} without exposing the input`, () => {
    const input = { ...fixture, [name]: value }, before = { ...input };
    assert.deepEqual(resolveMultiAppProductionConfig(input, origin), {
      enabled: true, error: "Production sign-in configuration is unavailable.",
    });
    assert.deepEqual(input, before);
  });
}
for (const currentOrigin of [
  "https://different.example", "https://preview.vercel.app", "http://localhost:5190",
]) {
  test(`foreign current origin ${currentOrigin} fails before provider rendering`, () => {
    assert.ok(resolveMultiAppProductionConfig(fixture, currentOrigin).error);
  });
}
test("browser rejects a development issuer even when its encoded key uses a live-shaped prefix", () => {
  const host = "fixture-instance.clerk.accounts.dev";
  assert.ok(resolveMultiAppProductionConfig({
    ...fixture, VITE_GP_MULTI_APP_CLERK_ISSUER: `https://${host}`,
    VITE_CLERK_PUBLISHABLE_KEY: `pk_live_${Buffer.from(host + "$").toString("base64")}`,
  }, origin).error);
});
for (const host of ["127.0.0.1", "auth.localhost", "auth..example"]) {
  test(`browser rejects non-production issuer hostname ${host} even with a matching encoded fixture`, () => {
    assert.ok(resolveMultiAppProductionConfig({
      ...fixture, VITE_GP_MULTI_APP_CLERK_ISSUER: `https://${host}`,
      VITE_CLERK_PUBLISHABLE_KEY: `pk_live_${Buffer.from(host + "$").toString("base64")}`,
    }, origin).error);
  });
}
test("source wires the check before managed derivation and retains the existing account/provider boundaries", () => {
  const app = fs.readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  assert.match(app, /resolveMultiAppProductionConfig\(import\.meta\.env, window\.location\.origin\)/);
  assert.match(app, /const hostedClerk = multiAppProduction\.error \? \{[\s\S]+?\} : resolveHostedClerkConfig/);
  assert.match(app, /const authenticationError = hubAuth\.error \|\| hostedClerk\.error/);
  assert.match(app, /normalized === "\/account\/email"[\s\S]+?<HostedEmailAccount/);
  assert.match(app, /return <CustomerReleaseApp/);
  assert.match(app, /<LocalOperatorGate/);
  assert.match(app, /<ClerkProviderWithRoutes/);
});
test("real-production selector cannot start canned demo fetch or analytics through the main entry", () => {
  const main = fs.readFileSync(new URL("../main.tsx", import.meta.url), "utf8");
  assert.match(main, /VITE_GP_CUSTOMER_WORKSPACE === "0"\) &&/);
  assert.match(main, /VITE_GP_MULTI_APP_PRODUCTION_AUTH === "0"\)\) \{\s*installDemoFetchInterceptor\(\);\s*initPostHog\(\);/);
});
