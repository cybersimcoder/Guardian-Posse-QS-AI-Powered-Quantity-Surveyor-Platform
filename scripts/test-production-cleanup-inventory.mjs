import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { inventory, renderInventory } from "./production-cleanup-inventory.mjs";

function fixture(fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "cleanup-inventory-"));
  const tracked = [];
  const write = (relative, content, saved = true) => {
    fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
    fs.writeFileSync(path.join(root, relative), content);
    if (saved) tracked.push(relative);
  };
  try { fn({ root, tracked, write }); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test("inventory preserves uploads, required sources, reports and release files", () => fixture(({ root, tracked, write }) => {
  write("attached_assets/Screenshot-unused.png", "owner image", false);
  write("attached_assets/Screenshot-used.png", "runtime image", false);
  write("attached_assets/records.xlsx", "retained data", false);
  write(".agents/outputs/report.json", "historical report");
  write("docs/manual.md", "manual input");
  write("scripts/source.mjs", 'const asset = "Screenshot-used.png";');
  write("scripts/offline/build-operator-manual.py", 'MASTER = "docs/manual.md"\n');
  write("desktop/lsoa-agent/release/app.zip", "release");
  write("desktop/lsoa-agent/release/mac-arm64/many-files", "staging not inventoried");
  const report = inventory({ workspace: root, tracked });
  assert.equal(report.readOnly, true);
  assert.equal(report.scan.complete, true);
  assert.deepEqual(report.reviewCandidates, ["attached_assets/Screenshot-unused.png"]);
  assert.deepEqual(report.manualInputs, ["docs/manual.md"]);
  assert.equal(report.files.find(f => f.path.endsWith("Screenshot-used.png")).disposition, "retain-referenced");
  assert.equal(report.groups["native-release"].files, 1);
  assert.equal(report.groups["retained-output"].files, 1);
  assert.equal(fs.readFileSync(path.join(root, "attached_assets/Screenshot-unused.png"), "utf8"), "owner image");
  assert.equal(fs.readFileSync(path.join(root, ".agents/outputs/report.json"), "utf8"), "historical report");
}));

test("bounded scans disclose skipped content and never call it safe to delete", () => fixture(({ root, tracked, write }) => {
  write("attached_assets/Screenshot-one.png", "image", false);
  write("scripts/large.mjs", "Screenshot-one.png".repeat(10));
  const report = inventory({ workspace: root, tracked, maxFileBytes: 5 });
  assert.equal(report.scan.complete, false);
  assert.equal(report.scan.omissions[0].reason, "reference-byte-budget");
  assert.equal(report.files[0].disposition, "retain-pending-owner-review");
}));

test("linked upload roots and linked source readers cannot escape the workspace", () => fixture(({ root, tracked, write }) => {
  write("outside/secret.txt", "not an input");
  fs.symlinkSync(path.join(root, "outside"), path.join(root, "attached_assets"));
  const report = inventory({ workspace: root, tracked: [] });
  assert.equal(report.files.length, 0);
  assert.equal(report.scan.complete, false);
}));

test("candidate count and elapsed-time budgets are explicit", () => fixture(({ root, tracked, write }) => {
  write("attached_assets/Screenshot-one.png", "one", false);
  write("attached_assets/Screenshot-two.png", "two", false);
  const limited = inventory({ workspace: root, tracked, maxCandidates: 1 });
  assert.equal(limited.files.length, 1);
  assert.equal(limited.scan.complete, false);
  assert.equal(inventory({ workspace: root, tracked, maxMilliseconds: 0 }).files.length, 0);
}));

test("self-contained review output escapes filenames and includes no executable controls", () => fixture(({ root, tracked, write }) => {
  write("attached_assets/Screenshot-<script>.png", "image", false);
  const html = renderInventory(inventory({ workspace: root, tracked }));
  assert.ok(html.includes("Screenshot-&lt;script&gt;.png"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("No owner files deleted"));
  assert.ok(!html.includes("<form"));
}));
