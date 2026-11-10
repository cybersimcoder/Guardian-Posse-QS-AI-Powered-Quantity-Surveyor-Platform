import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { selectCustomerProductionEnvironment } from "./customer-production-env.mjs";
import { selectMultiAppProductionEnvironment } from "./multi-app-production-env.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const EXPECTED = Object.freeze({
  "guardian-qs": "/",
  "guardianposse-grid": "/guardianposse-grid/",
  "ai-governance-evidence": "/ai-governance-evidence/",
  "forward-plan-engine": "/forward-plan-engine/",
  "sovereign-wl-composer": "/sovereign-wl-composer/",
  "guardian-crm": "/guardian-crm/",
  "verified-legal-ai": "/verified-legal-ai/",
  "kojie-tools": "/kojie-tools/",
  "kojie-talent-scout": "/talent-scout/",
  "lsoa-desktop-agent": "/lsoa-desktop-agent/",
  autospec: "/autospec/",
  "bfs-recruiter-guide-reference": "/bfs-recruiter-guide-reference/",
});

// These helpers read source metadata only. Importing this module never launches
// builds or evaluates Vite, an application, the API graph or a provider.
export function validateServiceMap(map) {
  assert.deepEqual(Object.keys(map).sort(), [
    "bindings", "frontendOutput", "productionReady", "qualification",
    "schema", "services", "sourceBaseline", "withheldServices",
  ]);
  assert.equal(map.schema, "gp.vercel.frontend-service-map.v1");
  assert.equal(map.sourceBaseline, "a7ea10f3de27862f6c30d3c3848a60a2dfdcabe1");
  assert.equal(map.qualification, "SOURCE_AND_LOCAL_BUILD_ONLY_NOT_DEPLOYMENT_ACCEPTANCE");
  assert.equal(map.frontendOutput, "dist/public");
  assert.equal(map.productionReady, false);
  assert.deepEqual(map.bindings, []);
  assert.ok(Array.isArray(map.services));
  assert.equal(map.services.length, Object.keys(EXPECTED).length);
  const seen = new Set();
  for (const service of map.services) {
    assert.deepEqual(Object.keys(service).sort(), ["name", "prefix"]);
    assert.ok(Object.hasOwn(EXPECTED, service.name), "unknown frontend");
    assert.ok(!seen.has(service.name), "duplicate frontend");
    seen.add(service.name);
    assert.equal(service.prefix, EXPECTED[service.name]);
  }
  assert.equal(map.withheldServices?.length, 1);
  assert.equal(map.withheldServices[0].name, "api-server");
  assert.equal(map.withheldServices[0].root, "artifacts/api-server");
  assert.equal(map.withheldServices[0].intendedPrefix, "/api/");
  assert.equal(map.withheldServices[0].status, "BLOCKED_PENDING_REQUEST_GRAPH_QUALIFICATION");
  return map;
}

export function readServiceMap() {
  return validateServiceMap(JSON.parse(fs.readFileSync(
    path.join(ROOT, "scripts/vercel/service-map.json"), "utf8",
  )));
}

export function createBuildPlan(name) {
  const service = readServiceMap().services.find(item => item.name === name);
  assert.ok(service, "only a named, allowlisted frontend can be built");
  const manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, "artifacts", name, "package.json"), "utf8",
  ));
  assert.equal(manifest.name, `@workspace/${name}`);
  return {
    service: name,
    prefix: service.prefix,
    output: `artifacts/${name}/dist/public`,
    steps: [
      { name: "shared-declarations", args: ["run", "typecheck:libs"] },
      { name: "nucleus-sdk", args: ["--filter", "@guardian-posse/nucleus-sdk", "run", "build"] },
      { name: "mac-software-safety", args: ["run", "test:mac-nucleus-build"] },
      { name: "frontend-typecheck", args: ["--filter", manifest.name, "run", "typecheck"] },
      { name: "frontend-build", args: ["--filter", manifest.name, "run", "build"] },
    ],
  };
}

function assertOutputBoundary(plan) {
  // Vite empties its output directory. Refuse linked/non-directory output
  // ancestors before any child launch; never follow them to repair an output.
  let current = ROOT;
  for (const part of plan.output.split("/")) {
    current = path.join(current, part);
    try {
      const stat = fs.lstatSync(current);
      assert.ok(!stat.isSymbolicLink() && stat.isDirectory(), "unsafe output ancestor");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

function previewAccountEnvironment(environment) {
  const env = { ...environment };
  const enabled = env.GP_QS_PREVIEW_HOSTED_ACCOUNT;
  const key = env.GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY;
  // Scoped inputs never reach preparation, tests or sibling frontend children.
  delete env.GP_QS_PREVIEW_HOSTED_ACCOUNT;
  delete env.GP_QS_PREVIEW_CLERK_PUBLISHABLE_KEY;
  const refuse = () => {
    throw new Error("Scoped hosted-account preview configuration refused");
  };
  if (enabled === undefined || enabled === "0") {
    if (key !== undefined) refuse();
    return { env };
  }
  if (enabled !== "1" || env.VERCEL_ENV !== "preview" ||
      env.VERCEL_GIT_COMMIT_REF !== "feat/self-service-signin-email-20261107") refuse();
  if (typeof key !== "string" || !/^pk_test_[A-Za-z0-9+/]+={0,2}$/.test(key)) refuse();
  const encoded = key.slice("pk_test_".length);
  const decoded = Buffer.from(encoded, "base64");
  // Development-instance frontend configuration only; never echo rejected data.
  if (decoded.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "") ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*\.clerk\.accounts\.dev\$$/.test(decoded.toString("utf8"))) refuse();
  if ((env.VITE_GP_AUTH_MODE !== undefined && env.VITE_GP_AUTH_MODE !== "clerk") ||
      (env.VITE_GP_CLERK_TRANSPORT !== undefined && env.VITE_GP_CLERK_TRANSPORT !== "direct") ||
      env.VITE_CLERK_PUBLISHABLE_KEY !== undefined ||
      env.VITE_CLERK_PROXY_URL?.trim()) refuse();
  return { env, key };
}

export function runBuildPlan(plan, runner = spawnSync, environment = process.env) {
  // A caller cannot replace a validated plan with shell text, another output,
  // API startup or an extra operation.
  assert.deepEqual(plan, createBuildPlan(plan.service));
  assert.equal(process.versions.node.split(".")[0], "22",
    "only the selected Node 22 build major is qualified for this slice");
  // Validate before any child launches; the original caller environment is unchanged.
  // Runtime-only read API configuration must never reach a frontend, shared
  // declaration build or test child, even when the backend is disabled.
  const frontendEnvironment = { ...environment };
  delete frontendEnvironment.GP_QS_COMPOSER_VERCEL_TRANSPORT;
  delete frontendEnvironment.GP_QS_COMPOSER_DEPLOYMENT_BUILD;
  for (const name of Object.keys(frontendEnvironment)) {
    if (name.startsWith("GP_QS_READ_API_") || name.startsWith("GP_COMPOSER_")) {
      delete frontendEnvironment[name];
    }
  }
  // Separate, default-off gate: only the Composer's final build step may
  // receive the already-validated multi-app browser identity. It never reuses
  // another service's key implicitly and is never forwarded to any child.
  const composerGate = frontendEnvironment.GP_QS_COMPOSER_PRODUCTION_SIGNIN;
  delete frontendEnvironment.GP_QS_COMPOSER_PRODUCTION_SIGNIN;
  assert.ok(composerGate === undefined || composerGate === "" || composerGate === "0" || composerGate === "1",
    "the Composer sign-in gate must be exactly 0 or 1");
  const multiApp = selectMultiAppProductionEnvironment(frontendEnvironment);
  if (composerGate === "1") {
    assert.ok(multiApp.frontend, "Composer sign-in requires the validated production identity");
  }
  const production = selectCustomerProductionEnvironment(multiApp.env);
  const preview = previewAccountEnvironment(production.env);
  assertOutputBoundary(plan);
  assert.ok(fs.existsSync(path.join(ROOT, "node_modules/.modules.yaml")),
    "existing frozen workspace dependencies are required; this command never installs");
  const env = {
    ...preview.env,
    BASE_PATH: plan.prefix,
    // Compile-time compatibility input only. No listener is opened.
    PORT: "5173",
  };
  for (const step of plan.steps) {
    // UI safety tests must use React's test build, even if the surrounding
    // cloud build process uses NODE_ENV=production. Only this child is changed.
    const stepEnv = { ...env };
    // Do not forward inherited preloads, loader flags or heap overrides.
    // The fixed frontend heap is not a process/RSS limit or capacity proof.
    delete stepEnv.NODE_OPTIONS;
    if (step.name === "mac-software-safety") stepEnv.NODE_ENV = "test";
    if (step.name === "frontend-build") {
      stepEnv.NODE_ENV = "production";
      stepEnv.NODE_OPTIONS = "--max-old-space-size=4096";
      if (plan.service === "guardian-qs" && preview.key) {
        stepEnv.VITE_GP_AUTH_MODE = "clerk";
        stepEnv.VITE_GP_CLERK_TRANSPORT = "direct";
        stepEnv.VITE_CLERK_PUBLISHABLE_KEY = preview.key;
      }
      if (plan.service === "guardian-qs" && production.frontend) {
        Object.assign(stepEnv, production.frontend);
      }
      if (plan.service === "sovereign-wl-composer" && composerGate === "1" && multiApp.frontend) {
        Object.assign(stepEnv, multiApp.frontend);
      }
      if (plan.service === "guardian-qs" && multiApp.frontend) {
        Object.assign(stepEnv, multiApp.frontend);
      }
    }
    const result = runner("pnpm", step.args, {
      cwd: ROOT, env: stepEnv, shell: false, stdio: "inherit",
    });
    if (result.error || result.signal || result.status !== 0) {
      throw new Error(`build stopped at ${step.name}; no later step was launched`);
    }
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    assert.ok(args.length === 1 || (args.length === 2 && args[1] === "--plan"),
      "usage: build-service.mjs <frontend-name> [--plan]");
    const plan = createBuildPlan(args[0]);
    if (args[1] === "--plan") console.log(JSON.stringify(plan, null, 2));
    else runBuildPlan(plan);
  } catch {
    // Do not echo an arbitrary argument, inherited environment or provider data.
    console.error("Frontend service build refused or failed; inspect the selected step's local log. No install or API startup is performed by this launcher.");
    process.exitCode = 1;
  }
}
