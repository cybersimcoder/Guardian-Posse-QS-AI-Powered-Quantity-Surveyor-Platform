import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";

const root = new URL("../../../", import.meta.url);
const read = relative => fs.readFileSync(new URL(relative, root), "utf8");
const source = "docs/offline-edition/DAILY_OPERATOR_SOP.md";

test("distributed daily operator SOP exactly matches the maintained document and checksum", () => {
  const original = read(source);
  const distributed = read("artifacts/guardianposse-grid/public/field-toolkit/DAILY-OPERATOR-SOP.md");
  assert.equal(distributed, original);
  const manifest = JSON.parse(read("artifacts/guardianposse-grid/public/field-toolkit/hub-workflow-checksums.json"));
  assert.equal(manifest.files["DAILY-OPERATOR-SOP.md"], createHash("sha256").update(original).digest("hex"));
});

test("daily command blocks use installed startup and bounded observation, never installation or destructive recovery", () => {
  const blocks = [...read(source).matchAll(/```sh\n([\s\S]*?)```/g)].map(match => match[1].trim());
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0], "bash scripts/offline/start.sh");
  assert.match(blocks[1], /hub-workflow\.mjs verify --root "\$PWD" --profile mac-hub --json/);
  assert.match(blocks[2], /launchctl list.*awk/);
  assert.equal(blocks[3], '/bin/launchctl kickstart "gui/$(/usr/bin/id -u)/com.guardianposse.hub"');
  for (const block of blocks) {
    assert.doesNotMatch(block, /install\.sh|install-mac|prepare-mac|git pull|killall|rm -|kickstart -k|--keep-running-not-ready/);
  }
  assert.match(read("scripts/offline/configure-mac-hub-startup.cjs"), /const HUB = "com\.guardianposse\.hub"/);
  assert.match(read("scripts/offline/start.sh"), /trap cleanup EXIT/);
  assert.match(read("scripts/offline/start.sh"), /trap 'exit 143' TERM/);
});

test("production operator procedure retains authorization, offline, recovery and handover boundaries", () => {
  const document = read(source);
  for (const required of [
    "Startup method: A", "never both", "one controlled attempt", "F10",
    "wrong identity", "separate current scoped authorization", "Never backdate",
    "cloud sign-in", "Operating scenario", "planned shutdown", "backup RPO",
  ]) assert.ok(document.toLowerCase().includes(required.toLowerCase()), required);
});
