import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

test("cloud inventory is explicit and never substitutes for native artifact verification", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cloud-inventory-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (p, bytes) => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.writeFileSync(path.join(root, p), bytes); };
  for (const p of ["scripts/generate-sovereign-package-integrity.mjs", "scripts/lib/file-digest.mjs"])
    put(p, fs.readFileSync(new URL("../../" + p, import.meta.url)));
  put("artifacts/api-server/dist/index.mjs", "// synthetic fixture");
  put("artifacts/ai-governance-evidence/dist/public/index.html", "<p>fixture</p>");
  put("lib/nucleus-sdk/dist/index.js", "// fixture");
  const integrity = "artifacts/api-server/src/data/shared.json";
  put("artifacts/api-server/src/data/sovereign-package-manifest.json", JSON.stringify({
    sharedRuntimeDeliveryIntegrityPath: integrity,
    components: [{ id: "native-fixture", deliveryIntegrity: { artifacts: [{ path: "native-missing.zip", sha256: "0".repeat(64) }] } }],
  }));
  const run = (...args) => execFileSync(process.execPath, ["scripts/generate-sovereign-package-integrity.mjs", ...args], { cwd: root, stdio: "pipe" });
  assert.throws(() => run(), /missing or unsafe artifact/);
  run("--cloud-only");
  const receipt = JSON.parse(fs.readFileSync(path.join(root, integrity)));
  assert.equal(receipt.deliveryScope, "cloud-shared-runtime-only");
  assert.equal(receipt.nativeArtifactsChecked, false);
  run("--cloud-only", "--check");
  assert.throws(() => run("--check"), /missing or unsafe artifact/);
  put("lib/nucleus-sdk/dist/index.js", "// tampered fixture");
  assert.throws(() => run("--cloud-only", "--check"), /stale|differ|match|changed/i);
});
