import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createBuildPlan, buildGovernor, canonical, digest, reviewOutputGraph } from "./build-governor.mjs";

function fixture(work) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "gp-build-fixture-"));
  fs.chmodSync(parent, 0o700);
  try { return work(parent, path.join(parent, "bundle")); }
  finally { fs.rmSync(parent, { recursive: true, force: true }); }
}
function compilerFixture(_command, args) {
  const directory = args.find(arg => arg.startsWith("--outdir=")).slice("--outdir=".length);
  const output = path.join(directory, "governor.mjs");
  const chunk = path.join(directory, "chunks/app-A1.mjs");
  const meta = args.find(arg => arg.startsWith("--metafile=")).slice("--metafile=".length);
  fs.mkdirSync(path.dirname(chunk));
  fs.writeFileSync(output, "inert fixture; not evaluated\n");
  fs.writeFileSync(chunk, "inert lazy fixture; not evaluated\n");
  fs.writeFileSync(meta, JSON.stringify({ inputs: { "src/hosted/vercel.ts": {} }, outputs: {
    [output]: { inputs: { "src/hosted/vercel.ts": {} },
      imports: [{ path: chunk, kind: "dynamic-import" }] },
    [chunk]: { inputs: { "src/hosted/governor-app.ts": {} },
      imports: [{ path: "@workspace/db", external: true, kind: "import-statement" }] },
  } }));
  return { status: 0 };
}
test("plan pins the source and compiler settings without starting a compiler", () => fixture((_p, output) => {
  const plan = createBuildPlan(output);
  assert.match(plan.codecSourceSha256, /^[a-f0-9]{64}$/);
  assert.match(plan.buildSettingsDigest, /^[a-f0-9]{64}$/);
  assert.ok(plan.args.some(arg => arg.startsWith("--define:__GP_CODEC_SOURCE_SHA256__=")));
  assert.equal(plan.settings.target, "node22");
  assert.equal(plan.settings.splitting, true);
  assert.ok(plan.args.includes("--splitting"));
}));
test("inert compiler fixture produces canonical detached binding without execution", () => fixture((_p, output) => {
  const result = buildGovernor(output, compilerFixture);
  const bytes = fs.readFileSync(path.join(output, "codec-binding.json"));
  assert.equal(bytes.toString(), canonical(JSON.parse(bytes)) + "\n");
  assert.equal(result.manifestDigest, digest(bytes));
  assert.equal(result.artifactPinAdopted, false);
  assert.equal(result.runtimeFiles, 2);
  assert.deepEqual(result.eagerModules, ["governor.mjs"]);
  const manifest = JSON.parse(bytes);
  assert.equal(manifest.schema, "gp.hosted-codec-artifact-binding.v2");
  assert.equal(manifest.files.length, 2);
  for (const item of manifest.files)
    assert.equal(item.sha256, digest(fs.readFileSync(path.join(output, item.path))));
}));
test("existing output is never overwritten or reused", () => fixture((_p, output) => {
  fs.mkdirSync(output);
  assert.throws(() => buildGovernor(output, () => assert.fail("must not launch")), /OUTPUT_MUST_BE_NEW/);
}));
test("a public parent is rejected before child launch", () => fixture((parent, output) => {
  fs.chmodSync(parent, 0o755);
  assert.throws(() => buildGovernor(output, () => assert.fail("must not launch")), /NOT_PRIVATE/);
}));
test("a linked parent is rejected before child launch", () => fixture((parent, output) => {
  const link = path.join(parent, "link"); fs.symlinkSync(parent, link);
  assert.throws(() => buildGovernor(path.join(link, "bundle"), () => assert.fail("must not launch")), /UNSAFE/);
}));
for (const result of [{ status: 1 }, { status: null, signal: "SIGTERM" }, { error: Error("fixture") }]) {
  test("compiler failure leaves no successful binding", () => fixture((_p, output) => {
    assert.throws(() => buildGovernor(output, () => result), /BUILD_FAILED/);
    assert.equal(fs.existsSync(path.join(output, "codec-binding.json")), false);
  }));
}
test("a legacy application input blocks manifest creation", () => fixture((_p, output) => {
  assert.throws(() => buildGovernor(output, (...args) => {
    compilerFixture(...args);
    fs.writeFileSync(path.join(output, "build-meta.json"), '{"inputs":{"src/app.ts":{}}}');
    return { status: 0 };
  }), /LEGACY_STARTUP/);
  assert.equal(fs.existsSync(path.join(output, "codec-binding.json")), false);
}));
test("linked build output blocks manifest creation", () => fixture((parent, output) => {
  const elsewhere = path.join(parent, "elsewhere"); fs.writeFileSync(elsewhere, "fixture");
  assert.throws(() => buildGovernor(output, (_command, args) => {
    fs.symlinkSync(elsewhere, path.join(args.find(arg => arg.startsWith("--outdir=")).slice(9), "governor.mjs"));
    fs.writeFileSync(path.join(output, "build-meta.json"), '{"inputs":{}}');
    return { status: 0 };
  }), /OUTPUT_UNSAFE/);
}));
function mutateMetadata(args, mutate) {
  compilerFixture(...args);
  const filename = args[1].find(arg => arg.startsWith("--metafile=")).slice(11);
  const meta = JSON.parse(fs.readFileSync(filename));
  mutate(meta);
  fs.writeFileSync(filename, JSON.stringify(meta));
  return { status: 0 };
}
for (const dependency of ["@workspace/db", "@clerk/express", "@guardian-posse/nucleus-sdk", "node:child_process"]) {
  test(`eager ${dependency} blocks the binding; no module is evaluated`, () => fixture((_p, output) => {
    assert.throws(() => buildGovernor(output, (...args) => mutateMetadata(args, meta => {
      meta.outputs[path.join(output, "governor.mjs")].imports.push({
        path: dependency, external: true, kind: "import-statement",
      });
    })), /EAGER_EXTERNAL_DEPENDENCY/);
    assert.equal(fs.existsSync(path.join(output, "codec-binding.json")), false);
  }));
}
test("a statically reachable application chunk is blocked transitively", () => fixture((_p, output) => {
  assert.throws(() => buildGovernor(output, (...args) => mutateMetadata(args, meta => {
    meta.outputs[path.join(output, "governor.mjs")].imports[0].kind = "import-statement";
  })), /EAGER_APPLICATION_INPUT/);
}));
test("an eager shared pure chunk cannot conceal a provider import", () => fixture((_p, output) => {
  assert.throws(() => buildGovernor(output, (...args) => mutateMetadata(args, meta => {
    const chunk = path.join(output, "chunks/app-A1.mjs");
    meta.outputs[path.join(output, "governor.mjs")].imports[0].kind = "import-statement";
    meta.outputs[chunk].inputs = { "src/hosted/origin-policy.ts": {} };
  })), /EAGER_EXTERNAL_DEPENDENCY/);
}));
test("a real static pure shared chunk is a positive control", () => fixture((_p, output) => {
  const result = buildGovernor(output, (...args) => mutateMetadata(args, meta => {
    const chunk = path.join(output, "chunks/app-A1.mjs");
    meta.outputs[path.join(output, "governor.mjs")].imports[0].kind = "import-statement";
    meta.outputs[chunk] = { inputs: { "src/hosted/origin-policy.ts": {} }, imports: [] };
  }));
  assert.deepEqual(result.eagerModules, ["chunks/app-A1.mjs", "governor.mjs"]);
}));
test("an unresolved internal import blocks even a lazy graph", () => fixture((_p, output) => {
  assert.throws(() => buildGovernor(output, (...args) => mutateMetadata(args, meta => {
    meta.outputs[path.join(output, "chunks/app-A1.mjs")].imports.push({
      path: path.join(output, "chunks/missing.mjs"), kind: "dynamic-import",
    });
  })), /IMPORT_NOT_IN_PACKAGE/);
}));
test("an unlisted emitted runtime module blocks publication of the binding", () => fixture((_p, output) => {
  assert.throws(() => buildGovernor(output, (...args) => {
    compilerFixture(...args);
    fs.writeFileSync(path.join(output, "chunks/extra.mjs"), "inert");
    return { status: 0 };
  }), /INVENTORY_MISMATCH/);
}));
test("an output path outside the confined package is rejected", () => fixture((parent, output) => {
  assert.throws(() => reviewOutputGraph({ outputs: {
    [path.join(output, "governor.mjs")]: { inputs: {}, imports: [] },
    [path.join(parent, "escape.mjs")]: { inputs: {}, imports: [] },
  } }, output, process.cwd()), /OUTPUT_PATH_UNSAFE/);
}));
