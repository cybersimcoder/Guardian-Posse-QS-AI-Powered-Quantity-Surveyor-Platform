import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 16 * 1024 * 1024;
const MAX_ROWS = 10_000;
const hash = /^[a-f0-9]{64}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const methods = new Map([
  ["cm.config-item.create", "POST"], ["cm.config-item.update", "PATCH"],
  ["cm.config-item.delete", "DELETE"], ["cm.revision.create", "POST"],
  ["cm.baseline.create", "POST"], ["cm.baseline.approve", "POST"],
  ["cm.repository.create", "POST"], ["cm.repository.delete", "DELETE"],
  ["cm.repository.commit", "POST"], ["cm.repository.branch", "POST"],
  ["cm.repository.tag", "POST"],
]);
const outcomes = new Set(["denied", "not_dispatched", "committed", "rolled_back", "unconfirmed", "prior_commit_observed"]);
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const timestamp = value => typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const requireThat = condition => { if (!condition) throw Error("INVALID_CM_ATTEMPT_EVIDENCE"); };
const sameFields = ["actorHash", "action", "inputHash", "projectReferenceHash", "requestedAt"];

export function inspectCmAttempts(bundle) {
  requireThat(object(bundle) && bundle.schema === "gp.cm-attempt-export.v1"
    && Array.isArray(bundle.rows) && bundle.rows.length <= MAX_ROWS);
  const attempts = new Map();
  let previousId = 0;
  for (const row of bundle.rows) {
    requireThat(object(row) && Number.isSafeInteger(row.id) && row.id > previousId);
    previousId = row.id;
    const md = row.metadata;
    requireThat(object(md) && object(md.chain) && md.chain.stream === "cm-attempts"
      && md.chain.schemaVersion === 1 && object(md.cmAttempt));
    const a = md.cmAttempt;
    requireThat(a.schema === "cm-attempt/v1" && typeof a.attemptId === "string" && uuid.test(a.attemptId)
      && methods.has(a.action) && methods.get(a.action) === row.method
      && ["actorHash", "inputHash", "projectReferenceHash"].every(k => typeof a[k] === "string" && hash.test(a[k]))
      && timestamp(a.requestedAt) && timestamp(a.observedAt)
      && a.observedAt >= a.requestedAt && typeof a.projectScopeVerified === "boolean"
      && (a.primaryActionId === null || (typeof a.primaryActionId === "string" && /^cm_[a-f0-9]{48}$/.test(a.primaryActionId)))
      && (a.projectScopeVerified
        ? Number.isSafeInteger(md.projectId) && md.projectId > 0
        : md.projectId === undefined));
    requireThat(["started", "terminal"].includes(a.stage)
      && row.eventType === `cm.attempt.${a.stage}`);
    if (a.stage === "started") {
      // The reconciled writer preserves an unknown start status as null.
      // Older canonical chains defaulted this database field to 200. Neither
      // representation is a completed HTTP response or a business success.
      requireThat(a.httpStatus === null && (row.statusCode === null || row.statusCode === 200) && a.outcome === "started"
        && a.projectScopeVerified === false && a.primaryActionId === null);
    } else {
      requireThat(Number.isInteger(a.httpStatus) && a.httpStatus >= 100 && a.httpStatus <= 599
        && row.statusCode === a.httpStatus && outcomes.has(a.outcome));
      if (a.outcome === "denied") requireThat(a.httpStatus >= 400 && a.httpStatus < 500 && a.primaryActionId === null);
      if (a.outcome === "not_dispatched") requireThat(!(a.httpStatus >= 400 && a.httpStatus < 500) && a.primaryActionId === null);
      if (a.outcome === "committed") requireThat(a.httpStatus >= 200 && a.httpStatus < 300);
      if (a.outcome === "rolled_back") requireThat(a.httpStatus >= 400);
      if (a.outcome === "prior_commit_observed") requireThat(a.httpStatus === 409);
      if (a.primaryActionId !== null) requireThat(a.projectScopeVerified);
      if (["committed", "prior_commit_observed", "rolled_back"].includes(a.outcome))
        requireThat(a.projectScopeVerified && a.primaryActionId !== null);
    }
    const key = a.attemptId.toLowerCase();
    const pair = attempts.get(key) ?? {};
    requireThat(!pair[a.stage]);
    pair[a.stage] = { id: row.id, attempt: a };
    attempts.set(key, pair);
  }
  const results = [];
  for (const [attemptId, pair] of attempts) {
    const start = pair.started;
    const terminal = pair.terminal;
    if (start && terminal) {
      requireThat(start.id < terminal.id
        && sameFields.every(k => start.attempt[k] === terminal.attempt[k])
        && start.attempt.observedAt <= terminal.attempt.observedAt);
    }
    results.push({
      attemptId, startedReceiptId: start?.id ?? null, terminalReceiptId: terminal?.id ?? null,
      observedOutcome: terminal?.attempt.outcome ?? "unknown",
      gap: !start ? "missing_start" : !terminal ? "missing_terminal"
        : terminal.attempt.outcome === "unconfirmed" ? "unconfirmed_business_outcome" : null,
    });
  }
  const incomplete = !results.length || results.some(row => row.gap !== null);
  return {
    schema: "gp.cm-attempt-inspection.v1",
    status: incomplete ? "INCOMPLETE_OR_UNKNOWN" : "STRUCTURALLY_CONSISTENT_UNAUTHENTICATED",
    authenticated: false, chainVerified: false, primaryBusinessReceiptsVerified: false,
    streamCompletenessVerified: false, releaseReady: false,
    rowCount: bundle.rows.length, attempts: results,
    scope: "Supplied projections only. No HMAC/PQC verification, independent custody, tail anchor, transport delivery, or business-effect proof.",
  };
}

export function inspectCmAttemptFile(filename, expectedSha256) {
  requireThat(typeof expectedSha256 === "string" && hash.test(expectedSha256));
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    requireThat(stat.isFile() && stat.size <= MAX_BYTES);
    const bytes = Buffer.alloc(MAX_BYTES + 1);
    let count = 0;
    while (count < bytes.length) {
      const n = fs.readSync(fd, bytes, count, bytes.length - count, null);
      if (!n) break;
      count += n;
    }
    requireThat(count <= MAX_BYTES);
    const input = bytes.subarray(0, count);
    requireThat(createHash("sha256").update(input).digest("hex") === expectedSha256);
    return { ...inspectCmAttempts(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(input))),
      inputSha256: expectedSha256 };
  } finally {
    fs.closeSync(fd);
  }
}

if (process.argv[1] && path.basename(process.argv[1]) === "verify-cm-attempts.mjs"
    && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    requireThat(process.argv.length === 5 && process.argv[3] === "--expected-sha256");
    const result = inspectCmAttemptFile(process.argv[2], process.argv[4]);
    console.log(JSON.stringify(result));
    process.exitCode = result.status === "INCOMPLETE_OR_UNKNOWN" ? 2 : 0;
  } catch {
    console.error(JSON.stringify({ status: "INVALID_OR_UNAVAILABLE", authenticated: false,
      releaseReady: false, reason: "Check arguments, file availability, size, checksum and evidence structure; input contents withheld." }));
    process.exitCode = 1;
  }
}
