import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createCustomerDeploymentPlan, customerBundleOptions, inspectCustomerFunctionBundle,
  CUSTOMER_FUNCTION_SOURCES, CUSTOMER_DEPLOYMENT_OUTPUT } from "./customer-function-package.mjs";
import { buildCustomerDeployment } from "./build-customer-deployment.mjs";
import { CUSTOMER_POLICY } from "./customer-publication.mjs";
import { readDeploymentProfiles, createCustomerProfileConfiguration } from "./deployment-profile.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
function env() {
  const key = `pk_live_${Buffer.from("auth.customer.example$").toString("base64")}`;
  return {
    VERCEL: "1", VERCEL_ENV: "production", GP_CUSTOMER_VERCEL_TRANSPORT: "vercel-node-raw-v1",
    GP_CUSTOMER_DEPLOYMENT_BUILD: "1", GP_QS_CUSTOMER_RELEASE_BUILD: "1",
    GP_QS_PRODUCTION_HOSTED_ACCOUNT: "1", GP_QS_PRODUCTION_ORIGIN: "https://customer.example",
    GP_QS_PRODUCTION_CLERK_ISSUER: "https://auth.customer.example",
    GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY: key, GP_CUSTOMER_API_ENABLED: "1",
    GP_CUSTOMER_CLERK_ISSUER: "https://auth.customer.example",
    GP_CUSTOMER_ORIGINS: '["https://customer.example"]',
    GP_CUSTOMER_CLERK_PUBLISHABLE_KEY: key, GP_CUSTOMER_CLERK_SECRET_KEY: "sk_live_synthetic_unused",
    GP_CUSTOMER_DATABASE_URL: "postgresql://synthetic:synthetic@db.example.invalid/customer",
    GP_CUSTOMER_PRODUCT_FAMILY: "synthetic-qs",
  };
}
function bundle(root = ROOT) {
  return { outputFiles: [{ path: path.join(root, "index.cjs"), contents: Buffer.from("synthetic-package") }],
    metafile: { inputs: Object.fromEntries(CUSTOMER_FUNCTION_SOURCES.map(name => [name, {}])),
      outputs: { "index.cjs": { entryPoint: CUSTOMER_FUNCTION_SOURCES[0],
        exports: [], imports: [{ path: "node:http", external: true }] } } } };
}
test("plan leaves current multi-app selection unchanged and preserves all static/API denials after exact function prefix", () => {
  const before = fs.readFileSync(path.join(ROOT, "vercel.json"));
  const plan = createCustomerDeploymentPlan(env());
  assert.equal(readDeploymentProfiles().profile, "multi-app-static-v1");
  assert.deepEqual(plan.config.routes.slice(1), createCustomerProfileConfiguration().routes);
  const route = new RegExp(plan.config.routes[0].src);
  for (const value of ["/api/customer", "/api/customer/projects", "/api/customer/health"]) assert.ok(route.test(value));
  for (const value of ["/api/customer-other", "/api/governor", "/api-server", "/guardian-crm/api/customer"]) assert.ok(!route.test(value));
  assert.equal(plan.functionConfig.shouldAddHelpers, false);
  assert.equal(plan.functionConfig.runtime, "nodejs22.x");
  assert.equal(plan.productionReady, false);
  assert.ok(!JSON.stringify(plan).includes("sk_live_"));
  assert.deepEqual(fs.readFileSync(path.join(ROOT, "vercel.json")), before);
});
for (const [name, value] of [
  ["GP_CUSTOMER_DEPLOYMENT_BUILD", undefined], ["GP_CUSTOMER_DEPLOYMENT_BUILD", "true"],
  ["GP_QS_CUSTOMER_RELEASE_BUILD", undefined],
  ["GP_CUSTOMER_VERCEL_TRANSPORT", undefined], ["VERCEL_ENV", "preview"],
  ["GP_QS_PRODUCTION_ORIGIN", "https://other.example"],
  ["GP_CUSTOMER_CLERK_ISSUER", "https://other.example"],
]) {
  test(`packaging refuses ${name} mismatch with no builder launch`, async () => {
    let calls = 0;
    await assert.rejects(buildCustomerDeployment({ ...env(), [name]: value }, {
      root: ROOT, frontend: () => { calls++; }, bundle: () => { calls++; },
    }));
    assert.equal(calls, 0);
  });
}
test("bundle options are fixed, no environment defines, only optional absent pg-native external", () => {
  const options = customerBundleOptions(ROOT);
  assert.equal(options.write, false); assert.equal(options.bundle, true);
  assert.equal(options.platform, "node"); assert.equal(options.target, "node22");
  assert.equal(options.packages, "bundle"); assert.equal(options.define, undefined);
  assert.deepEqual(options.external, ["pg-native"]);
  assert.equal(inspectCustomerFunctionBundle(bundle(), ROOT).toString(), "synthetic-package");
});
test("regression: CommonJS exports metadata is empty, not an ESM default-export list", () => {
  const actualCjsShape = bundle();
  assert.deepEqual(actualCjsShape.metafile.outputs["index.cjs"].exports, []);
  assert.ok(inspectCustomerFunctionBundle(actualCjsShape, ROOT).length > 0);
  const wrongFormat = bundle();
  wrongFormat.metafile.outputs["index.cjs"].exports = ["default"];
  assert.throws(() => inspectCustomerFunctionBundle(wrongFormat, ROOT), /CommonJS output metadata/);
});
for (const change of [
  result => { result.outputFiles.push(result.outputFiles[0]); },
  result => { result.metafile.inputs["artifacts/api-server/src/index.ts"] = {}; },
  result => { result.metafile.inputs["lib/db/src/index.ts"] = {}; },
  result => { result.metafile.inputs["../outside.js"] = {}; },
  result => { delete result.metafile.inputs[CUSTOMER_FUNCTION_SOURCES[0]]; },
  result => { result.metafile.outputs["index.cjs"].imports.push({ path: "pg", external: true }); },
  result => { result.metafile.outputs["index.cjs"].exports.push("listen"); },
  result => { result.metafile.outputs["index.cjs"].entryPoint = "artifacts/api-server/src/index.ts"; },
  result => { delete result.metafile.outputs["index.cjs"].entryPoint; },
  result => { result.outputFiles[0].path = path.join(ROOT, "other/index.cjs"); },
  result => { result.metafile.inputs["node_modules/synthetic/native.node"] = {}; },
]) {
  test("bundle closure rejects unsupported source/output/import shape", () => {
    const result = bundle(); change(result);
    assert.throws(() => inspectCustomerFunctionBundle(result, ROOT));
  });
}
async function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "customer-package-mocked-"));
  try { await run(root); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
function syntheticFrontend(root, mutate = () => {}) {
  // Synthetic already-reviewed artifact receipt, not an actual frontend build.
  const site = path.join(root, CUSTOMER_POLICY.outputContainer);
  const bytes = Buffer.from("synthetic document");
  fs.mkdirSync(path.join(site, "public"), { recursive: true });
  fs.writeFileSync(path.join(site, "public/index.html"), bytes);
  const receipt = { status: "COMPLETE_LOCAL_ARTIFACT_NOT_DEPLOYMENT_ACCEPTANCE",
    productionReady: false, files: [{ path: "index.html", bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex") }] };
  mutate(receipt, site);
  fs.writeFileSync(path.join(site, "inventory.json"), JSON.stringify(receipt));
}
test("mocked package keeps function private, receipt outside deployable tree; never emits automatic output", async () => {
  await fixture(async root => {
    const environment = env(), before = { ...environment };
    let frontends = 0, bundles = 0;
    const result = await buildCustomerDeployment(environment, { root,
      frontend: (_env, options) => { frontends++; assert.equal(options.root, root); syntheticFrontend(root); },
      bundle: async () => { bundles++; return Buffer.from("synthetic function"); },
    });
    assert.equal(frontends, 1); assert.equal(bundles, 1);
    assert.deepEqual(environment, before);
    assert.equal(result.status, "PRIVATE_PACKAGE_NOT_DEPLOYMENT_ACCEPTANCE");
    assert.equal(result.files.length, 4);
    const output = path.join(root, CUSTOMER_DEPLOYMENT_OUTPUT);
    assert.ok(fs.existsSync(path.join(output, "output/functions/api/customer.func/index.cjs")));
    assert.ok(!fs.existsSync(path.join(output, "output/static/index.cjs")));
    assert.ok(!fs.existsSync(path.join(output, "output/static/inventory.json")));
    assert.ok(!fs.existsSync(path.join(root, ".vercel")));
    assert.ok(!fs.readFileSync(path.join(output, "qualification.json"), "utf8").includes("sk_live_"));
    await assert.rejects(buildCustomerDeployment(environment, { root, frontend() { throw Error("must not retry"); } }));
  });
});
for (const mutate of [
  receipt => { receipt.files[0].sha256 = "0".repeat(64); },
  receipt => { receipt.files[0].path = "../secret"; },
  receipt => { receipt.files[0].path = "assets/unapproved.sql"; },
  receipt => { receipt.files.push(receipt.files[0]); },
  receipt => { receipt.status = "INCOMPLETE"; },
  (_receipt, site) => { fs.linkSync(path.join(site, "public/index.html"), path.join(site, "linked.html")); },
]) {
  test("invalid synthetic static handoff stops before function bundling and retains incomplete marker", async () => {
    await fixture(async root => {
      let bundles = 0;
      await assert.rejects(buildCustomerDeployment(env(), { root,
        frontend: () => syntheticFrontend(root, mutate), bundle: () => { bundles++; return Buffer.from("unused"); },
      }));
      assert.equal(bundles, 0);
      assert.equal(JSON.parse(fs.readFileSync(path.join(root, CUSTOMER_DEPLOYMENT_OUTPUT, "qualification.json"))).status,
        "INCOMPLETE");
    });
  });
}
test("builder failure is not retried and cannot yield a complete package", async () => {
  await fixture(async root => {
    let calls = 0;
    await assert.rejects(buildCustomerDeployment(env(), { root,
      frontend: () => { calls++; throw Error("synthetic build failure"); },
      bundle: () => { throw Error("not reached"); },
    }));
    assert.equal(calls, 1);
    assert.ok(!fs.existsSync(path.join(root, CUSTOMER_DEPLOYMENT_OUTPUT, "output/config.json")));
  });
});
