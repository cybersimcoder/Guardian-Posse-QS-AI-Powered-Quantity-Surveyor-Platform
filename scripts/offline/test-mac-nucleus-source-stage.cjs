"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path"), crypto = require("node:crypto");
const { stageSource, REPOSITORY, BUILDER, INSPECTOR, validate, NETWORK_SOURCE_FILES,
  NETWORK_REVIEW_FOLDERS, OWNER_REVIEW_FOLDER, OWNER_REVIEW_FOLDERS, OWNER_SOURCE_FILES,
  TWELVE_REVIEW, TWELVE_PLAN_INPUTS } = require("./mac-nucleus-source-stage.cjs");
const { build, render } = require("./build-mac-nucleus-source-stage-command.cjs");
function fixture(t, modify = {}) {
  // Synthetic Mac capacity must not inherit the cloud /tmp filesystem size.
  // Keep the real 10 GiB production safety gate unchanged.
  t.mock.method(fs, "statfsSync", () => ({
    bavail: modify.availableBytes ?? 16 * 1024 ** 3, bsize: 1,
  }));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "gp-codec-stage-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const uid = process.getuid() || 1000;
  if (process.getuid() === 0) fs.chownSync(home, uid, process.getgid());
  const bytes = Buffer.from("// synthetic source fixture\n");
  const manifest = { schema: "gp.mac-nucleus.update-review.v1", cloneUrl: REPOSITORY,
    reviewFolder: modify.reviewFolder,
    reviewBranch: modify.reviewBranch,
    reviewCommit: "a".repeat(40), reviewTree: "b".repeat(40), files: [BUILDER, INSPECTOR,
      ...(NETWORK_REVIEW_FOLDERS.includes(modify.reviewFolder) ? NETWORK_SOURCE_FILES : []),
      ...(OWNER_REVIEW_FOLDERS.includes(modify.reviewFolder) ? OWNER_SOURCE_FILES : [])].map(p => ({
      path: p, mode: "100644", sha256: crypto.createHash("sha256").update(bytes).digest("hex") })) };
  const calls = [], destination = path.join(home, manifest.reviewFolder ?? "GuardianPosseHub-codec-review");
  if (manifest.reviewFolder === TWELVE_REVIEW.folder) {
    Object.assign(manifest, { reviewCommit: TWELVE_REVIEW.commit,
      reviewTree: TWELVE_REVIEW.tree, reviewBranch: TWELVE_REVIEW.branch });
    for (const p of TWELVE_PLAN_INPUTS.filter(p => !manifest.files.some(f => f.path === p)))
      manifest.files.push({ path: p, mode: "100644", sha256: crypto.createHash("sha256").update(bytes).digest("hex") });
  }
  const host = { platform: "darwin", architecture: "arm64", nodeMajor: 22, uid };
  const execute = (cmd, args, opts) => {
    calls.push({ cmd, args: [...args], opts });
    if (cmd !== "git") return JSON.stringify({ status: "PLAN_ONLY", sourceCommit: manifest.reviewCommit,
      ...(manifest.reviewFolder === TWELVE_REVIEW.folder ? { products: Array.from({ length: 12 },
        (_, i) => ({ dir: i ? `synthetic-${i}` : "bfs-recruiter-guide-reference",
          basePath: i ? `/synthetic-${i}/` : "/bfs-recruiter-guide-reference/" })) } : {}),
      writes: false, packageManagerInvoked: false, productionReady: false, ...modify.plan });
    if (args.includes("--name-only")) return modify.filters || "credential.helper\nfilter.lfs.smudge\nfilter.lfs.process\nfilter.lfs.required\n";
    if (args.includes("ls-remote")) {
      assert.equal(fs.existsSync(destination), false);
      if (modify.preflightFailure) throw Object.assign(Error("private error"), { code: "SOURCE_ACCESS_PREFLIGHT_FAILED" });
      return `${modify.remoteCommit || manifest.reviewCommit}\trefs/heads/${manifest.reviewBranch}\n`;
    }
    if (args.includes("init")) fs.mkdirSync(path.join(destination, ".git"));
    if (args.includes("fetch") && modify.fetchFailure) throw Object.assign(Error("private error"), { code: "EXACT_SOURCE_FETCH_FAILED" });
    if (args.includes("checkout")) for (const f of manifest.files) {
      const p = path.join(destination, f.path); fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, modify.tamper ? "tampered" : bytes, { mode: 0o644 });
      if (process.getuid() === 0) fs.chownSync(p, uid, process.getgid());
    }
    if (args.includes("rev-parse")) return args.at(-1) === "HEAD" ? manifest.reviewCommit : modify.tree || manifest.reviewTree;
    if (args.includes("status")) return modify.dirty ? " M private-file\n" : "";
    return "";
  };
  return { home, manifest, host, execute, calls, destination, parentEnvironment: {
    PATH: process.env.PATH, DATABASE_URL: "never-forward-this", NODE_OPTIONS: "never-forward-this" } };
}
test("insufficient target space stops before fetching or creating a review checkout", t => {
  const f = fixture(t, { availableBytes: 10 * 1024 ** 3 - 1 });
  assert.throws(() => stageSource(f), /INSUFFICIENT_SOURCE_STAGING_SPACE/);
  assert.equal(f.calls.length, 0);
  assert.equal(fs.existsSync(f.destination), false);
});
test("stages exact source and pinned plan without invoking a package manager, service or working checkout", t => {
  const f = fixture(t), result = stageSource(f);
  assert.equal(result.status, "SOURCE_STAGED_PLAN_ONLY");
  assert.equal(result.productionReady, false);
  assert.equal(result.servicesRestarted, false);
  assert.equal(result.nucleusKeysAccessed, false);
  assert.deepEqual(new Set(f.calls.map(c => c.cmd)), new Set(["git", process.execPath]));
  const fetch = f.calls.find(c => c.args.includes("fetch"));
  assert.equal(fetch.args.at(-1), f.manifest.reviewCommit);
  assert.ok(!fetch.args.includes("master"));
  assert.ok(f.calls.filter(c => c.args.includes("checkout")).every(c => c.args.includes("filter.lfs.process=")));
  const plan = f.calls.at(-1);
  assert.ok(plan.args.includes("--plan")); assert.ok(!plan.args.includes("--build"));
  for (const c of f.calls) {
    assert.equal(c.opts.env.DATABASE_URL, undefined); assert.equal(c.opts.env.NODE_OPTIONS, undefined);
  }
  assert.ok(fs.existsSync(path.join(f.destination, ".git", "gp-source-staging.json")));
});
test("occupied directories, files and dangling links stop before Git or cleanup", t => {
  for (const kind of ["directory", "file", "link"]) {
    const f = fixture(t);
    if (kind === "directory") fs.mkdirSync(f.destination);
    else if (kind === "file") fs.writeFileSync(f.destination, "KEEP");
    else fs.symlinkSync(path.join(f.home, "absent"), f.destination);
    assert.throws(() => stageSource(f), /REVIEW_FOLDER_OCCUPIED/);
    assert.equal(f.calls.length, 0); assert.ok(fs.lstatSync(f.destination));
  }
});
test("twelve-frontend delivery stages only its fixed source binding and refuses occupied destinations", t => {
  const f = fixture(t, { reviewFolder: TWELVE_REVIEW.folder });
  assert.equal(stageSource(f).sourceAccessPreflight, "PASS");
  assert.equal(f.calls.find(c => c.args.includes("fetch")).args.at(-1), TWELVE_REVIEW.commit);
  for (const kind of ["directory", "file", "link"]) {
    const g = fixture(t, { reviewFolder: TWELVE_REVIEW.folder });
    if (kind === "directory") fs.mkdirSync(g.destination);
    else if (kind === "file") fs.writeFileSync(g.destination, "KEEP");
    else fs.symlinkSync(path.join(g.home, "absent"), g.destination);
    assert.throws(() => stageSource(g), /REVIEW_FOLDER_OCCUPIED/);
    assert.equal(g.calls.length, 0); assert.ok(fs.lstatSync(g.destination));
  }
});
test("twelve-frontend delivery rejects another commit, tree, branch or missing transitive plan helper", t => {
  for (const [field, value] of [["reviewCommit", "a".repeat(40)],
    ["reviewTree", "b".repeat(40)], ["reviewBranch", "review/another"]]) {
    const f = fixture(t, { reviewFolder: TWELVE_REVIEW.folder });
    f.manifest[field] = value;
    assert.throws(() => stageSource(f), /INVALID_TWELVE_REVIEW_BINDING/);
    assert.equal(f.calls.length, 0);
  }
  const f = fixture(t, { reviewFolder: TWELVE_REVIEW.folder });
  f.manifest.files = f.manifest.files.filter(r => !r.path.endsWith("write-launcher-exclusively.cjs"));
  assert.throws(() => validate(f.manifest), /INVALID_TWELVE_REVIEW_BINDING/);
});
test("twelve-frontend source plan must include twelve distinct frontends and the BFS base path", t => {
  for (const products of [undefined, [], Array.from({ length: 12 }, () => ({
    dir: "duplicate", basePath: "/duplicate/" }))]) {
    const f = fixture(t, { reviewFolder: TWELVE_REVIEW.folder, plan: { products } });
    assert.throws(() => stageSource(f), /INVALID_TWELVE_FRONTEND_PLAN/);
    assert.ok(!fs.existsSync(path.join(f.destination, ".git", "gp-source-staging.json")));
  }
});
test("wrong host/toolchain/root and invalid credential URLs cannot create a source folder", t => {
  for (const changes of [{ platform: "linux" }, { architecture: "x64" }, { nodeMajor: 20 }, { uid: 0 }]) {
    const f = fixture(t); Object.assign(f.host, changes);
    assert.throws(() => stageSource(f), /NATIVE_MAC_NODE22_USER_REQUIRED/);
    assert.ok(!fs.existsSync(f.destination));
  }
  const f = fixture(t); f.manifest.cloneUrl = "https://token@github.com/repo.git";
  assert.throws(() => stageSource(f), /INVALID_SOURCE_MANIFEST/);
});
test("failed fetch retains partial source and never executes candidate code", t => {
  const f = fixture(t, { fetchFailure: true });
  assert.throws(() => stageSource(f), /private error/);
  assert.ok(fs.existsSync(f.destination)); assert.ok(f.calls.every(c => c.cmd === "git"));
});
test("tree, bytes, clean-state and plan mismatches are explicit stops", t => {
  for (const [changes, reason] of [
    [{ tree: "c".repeat(40) }, /SOURCE_PIN_OR_TREE_MISMATCH/],
    [{ tamper: true }, /SELECTED_SOURCE_BYTES_MISMATCH/],
    [{ dirty: true }, /SOURCE_CHECKOUT_NOT_CLEAN/],
    [{ plan: { productionReady: true } }, /INVALID_PLAN_RESULT/],
    [{ plan: { writes: true } }, /INVALID_PLAN_RESULT/],
  ]) {
    const f = fixture(t, changes);
    assert.throws(() => stageSource(f), reason);
    assert.ok(!fs.existsSync(path.join(f.destination, ".git", "gp-source-staging.json")));
  }
});
test("unsafe manifest paths, duplicate files and unsupported filters stop", t => {
  for (const p of ["../secret", "/private", ".git/config", ".env", "a\\b"]) {
    const f = fixture(t); f.manifest.files[0].path = p;
    assert.throws(() => validate(f.manifest), /INVALID_SOURCE_MANIFEST/);
  }
  const f = fixture(t, { filters: "filter.unusual.process.other\n" });
  assert.throws(() => stageSource(f), /UNSUPPORTED_GIT_FILTER_CONFIGURATION/);
  assert.ok(!fs.existsSync(f.destination));
});
test("copy command is self-contained, source-only and syntactically valid", t => {
  const f = fixture(t), { command } = build(f.manifest);
  assert.ok(command.includes(f.manifest.reviewCommit)); assert.ok(!command.includes("require('./"));
  const javascript = command.slice(command.indexOf("\n") + 1, command.lastIndexOf("GP_NUCLEUS_SOURCE_ONLY"));
  assert.doesNotThrow(() => new Function(javascript));
  const html = render(f.manifest);
  assert.ok(html.includes("Production remains NOT_READY")); assert.ok(html.includes("Copy complete staging command"));
});
test("approved build-fix staging preserves the occupied original review and reports the new folder", t => {
  const f = fixture(t, { reviewFolder: "GuardianPosseHub-codec-buildfix-review" });
  const old = path.join(f.home, "GuardianPosseHub-codec-review");
  fs.mkdirSync(old); fs.writeFileSync(path.join(old, "keep"), "original");
  const result = stageSource(f);
  assert.equal(result.stagingFolder, "$HOME/GuardianPosseHub-codec-buildfix-review");
  assert.equal(fs.readFileSync(path.join(old, "keep"), "utf8"), "original");
  assert.ok(fs.existsSync(path.join(f.destination, ".git", "gp-source-staging.json")));
  assert.throws(() => stageSource(f), /REVIEW_FOLDER_OCCUPIED/);
  assert.ok(render(f.manifest).includes(result.stagingFolder));
});
test("unapproved review folder names cannot stage or build", t => {
  for (const name of ["GuardianPosseHub", "../escape", "/tmp/source", "GuardianPosseHub-fresh", "arbitrary"]) {
    const f = fixture(t); f.manifest.reviewFolder = name;
    assert.throws(() => stageSource(f), /UNAPPROVED_REVIEW_FOLDER/);
    assert.equal(f.calls.length, 0);
  }
});
test("approved final-fix review requires the hash-pinned timestamp helper", t => {
  const f = fixture(t, { reviewFolder: "GuardianPosseHub-codec-finalfix-review" });
  assert.throws(() => stageSource(f), /UNPINNED_TIMESTAMP_GUARD/);
  assert.equal(f.calls.length, 0);
  f.manifest.files.push({ path: "scripts/offline/mac-generated-timestamp-guard.cjs",
    sha256: "c".repeat(64), mode: "100644" });
  // Validation is sufficient here; synthetic staging's byte fixtures contain only
  // the legacy two-file plan. Existing staging tests exercise all actual hashing.
  assert.doesNotThrow(() => require("./mac-nucleus-source-stage.cjs").validate(f.manifest));
  assert.ok(render(f.manifest).includes("$HOME/GuardianPosseHub-codec-finalfix-review"));
  f.manifest.repairProvenance = { kind: "AUTH_AND_TIMESTAMP_FINALFIX", productionReady: true,
    customerArchivesUpdated: true, installedAgentsUpdated: true, modelTrainingPerformed: true };
  const html = render(f.manifest);
  assert.ok(html.includes("Existing customer archives and installed agents have not been updated"));
  assert.ok(html.includes("Shared instructions are not model training"));
});
test("network source review pins the feature and preserves the checked older checkout", t => {
  const f = fixture(t, { reviewFolder: "GuardianPosseHub-network-nucleus-review" });
  const old = path.join(f.home, "GuardianPosseHub-fresh");
  fs.mkdirSync(old); fs.writeFileSync(path.join(old, "keep"), "working-source");
  const result = stageSource(f);
  assert.equal(result.stagingFolder, "$HOME/GuardianPosseHub-network-nucleus-review");
  assert.equal(result.workingHubChanged, false);
  assert.equal(result.dependenciesInstalled, false);
  assert.equal(result.productionReady, false);
  assert.equal(fs.readFileSync(path.join(old, "keep"), "utf8"), "working-source");
  const html = render(f.manifest);
  assert.ok(html.includes("Mac Network → Nucleus review"));
  assert.ok(html.includes("Do not run the witness against the older running Hub yet"));
  assert.ok(html.includes("not a four-file hotfix"));
  fs.rmSync(f.destination, { recursive: true });
  fs.mkdirSync(f.destination);
  fs.writeFileSync(path.join(f.destination, "keep"), "occupied");
  assert.throws(() => stageSource(f), /REVIEW_FOLDER_OCCUPIED/);
  assert.equal(fs.readFileSync(path.join(f.destination, "keep"), "utf8"), "occupied");
});
test("network source review refuses a helper-only manifest before writes or Git calls", t => {
  for (const missing of NETWORK_SOURCE_FILES) {
    const f = fixture(t, { reviewFolder: "GuardianPosseHub-network-nucleus-review" });
    f.manifest.files = f.manifest.files.filter(file => file.path !== missing);
    assert.throws(() => stageSource(f), /UNPINNED_NETWORK_SOURCE/);
    assert.equal(f.calls.length, 0);
    assert.equal(fs.existsSync(f.destination), false);
  }
});
test("approved retry preserves the occupied review and checks access before creating source", t => {
  const f = fixture(t, { reviewFolder: "GuardianPosseHub-network-nucleus-retry-review",
    reviewBranch: "review/network-nucleus-retry" });
  const old = path.join(f.home, "GuardianPosseHub-network-nucleus-review");
  fs.mkdirSync(old); fs.writeFileSync(path.join(old, "keep"), "unverified-source");
  const result = stageSource(f);
  assert.equal(result.sourceAccessPreflight, "PASS");
  assert.equal(result.stagingFolder, "$HOME/GuardianPosseHub-network-nucleus-retry-review");
  assert.equal(fs.readFileSync(path.join(old, "keep"), "utf8"), "unverified-source");
  assert.ok(f.calls.findIndex(c => c.args.includes("ls-remote")) < f.calls.findIndex(c => c.args.includes("init")));
  assert.equal(f.calls.find(c => c.args.includes("ls-remote")).opts.timeout, 30000);
  const html = render(f.manifest);
  assert.ok(html.includes("does not delete, rename, repair, or resume"));
  assert.ok(html.includes("never pushes or merges Git changes"));
});
test("failed access or changed remote pin leaves the retry path absent", t => {
  for (const changes of [{ preflightFailure: true }, { remoteCommit: "c".repeat(40) }]) {
    const f = fixture(t, { reviewFolder: "GuardianPosseHub-network-nucleus-retry-review",
      reviewBranch: "review/network-nucleus-retry", ...changes });
    assert.throws(() => stageSource(f), /private error|SOURCE_ACCESS_PREFLIGHT_PIN_MISMATCH/);
    assert.equal(fs.existsSync(f.destination), false);
    assert.ok(f.calls.every(c => c.cmd === "git" && !c.args.includes("init") && !c.args.includes("fetch")));
  }
});
test("retry requires a safe branch and all network feature pins before writes", t => {
  const f = fixture(t, { reviewFolder: "GuardianPosseHub-network-nucleus-retry-review" });
  assert.throws(() => stageSource(f), /SOURCE_ACCESS_PREFLIGHT_REQUIRED/);
  for (const branch of ["master", "review/../master", "review/bad\nref", "--upload-pack=evil"]) {
    f.manifest.reviewBranch = branch;
    assert.throws(() => stageSource(f), /INVALID_REVIEW_BRANCH/);
  }
  f.manifest.reviewBranch = "review/network-nucleus-retry";
  for (const missing of NETWORK_SOURCE_FILES) {
    const partial = { ...f.manifest, files: f.manifest.files.filter(file => file.path !== missing) };
    assert.throws(() => validate(partial), /UNPINNED_NETWORK_SOURCE/);
  }
  assert.equal(f.calls.length, 0);
});
test("explicit Node delivery preserves the command body and rejects shell injection", t => {
  const f = fixture(t, { reviewFolder: "GuardianPosseHub-network-nucleus-retry-review",
    reviewBranch: "review/network-nucleus-retry" });
  const nodeExecutable = "/opt/homebrew/Cellar/node@22/22.23.3/bin/node";
  const plain = build(f.manifest), explicit = build(f.manifest, { nodeExecutable });
  assert.equal(explicit.command, plain.command.replace(" node --input-type", ` ${nodeExecutable} --input-type`));
  assert.ok(explicit.command.startsWith("/usr/bin/env -u NODE_OPTIONS "));
  assert.notEqual(explicit.sha256, plain.sha256);
  const html = render(f.manifest, { nodeExecutable });
  assert.ok(html.includes(nodeExecutable));
  assert.ok(html.includes(explicit.sha256));
  assert.ok(html.includes("No manual line replacement"));
  assert.ok(explicit.command.includes('"reviewBranch":"review/network-nucleus-retry"'));
  for (const bad of ["node; rm -rf x", "/tmp/node\nbad", "/tmp/../node", "/tmp/my node", "./node", null]) {
    assert.throws(() => build(f.manifest, { nodeExecutable: bad }), /INVALID_NODE_EXECUTABLE/);
  }
});
test("owner review requires a branch and every critical owner source pin", t => {
  const f = fixture(t, { reviewFolder: OWNER_REVIEW_FOLDER });
  assert.throws(() => validate(f.manifest), /UNPINNED_OWNER_SOURCE/);
  f.manifest.reviewBranch = "review/mac-owner-access";
  assert.doesNotThrow(() => validate(f.manifest));
  for (const missing of OWNER_SOURCE_FILES) {
    assert.throws(() => validate({ ...f.manifest,
      files: f.manifest.files.filter(file => file.path !== missing) }), /UNPINNED_OWNER_SOURCE/);
  }
  assert.equal(f.calls.length, 0);
});
test("owner review stages only source and renders MacBook-to-mini custody boundaries", t => {
  const f = fixture(t, { reviewFolder: OWNER_REVIEW_FOLDER,
    reviewBranch: "review/mac-owner-access" });
  const result = stageSource(f);
  assert.equal(result.status, "SOURCE_STAGED_PLAN_ONLY");
  assert.equal(result.sourceAccessPreflight, "PASS");
  assert.equal(result.stagingFolder, "$HOME/GuardianPosseHub-owner-review");
  assert.equal(result.databaseAccessed, false);
  assert.equal(result.buildPerformed, false);
  assert.equal(result.servicesRestarted, false);
  const html = render(f.manifest, { nodeExecutable: "/opt/homebrew/opt/node@22/bin/node" });
  assert.ok(html.includes("MacBook owner-access review"));
  assert.ok(html.includes("unrelated new workspace changes are excluded"));
  assert.ok(html.includes("not the MacBook's owner pin"));
  assert.ok(!html.includes("<h1>Mac codec review"));
});
test("latest owner review preserves the older folder and keeps every owner-source pin mandatory", t => {
  const f = fixture(t, { reviewFolder: "GuardianPosseHub-owner-master-review",
    reviewBranch: "review/mac-owner-access" });
  const previous = path.join(f.home, OWNER_REVIEW_FOLDER);
  fs.mkdirSync(previous); fs.writeFileSync(path.join(previous, "keep"), "retained-owner-source");
  for (const missing of OWNER_SOURCE_FILES) {
    assert.throws(() => validate({ ...f.manifest,
      files: f.manifest.files.filter(file => file.path !== missing) }), /UNPINNED_OWNER_SOURCE/);
  }
  const result = stageSource(f);
  assert.equal(result.stagingFolder, "$HOME/GuardianPosseHub-owner-master-review");
  assert.equal(fs.readFileSync(path.join(previous, "keep"), "utf8"), "retained-owner-source");
  assert.equal(result.servicesRestarted, false);
  assert.ok(render(f.manifest).includes("MacBook owner-access review"));
});
test("owner access failure preserves existing Hub and creates no review", t => {
  const f = fixture(t, { reviewFolder: OWNER_REVIEW_FOLDER,
    reviewBranch: "review/mac-owner-access", preflightFailure: true });
  const existing = path.join(f.home, "GuardianPosseHub");
  fs.mkdirSync(existing);
  fs.writeFileSync(path.join(existing, "keep"), "existing-working-hub");
  assert.throws(() => stageSource(f), /private error/);
  assert.equal(fs.existsSync(f.destination), false);
  assert.equal(fs.readFileSync(path.join(existing, "keep"), "utf8"), "existing-working-hub");
});
