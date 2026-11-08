import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { selectCustomerProductionEnvironment } from "./customer-production-env.mjs";
import { readServiceMap, createBuildPlan, runBuildPlan } from "./build-service.mjs";

const key = `pk_live_${Buffer.from("auth.customer.example$").toString("base64")}`;
const fixture = {
  VERCEL_ENV: "production", GP_QS_PRODUCTION_HOSTED_ACCOUNT: "1",
  GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY: key,
  GP_QS_PRODUCTION_CLERK_ISSUER: "https://auth.customer.example",
  GP_QS_PRODUCTION_ORIGIN: "https://customer.example",
  GP_CUSTOMER_DATABASE_URL: "synthetic-backend-not-for-frontend",
  GP_CUSTOMER_CLERK_SECRET_KEY: "synthetic-backend-secret-not-used",
};
test("default-off production selection preserves unrelated configuration without mutation", () => {
  const original = { SOME_SETTING: "kept" };
  assert.deepEqual(selectCustomerProductionEnvironment(original), { env: original });
  assert.deepEqual(original, { SOME_SETTING: "kept" });
});
for (const service of readServiceMap().services) {
  test(`${service.name}: production input reaches QS frontend only; no backend inputs reach children`, () => {
    const before = { ...fixture };
    const calls = [];
    runBuildPlan(createBuildPlan(service.name), (_command, _args, options) => {
      calls.push(options.env); return { status: 0 };
    }, fixture);
    assert.equal(calls.length, 5);
    for (let step = 0; step < calls.length; step++) {
      assert.ok(!Object.keys(calls[step]).some(name =>
        name.startsWith("GP_QS_PRODUCTION_") || name.startsWith("GP_CUSTOMER_")));
      const selected = service.name === "guardian-qs" && step === 4;
      assert.equal(calls[step].VITE_CLERK_PUBLISHABLE_KEY, selected ? key : undefined);
      assert.equal(calls[step].VITE_GP_CUSTOMER_WORKSPACE, selected ? "1" : undefined);
      assert.equal(calls[step].VITE_GP_CUSTOMER_ORIGIN, selected ? fixture.GP_QS_PRODUCTION_ORIGIN : undefined);
      if (selected) {
        assert.equal(calls[step].VITE_GP_AUTH_MODE, "clerk");
        assert.equal(calls[step].VITE_GP_CLERK_TRANSPORT, "direct");
      }
    }
    assert.deepEqual(fixture, before);
  });
}
for (const [name, value] of [
  ["VERCEL_ENV", "preview"], ["GP_QS_PRODUCTION_HOSTED_ACCOUNT", "true"],
  ["GP_QS_PRODUCTION_HOSTED_ACCOUNT", "0"], ["GP_QS_PRODUCTION_HOSTED_ACCOUNT", undefined],
  ["GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY", undefined],
  ["GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY", "pk_test_fixture"],
  ["GP_QS_PRODUCTION_CLERK_ISSUER", "https://different.example"],
  ["GP_QS_PRODUCTION_ORIGIN", "http://customer.example"],
  ["GP_QS_PRODUCTION_ORIGIN", "https://customer.example/path"],
  ["GP_QS_PREVIEW_HOSTED_ACCOUNT", "1"],
  ["GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY", "synthetic-conflict"],
  ["VITE_GP_AUTH_MODE", "local"], ["VITE_GP_CLERK_TRANSPORT", "managed"],
  ["VITE_CLERK_PUBLISHABLE_KEY", "synthetic-conflict"], ["VITE_CLERK_PROXY_URL", ""],
  ["VITE_GP_CUSTOMER_WORKSPACE", "1"], ["VITE_GP_CUSTOMER_ORIGIN", "https://customer.example"],
]) {
  test(`production rejects ${name} conflict before any child launch`, () => {
    let calls = 0;
    const original = { ...fixture, [name]: value };
    assert.throws(() => runBuildPlan(createBuildPlan("guardian-qs"), () => {
      calls++; return { status: 0 };
    }, original), error => error.message === "Scoped production account configuration refused");
    assert.equal(calls, 0);
  });
}
test("backend inputs are removed even when frontend production profile is disabled", () => {
  assert.deepEqual(selectCustomerProductionEnvironment({
    GP_CUSTOMER_DATABASE_URL: "synthetic-only", GP_CUSTOMER_CLERK_SECRET_KEY: "synthetic-only",
  }), { env: {} });
});
test("customer production frontend never installs demo or analytics startup", () => {
  const main = readFileSync(new URL("../../artifacts/guardian-qs/src/main.tsx", import.meta.url), "utf8");
  assert.match(main, /if \(\(import\.meta\.env\.VITE_GP_CUSTOMER_WORKSPACE === undefined \|\|/);
  assert.match(main, /VITE_GP_CUSTOMER_WORKSPACE === "0"\) &&/);
  assert.match(main, /VITE_GP_MULTI_APP_PRODUCTION_AUTH === "0"\)\) \{\s*installDemoFetchInterceptor\(\);\s*initPostHog\(\);/);
});
test("customer mode has a separate provider boundary and is default-off", () => {
  const app = readFileSync(new URL("../../artifacts/guardian-qs/src/App.tsx", import.meta.url), "utf8");
  assert.match(app, /customerMode !== undefined && customerMode !== "0"/);
  assert.match(app, /return <CustomerReleaseApp/);
  const page = readFileSync(new URL("../../artifacts/guardian-qs/src/pages/CustomerWorkspace.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(page, /localStorage\s*\.|<AuthProvider|<ClerkGate|api\/stripe|<OfflineApp/);
  assert.match(page, /No local account fallback/);
  // Fixture assertions describe source wiring, not browser or provider acceptance.
});
