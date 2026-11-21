const maxReviewBytes = 128 * 1024;
const hour = 3_600_000;
const token = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
const iso = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const shape = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const validToken = (value) => typeof value === "string" && token.test(value);
const timestamp = (value) => {
  if (typeof value !== "string" || !iso.test(value)) return NaN;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value ? time : NaN;
};
const validTime = (value, now) => Number.isFinite(value) && value <= now;

function topology(report, now) {
  if (!shape(report) || !validToken(report.scope) || !Array.isArray(report.entries) || report.entries.length > 200) {
    throw new Error("Use a named topology scope with at most 200 entries per snapshot.");
  }
  const at = timestamp(report.observedAt);
  const until = timestamp(report.expiresAt);
  if (!validTime(at, now) || !Number.isFinite(until) || until <= at) {
    throw new Error("Topology records need valid observation and expiry timestamps.");
  }
  const rows = new Map();
  for (const row of report.entries) {
    if (!shape(row) || !validToken(row.device) || !validToken(row.port) || !Number.isInteger(row.vlan)
      || row.vlan < 1 || row.vlan > 4094 || rows.has(row.device)) {
      throw new Error("Use unique device aliases, port aliases, and VLAN IDs from 1 through 4094.");
    }
    rows.set(row.device, { port: row.port, vlan: row.vlan });
  }
  return { at, until, scope: report.scope, rows };
}

function layerThree(input, now) {
  if (!shape(input) || !shape(input.qualification) || !validTime(timestamp(input.evaluatedAt), now)) {
    throw new Error("Layer 3 needs a dated MINT qualification response.");
  }
  const q = input.qualification;
  if (typeof q.manifestVersion !== "string" || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(q.manifestVersion)
    || !Array.isArray(q.gates) || !q.gates.length || q.gates.length > 60
    || !["BLOCKED", "QUALIFIED"].includes(q.status) || q.qualified !== (q.status === "QUALIFIED")) {
    throw new Error("The MINT qualification response is incomplete or inconsistent.");
  }
  const ids = new Set();
  const blockers = [];
  for (const gate of q.gates) {
    if (!shape(gate) || !validToken(gate.id) || ids.has(gate.id) || !["blocked", "satisfied", "pending"].includes(gate.status)) {
      throw new Error("The MINT response needs unique, recognized gate results.");
    }
    ids.add(gate.id);
    const reasons = [];
    for (const [field, label] of [
      ["missingEvidenceTypes", "Missing"], ["invalidEvidenceTypes", "Invalid"], ["expiredEvidenceTypes", "Expired"],
    ]) {
      const values = gate[field];
      if (!Array.isArray(values) || values.length > 30 || !values.every(validToken)) throw new Error("The MINT gate evidence lists are invalid.");
      if (values.length) reasons.push(`${label}: ${values.join(", ")}`);
    }
    if ((gate.status === "satisfied" && reasons.length) || (gate.status === "blocked" && !reasons.length)) {
      throw new Error("A MINT gate status disagrees with its evidence list.");
    }
    if (gate.status !== "satisfied") blockers.push(`${gate.id} — ${reasons.join("; ") || "Pending review in the supplied result"}`);
  }
  if (q.qualified !== (blockers.length === 0)) throw new Error("The MINT outcome disagrees with the gate statuses.");
  const until = timestamp(input.evaluatedAt) + 24 * hour;
  if (now >= until) return { summary: "Historical only: the supplied evaluation is more than 24 hours old.", findings: [], until: null };
  return { summary: blockers.length
    ? "The supplied evaluation reports blockers. No Layer 3 impact was independently verified."
    : "No blockers listed in this export. This is not independent qualification or release approval.", findings: blockers, until };
}

function reviewLayerEvidence(record, now = Date.now()) {
  if (!shape(record) || record.schema !== "spiderclaw.layer-evidence-review.v1") {
    throw new Error("Select a SpiderClaw Layer Evidence Review v1 export.");
  }
  const baseline = topology(record.baseline, now);
  const snapshot = topology(record.snapshot, now);
  if (baseline.scope !== snapshot.scope || snapshot.at < baseline.at) {
    throw new Error("The snapshots must share a scope and the new observation cannot predate its baseline.");
  }
  const until = Math.min(baseline.until, baseline.at + 30 * 24 * hour, snapshot.until, snapshot.at + 24 * hour);
  const findings = [];
  let summary;
  if (now >= until) {
    summary = "Historical only: at least one topology input has expired. No current comparison is shown.";
  } else if (!baseline.rows.size || !snapshot.rows.size) {
    summary = "Incomplete coverage: both inputs need observations. An empty input is not evidence of no change.";
  } else {
    for (const [device, row] of snapshot.rows) {
      const old = baseline.rows.get(device);
      if (!old) findings.push(`${device}: observed in the snapshot, not listed in the baseline.`);
      else if (old.port !== row.port || old.vlan !== row.vlan) {
        findings.push(`${device}: reported port/VLAN changed from ${old.port} / ${old.vlan} to ${row.port} / ${row.vlan}.`);
      }
    }
    for (const device of baseline.rows.keys()) {
      if (!snapshot.rows.has(device)) findings.push(`${device}: listed in the baseline, not observed in this snapshot.`);
    }
    summary = findings.length
      ? "Differences in the supplied scope only. Review the original export; this does not establish cause or Layer 3 impact."
      : "No differences in the supplied entries. This does not verify complete network coverage.";
  }
  return { layerTwo: { summary, findings, until: now < until ? until : null }, layerThree: layerThree(record.mint, now) };
}
