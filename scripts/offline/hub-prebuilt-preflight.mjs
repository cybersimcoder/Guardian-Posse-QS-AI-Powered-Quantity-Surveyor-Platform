import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const HUB_WEB_APPS = [
  "guardian-qs", "forward-plan-engine", "guardianposse-grid", "guardian-crm",
  "verified-legal-ai", "ai-governance-evidence", "kojie-tools", "kojie-talent-scout",
  "sovereign-wl-composer", "lsoa-desktop-agent", "autospec",
];
const excludedState = new Set([".git", ".nucleus", ".guardian-posse", ".guardianposse",
  ".gp-nucleus", ".lsoa", ".spiderclaw", ".cache", ".local", "attached_assets", "uploads", "logs"]);
export const CUSTOMER_RUNTIME_BUILD_TOOLS = Object.freeze(["picomatch", "tinyglobby", "fdir", "vite", "vitest", "esbuild",
  "tsx", "typescript", "eslint", "@workspace/eslint-config", "@typescript-eslint/parser",
  "@typescript-eslint/typescript-estree"]);
const buildTools = new Set(CUSTOMER_RUNTIME_BUILD_TOOLS);
const within = (root, file) => file === root || file.startsWith(root + path.sep);

export function inspectPrebuiltRuntime(root) {
  if (!path.isAbsolute(root) || root === path.parse(root).root ||
      fs.realpathSync(root) !== root || !fs.statSync(root).isDirectory())
    throw Error("EXPLICIT_UNLINKED_RUNTIME_ROOT_REQUIRED");
  const [major, minor, patch] = process.versions.node.split(".").map(Number);
  if (major !== 22 || minor < 23 || (minor === 23 && patch < 4))
    throw Error("QUALIFIED_NODE_RANGE_REQUIRED");
  let inspected = 0, packages = 0;
  const visited = new Set();
  function walk(dir, inModules = false) {
    const key = `${dir}:${inModules}`;
    if (visited.has(key)) return;
    visited.add(key);
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      if (++inspected > 200000) throw Error("RUNTIME_INSPECTION_LIMIT");
      if (!inModules && excludedState.has(item.name)) continue;
      const file = path.join(dir, item.name);
      if (item.isSymbolicLink()) {
        const target = fs.realpathSync(file);
        if (!within(root, target)) throw Error("RUNTIME_LINK_ESCAPES_ROOT");
        if (excludedState.has(path.relative(root, target).split(path.sep)[0]))
          throw Error("RUNTIME_LINK_TO_STATE_REFUSED");
        if (fs.statSync(target).isDirectory()) walk(target, inModules || item.name === "node_modules");
        else throw Error("RUNTIME_FILE_LINK_REFUSED");
        continue;
      }
      const moduleTree = inModules || item.name === "node_modules";
      if (item.isDirectory()) walk(file, moduleTree);
      else if (!item.isFile()) throw Error("RUNTIME_SPECIAL_FILE_REFUSED");
      else if (inModules && item.name === "package.json") {
        if (fs.statSync(file).size > 2 * 1024 ** 2) throw Error("RUNTIME_MANIFEST_LIMIT");
        const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
        packages++;
        if (buildTools.has(pkg.name)) throw Error("BUILD_TOOL_IN_CUSTOMER_RUNTIME");
      }
    }
  }
  walk(root);
  const required = [
    "artifacts/api-server/dist/index.mjs", "artifacts/api-server/dist/aiEscapeSimulationWorker.mjs",
    "lib/nucleus-sdk/dist/index.js", "lib/nucleus-sdk/dist/bin/nucleus-field.js",
    "scripts/offline/hub-built-web.mjs",
    ...HUB_WEB_APPS.map(app => `artifacts/${app}/dist/public/index.html`),
  ];
  for (const relative of required) {
    const file = path.join(root, relative);
    if (!within(root, fs.realpathSync(file)) || !fs.statSync(file).isFile() ||
        fs.statSync(file).size === 0) throw Error("PREBUILT_RESOURCE_REQUIRED");
  }
  return {
    schema: "gp.hub.prebuilt-runtime-inspection.v1", status: "PREBUILT_INPUTS_PRESENT_NOT_QUALIFIED",
    inspectedEntries: inspected, packageManifests: packages, frontendCount: HUB_WEB_APPS.length,
    scope: "KNOWN_BUILD_TOOL_EXCLUSION_AND_REQUIRED_ENTRY_PRESENCE_ONLY",
    runtimeClosureVerified: false, buildBindingVerified: false, nativeQualified: false, releaseReady: false,
  };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== "--root") throw Error("EXACT_ARGUMENTS_REQUIRED");
    console.log(JSON.stringify(inspectPrebuiltRuntime(process.argv[3])));
  } catch {
    console.error("PREBUILT_RUNTIME_REFUSED: missing resources, unsafe layout or build tooling; no build, removal or fallback attempted.");
    process.exitCode = 1;
  }
}
