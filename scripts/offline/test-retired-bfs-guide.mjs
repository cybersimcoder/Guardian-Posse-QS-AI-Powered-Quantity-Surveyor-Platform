import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {hubApps} from "./check-full-hub-links.mjs";
import {check} from "./check-offline-frontend-boot.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const retired = "bfs-recruiter-guide-reference";

test("the deleted BFS reference is absent without retiring the recruiting product", () => {
  assert.equal(fs.existsSync(path.join(root, "artifacts", retired)), false);
  assert.ok(!hubApps.some(([id]) => id === retired));
  assert.ok(hubApps.some(([id]) => id === "kojie-talent-scout"));
});

test("browser qualification rejects a same-size inventory containing the retired guide", async t => {
  const records = fs.mkdtempSync(path.join(root, "generated-artifacts", "retired-guide-test-"));
  t.after(() => fs.rmSync(records, {recursive: true, force: true}));
  const frontends = hubApps.map(([id]) => ({id}));
  frontends[frontends.length - 1] = {id: retired};
  fs.writeFileSync(path.join(records, "report.json"), JSON.stringify({
    status: "FRONTEND_OFFLINE_BUILDS_COMPLETED_NOT_ACCEPTED", frontends,
  }));
  await assert.rejects(check(records), /CURRENT_FRONTEND_INVENTORY_BUILDS_REQUIRED/);
});
