import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { patchApp, PAYLOAD, prepare, gitBlob } from "./prepare-mac-hub-governance-review.mjs";

const app = 'import HubProvisionPanel from "@/pages/HubProvisionPanel";\n            <Route path="/hub-provision-panel" component={HubProvisionPanel} />\n';
test("route integration adds only the required import and route", () => {
  const candidate = patchApp(app);
  assert.equal(candidate.split("\n").length, app.split("\n").length + 2);
  assert.ok(candidate.includes('import HubGovernance from "@/pages/HubGovernance";'));
  assert.ok(candidate.includes('path="/hub-governance" component={HubGovernance}'));
  assert.throws(() => patchApp(candidate), /already exists/);
  assert.throws(() => patchApp(app + app), /ambiguous/);
  assert.throws(() => patchApp("unsupported"), /missing/);
});
test("payload excludes all host, backend, auth, package and state mutations", () => {
  assert.equal(PAYLOAD.length, 20);
  assert.ok(PAYLOAD.every(p => p.startsWith("artifacts/guardian-qs/src/")));
  assert.ok(PAYLOAD.every(p => !/authContext|package|start\.sh|\.env|api-server/.test(p)));
});
test("baseline mismatch is rejected before creating output", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gp-gov-review-"));
  try {
    const base = path.join(root, "base");
    const target = path.join(base, "artifacts/guardian-qs/src/App.tsx");
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, app);
    const out = path.join(root, "out");
    assert.throws(() => prepare({ baselineDir: base, output: out }), /Baseline mismatch/);
    assert.ok(!fs.existsSync(out));
    assert.equal(gitBlob(Buffer.from("")), "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});