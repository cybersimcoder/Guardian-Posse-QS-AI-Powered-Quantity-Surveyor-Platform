import crypto from "crypto";
import fs from "fs";
import path from "path";

export const MAX_CORPUS_BYTES = 50 * 1024 * 1024;
export const MAX_CORPUS_SAMPLES = 10_000_000;
export const ALLOWED_CORPUS_CONTENT_TYPES = new Set([
  "text/plain",
  "text/csv",
  "application/csv",
  "application/json",
  "application/x-ndjson",
  "application/jsonl",
  "text/markdown",
]);

export type CorpusStorageKind = "object-store-encrypted" | "local-encrypted";

export type CorpusEnvelope = {
  algorithm: "aes-256-gcm";
  keyDerivation: "hkdf-sha256-session-secret-v1";
  iv: string;
  authTag: string;
  ciphertextSha256: string;
};

export type CorpusUploadGrant = {
  objectPath: string;
  ownerEmail: string;
  name: string;
  size: number;
  contentType: string;
  expiresAt: number;
};

export type CorpusManifestInput = {
  corpusId: string;
  profileId: string;
  profileVersion: string;
  domainId: string;
  filename: string;
  contentType: string;
  sourceSha256: string;
  sourceBytes: number;
  collectionMethod: string;
  temporalRange: string | null;
  purpose: string;
};

const PROFILE_ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/i;
const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const STAGING_PATH_RE = /^\/objects\/cbs-corpus\/staging\/[0-9a-f-]{36}$/;
const LOCAL_RELATIVE_PATH_RE = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,255}$/;
const UPLOAD_TOKEN_TTL_MS = 15 * 60 * 1000;

export function sha256(value: string | Buffer): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(value);
}

export function validateCorpusDescriptor(value: {
  profileId?: unknown;
  profileVersion?: unknown;
  domainId?: unknown;
  name?: unknown;
  size?: unknown;
  contentType?: unknown;
  collectionMethod?: unknown;
  temporalRange?: unknown;
  purpose?: unknown;
  retentionUntil?: unknown;
  maxSampleCount?: unknown;
}): string | null {
  if (typeof value.profileId !== "string" || !PROFILE_ID_RE.test(value.profileId)) {
    return "invalid_profile_id";
  }
  if (typeof value.profileVersion !== "string" || !SEMVER_RE.test(value.profileVersion)) {
    return "invalid_profile_version";
  }
  if (typeof value.domainId !== "string" || !PROFILE_ID_RE.test(value.domainId)) {
    return "invalid_domain_id";
  }
  if (
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 160 ||
    value.name.includes("/") ||
    value.name.includes("\\")
  ) {
    return "invalid_name";
  }
  if (
    typeof value.size !== "number" ||
    !Number.isSafeInteger(value.size) ||
    value.size <= 0 ||
    value.size > MAX_CORPUS_BYTES
  ) {
    return "invalid_size";
  }
  if (typeof value.contentType !== "string" || !ALLOWED_CORPUS_CONTENT_TYPES.has(value.contentType)) {
    return "unsupported_content_type";
  }
  for (const [key, max] of [["collectionMethod", 160], ["purpose", 500]] as const) {
    const field = value[key];
    if (typeof field !== "string" || !field.trim() || field.length > max) return `invalid_${key}`;
  }
  if (value.temporalRange !== undefined && value.temporalRange !== null && (
    typeof value.temporalRange !== "string" || value.temporalRange.length > 160
  )) {
    return "invalid_temporal_range";
  }
  if (typeof value.retentionUntil !== "string" || Number.isNaN(Date.parse(value.retentionUntil))) {
    return "invalid_retention_until";
  }
  if (
    typeof value.maxSampleCount !== "number" ||
    !Number.isSafeInteger(value.maxSampleCount) ||
    value.maxSampleCount < 1 ||
    value.maxSampleCount > MAX_CORPUS_SAMPLES
  ) {
    return "invalid_max_sample_count";
  }
  return null;
}

export function validateStagingPath(value: unknown): value is string {
  return typeof value === "string" && STAGING_PATH_RE.test(value);
}

export function validateLocalRelativePath(value: unknown): value is string {
  return typeof value === "string" &&
    LOCAL_RELATIVE_PATH_RE.test(value) &&
    !value.includes("..") &&
    !path.isAbsolute(value);
}

export function buildCorpusManifest(input: CorpusManifestInput): { manifest: Record<string, unknown>; sha256: string } {
  const manifest = {
    schema: "guardian-approved-corpus-manifest-v1",
    corpusId: input.corpusId,
    profile: { id: input.profileId, version: input.profileVersion, domainId: input.domainId },
    source: {
      filename: input.filename,
      contentType: input.contentType,
      sha256: input.sourceSha256,
      bytes: input.sourceBytes,
      documentCount: 1,
    },
    collectionMethod: input.collectionMethod,
    temporalRange: input.temporalRange,
    purpose: input.purpose,
  };
  return { manifest, sha256: sha256(canonicalJson(manifest)) };
}

function corpusKey(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("corpus_custody_key_unavailable");
  return Buffer.from(crypto.hkdfSync(
    "sha256",
    Buffer.from(secret, "utf8"),
    Buffer.from("guardian-posse-corpus-custody-v1", "utf8"),
    Buffer.from("approved-corpus-source-bytes", "utf8"),
    32,
  ));
}

export function encryptCorpusBytes(source: Buffer): { ciphertext: Buffer; envelope: CorpusEnvelope } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", corpusKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(source), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext,
    envelope: {
      algorithm: "aes-256-gcm",
      keyDerivation: "hkdf-sha256-session-secret-v1",
      iv: iv.toString("base64"),
      authTag: authTag.toString("base64"),
      ciphertextSha256: sha256(ciphertext),
    },
  };
}

export function decryptCorpusBytes(ciphertext: Buffer, envelope: CorpusEnvelope): Buffer {
  if (
    envelope.algorithm !== "aes-256-gcm" ||
    envelope.keyDerivation !== "hkdf-sha256-session-secret-v1" ||
    !/^[a-f0-9]{64}$/.test(envelope.ciphertextSha256) ||
    !crypto.timingSafeEqual(Buffer.from(sha256(ciphertext), "hex"), Buffer.from(envelope.ciphertextSha256, "hex"))
  ) {
    throw new Error("corpus_ciphertext_integrity_failed");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    corpusKey(),
    Buffer.from(envelope.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(envelope.authTag, "base64"));
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function tokenSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("corpus_upload_token_unavailable");
  return secret;
}

export function buildCorpusUploadToken(grant: CorpusUploadGrant): string {
  const encoded = Buffer.from(JSON.stringify(grant)).toString("base64url");
  const mac = crypto.createHmac("sha256", tokenSecret()).update(encoded).digest("base64url");
  return `${encoded}.${mac}`;
}

export function verifyCorpusUploadToken(token: string, ownerEmail: string): CorpusUploadGrant | "invalid_token" | "expired_token" | "wrong_owner" {
  const [encoded, mac, extra] = token.split(".");
  if (!encoded || !mac || extra) return "invalid_token";
  const expected = crypto.createHmac("sha256", tokenSecret()).update(encoded).digest("base64url");
  if (mac.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) {
    return "invalid_token";
  }
  try {
    const grant = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as CorpusUploadGrant;
    if (!validateStagingPath(grant.objectPath) || grant.ownerEmail !== ownerEmail) {
      return grant.ownerEmail === ownerEmail ? "invalid_token" : "wrong_owner";
    }
    if (!Number.isSafeInteger(grant.size) || grant.size < 1 || grant.size > MAX_CORPUS_BYTES) {
      return "invalid_token";
    }
    if (!ALLOWED_CORPUS_CONTENT_TYPES.has(grant.contentType) || Date.now() > grant.expiresAt) {
      return Date.now() > grant.expiresAt ? "expired_token" : "invalid_token";
    }
    return grant;
  } catch {
    return "invalid_token";
  }
}

export function corpusUploadGrant(input: Omit<CorpusUploadGrant, "objectPath" | "expiresAt"> & { objectPath: string }): CorpusUploadGrant {
  return { ...input, expiresAt: Date.now() + UPLOAD_TOKEN_TTL_MS };
}

export function readLocalStagedCorpus(root: string, relativePath: string): Buffer {
  if (!validateLocalRelativePath(relativePath)) throw new Error("invalid_local_staging_path");
  const rootPath = path.resolve(root);
  const target = path.resolve(rootPath, relativePath);
  if (!target.startsWith(`${rootPath}${path.sep}`)) throw new Error("invalid_local_staging_path");
  const stat = fs.lstatSync(target);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size <= 0 || stat.size > MAX_CORPUS_BYTES) {
    throw new Error("invalid_local_staged_corpus");
  }
  return fs.readFileSync(target);
}

/**
 * A storage write cannot share a transaction with the custody database. Every
 * caller that writes ciphertext first must use this guard so a failed registry
 * insert removes the otherwise-untracked bytes before the error escapes.
 */
export async function persistWithCorpusCompensation<T>(
  persist: () => Promise<T>,
  removeUntrackedCiphertext: () => Promise<void> | void,
): Promise<T> {
  try {
    return await persist();
  } catch (error) {
    await removeUntrackedCiphertext();
    throw error;
  }
}