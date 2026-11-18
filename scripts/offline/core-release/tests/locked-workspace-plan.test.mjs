import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lockedWorkspacePlan, verifyLockedWorkspacePlan,
  rejectUnsafeLockedDeployment, isolatedWorkspacePlan } from "../locked-workspace-plan.mjs";
import { pnpmArguments, runPnpm } from "../materialize-production-dependencies.mjs";
import { reviewFrozenWorkspace, assembleFrozenWorkspace, ASSEMBLY_CONSENT,
  inspectIsolatedWorkspace, reviewIsolatedWorkspace, assembleIsolatedWorkspace,
  ISOLATED_ASSEMBLY_CONSENT } from "../frozen-workspace-assembly.mjs";
import { resolvePnpmFixtureTool } from "./pnpm-fixture-tool.mjs";

const options = { work: "/private/fresh-fixture", apiName: "@workspace/api-server" };
// Immutable negative control: do not derive the historical command from the
// repaired native producer, or the drift reproduction silently stops testing it.
function historicalPnpmArguments(work, apiName, fetch) {
  return [
    "--config.ignore-scripts=true", "--config.ignore-pnpmfile=true",
    "--config.manage-package-manager-versions=false", "--config.frozen-lockfile=true",
    "--config.node-linker=hoisted", "--config.extend-node-path=false",
    "--config.prefer-symlinked-executables=false",
    "--config.registry=https://registry.npmjs.org/", "--config.use-store-server=false",
    `--config.store-dir=${path.join(work, "store")}`, `--config.cache-dir=${path.join(work, "cache")}`,
    `--config.state-dir=${path.join(work, "state")}`,
    `--filter=${apiName}`, "deploy", "--legacy", "--prod", ...(fetch ? [] : ["--offline"]),
    path.join(work, "deployment"),
  ];
}
const sha = b => createHash("sha256").update(b).digest("hex");
const put = (root, rel, value) => {
  const f = path.join(root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
  fs.writeFileSync(f, typeof value === "string" ? value : JSON.stringify(value), { mode: 0o600 });
  return f;
};

test("replacement plans a frozen production install, never legacy deploy or execution authority", () => {
  const p = lockedWorkspacePlan(options);
  assert.ok(p.args.includes("install") && p.args.includes("--frozen-lockfile") && p.args.includes("--offline"));
  assert.ok(p.args.includes("--prod") && p.args.includes("--config.ignore-pnpmfile=true"));
  assert.ok(p.args.includes("--config.ignore-scripts=true") && p.args.includes("--config.manage-package-manager-versions=false"));
  assert.equal(p.executionAuthorized, false);
  assert.equal(p.productionIntegrationEnabled, false);
  assert.equal(p.filterIsMinimalHoistedClosureProof, false);
  assert.equal(p.releaseReady, false);
  assert.deepEqual(verifyLockedWorkspacePlan(p, options), p);
});
test("historical frozen flag does not make legacy deploy an admissible locked command", () => {
  const old = historicalPnpmArguments(options.work, options.apiName, false);
  assert.ok(old.includes("--config.frozen-lockfile=true"));
  assert.throws(() => rejectUnsafeLockedDeployment(old), /LEGACY_DEPLOY_DOES_NOT_ENFORCE_FROZEN_SELECTION/);
  assert.deepEqual(pnpmArguments(options.work, options.apiName, false), lockedWorkspacePlan(options).args);
});
test("no alias for forcing legacy deployment is admitted", () => {
  for (const flag of ["--legacy", "--force-legacy-deploy", "--config.force-legacy-deploy=true"])
    assert.throws(() => rejectUnsafeLockedDeployment(["install", flag]), /LEGACY_DEPLOY/);
});
test("changed commands, extra configuration and activated plans are refused", () => {
  for (const change of [p => p.args.push("--force"), p => { p.args[p.args.indexOf("--frozen-lockfile")] = "--no-frozen-lockfile"; },
    p => { p.executionAuthorized = true; }]) {
    const p = lockedWorkspacePlan(options);
    change(p);
    assert.throws(() => verifyLockedWorkspacePlan(p, options), /PLAN_DRIFT/);
  }
  assert.throws(() => lockedWorkspacePlan({ ...options, registry: "https://example.invalid" }), /UNSUPPORTED/);
});
test("invalid scope, paths and implicit fetch choices are refused", () => {
  for (const change of [{ work: "/" }, { work: "relative" }, { work: "/a/../b" },
    { apiName: "@workspace/api --force" }, { fetch: "true" }])
    assert.throws(() => lockedWorkspacePlan({ ...options, ...change }));
  const p = lockedWorkspacePlan({ ...options, fetch: true });
  assert.equal(p.args.includes("--offline"), false);
  assert.equal(p.executionAuthorized, false);
});

// Required fixture prerequisite, not an optional skipped regression.
function qualifiedFixtureTool() {
  return resolvePnpmFixtureTool(execFileSync("which", ["pnpm"], { encoding: "utf8" }).trim());
}

async function registryFixture(t, includeUnrelatedTool = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-lock-selection-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const archives = {};
  for (const version of ["1.0.0", "1.1.0"]) {
    const dir = path.join(root, "archives", version);
    put(dir, "package/package.json", { name: "@fixture/value", version, main: "index.js",
      scripts: { preinstall: "exit 91", install: "exit 92", postinstall: "exit 93" } });
    put(dir, "package/index.js", "throw Error('SYNTHETIC_DEPENDENCY_CODE_MUST_NOT_EXECUTE');");
    put(dir, "package/LICENSE", "SYNTHETIC_LICENSE");
    const out = path.join(root, version + ".tgz");
    execFileSync("tar", ["-czf", out, "-C", dir, "package"]);
    const bytes = fs.readFileSync(out);
    archives[version] = { bytes, integrity: "sha512-" + createHash("sha512").update(bytes).digest("base64") };
  }
  if (includeUnrelatedTool) {
    const dir = path.join(root, "synthetic-tool");
    put(dir, "package/package.json", { name: "picomatch", version: "1.0.0", main: "index.js",
      scripts: { install: "exit 98" } });
    put(dir, "package/index.js", "throw Error('SYNTHETIC_TOOL_MUST_NOT_EXECUTE');");
    execFileSync("tar", ["-czf", path.join(root, "picomatch.tgz"), "-C", dir, "package"]);
    const bytes = fs.readFileSync(path.join(root, "picomatch.tgz"));
    archives.tool = { bytes, integrity: "sha512-" + createHash("sha512").update(bytes).digest("base64") };
  }
  let newerAvailable = false, url;
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push(req.url);
    if (includeUnrelatedTool && req.url === "/picomatch-1.0.0.tgz") {
      res.writeHead(200, { "content-type": "application/octet-stream" }); res.end(archives.tool.bytes); return;
    }
    if (includeUnrelatedTool && req.url === "/picomatch") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ name: "picomatch", "dist-tags": { latest: "1.0.0" },
        versions: { "1.0.0": { name: "picomatch", version: "1.0.0",
          dist: { integrity: archives.tool.integrity, tarball: `${url}/picomatch-1.0.0.tgz` } } } }));
      return;
    }
    const tar = /^\/value-(1\.[01]\.0)\.tgz$/.exec(req.url);
    if (tar) { res.writeHead(200, { "content-type": "application/octet-stream" }); res.end(archives[tar[1]].bytes); return; }
    if (decodeURIComponent(req.url).toLowerCase() !== "/@fixture/value") {
      res.writeHead(404); res.end(); return;
    }
    const versions = {};
    for (const version of newerAvailable ? ["1.0.0", "1.1.0"] : ["1.0.0"])
      versions[version] = { name: "@fixture/value", version,
        dist: { integrity: archives[version].integrity, tarball: `${url}/value-${version}.tgz` } };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ name: "@fixture/value", "dist-tags": { latest: newerAvailable ? "1.1.0" : "1.0.0" }, versions }));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
  url = `http://127.0.0.1:${server.address().port}`;
  const cli = qualifiedFixtureTool();
  const scaffold = name => {
    const work = path.join(root, name);
    for (const dir of ["source", "home", "tmp", "cache", "config", "data", "state", "store"])
      fs.mkdirSync(path.join(work, dir), { recursive: true, mode: 0o700 });
    put(work, "empty.npmrc", "");
    return work;
  };
  const run = (work, args) => runPnpm(cli,
    // Fixture-only substitution. Production plans have no registry override API.
    args.map(v => v === "--config.registry=https://registry.npmjs.org/" ? `--config.registry=${url}` : v),
    work, path.join(work, "synthetic-pnpm.log"), 45000);
  const seed = scaffold("seed");
  put(seed, "source/package.json", { private: true, packageManager: "pnpm@10.26.1" });
  put(seed, "source/pnpm-workspace.yaml", "packages:\n  - 'artifacts/*'\n  - 'lib/*'\n");
  put(seed, "source/.pnpmfile.cjs", "throw Error('WORKSPACE_HOOK_MUST_NOT_EXECUTE');");
  put(seed, "source/artifacts/api-server/package.json", { name: options.apiName, version: "1.0.0",
    dependencies: { "@fixture/value": "^1.0.0", "@fixture/runtime": "workspace:*" },
    ...(includeUnrelatedTool ? { devDependencies: { "@fixture/buildonly": "workspace:*" } } : {}),
    scripts: { prepare: "exit 94", prepack: "exit 95", postinstall: "exit 96" } });
  if (includeUnrelatedTool) {
    put(seed, "source/artifacts/unrelated/package.json", { name: "@fixture/unrelated", version: "1.0.0",
      dependencies: { picomatch: "1.0.0" } });
    put(seed, "source/lib/buildonly/package.json", { name: "@fixture/buildonly", version: "1.0.0",
      dependencies: { picomatch: "1.0.0" } });
  }
  put(seed, "source/lib/runtime/package.json", { name: "@fixture/runtime", version: "1.0.0",
    main: "index.js", files: ["index.js", "LICENSE", "data.txt"], scripts: { prepare: "exit 97" } });
  put(seed, "source/lib/runtime/index.js", "throw Error('WORKSPACE_CODE_MUST_NOT_EXECUTE');");
  put(seed, "source/lib/runtime/LICENSE", "REQUIRED_WORKSPACE_LICENSE");
  put(seed, "source/lib/runtime/data.txt", "REQUIRED_WORKSPACE_ASSET");
  const initial = lockedWorkspacePlan({ ...options, work: seed, fetch: true }).args
    .filter(v => v !== "--config.frozen-lockfile=true" && v !== "--frozen-lockfile");
  initial.push("--lockfile-only", "--no-frozen-lockfile");
  await run(seed, initial);
  const lock = fs.readFileSync(path.join(seed, "source/pnpm-lock.yaml"));
  assert.match(lock.toString(), /'@fixture\/value@1\.0\.0'/);
  newerAvailable = true;
  const copy = name => {
    const work = scaffold(name);
    fs.cpSync(path.join(seed, "source"), path.join(work, "source"), { recursive: true });
    return work;
  };
  return { root, cli, seed, lock, copy, run, requests };
}

test("real pnpm 10.26.1 reproduces legacy version drift and frozen workspace install preserves locked selection",
  { timeout: 180000 }, async t => {
    const f = await registryFixture(t);
    const legacy = f.copy("legacy");
    const old = historicalPnpmArguments(legacy, options.apiName, true);
    await f.run(legacy, old);
    const manifest = JSON.parse(fs.readFileSync(path.join(legacy, "deployment/node_modules/@fixture/value/package.json")));
    assert.equal(manifest.version, "1.1.0");
    assert.equal(sha(fs.readFileSync(path.join(legacy, "source/pnpm-lock.yaml"))), sha(f.lock));
    assert.equal(fs.existsSync(path.join(legacy, "deployment/pnpm-lock.yaml")), false);
    assert.match(fs.readFileSync(path.join(legacy, "deployment/node_modules/.pnpm/lock.yaml"), "utf8"),
      /'@fixture\/value@1\.1\.0'/);
    t.diagnostic("REPRODUCED: legacy hoisted deploy selected 1.1.0 while source lock stayed byte-identical at 1.0.0.");
    const fixed = f.copy("frozen");
    const plan = lockedWorkspacePlan({ ...options, work: fixed, fetch: true });
    verifyLockedWorkspacePlan(plan, { ...options, work: fixed, fetch: true });
    const start = f.requests.length;
    await f.run(fixed, plan.args);
    assert.equal(JSON.parse(fs.readFileSync(path.join(fixed, "source/node_modules/@fixture/value/package.json"))).version, "1.0.0");
    assert.equal(sha(fs.readFileSync(path.join(fixed, "source/pnpm-lock.yaml"))), sha(f.lock));
    assert.equal(f.requests.slice(start).some(v => v.endsWith("value-1.1.0.tgz")), false);
    assert.equal(fs.readFileSync(path.join(fixed, "source/lib/runtime/data.txt"), "utf8"), "REQUIRED_WORKSPACE_ASSET");
    assert.equal(fs.readFileSync(path.join(fixed, "source/lib/runtime/LICENSE"), "utf8"), "REQUIRED_WORKSPACE_LICENSE");
    assert.match(fs.readFileSync(path.join(fixed, "source/node_modules/.pnpm/lock.yaml"), "utf8"),
      /'@fixture\/value@1\.0\.0'/);
    t.diagnostic("REPAIRED FIXTURE: normal frozen production install selected 1.0.0 despite registry availability of 1.1.0; hooks/package code did not execute.");
    const workspaceInput = path.join(fixed, "source");
    const reviewed = reviewFrozenWorkspace({ inputRoot: workspaceInput, expectedRootLockSha256: sha(f.lock) });
    assert.ok(reviewed.links.length > 0, "Real workspace links must be exercised, not replaced with mock files.");
    assert.ok(reviewed.excludedInstallerMetadata.some(v => v.path === "node_modules/.pnpm-workspace-state-v1.json"));
    const inventoryFile = put(f.root, "real-frozen-workspace-review.json", reviewed);
    const assembled = path.join(f.root, "assembled-frozen-workspace");
    const assembledReport = assembleFrozenWorkspace({ inputRoot: workspaceInput, inventoryFile,
      inventorySha256: sha(fs.readFileSync(inventoryFile)), output: assembled, executionConsent: ASSEMBLY_CONSENT });
    assert.equal(assembledReport.status, "SOURCE_WORKSPACE_COPY_VERIFIED_NOT_QUALIFIED");
    assert.equal(JSON.parse(fs.readFileSync(path.join(assembled, "workspace/node_modules/@fixture/value/package.json"))).version, "1.0.0");
    for (const link of reviewed.links) {
      const copied = path.join(assembled, "workspace", link.path);
      assert.equal(fs.readlinkSync(copied), link.target);
      assert.ok(fs.realpathSync(copied).startsWith(path.join(assembled, "workspace") + path.sep));
    }
    assert.equal(sha(fs.readFileSync(path.join(assembled, "workspace/pnpm-lock.yaml"))), sha(f.lock));
    assert.equal(fs.existsSync(path.join(assembled, "workspace/node_modules/.modules.yaml")), false);
    assert.equal(fs.existsSync(path.join(assembled, "workspace/node_modules/.pnpm-workspace-state-v1.json")), false);
    t.diagnostic("ASSEMBLED FIXTURE: preserved the real frozen workspace, internal package links and locked 1.0.0 files without running payload code.");
    const bad = f.copy("manifest-drift");
    const file = path.join(bad, "source/artifacts/api-server/package.json");
    const changed = JSON.parse(fs.readFileSync(file)); changed.dependencies["@fixture/value"] = "^2.0.0";
    fs.writeFileSync(file, JSON.stringify(changed));
    await assert.rejects(f.run(bad, lockedWorkspacePlan({ ...options, work: bad, fetch: true }).args),
      /PNPM/);
    assert.match(fs.readFileSync(path.join(bad, "synthetic-pnpm.log"), "utf8"), /ERR_PNPM_OUTDATED_LOCKFILE/);
    assert.equal(sha(fs.readFileSync(path.join(bad, "source/pnpm-lock.yaml"))), sha(f.lock));
    const missing = f.copy("missing-lock");
    fs.unlinkSync(path.join(missing, "source/pnpm-lock.yaml"));
    await assert.rejects(f.run(missing, lockedWorkspacePlan({ ...options, work: missing, fetch: true }).args), /PNPM/);
    assert.match(fs.readFileSync(path.join(missing, "synthetic-pnpm.log"), "utf8"), /ERR_PNPM_NO_LOCKFILE/);
    assert.equal(fs.existsSync(path.join(missing, "source/pnpm-lock.yaml")), false);
    const offline = f.copy("empty-offline-store");
    const beforeOffline = f.requests.length;
    await assert.rejects(f.run(offline, lockedWorkspacePlan({ ...options, work: offline }).args), /PNPM/);
    assert.match(fs.readFileSync(path.join(offline, "synthetic-pnpm.log"), "utf8"), /ERR_PNPM_NO_OFFLINE_TARBALL/);
    assert.equal(f.requests.length, beforeOffline, "offline refusal must not fall back to the registry");
    assert.equal(fs.existsSync(path.join(offline, "deployment")), false);
    assert.equal(sha(fs.readFileSync(path.join(f.seed, "source/pnpm-lock.yaml"))), sha(f.lock));
  });

test("real pnpm hoisted selection includes unrelated tooling while isolated production selection copies without it",
  { timeout: 180000 }, async t => {
    const f = await registryFixture(t, true);
    const hoisted = f.copy("hoisted-production-control");
    const args = lockedWorkspacePlan({ ...options, work: hoisted, fetch: true }).args
      .map(arg => arg.startsWith("--filter=") ? arg.replace("--filter=", "--filter-prod=") : arg);
    await f.run(hoisted, args);
    const hoistedRoot = path.join(hoisted, "source"), expectedRootLockSha256 = sha(f.lock);
    assert.equal(JSON.parse(fs.readFileSync(path.join(hoistedRoot, "node_modules/picomatch/package.json"))).name,
      "picomatch", "The unrelated synthetic tool must really be installed in the hoisted control");
    assert.throws(() => inspectIsolatedWorkspace({ inputRoot: hoistedRoot, expectedRootLockSha256 }),
      /ISOLATED_LINKER_METADATA_REQUIRED/,
      "The old hoisted tree is a separate layout, never an isolated candidate");
    const isolated = f.copy("isolated-production");
    fs.cpSync(path.join(hoisted, "store"), path.join(isolated, "store"), { recursive: true });
    const before = f.requests.length;
    await f.run(isolated, isolatedWorkspacePlan({ ...options, work: isolated }).args);
    assert.equal(f.requests.length, before, "Offline selection must make no registry request");
    const inputRoot = path.join(isolated, "source");
    assert.equal(sha(fs.readFileSync(path.join(inputRoot, "pnpm-lock.yaml"))), expectedRootLockSha256);
    const reviewed = reviewIsolatedWorkspace({ inputRoot, expectedRootLockSha256 });
    assert.equal(reviewed.policyFindings.length, 0);
    assert.ok(reviewed.links.some(link => link.kind === "VIRTUAL_STORE_PACKAGE"));
    assert.ok(reviewed.links.some(link => link.kind === "WORKSPACE_PACKAGE"));
    assert.ok(!reviewed.files.some(row => row.path.endsWith("/node_modules/picomatch/package.json")));
    assert.ok(!reviewed.links.some(row => row.packageName === "@fixture/buildonly"));
    const inventoryFile = put(f.root, "isolated-review.json", reviewed);
    const output = path.join(f.root, "isolated-copy");
    const result = assembleIsolatedWorkspace({ inputRoot,
      inventoryFile, inventorySha256: sha(fs.readFileSync(inventoryFile)), output,
      executionConsent: ISOLATED_ASSEMBLY_CONSENT });
    assert.equal(result.releaseReady, false);
    assert.equal(result.payloadExecuted, false);
    assert.equal(fs.readFileSync(path.join(output,
      "workspace/artifacts/api-server/node_modules/@fixture/runtime/data.txt"), "utf8"), "REQUIRED_WORKSPACE_ASSET");
    const delivered = JSON.parse(fs.readFileSync(path.join(output, "workspace-transformation.json")));
    assert.deepEqual(delivered.preservedWorkspaceLinks, reviewed.links);
    assert.equal(delivered.originalInputReverification, "PASS");
    t.diagnostic("Actual pnpm 10.26.1: unrelated synthetic picomatch present in hoisted control, absent in offline isolated copy; frozen lock retained, hooks/payload not executed.");
  });
