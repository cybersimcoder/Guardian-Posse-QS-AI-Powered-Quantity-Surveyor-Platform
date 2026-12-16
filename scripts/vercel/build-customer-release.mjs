import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { selectCustomerProductionEnvironment } from "./customer-production-env.mjs";
import { CUSTOMER_POLICY, noLinkedCustomerAncestors, assembleCustomerSite } from "./customer-publication.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function createCustomerReleasePlan(environment) {
  assert.equal(environment.GP_QS_CUSTOMER_RELEASE_BUILD, "1", "customer build is default-off");
  const selected = selectCustomerProductionEnvironment(environment);
  assert.equal(selected.frontend?.VITE_GP_CUSTOMER_WORKSPACE, "1");
  return { qualification: "DORMANT_CUSTOMER_BUILD_NOT_DEPLOYMENT_ACCEPTANCE",
    intermediate: CUSTOMER_POLICY.intermediateContainer, output: CUSTOMER_POLICY.outputContainer,
    command: ["--max-old-space-size=4096", "scripts/build-customer-release.mjs"],
    env: { PATH: environment.PATH ?? "/opt/node22/bin:/usr/bin:/bin",
      ...(environment.HOME ? { HOME: environment.HOME } : {}),
      ...(environment.TMPDIR ? { TMPDIR: environment.TMPDIR } : {}),
      NODE_ENV: "production", BASE_PATH: "/", GP_QS_CUSTOMER_RELEASE_BUILD: "1", ...selected.frontend } };
}
export function runCustomerReleaseBuild(environment, {
  root = ROOT, runner = spawnSync, assemble = assembleCustomerSite,
} = {}) {
  assert.equal(process.versions.node.split(".")[0], "22");
  const plan = createCustomerReleasePlan(environment);
  for (const relative of [plan.intermediate, plan.output]) {
    const location = path.join(root, relative);
    noLinkedCustomerAncestors(location);
    assert.ok(!fs.existsSync(location), "fresh separate customer outputs required");
  }
  const cwd = path.join(root, "artifacts/guardian-qs");
  const result = runner(process.execPath, plan.command, {
    cwd, env: plan.env, stdio: "inherit", timeout: 600_000, shell: false,
  });
  assert.ok(!result.error && result.status === 0, "customer frontend build failed; no retry or publication");
  return assemble(root);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length === 3 && process.argv[2] === "--build") {
    try {
      const result = runCustomerReleaseBuild(process.env);
      console.log(JSON.stringify({ status: "LOCAL_CUSTOMER_ARTIFACT_ONLY", files: result.files.length,
        initialJavaScriptBytes: result.initialJavaScriptBytes, productionReady: false }));
    } catch { console.error("Customer release refused or failed; no publication performed."); process.exitCode = 1; }
  } else if (process.argv.length === 2) {
    console.log(JSON.stringify({ qualification: "PLAN_ONLY_DEFAULT_OFF",
      output: CUSTOMER_POLICY.outputContainer, productionReady: false }));
  } else { console.error("Usage: node build-customer-release.mjs [--build]"); process.exitCode = 2; }
}
