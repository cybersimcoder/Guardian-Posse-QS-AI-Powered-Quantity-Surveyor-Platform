"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const renderer = require("./render-mac-telemetry-resilience-qualification.cjs");
test("resilience review preserves keep-running authority and includes no executable controls", () => {
  const html = renderer.render(), text = renderer.instructions();
  assert.ok(html.includes("KEEP HUB RUNNING"));
  assert.ok(text.includes("Current authority: keep Hub running"));
  for (const tag of ["<button", "<textarea", "<script", "<form"]) assert.ok(!html.includes(tag));
  assert.equal(renderer.sections.length, 6);
});
test("file-backed synthetic checks never become reboot, Keychain or live receiver acceptance", () => {
  const text = renderer.instructions();
  for (const phrase of ["synthetic process-reopen checks", "Physical outage qualification and physical reboot qualification remain",
    "NOT_RUN / NOT_VERIFIED", "not Mac reboot, Keychain, launchd", "Every network call is replaced",
    "Current metadata-only observers intentionally do not expose durable sequence"]) assert.ok(text.includes(phrase), phrase);
});
test("all native experiments require independent authority and exact reversible scope", () => {
  const text = renderer.instructions();
  for (const phrase of ["NOT_READY for a hosted-outage test", "separate approval for the controlled Hub stop/start",
    "Reboot requires its own maintenance-window approval", "exact mechanism", "Do not unplug the Mac",
    "do not cause\nduplicate receiver effects", "Pending older events may replay", "No reenrollment",
    "User-session startup is not pre-login boot service acceptance"]) assert.ok(text.includes(phrase), phrase);
});
test("abrupt-shutdown lock refusal is a visible recovery limitation, never a cleanup instruction", () => {
  const text = renderer.instructions();
  for (const phrase of ["EEXIST before making any network request", "NOT_QUALIFIED", "no stale-lock remover",
    "Do not delete a writer lock", "not a power-failure", "safe refusal, not automatic recovery"]) assert.ok(text.includes(phrase), phrase);
});
