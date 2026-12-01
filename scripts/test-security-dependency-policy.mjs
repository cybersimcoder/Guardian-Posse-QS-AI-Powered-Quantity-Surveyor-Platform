import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, mkdir, writeFile, readFile, symlink, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
const fromWorkspace = (relative) => createRequire(join(root, relative, "package.json"));

// Follow the consumer's actual resolution, not a root package or a stale store entry.
function dependency(from, name) {
  let directory = dirname(from.resolve(name));
  while (true) {
    const path = join(directory, "package.json");
    if (existsSync(path)) {
      const manifest = JSON.parse(readFileSync(path, "utf8"));
      if (manifest.name === name) return { manifest, require: createRequire(path) };
    }
    const parent = dirname(directory);
    if (parent === directory) throw new Error(`No resolved manifest for ${name}`);
    directory = parent;
  }
}

const api = fromWorkspace("artifacts/api-server");
const storage = () => dependency(api, "@google-cloud/storage");

test("the storage XML parser and both override policies pin the patched release", () => {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(manifest.pnpm.overrides["fast-xml-parser"], "5.12.0");
  assert.match(readFileSync(join(root, "pnpm-workspace.yaml"), "utf8"), /^  fast-xml-parser: 5\.12\.0$/m);
  const lockedVersions = [...readFileSync(join(root, "pnpm-lock.yaml"), "utf8")
    .matchAll(/^  fast-xml-parser@([^:]+):$/gm)].map(match => match[1]);
  assert.deepEqual([...new Set(lockedVersions)], ["5.12.0"]);
  assert.equal(dependency(storage().require, "fast-xml-parser").manifest.version, "5.12.0");
});

test("the patched storage parser preserves multipart upload XML contracts", () => {
  assert.equal(typeof api("@google-cloud/storage").TransferManager, "function");
  const { XMLParser, XMLBuilder } = storage().require("fast-xml-parser");
  const parser = new XMLParser();
  const upload = parser.parse(
    '<InitiateMultipartUploadResult xmlns="http://doc.s3.amazonaws.com/2006-03-01">' +
    "<Bucket>fixture-bucket</Bucket><Key>report.xml</Key><UploadId>fixture-id</UploadId>" +
    "</InitiateMultipartUploadResult>",
  );
  assert.equal(upload.InitiateMultipartUploadResult.UploadId, "fixture-id");
  const parts = [{ PartNumber: 1, ETag: '"fixture-one"' }, { PartNumber: 2, ETag: '"fixture-two"' }];
  const xml = "<CompleteMultipartUpload>" +
    new XMLBuilder({ arrayNodeName: "Part" }).build(parts) + "</CompleteMultipartUpload>";
  assert.deepEqual(parser.parse(xml).CompleteMultipartUpload.Part, parts);
  assert.equal(new XMLParser({ stopNodes: ["stop"] }).parse("<stop><a>opaque</a></stop>").stop, "<a>opaque</a>");
});

test("unterminated stop-node tags fail within an isolated bounded process", { timeout: 6000 }, () => {
  const result = spawnSync(process.execPath, ["-e", `
    const { XMLParser } = require(process.argv[1]);
    try {
      new XMLParser({ stopNodes: ["stop"] }).parse("<stop>" + "<a ".repeat(100_000));
      process.exitCode = 2;
    } catch (error) {
      if (!/Unexpected end/.test(error.message)) throw error;
    }
  `, storage().require.resolve("fast-xml-parser")], {
    env: {}, timeout: 4000, killSignal: "SIGKILL", maxBuffer: 64 * 1024,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  assert.equal(result.status, 0, result.stderr.toString());
});

test("runtime security pins resolve to the reviewed versions", () => {
  for (const [name, version] of [
    ["nodemailer", "10.3.1"],
  ]) assert.equal(dependency(api, name).manifest.version, version, name);
  assert.equal(dependency(dependency(api, "express").require, "qs").manifest.version, "6.17.1");
  const builder = dependency(fromWorkspace("desktop/field-toolkit"), "electron-builder");
  const appBuilder = dependency(builder.require, "app-builder-lib");
  const validator = dependency(appBuilder.require, "ajv");
  assert.equal(dependency(validator.require, "fast-uri").manifest.version, "4.2.3");
});

test("mailparser uses its maintained HTML conversion chain, not unpatched deepmerge", () => {
  const parser = dependency(api, "mailparser");
  assert.equal(parser.manifest.version, "3.14.2");
  const html = dependency(parser.require, "html-to-text");
  assert.equal(html.manifest.version, "10.0.1");
  assert.equal(html.manifest.dependencies.deepmerge, undefined);
  assert.ok(html.manifest.dependencies["deepmerge-ts"]);
});

test("the gaxios cleanup override deletes only a disposable fixture", async (t) => {
  const auth = dependency(api, "google-auth-library");
  const gaxios = dependency(auth.require, "gaxios");
  const cleanup = dependency(gaxios.require, "rimraf");
  assert.equal(cleanup.manifest.version, "6.1.4");
  assert.equal(dependency(cleanup.require, "glob").manifest.version, "14.0.3");
  const fixture = await mkdtemp(join(tmpdir(), "gp-dependency-policy-"));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const target = join(fixture, "delete-only-this");
  const sibling = join(fixture, "preserve-this.txt");
  await mkdir(target);
  await writeFile(sibling, "preserve");
  await symlink(sibling, join(target, "sibling-link"));
  const { rimraf } = gaxios.require("rimraf");
  assert.equal(await rimraf(target, { glob: false }), true);
  assert.equal(existsSync(target), false);
  assert.equal(await readFile(sibling, "utf8"), "preserve");
});

test("patched matcher exports preserve representative compiler and packaging patterns", () => {
  const compiler = dependency(fromWorkspace("artifacts/autospec"), "@typescript-eslint/parser");
  const estree = dependency(compiler.require, "@typescript-eslint/typescript-estree");
  const builder = dependency(fromWorkspace("desktop/field-toolkit"), "electron-builder");
  const appBuilder = dependency(builder.require, "app-builder-lib");
  const universal = dependency(appBuilder.require, "@electron/universal");
  const generator = dependency(fromWorkspace("lib/api-spec"), "orval");
  const documentation = dependency(generator.require, "typedoc");
  for (const consumer of [estree, universal, appBuilder, documentation]) {
    assert.equal(dependency(consumer.require, "minimatch").manifest.version, "11.0.10");
    const { minimatch, Minimatch } = consumer.require("minimatch");
    assert.equal(minimatch("src/pages/view.tsx", "**/*.{ts,tsx}"), true);
    assert.equal(minimatch("node_modules/pkg/index.js", "**/*.ts"), false);
    assert.equal(minimatch("src/.hidden.ts", "src/*.ts"), false);
    assert.equal(minimatch("src/.hidden.ts", "src/*.ts", { dot: true }), true);
    assert.equal(new Minimatch("**/*.node").match("Contents/Resources/native/addon.node"), true);
  }
});

test("typography retains its selector-parser API on the patched compatible major", () => {
  const typography = dependency(fromWorkspace("artifacts/guardian-qs"), "@tailwindcss/typography");
  assert.equal(dependency(typography.require, "postcss-selector-parser").manifest.version, "6.1.5");
  const parser = typography.require("postcss-selector-parser");
  const selector = 'a[href="mailto:test@example.test"]:not(.disabled) > code';
  assert.equal(parser().processSync(selector), selector);
});

test("the patched utility library preserves prototype properties on nested-array paths", () => {
  const charts = dependency(fromWorkspace("artifacts/guardian-qs"), "recharts");
  assert.equal(dependency(charts.require, "lodash").manifest.version, "4.18.1");
  const lodash = charts.require("lodash");
  const prototype = { marker: "preserve" };
  const target = Object.create(prototype);
  // Only a disposable custom prototype is involved; no built-in is modified.
  lodash.unset(target, [["__proto__"], ["marker"]]);
  assert.equal(prototype.marker, "preserve");
  assert.deepEqual(lodash.merge({}, { nested: { a: 1 } }, { nested: { b: 2 } }), { nested: { a: 1, b: 2 } });
});

test("workspace test runners resolve together without an application Vite major upgrade", () => {
  for (const relative of [
    "artifacts/api-server", "artifacts/guardian-qs", "artifacts/kojie-tools",
    "artifacts/autospec", "artifacts/kojie-talent-scout", "artifacts/verified-legal-ai",
    "artifacts/guardian-crm", "artifacts/ai-governance-evidence",
    "artifacts/forward-plan-engine", "artifacts/guardianposse-grid",
    "lib/verigate-contract", "lib/verigate-edge", "lib/nucleus-pcm",
  ]) {
    const runner = dependency(fromWorkspace(relative), "vitest");
    assert.equal(runner.manifest.version, "4.1.12", relative);
    assert.equal(dependency(runner.require, "vite").manifest.version, "7.3.7", relative);
  }
});
