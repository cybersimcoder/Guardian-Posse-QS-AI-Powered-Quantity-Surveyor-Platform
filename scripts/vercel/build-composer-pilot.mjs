import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createBuildPlan, runBuildPlan } from "./build-service.mjs";
import { collectComposerPilotStaticFiles } from "./build-static-site.mjs";
import { bundleComposerFunction, createComposerDeploymentPlan } from "./composer-function-package.mjs";
import { noLinkedCustomerAncestors } from "./customer-publication.mjs";

const checkout = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const service = "sovereign-wl-composer";
const json = value => JSON.stringify(value, null, 2) + "\n";
const buildFrontend = (env, root) => {
  assert.equal(root, checkout, "Composer frontend build must use this checkout");
  runBuildPlan(createBuildPlan(service), undefined, { ...env, VITE_GP_PILOT_MODE: "owner" });
};

export async function buildComposerPilot(environment, {
  root = checkout, frontend = buildFrontend, bundle = bundleComposerFunction,
} = {}) {
  assert.equal(process.versions.node.split(".")[0], "22");
  assert.ok(path.isAbsolute(root), "absolute checkout required");
  const snapshot = Object.freeze({ ...environment });
  const plan = createComposerDeploymentPlan(snapshot);
  const directory = path.join(root, plan.output);
  noLinkedCustomerAncestors(directory);
  fs.mkdirSync(path.dirname(directory), { recursive: true, mode: 0o700 });
  fs.mkdirSync(directory, { mode: 0o700 });
  const receipt = path.join(directory, "qualification.json");
  fs.writeFileSync(receipt, json({ status: "INCOMPLETE", productionReady: false }), { flag: "wx", mode: 0o600 });
  await frontend(snapshot, root);
  const records = collectComposerPilotStaticFiles(path.join(root, createBuildPlan(service).output));
  const code = await bundle(root);
  assert.ok(Buffer.isBuffer(code) && code.length > 0 && code.length <= 20 * 1024 * 1024,
    "bounded Composer function bundle required");

  // No global SPA fallback: a missing workspace asset must not resolve to a different app.
  const config = { version: 3, routes: [
    { headers: { "X-Robots-Tag": "noindex, nofollow" }, src: "^/.*$", continue: true },
    ...plan.config.routes.slice(0, plan.config.routes.findIndex(route => route.handle === "filesystem"))
      .filter(route => !route.dest || route.dest === "/api/composer"),
    { handle: "filesystem" },
    { src: `^/${service}(?:/(?:launch|governance))?/?$`, dest: `/${service}/index.html` },
    { src: "^/.*$", status: 404 },
  ] };
  records.push(
    { path: "functions/api/composer.func/index.cjs", bytes: code },
    { path: "functions/api/composer.func/.vc-config.json", bytes: Buffer.from(json(plan.functionConfig)) },
    { path: "config.json", bytes: Buffer.from(json(config)) },
  );
  for (const record of records) {
    const target = path.join(directory, "output", record.path);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    fs.writeFileSync(target, record.bytes, { flag: "wx", mode: 0o600 });
  }
  const result = { status: "PRIVATE_COMPOSER_PACKAGE_NOT_DEPLOYMENT_ACCEPTANCE", productionReady: false,
    files: records.map(({ path, bytes }) => ({ path, bytes: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex") })) };
  fs.writeFileSync(receipt, json(result), { mode: 0o600 });
  return result;
}
