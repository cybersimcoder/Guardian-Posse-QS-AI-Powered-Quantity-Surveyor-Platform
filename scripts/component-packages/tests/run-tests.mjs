#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const builder = path.join(root, "scripts/component-packages/build-component-package.mjs");
const contracts = JSON.parse(fs.readFileSync(path.join(root, "scripts/component-packages/component-package-contracts.json"), "utf8"));
for (const [id, required] of Object.entries({
  "nucleus-sdk": ["lib/nucleus-sdk/src/privateKeyStorage.ts", "lib/nucleus-sdk/src/credentials.ts", "lib/nucleus-sdk/src/bin/nucleus-field.ts"],
  "platform-hub": ["scripts/offline/install-mac-hub.sh", "scripts/offline/start.sh", "scripts/offline/provision-nucleus-credentials.mjs", "scripts/offline/check-mac-nucleus-identities.mjs"],
})) {
  const sources = contracts.packages.find((item) => item.id === id)?.sources ?? [];
  for (const file of required) assert.ok(sources.includes(file), `${id} must package ${file}`);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "component-packages-"));
const outputs = [];
function hash(file) { return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"); }
function build(id, fixture) {
  return spawnSync(process.execPath, [builder, id], { cwd: root, encoding: "utf8", env: { ...process.env, NODE_ENV: "test", SOURCE_DATE_EPOCH: "1700000000", GP_COMPONENT_VERSION: "0.0.0-test", GP_COMPONENT_FIXTURE_SOURCE: fixture } });
}
try {
  for (const component of contracts.packages) {
    const fixture = path.join(tmp, component.id);
    for (const source of component.sources) {
      const target = path.join(fixture, source); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, `${component.id}:${source}\n`);
    }
    assert.equal(build(component.id, fixture).status, 0, `${component.id} fixture build`);
    const names = ["macos-aarch64.tar.gz", "windows-x86_64.zip"].map((suffix) => path.join(root, "releases/component-packages", `${component.id}-0.0.0-test-${suffix}`));
    outputs.push(...names.flatMap((name) => [name, `${name}.sha256`]));
    const first = names.map(hash); assert.equal(build(component.id, fixture).status, 0, `${component.id} deterministic rebuild`);
    names.forEach((name, index) => assert.equal(hash(name), first[index], `${component.id} deterministic ${path.basename(name)}`));
    const extract = path.join(tmp, `${component.id}-extract`); fs.mkdirSync(extract);
    assert.equal(spawnSync("tar", ["-xzf", names[0], "-C", extract]).status, 0);
    const release = path.join(extract, `${component.id}-0.0.0-test`);
    const manifest = JSON.parse(fs.readFileSync(path.join(release, "release-manifest.json")));
    assert.deepEqual(manifest.files.filter((file) => file.path.startsWith("payload/")).map((file) => file.path).sort(), component.sources.map((file) => `payload/${file}`).sort(), "manifest covers exactly contracted files");
    const readiness = JSON.parse(fs.readFileSync(path.join(release, "readiness-contract.json")));
    assert.equal(readiness.customerReady, false); assert.match(readiness.macos, /Developer ID signing, notarization, and stapling/); assert.match(readiness.windows, /timestamped Authenticode/);
  }
  const unsafe = JSON.parse(JSON.stringify(contracts)); unsafe.packages[0].sources = ["../escape"];
  const unsafePath = path.join(tmp, "unsafe-contract.json"); fs.writeFileSync(unsafePath, JSON.stringify(unsafe));
  const result = spawnSync(process.execPath, [builder, "nucleus-sdk"], { cwd: root, encoding: "utf8", env: { ...process.env, NODE_ENV: "test", SOURCE_DATE_EPOCH: "1700000000", GP_COMPONENT_FIXTURE_SOURCE: tmp, GP_COMPONENT_CONTRACT_PATH: unsafePath } });
  assert.notEqual(result.status, 0, "path traversal rejected");
  console.log("PASS component package deterministic, coverage, traversal, readiness tests");
} finally {
  for (const output of outputs) fs.rmSync(output, { force: true });
  fs.rmSync(tmp, { recursive: true, force: true });
}