import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { selectMultiAppProductionEnvironment } from "./multi-app-production-env.mjs";
import { createBuildPlan, readServiceMap, runBuildPlan } from "./build-service.mjs";

const key = `pk_live_${Buffer.from("auth.production.example$").toString("base64")}`;
const prefix = "GP_QS_MULTI_APP_PRODUCTION_";
const fixture = {
  VERCEL: "1", VERCEL_ENV: "production",
  [prefix + "HOSTED_ACCOUNT"]: "1",
  [prefix + "CLERK_PUBLISHABLE_KEY"]: key,
  [prefix + "CLERK_ISSUER"]: "https://auth.production.example",
  [prefix + "ORIGIN"]: "https://production.example",
  GP_CUSTOMER_CLERK_SECRET_KEY: "synthetic-backend-not-used",
  GP_CUSTOMER_DATABASE_URL: "synthetic-backend-not-used",
};

test("default-off selection preserves legacy settings and does not mutate its caller", () => {
  const original = { VITE_GP_AUTH_MODE: "local", UNRELATED: "retained" };
  const before = { ...original };
  assert.deepEqual(selectMultiAppProductionEnvironment(original), { env: before });
  assert.deepEqual(original, before);
  assert.deepEqual(selectMultiAppProductionEnvironment({
    [prefix + "HOSTED_ACCOUNT"]: "0",
  }), { env: {} });
});
test("full-interface production selection is distinct from customer-workspace activation", () => {
  const before = { ...fixture };
  const selected = selectMultiAppProductionEnvironment(fixture);
  assert.deepEqual(fixture, before);
  assert.equal(selected.frontend.VITE_GP_AUTH_MODE, "clerk");
  assert.equal(selected.frontend.VITE_GP_CLERK_TRANSPORT, "direct");
  assert.equal(selected.frontend.VITE_GP_MULTI_APP_PRODUCTION_AUTH, "1");
  assert.equal(selected.frontend.VITE_GP_MULTI_APP_ORIGIN, fixture[prefix + "ORIGIN"]);
  assert.equal(selected.frontend.VITE_GP_MULTI_APP_CLERK_ISSUER, fixture[prefix + "CLERK_ISSUER"]);
  assert.equal(selected.frontend.VITE_CLERK_PUBLISHABLE_KEY, key);
  assert.ok(Object.isFrozen(selected.frontend));
  assert.ok(!Object.keys(selected.frontend).some(name => name.startsWith("VITE_GP_CUSTOMER_")));
  assert.ok(!Object.keys(selected.env).some(name =>
    name.startsWith(prefix) || name.startsWith("GP_QS_PRODUCTION_") || name.startsWith("GP_CUSTOMER_")));
});
for (const service of readServiceMap().services) {
  test(`${service.name}: scoped production identity reaches only the QS frontend-build mock`, () => {
    const original = { ...fixture, UNRELATED: "retained" }, before = { ...original }, calls = [];
    runBuildPlan(createBuildPlan(service.name), (_command, _args, options) => {
      calls.push(options.env); return { status: 0 };
    }, original);
    assert.equal(calls.length, 5);
    for (const [step, env] of calls.entries()) {
      const selected = service.name === "guardian-qs" && step === 4;
      assert.equal(env.UNRELATED, "retained");
      assert.ok(!Object.keys(env).some(name =>
        name.startsWith(prefix) || name.startsWith("GP_QS_PRODUCTION_") || name.startsWith("GP_CUSTOMER_")));
      assert.equal(env.VITE_CLERK_PUBLISHABLE_KEY, selected ? key : undefined);
      assert.equal(env.VITE_GP_MULTI_APP_PRODUCTION_AUTH, selected ? "1" : undefined);
      assert.equal(env.VITE_GP_MULTI_APP_ORIGIN, selected ? fixture[prefix + "ORIGIN"] : undefined);
      assert.equal(env.VITE_GP_MULTI_APP_CLERK_ISSUER, selected ? fixture[prefix + "CLERK_ISSUER"] : undefined);
      assert.equal(env.VITE_GP_CUSTOMER_WORKSPACE, undefined);
      assert.equal(env.VITE_GP_CUSTOMER_ORIGIN, undefined);
      if (!selected) assert.ok(!Object.values(env).includes(key));
    }
    assert.deepEqual(original, before);
  });
}
for (const [name, value] of [
  ["VERCEL", undefined], ["VERCEL", "0"], ["VERCEL_ENV", "preview"], ["VERCEL_ENV", undefined],
  [prefix + "HOSTED_ACCOUNT", "true"], [prefix + "HOSTED_ACCOUNT", undefined],
  [prefix + "HOSTED_ACCOUNT", "0"], [prefix + "CLERK_PUBLISHABLE_KEY", undefined],
  [prefix + "CLERK_PUBLISHABLE_KEY", "pk_test_synthetic"],
  [prefix + "CLERK_PUBLISHABLE_KEY", "pk_live_A"],
  [prefix + "CLERK_ISSUER", "https://different.example"],
  [prefix + "CLERK_ISSUER", "https://auth.production.example/path"],
  [prefix + "CLERK_ISSUER", "https://auth.production.example?value=1"],
  [prefix + "ORIGIN", "http://production.example"],
  [prefix + "ORIGIN", "https://production.example/path"],
  [prefix + "ORIGIN", "https://user:password@production.example"],
  [prefix + "ORIGIN", "https://production.example:444"],
  [prefix + "ORIGIN", "https://production..example"],
  [prefix + "ORIGIN", "https://production.localhost"],
  [prefix + "UNKNOWN", "synthetic-unapproved"],
  ["GP_QS_PRODUCTION_HOSTED_ACCOUNT", "1"], ["GP_QS_PRODUCTION_HOSTED_ACCOUNT", "0"],
  ["GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY", "synthetic-conflict"],
  ["GP_QS_PREVIEW_HOSTED_ACCOUNT", "1"], ["GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY", "synthetic-conflict"],
  ["GP_AUTH_MODE", "local"], ["GP_LOCAL_OPERATOR_ACCESS", "loopback"],
  ["VITE_GP_LOCAL_OPERATOR_ACCESS", "disabled"], ["VITE_GP_AUTH_MODE", "clerk"],
  ["VITE_GP_CLERK_TRANSPORT", "direct"], ["VITE_CLERK_PROXY_URL", ""],
  ["VITE_CLERK_PUBLISHABLE_KEY", "synthetic-existing"],
  ["VITE_GP_CUSTOMER_WORKSPACE", "1"], ["VITE_GP_CUSTOMER_ORIGIN", "https://production.example"],
  ["VITE_GP_MULTI_APP_PRODUCTION_AUTH", "1"], ["VITE_GP_MULTI_APP_ORIGIN", "https://production.example"],
]) {
  test(`configuration conflict ${name} is refused before any mocked child launches`, () => {
    let calls = 0;
    const original = { ...fixture, [name]: value }, before = { ...original };
    assert.throws(() => runBuildPlan(createBuildPlan("guardian-qs"), () => {
      calls++; return { status: 0 };
    }, original), { message: "Multi-app production sign-in configuration refused" });
    assert.equal(calls, 0);
    assert.deepEqual(original, before);
  });
}
test("development Clerk issuer/key pairing is refused even with a production-shaped prefix", () => {
  const host = "synthetic-instance.clerk.accounts.dev";
  assert.throws(() => selectMultiAppProductionEnvironment({
    ...fixture, [prefix + "CLERK_ISSUER"]: `https://${host}`,
    [prefix + "CLERK_PUBLISHABLE_KEY"]: `pk_live_${Buffer.from(host + "$").toString("base64")}`,
  }), { message: "Multi-app production sign-in configuration refused" });
});
test("disabled mode refuses orphaned frontend or unknown scoped metadata", () => {
  for (const original of [
    { [prefix + "CLERK_ISSUER"]: "https://auth.production.example" },
    { [prefix + "UNKNOWN"]: "synthetic" },
    { VITE_GP_MULTI_APP_ORIGIN: "https://production.example" },
    { VITE_GP_MULTI_APP_PRODUCTION_AUTH: "1" },
  ]) assert.throws(() => selectMultiAppProductionEnvironment(original));
});
test("the source selector imports only the pure existing selector; no runtime/providers", () => {
  const source = fs.readFileSync(new URL("./multi-app-production-env.mjs", import.meta.url), "utf8");
  assert.deepEqual([...source.matchAll(/^import .+ from "([^"]+)";$/gm)].map(match => match[1]),
    ["./customer-production-env.mjs"]);
  assert.doesNotMatch(source, /process\.env|spawnSync|createRequire|@clerk|from ["']pg["']/);
});
test("active route/profile files remain static and customer API is not activated by this selector", () => {
  const configuration = JSON.parse(fs.readFileSync(new URL("../../vercel.json", import.meta.url)));
  const profile = JSON.parse(fs.readFileSync(new URL("./deployment-profile.json", import.meta.url)));
  assert.equal(profile.profile, "multi-app-static-v1");
  assert.equal(profile.productionReady, false);
  assert.equal(configuration.routes[0].status, 503);
  assert.ok(new RegExp(configuration.routes[0].src).test("/api/customer/projects"));
});
