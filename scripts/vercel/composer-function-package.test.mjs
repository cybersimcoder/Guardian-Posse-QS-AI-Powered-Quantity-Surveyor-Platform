import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { createServer, request as httpRequest } from "node:http";
import { fileURLToPath } from "node:url";
import { createComposerDeploymentPlan, bundleComposerFunction, inspectComposerFunctionBundle,
  COMPOSER_FUNCTION_SOURCES, COMPOSER_FUNCTION_ENTRY } from "./composer-function-package.mjs";
import { createStaticConfiguration } from "./build-static-site.mjs";
import { readDeploymentProfiles } from "./deployment-profile.mjs";
import { syntheticEnvironment } from "../../artifacts/api-server/src/composer/composer-test-fixture.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const environment = () => ({ ...syntheticEnvironment(), GP_QS_COMPOSER_DEPLOYMENT_BUILD: "1" });
test("source plan is default off and leaves active profile/static API denials untouched", () => {
  assert.throws(() => createComposerDeploymentPlan(syntheticEnvironment()));
  const before = fs.readFileSync(path.join(root, "vercel.json"));
  const env = environment(), copy = { ...env };
  const plan = createComposerDeploymentPlan(env);
  assert.deepEqual(env, copy);
  assert.deepEqual(plan.config.routes.slice(4), createStaticConfiguration().routes);
  assert.equal(plan.productionReady, false);
  assert.equal(plan.functionConfig.shouldAddHelpers, false);
  assert.equal(plan.functionConfig.runtime, "nodejs22.x");
  assert.equal(readDeploymentProfiles(root).profile, "multi-app-static-v1");
  assert.deepEqual(fs.readFileSync(path.join(root, "vercel.json")), before);
  assert.ok(!fs.existsSync(path.join(root, plan.output)));
});
test("only exact Composer paths/methods route to the function in the source plan", () => {
  const routes = createComposerDeploymentPlan(environment()).config.routes;
  const resolve = (url, method) => routes.find(r => r.src && new RegExp(r.src).test(url) &&
    (!r.methods || r.methods.includes(method)));
  for (const [url, method] of [
    ["/me", "GET"], ["/ready", "GET"], ["/self-service", "POST"],
    ["/synthetic/workspace", "GET"], ["/synthetic/workspace", "PATCH"], ["/synthetic/launch", "POST"],
  ]) assert.equal(resolve("/api/white-label-customers" + url, method).dest, "/api/composer");
  for (const url of ["/api/admin", "/api/customer/projects", "/api/white-label-customers/a/users",
    "/api/white-label-customers/me/workspace", "/api/white-label-customers/%6de",
    "/api/white-label-customers/x/../me", "/sovereign-wl-composer/api/white-label-customers/me"]) {
    assert.equal(resolve(url, "GET").status, 503);
  }
  assert.equal(resolve("/api/white-label-customers/me", "POST").status, 503);
});
function bundle() {
  return { outputFiles: [{ path: path.join(root, "index.cjs"), contents: Buffer.from("synthetic") }],
    metafile: { inputs: Object.fromEntries(COMPOSER_FUNCTION_SOURCES.map(k => [k, {}])),
      outputs: { "index.cjs": { entryPoint: COMPOSER_FUNCTION_ENTRY, exports: [], imports: [
        { external: true, path: "node:http" }, { external: true, path: "pg-native" },
      ] } } } };
}
for (const mutate of [
  r => { r.metafile.inputs["artifacts/api-server/src/index.ts"] = {}; },
  r => { r.metafile.inputs["node_modules/../../secret"] = {}; },
  r => { r.metafile.inputs["node_modules/synthetic/addon.node"] = {}; },
  r => { delete r.metafile.inputs[COMPOSER_FUNCTION_ENTRY]; },
  r => { r.metafile.outputs["index.cjs"].imports.push({ external: true, path: "pg" }); },
  r => { r.metafile.outputs["index.cjs"].entryPoint = "other.mjs"; },
  r => { r.metafile.outputs["index.cjs"].exports.push("listen"); },
]) test("bundle graph refuses unexpected source/dependency/output", () => {
  const r = bundle(); mutate(r); assert.throws(() => inspectComposerFunctionBundle(r, root));
});
test("real pinned dependency bundle loads cold and warm disabled without provider/DB work", async () => {
  const bytes = await bundleComposerFunction(root);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "composer-bundle-test-"));
  try {
    const file = path.join(dir, "index.cjs"); fs.writeFileSync(file, bytes);
    const require = createRequire(import.meta.url);
    const module = require(file);
    assert.equal(typeof module.default, "function");
    // An explicitly empty environment avoids inheriting any host credentials.
    const handler = module.createComposerVercelHandler({ environment: () => ({}) });
    for (let i = 0; i < 2; i++) {
      const res = { statusCode: 0, setHeader() {}, end(x) { this.bytes = String(x); } };
      await handler(new Proxy({}, { get() { throw Error("must remain dormant"); } }), res);
      assert.equal(res.statusCode, 503); assert.match(res.bytes, /composer_ingress_disabled/);
    }
    let loads = 0;
    const enabled = module.createComposerVercelHandler({ environment: syntheticEnvironment, load: async () => {
      loads++;
      return { verifySession: async () => ({
        issuer: "https://auth.composer.example", azp: "https://composer.example",
        subject: "user_synthetic", expiresAt: Date.now() / 1000 + 60, verifiedEmails: ["test@example.invalid"],
      }), repository: { ready: async () => true, list: async () => [] } };
    } });
    const server = createServer(enabled);
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      for (let i = 0; i < 2; i++) {
        const result = await new Promise((resolve, reject) => {
          const req = httpRequest({ host: "127.0.0.1", port: server.address().port,
            path: "/api/white-label-customers/me", headers: { host: "composer.example",
              "x-forwarded-proto": "https", "x-forwarded-host": "composer.example",
              authorization: "Bearer synthetic.session.token" } }, res => {
            const chunks = []; res.on("data", x => chunks.push(x));
            res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks)) }));
          }); req.on("error", reject); req.end();
        });
        assert.equal(result.status, 200);
        assert.deepEqual(result.body, { memberships: [], canProvision: false });
      }
      assert.equal(loads, 1);
    } finally { await new Promise(resolve => server.close(resolve)); }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
