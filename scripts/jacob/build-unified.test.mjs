import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { MODULE_IDS } from "./module-ids.mjs";

test("the normal build excludes only the ten retired frontend wrappers", () => {
  const command = JSON.parse(execFileSync(process.execPath, [
    new URL("./build-unified.mjs", import.meta.url).pathname, "--print-command",
  ], { encoding: "utf8" }));
  assert.deepEqual(command.slice(-2), ["run", "build"]);
  assert.deepEqual(command.filter(arg => arg.startsWith("!@workspace/")).sort(),
    MODULE_IDS.map(id => `!@workspace/${id}`).sort());
  assert.ok(!command.includes("!@workspace/guardian-qs"));
  assert.ok(!command.includes("!@workspace/api-server"));
  assert.ok(!command.includes("!@workspace/jacob-shell"));
});
