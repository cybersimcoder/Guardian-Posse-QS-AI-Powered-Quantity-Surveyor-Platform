import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { builtinModules, createRequire } from "node:module";
import { createHash } from "node:crypto";
import { createStaticConfiguration, readPublicationPolicy, shouldPublish } from "./build-static-site.mjs";
import { readServiceMap } from "./build-service.mjs";
import { noLinkedCustomerAncestors } from "./customer-publication.mjs";
import { readReadApiConfiguration } from "../../artifacts/api-server/src/hosted/read-api/runtime.mjs";

export const READ_API_ENTRY = "artifacts/api-server/src/hosted/read-api/vercel-entry.mjs";
export const READ_API_SOURCES = Object.freeze([
  READ_API_ENTRY,
  ...["node-adapter", "app", "repository", "runtime"]
    .map(name => `artifacts/api-server/src/hosted/read-api/${name}.mjs`),
  "artifacts/api-server/src/services/clerkEmailIdentity.ts",
  "scripts/vercel/multi-app-production-env.mjs",
  "scripts/vercel/customer-production-env.mjs",
  "lib/admin-emails/src/index.ts",
]);
export const READ_API_PATHS = Object.freeze([
  "/api/auth/clerk-exchange", "/api/stripe/subscription-status", "/api/projects",
]);
const FUNCTION_CONFIG = Object.freeze({
  runtime: "nodejs22.x", handler: "index.cjs", launcherType: "Nodejs",
  shouldAddHelpers: false, shouldAddSourcemapSupport: false, maxDuration: 10,
});
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const builtins = new Set(builtinModules.flatMap(name => [name, `node:${name}`]));
const literal = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Pure plan: no environment reads, SDK calls, files, children or activation.
 * Only an explicitly configured production build can emit the backend.
 */
export function createReadApiDeploymentPlan(environment) {
  assert.ok(environment.GP_QS_READ_API_DEPLOYMENT_BUILD === "1" &&
    environment.GP_QS_READ_API_VERCEL_TRANSPORT === "vercel-node-raw-v1" &&
    readReadApiConfiguration(environment), "Hosted read deployment configuration refused; values suppressed");
  return {
    productionReady: false,
    config: { version: 3, routes: [
      ...READ_API_PATHS.map(url => ({ src: `^${literal(url)}$`, dest: url })),
      ...createStaticConfiguration().routes,
    ] },
    functionConfig: { ...FUNCTION_CONFIG },
  };
}

export function readApiBundleOptions(root) {
  return {
    absWorkingDir: root, entryPoints: [READ_API_ENTRY], outfile: "index.cjs",
    platform: "node", target: "node22", format: "cjs", bundle: true,
    packages: "bundle", external: ["pg-native"], write: false,
    metafile: true, sourcemap: false, logLevel: "silent",
  };
}

export function inspectReadApiBundle(result, root) {
  assert.ok(result?.outputFiles?.length === 1 && result.metafile?.inputs &&
    result.metafile?.outputs && result.warnings?.length === 0, "Single warning-free function required");
  const output = result.outputFiles[0];
  assert.ok(output.contents instanceof Uint8Array && output.contents.byteLength > 0 &&
    output.contents.byteLength <= 20 * 1024 * 1024, "Bounded function required");
  const sources = Object.keys(result.metafile.inputs).map(name =>
    path.relative(root, path.resolve(root, name)).split(path.sep).join("/"));
  assert.ok(READ_API_SOURCES.every(name => sources.includes(name)) &&
    sources.every(name => READ_API_SOURCES.includes(name) ||
      (name.startsWith("node_modules/") && !name.split("/").includes("..") &&
        !/\.(?:node|map|sql)$/.test(name))), "Unapproved function dependency graph");
  const outputs = Object.entries(result.metafile.outputs);
  assert.equal(outputs.length, 1);
  const [filename, metadata] = outputs[0];
  assert.ok(path.resolve(root, filename) === path.resolve(root, "index.cjs") &&
    path.resolve(output.path) === path.resolve(root, filename) &&
    typeof metadata.entryPoint === "string" &&
    path.resolve(root, metadata.entryPoint) === path.resolve(root, READ_API_ENTRY),
  "Fixed function entry/output required");
  assert.deepEqual(metadata.exports, []);
  for (const imported of metadata.imports ?? []) {
    assert.ok(imported.external === true &&
      (builtins.has(imported.path) || imported.path === "pg-native"), "Unbundled dependency refused");
  }
  return Buffer.from(output.contents);
}

export async function bundleReadApi(root) {
  // Resolve the frozen API workspace's graph; never install or bundle legacy app.
  const require = createRequire(path.join(root, "artifacts/api-server/package.json"));
  const { build } = require("esbuild");
  return inspectReadApiBundle(await build(readApiBundleOptions(root)), root);
}

function ordinary(filename, maximum) {
  noLinkedCustomerAncestors(filename);
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const before = fs.fstatSync(fd);
    assert.ok(before.isFile() && before.nlink === 1 && before.size <= maximum,
      "Bounded ordinary artifact required");
    const bytes = Buffer.alloc(before.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset, null);
      assert.ok(count > 0, "Artifact shortened");
      offset += count;
    }
    assert.equal(fs.readSync(fd, Buffer.alloc(1), 0, 1, null), 0);
    const after = fs.fstatSync(fd);
    assert.ok(after.size === before.size && after.mtimeMs === before.mtimeMs &&
      after.ctimeMs === before.ctimeMs, "Artifact changed");
    return bytes;
  } finally { fs.closeSync(fd); }
}

function staticRecords(root) {
  const policy = readPublicationPolicy(), map = readServiceMap();
  const directory = path.join(root, policy.outputContainer);
  assert.ok(!fs.existsSync(path.join(directory, "INCOMPLETE")), "Incomplete static build refused");
  ordinary(path.join(directory, "ASSEMBLED"), 1024);
  const inventory = JSON.parse(ordinary(path.join(directory, policy.inventoryFile), 16 * 1024 * 1024));
  assert.ok(inventory.schema === "gp.vercel.static-output-inventory.v1" &&
    inventory.qualification === "ASSEMBLED_FILES_ONLY_NOT_HTTP_AUTHENTICATION_OR_DEPLOYMENT_ACCEPTANCE" &&
    inventory.productionReady === false && Array.isArray(inventory.files) &&
    inventory.files.length > 0 && inventory.files.length <= 20000, "Static inventory required");
  const seen = new Set(), entries = new Set();
  let total = 0;
  const records = inventory.files.map(row => {
    const service = map.services.find(item => item.name === row.service);
    assert.ok(service && typeof row.path === "string" &&
      row.path.startsWith(service.prefix.slice(1)), "Static owner mismatch");
    const relative = row.path.slice(service.prefix.length - 1);
    assert.ok(shouldPublish(relative, service.name, policy) &&
      !seen.has(row.path.toLowerCase()) &&
      Number.isSafeInteger(row.bytes) && row.bytes > 0 && row.bytes <= 32 * 1024 * 1024 &&
      (total += row.bytes) <= 512 * 1024 * 1024, "Static path/size refused");
    seen.add(row.path.toLowerCase());
    if (relative === "index.html") entries.add(service.name);
    const bytes = ordinary(path.join(directory, policy.publicDirectory, row.path), row.bytes);
    assert.ok(bytes.length === row.bytes && hash(bytes) === row.sha256, "Static identity mismatch");
    return { path: `static/${row.path}`, bytes };
  });
  assert.equal(entries.size, map.services.length, "Every frontend entry required");
  return records;
}

/** Called only after a fresh static build. config.json is written LAST, so a
 * failed bundle/copy is not a complete Build Output API tree. No cleanup/retry.
 * Environment values are never serialized. No provider or database is contacted.
 */
export async function packageReadApiDeployment(environment, { root, bundle = bundleReadApi } = {}) {
  assert.equal(process.versions.node.split(".")[0], "22");
  assert.ok(typeof root === "string" && path.isAbsolute(root), "Explicit checkout required");
  const plan = createReadApiDeploymentPlan({ ...environment });
  const output = path.join(root, ".vercel/output");
  noLinkedCustomerAncestors(output);
  assert.ok(!fs.existsSync(output), "Fresh absent Vercel output required");
  const records = staticRecords(root);
  const code = await bundle(root);
  assert.ok(Buffer.isBuffer(code) && code.length > 0 && code.length <= 20 * 1024 * 1024,
    "Bounded function package required");
  for (const url of READ_API_PATHS) {
    records.push(
      { path: `functions${url}.func/index.cjs`, bytes: code },
      { path: `functions${url}.func/.vc-config.json`, bytes: Buffer.from(JSON.stringify(plan.functionConfig)) },
    );
  }
  fs.mkdirSync(output, { recursive: true, mode: 0o700 });
  for (const record of records) {
    const target = path.join(output, record.path);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    noLinkedCustomerAncestors(target);
    fs.writeFileSync(target, record.bytes, { flag: "wx", mode: 0o600 });
    assert.equal(hash(ordinary(target, record.bytes.length)), hash(record.bytes), "Output copy mismatch");
  }
  const config = Buffer.from(JSON.stringify(plan.config, null, 2) + "\n");
  fs.writeFileSync(path.join(output, "config.json"), config, { flag: "wx", mode: 0o600 });
  return {
    status: "BUILD_OUTPUT_ONLY_NOT_HOSTED_AUTHENTICATION_ACCEPTANCE", productionReady: false,
    files: [...records, { path: "config.json", bytes: config }]
      .map(row => ({ path: row.path, bytes: row.bytes.length, sha256: hash(row.bytes) })),
  };
}
