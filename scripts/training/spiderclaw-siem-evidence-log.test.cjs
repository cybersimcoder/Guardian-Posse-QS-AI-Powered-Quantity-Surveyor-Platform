const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawnSync } = require("node:child_process");

const cli = path.join(__dirname, "spiderclaw-siem-evidence-log.cjs");

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "siem-evidence-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const input = path.join(dir, "input.json"), log = path.join(dir, "workspace.scope.json");
  const time = Date.now();
  const at = offset => new Date(time + offset).toISOString();
  const routing = { workspace: "workspace", scope: "scope", ref: "ev-" + "a".repeat(32),
    sourceSha256: "b".repeat(64), observedAt: at(-3000), kind: "ROUTING_EVIDENCE" };
  const siem = { ...routing, ref: "ev-" + "c".repeat(32), sourceSha256: "d".repeat(64), kind: "SYNTHETIC_HUB_OBSERVATION" };
  const draft = { evidenceClass: "SYNTHETIC", windowStart: at(-5000), windowEnd: at(-1000), routing,
    siem, handoff: "QUEUED_REPORTED" };
  const run = (action, ...args) => spawnSync(process.execPath, [cli, action, dir, "workspace", "scope", ...args], { encoding: "utf8" });
  const record = data => { fs.writeFileSync(input, JSON.stringify(data)); return run("record", input); };
  const ok = result => { assert.equal(result.status, 0, result.stderr); return JSON.parse(result.stdout); };
  return { record, run, ok, draft, log };
}

test("records bounded metadata, does not turn overlap or queue into proof, and verifies the exact log head", t => {
  const { record, run, ok, draft, log } = fixture(t);
  const first = ok(record(draft));
  const firstBytes = fs.readFileSync(log);
  assert.equal(first.outcome, "POSSIBLE_ASSOCIATION");
  const second = ok(record({ ...draft, siem: null }));
  assert.equal(second.outcome, "SOURCE_UNAVAILABLE_OR_INCOMPLETE");
  assert.equal(ok(run("verify", second.sha256)).count, 2);
  assert.equal(JSON.parse(fs.readFileSync(log))[0].body.evidence.handoff, "QUEUED_REPORTED");
  fs.writeFileSync(log, firstBytes);
  assert.equal(run("verify", second.sha256).status, 1);
  assert.equal(ok(run("verify")).count, 1);
});

test("rejects wrong scope, raw material, synthetic-as-live, and unsupported receipt assertions without writing evidence", t => {
  const { record, run, ok, draft, log } = fixture(t);
  ok(record(draft));
  const bytes = fs.readFileSync(log);
  for (const invalid of [
    { ...draft, siem: { ...draft.siem, workspace: "another" } },
    { ...draft, siem: { ...draft.siem, rawMessage: "unapproved content" } },
    { ...draft, evidenceClass: "OPERATOR_SUPPLIED_METADATA" },
    { ...draft, handoff: "RECEIVER_ACCEPTED" },
  ]) {
    const denied = record(invalid);
    assert.equal(denied.status, 1);
    assert.doesNotMatch(denied.stderr, /unapproved content/);
    assert.deepEqual(fs.readFileSync(log), bytes);
  }
  fs.mkdirSync(`${log}.lock`);
  assert.equal(record(draft).status, 1);
  fs.rmdirSync(`${log}.lock`);
  const changed = JSON.parse(bytes);
  changed[0].body.evidence.outcome = "REFERENCE_LINKED";
  fs.writeFileSync(log, JSON.stringify(changed));
  assert.equal(run("verify").status, 1);
  assert.equal(record(draft).status, 1);
});
