import crypto from "node:crypto";
import fs from "node:fs";
import { verifyCodebookArtifactV2 } from "@guardian-posse/nucleus-sdk";
import { authorityDocument, legacyPcm4Paths, setAuthorityDocument, setPcm4ImportReceipt, withPcm4Authority } from "./pcm4CodebookAuthority.js";
import { readPcm4State } from "./pcm4CodebookStorage.js";
import { acceptancePreimage, qualifyingAcceptances } from "./pcm4CodebookEligibility.js";
import type { Pcm4CodebookRecord } from "./pcm4CodebookRegistry.js";
import type { Pcm4AcceptanceRecord } from "./pcm4CodebookAcceptance.js";

const digest = (value: string | Buffer) => crypto.createHash("sha256").update(value).digest("hex");
const named = (value: unknown) => typeof value === "string" && value === value.trim().toLowerCase() && value.includes("@");
const dated = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));

export async function importPcm4LegacyHistory(actor: string): Promise<{ registryRecords: number; acceptanceRecords: number }> {
  if (!named(actor)) throw new Error("A named import operator is required");
  const paths = legacyPcm4Paths();
  // Do not modify source files or import a snapshot from an active legacy writer.
  for (const file of Object.values(paths)) {
    if (fs.existsSync(`${file}.lock`)) throw new Error("Legacy writer lock exists; stop legacy writers before import");
  }
  const sources = Object.fromEntries(Object.entries(paths).map(([kind, file]) =>
    [kind, fs.existsSync(file) ? fs.readFileSync(file) : null])) as Record<string, Buffer | null>;
  if (!sources.registry && !sources.acceptance) throw new Error("No legacy PCM4 history exists");
  const empty = (schema: string) => ({ schema, updatedAt: new Date(0).toISOString(), records: [] });
  const registry = readPcm4State(paths.registry, empty("pcm4-codebook-registry-v1"), "pcm4-codebook-registry-v1");
  const acceptance = readPcm4State(paths.acceptance, empty("pcm4-codebook-acceptance-registry-v1"), "pcm4-codebook-acceptance-registry-v1");
  const records = registry.records as Pcm4CodebookRecord[];
  const runs = acceptance.records as Pcm4AcceptanceRecord[];
  const keyPath = process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH;
  const key = records.length && keyPath ? crypto.createPublicKey(fs.readFileSync(keyPath)) : null;
  const seen = new Set<string>();
  for (const record of records) {
    if (!key || key.asymmetricKeyType !== "ed25519" || seen.has(record.artifactDigest) ||
        !["candidate", "approved_evaluation", "active_evaluation", "production", "retired", "revoked"].includes(record.state) ||
        !named(record.createdBy) || !dated(record.createdAt)) throw new Error("Invalid legacy Codebook record");
    seen.add(record.artifactDigest);
    const artifact = verifyCodebookArtifactV2(record.artifact, record.artifactDigest);
    if (record.codebookId !== artifact.codebookId || record.algorithm !== artifact.algorithm ||
        record.trainingMode !== artifact.provenance.mode || record.sourceDigest !== artifact.provenance.sourceDigest ||
        record.sourceManifestDigest !== artifact.provenance.sourceManifestDigest ||
        record.sourceFileCount !== artifact.provenance.sourceFileCount || record.sourceBytes !== artifact.provenance.sourceBytes ||
        record.approvalId !== artifact.provenance.approvalId) {
      throw new Error("Legacy Codebook metadata differs from its signed artifact");
    }
    const signature = /^[a-f0-9]{128}$/i.test(record.signature)
      ? Buffer.from(record.signature, "hex") : Buffer.from(record.signature, "base64");
    if (record.signerFingerprint !== digest(key.export({ type: "spki", format: "der" })) ||
        signature.length !== 64 || !crypto.verify(null, Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`), key, signature)) {
      throw new Error("Legacy Codebook signature does not match the pinned public authority");
    }
  }
  if (records.filter(r => ["production", "active_evaluation"].includes(r.state)).length > 1) {
    throw new Error("Legacy history has multiple active Codebooks");
  }
  const runDigests = new Set<string>();
  const reviewerPath = process.env.NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PATH;
  const reviewer = reviewerPath && fs.existsSync(reviewerPath)
    ? crypto.createPublicKey(fs.readFileSync(reviewerPath)) : null;
  for (const run of runs) {
    if (!seen.has(run.artifactDigest) || runDigests.has(run.acceptanceDigest) || !named(run.runBy) ||
        !dated(run.runAt) || run.codecContract !== "nucleus-full-lossless-v2" ||
        run.schema !== "pcm4-codebook-acceptance-v1" ||
        !Array.isArray(run.cases) || !run.cases.length ||
        run.passed !== run.cases.every(c => c.exact === true) ||
        digest(acceptancePreimage(run)) !== run.acceptanceDigest) throw new Error("Invalid legacy acceptance preimage");
    if (run.attestedAt || run.attestedBy || run.attestationSignature || run.attestationSignerFingerprint) {
      const signature = typeof run.attestationSignature === "string"
        ? /^[a-f0-9]{128}$/i.test(run.attestationSignature)
          ? Buffer.from(run.attestationSignature, "hex") : Buffer.from(run.attestationSignature, "base64")
        : Buffer.alloc(0);
      if (!reviewer || reviewer.asymmetricKeyType !== "ed25519" ||
          !dated(run.attestedAt) || !named(run.attestedBy) ||
          run.attestationSignerFingerprint !== digest(reviewer.export({ type: "spki", format: "der" })) ||
          signature.length !== 64 || !crypto.verify(null,
            Buffer.from(`pcm4-codebook-acceptance-v1:${run.acceptanceDigest}`), reviewer, signature)) {
        throw new Error("Legacy acceptance signature does not match the pinned reviewer authority");
      }
    }
    runDigests.add(run.acceptanceDigest);
  }
  return withPcm4Authority("explicit-legacy-import", () => {
    if (authorityDocument<{ records: unknown[] }>("registry").records.length ||
        authorityDocument<{ records: unknown[] }>("acceptance").records.length) {
      throw new Error("Shared PCM4 history is nonempty; explicit reconciliation is required, not overwrite");
    }
    for (const [kind, file] of Object.entries(paths)) {
      const original = sources[kind];
      if (fs.existsSync(`${file}.lock`) ||
          (fs.existsSync(file) ? digest(fs.readFileSync(file)) : null) !== (original ? digest(original) : null)) {
        throw new Error("Legacy source changed during import");
      }
    }
    setAuthorityDocument("registry", registry);
    setAuthorityDocument("acceptance", acceptance);
    for (const record of records) {
      if (record.state === "production" && (!named(record.productionBy) || !dated(record.productionAt) ||
          [record.createdBy, record.approvedBy, record.activatedBy].includes(record.productionBy ?? null) ||
          !qualifyingAcceptances(record, record.productionBy!).length)) {
        throw new Error("Legacy production state lacks current independent signed acceptance");
      }
    }
    // Keep the exact source bytes' hashes and the complete unmodified source snapshots.
    setPcm4ImportReceipt({
      schema: "pcm4-explicit-legacy-import-v1", requestedBy: actor, importedAt: new Date().toISOString(),
      sourceHashes: Object.fromEntries(Object.entries(sources).map(([kind, bytes]) => [kind, bytes ? digest(bytes) : null])),
      sourcePreimages: Object.fromEntries(Object.entries(sources).map(([kind, bytes]) => [kind, bytes?.toString("utf8") ?? null])),
      originalState: { registry, acceptance },
      privateKeysImported: false,
    });
    return { registryRecords: records.length, acceptanceRecords: runs.length };
  }, true);
}
