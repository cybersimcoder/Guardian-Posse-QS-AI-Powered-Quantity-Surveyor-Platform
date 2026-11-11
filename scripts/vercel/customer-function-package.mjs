import assert from "node:assert/strict";
import path from "node:path";
import { builtinModules } from "node:module";
import { readCustomerVercelConfiguration } from "../../artifacts/api-server/src/customer/customer-vercel.mjs";
import { createCustomerProfileConfiguration } from "./deployment-profile.mjs";

export const CUSTOMER_FUNCTION_ENTRY = "artifacts/api-server/src/customer/customer-vercel.mjs";
export const CUSTOMER_FUNCTION_SOURCES = Object.freeze([
  CUSTOMER_FUNCTION_ENTRY,
  ...["customer-app", "customer-repository", "customer-runtime", "customer-ingress"]
    .map(name => `artifacts/api-server/src/customer/${name}.mjs`),
  "scripts/vercel/customer-production-env.mjs",
]);
const builtins = new Set(builtinModules.flatMap(name => [name, `node:${name}`]));
export const CUSTOMER_FUNCTION_CONFIG = Object.freeze({
  runtime: "nodejs22.x", handler: "index.cjs", launcherType: "Nodejs",
  shouldAddHelpers: false, shouldAddSourcemapSupport: false, maxDuration: 10,
});
export const CUSTOMER_DEPLOYMENT_OUTPUT = "dist/customer-vercel-output";

/** Pure source plan. Never changes vercel.json or emits .vercel/output.
 * Function routing still requires real Vercel acceptance, not regex mocks.
 */
export function createCustomerDeploymentPlan(environment) {
  assert.ok(environment.GP_CUSTOMER_DEPLOYMENT_BUILD === "1",
    "customer deployment packaging is default-off");
  assert.ok(environment.GP_QS_CUSTOMER_RELEASE_BUILD === "1",
    "dedicated customer frontend build must be explicitly selected");
  assert.ok(readCustomerVercelConfiguration(environment),
    "customer frontend/API/platform configuration refused; values suppressed");
  const staticProfile = createCustomerProfileConfiguration();
  return {
    output: CUSTOMER_DEPLOYMENT_OUTPUT, productionReady: false,
    config: {
      version: 3,
      routes: [
        // Preserve the incoming URL. The function independently rejects unknown
        // paths, methods, queries, body/framing and canonical-authority conflicts.
        { src: "^/api/customer(?:/.*)?$", dest: "/api/customer" },
        ...staticProfile.routes,
      ],
    },
    functionConfig: { ...CUSTOMER_FUNCTION_CONFIG },
  };
}

/** Fixed entry and bundled customer dependency graph; no broad API server,
 * workspace libraries, external packages, environment defines, maps or assets.
 * pg-native is optional upstream; it remains absent (not a runtime dependency).
 * The pg JS driver is selected by the existing runtime, not pg.native.
 */
export function customerBundleOptions(root) {
  return {
    absWorkingDir: root, entryPoints: [CUSTOMER_FUNCTION_ENTRY],
    outfile: "index.cjs", bundle: true, write: false, metafile: true,
    platform: "node", target: "node22", format: "cjs", sourcemap: false,
    packages: "bundle", external: ["pg-native"], logLevel: "silent",
  };
}
export function inspectCustomerFunctionBundle(result, root) {
  assert.ok(result && result.outputFiles?.length === 1 && result.metafile?.inputs &&
    result.metafile?.outputs, "single bundled function and dependency metadata required");
  const output = result.outputFiles[0];
  assert.equal(path.basename(output.path), "index.cjs");
  assert.ok(output.contents instanceof Uint8Array && output.contents.byteLength > 0 &&
    output.contents.byteLength <= 20 * 1024 * 1024, "bounded function bundle required");
  const sources = Object.keys(result.metafile.inputs).map(name =>
    path.relative(root, path.resolve(root, name)).split(path.sep).join("/"));
  assert.ok(CUSTOMER_FUNCTION_SOURCES.every(name => sources.includes(name)),
    "customer source closure incomplete");
  assert.ok(sources.every(name => CUSTOMER_FUNCTION_SOURCES.includes(name) ||
    (name.startsWith("node_modules/") && !name.split("/").includes("..") &&
      !/\.(?:node|map|sql)$/.test(name))), "unapproved function source graph");
  const outputs = Object.entries(result.metafile.outputs);
  assert.equal(outputs.length, 1);
  const [outputName, metadata] = outputs[0];
  assert.equal(path.resolve(root, outputName), path.resolve(output.path),
    "function output and metadata identity mismatch");
  assert.ok(typeof metadata.entryPoint === "string" &&
    path.resolve(root, metadata.entryPoint) === path.resolve(root, CUSTOMER_FUNCTION_ENTRY),
    "fixed customer entry required");
  // esbuild records no statically enumerated exports for CJS output, even
  // when the ESM source has a default export. This is a format check, NOT proof
  // of the runtime module shape. Qualify that separately by loading the bundle
  // with empty configuration and checking its disabled handler response.
  assert.deepEqual(metadata.exports, [], "CommonJS output metadata required");
  for (const entry of metadata.imports ?? []) {
    assert.ok(entry.external === true &&
      (builtins.has(entry.path) || entry.path === "pg-native"), "unbundled runtime dependency refused");
  }
  return Buffer.from(output.contents);
}

/** Real bundler is loaded only by a separately approved build, never by import
 * or mocked tests. Resolution uses the existing API workspace's pinned graph.
 */
export async function bundleCustomerFunction(root) {
  const { createRequire } = await import("node:module");
  const require = createRequire(path.join(root, "artifacts/api-server/package.json"));
  const { build } = require("esbuild");
  return inspectCustomerFunctionBundle(await build(customerBundleOptions(root)), root);
}
