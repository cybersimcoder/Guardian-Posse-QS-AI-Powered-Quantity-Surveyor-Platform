import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { hash } from "../production-dependency-inputs.mjs";
import { isolatedWorkspacePlan, verifyIsolatedWorkspacePlan, lockedWorkspacePlan } from "../locked-workspace-plan.mjs";
import { inspectIsolatedWorkspace, reviewIsolatedWorkspace, assembleIsolatedWorkspace,
  reviewFrozenWorkspace, assembleFrozenWorkspace, ISOLATED_ASSEMBLY_CONSENT,
  ASSEMBLY_CONSENT, assembleReviewedMacWorkspace } from "../frozen-workspace-assembly.mjs";
import { inspectPackageLink } from "../reviewed-package-links.mjs";

const options = { work: "/private/isolated-fixture", apiName: "@workspace/api-server" };
const put = (root, name, value) => {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value), { mode: 0o644 });
  return file;
};
function fixture(t) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "gp-isolated-assembly-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const inputRoot = path.join(root, "source");
  put(inputRoot, "package.json", { private: true, packageManager: "pnpm@10.26.1" });
  put(inputRoot, "pnpm-workspace.yaml", "packages:\n - lib/*\n - artifacts/*\n");
  const lock = put(inputRoot, "pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
  put(inputRoot, "node_modules/.pnpm/lock.yaml", "lockfileVersion: '9.0'\n");
  put(inputRoot, "node_modules/.modules.yaml", "nodeLinker: isolated\nstoreDir: " + root + "/cache\n");
  put(inputRoot, "lib/runtime/package.json", { name: "@fixture/runtime", version: "1.0.0" });
  put(inputRoot, "lib/runtime/LICENSE", "REQUIRED_WORKSPACE_LICENSE");
  const store = "node_modules/.pnpm/@fixture+value@1.0.0/node_modules/@fixture/value";
  put(inputRoot, store + "/package.json", { name: "@fixture/value", version: "1.0.0", main: "index.js" });
  put(inputRoot, store + "/index.js", "throw Error('PAYLOAD_MUST_NOT_EXECUTE');");
  put(inputRoot, store + "/data.dat", "REQUIRED_RUNTIME_DATA");
  put(inputRoot, store + "/LICENSE", "REQUIRED_RUNTIME_LICENSE");
  const link = (name, target) => {
    const file = path.join(inputRoot, name);
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    fs.symlinkSync(path.relative(path.dirname(file), path.join(inputRoot, target)), file);
    return file;
  };
  const valueLink = link("artifacts/api-server/node_modules/@fixture/value", store);
  link("artifacts/api-server/node_modules/@fixture/runtime", "lib/runtime");
  const expectedRootLockSha256 = hash(fs.readFileSync(lock));
  const inspect = () => inspectIsolatedWorkspace({ inputRoot, expectedRootLockSha256 });
  const review = () => reviewIsolatedWorkspace({ inputRoot, expectedRootLockSha256 });
  const seal = () => {
    const inventoryFile = put(root, "review.json", review());
    return { inputRoot, inventoryFile, inventorySha256: hash(fs.readFileSync(inventoryFile)),
      output: path.join(root, "candidate"), executionConsent: ISOLATED_ASSEMBLY_CONSENT };
  };
  return { root, inputRoot, store, valueLink, expectedRootLockSha256, inspect, review, seal };
}

test("isolated plan pins offline production filtering, no hoisting, copy and hook guards without changing old plan", () => {
  const p = isolatedWorkspacePlan(options);
  for (const flag of ["--config.node-linker=isolated", "--config.hoist=false",
    "--filter-prod=@workspace/api-server...", "--prod", "--offline", "--frozen-lockfile",
    "--config.ignore-pnpmfile=true", "--config.ignore-scripts=true", "--config.package-import-method=copy"])
    assert.ok(p.args.includes(flag), flag);
  assert.equal(p.executionAuthorized, false);
  assert.equal(p.productionIntegrationEnabled, false);
  assert.equal(p.releaseReady, false);
  assert.deepEqual(verifyIsolatedWorkspacePlan(p, options), p);
  assert.ok(lockedWorkspacePlan(options).args.includes("--config.node-linker=hoisted"));
});
test("isolated plan refuses fetch, arbitrary configuration, drift and activated flags", () => {
  for (const extra of [{ fetch: true }, { registry: "https://example.invalid" }, { hoist: true }])
    assert.throws(() => isolatedWorkspacePlan({ ...options, ...extra }), /UNSUPPORTED_ISOLATED/);
  for (const change of [p => p.args.push("--force"), p => { p.releaseReady = true; },
    p => { p.args[p.args.indexOf("--offline")] = "--no-offline"; }]) {
    const p = isolatedWorkspacePlan(options); change(p);
    assert.throws(() => verifyIsolatedWorkspacePlan(p, options), /PLAN_DRIFT/);
  }
});
test("isolated review inventories both package-link kinds without granting native or content approval", t => {
  const f = fixture(t), before = fs.readdirSync(f.root), r = f.review();
  assert.deepEqual(r.links.map(l => l.kind).sort(), ["VIRTUAL_STORE_PACKAGE", "WORKSPACE_PACKAGE"]);
  assert.equal(r.policyFindings.length, 0);
  for (const key of ["contentClassificationVerified", "nativeConsumerCompatible",
    "sourceBuildBindingVerified", "frozenInstallExecutionVerified", "selectedDependencyGraphVerified", "releaseReady"])
    assert.equal(r[key], false);
  assert.deepEqual(fs.readdirSync(f.root), before);
});
test("isolated assembly preserves exact package bytes, links, assets, licenses and lock without installer metadata", t => {
  const f = fixture(t), original = f.review(), opts = f.seal(), r = assembleIsolatedWorkspace(opts);
  const out = path.join(opts.output, "workspace");
  assert.equal(r.status, "SOURCE_ISOLATED_WORKSPACE_COPY_VERIFIED_NOT_QUALIFIED");
  assert.equal(r.payloadExecuted, false);
  assert.equal(r.releaseReady, false);
  assert.equal(fs.readlinkSync(path.join(out, path.relative(f.inputRoot, f.valueLink))), fs.readlinkSync(f.valueLink));
  assert.equal(fs.readFileSync(path.join(out, "artifacts/api-server/node_modules/@fixture/value/data.dat"), "utf8"), "REQUIRED_RUNTIME_DATA");
  assert.equal(fs.readFileSync(path.join(out, f.store, "LICENSE"), "utf8"), "REQUIRED_RUNTIME_LICENSE");
  assert.equal(fs.existsSync(path.join(out, "node_modules/.modules.yaml")), false);
  assert.deepEqual(f.review(), original);
  const copy = JSON.parse(fs.readFileSync(path.join(opts.output, "workspace-transformation.json")));
  assert.equal(copy.inputInventorySha256, opts.inventorySha256);
  assert.equal(copy.originalInputReverification, "PASS");
  assert.deepEqual(copy.preservedWorkspaceLinks, original.links);
});
test("old scanner, native link consumer and fixed native entry still refuse isolated package links", t => {
  const f = fixture(t);
  assert.throws(() => reviewFrozenWorkspace({ inputRoot: f.inputRoot, expectedRootLockSha256: f.expectedRootLockSha256 }),
    /WORKSPACE_LINK_ESCAPE_OR_STORE_TARGET/);
  assert.throws(() => inspectPackageLink(f.root, path.relative(f.root, f.valueLink), "source"),
    /PACKAGE_LINK_ESCAPE_OR_STORE_TARGET/);
  assert.throws(() => assembleReviewedMacWorkspace(), /INTEGRATION_NOT_REVIEWED/);
});
test("schemas and consent cannot cross isolated and existing assembly boundaries", t => {
  const f = fixture(t), opts = f.seal();
  assert.throws(() => assembleFrozenWorkspace({ ...opts, executionConsent: ASSEMBLY_CONSENT }), /INVENTORY_MISMATCH/);
  assert.throws(() => assembleIsolatedWorkspace({ ...opts, executionConsent: ASSEMBLY_CONSENT }), /CONSENT_REQUIRED/);
  assert.equal(fs.existsSync(opts.output), false);
});
test("missing installer metadata never impersonates a copied isolated output", t => {
  const f = fixture(t); fs.unlinkSync(path.join(f.inputRoot, "node_modules/.modules.yaml"));
  assert.throws(f.inspect);
});
test("content findings are metadata only, never implicit exceptions; strict review and copy refuse", t => {
  const f = fixture(t), opts = f.seal();
  const marker = ["-----BEGIN ", "PRIVATE KEY-----"].join("");
  put(f.inputRoot, f.store + "/fixture.txt", marker + "\nSYNTHETIC_NOT_KEY_MATERIAL");
  const result = f.inspect();
  assert.equal(result.status, "BLOCKED_CONTENT_OR_TOOLING_REVIEW_REQUIRED");
  assert.deepEqual(Object.keys(result.policyFindings[0]).sort(), ["path", "reason", "sha256"]);
  assert.ok(!JSON.stringify(result).includes(marker));
  assert.throws(f.review, /CONTENT_OR_TOOLING/);
  assert.throws(() => assembleIsolatedWorkspace(opts), /CONTENT_OR_TOOLING/);
  assert.equal(fs.existsSync(opts.output), false);
  for (const extra of [{ allowPrivateMarkers: true }, { policyFile: "/old-policy.json" }, { approval: "APPROVED" }])
    assert.throws(() => inspectIsolatedWorkspace({ inputRoot: f.inputRoot,
      expectedRootLockSha256: f.expectedRootLockSha256, ...extra }), /UNSUPPORTED/);
});
test("tool manifests anywhere in physical module trees remain blocking, including nested fixture manifests", t => {
  const f = fixture(t);
  put(f.inputRoot, f.store + "/nested/package.json", { name: "picomatch", version: "4.0.5" });
  assert.equal(f.inspect().policyFindings[0].reason, "BUILD_TOOL_IN_CUSTOMER_RUNTIME");
  assert.throws(f.review, /CONTENT_OR_TOOLING/);
});
test("a renamed snapshot or a different package identity refuses", t => {
  const f = fixture(t);
  put(f.inputRoot, f.store + "/package.json", { name: "@fixture/value", version: "2.0.0" });
  assert.throws(f.inspect, /SNAPSHOT_IDENTITY/);
  put(f.inputRoot, f.store + "/package.json", { name: "@fixture/other", version: "1.0.0" });
  assert.throws(f.inspect, /PACKAGE_IDENTITY/);
});
test("escaping, absolute, dangling and arbitrary nested-module targets refuse", t => {
  for (const target of ["/outside", "../../../../../../missing", "../value",
    "../../../../node_modules/other/node_modules/@fixture/value"]) {
    const f = fixture(t); fs.unlinkSync(f.valueLink); fs.symlinkSync(target, f.valueLink);
    assert.throws(f.inspect);
  }
});
test("virtual-store-origin links cannot target arbitrary workspace paths", t => {
  const f = fixture(t);
  const storeLink = path.join(f.inputRoot, "node_modules/.pnpm/@fixture+value@1.0.0/node_modules/@fixture/runtime");
  fs.mkdirSync(path.dirname(storeLink), { recursive: true, mode: 0o700 });
  fs.symlinkSync(path.relative(path.dirname(storeLink), path.join(f.inputRoot, "lib/runtime")), storeLink);
  assert.throws(f.inspect, /WORKSPACE_LINK_ESCAPE_OR_STORE_TARGET/);
});
test("linked store ancestors, file links and hardlinked payload files refuse", t => {
  for (const kind of ["ancestor", "file", "hardlink"]) {
    const f = fixture(t), file = path.join(f.inputRoot, f.store, "index.js");
    if (kind === "ancestor") {
      const target = path.join(f.root, "moved"); fs.renameSync(path.dirname(file), target);
      fs.symlinkSync(target, path.dirname(file));
    } else if (kind === "file") {
      fs.unlinkSync(f.valueLink); fs.symlinkSync(path.relative(path.dirname(f.valueLink), file), f.valueLink);
    } else fs.linkSync(file, path.join(f.inputRoot, "hardlinked.js"));
    assert.throws(f.inspect);
  }
});
test("bad pins, occupied output and unexpected files refuse without overwrite", t => {
  const f = fixture(t), opts = f.seal();
  assert.throws(() => assembleIsolatedWorkspace({ ...opts, inventorySha256: "0".repeat(64) }), /INPUT_HASH_MISMATCH/);
  put(f.inputRoot, "unexpected.txt", "NOT_REVIEWED");
  assert.throws(() => assembleIsolatedWorkspace(opts), /INVENTORY_MISMATCH/);
  fs.unlinkSync(path.join(f.inputRoot, "unexpected.txt"));
  fs.mkdirSync(opts.output);
  put(opts.output, "keep.txt", "DO_NOT_OVERWRITE");
  assert.throws(() => assembleIsolatedWorkspace(opts), /OUTPUT_OCCUPIED/);
  assert.equal(fs.readFileSync(path.join(opts.output, "keep.txt"), "utf8"), "DO_NOT_OVERWRITE");
});
test("input and output drift preserve a stopped receipt rather than a success", t => {
  for (const side of ["input", "output"]) {
    const f = fixture(t), opts = f.seal();
    assert.throws(() => assembleIsolatedWorkspace(opts, { beforeReverify: () =>
      put(side === "input" ? f.inputRoot : path.join(opts.output, "workspace"),
        f.store + "/data.dat", "DRIFT") }), /WORKSPACE_SOURCE_CHANGED|ASSEMBLED_WORKSPACE_MISMATCH/);
    assert.equal(JSON.parse(fs.readFileSync(path.join(opts.output, "assembly-receipt.json"))).status,
      "WORKSPACE_ASSEMBLY_STOPPED_PRESERVE_OUTPUT");
  }
});
test("changed inventory and receipt hardlinks cannot authorize or overwrite input", t => {
  for (const kind of ["inventory", "receipt"]) {
    const f = fixture(t), opts = f.seal(), original = fs.readFileSync(path.join(f.inputRoot, f.store, "data.dat"));
    assert.throws(() => assembleIsolatedWorkspace(opts, { beforeReverify: () => {
      if (kind === "inventory") fs.appendFileSync(opts.inventoryFile, "\n");
      else {
        const r = path.join(opts.output, "assembly-receipt.json"); fs.unlinkSync(r);
        fs.linkSync(path.join(f.inputRoot, f.store, "data.dat"), r);
      }
    } }));
    assert.deepEqual(fs.readFileSync(path.join(f.inputRoot, f.store, "data.dat")), original);
  }
});
test("direct module invocation remains a refusing source-only entrypoint", () => {
  for (const name of ["locked-workspace-plan.mjs", "frozen-workspace-assembly.mjs"]) {
    const result = spawnSync(process.execPath, [new URL("../" + name, import.meta.url).pathname], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /SOURCE_ONLY/);
  }
});
