import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CUSTOMER_POLICY as policy, inspectCustomerArtifacts, assembleCustomerSite,
  validateCustomerPolicy, promoteCustomerStaging } from "./customer-publication.mjs";
import { createCustomerReleasePlan, runCustomerReleaseBuild } from "./build-customer-release.mjs";
import { configurationForProfile, CUSTOMER_PROFILE, readDeploymentProfiles } from "./deployment-profile.mjs";

const key = `pk_live_${Buffer.from("auth.customer.example$").toString("base64")}`;
const env = { GP_QS_CUSTOMER_RELEASE_BUILD: "1", VERCEL_ENV: "production",
  GP_QS_PRODUCTION_HOSTED_ACCOUNT: "1", GP_QS_PRODUCTION_CLERK_PUBLISHABLE_KEY: key,
  GP_QS_PRODUCTION_CLERK_ISSUER: "https://auth.customer.example",
  GP_QS_PRODUCTION_ORIGIN: "https://customer.example" };
function fixture() {
  const html = '<!doctype html><script type="module" crossorigin src="/assets/main.js"></script>' +
    '<link rel="stylesheet" href="/assets/main.css"><link rel="modulepreload" href="/assets/shared.js">';
  const files = [{ path: policy.entry, bytes: Buffer.from(html) },
    { path: "assets/main.js", bytes: Buffer.alloc(100) },
    { path: "assets/shared.js", bytes: Buffer.alloc(101) },
    { path: "assets/nested.js", bytes: Buffer.alloc(102) },
    { path: "assets/lazy.js", bytes: Buffer.alloc(20) },
    { path: "assets/main.css", bytes: Buffer.from("body{}") }];
  const manifest = {
    [policy.entry]: { file: "assets/main.js", isEntry: true, imports: ["_shared.js"],
      dynamicImports: ["feature.ts"], css: ["assets/main.css"] },
    "_shared.js": { file: "assets/shared.js", imports: ["_nested.js"] },
    "_nested.js": { file: "assets/nested.js" },
    "feature.ts": { file: "assets/lazy.js" },
  };
  return { files, manifest };
}
function temp(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "customer-artifact-fixture-"));
  try { return run(root); } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
function materialize(root, f = fixture()) {
  const container = path.join(root, policy.intermediateContainer);
  for (const file of f.files) {
    const dest = path.join(container, policy.publicDirectory, file.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, file.bytes);
  }
  fs.writeFileSync(path.join(container, policy.buildManifest), JSON.stringify(f.manifest));
  return container;
}
function stagedFixture(root) {
  const container = materialize(root);
  fs.renameSync(path.join(container, policy.publicDirectory), path.join(container, "staging"));
  fs.renameSync(path.join(container, policy.buildManifest), path.join(container, "staging", policy.buildManifest));
  return container;
}
test("private handoff separates manifest before making assembler input available", () => temp(root => {
  const container = stagedFixture(root);
  promoteCustomerStaging(root);
  assert.ok(fs.existsSync(path.join(container, policy.buildManifest)));
  assert.ok(!fs.existsSync(path.join(container, policy.publicDirectory, policy.buildManifest)));
  assert.ok(!fs.existsSync(path.join(container, "staging")));
  assert.equal(assembleCustomerSite(root).initialJavaScriptBytes, 303);
}));
for (const destination of ["public", "build-manifest.json"]) {
  test(`private handoff refuses existing ${destination} without overwriting`, () => temp(root => {
    const container = stagedFixture(root);
    const occupied = path.join(container, destination);
    fs.writeFileSync(occupied, "retained-synthetic-sentinel");
    assert.throws(() => promoteCustomerStaging(root), /fresh private handoff/);
    assert.equal(fs.readFileSync(occupied, "utf8"), "retained-synthetic-sentinel");
    assert.ok(fs.existsSync(path.join(container, "staging", policy.buildManifest)));
  }));
}
test("interrupted second move preserves uncertainty and refuses automatic recovery", () => temp(root => {
  const container = stagedFixture(root);
  let moves = 0;
  assert.throws(() => promoteCustomerStaging(root, { rename: (from, to) => {
    if (++moves === 2) throw new Error("synthetic-second-move-interruption");
    fs.renameSync(from, to);
  } }), /second-move-interruption/);
  assert.equal(moves, 2);
  assert.ok(fs.existsSync(path.join(container, policy.buildManifest)));
  assert.ok(fs.existsSync(path.join(container, "staging")));
  assert.ok(!fs.existsSync(path.join(container, policy.publicDirectory)));
  assert.throws(() => promoteCustomerStaging(root), /fresh private handoff/);
  assert.throws(() => assembleCustomerSite(root));
  assert.ok(!fs.existsSync(path.join(root, policy.outputContainer)));
}));
for (const mode of ["missing", "malformed", "no-customer-entry"]) {
  test(`private handoff rejects ${mode} manifest before any move`, () => temp(root => {
    const container = stagedFixture(root);
    const manifest = path.join(container, "staging", policy.buildManifest);
    if (mode === "missing") fs.unlinkSync(manifest);
    else fs.writeFileSync(manifest, mode === "malformed" ? "{" : "{}");
    let moves = 0;
    assert.throws(() => promoteCustomerStaging(root, { rename() { moves++; } }));
    assert.equal(moves, 0);
    assert.ok(!fs.existsSync(path.join(container, policy.publicDirectory)));
    assert.ok(!fs.existsSync(path.join(container, policy.buildManifest)));
  }));
}
test("private handoff refuses a linked manifest without touching its owned fixture target", () => temp(root => {
  const container = stagedFixture(root);
  const manifest = path.join(container, "staging", policy.buildManifest);
  const owned = path.join(root, "owned-fixture-manifest");
  fs.renameSync(manifest, owned);
  const before = fs.readFileSync(owned);
  fs.symlinkSync(owned, manifest);
  assert.throws(() => promoteCustomerStaging(root), /linked/);
  assert.deepEqual(fs.readFileSync(owned), before);
  assert.ok(!fs.existsSync(path.join(container, policy.publicDirectory)));
}));
test("fixed JSON policy matches immutable executable policy", () => {
  validateCustomerPolicy(JSON.parse(fs.readFileSync(new URL("./customer-publication-policy.json", import.meta.url))));
  assert.throws(() => policy.assetExtensions.push(".sql"));
  assert.throws(() => validateCustomerPolicy({ ...policy, initialJavaScriptByteLimit: 99_999_999 }));
});
test("positive manifest counts transitive static JS but not on-demand chunks", () => {
  const result = inspectCustomerArtifacts(fixture());
  assert.equal(result.initialJavaScriptBytes, 303);
  assert.equal(result.initialJavaScriptFiles.length, 3);
  assert.ok(result.files.some(file => file.path === "index.html"));
  assert.equal(result.productionReady, false);
});
test("cyclic static imports terminate and count each chunk once", () => {
  const f = fixture(); f.manifest["_nested.js"].imports = ["_shared.js"];
  assert.equal(inspectCustomerArtifacts(f).initialJavaScriptBytes, 303);
});
test("transitive static dependency cannot hide an oversized initial bundle", () => {
  const f = fixture(); f.files.find(p => p.path === "assets/nested.js").bytes = Buffer.alloc(1048576);
  assert.throws(() => inspectCustomerArtifacts(f), /budget/);
});
test("a preloaded dynamic chunk becomes part of the initial closure", () => {
  const f = fixture();
  f.files[0].bytes = Buffer.from(f.files[0].bytes.toString() + '<link rel="modulepreload" href="/assets/lazy.js">');
  f.files.find(p => p.path === "assets/lazy.js").bytes = Buffer.alloc(1048576);
  assert.throws(() => inspectCustomerArtifacts(f), /budget/);
});
for (const name of ["downloads/worker.mjs", "maintenance/power.html", "email.md", ".env",
  "assets/main.js.map", "source-manifest.json", "assets/../secret.js", "assets/%2e%2e.js",
  "brown-federal-demo/index.html", "guardian-crm/index.html"]) {
  test(`rejects unapproved synthetic public path ${name}`, () => {
    const f = fixture(); f.files.push({ path: name, bytes: Buffer.from("synthetic") });
    assert.throws(() => inspectCustomerArtifacts(f));
  });
}
test("unreferenced assets are not silently copied", () => {
  const f = fixture(); f.files.push({ path: "assets/unreferenced.js", bytes: Buffer.from("unapproved") });
  assert.throws(() => inspectCustomerArtifacts(f), /unreferenced/);
});
test("missing references and second entry fail closed", () => {
  const f = fixture(); f.manifest["_shared.js"].imports.push("missing");
  assert.throws(() => inspectCustomerArtifacts(f), /unresolved/);
  const g = fixture(); g.manifest["feature.ts"].isEntry = true;
  assert.throws(() => inspectCustomerArtifacts(g), /unexpected application entry/);
});
test("duplicate byte records and external HTML dependencies are rejected", () => {
  const f = fixture(); f.files.push(f.files[1]);
  assert.throws(() => inspectCustomerArtifacts(f), /duplicate/);
  const g = fixture(); g.files[0].bytes = Buffer.from('<script type="module" src="https://other.example/a.js"></script>');
  assert.throws(() => inspectCustomerArtifacts(g), /external/);
});
test("inline scripts and duplicate HTML attributes are rejected", () => {
  for (const html of ['<script>alert(1)</script>',
    '<script type="module" src="/assets/main.js" src="/assets/shared.js"></script>']) {
    const f = fixture(); f.files[0].bytes = Buffer.from(html);
    assert.throws(() => inspectCustomerArtifacts(f));
  }
});
test("credential-shaped synthetic bytes are refused without echoing them", () => {
  const f = fixture(); const sentinel = "sk_live_" + "A".repeat(24);
  f.files[1].bytes = Buffer.from(sentinel);
  assert.throws(() => inspectCustomerArtifacts(f), error =>
    /credential-shaped/.test(error.message) && !error.message.includes(sentinel));
});
test("fixture assembler renames the entry and keeps inventory outside public", () => temp(root => {
  materialize(root);
  const result = assembleCustomerSite(root);
  const output = path.join(root, policy.outputContainer);
  assert.ok(fs.existsSync(path.join(output, "public/index.html")));
  assert.ok(!fs.existsSync(path.join(output, "public/inventory.json")));
  assert.ok(!fs.existsSync(path.join(output, "public/build-manifest.json")));
  assert.equal(JSON.parse(fs.readFileSync(path.join(output, "inventory.json"))).productionReady, false);
  assert.equal(result.initialJavaScriptBytes, 303);
  assert.throws(() => assembleCustomerSite(root), /fresh/);
}));
test("fixture assembler rejects input symlinks and linked output ancestors", () => temp(root => {
  materialize(root);
  const asset = path.join(root, policy.intermediateContainer, "public/assets/lazy.js");
  const owned = path.join(root, "owned-only-fixture-target");
  fs.writeFileSync(owned, "fixture"); fs.unlinkSync(asset); fs.symlinkSync(owned, asset);
  assert.throws(() => assembleCustomerSite(root), /linked/);
  assert.equal(fs.readFileSync(owned, "utf8"), "fixture");
}));
test("fixture assembler refuses hard-linked inputs", () => temp(root => {
  materialize(root);
  const original = path.join(root, policy.intermediateContainer, "public/assets/lazy.js");
  fs.linkSync(original, path.join(root, "owned-fixture-hardlink"));
  assert.throws(() => assembleCustomerSite(root), /unlinked/);
}));
test("fixture assembler refuses unexpected directories before copying anything", () => temp(root => {
  materialize(root);
  fs.mkdirSync(path.join(root, policy.intermediateContainer, "public/maintenance"));
  assert.throws(() => assembleCustomerSite(root), /unapproved artifact directory/);
  assert.ok(!fs.existsSync(path.join(root, policy.outputContainer)));
}));
test("no build child can launch without explicit production opt-in", () => {
  let calls = 0;
  assert.throws(() => runCustomerReleaseBuild({}, { runner: () => { calls++; } }));
  assert.equal(calls, 0);
  assert.throws(() => createCustomerReleasePlan({ ...env, VERCEL_ENV: "preview" }));
});
test("mocked launch uses one fixed child and strips backend, preloads and parent flags", () => temp(root => {
  const calls = [];
  const value = runCustomerReleaseBuild({ ...env, NODE_OPTIONS: "--require forbidden",
    GP_CUSTOMER_CLERK_SECRET_KEY: "synthetic-not-a-key", CLERK_SECRET_KEY: "synthetic-not-a-key" }, {
    root, runner: (...args) => { calls.push(args); return { status: 0 }; },
    assemble: candidate => { assert.equal(candidate, root); return { synthetic: true }; },
  });
  assert.equal(value.synthetic, true); assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][1], ["--max-old-space-size=4096", "scripts/build-customer-release.mjs"]);
  const options = calls[0][2];
  assert.equal(options.shell, false);
  assert.equal(options.env.VITE_GP_CUSTOMER_WORKSPACE, "1");
  assert.equal(options.env.VITE_CLERK_PUBLISHABLE_KEY, key);
  assert.ok(!Object.keys(options.env).some(name => name.startsWith("GP_CUSTOMER_") || name === "CLERK_SECRET_KEY" || name === "NODE_OPTIONS"));
}));
test("failed mocked build never assembles or retries", () => temp(root => {
  let calls = 0, assembled = false;
  assert.throws(() => runCustomerReleaseBuild(env, { root,
    runner: () => { calls++; return { status: 2 }; }, assemble: () => { assembled = true; } }), /build failed/);
  assert.equal(calls, 1); assert.equal(assembled, false);
}));
test("fresh separate output requirement precedes child invocation", () => temp(root => {
  fs.mkdirSync(path.join(root, policy.intermediateContainer), { recursive: true });
  let calls = 0;
  assert.throws(() => runCustomerReleaseBuild(env, { root, runner: () => { calls++; } }), /fresh/);
  assert.equal(calls, 0);
}));
test("customer source entry/config have no legacy imports or automatic deployment wiring", () => {
  const root = new URL("../../", import.meta.url);
  const entry = fs.readFileSync(new URL("artifacts/guardian-qs/src/customer-main.tsx", root), "utf8");
  const config = fs.readFileSync(new URL("artifacts/guardian-qs/vite.customer.config.ts", root), "utf8");
  const imports = [...entry.matchAll(/^import\s+(?:[^\n]+from\s+)?["']([^"']+)["'];$/gm)].map(match => match[1]);
  assert.deepEqual(imports, ["react-dom/client", "./components/CustomerReleaseRoot", "./customer-release.css"]);
  assert.match(config, /publicDir: false/); assert.match(config, /sourcemap: false/);
  assert.match(config, /outDir: path\.join\(import\.meta\.dirname, "dist\/customer-release\/staging"\)/);
  assert.match(config, /manifest: "build-manifest\.json"/);
  assert.doesNotMatch(config, /manifest:\s*["']\.\.\//);
  const child = fs.readFileSync(new URL("artifacts/guardian-qs/scripts/build-customer-release.mjs", root), "utf8");
  assert.ok(child.indexOf("await build(") < child.lastIndexOf("promoteCustomerStaging("));
  const configImports = [...config.matchAll(/^import\s+(?:[^\n]+from\s+)?["']([^"']+)["'];$/gm)].map(match => match[1]);
  assert.deepEqual(configImports, ["vite", "@vitejs/plugin-react", "node:path"]);
  assert.doesNotMatch(config, /configureServer|runtimeErrorOverlay|cartographer/);
  // Validate the selected root without requiring that every release is multi-app.
  // The customer reference is not thereby selected, hosted or qualified.
  readDeploymentProfiles(fileURLToPath(root));
  const deployment = configurationForProfile(CUSTOMER_PROFILE, fileURLToPath(root));
  assert.equal(deployment.buildCommand, "node scripts/vercel/build-customer-release.mjs --build");
  assert.equal(deployment.outputDirectory, "dist/customer-release-site/public");
  const plan = JSON.parse(fs.readFileSync(new URL("docs/deployment/customer-function-packaging.plan.json", root)));
  assert.equal(plan.activated, false); assert.equal(plan.automaticFunctionDirectory, null);
  assert.deepEqual(plan.activeRouteChanges, []);
});
