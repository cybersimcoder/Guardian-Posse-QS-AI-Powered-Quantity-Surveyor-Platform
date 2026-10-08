import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { renderHandoff } from "./render-mac-codebook-source-handoff.mjs";

const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
test("delivered handoff embeds an exact isolated source ZIP with all ESM dependencies", t => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "gp-codebook-handoff-test-"));
  t.after(() => fs.rmSync(temporary, { recursive: true, force: true }));
  const result = renderHandoff({ output: path.join(temporary, "handoff.html") });
  assert.equal(result.archiveDigest, hash(result.archive));
  assert.equal(path.basename(result.archivePath), result.archiveName);
  assert.deepEqual(fs.readFileSync(result.archivePath), result.archive);
  assert.equal(result.manifest.productionReady, false);
  assert.equal(result.manifest.signature, "NOT_PROVIDED");
  const html = fs.readFileSync(result.output, "utf8");
  assert.ok(html.includes(`data:application/zip;base64,${result.archive.toString("base64")}`));
  assert.ok(html.includes(result.archiveDigest));
  assert.ok(html.includes("Unsigned source for operator review"));
  assert.ok(html.includes("use the separate ZIP download instead"));
  assert.ok(!result.manifest.files.some(file => /(?:^|\/)(?:\.env|node_modules|state|private-key)(?:\/|$)/.test(file.name)));
  const syntax = spawnSync("/bin/bash", ["-n"], { input: result.command, encoding: "utf8" });
  assert.equal(syntax.status, 0, syntax.stderr);
  assert.ok(!/\b(?:sudo|curl|wget|launchctl|pnpm|npm|git)\b/.test(result.command));
  const zip = path.join(temporary, "snapshot.zip");
  fs.writeFileSync(zip, result.archive);
  const unpack = spawnSync("python3", ["-c",
    "import sys,zipfile\nwith zipfile.ZipFile(sys.argv[1]) as z:z.extractall(sys.argv[2])",
    zip, temporary], { encoding: "utf8" });
  assert.equal(unpack.status, 0, unpack.stderr);
  const root = path.join(temporary, "gp-nucleus-codebook-tools");
  for (const file of result.manifest.files) {
    const bytes = fs.readFileSync(path.join(root, file.name));
    assert.equal(bytes.length, file.bytes);
    assert.equal(hash(bytes), file.sha256);
  }
  assert.equal(hash(fs.readFileSync(path.join(root, "source-manifest.json"))), result.snapshotDigest);
  for (const tool of ["mac-hub-codebook.mjs", "publish-nucleus-codebook.mjs"]) {
    // Run from a different cwd, with no original monorepo packages.
    const help = spawnSync(process.execPath, [path.join(root, "scripts/offline", tool), "--help"], {
      cwd: temporary, encoding: "utf8",
    });
    assert.equal(help.status, 0, help.stderr);
    assert.match(help.stdout, /Usage:/);
  }
  const gate = spawnSync(process.execPath, [path.join(root, "scripts/offline/mac-hub-codebook.mjs"),
    "--approval-id", "test-declared-approval", "--out", path.join(temporary, "candidate")], {
    cwd: temporary, encoding: "utf8",
  });
  assert.notEqual(gate.status, 0);
  assert.match(gate.stderr, /native Apple Silicon/);
  assert.equal(fs.existsSync(path.join(temporary, "candidate")), false);
  const second = renderHandoff({ output: path.join(temporary, "handoff-again.html") });
  assert.equal(second.archiveDigest, result.archiveDigest);
});
