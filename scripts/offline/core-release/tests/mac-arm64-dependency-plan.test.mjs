import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { macArm64DependencyPlan, verifyMacArm64DependencyPlan } from "../mac-arm64-dependency-plan.mjs";
import { isolatedWorkspacePlan, lockedWorkspacePlan } from "../locked-workspace-plan.mjs";
import { pnpmArguments } from "../materialize-production-dependencies.mjs";

const base = path.dirname(fileURLToPath(import.meta.url));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const pin = "a".repeat(64);
function options() {
  return {
    work: "/private/fresh-mac-preparation",
    target: { platform: "darwin", architecture: "arm64" },
    networkMode: "OFFLINE_NO_FALLBACK",
    bindings: {
      sourceCommit: "1".repeat(40), buildSourceCommit: "1".repeat(40),
      sourceInventorySha256: pin, rootManifestSha256: pin,
      workspaceConfigurationSha256: pin, workspaceManifestInventorySha256: pin,
      rootLockSha256: "9a23ef705ee942d63bf431322432ca5175e096c6eb00e80145133e665b2c69cf",
      buildReceiptSha256: pin, buildArtifactInventorySha256: pin,
      postbuildSourceInventorySha256: pin, compatibilityPolicySha256: pin,
      nodePolicySha256: "e2c8edb637b0296ec4c89b59b50949a8699b3e4f9774fd81faa8202aa6e6c226",
      nodeReceiptSha256: pin, pnpmToolReviewSha256: pin, pnpmEntrySha256: pin,
    },
  };
}

test("Mac plan emits review data with frozen isolated production selection and no authority", () => {
  const o = options(), plan = macArm64DependencyPlan(o);
  assert.deepEqual(verifyMacArm64DependencyPlan(JSON.parse(JSON.stringify(plan)), o), plan);
  assert.equal(plan.schema, "gp.source-only.mac-arm64-dependency-preparation-plan.v1");
  assert.deepEqual(plan.target, o.target);
  for (const flag of ["--offline", "--prod", "--frozen-lockfile",
    "--config.node-linker=isolated", "--config.hoist=false",
    "--filter-prod=@workspace/api-server...", "--config.package-import-method=copy",
    "--config.ignore-scripts=true", "--config.ignore-pnpmfile=true",
    "--config.frozen-lockfile=true", "--config.manage-package-manager-versions=false",
    "--config.extend-node-path=false", "--config.prefer-symlinked-executables=false",
    "--os=darwin", "--cpu=arm64"])
    assert.ok(plan.args.includes(flag), flag);
  assert.equal(plan.workingDirectory, o.work + "/source");
  assert.equal(plan.childEnvironment.NPM_CONFIG_USERCONFIG, o.work + "/empty.npmrc");
  assert.equal(plan.childEnvironment.NPM_CONFIG_GLOBALCONFIG, o.work + "/empty.npmrc");
  assert.equal(plan.childEnvironment.npm_config_ignore_pnpmfile, "true");
  assert.equal(plan.childEnvironment.npm_config_ignore_scripts, "true");
  assert.equal(plan.childEnvironment.HOME, o.work + "/home");
  assert.equal(plan.childEnvironment.PATH, undefined, "unverified executable locations must not become a service PATH");
  for (const key of ["executionAuthorized", "networkAuthorized", "packageManagerExecuted",
    "payloadExecuted", "nativeHostVerified", "inputsVerified", "outputFreshnessVerified",
    "nativeConsumerCompatible", "productionIntegrationEnabled", "releaseReady"])
    assert.equal(plan[key], false, key);
  assert.equal(plan.inputApproval, "NOT_GRANTED");
  assert.equal(plan.bindingBasis, "DECLARED_EXTERNAL_HASH_REFERENCES_NOT_READ_OR_ATTESTED");
});

test("registry acquisition is an explicit different plan, never execution approval", () => {
  const offline = macArm64DependencyPlan(options());
  const o = { ...options(), networkMode: "EXPLICIT_REGISTRY_ACQUISITION" };
  const online = macArm64DependencyPlan(o);
  assert.deepEqual(online.args, offline.args.filter(arg => arg !== "--offline"));
  assert.equal(online.networkAuthorized, false);
  assert.equal(online.executionAuthorized, false);
  assert.equal(online.networkMode, o.networkMode);
});

test("missing or ambiguous network modes cannot select acquisition implicitly", () => {
  for (const networkMode of [undefined, null, true, "true", "", "ONLINE", "OFFLINE"])
    assert.throws(() => macArm64DependencyPlan({ ...options(), networkMode }), /EXPLICIT_MAC_NETWORK_MODE_REQUIRED/);
});

test("Darwin ARM64 is explicit and target flags are not a claimed host check", () => {
  for (const target of [{ platform: "linux", architecture: "arm64" },
    { platform: "darwin", architecture: "x64" }, { platform: "darwin" },
    { platform: "darwin", architecture: "arm64", emulated: true }, undefined])
    assert.throws(() => macArm64DependencyPlan({ ...options(), target }), /MAC_TARGET/);
  assert.equal(macArm64DependencyPlan(options()).requiredHost.nodeVersion, "22.23.5");
  assert.equal(macArm64DependencyPlan(options()).requiredHost.nonRoot, true);
  assert.equal(macArm64DependencyPlan(options()).nativeHostVerified, false);
});

test("each declared evidence reference is required and rejects malformed pins", () => {
  for (const key of Object.keys(options().bindings)) {
    const o = options(); delete o.bindings[key];
    assert.throws(() => macArm64DependencyPlan(o), /MAC_BINDINGS/);
    for (const value of ["", null, "f".repeat(63), "A".repeat(64), "../receipt.json"]) {
      const bad = options(); bad.bindings[key] = value;
      assert.throws(() => macArm64DependencyPlan(bad), /MAC_(?:BINDING|SOURCE|LOCK|NODE)/);
    }
  }
});

test("source and build pins cannot be mixed even with the same frozen lock", () => {
  const o = options(); o.bindings.buildSourceCommit = "2".repeat(40);
  assert.throws(() => macArm64DependencyPlan(o), /MAC_SOURCE_BUILD_MISMATCH/);
});

test("different lock or Node policy needs a new reviewed source scope", () => {
  for (const key of ["rootLockSha256", "nodePolicySha256"]) {
    const o = options(); o.bindings[key] = "b".repeat(64);
    assert.throws(() => macArm64DependencyPlan(o), /MAC_(?:LOCK|NODE)_POLICY_DRIFT/);
  }
});

test("extra options, evidence fields, inherited input and array-shaped records refuse", () => {
  for (const changed of [
    { ...options(), fetch: true }, { ...options(), apiName: "@workspace/other" },
    { ...options(), registry: "https://example.invalid" },
    { ...options(), bindings: { ...options().bindings, approved: true } },
    Object.assign(Object.create({ inherited: true }), options()), [],
    { ...options(), bindings: [] }, null,
  ]) assert.throws(() => macArm64DependencyPlan(changed), /MAC_(?:OPTIONS|BINDINGS)/);
});

test("unsafe work locations and configuration injection refuse", () => {
  for (const work of ["/", "relative", "/a/../b", "/private/path\n--force", "", null])
    assert.throws(() => macArm64DependencyPlan({ ...options(), work }));
});

test("runtime package expectations are pinned and agree with retained lock metadata", () => {
  const plan = macArm64DependencyPlan(options());
  assert.deepEqual(plan.nativePackages.map(row => [row.name, row.version]),
    [["@img/sharp-darwin-arm64", "0.35.5"], ["@img/sharp-libvips-darwin-arm64", "1.3.4"]]);
  const lock = fs.readFileSync(path.resolve(base, "../../../../pnpm-lock.yaml"));
  assert.equal(hash(lock), options().bindings.rootLockSha256);
  for (const row of plan.nativePackages) {
    const key = `  '${row.name}@${row.version}':`;
    const start = lock.toString().indexOf(key);
    assert.ok(start > 0);
    const section = lock.toString().slice(start + key.length).split(/\n  \S/)[0];
    assert.ok(section.includes(row.integrity));
    assert.match(section, /cpu: \[arm64\]/);
    assert.match(section, /os: \[darwin\]/);
  }
  const policy = fs.readFileSync(path.resolve(base, "../NODE_BUILD_EXECUTION_POLICY.json"));
  assert.equal(hash(policy), options().bindings.nodePolicySha256);
  assert.equal(JSON.parse(policy).memberSha256, plan.requiredHost.nodeMemberSha256);
});

test("strict verification rejects command, environment, evidence and readiness drift", () => {
  for (const change of [
    p => p.args.push("--force"), p => p.args.splice(p.args.indexOf("--offline"), 1),
    p => { p.args[p.args.indexOf("--cpu=arm64")] = "--cpu=x64"; },
    p => { p.childEnvironment.HOME = "/working/home"; },
    p => { p.bindings.buildReceiptSha256 = "c".repeat(64); },
    p => { p.executionAuthorized = true; }, p => { p.nativeConsumerCompatible = true; },
    p => { p.releaseReady = true; }, p => { p.extra = true; },
    p => { p.nativePackages[0].version = "latest"; },
  ]) {
    const o = options(), plan = macArm64DependencyPlan(o); change(plan);
    assert.throws(() => verifyMacArm64DependencyPlan(plan, o), /MAC_PREPARATION_PLAN_DRIFT/);
  }
});

test("plan data has no mutable aliases to inputs or later calls", () => {
  const o = options(), a = macArm64DependencyPlan(o), b = macArm64DependencyPlan(o);
  o.bindings.sourceCommit = "3".repeat(40);
  o.target.platform = "linux";
  assert.notEqual(a.bindings.sourceCommit, o.bindings.sourceCommit);
  assert.equal(a.target.platform, "darwin");
  a.nativePackages[0].version = "bad";
  a.args.push("--force");
  assert.equal(b.nativePackages[0].version, "0.35.5");
  assert.ok(!b.args.includes("--force"));
});

test("existing native materializer and isolated plan defaults stay unchanged", () => {
  const o = { work: options().work, apiName: "@workspace/api-server" };
  assert.deepEqual(pnpmArguments(o.work, o.apiName, false), lockedWorkspacePlan(o).args);
  assert.ok(pnpmArguments(o.work, o.apiName, false).includes("--config.node-linker=hoisted"));
  const isolated = isolatedWorkspacePlan(o);
  assert.ok(isolated.args.includes("--offline"));
  assert.ok(!isolated.args.some(arg => arg.startsWith("--os=")));
  assert.throws(() => isolatedWorkspacePlan({ ...o, fetch: true }), /UNSUPPORTED/);
});

test("an occupied work path is not inspected, modified or misrepresented as fresh", t => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "gp-mac-plan-"));
  t.after(() => fs.rmSync(work, { recursive: true, force: true }));
  fs.writeFileSync(path.join(work, "retained"), "PRESERVE");
  const plan = macArm64DependencyPlan({ ...options(), work: fs.realpathSync(work) });
  assert.equal(plan.outputFreshnessVerified, false);
  assert.equal(fs.readFileSync(path.join(work, "retained"), "utf8"), "PRESERVE");
  assert.deepEqual(fs.readdirSync(work), ["retained"]);
});

test("import cannot write or launch; plan computation also cannot read filesystem", () => {
  const module = new URL("../mac-arm64-dependency-plan.mjs", import.meta.url).href;
  const script = `
    import fs from 'node:fs'; import cp from 'node:child_process';
    import net from 'node:net'; import http from 'node:http'; import https from 'node:https';
    import {syncBuiltinESMExports} from 'node:module';
    const refuse = () => { throw Error('UNAUTHORIZED_SIDE_EFFECT'); };
    const open = fs.openSync;
    fs.openSync = (file, flags, ...args) => {
      if (flags !== 'r' && flags !== fs.constants.O_RDONLY) refuse();
      return open(file, flags, ...args);
    };
    for (const k of ['writeFileSync','mkdirSync','unlinkSync','renameSync','chmodSync',
      'symlinkSync','copyFileSync','cpSync','rmSync']) fs[k] = refuse;
    for (const k of ['writeFile','mkdir','open','unlink','rename','chmod','symlink',
      'copyFile','cp','rm']) fs.promises[k] = refuse;
    for (const k of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork']) cp[k] = refuse;
    net.connect = net.createConnection = refuse;
    http.request = http.get = https.request = https.get = globalThis.fetch = refuse;
    syncBuiltinESMExports();
    const {macArm64DependencyPlan} = await import(${JSON.stringify(module)});
    for (const k of ['readFileSync','openSync','lstatSync','statSync','realpathSync','readdirSync']) fs[k] = refuse;
    for (const k of ['readFile','writeFile','mkdir','open','lstat','stat','realpath','readdir',
      'unlink','rename','chmod','symlink','copyFile','cp','rm']) fs.promises[k] = refuse;
    syncBuiltinESMExports();
    const p = macArm64DependencyPlan(${JSON.stringify(options())});
    console.log(JSON.stringify({executed:p.packageManagerExecuted,ready:p.releaseReady}));
  `;
  assert.equal(execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { PATH: path.dirname(process.execPath) + ":/usr/bin:/bin", LANG: "C", LC_ALL: "C" },
    encoding: "utf8", timeout: 10000,
  }).trim(), '{"executed":false,"ready":false}');
});
