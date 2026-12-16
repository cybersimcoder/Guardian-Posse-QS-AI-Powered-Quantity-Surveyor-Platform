import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { builtinModules, createRequire } from "node:module";
import { readComposerVercelConfiguration } from "../../artifacts/api-server/src/composer/composer-vercel.mjs";
import { createStaticConfiguration } from "./build-static-site.mjs";

export const COMPOSER_FUNCTION_ENTRY = "artifacts/api-server/src/composer/composer-vercel.mjs";
export const COMPOSER_FUNCTION_SOURCES = Object.freeze([
  ...["vercel", "ingress", "app", "repository", "runtime"]
    .map(name => `artifacts/api-server/src/composer/composer-${name}.mjs`),
  "scripts/vercel/multi-app-production-env.mjs", "scripts/vercel/customer-production-env.mjs",
]);
export const COMPOSER_FUNCTION_CONFIG = Object.freeze({
  runtime: "nodejs22.x", handler: "index.cjs", launcherType: "Nodejs",
  shouldAddHelpers: false, shouldAddSourcemapSupport: false, maxDuration: 10,
});
const builtins = new Set(builtinModules.flatMap(k => [k, `node:${k}`]));
function dependencyStores(root) {
  // pnpm may resolve workspace dependencies through an existing linked store.
  // Only the installed direct dependencies' actual .pnpm stores are trusted;
  // never accept an arbitrary "../.../node_modules" from bundle metadata.
  const require = createRequire(path.join(root, "artifacts/api-server/package.json"));
  return ["pg", "@clerk/express"].map(name => {
    const entry = fs.realpathSync(require.resolve(name));
    const marker = `${path.sep}node_modules${path.sep}.pnpm${path.sep}`;
    const i = entry.lastIndexOf(marker);
    assert.ok(i >= 0, "installed pnpm dependency store required");
    return entry.slice(0, i + marker.length);
  });
}

/** Pure future Build Output API plan. Does not select a profile, emit output,
 * change active routes, build frontends, read secrets or contact Vercel. */
export function createComposerDeploymentPlan(environment) {
  assert.ok(environment.GP_QS_COMPOSER_DEPLOYMENT_BUILD === "1",
    "Composer deployment packaging is default-off");
  assert.ok(readComposerVercelConfiguration(environment),
    "Composer frontend/backend/platform configuration refused; values suppressed");
  const slug = "(?!(?:me|ready|self-service|api|default|guardian|guardian-posse|launch|workspace)(?:/|$))[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
  return {
    productionReady: false, output: "dist/composer-vercel-output",
    functionConfig: { ...COMPOSER_FUNCTION_CONFIG },
    config: { version: 3, routes: [
      { src: "^/api/white-label-customers/(?:me|ready)$", methods: ["GET"], dest: "/api/composer" },
      { src: "^/api/white-label-customers/self-service$", methods: ["POST"], dest: "/api/composer" },
      { src: `^/api/white-label-customers/${slug}/workspace$`, methods: ["GET", "PATCH"], dest: "/api/composer" },
      { src: `^/api/white-label-customers/${slug}/launch$`, methods: ["POST"], dest: "/api/composer" },
      // All other APIs retain the static 503 denial. No broad Express mount.
      ...createStaticConfiguration().routes,
    ] },
  };
}
export function composerBundleOptions(root) {
  return { absWorkingDir: root, entryPoints: [COMPOSER_FUNCTION_ENTRY],
    outfile: "index.cjs", bundle: true, write: false, metafile: true,
    platform: "node", target: "node22", format: "cjs", sourcemap: false,
    packages: "bundle", external: ["pg-native"], logLevel: "silent" };
}
export function inspectComposerFunctionBundle(result, root) {
  assert.ok(result?.outputFiles?.length === 1 && result.metafile?.inputs &&
    result.metafile?.outputs, "single bundle and dependency metadata required");
  const file = result.outputFiles[0];
  assert.ok(path.basename(file.path) === "index.cjs" &&
    file.contents instanceof Uint8Array && file.contents.length > 0 &&
    file.contents.length <= 20 * 1024 * 1024, "bounded CommonJS bundle required");
  const sources = Object.keys(result.metafile.inputs).map(k =>
    path.relative(root, path.resolve(root, k)).split(path.sep).join("/"));
  const stores = dependencyStores(root);
  const installedDependency = k => {
    if (/\.(?:node|map|sql)$/.test(k)) return false;
    if (k.startsWith("node_modules/") && !k.split("/").includes("..")) return true;
    const absolute = path.resolve(root, k);
    return stores.some(store => absolute.startsWith(store) &&
      !path.relative(store, absolute).split(path.sep).includes(".."));
  };
  assert.ok(COMPOSER_FUNCTION_SOURCES.every(k => sources.includes(k)) &&
    sources.every(k => COMPOSER_FUNCTION_SOURCES.includes(k) ||
      installedDependency(k)), "unapproved Composer dependency closure");
  const entries = Object.entries(result.metafile.outputs);
  assert.equal(entries.length, 1);
  const [name, output] = entries[0];
  assert.equal(path.resolve(root, name), path.resolve(file.path));
  assert.equal(path.resolve(root, output.entryPoint), path.resolve(root, COMPOSER_FUNCTION_ENTRY));
  assert.deepEqual(output.exports, []);
  assert.ok((output.imports ?? []).every(k => k.external === true &&
    (builtins.has(k.path) || k.path === "pg-native")), "unbundled dependency refused");
  return Buffer.from(file.contents);
}
export async function bundleComposerFunction(root) {
  const require = createRequire(path.join(root, "artifacts/api-server/package.json"));
  const { build } = require("esbuild");
  return inspectComposerFunctionBundle(await build(composerBundleOptions(root)), root);
}
