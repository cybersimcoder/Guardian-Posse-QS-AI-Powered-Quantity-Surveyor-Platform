/** Public timing wire contract. No enrollment, execution or key generation. */
import { createPublicKey, sign, verify } from "node:crypto";
import { canonical, HASH, ID, keyId, sha256 } from "./gp-rtos-bridge-contract.mjs";

const FIELDS = ["schema", "environment", "sourceId", "ownerId", "workspaceId", "projectId",
  "nodePublicKey", "binarySha256", "policySha256", "scope", "deadlineMs", "issuedAt",
  "expiresAt", "sequence", "enabled", "publicTimingApproved"];
const exact = (value, fields) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).sort().join(",") === [...fields].sort().join(",");
const publicPem = value => typeof value === "string" && value.length <= 1024 &&
  /^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----\r?\n?$/.test(value);
function iso(value) {
  if (typeof value !== "string") return false;
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.\d+)?(?:Z|[+-](\d\d):(\d\d))$/.exec(value);
  if (!m) return false;
  const [, y, mo, d, h, min, sec, oh = "00", om = "00"] = m;
  const year = Number(y), month = Number(mo), day = Number(d);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1] &&
    Number(h) < 24 && Number(min) < 60 && Number(sec) < 60 &&
    Number(oh) < 24 && Number(om) < 60 && Number.isFinite(Date.parse(value));
}
export const timingPreimage = (domain, body) =>
  Buffer.from(`gp.rtos.timing.${domain}.v1\n${canonical(body)}`);
export const approvalDigest = approval => sha256(canonical(approval));

/** Independently pinned publication approval, also bound to the installed bridge.
 * Hosted Mac worker timing must never be relabeled target-native.
 */
export function validatePublication(approval, authorityPem, pinnedId, bridge, now = Date.now()) {
  const a = approval?.body, c = bridge.config;
  if (!exact(approval, ["body", "signature"]) || !exact(a, FIELDS) ||
      a.schema !== "gp.rtos.timing.approval.v1" ||
      !["sandbox", "platform"].includes(a.environment) ||
      !["sourceId", "ownerId", "workspaceId", "projectId"].every(k =>
        typeof a[k] === "string" && ID.test(a[k])) ||
      !["binarySha256", "policySha256"].every(k => typeof a[k] === "string" && HASH.test(a[k])) ||
      a.scope !== "hosted_posix" || !Number.isFinite(a.deadlineMs) ||
      a.deadlineMs <= 0 || a.deadlineMs > 60000 ||
      !Number.isInteger(a.sequence) || a.sequence < 1 || a.sequence > 2147483647 ||
      a.enabled !== true || a.publicTimingApproved !== true ||
      !iso(a.issuedAt) || !iso(a.expiresAt) ||
      Date.parse(a.issuedAt) > now || Date.parse(a.expiresAt) <= now ||
      Date.parse(a.expiresAt) - Date.parse(a.issuedAt) > 7 * 86400000 ||
      typeof approval.signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(approval.signature) ||
      !publicPem(a.nodePublicKey) || !publicPem(authorityPem) ||
      typeof pinnedId !== "string" || !HASH.test(pinnedId) ||
      keyId(createPublicKey(authorityPem)) !== pinnedId ||
      keyId(createPublicKey(a.nodePublicKey)) !== c.nodeKeyId ||
      pinnedId === c.nodeKeyId ||
      !verify(null, timingPreimage("approval", a), createPublicKey(authorityPem),
        Buffer.from(approval.signature, "base64")) ||
      a.sourceId !== c.nodeId || a.ownerId !== c.ownerId ||
      a.workspaceId !== c.workspaceId || a.projectId !== c.projectId ||
      a.binarySha256 !== c.binarySha256 || a.policySha256 !== c.policyDigest)
    throw new Error("timing_publication_approval_invalid");
  return a;
}

export function signMeasurement(approval, signingKey, { runId, observedAt, durationMs, outcome }) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(runId) ||
      !iso(observedAt) || !Number.isFinite(durationMs) || durationMs < 0 || durationMs > 300000 ||
      !["completed", "failed", "timeout"].includes(outcome) ||
      keyId(signingKey) !== keyId(createPublicKey(approval.body.nodePublicKey)))
    throw new Error("timing_measurement_invalid");
  const a = approval.body;
  const measurement = {
    schema: "gp.rtos.timing.measurement.v1", environment: a.environment,
    sourceId: a.sourceId, ownerId: a.ownerId, workspaceId: a.workspaceId,
    projectId: a.projectId, runId, binarySha256: a.binarySha256,
    policySha256: a.policySha256, approvalSha256: approvalDigest(approval),
    scope: "hosted_posix", clock: "monotonic_process_elapsed", observedAt,
    durationMs, deadlineMs: a.deadlineMs, outcome,
  };
  return { measurement,
    signature: sign(null, timingPreimage("measurement", measurement), signingKey).toString("base64") };
}
