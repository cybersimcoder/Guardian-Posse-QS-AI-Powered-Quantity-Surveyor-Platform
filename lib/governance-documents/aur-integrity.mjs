// Portable AUR cryptography. Node built-ins only; never generates keys or changes records.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
export const GENESIS_TAG = "0".repeat(64);
export const HISTORY_GENESIS = sha256("gp.aur.history.v1");
const HEX = /^[a-f0-9]{64}$/;
const KEY_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
export function canonical(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
}
export function sha256(value) { return createHash("sha256").update(value).digest("hex"); }
export function keyConfiguration(input = {}) {
  const currentKeyId = input.currentKeyId ?? "legacy";
  const legacyKeyId = input.legacyKeyId ?? "legacy";
  if (typeof currentKeyId !== "string" || typeof legacyKeyId !== "string" ||
      !KEY_ID.test(currentKeyId) || !KEY_ID.test(legacyKeyId)) throw new Error("AUR_INVALID_KEY_ID");
  const keys = new Map();
  const currentKey = input.currentKey || null;
  if (currentKey !== null && (typeof currentKey !== "string" || currentKey.length < 32))
    throw new Error("AUR_CURRENT_KEY_TOO_SHORT");
  if (currentKey) keys.set(currentKeyId, currentKey);
  const retired = input.retired === undefined ? [] : input.retired;
  if (!Array.isArray(retired) || retired.length > 128) throw new Error("AUR_INVALID_RETIRED_KEYS");
  for (const entry of retired) {
    if (!entry || typeof entry.keyId !== "string" || !KEY_ID.test(entry.keyId) || typeof entry.key !== "string" || entry.key.length < 32 || keys.has(entry.keyId))
      throw new Error("AUR_INVALID_OR_DUPLICATE_RETIRED_KEY");
    keys.set(entry.keyId, entry.key);
  }
  return { currentKeyId, currentKey, legacyKeyId, keys };
}
export function configurationFromEnvironment(env) {
  let retired = [];
  if (env.COMPLIANCE_RECEIPT_KEY_RING) {
    if (env.COMPLIANCE_RECEIPT_KEY_RING.length > 131072) throw new Error("AUR_RETIRED_KEYS_TOO_LARGE");
    try { retired = JSON.parse(env.COMPLIANCE_RECEIPT_KEY_RING); }
    catch { throw new Error("AUR_INVALID_RETIRED_KEYS_JSON"); }
  }
  return keyConfiguration({ currentKey: env.COMPLIANCE_RECEIPT_KEY || null,
    currentKeyId: env.COMPLIANCE_RECEIPT_KEY_ID, legacyKeyId: env.COMPLIANCE_RECEIPT_LEGACY_KEY_ID, retired });
}
export function receiptPayload(row) {
  const base = { aurSerial: row.aurSerial, eventType: row.eventType, actor: row.actor,
    resourceId: row.resourceId, actionSummaryHash: row.actionSummaryHash, outcome: row.outcome,
    issuedAt: row.issuedAt, prevAurTag: row.prevAurTag, keyed: row.keyed };
  return (row.formatVersion ?? 1) === 1 ? { formatVersion: 1, ...base } : {
    formatVersion: row.formatVersion, ...base, keyId: row.keyId,
    previousCommitment: row.previousCommitment, prefixSnapshotDigest: row.prefixSnapshotDigest,
  };
}
export function receiptCommitment(row) { return sha256(canonical({ ...receiptPayload(row), aurTag: row.aurTag })); }
export function advanceHistory(history, row) {
  return sha256(canonical({ schema: "gp.aur.history.v1", previous: history, receipt: receiptCommitment(row) }));
}
export function snapshotDescriptor(receipts) {
  const historyDigest = receipts.reduce((history, row) => advanceHistory(history, row), HISTORY_GENESIS);
  const last = receipts.at(-1);
  const descriptor = { schema: "gp.aur.snapshot.v1", count: receipts.length,
    headSerial: last?.aurSerial ?? null, headCommitment: last ? receiptCommitment(last) : null, historyDigest };
  return { ...descriptor, snapshotDigest: sha256(canonical(descriptor)) };
}
export function receiptMac(row, key) {
  if ((row.formatVersion ?? 1) === 1) {
    return createHmac("sha256", key).update([
      row.eventType, row.actor, row.resourceId, row.actionSummaryHash, row.outcome, row.issuedAt, row.prevAurTag,
    ].join("\0")).digest("hex");
  }
  return createHmac("sha256", key).update("gp.aur.v2\0" + canonical(receiptPayload(row))).digest("hex");
}
export function authenticReceipt(row, config) {
  const key = config.keys.get((row.formatVersion ?? 1) === 1 ? config.legacyKeyId : row.keyId);
  if (!key) return "missing-key";
  const expected = receiptMac(row, key);
  return typeof row.aurTag === "string" && HEX.test(row.aurTag) &&
    timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(row.aurTag, "hex")) ? "verified" : "bad-mac";
}
function validShape(row) {
  if (!row || !Number.isSafeInteger(row.aurSerial) || row.aurSerial < 1 ||
      ![1, 2].includes(row.formatVersion ?? 1) || typeof row.keyed !== "boolean" ||
      !["data_access", "config_change", "model_invocation", "admin_action"].includes(row.eventType) ||
      !["success", "failure", "partial"].includes(row.outcome) ||
      !["actor", "resourceId", "issuedAt"].every(k => typeof row[k] === "string" && row[k].length > 0 && row[k].length <= 8192) ||
      !Number.isFinite(Date.parse(row.issuedAt)) || !HEX.test(row.actionSummaryHash) || !HEX.test(row.prevAurTag) ||
      (row.keyed ? !HEX.test(row.aurTag) : row.aurTag !== null)) return false;
  if ((row.formatVersion ?? 1) === 1)
    return [row.eventType, row.actor, row.resourceId, row.actionSummaryHash, row.outcome, row.issuedAt, row.prevAurTag]
      .every(value => !value.includes("\0"));
  return HEX.test(row.previousCommitment) && (row.prefixSnapshotDigest === null || HEX.test(row.prefixSnapshotDigest)) &&
    (row.keyed ? typeof row.keyId === "string" && KEY_ID.test(row.keyId) : row.keyId === null);
}
function apiBinding(row, events) {
  if (!row.resourceId.startsWith("api-audit:")) return "declaration-only";
  if (!/^api-audit:[1-9][0-9]*$/.test(row.resourceId)) return "bad-binding";
  const event = events.get(Number(row.resourceId.slice(10)));
  if (!event) return "missing-source";
  const metadata = event.metadata;
  if (!metadata || typeof metadata.requestId !== "string" || typeof event.userEmail !== "string" ||
      event.userEmail.toLowerCase() !== row.actor.toLowerCase()) return "bad-binding";
  const v3 = metadata.audit?.schema === "gp.api-audit.v3";
  const interrupted = v3 && metadata.audit.completion === "interrupted";
  const expectedOutcome = interrupted ? "partial" : event.statusCode < 400 ? "success" : "failure";
  if (row.outcome !== expectedOutcome || row.eventType !== "data_access") return "bad-binding";
  let details;
  if (v3 || metadata.audit?.schema === "gp.api-audit.v2") {
    details = metadata.receiptPreimage;
    if (!details || canonical(details) !== canonical(metadata.audit) ||
        details.requestId !== metadata.requestId || details.method !== event.method || details.resource !== event.path ||
        details.statusCode !== event.statusCode || details.latencyMs !== event.latencyMs || details.outcome !== row.outcome)
      return "bad-binding";
    if (v3 && (
      !["completed", "interrupted"].includes(details.completion) ||
      metadata.collection !== (interrupted ? "api-response-interrupted" : "api-response-completed") ||
      (interrupted ? event.statusCode !== null : !Number.isInteger(event.statusCode) || event.statusCode < 100 || event.statusCode > 599) ||
      !Number.isInteger(event.latencyMs) || event.latencyMs < 0 ||
      typeof details.startedAt !== "string" || !Number.isFinite(Date.parse(details.startedAt)) ||
      typeof details.terminalAt !== "string" || !Number.isFinite(Date.parse(details.terminalAt))
    )) return "bad-binding";
  } else {
    if (metadata.collection !== "api-response-completed") return "missing-source";
    details = { auditEventId: event.id, requestId: metadata.requestId, method: event.method, path: event.path,
      statusCode: event.statusCode, latencyMs: event.latencyMs };
  }
  return sha256(canonical(details)) === row.actionSummaryHash ? "verified" : "bad-binding";
}
export function verifyAurBundle(bundle, config, expectedSnapshotDigest) {
  const result = { verdict: "invalid", cryptographicallyValid: false, completeForPinnedSnapshot: false,
    authenticatedSuffixForPinnedSnapshot: false, count: 0, verifiedCount: 0, unsignedCount: 0,
    missingKeyCount: 0, missingSourceCount: 0, apiBindingsChecked: 0, declarationOnlyCount: 0,
    authenticatedSuffixFromSerial: null, authenticatedSuffixCount: 0, historicalSnapshotsVerified: 0,
    snapshotDigest: null, historyDigest: null, headCommitment: null, pinStatus: "not-supplied",
    snapshotComplete: false, errors: [],
    limitations: [
      "HMAC is symmetric authentication, not a public signature, clock attestation or independent proof of business effects.",
      "Unsigned/missing-key history stays unauthenticated; a signed prefix snapshot binds retained bytes only from that boundary onward.",
      "A snapshot pin must be retained outside the database under independent custody. Caller-supplied pin provenance is not verified here.",
      "Source-preimage checking covers API audit references. Other action hashes remain authenticated declarations, not verified business inputs.",
    ] };
  const fail = (code, serial = null) => {
    if (result.errors.length < 100) result.errors.push({ code, serial: Number.isSafeInteger(serial) && serial > 0 ? serial : null });
  };
  if (!bundle || bundle.schema !== "gp.aur.verification-bundle.v1" || !Array.isArray(bundle.receipts) ||
      !Array.isArray(bundle.events) || bundle.receipts.length > 250000 || bundle.events.length > 250000) {
    fail("invalid-bundle"); return result;
  }
  if (expectedSnapshotDigest !== undefined && !HEX.test(expectedSnapshotDigest)) {
    fail("invalid-snapshot-pin"); return result;
  }
  result.count = bundle.receipts.length;
  result.snapshotComplete = bundle.capture?.complete === true && bundle.capture?.totalCount === result.count;
  if (!result.snapshotComplete) fail("incomplete-snapshot");
  const events = new Map();
  for (const event of bundle.events) {
    if (!event || !Number.isSafeInteger(event.id) || events.has(event.id)) { fail("invalid-or-duplicate-source"); continue; }
    events.set(event.id, event);
  }
  let history = HISTORY_GENESIS, previous = null, suffixCount = 0, suffixStart = null;
  for (let index = 0; index < bundle.receipts.length; index++) {
    const row = bundle.receipts[index];
    if (!validShape(row)) { fail("invalid-receipt-shape", row?.aurSerial ?? null); return result; }
    if (row.aurSerial !== index + 1) fail("serial-gap-duplicate-or-reordering", row.aurSerial);
    if (row.prevAurTag !== (previous?.aurTag ?? GENESIS_TAG)) fail("predecessor-tag-mismatch", row.aurSerial);
    if ((row.formatVersion ?? 1) === 2) {
      const expectedPrevious = previous ? receiptCommitment(previous) : GENESIS_TAG;
      if (row.previousCommitment !== expectedPrevious) fail("predecessor-commitment-mismatch", row.aurSerial);
      const boundaryRequired = !previous || (previous.formatVersion ?? 1) === 1 || (row.keyed && !previous.keyed);
      if (boundaryRequired && row.prefixSnapshotDigest === null) fail("missing-history-boundary", row.aurSerial);
      if (row.prefixSnapshotDigest !== null && row.prefixSnapshotDigest !== history) fail("historical-snapshot-mismatch", row.aurSerial);
    } else if (previous && (previous.formatVersion ?? 1) === 2) fail("receipt-format-downgrade", row.aurSerial);
    let authenticated = false;
    if (!row.keyed) result.unsignedCount++;
    else {
      const verification = authenticReceipt(row, config);
      if (verification === "bad-mac") fail("receipt-authentication-failed", row.aurSerial);
      else if (verification === "missing-key") result.missingKeyCount++;
      else {
        authenticated = true; result.verifiedCount++;
        if ((row.formatVersion ?? 1) === 2 && row.prefixSnapshotDigest !== null) result.historicalSnapshotsVerified++;
      }
    }
    const binding = apiBinding(row, events);
    if (binding === "bad-binding") fail("api-receipt-source-mismatch", row.aurSerial);
    else if (binding === "missing-source") result.missingSourceCount++;
    else if (binding === "verified") result.apiBindingsChecked++;
    else result.declarationOnlyCount++;
    // Only versioned receipts can establish a new, explicitly bound suffix after old gaps.
    if (authenticated && binding !== "missing-source" && binding !== "bad-binding") {
      if (suffixCount === 0 && ((row.formatVersion ?? 1) === 2 || index === 0)) suffixStart = row.aurSerial;
      if (suffixStart !== null) suffixCount++;
    } else { suffixCount = 0; suffixStart = null; }
    history = advanceHistory(history, row); previous = row;
  }
  result.historyDigest = history;
  result.headCommitment = previous ? receiptCommitment(previous) : null;
  result.snapshotDigest = sha256(canonical({ schema: "gp.aur.snapshot.v1", count: result.count,
    headSerial: previous?.aurSerial ?? null, headCommitment: result.headCommitment, historyDigest: history }));
  if (expectedSnapshotDigest !== undefined) {
    result.pinStatus = expectedSnapshotDigest === result.snapshotDigest ? "matches" : "mismatch";
    if (result.pinStatus === "mismatch") fail("snapshot-pin-mismatch");
  }
  const structurallySound = result.errors.length === 0 && result.snapshotComplete;
  result.authenticatedSuffixFromSerial = structurallySound ? suffixStart : null;
  result.authenticatedSuffixCount = structurallySound ? suffixCount : 0;
  result.cryptographicallyValid = structurallySound && result.count > 0 && result.unsignedCount === 0 &&
    result.missingKeyCount === 0 && result.missingSourceCount === 0;
  result.completeForPinnedSnapshot = result.cryptographicallyValid && result.pinStatus === "matches";
  result.authenticatedSuffixForPinnedSnapshot = structurallySound && suffixCount > 0 && result.pinStatus === "matches";
  result.verdict = result.errors.length ? "invalid" : !result.count ? "empty" :
    result.unsignedCount || result.missingKeyCount || result.missingSourceCount ? "historical-gaps" :
    result.completeForPinnedSnapshot ? "verified" : "verified-unanchored";
  return result;
}

/** Compare the pinned historical prefix, not the moving live head. Never auto-rebaseline. */
export function verifyAurExtension(current, baseline, config, expectedSnapshotDigest) {
  const old = verifyAurBundle(baseline, config, expectedSnapshotDigest);
  const observed = verifyAurBundle(current, config);
  const baselineCount = Array.isArray(baseline?.receipts) ? baseline.receipts.length : 0;
  const issues = [];
  if (!HEX.test(expectedSnapshotDigest) || old.pinStatus !== "matches" || !old.snapshotComplete || !baselineCount || old.errors.length)
    issues.push("protected-baseline-invalid");
  if (!observed.snapshotComplete || observed.errors.length) issues.push("current-snapshot-invalid");
  if (observed.count < baselineCount) issues.push("receipt-tail-removed");
  else if (baselineCount && snapshotDescriptor(current.receipts.slice(0, baselineCount)).snapshotDigest !== expectedSnapshotDigest)
    issues.push("protected-prefix-changed");
  if (observed.unsignedCount) issues.push("unsigned-history");
  if (observed.missingKeyCount) issues.push("historical-keys-missing");
  if (observed.missingSourceCount) issues.push("api-sources-missing");
  const continuityValid = !issues.some(code => ["protected-baseline-invalid", "current-snapshot-invalid",
    "receipt-tail-removed", "protected-prefix-changed"].includes(code));
  return {
    state: !continuityValid ? "integrity-failure" : issues.length ? "historical-gaps" : "continuity-verified",
    continuityValid, baselineCount, currentCount: observed.count, addedCount: Math.max(0, observed.count - baselineCount),
    wholeHistoryAuthenticated: observed.cryptographicallyValid, issues,
    independentCustodyVerified: false, recipientDeliveryVerified: false,
  };
}
