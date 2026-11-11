"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), { spawnSync } = require("node:child_process");
const { createRequire } = require("node:module");
const guide = require("./render-mac-hub-private-review-guide.cjs");
const binding = require("../../exports/mac-hub/mac-hub-exact-archive-binding.json");
const observation = { schema: "gp.mac-hub.archive-review-inventory.v1", reportedArtifactHashesMatch: true,
  clusterFingerprint: binding.clusterFingerprint, databaseFingerprint: binding.databaseFingerprint,
  routineAndTriggerPolicy: { routineCount: 3, triggerCount: 22 } };
test("guide binds exact files and rejects mismatched prior observation", () => {
  for (const patch of [{ reportedArtifactHashesMatch: false }, { clusterFingerprint: "a".repeat(64) },
    { databaseFingerprint: "b".repeat(64) }, { routineAndTriggerPolicy: { routineCount: 4, triggerCount: 22 } }])
    assert.throws(() => guide.build(binding, { ...observation, ...patch }));
  const result = guide.build(binding, observation);
  assert.equal(result.template.status, "NOT_REVIEWED");
  assert.equal(result.template.restoreApproval, "NOT_GRANTED_BY_THIS_REPORT");
  assert.equal(result.template.acceptedRecovery, "NOT_VERIFIED");
  assert.equal(result.template.hashesMatchBeforeAndAfterReview, false);
  assert.equal(result.template.qualifiedReviewerPerformedReview, false);
});
test("copy commands parse without execution and contain only hashing/local pager scope", () => {
  const result = guide.build(binding, observation);
  for (const command of [result.hashCommand, result.viewCommand]) {
    assert.equal(spawnSync("bash", ["-n"], { input: command, encoding: "utf8" }).status, 0);
    assert.doesNotMatch(command, /\b(?:sudo|psql|pg_restore|pg_dump|createdb|dropdb|curl|tee)\b|>>/);
    assert.match(command, /GuardianPosseHub-recovery\/backup_[a-f0-9]{24}/);
  }
  assert.match(result.viewCommand, /env -i/);
  assert.match(result.viewCommand, /LESSSECURE=1 LESSHISTFILE=\/dev\/null/);
  assert.match(result.viewCommand, /\/usr\/bin\/less -N \+222/);
  assert.equal((result.hashCommand.match(/"\$HOME/g) || []).length, 3);
});
test("guide covers private functions, all trigger groups and remaining executable schema without claiming approval", () => {
  const html = guide.render(binding, observation);
  for (const text of ["235–242", "249–256", "19 dependent triggers", "2 dependent triggers",
    "14 types", "621 defaults", "636 indexes", "1,029 constraints", "291 foreign-key",
    "logical separation, not an OS", "Do not run the extracted schema in psql",
    "Data recovery remains a later verification step"]) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /<(?:script|link|img)[^>]+(?:src|href)=/i);
  assert.doesNotMatch(html, /localStorage|sessionStorage|fetch\(/);
});
test("all Copy buttons and manual fallbacks preserve exact read-only commands/report", async () => {
  const { JSDOM } = createRequire(process.cwd() + "/artifacts/guardian-qs/package.json")("jsdom");
  const dom = new JSDOM(guide.render(binding, observation), { runScripts: "dangerously", url: "https://local.example/" });
  let copied;
  Object.defineProperty(dom.window.navigator, "clipboard", { value: { writeText: async v => { copied = v; } } });
  const expected = guide.build(binding, observation);
  for (const [id, text] of [["hash", expected.hashCommand], ["view", expected.viewCommand],
    ["report", JSON.stringify(expected.template, null, 2) + "\n"]]) {
    dom.window.navigator.clipboard.writeText = async v => { copied = v; };
    dom.window.document.querySelector(`[data-copy="${id}"]`).click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(copied, text);
    dom.window.navigator.clipboard.writeText = async () => { throw Error("denied"); };
    dom.window.document.querySelector(`[data-copy="${id}"]`).click();
    await new Promise(resolve => setTimeout(resolve, 0));
    const box = dom.window.document.getElementById(id);
    assert.equal(box.selectionEnd - box.selectionStart, text.length);
  }
  dom.window.close();
});
