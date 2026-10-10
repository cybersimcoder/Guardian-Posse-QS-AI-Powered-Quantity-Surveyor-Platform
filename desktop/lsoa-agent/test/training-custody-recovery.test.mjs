import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { recoverTrainingWorkingInputs } = require("../dist/training.js");
test("crash recovery removes dedicated private working copies but not an original corpus", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "lsoa-recovery-"));
  try {
    const work = path.join(root, "work"), original = path.join(root, "original");
    await fs.mkdir(work, { mode: 0o700 }); await fs.mkdir(original, { mode: 0o700 });
    await fs.writeFile(path.join(original, "train.jsonl"), "owner original", { mode: 0o600 });
    const corpus = await fs.mkdtemp(path.join(work, "corpus-")); await fs.chmod(corpus, 0o700);
    await fs.writeFile(path.join(corpus, "train.jsonl"), "working copy", { mode: 0o600 });
    assert.equal(await recoverTrainingWorkingInputs(work), 1);
    assert.deepEqual(await fs.readdir(work), []);
    assert.equal(await fs.readFile(path.join(original, "train.jsonl"), "utf8"), "owner original");
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
test("crash recovery refuses symlinks and unknown files instead of deleting unrelated data", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "lsoa-recovery-deny-"));
  try {
    const work = path.join(root, "work"); await fs.mkdir(work, { mode: 0o700 });
    const corpus = await fs.mkdtemp(path.join(work, "corpus-")); await fs.chmod(corpus, 0o700);
    await fs.writeFile(path.join(corpus, "unrelated.txt"), "preserve me");
    await assert.rejects(recoverTrainingWorkingInputs(work), /Unknown files/);
    assert.equal(await fs.readFile(path.join(corpus, "unrelated.txt"), "utf8"), "preserve me");
    await fs.rm(corpus, { recursive: true }); await fs.symlink(root, path.join(work, "corpus-ABC123"));
    await assert.rejects(recoverTrainingWorkingInputs(work), /Unsafe/);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
