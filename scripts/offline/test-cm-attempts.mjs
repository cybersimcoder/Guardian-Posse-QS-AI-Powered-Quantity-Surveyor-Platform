import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { inspectCmAttempts, inspectCmAttemptFile } from "./verify-cm-attempts.mjs";

const command = fileURLToPath(new URL("./verify-cm-attempts.mjs", import.meta.url));
function fixture(outcome = "committed") {
  const a = { schema: "cm-attempt/v1", attemptId: randomUUID(), stage: "started",
    actorHash: "a".repeat(64), action: "cm.config-item.create", inputHash: "b".repeat(64),
    projectReferenceHash: "c".repeat(64), requestedAt: "2026-11-17T10:00:00.000Z",
    observedAt: "2026-11-17T10:00:00.001Z", httpStatus: null, outcome: "started",
    projectScopeVerified: false, primaryActionId: null };
  const terminal = { ...a, stage: "terminal", observedAt: "2026-11-17T10:00:00.002Z",
    httpStatus: outcome === "denied" ? 403 : outcome === "prior_commit_observed" ? 409
      : ["rolled_back", "unconfirmed"].includes(outcome) ? 503 : 200,
    outcome, projectScopeVerified: outcome !== "denied",
    primaryActionId: ["committed", "rolled_back", "prior_commit_observed"].includes(outcome) ? `cm_${"d".repeat(48)}` : null };
  return { schema: "gp.cm-attempt-export.v1", rows: [
    { id: 10, eventType: "cm.attempt.started", method: "POST", statusCode: 200,
      metadata: { chain: { stream: "cm-attempts", schemaVersion: 1 }, cmAttempt: a } },
    { id: 14, eventType: "cm.attempt.terminal", method: "POST", statusCode: terminal.httpStatus,
      metadata: { ...(terminal.projectScopeVerified ? { projectId: 1 } : {}),
        chain: { stream: "cm-attempts", schemaVersion: 1 }, cmAttempt: terminal } },
  ] };
}
const start = b => b.rows[0].metadata.cmAttempt;
const terminal = b => b.rows[1].metadata.cmAttempt;
function fileTest(fn) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "cm-attempt-inspection-"));
  const file = path.join(directory, "evidence.json");
  try {
    fs.writeFileSync(file, JSON.stringify(fixture()));
    const digest = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
    fn({ directory, file, digest });
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
}

test("all terminal classifications remain observations, never authenticated business proof", () => {
  for (const outcome of ["committed", "denied", "not_dispatched", "rolled_back", "prior_commit_observed", "unconfirmed"]) {
    const result = inspectCmAttempts(fixture(outcome));
    assert.equal(result.status, outcome === "unconfirmed" ? "INCOMPLETE_OR_UNKNOWN" : "STRUCTURALLY_CONSISTENT_UNAUTHENTICATED");
    for (const flag of ["authenticated", "chainVerified", "primaryBusinessReceiptsVerified", "streamCompletenessVerified", "releaseReady"])
      assert.equal(result[flag], false);
    assert.equal(result.attempts[0].observedOutcome, outcome);
  }
});
test("empty, missing start and missing terminal never become successful capture", () => {
  for (const rows of [[], fixture().rows.slice(0, 1), fixture().rows.slice(1)]) {
    const r = inspectCmAttempts({ schema: "gp.cm-attempt-export.v1", rows });
    assert.equal(r.status, "INCOMPLETE_OR_UNKNOWN");
  }
});
test("accepts each maintained action/method pair without treating audit row status 200 on a start as success", () => {
  const actions = [
    ["cm.config-item.create", "POST"], ["cm.config-item.update", "PATCH"],
    ["cm.config-item.delete", "DELETE"], ["cm.revision.create", "POST"],
    ["cm.baseline.create", "POST"], ["cm.baseline.approve", "POST"],
    ["cm.repository.create", "POST"], ["cm.repository.delete", "DELETE"],
    ["cm.repository.commit", "POST"], ["cm.repository.branch", "POST"], ["cm.repository.tag", "POST"],
  ];
  for (const [action, method] of actions) {
    const b = fixture(); for (const r of b.rows) { r.method = method; r.metadata.cmAttempt.action = action; }
    assert.equal(inspectCmAttempts(b).rowCount, 2);
    b.rows.pop(); assert.equal(inspectCmAttempts(b).attempts[0].observedOutcome, "unknown");
  }
});
test("interleaved attempts pair by UUID rather than adjacency or contiguous database IDs", () => {
  const first = fixture(), second = fixture("denied");
  second.rows[0].id = 11; second.rows[1].id = 16;
  first.rows = [first.rows[0], second.rows[0], first.rows[1], second.rows[1]];
  assert.equal(inspectCmAttempts(first).attempts.length, 2);
});
test("accepts preserved-null and legacy-default admission status without inventing completion", () => {
  for (const statusCode of [null, 200]) {
    const bundle = fixture();
    bundle.rows[0].statusCode = statusCode;
    assert.equal(inspectCmAttempts(bundle).status, "STRUCTURALLY_CONSISTENT_UNAUTHENTICATED");
    bundle.rows.pop();
    assert.equal(inspectCmAttempts(bundle).attempts[0].observedOutcome, "unknown");
  }
  const invalid = fixture();
  invalid.rows[0].statusCode = 201;
  assert.throws(() => inspectCmAttempts(invalid));
});
test("rejects mismatched actor, input, action, project reference or request timestamp", () => {
  for (const field of ["actorHash", "inputHash", "action", "projectReferenceHash", "requestedAt"]) {
    const b = fixture();
    terminal(b)[field] = field === "action" ? "cm.repository.create" : field === "requestedAt" ? "2026-11-17T09:00:00.000Z" : "e".repeat(64);
    assert.throws(() => inspectCmAttempts(b));
  }
});
test("rejects swapped, replayed and duplicate-stage rows, including case-variant attempt UUID", () => {
  const b = fixture();
  for (const rows of [[...b.rows].reverse(), [b.rows[0], b.rows[0]], [b.rows[1], { ...b.rows[1], id: 15 }]]) {
    assert.throws(() => inspectCmAttempts({ ...b, rows }));
  }
  const copy = structuredClone(b.rows[0]); copy.id = 12;
  copy.metadata.cmAttempt.attemptId = copy.metadata.cmAttempt.attemptId.toUpperCase();
  assert.throws(() => inspectCmAttempts({ ...b, rows: [b.rows[0], copy, b.rows[1]] }));
});
test("rejects malformed protocol fields, foreign streams, invalid scope and impossible stage semantics", () => {
  const mutations = [
    b => { b.schema = "foreign"; }, b => { b.rows[0].id = Number.MAX_SAFE_INTEGER + 1; },
    b => { b.rows[0].metadata.chain.stream = "governance"; },
    b => { start(b).schema = "cm-attempt/v2"; }, b => { start(b).attemptId = "not-uuid"; },
    b => { start(b).actorHash = "raw actor"; }, b => { start(b).stage = "finished"; },
    b => { b.rows[0].method = "DELETE"; }, b => { b.rows[0].eventType = "cm.attempt.terminal"; },
    b => { start(b).observedAt = "2026-02-30T10:00:00.001Z"; },
    b => { terminal(b).observedAt = "2026-11-17T09:00:00.001Z"; },
    b => { start(b).httpStatus = 200; }, b => { start(b).primaryActionId = `cm_${"d".repeat(48)}`; },
    b => { start(b).projectScopeVerified = true; }, b => { b.rows[0].metadata.projectId = 1; },
    b => { terminal(b).primaryActionId = randomUUID(); },
    b => { terminal(b).primaryActionId = null; }, b => { terminal(b).projectScopeVerified = false; },
    b => { b.rows[1].metadata.projectId = 0; }, b => { b.rows[1].statusCode = 503; },
    b => { terminal(b).httpStatus = b.rows[1].statusCode = 503; },
    b => { terminal(b).outcome = "prior_commit_observed"; },
    b => { terminal(b).outcome = "success"; }, b => { terminal(b).httpStatus = null; },
  ];
  for (const mutate of mutations) { const b = fixture(); mutate(b); assert.throws(() => inspectCmAttempts(b)); }
});
test("does not pretend forged envelope labels, rewritten checksums or removed whole pairs prove authenticity/completeness", () => {
  const b = fixture();
  for (const row of b.rows) row.metadata.integrity = { keyed: true, alg: "HMAC-SHA384", mac: "forged" };
  start(b).actorHash = terminal(b).actorHash = "e".repeat(64);
  const result = inspectCmAttempts(b);
  assert.equal(result.authenticated, false); assert.equal(result.chainVerified, false);
  assert.equal(result.streamCompletenessVerified, false);
});
test("rejects successful HTTP status on a rollback and primary action links without verified project scope", () => {
  const rollback = fixture("rolled_back");
  rollback.rows[1].statusCode = terminal(rollback).httpStatus = 200;
  assert.throws(() => inspectCmAttempts(rollback));
  const unscoped = fixture("unconfirmed");
  terminal(unscoped).primaryActionId = `cm_${"d".repeat(48)}`;
  terminal(unscoped).projectScopeVerified = false;
  delete unscoped.rows[1].metadata.projectId;
  assert.throws(() => inspectCmAttempts(unscoped));
});
test("bounds supplied record count", () => {
  assert.throws(() => inspectCmAttempts({ schema: "gp.cm-attempt-export.v1", rows: Array(10001).fill(null) }));
});
test("file reader requires exact independently retained byte checksum and refuses directories and symlinks", () => fileTest(({ directory, file, digest }) => {
  assert.equal(inspectCmAttemptFile(file, digest).inputSha256, digest);
  assert.throws(() => inspectCmAttemptFile(file, "0".repeat(64)));
  assert.throws(() => inspectCmAttemptFile(file, undefined));
  assert.throws(() => inspectCmAttemptFile(directory, digest));
  const link = path.join(directory, "link"); fs.symlinkSync(file, link);
  assert.throws(() => inspectCmAttemptFile(link, digest));
}));
test("CLI operates without database or key environment; exit 0 means structural consistency only", () => fileTest(({ file, digest }) => {
  const run = spawnSync(process.execPath, [command, file, "--expected-sha256", digest], { env: {}, encoding: "utf8", timeout: 5000 });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(JSON.parse(run.stdout).authenticated, false);
  assert.equal(fs.readFileSync(file, "utf8").includes("cm-attempt/v1"), true);
}));
test("CLI returns 2 for unknown and 1 for invalid without leaking input paths or private data", () => fileTest(({ file }) => {
  const b = fixture(); b.rows.pop(); fs.writeFileSync(file, JSON.stringify(b));
  const digest = createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  const run = spawnSync(process.execPath, [command, file, "--expected-sha256", digest], { env: {}, encoding: "utf8", timeout: 5000 });
  assert.equal(run.status, 2);
  fs.writeFileSync(file, "sensitive-malformed-input");
  const failed = spawnSync(process.execPath, [command, file, "--expected-sha256", digest], { env: {}, encoding: "utf8", timeout: 5000 });
  assert.equal(failed.status, 1);
  assert.equal(failed.stderr.includes(file), false);
  assert.equal(failed.stderr.includes("sensitive"), false);
}));
test("rejects oversized files and invalid UTF-8 even with matching byte pin", () => fileTest(({ file }) => {
  for (const bytes of [Buffer.alloc(16 * 1024 * 1024 + 1), Buffer.from([0xff])]) {
    fs.writeFileSync(file, bytes);
    const digest = createHash("sha256").update(bytes).digest("hex");
    assert.throws(() => inspectCmAttemptFile(file, digest));
  }
}));
test("import is inert and does not consume process arguments or set exit code", () => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e",
    `await import(${JSON.stringify(new URL("./verify-cm-attempts.mjs", import.meta.url).href)}); console.log(process.exitCode ?? 0)`],
  { env: {}, encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 0); assert.equal(result.stdout.trim(), "0"); assert.equal(result.stderr, "");
});
