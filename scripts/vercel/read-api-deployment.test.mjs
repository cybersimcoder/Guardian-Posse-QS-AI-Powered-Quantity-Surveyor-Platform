import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createStaticConfiguration, readPublicationPolicy } from "./build-static-site.mjs";
import { readServiceMap } from "./build-service.mjs";
import { createReadApiDeploymentPlan, packageReadApiDeployment, readApiBundleOptions,
  inspectReadApiBundle, READ_API_ENTRY, READ_API_SOURCES, READ_API_PATHS } from "./read-api-deployment.mjs";
import { readReadApiConfiguration } from "../../artifacts/api-server/src/hosted/read-api/runtime.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
function environment() {
  return {
    VERCEL: "1", VERCEL_ENV: "production",
    GP_QS_READ_API_DEPLOYMENT_BUILD: "1",
    GP_QS_READ_API_VERCEL_TRANSPORT: "vercel-node-raw-v1",
    GP_QS_MULTI_APP_PRODUCTION_HOSTED_ACCOUNT: "1",
    GP_QS_MULTI_APP_PRODUCTION_ORIGIN: "https://app.example",
    GP_QS_MULTI_APP_PRODUCTION_CLERK_ISSUER: "https://clerk.app.example",
    GP_QS_MULTI_APP_PRODUCTION_CLERK_PUBLISHABLE_KEY:
      `pk_live_${Buffer.from("clerk.app.example$").toString("base64")}`,
    GP_QS_READ_API_ENABLED: "1",
    GP_QS_READ_API_CLERK_SECRET_KEY: "sk_live_fixture_unused",
    GP_QS_READ_API_DATABASE_URL: "postgresql://fixture:unused@db.example.invalid/fixture",
    GP_QS_READ_API_SESSION_SECRET: "synthetic-fixture-only-not-a-credential".repeat(2),
  };
}
test("three exact function routes precede every unchanged static/API/private-file rule", () => {
  const before = fs.readFileSync(path.join(ROOT, "vercel.json"));
  const plan = createReadApiDeploymentPlan(environment());
  assert.deepEqual(plan.config.routes.slice(3), createStaticConfiguration().routes);
  for (const [index, url] of READ_API_PATHS.entries()) {
    assert.deepEqual(plan.config.routes[index], { src: `^${url}$`, dest: url });
  }
  const exact = plan.config.routes.slice(0, 3).map(row => new RegExp(row.src));
  for (const url of ["/api/platform/login", "/api/platform/setup", "/api/governor",
    "/api/auth/clerk-exchange/", "/api/projects/123", "/api/projects-other",
    "/guardian-crm/api/projects", "/api-server/api/projects", "/api/projects%2f",
    "/api/customer/projects", "/API/projects"]) {
    assert.ok(exact.every(route => !route.test(url)), url);
  }
  assert.equal(plan.functionConfig.shouldAddHelpers, false);
  assert.equal(plan.functionConfig.shouldAddSourcemapSupport, false);
  assert.equal(plan.functionConfig.runtime, "nodejs22.x");
  assert.equal(plan.productionReady, false);
  const serialized = JSON.stringify(plan);
  for (const name of ["CLERK_SECRET", "DATABASE_URL", "SESSION_SECRET"]) {
    assert.ok(!serialized.includes(environment()[`GP_QS_READ_API_${name}`]));
  }
  assert.deepEqual(fs.readFileSync(path.join(ROOT, "vercel.json")), before);
});

for (const [key, value] of [
  ["GP_QS_READ_API_DEPLOYMENT_BUILD", undefined], ["GP_QS_READ_API_DEPLOYMENT_BUILD", "true"],
  ["GP_QS_READ_API_VERCEL_TRANSPORT", undefined], ["GP_QS_READ_API_VERCEL_TRANSPORT", "headers"],
  ["GP_QS_READ_API_ENABLED", undefined], ["VERCEL_ENV", "preview"], ["VERCEL", undefined],
  ["GP_QS_MULTI_APP_PRODUCTION_HOSTED_ACCOUNT", "0"],
  ["GP_QS_READ_API_CLERK_SECRET_KEY", "sk_test_fixture_unused"],
  ["GP_QS_READ_API_SESSION_SECRET", "short"], ["GP_QS_READ_API_DATABASE_URL", "postgres://fixture/db?sslmode=disable"],
  ["GP_QS_MULTI_APP_PRODUCTION_ORIGIN", "http://app.example"],
  ["GP_AUTH_MODE", "local"], ["GP_CUSTOMER_API_ENABLED", "1"], ["GP_HOSTED_GOVERNOR_ENABLED", "1"],
]) {
  test(`invalid ${key} stops before bundle or file output`, async () => {
    let calls = 0;
    await assert.rejects(packageReadApiDeployment({ ...environment(), [key]: value }, {
      root: ROOT, bundle: () => { calls++; return Buffer.from("unused"); },
    }));
    assert.equal(calls, 0);
  });
}
test("deployment metadata is known but an arbitrary API input still disables runtime", () => {
  assert.ok(readReadApiConfiguration(environment()));
  assert.equal(readReadApiConfiguration({ ...environment(), GP_QS_READ_API_UNKNOWN: "1" }), null);
});

function result(root = ROOT) {
  return { warnings: [], outputFiles: [{ path: path.join(root, "index.cjs"), contents: Buffer.from("synthetic bundle") }],
    metafile: { inputs: Object.fromEntries(READ_API_SOURCES.map(name => [name, {}])),
      outputs: { "index.cjs": { entryPoint: READ_API_ENTRY, exports: [],
        imports: [{ path: "node:http", external: true }, { path: "pg-native", external: true }] } } } };
}
test("bundle uses fixed isolated graph and no environment defines or source map", () => {
  const options = readApiBundleOptions(ROOT);
  assert.equal(options.define, undefined);
  assert.equal(options.write, false);
  assert.equal(options.sourcemap, false);
  assert.deepEqual(options.external, ["pg-native"]);
  assert.equal(inspectReadApiBundle(result(), ROOT).toString(), "synthetic bundle");
});
for (const mutate of [
  row => { row.warnings = [{ text: "warning" }]; },
  row => { row.outputFiles.push(row.outputFiles[0]); },
  row => { delete row.metafile.inputs[READ_API_ENTRY]; },
  row => { row.metafile.inputs["artifacts/api-server/src/index.ts"] = {}; },
  row => { row.metafile.inputs["artifacts/api-server/src/routes/auth.ts"] = {}; },
  row => { row.metafile.inputs["lib/db/src/index.ts"] = {}; },
  row => { row.metafile.inputs["node_modules/../../escape.js"] = {}; },
  row => { row.metafile.inputs["node_modules/native.node"] = {}; },
  row => { row.metafile.outputs["index.cjs"].entryPoint = "other.mjs"; },
  row => { row.metafile.outputs["index.cjs"].imports.push({ path: "pg", external: true }); },
  row => { row.metafile.outputs["index.cjs"].exports = ["default"]; },
  row => { row.outputFiles[0].path = path.join(ROOT, "other/index.cjs"); },
]) {
  test("unapproved bundle source/output/import is rejected", () => {
    const row = result(); mutate(row);
    assert.throws(() => inspectReadApiBundle(row, ROOT));
  });
}

async function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "read-deploy-fixture-"));
  try { await run(root); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
function staticFixture(root, mutate = () => {}) {
  const directory = path.join(root, "dist/vercel-static");
  const files = readServiceMap().services.map(service => {
    const name = `${service.prefix.slice(1)}index.html`;
    const bytes = Buffer.from(`synthetic ${service.name} document`);
    const filename = path.join(directory, "public", name);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, bytes);
    return { service: service.name, path: name, bytes: bytes.length, sha256: hash(bytes) };
  });
  const inventory = {
    schema: "gp.vercel.static-output-inventory.v1",
    qualification: "ASSEMBLED_FILES_ONLY_NOT_HTTP_AUTHENTICATION_OR_DEPLOYMENT_ACCEPTANCE",
    productionReady: false, files,
  };
  mutate(inventory, directory);
  fs.writeFileSync(path.join(directory, "inventory.json"), JSON.stringify(inventory));
  fs.writeFileSync(path.join(directory, "ASSEMBLED"), "fixture only\n");
}
test("mocked assembly emits eleven active entries, three private functions and config without credentials", async () => {
  await fixture(async root => {
    staticFixture(root);
    const env = environment(), before = { ...env };
    let calls = 0;
    const receipt = await packageReadApiDeployment(env, {
      root, bundle: async () => { calls++; return Buffer.from("synthetic function"); },
    });
    assert.equal(calls, 1);
    assert.deepEqual(env, before);
    assert.equal(receipt.files.length, 18);
    assert.equal(receipt.productionReady, false);
    const output = path.join(root, ".vercel/output");
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(output, "config.json"))),
      createReadApiDeploymentPlan(env).config);
    for (const url of READ_API_PATHS) {
      assert.equal(fs.readFileSync(path.join(output, `functions${url}.func/index.cjs`), "utf8"), "synthetic function");
    }
    assert.ok(!fs.existsSync(path.join(output, "static/inventory.json")));
    assert.ok(!fs.existsSync(path.join(output, "static/functions")));
    await assert.rejects(packageReadApiDeployment(env, {
      root, bundle: () => { throw Error("never retry"); },
    }));
    assert.equal(calls, 1);
  });
});
for (const mutate of [
  row => { row.files[0].sha256 = "0".repeat(64); },
  row => { row.files[0].path = "../escape"; },
  row => { row.files[0].bytes = -1; },
  row => { row.files[0].service = "api-server"; },
  row => { row.files.pop(); },
  row => { row.files.push(row.files[0]); },
  row => { row.productionReady = true; },
  (_row, directory) => { fs.writeFileSync(path.join(directory, "INCOMPLETE"), "fixture"); },
  (_row, directory) => { fs.linkSync(path.join(directory, "public/index.html"), path.join(directory, "linked.html")); },
  (_row, directory) => {
    const file = path.join(directory, "public/index.html");
    fs.renameSync(file, `${file}.target`);
    fs.symlinkSync(`${file}.target`, file);
  },
]) {
  test("invalid static handoff emits no complete function output or bundle", async () => {
    await fixture(async root => {
      staticFixture(root, mutate);
      let calls = 0;
      await assert.rejects(packageReadApiDeployment(environment(), {
        root, bundle: () => { calls++; return Buffer.from("unused"); },
      }));
      assert.equal(calls, 0);
      assert.ok(!fs.existsSync(path.join(root, ".vercel/output/config.json")));
    });
  });
}
test("bundle failure leaves no complete configuration and is never retried", async () => {
  await fixture(async root => {
    staticFixture(root);
    let calls = 0;
    await assert.rejects(packageReadApiDeployment(environment(), {
      root, bundle: () => { calls++; throw Error("synthetic failure"); },
    }));
    assert.equal(calls, 1);
    assert.ok(!fs.existsSync(path.join(root, ".vercel/output/config.json")));
  });
});
test("Vercel entry remains outside automatic discovery and proxy opt-in is explicit", () => {
  const source = fs.readFileSync(path.join(ROOT, READ_API_ENTRY), "utf8");
  assert.match(source, /GP_QS_READ_API_VERCEL_TRANSPORT === "vercel-node-raw-v1"/);
  assert.match(source, /trustVercelProxy: true/);
  assert.ok(!fs.existsSync(path.join(ROOT, "api/auth/clerk-exchange.mjs")));
  assert.equal(readPublicationPolicy().productionReady, false);
});
