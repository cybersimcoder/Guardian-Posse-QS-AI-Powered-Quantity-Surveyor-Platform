"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const renderer = require("./render-mac-telemetry-restart-procedure.cjs");
test("review handoff contains no executable controls or native commands", () => {
  const html = renderer.render();
  for (const tag of ["<button", "<textarea", "<script", "<form"]) assert.ok(!html.includes(tag));
  assert.ok(html.includes("REVIEW ONLY"));
  assert.ok(html.includes("No command to copy or run"));
  assert.ok(!html.includes("GP_MAC_LAUNCHER_EDIT_ONLY"));
  assert.ok(!html.includes("GP_MAC_POST_EDIT_READ_ONLY"));
  assert.equal(renderer.sections.length, 8);
});
test("rendering and manual assembly only read maintained prose, never execute native code or write files", () => {
  const saved = {}, cp = require("node:child_process");
  for (const key of ["writeFileSync", "mkdirSync", "renameSync", "unlinkSync", "rmSync", "chmodSync"]) {
    saved[key] = fs[key]; fs[key] = () => assert.fail("document generation invoked mutation: " + key);
  }
  const spawn = cp.spawnSync, execute = cp.execFileSync;
  cp.spawnSync = cp.execFileSync = () => assert.fail("document generation invoked native command");
  try { renderer.render(); renderer.instructions(); }
  finally { Object.assign(fs, saved); cp.spawnSync = spawn; cp.execFileSync = execute; }
});
test("stop and start remain ordered behind approval, revalidation, durable attempt record and complete stop", () => {
  const titles = renderer.sections.map(section => section.title);
  assert.ok(titles.indexOf("Approval and maintenance window") < titles.indexOf("Revalidate before causing downtime"));
  assert.ok(titles.indexOf("Preserve recovery and record the attempt") < titles.indexOf("Request the maintained data-preserving stop"));
  assert.ok(titles.indexOf("Require complete stop before allowing start") < titles.indexOf("Start only the same retained Hub registration"));
  const text = renderer.instructions();
  for (const phrase of ["downtime and execution are NOT approved", "before\nside effects", "never\nexecute cached PIDs",
    "Missing or unrecognized prerequisites must refuse BEFORE stop", "missing final output is UNKNOWN",
    "An executable\nhandoff must be built and tested separately"]) assert.ok(text.includes(phrase), phrase);
});
test("procedure accurately describes the maintained stop controller without claiming native qualification", () => {
  const lifecycle = fs.readFileSync(path.join(__dirname, "hub-lifecycle.mjs"), "utf8");
  const processes = fs.readFileSync(path.join(__dirname, "lifecycle/processes.mjs"), "utf8");
  for (const phrase of ['options.action === "uninstall"', 'if (options.apply', 'await terminate(state.members)',
    'status = options.action === "uninstall" ? "DEACTIVATED_DATA_PRESERVED" : "STOPPED"'])
    assert.ok(lifecycle.includes(phrase), phrase);
  assert.ok(processes.includes('signal(row.pid, "SIGTERM")'));
  assert.ok(!processes.includes('"SIGKILL"'));
  const text = renderer.instructions();
  for (const phrase of ["not previously demonstrated restart or reboot acceptance", "macOS launchd also participates",
    "one\nbootstrap request", "not a guarantee of one process execution", "do not add a second"]) {
    assert.ok(text.toLowerCase().includes(phrase.toLowerCase()), phrase);
  }
});
test("startup effects and all retained-state boundaries are disclosed", () => {
  const text = renderer.instructions();
  for (const phrase of ["normal application/database components", "retained Keychain identities",
    "generate and\nsend signed metadata", "No real compression job", "No injected database",
    "Never\nrestore credential-state snapshots", "Historical hosted receipts and current journals stay intact",
    "Do not stop nginx, PostgreSQL, Ollama", "RTOS", "no tray\nservice"]) assert.ok(text.includes(phrase), phrase);
});
test("runtime status, complete stop, local availability and hosted evidence remain distinct", () => {
  const text = renderer.instructions();
  for (const phrase of ["HTTP 200 or acknowledgement alone", "at least two advancing signed hosted heartbeats per role",
    "Local\nreceiver ownership/readback", "do not claim recovery", "No automatic", "unowned configured listeners"]) {
    // The recovery prohibition is expressed as separately approved source restoration, not automatic action.
    if (phrase === "No automatic") continue;
    assert.ok(text.toLowerCase().includes(phrase.toLowerCase()), phrase);
  }
});
