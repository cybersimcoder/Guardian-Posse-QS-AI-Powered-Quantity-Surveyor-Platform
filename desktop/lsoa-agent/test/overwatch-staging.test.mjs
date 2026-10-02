import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const dist = fileURLToPath(new URL("../dist/", import.meta.url));

test("staged native Overwatch module resolves from a dist-only tree outside the workspace", async (t) => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "lsoa-overwatch-dist-only-"));
  t.after(() => rm(temp, { recursive: true, force: true }));

  const stagedNames = [
    "overwatch.js",
    "cyber-overwatch.cjs",
    "cyber-overwatch.sha256.json",
  ];
  for (const name of stagedNames) {
    await copyFile(path.join(dist, name), path.join(temp, name));
  }

  const entryBytes = await readFile(path.join(temp, "cyber-overwatch.cjs"));
  const canonicalBytes = await readFile(require.resolve("@workspace/cyber-overwatch"));
  const metadata = JSON.parse(await readFile(path.join(temp, "cyber-overwatch.sha256.json"), "utf8"));
  assert.deepEqual(entryBytes, canonicalBytes);
  assert.equal(metadata.package, "@workspace/cyber-overwatch");
  assert.equal(metadata.sourceEntry, "index.cjs");
  assert.equal(metadata.stagedEntry, "cyber-overwatch.cjs");
  assert.equal(metadata.checksumAlgorithm, "sha256");
  assert.equal(metadata.sha256, createHash("sha256").update(entryBytes).digest("hex"));

  const isolatedRequire = `const { createOverwatchService } = require(${JSON.stringify(path.join(temp, "overwatch.js"))});
const service = createOverwatchService({ platform: process.platform });
const catalog = service.getCatalog();
if (catalog.schemaVersion !== "gp-overwatch-catalog/v1") throw new Error("Staged catalog was not loaded.");
process.stdout.write(catalog.checksum);`;
  const result = spawnSync(process.execPath, ["-e", isolatedRequire], {
    cwd: temp,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^[a-f0-9]{64}$/);
  assert.equal(require.resolve("@workspace/cyber-overwatch").split(path.sep).at(-1), "index.cjs");
});