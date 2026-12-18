import crypto from "node:crypto";
import fs from "node:fs";
import { authorityDocument, setAuthorityDocument, withPcm4Authority } from "./pcm4CodebookAuthority.js";
import { qualifyingAcceptances } from "./pcm4CodebookEligibility.js";
import {
  verifyCodebookArtifactV2,
  type CodebookEntry,
  type CodebookTrainingProvenance,
  type VerifiedCodebookArtifactV2,
} from "@guardian-posse/nucleus-sdk";

export type Pcm4CodebookState =
  | "candidate"
  | "approved_evaluation"
  | "active_evaluation"
  | "production"
  | "retired"
  | "revoked";

type StoredCodebookArtifactV2 = {
  version: "2";
  codebookId: VerifiedCodebookArtifactV2["codebookId"];
  algorithm: VerifiedCodebookArtifactV2["algorithm"];
  artifactDigest: string;
  training: CodebookTrainingProvenance;
  entries: CodebookEntry[];
};

export type Pcm4CodebookRecord = {
  artifactDigest: string;
  codebookId: string;
  algorithm: string;
  state: Pcm4CodebookState;
  trainingMode: "synthetic-baseline" | "approved-local-corpus";
  sourceDigest: string;
  sourceManifestDigest: string | null;
  sourceFileCount: number;
  sourceBytes: number;
  approvalId: string | null;
  signerFingerprint: string;
  signature: string;
  createdAt: string;
  createdBy: string;
  approvedAt: string | null;
  approvedBy: string | null;
  activatedAt: string | null;
  activatedBy: string | null;
  productionAt?: string | null;
  productionBy?: string | null;
  retiredAt: string | null;
  revokedAt: string | null;
  revokedBy: string | null;
  revocationReason: string | null;
  artifact: StoredCodebookArtifactV2;
};

type RegistryState = {
  schema: "pcm4-codebook-registry-v1";
  updatedAt: string;
  records: Pcm4CodebookRecord[];
};

export type Pcm4CodebookStatus = {
  schema: "pcm4-nucleus-edge-v1";
  product: {
    name: "PCM4 Nucleus Edge";
    productionProfile: "nucleus-lossless";
    codebookProfile: "nucleus-codebook-evaluation";
  };
  readiness: {
    productionLossless: "available";
    codebookMode: "not_configured" | "candidate" | "approved_evaluation" | "active_evaluation" | "production" | "revoked";
    productionPromotionAllowed: boolean;
    reason: string;
  };
  trust: {
    signatureAlgorithm: "Ed25519";
    trustedPublicKeyConfigured: boolean;
    trustedSignerFingerprint: string | null;
    signedPayloadContract: "nucleus-codebook-v2:<artifactDigest>";
  };
  activeCodebook: Omit<Pcm4CodebookRecord, "artifact" | "signature"> | null;
  codebooks: Array<Omit<Pcm4CodebookRecord, "artifact" | "signature">>;
  policy: {
    codebooksAreEncryptionKeys: false;
    aiCanAuthorizeLifecycleChanges: false;
    activationRequiresNamedSuperAdmin: true;
    codebookModeIsProductionCertified: boolean;
  };
};

function trustedPublicKeyPath(): string | null {
  const configured = process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PATH?.trim();
  return configured || null;
}

function normalizePublicKeyPem(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, "").replace(/\\n/g, "\n").replace(/\r\n?/g, "\n");
  if (/PRIVATE KEY/i.test(cleaned)) {
    throw new Error("PCM4 Codebook trust root must be a PUBLIC key PEM, never a private key");
  }
  const match = cleaned.match(/-----BEGIN PUBLIC KEY-----([\s\S]*?)-----END PUBLIC KEY-----/);
  if (match) {
    const body = match[1].replace(/\s+/g, "");
    const lines = body.match(/.{1,64}/g) ?? [];
    return `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----`;
  }
  return cleaned;
}

function sha256(value: string | Buffer): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function publicKey(): { key: crypto.KeyObject; fingerprint: string } | null {
  const configuredPath = trustedPublicKeyPath();
  const configuredPem = process.env.NUCLEUS_CODEBOOK_TRUSTED_PUBLIC_KEY_PEM?.trim();
  let pemBytes: Buffer | string | null = null;
  if (configuredPath && fs.existsSync(configuredPath)) {
    pemBytes = fs.readFileSync(configuredPath);
  } else if (configuredPem) {
    pemBytes = normalizePublicKeyPem(configuredPem);
  }
  if (!pemBytes) return null;
  const key = crypto.createPublicKey(pemBytes);
  if (key.asymmetricKeyType !== "ed25519") {
    throw new Error("The PCM4 trusted Codebook key must be Ed25519");
  }
  const der = key.export({ type: "spki", format: "der" });
  return { key, fingerprint: sha256(der) };
}

function readState(): RegistryState {
  return authorityDocument<RegistryState>("registry");
}

function writeState(state: RegistryState): void {
  state.updatedAt = new Date().toISOString();
  setAuthorityDocument("registry", state);
}

function publicRecord(record: Pcm4CodebookRecord): Omit<Pcm4CodebookRecord, "artifact" | "signature"> {
  const { artifact: _artifact, signature: _signature, ...rest } = record;
  return rest;
}

function signatureBytes(value: string): Buffer {
  const trimmed = value.trim();
  if (/^[a-f0-9]{128}$/i.test(trimmed)) return Buffer.from(trimmed, "hex");
  const decoded = Buffer.from(trimmed, "base64");
  if (decoded.byteLength !== 64) throw new Error("Detached Ed25519 signature must be 64 bytes");
  return decoded;
}

function requireActor(actor: string): string {
  const normalized = actor.trim().toLowerCase();
  if (!normalized.includes("@")) throw new Error("A verified named operator is required");
  return normalized;
}

function findRecord(state: RegistryState, digest: string): Pcm4CodebookRecord {
  const normalized = digest.trim().toLowerCase();
  const record = state.records.find(entry => entry.artifactDigest === normalized);
  if (!record) throw new Error("Codebook artifact was not found");
  return record;
}

class Pcm4CodebookRegistryLogic {
  revalidateProduction(): void {
    const state = readState();
    const trust = publicKey();
    let changed = false;
    for (const record of state.records) {
      if (record.state !== "production") continue;
      const artifact = verifyCodebookArtifactV2(record.artifact, record.artifactDigest);
      const trusted = trust?.fingerprint === record.signerFingerprint && crypto.verify(null,
        Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`), trust.key, signatureBytes(record.signature));
      if (!trusted || !record.productionBy || !qualifyingAcceptances(record, record.productionBy).length) {
        record.state = "active_evaluation";
        changed = true;
      }
    }
    if (changed) writeState(state);
  }
  status(): Pcm4CodebookStatus {
    this.revalidateProduction();
    const state = readState();
    const trust = publicKey();
    const active = state.records.find(record =>
      record.state === "active_evaluation" || record.state === "production",
    ) ?? null;
    const isProduction = active?.state === "production";
    const latest = active ?? state.records.at(-1) ?? null;
    const codebookMode = isProduction
      ? "production"
      : active
      ? "active_evaluation"
      : latest?.state === "approved_evaluation"
        ? "approved_evaluation"
        : latest?.state === "candidate"
          ? "candidate"
          : latest?.state === "revoked"
            ? "revoked"
            : "not_configured";
    const reason = isProduction
      ? "The active Codebook passed representative byte-exact acceptance, independent attestation, and explicit named production promotion."
      : active
      ? "A signed Codebook is active for evaluation. Production promotion requires representative byte-exact acceptance, independent attestation, and a separate named promotion action."
      : trust
        ? "A trusted signer is configured, but no signed Codebook is active for evaluation."
        : "The lossless Nucleus profile is available. Codebook evaluation is blocked until an Ed25519 trust root is configured.";
    return {
      schema: "pcm4-nucleus-edge-v1",
      product: {
        name: "PCM4 Nucleus Edge",
        productionProfile: "nucleus-lossless",
        codebookProfile: "nucleus-codebook-evaluation",
      },
      readiness: {
        productionLossless: "available",
        codebookMode,
        productionPromotionAllowed: isProduction,
        reason,
      },
      trust: {
        signatureAlgorithm: "Ed25519",
        trustedPublicKeyConfigured: Boolean(trust),
        trustedSignerFingerprint: trust?.fingerprint ?? null,
        signedPayloadContract: "nucleus-codebook-v2:<artifactDigest>",
      },
      activeCodebook: active ? publicRecord(active) : null,
      codebooks: state.records.map(publicRecord),
      policy: {
        codebooksAreEncryptionKeys: false,
        aiCanAuthorizeLifecycleChanges: false,
        activationRequiresNamedSuperAdmin: true,
        codebookModeIsProductionCertified: false,
      },
    };
  }

  registerCandidate(input: {
    artifact: unknown;
    signature: string;
    actor: string;
  }): Pcm4CodebookRecord {
    const actor = requireActor(input.actor);
    const trust = publicKey();
    if (!trust) throw new Error("PCM4 Codebook trust root is not configured");
    const artifact = verifyCodebookArtifactV2(input.artifact);
    const message = Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`, "utf8");
    if (!crypto.verify(null, message, trust.key, signatureBytes(input.signature))) {
      throw new Error("Codebook detached signature is invalid for the configured trust root");
    }
    const state = readState();
    if (state.records.some(record => record.artifactDigest === artifact.artifactDigest)) {
      throw new Error("Codebook artifact is already registered");
    }
    const now = new Date().toISOString();
    const record: Pcm4CodebookRecord = {
      artifactDigest: artifact.artifactDigest,
      codebookId: artifact.codebookId,
      algorithm: artifact.algorithm,
      state: "candidate",
      trainingMode: artifact.provenance.mode,
      sourceDigest: artifact.provenance.sourceDigest,
      sourceManifestDigest: artifact.provenance.sourceManifestDigest,
      sourceFileCount: artifact.provenance.sourceFileCount,
      sourceBytes: artifact.provenance.sourceBytes,
      approvalId: artifact.provenance.approvalId,
      signerFingerprint: trust.fingerprint,
      signature: input.signature.trim(),
      createdAt: now,
      createdBy: actor,
      approvedAt: null,
      approvedBy: null,
      activatedAt: null,
      activatedBy: null,
      productionAt: null,
      productionBy: null,
      retiredAt: null,
      revokedAt: null,
      revokedBy: null,
      revocationReason: null,
      artifact: {
        version: artifact.version,
        codebookId: artifact.codebookId,
        algorithm: artifact.algorithm,
        artifactDigest: artifact.artifactDigest,
        training: artifact.provenance,
        entries: artifact.entries,
      },
    };
    state.records.push(record);
    writeState(state);
    return record;
  }

  approve(digest: string, actorValue: string): Pcm4CodebookRecord {
    const actor = requireActor(actorValue);
    const state = readState();
    const record = findRecord(state, digest);
    if (record.state !== "candidate") throw new Error("Only a candidate Codebook can be approved");
    record.state = "approved_evaluation";
    record.approvedAt = new Date().toISOString();
    record.approvedBy = actor;
    writeState(state);
    return record;
  }

  activate(digest: string, actorValue: string): Pcm4CodebookRecord {
    const actor = requireActor(actorValue);
    const state = readState();
    const record = findRecord(state, digest);
    if (record.state !== "approved_evaluation" && record.state !== "retired") {
      throw new Error("Only an approved or retired Codebook can be activated for evaluation");
    }
    const trust = publicKey();
    if (!trust || trust.fingerprint !== record.signerFingerprint) {
      throw new Error("The registered Codebook signer no longer matches the configured trust root");
    }
    const artifact = verifyCodebookArtifactV2(record.artifact, record.artifactDigest);
    const message = Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`, "utf8");
    if (!crypto.verify(null, message, trust.key, signatureBytes(record.signature))) {
      throw new Error("Codebook signature revalidation failed");
    }
    const now = new Date().toISOString();
    for (const existing of state.records) {
      if (existing.state === "active_evaluation" || existing.state === "production") {
        existing.state = "retired";
        existing.retiredAt = now;
      }
    }
    record.state = "active_evaluation";
    record.activatedAt = now;
    record.activatedBy = actor;
    record.retiredAt = null;
    writeState(state);
    return record;
  }

  promote(digest: string, actorValue: string): Pcm4CodebookRecord {
    const actor = requireActor(actorValue);
    const state = readState();
    const record = findRecord(state, digest);
    if (record.state !== "active_evaluation") {
      throw new Error("Only an active evaluation Codebook can be promoted to production");
    }
    const lifecycleActors = new Set([
      record.createdBy,
      record.approvedBy,
      record.activatedBy,
    ].filter((value): value is string => Boolean(value)));
    if (lifecycleActors.has(actor)) {
      throw new Error("Production promotion requires a named operator distinct from prior lifecycle actors");
    }
    if (!qualifyingAcceptances(record, actor).length) {
      throw new Error("Production promotion requires current independently attested byte-exact acceptance");
    }
    const trust = publicKey();
    if (!trust || trust.fingerprint !== record.signerFingerprint) {
      throw new Error("The registered Codebook signer no longer matches the configured trust root");
    }
    const artifact = verifyCodebookArtifactV2(record.artifact, record.artifactDigest);
    if (!crypto.verify(
      null,
      Buffer.from(`nucleus-codebook-v2:${artifact.artifactDigest}`, "utf8"),
      trust.key,
      signatureBytes(record.signature),
    )) {
      throw new Error("Codebook signature revalidation failed");
    }
    record.state = "production";
    record.productionAt = new Date().toISOString();
    record.productionBy = actor;
    writeState(state);
    return record;
  }

  suspendProduction(digest: string, actorValue: string): Pcm4CodebookRecord {
    const actor = requireActor(actorValue);
    const state = readState();
    const record = findRecord(state, digest);
    if (record.state !== "production") return record;
    record.state = "active_evaluation";
    writeState(state);
    return record;
  }

  revoke(digest: string, actorValue: string, reasonValue: string): Pcm4CodebookRecord {
    const actor = requireActor(actorValue);
    const reason = reasonValue.trim();
    if (reason.length < 8 || reason.length > 500) {
      throw new Error("A revocation reason between 8 and 500 characters is required");
    }
    const state = readState();
    const record = findRecord(state, digest);
    if (record.state === "revoked") throw new Error("Codebook artifact is already revoked");
    record.state = "revoked";
    record.revokedAt = new Date().toISOString();
    record.revokedBy = actor;
    record.revocationReason = reason;
    writeState(state);
    return record;
  }

  activeEntries(): {
    entries: CodebookEntry[];
    artifactDigest: string;
    state: "active_evaluation" | "production";
  } | null {
    this.revalidateProduction();
    const state = readState();
    const active = state.records.find(record =>
      record.state === "active_evaluation" || record.state === "production",
    );
    if (!active) return null;
    const trust = publicKey();
    if (!trust || trust.fingerprint !== active.signerFingerprint || !crypto.verify(null,
      Buffer.from(`nucleus-codebook-v2:${active.artifactDigest}`), trust.key, signatureBytes(active.signature))) {
      throw new Error("Active Codebook no longer has a valid pinned signer");
    }
    const verified = verifyCodebookArtifactV2(active.artifact, active.artifactDigest);
    return {
      entries: verified.entries,
      artifactDigest: verified.artifactDigest,
      state: active.state as "active_evaluation" | "production",
    };
  }

  activeSyncBundle(): {
    schema: "gp.pcm4.codebook-sync.v1";
    evaluatedAt: string;
    active: {
      artifactDigest: string;
      codebookId: string;
      algorithm: string;
      state: "active_evaluation" | "production";
      signerFingerprint: string;
      signature: string;
      artifact: StoredCodebookArtifactV2;
    } | null;
    revokedDigests: string[];
  } {
    this.revalidateProduction();
    const state = readState();
    const revokedDigests = state.records
      .filter(record => record.state === "revoked")
      .map(record => record.artifactDigest);
    const active = state.records.find(record =>
      record.state === "active_evaluation" || record.state === "production",
    );
    if (!active) {
      return {
        schema: "gp.pcm4.codebook-sync.v1",
        evaluatedAt: new Date().toISOString(),
        active: null,
        revokedDigests,
      };
    }
    const trust = publicKey();
    if (!trust || trust.fingerprint !== active.signerFingerprint || !crypto.verify(null,
      Buffer.from(`nucleus-codebook-v2:${active.artifactDigest}`), trust.key, signatureBytes(active.signature))) {
      return {
        schema: "gp.pcm4.codebook-sync.v1",
        evaluatedAt: new Date().toISOString(),
        active: null,
        revokedDigests,
      };
    }
    verifyCodebookArtifactV2(active.artifact, active.artifactDigest);
    return {
      schema: "gp.pcm4.codebook-sync.v1",
      evaluatedAt: new Date().toISOString(),
      active: {
        artifactDigest: active.artifactDigest,
        codebookId: active.codebookId,
        algorithm: active.algorithm,
        state: active.state as "active_evaluation" | "production",
        signerFingerprint: active.signerFingerprint,
        signature: active.signature,
        artifact: active.artifact,
      },
      revokedDigests,
    };
  }

  verifiedEntries(artifactDigest: string): {
    entries: CodebookEntry[];
    record: Omit<Pcm4CodebookRecord, "artifact" | "signature">;
  } {
    const state = readState();
    const record = findRecord(state, artifactDigest);
    if (record.state === "revoked") throw new Error("Revoked Codebooks cannot be accepted");
    const verified = verifyCodebookArtifactV2(record.artifact, record.artifactDigest);
    return { entries: verified.entries, record: publicRecord(record) };
  }
}

// Logic access still requires the shared transaction; used for cross-registry checks.
export const pcm4CodebookLogic = new Pcm4CodebookRegistryLogic();
export class Pcm4CodebookRegistry {
  status = () => withPcm4Authority("status-revalidation", () => pcm4CodebookLogic.status());
  registerCandidate = (input: Parameters<Pcm4CodebookRegistryLogic["registerCandidate"]>[0]) =>
    withPcm4Authority("register-candidate", () => pcm4CodebookLogic.registerCandidate(input));
  approve = (digest: string, actor: string) => withPcm4Authority("approve", () => pcm4CodebookLogic.approve(digest, actor));
  activate = (digest: string, actor: string) => withPcm4Authority("activate-evaluation", () => pcm4CodebookLogic.activate(digest, actor));
  promote = (digest: string, actor: string) => withPcm4Authority("promote", () => pcm4CodebookLogic.promote(digest, actor));
  suspendProduction = (digest: string, actor: string) =>
    withPcm4Authority("suspend-production", () => pcm4CodebookLogic.suspendProduction(digest, actor));
  revoke = (digest: string, actor: string, reason: string) =>
    withPcm4Authority("revoke-codebook", () => pcm4CodebookLogic.revoke(digest, actor, reason));
  activeEntries = () => withPcm4Authority("codec-admission", () => pcm4CodebookLogic.activeEntries());
  activeSyncBundle = () => withPcm4Authority("codec-sync", () => pcm4CodebookLogic.activeSyncBundle());
  verifiedEntries = (digest: string) => withPcm4Authority("verify-artifact", () => pcm4CodebookLogic.verifiedEntries(digest));
}
export const pcm4CodebookRegistry = new Pcm4CodebookRegistry();