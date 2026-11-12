/** Shared by the browser and the downloadable, dependency-free offline verifier. */
export const EXPORT_SCHEMA = "gp.public-cybersecurity-observation-export.v1";
const kinds = ["cybersecurity", "governance", "rtos"];
const fields = (value, names) => {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).length !== names.length ||
      !names.every(name => Object.prototype.hasOwnProperty.call(value, name)))
    throw Error("Unsupported or incomplete public metadata fields");
};
const text = value => {
  if (typeof value !== "string" || !value.length || value.length > 8192)
    throw Error("Invalid public metadata text");
};
const time = value => {
  text(value);
  if (!/^\d{4}-\d\d-\d\dT/.test(value) || !Number.isFinite(Date.parse(value)))
    throw Error("Invalid observation timestamp");
};
const number = (value, integer = false) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 ||
      (integer && !Number.isSafeInteger(value))) throw Error("Invalid public metadata number");
};

export function canonicalPublicSnapshot(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalPublicSnapshot).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.keys(value).sort().map(key =>
      `${JSON.stringify(key)}:${canonicalPublicSnapshot(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

/** Fail on additional fields rather than exporting unapproved response data. */
export function validateSnapshotExport(document) {
  fields(document, ["schema", "selectedEventId", "snapshot"]);
  if (document.schema !== EXPORT_SCHEMA) throw Error("Unsupported export schema");
  text(document.selectedEventId);
  const s = document.snapshot;
  fields(s, ["schemaVersion", "generatedAt", "startedAt", "refreshAfterMs", "windowSeconds",
    "environment", "scope", "runtime", "sources", "events", "projection"]);
  if (s.schemaVersion !== "gp.public-telemetry.v1") throw Error("Unsupported snapshot schema");
  time(s.generatedAt); time(s.startedAt);
  text(s.environment); text(s.scope);
  number(s.refreshAfterMs, true); number(s.windowSeconds, true);
  if (!s.refreshAfterMs || !s.windowSeconds) throw Error("Invalid publication window");
  fields(s.runtime, ["uptimeSeconds", "memoryMiB", "observedEvents"]);
  number(s.runtime.uptimeSeconds, true); number(s.runtime.memoryMiB); number(s.runtime.observedEvents, true);
  if (!Array.isArray(s.sources) || s.sources.length !== 3) throw Error("Incomplete public sources");
  const sourceIds = new Set();
  for (const source of s.sources) {
    fields(source, ["id", "label", "state", "count", "lastObservedAt", "scope"]);
    if (!kinds.includes(source.id) || sourceIds.has(source.id) ||
        !["active", "stale", "awaiting_events"].includes(source.state)) throw Error("Invalid public source");
    sourceIds.add(source.id);
    text(source.label); text(source.scope); number(source.count, true);
    if (source.lastObservedAt !== null) time(source.lastObservedAt);
  }
  if (!Array.isArray(s.events) || s.events.length > 128) throw Error("Invalid observation list");
  const eventIds = new Set();
  for (const event of s.events) {
    const hasResponse = Object.prototype.hasOwnProperty.call(event, "response");
    fields(event, ["id", "kind", "occurredAt", "label", "policy", "decision", "receipt", "assurance",
      ...(hasResponse ? ["response"] : [])]);
    text(event.id);
    if (!kinds.includes(event.kind) || eventIds.has(event.id)) throw Error("Invalid or duplicate observation");
    eventIds.add(event.id);
    time(event.occurredAt);
    for (const key of ["label", "policy", "decision", "receipt", "assurance"]) text(event[key]);
    if (hasResponse) {
      if (event.kind !== "cybersecurity") throw Error("Response metadata requires a cybersecurity observation");
      const r = event.response;
      const optional = ["approvedAt", "actionAt", "evidenceId", "evidenceRecordedAt", "reviewedAt", "validUntil", "mitigationAt"];
      if (!r || typeof r !== "object") throw Error("Invalid response metadata");
      fields(r, ["id", "action", "state", "proposedAt", "assurance",
        ...optional.filter(key => Object.prototype.hasOwnProperty.call(r, key))]);
      const uuid = value => {
        if (typeof value !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value))
          throw Error("Invalid public response reference");
      };
      uuid(r.id);
      if (!["access_revoked", "credential_rotated", "boundary_rule_updated", "workload_isolated", "recovery_validated"].includes(r.action) ||
        !["unverified", "action_approved", "evidence_pending_review", "verified_mitigated", "verified_not_mitigated", "rejected", "revoked", "stale"].includes(r.state))
        throw Error("Invalid public response state");
      time(r.proposedAt); text(r.assurance);
      for (const key of optional) if (Object.prototype.hasOwnProperty.call(r, key)) {
        if (key === "evidenceId") uuid(r[key]); else time(r[key]);
      }
      // Historical integrity only: never infer mitigation or current validity.
    }
  }
  const selected = s.events.find(event => event.id === document.selectedEventId);
  if (!selected || selected.kind !== "cybersecurity") throw Error("Selected cybersecurity observation is missing");
  fields(s.projection, ["policyId", "policy", "decision", "receiptKind", "assurance", "digest"]);
  for (const key of ["policyId", "policy", "decision", "receiptKind", "assurance"]) text(s.projection[key]);
  if (typeof s.projection.digest !== "string" || !/^[a-f0-9]{64}$/.test(s.projection.digest))
    throw Error("Invalid snapshot checksum");
  return document;
}

export async function verifySnapshotExport(input, sha256) {
  const document = validateSnapshotExport(input);
  const { digest, ...projection } = document.snapshot.projection;
  const actual = await sha256(canonicalPublicSnapshot({ ...document.snapshot, projection }));
  if (actual !== digest) throw Error("Snapshot checksum mismatch");
  return { snapshot: document.snapshot,
    event: document.snapshot.events.find(event => event.id === document.selectedEventId), digest };
}
