import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const worker = new URL("../../../scripts/offline/mlx-lora-finetune.sh", import.meta.url).pathname;

// This deliberately substitutes Python: no MLX, real corpus or weight update.
function fixture(t, exitCode = "0") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jacob-lora-wrapper-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bin = path.join(root, "bin");
  const data = path.join(root, "approved training data");
  const model = path.join(root, "staged base model");
  const output = path.join(root, "adapter output");
  const argv = path.join(root, "python-arguments.txt");
  for (const folder of [bin, data, model]) fs.mkdirSync(folder);
  fs.writeFileSync(path.join(data, "train.jsonl"), '{"text":"synthetic fixture only"}\n');
  fs.writeFileSync(path.join(data, "valid.jsonl"), '{"text":"held-out synthetic fixture"}\n');
  fs.writeFileSync(path.join(bin, "python3"),
    '#!/bin/sh\nprintf "%s\\n" "$@" > "$LORA_ARGV_FILE"\nexit "$LORA_TEST_EXIT"\n', { mode: 0o700 });
  return {
    model, data, output, argv,
    run(args) {
      return spawnSync("/bin/bash", [worker, ...args], {
        encoding: "utf8", timeout: 10000,
        env: { PATH: `${bin}:/usr/bin:/bin`, LORA_ARGV_FILE: argv, LORA_TEST_EXIT: exitCode },
      });
    },
  };
}

const skipOnWindows = { skip: process.platform === "win32" ? "MLX LoRA wrapper requires POSIX bash on macOS" : false };

test("synthetic worker preserves spaced paths and exact LoRA training arguments", skipOnWindows, t => {
  const f = fixture(t);
  const result = f.run(["--model", f.model, "--data", f.data, "--iters", "2",
    "--batch-size", "1", "--learning-rate", "0.00001", "--out", f.output]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(fs.readFileSync(f.argv, "utf8").trimEnd().split("\n"), [
    "-m", "mlx_lm.lora", "--model", f.model, "--train", "--data", f.data,
    "--iters", "2", "--batch-size", "1", "--learning-rate", "0.00001", "--adapter-path", f.output,
  ]);
});

test("MLX failure propagates and cannot print a successful adapter message", skipOnWindows, t => {
  const f = fixture(t, "19");
  const result = f.run(["--model", f.model, "--data", f.data, "--out", f.output]);
  assert.equal(result.status, 19);
  assert.doesNotMatch(result.stdout, /done\. Adapter written/);
});

test("missing training data blocks before Python is invoked", skipOnWindows, t => {
  const f = fixture(t);
  fs.rmSync(path.join(f.data, "train.jsonl"));
  const result = f.run(["--model", f.model, "--data", f.data]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /train\.jsonl not found/);
  assert.equal(fs.existsSync(f.argv), false);
});

test("missing required options and unsupported arguments never invoke Python", skipOnWindows, t => {
  for (const args of [[], ["--unknown"], ["--model"]]) {
    const f = fixture(t);
    assert.notEqual(f.run(args).status, 0);
    assert.equal(fs.existsSync(f.argv), false);
  }
});
