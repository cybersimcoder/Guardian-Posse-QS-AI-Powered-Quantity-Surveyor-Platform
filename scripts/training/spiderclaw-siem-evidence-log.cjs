#!/usr/bin/env node
// Offline metadata only. No network, privileged source access, or external writes.
const fs = require("node:fs");
const path = require("node:path");
const { createHash, randomUUID } = require("node:crypto");

const SCHEMA = "spiderclaw.siem-evidence-log.v1";
const TOKEN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const REF = /^(?:ev|rev)-[a-f0-9]{32}$/;
const HASH = /^[a-f0-9]{64}$/;
const MAX_INPUT = 4096;
const MAX_LOG = 4 * 1024 * 1024;
const MAX_ROWS = 1000;
const MAX_WINDOW = 24 * 60 * 60 * 1000;

function requireCondition(condition, message) { if (!condition) throw Error(message); }
function keys(value, names) {
  requireCondition(value && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key)),
  "Unexpected or missing metadata fields");
}
function matches(expression, value) { return typeof value === "string" && expression.test(value); }
function utc(value) {
  requireCondition(typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value),
    "Use canonical UTC timestamps with milliseconds");
  const time = Date.parse(value);
  requireCondition(Number.isFinite(time) && new Date(time).toISOString() === value, "Invalid UTC timestamp");
  return time;
}
const canonical = value => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value);
};
const digest = value => createHash("sha256").update(canonical(value)).digest("hex");

function normalize(input, workspace, scope, now) {
  keys(input, ["evidenceClass", "windowStart", "windowEnd", "routing", "siem", "handoff"]);
  requireCondition(["SYNTHETIC", "OPERATOR_SUPPLIED_METADATA"].includes(input.evidenceClass), "Unsupported evidence class");
  requireCondition(["NOT_EXPORTED", "QUEUED_REPORTED", "UNKNOWN"].includes(input.handoff), "Receiver acceptance cannot be recorded by this pilot");
  const start = utc(input.windowStart), end = utc(input.windowEnd);
  requireCondition(start < end && end - start <= MAX_WINDOW && end <= now, "Window must be in the past and at most 24 hours");
  const view = (entry, hub) => {
    keys(entry, ["workspace", "scope", "ref", "sourceSha256", "observedAt", "kind"]);
    requireCondition(entry.workspace === workspace && entry.scope === scope, "Source scope mismatch; nothing was logged");
    requireCondition(matches(REF, entry.ref) && matches(HASH, entry.sourceSha256), "Use opaque source reference and full SHA-256");
    requireCondition(hub
      ? ["HUB_AUDIT_OBSERVATION", "SYNTHETIC_HUB_OBSERVATION"].includes(entry.kind)
      : entry.kind === "ROUTING_EVIDENCE", "Wrong evidence source");
    if (hub) requireCondition((entry.kind === "SYNTHETIC_HUB_OBSERVATION") === (input.evidenceClass === "SYNTHETIC"),
      "Synthetic SIEM observations cannot be recorded as live evidence");
    requireCondition(utc(entry.observedAt) <= now, "Observation timestamp is in the future");
    return entry;
  };
  const routing = view(input.routing, false);
  const siem = input.siem === null ? null : view(input.siem, true);
  const inWindow = entry => start <= utc(entry.observedAt) && utc(entry.observedAt) <= end;
  const overlapping = now - end <= MAX_WINDOW && siem && inWindow(routing) && inWindow(siem);
  return {
    ...input, routing, siem,
    outcome: overlapping ? "POSSIBLE_ASSOCIATION" : "SOURCE_UNAVAILABLE_OR_INCOMPLETE",
    nextReview: overlapping ? "CHECK_APPROVED_CHANGE_RECORD_OR_VERIFIED_COMMON_REFERENCE" : "CHECK_SOURCE_COVERAGE_AND_FRESHNESS",
  };
}

function verify(entries, workspace, scope) {
  requireCondition(Array.isArray(entries) && entries.length > 0 && entries.length <= MAX_ROWS, "Invalid log length");
  let previous = null, lastTime = -Infinity;
  for (const [index, item] of entries.entries()) {
    keys(item, ["body", "sha256"]);
    const { body, sha256 } = item;
    keys(body, ["schema", "sequence", "previous", "workspace", "scope", "recordedAt", "evidence"]);
    requireCondition(body.schema === SCHEMA && body.sequence === index + 1 && body.previous === previous &&
      body.workspace === workspace && body.scope === scope && sha256 === digest(body), "Log scope, sequence or checksum mismatch");
    const time = utc(body.recordedAt);
    requireCondition(time >= lastTime, "Log clock moved backwards");
    const { outcome, nextReview, ...input } = body.evidence;
    requireCondition(canonical(normalize(input, workspace, scope, time)) === canonical(body.evidence),
      "Stored outcome does not match its evidence");
    lastTime = time;
    previous = sha256;
  }
  return { count: entries.length, headSha256: previous, meaning: "LOCAL_CHECKSUM_CHAIN_ONLY" };
}

function read(file, limit, privateOnly = false) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const stat = fs.fstatSync(fd);
    requireCondition(stat.isFile() && stat.size <= limit &&
      (!privateOnly || process.platform === "win32" || !(stat.mode & 0o077)), "File must be a bounded regular file with required privacy");
    const bytes = Buffer.alloc(limit + 1);
    let length = 0;
    while (length < bytes.length) {
      const chunk = fs.readSync(fd, bytes, length, bytes.length - length, length);
      if (!chunk) break;
      length += chunk;
    }
    requireCondition(length <= limit, "File is too large");
    try { return JSON.parse(bytes.subarray(0, length)); } catch { throw Error("Malformed JSON; no content was logged"); }
  } finally { fs.closeSync(fd); }
}

function main([action, directory, workspace, scope, input, ...extra]) {
  requireCondition(directory && matches(TOKEN, workspace) && matches(TOKEN, scope) && extra.length === 0 &&
    ((action === "record" && input) || (action === "verify" && (!input || matches(HASH, input)))),
  "Usage: record <private-dir> <workspace> <scope> <sanitized.json> | verify <private-dir> <workspace> <scope> [<expected-head-sha256>]");
  const base = path.resolve(directory), stat = fs.lstatSync(base);
  requireCondition(stat.isDirectory() && (process.platform === "win32" || !(stat.mode & 0o077)),
    "Use a private, non-symlink directory (chmod 700 on macOS/Linux)");
  const file = path.join(base, `${workspace}.${scope}.json`);
  if (action === "verify") {
    const result = verify(read(file, MAX_LOG, true), workspace, scope);
    requireCondition(!input || result.headSha256 === input, "Log head differs from the independently retained checksum");
    console.log(JSON.stringify({ ...result, comparedToExpectedHead: Boolean(input) }));
    return;
  }
  const lock = `${file}.lock`;
  fs.mkdirSync(lock, { mode: 0o700 });
  const temporary = path.join(lock, randomUUID());
  try {
    let entries;
    try { entries = read(file, MAX_LOG, true); }
    catch (error) { if (error.code !== "ENOENT") throw error; entries = null; }
    const previous = entries === null ? null : verify(entries, workspace, scope).headSha256;
    if (entries === null) entries = [];
    requireCondition(entries.length < MAX_ROWS, "Log is full; retain it and start a separately reviewed log");
    const now = Date.now();
    const evidence = normalize(read(input, MAX_INPUT), workspace, scope, now);
    const body = { schema: SCHEMA, sequence: entries.length + 1, previous, workspace, scope,
      recordedAt: new Date(now).toISOString(), evidence };
    const sha256 = digest(body);
    entries.push({ body, sha256 });
    verify(entries, workspace, scope);
    const bytes = `${canonical(entries)}\n`;
    requireCondition(Buffer.byteLength(bytes) <= MAX_LOG, "Log size limit reached");
    const fd = fs.openSync(temporary, "wx", 0o600);
    try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(temporary, file);
    console.log(JSON.stringify({ sequence: body.sequence, sha256, outcome: evidence.outcome, meaning: "LOCAL_CHECKSUM_CHAIN_ONLY" }));
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    fs.rmdirSync(lock);
  }
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.code ? `Evidence log failed (${error.code}); check files, permissions, and lock state.` : error.message); process.exitCode = 1; }
}
