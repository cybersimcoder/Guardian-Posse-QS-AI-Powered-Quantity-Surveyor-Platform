import crypto from "node:crypto";
import fs from "node:fs";
import { verifyFullCodecPrecision, type FullCodecPrecisionEvidence } from "@guardian-posse/nucleus-sdk";
import { pcm4CodebookLogic } from "./pcm4CodebookRegistry.js";
import { authorityDocument, setAuthorityDocument, withPcm4Authority } from "./pcm4CodebookAuthority.js";
import { canonicalAcceptanceCases, precisionCasePasses, qualifyingAcceptances } from "./pcm4CodebookEligibility.js";

export type Pcm4AcceptanceCase = {
  caseId: string;
  inputDigest: string;
  decodedDigest: string;
  inputBytes: number;
  packedBytes: number;
  exact: boolean;
  /** Absent on historical records; never manufacture or rewrite old evidence. */
  precision?: FullCodecPrecisionEvidence;
};

export type Pcm4AcceptanceRecord = {
  schema: "pcm4-codebook-acceptance-v1";
  acceptanceDigest: string;
  artifactDigest: string;
  workloadId: string;
  workloadManifestDigest: string;
  codecContract: "nucleus-full-lossless-v2";
  cases: Pcm4AcceptanceCase[];
  passed: boolean;
  runAt: string;
  runBy: string;
  attestedAt: string | null;
  attestedBy: string | null;
  attestationSignerFingerprint: string | null;
  attestationSignature: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  revocationReason: string | null;
};

type AcceptanceState = {
  schema: "pcm4-codebook-acceptance-registry-v1";
  updatedAt: string;
  records: Pcm4AcceptanceRecord[];
};

function trustedPublicKeyPath(): string | null {
  const configured = process.env.NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PATH?.trim();
  return configured || null;
}

function normalizePublicKeyPem(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "").replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
  if (/PRIVATE KEY/i.test(cleaned)) {
    throw new Error("PCM4 acceptance trust root must be a PUBLIC key PEM, never a private key");
  }
  const match = cleaned.match(/-----BEGIN PUBLIC KEY-----([\s\S]*?)-----END PUBLIC KEY-----/);
  if (match) {
    const body = match[1].replace(/\s+/g, "");
    const lines = body.match(/.{1,64}/g) ?? [];
    return `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----`;
  }
  return cleaned;
}

function sha256(value: string | Buffer | Uint8Array): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function requireActor(value: string): string {
  const actor = value.trim().toLowerCase();
  if (!actor.includes("@")) throw new Error("A verified named operator is required");
  return actor;
}

function publicKey(): { key: crypto.KeyObject; fingerprint: string } | null {
  const configuredPath = trustedPublicKeyPath();
  const configuredPem = process.env.NUCLEUS_CODEBOOK_ACCEPTANCE_TRUSTED_PUBLIC_KEY_PEM?.trim();
  let pemBytes: Buffer | string | null = null;
  if (configuredPath && fs.existsSync(configuredPath)) {
    pemBytes = fs.readFileSync(configuredPath);
  } else if (configuredPem) {
    pemBytes = normalizePublicKeyPem(configuredPem);
  }
  if (!pemBytes) return null;
  const key = crypto.createPublicKey(pemBytes);
  if (key.asymmetricKeyType !== "ed25519") {
    throw new Error("The PCM4 acceptance attestation key must be Ed25519");
  }
  return {
    key,
    fingerprint: sha256(key.export({ type: "spki", format: "der" })),
  };
}

function readState(): AcceptanceState {
  return authorityDocument<AcceptanceState>("acceptance");
}

function writeState(state: AcceptanceState): void {
  state.updatedAt = new Date().toISOString();
  setAuthorityDocument("acceptance", state);
}

function signatureBytes(value: string): Buffer {
  const trimmed = value.trim();
  if (/^[a-f0-9]{128}$/i.test(trimmed)) return Buffer.from(trimmed, "hex");
  const decoded = Buffer.from(trimmed, "base64");
  if (decoded.byteLength !== 64) throw new Error("Detached Ed25519 signature must be 64 bytes");
  return decoded;
}

function acceptancePreimage(input: {
  artifactDigest: string;
  workloadId: string;
  workloadManifestDigest: string;
  cases: Pcm4AcceptanceCase[];
  runAt: string;
  runBy: string;
}): string {
  return JSON.stringify({
    schema: "pcm4-codebook-acceptance-v1",
    artifactDigest: input.artifactDigest,
    workloadId: input.workloadId,
    workloadManifestDigest: input.workloadManifestDigest,
    codecContract: "nucleus-full-lossless-v2",
    cases: canonicalAcceptanceCases(input.cases),
    passed: input.cases.length > 0 && input.cases.every(entry =>
      entry.exact && precisionCasePasses(entry)),
    runAt: input.runAt,
    runBy: input.runBy,
  });
}

function findRecord(state: AcceptanceState, digest: string): Pcm4AcceptanceRecord {
  const record = state.records.find(entry => entry.acceptanceDigest === digest.trim().toLowerCase());
  if (!record) throw new Error("Acceptance record was not found");
  return record;
}

class Pcm4CodebookAcceptanceLogic {
  run(input: {
    artifactDigest: string;
    workloadId: string;
    cases: Array<{ caseId: string; bytes: Buffer }>;
    actor: string;
  }): Pcm4AcceptanceRecord {
    const actor = requireActor(input.actor);
    const workloadId = input.workloadId.trim();
    if (!/^[A-Za-z0-9._:-]{3,120}$/.test(workloadId)) {
      throw new Error("A stable workload ID is required");
    }
    if (input.cases.length < 1 || input.cases.length > 100) {
      throw new Error("Acceptance requires between 1 and 100 workload cases");
    }
    const ids = new Set<string>();
    for (const candidate of input.cases) {
      if (!/^[A-Za-z0-9._:-]{1,120}$/.test(candidate.caseId) || ids.has(candidate.caseId)) {
        throw new Error("Acceptance case IDs must be unique stable identifiers");
      }
      if (candidate.bytes.byteLength < 1 || candidate.bytes.byteLength > 10 * 1024 * 1024) {
        throw new Error("Each acceptance case must contain between 1 byte and 10 MiB");
      }
      ids.add(candidate.caseId);
    }
    // Repeated codec execution must not turn 100 individually permitted inputs
    // into a gigabyte of synchronous work on the shared API host.
    if (input.cases.reduce((total, candidate) => total + candidate.bytes.byteLength, 0) > 10 * 1024 * 1024) {
      throw new Error("Acceptance batch must not exceed 10 MiB in total; split larger workloads");
    }

    const { entries } = pcm4CodebookLogic.verifiedEntries(input.artifactDigest);
    const cases = input.cases.map(candidate => {
      const precision = verifyFullCodecPrecision(entries, candidate.bytes);
      return {
        caseId: candidate.caseId,
        inputDigest: precision.inputSha256,
        decodedDigest: precision.decodedSha256,
        inputBytes: candidate.bytes.byteLength,
        packedBytes: precision.packedBytes,
        exact: precision.byteExact,
        precision,
      };
    });
    const workloadManifestDigest = sha256(JSON.stringify(cases.map(entry => ({
      caseId: entry.caseId,
      inputDigest: entry.inputDigest,
      inputBytes: entry.inputBytes,
    }))));
    const runAt = new Date().toISOString();
    const preimage = acceptancePreimage({
      artifactDigest: input.artifactDigest.toLowerCase(),
      workloadId,
      workloadManifestDigest,
      cases,
      runAt,
      runBy: actor,
    });
    const acceptanceDigest = sha256(preimage);
    const record: Pcm4AcceptanceRecord = {
      ...JSON.parse(preimage) as Omit<Pcm4AcceptanceRecord,
        "acceptanceDigest" | "attestedAt" | "attestedBy" | "attestationSignerFingerprint"
        | "attestationSignature" | "revokedAt" | "revokedBy" | "revocationReason">,
      acceptanceDigest,
      attestedAt: null,
      attestedBy: null,
      attestationSignerFingerprint: null,
      attestationSignature: null,
      revokedAt: null,
      revokedBy: null,
      revocationReason: null,
    };
    const state = readState();
    state.records.push(record);
    writeState(state);
    return record;
  }

  attest(acceptanceDigest: string, signature: string, actorValue: string): Pcm4AcceptanceRecord {
    const actor = requireActor(actorValue);
    const trust = publicKey();
    if (!trust) throw new Error("PCM4 acceptance attestation trust root is not configured");
    const state = readState();
    const record = findRecord(state, acceptanceDigest);
    if (!record.passed || record.cases.some(c => !c.exact || c.inputDigest !== c.decodedDigest
      || !precisionCasePasses(c)) || sha256(acceptancePreimage(record)) !== record.acceptanceDigest) {
      throw new Error("A failed or altered byte-exact precision run cannot be attested for promotion");
    }
    if (record.revokedAt) throw new Error("A revoked acceptance run cannot be attested");
    if (record.attestedAt) throw new Error("Acceptance run is already attested");
    const codebook = pcm4CodebookLogic.verifiedEntries(record.artifactDigest).record;
    const disallowed = new Set([
      record.runBy,
      codebook.createdBy,
      codebook.approvedBy,
      codebook.activatedBy,
    ].filter((value): value is string => Boolean(value)));
    if (disallowed.has(actor)) {
      throw new Error("Acceptance attestation requires an independent reviewer");
    }
    const message = Buffer.from(`pcm4-codebook-acceptance-v1:${record.acceptanceDigest}`, "utf8");
    if (!crypto.verify(null, message, trust.key, signatureBytes(signature))) {
      throw new Error("Acceptance attestation signature is invalid");
    }
    record.attestedAt = new Date().toISOString();
    record.attestedBy = actor;
    record.attestationSignerFingerprint = trust.fingerprint;
    record.attestationSignature = signature.trim();
    writeState(state);
    return record;
  }

  revoke(acceptanceDigest: string, actorValue: string, reasonValue: string): Pcm4AcceptanceRecord {
    const actor = requireActor(actorValue);
    const reason = reasonValue.trim();
    if (reason.length < 8 || reason.length > 500) {
      throw new Error("A revocation reason between 8 and 500 characters is required");
    }
    const state = readState();
    const record = findRecord(state, acceptanceDigest);
    if (record.revokedAt) throw new Error("Acceptance run is already revoked");
    record.revokedAt = new Date().toISOString();
    record.revokedBy = actor;
    record.revocationReason = reason;
    writeState(state);
    pcm4CodebookLogic.suspendProduction(record.artifactDigest, actor);
    return record;
  }

  exportRecord(acceptanceDigest: string): Omit<Pcm4AcceptanceRecord,
    "attestationSignature" | "attestedAt" | "attestedBy" | "attestationSignerFingerprint"
    | "revokedAt" | "revokedBy" | "revocationReason"> {
    const record = findRecord(readState(), acceptanceDigest);
    const {
      attestationSignature: _signature,
      attestedAt: _attestedAt,
      attestedBy: _attestedBy,
      attestationSignerFingerprint: _fingerprint,
      revokedAt: _revokedAt,
      revokedBy: _revokedBy,
      revocationReason: _reason,
      ...exported
    } = record;
    return exported;
  }

  status(artifactDigest?: string): {
    trustedReviewerConfigured: boolean;
    trustedReviewerFingerprint: string | null;
    signedPayloadContract: "pcm4-codebook-acceptance-v1:<acceptanceDigest>";
    promotionEligible: boolean;
    records: Array<Omit<Pcm4AcceptanceRecord, "attestationSignature">>;
  } {
    const trust = publicKey();
    const records = readState().records
      .filter(record => !artifactDigest || record.artifactDigest === artifactDigest.toLowerCase());
    const codebooks = authorityDocument<{ records: import("./pcm4CodebookRegistry.js").Pcm4CodebookRecord[] }>("registry").records;
    const promotionEligible = codebooks.some(codebook =>
      (!artifactDigest || codebook.artifactDigest === artifactDigest.toLowerCase()) &&
      codebook.state !== "revoked" && qualifyingAcceptances(codebook).length > 0);
    return {
      trustedReviewerConfigured: Boolean(trust),
      trustedReviewerFingerprint: trust?.fingerprint ?? null,
      signedPayloadContract: "pcm4-codebook-acceptance-v1:<acceptanceDigest>",
      promotionEligible,
      records: records.map(({ attestationSignature: _signature, ...record }) => record),
    };
  }
}

export const pcm4AcceptanceLogic = new Pcm4CodebookAcceptanceLogic();
export class Pcm4CodebookAcceptanceRegistry {
  run = (input: Parameters<Pcm4CodebookAcceptanceLogic["run"]>[0]) =>
    withPcm4Authority("acceptance-run", () => pcm4AcceptanceLogic.run(input));
  attest = (digest: string, signature: string, actor: string) =>
    withPcm4Authority("attest-acceptance", () => pcm4AcceptanceLogic.attest(digest, signature, actor));
  revoke = (digest: string, actor: string, reason: string) =>
    withPcm4Authority("revoke-acceptance", () => pcm4AcceptanceLogic.revoke(digest, actor, reason));
  exportRecord = (digest: string) => withPcm4Authority("export-acceptance", () => pcm4AcceptanceLogic.exportRecord(digest));
  status = (digest?: string) => withPcm4Authority("acceptance-status", () => pcm4AcceptanceLogic.status(digest));
}
export const pcm4CodebookAcceptanceRegistry = new Pcm4CodebookAcceptanceRegistry();