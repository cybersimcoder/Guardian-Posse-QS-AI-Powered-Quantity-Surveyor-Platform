#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { census, compareCensus } from "./bundle-census.mjs";

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "bundle-census-"));
const write = (name, content) => {
  const file = path.join(workspace, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
try {
  write("artifacts/demo/dist/index.mjs", "run");
  write("artifacts/demo/dist/node_modules/pkg/index.js", "dependency");
  write("artifacts/demo/dist/data/records.csv", "csv");
  write("artifacts/demo/dist/bin/linux-arm64.payload", "target");
  write("artifacts/demo/dist/.cache/ignored.bin", "must not count");
  write(".git/ignored", "must not count");
  fs.symlinkSync(os.tmpdir(), path.join(workspace, "artifacts/demo/dist/outside-link"));

  const first = census({ workspace, roots: ["artifacts/demo/dist"] });
  const second = census({ workspace, roots: ["artifacts/demo/dist"] });
  assert.deepEqual(first, second, "identical input produces byte-for-byte equivalent report data");
  assert.equal(JSON.stringify(first), JSON.stringify(second), "JSON serialization is deterministic");
  assert.equal(first.total.bytes, 3 + 10 + 3 + 6);
  assert.equal(first.categories.runtime.bytes, 3);
  assert.equal(first.categories.dependency.bytes, 10);
  assert.equal(first.categories["static-data"].bytes, 3);
  assert.equal(first.categories["target-specific-payload"].bytes, 6);
  assert.equal(first.total.bytes, Object.values(first.categories).reduce((sum, item) => sum + item.bytes, 0));
  assert.equal(first.largestContributors.some((item) => item.path.includes("outside-link")), false, "symlinks are never followed");
  assert.equal(first.largestContributors.some((item) => item.path.includes(".cache")), false, "caches are excluded");
  assert.throws(() => census({ workspace, roots: ["../"] }), /escapes workspace/);

  write("artifacts/demo/dist/extra.bin", "more");
  const after = census({ workspace, roots: ["artifacts/demo/dist"] });
  const comparison = compareCensus(first, after);
  assert.equal(comparison.total.delta, 4);
  assert.equal(comparison.targets[0].delta, 4);
  process.stdout.write("bundle census tests passed\n");
} finally {
  fs.rmSync(workspace, { recursive: true, force: true });
}