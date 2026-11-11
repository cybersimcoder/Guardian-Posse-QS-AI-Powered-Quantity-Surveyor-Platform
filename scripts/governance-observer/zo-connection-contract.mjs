// Public reference data only. This document cannot authorize a source or mint access.
export const CLOUD_BASE = "https://kojieai.com";
export const ENDPOINT = `${CLOUD_BASE}/api/governance-observer/receipts`;
export const FIELDS = {
  sourceNodeId: ["Pi public node ID", "Pi Fleet signed identity, checked against the installed agent; not a new-install default."],
  spkiSha256: ["Public-key SPKI SHA-256", "Independently verified public enrollment/key record. Never upload or inspect a private key for this worksheet."],
  localHostLabel: ["Local verification host label", "A non-sensitive label for the actual Mac; not its address or a private filesystem path."],
  custodyPolicyLabel: ["Custody policy reference", "Reference for the actual approved evidence access, retention and disclosure policy."],
  custodyPolicySha256: ["Custody policy SHA-256", "Exact approved policy bytes, hashed locally. Leave blank if no approved policy exists."],
  ownerSubject: ["Owner cloud subject", "Server-reported immutable subject in GP, not an email or session token."],
  reviewerSubject: ["Reviewer cloud subject", "The independent human reviewer's server-reported subject; a second account alone is not independence."],
  reviewRequestId: ["GP review request ID", "Generated after Submit review request in Observer binding human review. It does not exist beforehand."],
  packetSha256: ["CMMC review packet SHA-256", "Actual prepared metadata packet digest from the authorized Hub workflow; not a hash of a filename."],
};
export function emptyWorksheet() {
  return {
    schema: "gp.zo.connection-worksheet.v1", cloudBase: CLOUD_BASE,
    workflow: "CMMC_MANUAL_PACKET", fields: Object.fromEntries(Object.keys(FIELDS).map(k => [k, ""])),
    approvalState: "NOT_VERIFIED", connectionState: "NOT_CONNECTED",
    airGapMode: "MANUAL_FILE_EXCHANGE_ONLY", productionReady: false,
  };
}
export function validateWorksheet(value) {
  const template = emptyWorksheet();
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).sort().join() !== Object.keys(template).sort().join() ||
      !["CMMC_MANUAL_PACKET", "PI_CLOUD_METADATA"].includes(value.workflow))
    throw Error("Invalid worksheet.");
  for (const key of Object.keys(template).filter(k => !["workflow", "fields"].includes(k)))
    if (value[key] !== template[key]) throw Error("A worksheet is not an approval or connection record.");
  if (!value.fields || typeof value.fields !== "object" || Array.isArray(value.fields) ||
      Object.keys(value.fields).sort().join() !== Object.keys(FIELDS).sort().join())
    throw Error("Unexpected worksheet fields.");
  for (const [key, text] of Object.entries(value.fields)) {
    if (typeof text !== "string" || text.length > 128 ||
        /zo_sk_|gpo_|bearer|private.?key|-----BEGIN/i.test(text))
      throw Error("Only non-secret references are permitted.");
    const pattern = /Sha256$/.test(key) ? /^[a-f0-9]{64}$/ :
      key === "reviewRequestId" ? /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/ :
      /Subject$/.test(key) ? /^clerk:[A-Za-z0-9_-]+$/ : /^[A-Za-z0-9._: -]{1,128}$/;
    if (text && !pattern.test(text)) throw Error("Invalid public reference format.");
  }
  if (value.fields.ownerSubject && value.fields.ownerSubject === value.fields.reviewerSubject)
    throw Error("Owner and reviewer must differ.");
  return value;
}
export function planWorksheet(value) {
  const w = validateWorksheet(value);
  const required = w.workflow === "PI_CLOUD_METADATA"
    ? ["sourceNodeId", "spkiSha256", "localHostLabel", "custodyPolicyLabel", "custodyPolicySha256", "ownerSubject", "reviewerSubject"]
    : ["packetSha256"];
  return {
    schema: "gp.zo.connection-plan.v1", status: "PLAN_ONLY_NOT_AUTHORIZED",
    workflow: w.workflow, missingReferences: required.filter(k => !w.fields[k]),
    referencesAreNotApprovals: true, credentialIssued: false,
    authenticatedReadEnabled: false, sourceAdmission: "NOT_VERIFIED",
    cloudConnection: "NOT_CONNECTED", airGapMode: w.airGapMode, productionReady: false,
    nextGate: w.workflow === "PI_CLOUD_METADATA"
      ? "Collect references; record exact-scope human decisions; qualify source and server admission before issuing a bounded read capability."
      : "Use only an owner-reviewed packet from an accepted Hub; manually transfer under the approved disclosure procedure.",
  };
}
