import crypto from "node:crypto";
import fs from "node:fs";
import { authorityDocument } from "./pcm4CodebookAuthority.js";
import type { Pcm4AcceptanceCase, Pcm4AcceptanceRecord } from "./pcm4CodebookAcceptance.js";
import type { Pcm4CodebookRecord } from "./pcm4CodebookRegistry.js";

export function precisionCasePasses(c: Pcm4AcceptanceCase): boolean {
  const p = c.precision;
  if (p === undefined) return true; // Historical evidence retains its original scope.
  return p.schema === "nucleus-full-precision-v1" && p.codecContract === "nucleus-full-lossless-v2"
    && p.verified === true && p.byteExact === true && p.encodingRepeatable === true
    && p.decodingRepeatable === true && p.inputUnchanged === true && p.codebookUnchanged === true
    && p.inputSha256 === c.inputDigest && p.decodedSha256 === c.decodedDigest
    && p.repeatedDecodedSha256 === c.inputDigest && p.encodedSha256 === p.repeatedEncodedSha256
    && /^[a-f0-9]{64}$/.test(p.encodedSha256) && /^[a-f0-9]{64}$/.test(p.codebookEntriesSha256)
    && p.inputBytes === c.inputBytes && p.packedBytes === c.packedBytes
    && p.evidenceScope === "local-codec-execution-not-model-or-rtos-attestation";
}

export function canonicalAcceptanceCases(cases: Pcm4AcceptanceCase[]) {
  return cases.map(c => ({
    caseId: c.caseId, inputDigest: c.inputDigest, decodedDigest: c.decodedDigest,
    inputBytes: c.inputBytes, packedBytes: c.packedBytes, exact: c.exact,
    // Precision evidence is flat. Sort its keys so JSONB's property reordering
    // cannot invalidate a signature after a process restart.
    ...(c.precision === undefined ? {} : {
      precision: Object.fromEntries(Object.entries(c.precision).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)),
    }),
  }));
}

export function acceptancePreimage(record: Pcm4AcceptanceRecord): string {
  return JSON.stringify({
    schema: "pcm4-codebook-acceptance-v1",
    artifactDigest: record.artifactDigest,
    workloadId: record.workloadId,
    workloadManifestDigest: record.workloadManifestDigest,
    codecContract: "nucleus-full-lossless-v2",
    // Preserve the v1 signed preimage's property order after JSONB normalization.
    cases: canonicalAcceptanceCases(record.cases),
    passed: record.cases.length > 0 && record.cases.every(entry => entry.exact && precisionCasePasses(entry)),
    runAt: record.runAt,
    runBy: record.runBy,
  });
}

export function qualifyingAcceptances(codebook: Pcm4CodebookRecord, promoter?: string): Pcm4AcceptanceRecord[] {
  const configured = process.env.NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PATH;
  if (!configured || !fs.existsSync(configured)) return [];
  const key = crypto.createPublicKey(fs.readFileSync(configured));
  if (key.asymmetricKeyType !== "ed25519") return [];
  const fingerprint = crypto.createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
  if (fingerprint === codebook.signerFingerprint) return [];
  const records = authorityDocument<{ records: Pcm4AcceptanceRecord[] }>("acceptance").records;
  const lifecycle = [codebook.createdBy, codebook.approvedBy, codebook.activatedBy];
  return records.filter(record => {
    try {
      const independent = record.attestedBy && record.attestedBy !== record.runBy &&
        !lifecycle.includes(record.attestedBy) &&
        (!promoter || promoter !== record.attestedBy && promoter !== record.runBy);
      if (record.artifactDigest !== codebook.artifactDigest || !record.passed || record.revokedAt ||
          !record.attestedAt || !independent || record.attestationSignerFingerprint !== fingerprint ||
          !record.attestationSignature || !record.cases.length ||
          record.cases.some(c => !c.exact || c.inputDigest !== c.decodedDigest || c.inputBytes <= 0
            || !precisionCasePasses(c))) return false;
      const digest = crypto.createHash("sha256").update(acceptancePreimage(record)).digest("hex");
      if (digest !== record.acceptanceDigest) return false;
      const signature = /^[a-f0-9]{128}$/i.test(record.attestationSignature)
        ? Buffer.from(record.attestationSignature, "hex") : Buffer.from(record.attestationSignature, "base64");
      return signature.length === 64 && crypto.verify(null,
        Buffer.from(`pcm4-codebook-acceptance-v1:${digest}`), key, signature);
    } catch { return false; }
  });
}
