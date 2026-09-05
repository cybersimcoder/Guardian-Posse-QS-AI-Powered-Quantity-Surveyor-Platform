/**
 * Customer-ready Sovereign release gate.  This is deliberately separate from
 * install planning: plans and unsigned install receipts are useful evidence,
 * but can never make a release READY.
 */
import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { pool } from "@workspace/db";
import {
  loadSovereignArtifactTrustedKeys,
  resolveSovereignReleaseBinding,
  verifyExternallyTrustedEd25519,
} from "../lib/sovereignPackage.js";
import { resolveTrainingPackBindingWithQuery } from "./fpeTrainingPackBinding.js";

export const DOGFOOD_ROLES = ["BUILDER", "INSTALLER", "ADVERSARIAL", "EVIDENCE", "PRODUCT_BOUNDARY", "PLATFORM"] as const;
export type DogfoodRole = typeof DOGFOOD_ROLES[number];
export type LessonState = "OBSERVED" | "REPRODUCED" | "VALIDATED" | "TRAINING_APPROVED";
const order: Record<LessonState, number> = { OBSERVED: 0, REPRODUCED: 1, VALIDATED: 2, TRAINING_APPROVED: 3 };

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const object = value as Record<string, unknown>;
  return `{${Object.keys(object).sort().map(k => `${JSON.stringify(k)}:${canonicalJson(object[k])}`).join(",")}}`;
}
export const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

/** Returns a learning record safe to put in a training pack; refuses secrets rather than guessing. */
export function sanitizeLearningRecord(input: unknown): unknown {
  const allowed = new Set(["scenarioId", "failureClass", "expectedBehavior", "observedBehavior", "boundedCause", "remediation", "regressionTest", "productBoundary", "evidenceRefs"]);
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Learning record must be a structured object");
  const forbiddenKey = /(?:password|secret|token|api[_-]?key|authorization|cookie|private[_-]?key|credential|cui|customer|prompt)/i;
  const forbiddenValue = /(?:-----BEGIN(?: [A-Z]+)?(?: PRIVATE)? KEY-----|(?:sk|pk|ghp)_[A-Za-z0-9_-]{16,}|bearer\s+\S+|authorization:|password\s*[=:]|https?:\/\/[^/\s:@]+:[^@\s]+@|\b(?:ssn|social security|date of birth)\b)/i;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (v.length > 2000 || forbiddenValue.test(v)) throw new Error("Learning record contains secret, credential, PII, or oversized raw sensitive payload");
      return v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(v as Record<string, unknown>)) {
        if (!allowed.has(key) && v === input) throw new Error(`Learning record field '${key}' is not allowlisted`);
        if (forbiddenKey.test(key)) throw new Error(`Learning record field '${key}' is not permitted`);
        out[key] = walk(value);
      }
      return out;
    }
    return v;
  };
  const record = walk(input) as Record<string, unknown>;
  for (const required of allowed) if (!(required in record)) throw new Error(`Learning record field '${required}' is required`);
  for (const field of [...allowed].filter(field => field !== "evidenceRefs")) {
    if (typeof record[field] !== "string" || !(record[field] as string).trim() || (record[field] as string).length > 1000) {
      throw new Error(`Learning record field '${field}' must be a bounded non-empty string`);
    }
  }
  if (!Array.isArray(record.evidenceRefs) || !record.evidenceRefs.length || record.evidenceRefs.length > 20 ||
    !record.evidenceRefs.every(ref => typeof ref === "string" && /^(?:sha256:)?[a-f0-9]{64}$/i.test(ref))) {
    throw new Error("Learning record evidenceRefs must be bounded SHA-256 evidence identifiers");
  }
  return record;
}

let schema: Promise<void> | undefined;
export function ensureDogfoodingSchema(): Promise<void> {
  schema ??= pool.query(`
    CREATE TABLE IF NOT EXISTS sovereign_dogfood_releases (
      release_id TEXT PRIMARY KEY, owner_email TEXT NOT NULL, package_id TEXT NOT NULL,
      artifact_digest TEXT NOT NULL, manifest_digest TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'OBSERVED',
      status TEXT NOT NULL DEFAULT 'NOT_READY', drift_reason TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    ALTER TABLE sovereign_dogfood_releases ADD COLUMN IF NOT EXISTS component_id TEXT;
    ALTER TABLE sovereign_dogfood_releases ADD COLUMN IF NOT EXISTS version TEXT;
    ALTER TABLE sovereign_dogfood_releases ADD COLUMN IF NOT EXISTS source_descriptor JSONB;
    CREATE TABLE IF NOT EXISTS sovereign_dogfood_runs (
      release_id TEXT NOT NULL REFERENCES sovereign_dogfood_releases(release_id) ON DELETE CASCADE,
      run_id TEXT NOT NULL, receipt_digest TEXT NOT NULL, signed_receipt BOOLEAN NOT NULL DEFAULT false,
      installed_by TEXT NOT NULL, plan_digest TEXT, receipt_json JSONB, canonical_payload JSONB, signature TEXT,
      key_id TEXT, expires_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(release_id, run_id)
    );
    CREATE TABLE IF NOT EXISTS sovereign_dogfood_observations (
      observation_id TEXT PRIMARY KEY, release_id TEXT NOT NULL REFERENCES sovereign_dogfood_releases(release_id) ON DELETE CASCADE,
      state TEXT NOT NULL DEFAULT 'OBSERVED', record JSONB NOT NULL, record_digest TEXT NOT NULL, actor TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(release_id, record_digest)
    );
    CREATE TABLE IF NOT EXISTS sovereign_dogfood_reviews (
      release_id TEXT NOT NULL REFERENCES sovereign_dogfood_releases(release_id) ON DELETE CASCADE, role TEXT NOT NULL,
      actor TEXT NOT NULL, approved BOOLEAN NOT NULL, signature_valid BOOLEAN NOT NULL, expires_at TIMESTAMPTZ,
      review_digest TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(release_id, role)
    );
    ALTER TABLE sovereign_dogfood_reviews ADD COLUMN IF NOT EXISTS canonical_payload JSONB;
    ALTER TABLE sovereign_dogfood_reviews ADD COLUMN IF NOT EXISTS signature TEXT;
    ALTER TABLE sovereign_dogfood_reviews ADD COLUMN IF NOT EXISTS key_id TEXT;
    CREATE TABLE IF NOT EXISTS sovereign_dogfood_installer_keys (
      actor TEXT NOT NULL, key_id TEXT NOT NULL, public_key TEXT NOT NULL, revoked_at TIMESTAMPTZ,
      expires_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(actor,key_id), UNIQUE(key_id)
    );
    ALTER TABLE sovereign_dogfood_installer_keys ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
    CREATE TABLE IF NOT EXISTS sovereign_dogfood_reviewer_keys (
      actor TEXT NOT NULL, key_id TEXT NOT NULL, public_key TEXT NOT NULL, revoked_at TIMESTAMPTZ,
      expires_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(actor,key_id), UNIQUE(key_id)
    );
    ALTER TABLE sovereign_dogfood_reviewer_keys ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
    CREATE UNIQUE INDEX IF NOT EXISTS sovereign_dogfood_review_digest_once ON sovereign_dogfood_reviews(review_digest);
    CREATE UNIQUE INDEX IF NOT EXISTS sovereign_dogfood_review_actor_once
      ON sovereign_dogfood_reviews(release_id, actor);
    CREATE TABLE IF NOT EXISTS sovereign_dogfood_training (
      release_id TEXT PRIMARY KEY REFERENCES sovereign_dogfood_releases(release_id) ON DELETE CASCADE,
      pack_id TEXT NOT NULL, pack_version TEXT NOT NULL, content_digest TEXT NOT NULL, model_identity TEXT NOT NULL,
      adapter_identity TEXT, approved_by TEXT, approved_at TIMESTAMPTZ, UNIQUE(release_id, pack_id, pack_version)
    );
    ALTER TABLE sovereign_dogfood_training ADD COLUMN IF NOT EXISTS canonical_payload JSONB;
    ALTER TABLE sovereign_dogfood_training ADD COLUMN IF NOT EXISTS signature TEXT;
    ALTER TABLE sovereign_dogfood_training ADD COLUMN IF NOT EXISTS key_id TEXT;
    ALTER TABLE sovereign_dogfood_training ADD COLUMN IF NOT EXISTS approval_actor TEXT;
    ALTER TABLE sovereign_dogfood_training ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
    ALTER TABLE sovereign_dogfood_runs ADD COLUMN IF NOT EXISTS plan_digest TEXT;
    ALTER TABLE sovereign_dogfood_runs ADD COLUMN IF NOT EXISTS receipt_json JSONB;
    ALTER TABLE sovereign_dogfood_runs ADD COLUMN IF NOT EXISTS canonical_payload JSONB;
    ALTER TABLE sovereign_dogfood_runs ADD COLUMN IF NOT EXISTS signature TEXT;
    ALTER TABLE sovereign_dogfood_runs ADD COLUMN IF NOT EXISTS key_id TEXT;
    ALTER TABLE sovereign_dogfood_runs ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
    CREATE TABLE IF NOT EXISTS sovereign_dogfood_bundles (
      release_id TEXT PRIMARY KEY REFERENCES sovereign_dogfood_releases(release_id) ON DELETE CASCADE,
      payload JSONB NOT NULL, payload_digest TEXT NOT NULL, signature TEXT NOT NULL, key_id TEXT NOT NULL,
      public_key TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE OR REPLACE FUNCTION sovereign_dogfood_lock_release() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP = 'DELETE' THEN
          PERFORM pg_advisory_xact_lock(hashtext(OLD.release_id));
          RETURN OLD;
        END IF;
        PERFORM pg_advisory_xact_lock(hashtext(NEW.release_id));
        RETURN NEW;
      END $$;
    DROP TRIGGER IF EXISTS sovereign_dogfood_release_lock ON sovereign_dogfood_releases;
    CREATE TRIGGER sovereign_dogfood_release_lock BEFORE UPDATE OR DELETE ON sovereign_dogfood_releases
      FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_lock_release();
    DROP TRIGGER IF EXISTS sovereign_dogfood_run_lock ON sovereign_dogfood_runs;
    CREATE TRIGGER sovereign_dogfood_run_lock BEFORE INSERT OR UPDATE OR DELETE ON sovereign_dogfood_runs
      FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_lock_release();
    DROP TRIGGER IF EXISTS sovereign_dogfood_observation_lock ON sovereign_dogfood_observations;
    CREATE TRIGGER sovereign_dogfood_observation_lock BEFORE INSERT OR UPDATE OR DELETE ON sovereign_dogfood_observations
      FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_lock_release();
    DROP TRIGGER IF EXISTS sovereign_dogfood_review_lock ON sovereign_dogfood_reviews;
    CREATE TRIGGER sovereign_dogfood_review_lock BEFORE INSERT OR UPDATE OR DELETE ON sovereign_dogfood_reviews
      FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_lock_release();
    DROP TRIGGER IF EXISTS sovereign_dogfood_training_lock ON sovereign_dogfood_training;
    CREATE TRIGGER sovereign_dogfood_training_lock BEFORE INSERT OR UPDATE OR DELETE ON sovereign_dogfood_training
      FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_lock_release();
    DROP TRIGGER IF EXISTS sovereign_dogfood_bundle_lock ON sovereign_dogfood_bundles;
    CREATE TRIGGER sovereign_dogfood_bundle_lock BEFORE INSERT OR UPDATE OR DELETE ON sovereign_dogfood_bundles
      FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_lock_release();
    CREATE OR REPLACE FUNCTION sovereign_dogfood_enforce_seventh_signer() RETURNS trigger
      LANGUAGE plpgsql AS $$
      DECLARE release_owner TEXT;
      BEGIN
        PERFORM pg_advisory_xact_lock(hashtext(NEW.release_id));
        SELECT owner_email INTO release_owner FROM sovereign_dogfood_releases WHERE release_id=NEW.release_id FOR UPDATE;
        IF TG_TABLE_NAME = 'sovereign_dogfood_training' THEN
          IF NEW.approval_actor IS NULL OR NEW.approval_actor=release_owner OR EXISTS(
            SELECT 1 FROM sovereign_dogfood_reviews WHERE release_id=NEW.release_id AND actor=NEW.approval_actor
          ) THEN RAISE EXCEPTION 'Training approver must be distinct from owner and every role reviewer'; END IF;
        ELSE
          IF NEW.actor=release_owner OR EXISTS(
            SELECT 1 FROM sovereign_dogfood_training WHERE release_id=NEW.release_id AND approval_actor=NEW.actor
          ) THEN RAISE EXCEPTION 'Role reviewer must be distinct from owner and training approver'; END IF;
        END IF;
        RETURN NEW;
      END $$;
    DROP TRIGGER IF EXISTS sovereign_dogfood_training_distinct_actor ON sovereign_dogfood_training;
    CREATE TRIGGER sovereign_dogfood_training_distinct_actor BEFORE INSERT OR UPDATE ON sovereign_dogfood_training
      FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_enforce_seventh_signer();
    DROP TRIGGER IF EXISTS sovereign_dogfood_review_distinct_actor ON sovereign_dogfood_reviews;
    CREATE TRIGGER sovereign_dogfood_review_distinct_actor BEFORE INSERT OR UPDATE ON sovereign_dogfood_reviews
      FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_enforce_seventh_signer();
    CREATE OR REPLACE FUNCTION sovereign_dogfood_training_source_mutated() RETURNS trigger
      LANGUAGE plpgsql AS $$
      DECLARE affected_pack TEXT; affected_release TEXT;
      BEGIN
        FOR affected_pack IN
          SELECT DISTINCT value FROM unnest(ARRAY[
            CASE WHEN TG_OP <> 'INSERT' THEN OLD.pack_id ELSE NULL END,
            CASE WHEN TG_OP <> 'DELETE' THEN NEW.pack_id ELSE NULL END
          ]) value WHERE value IS NOT NULL ORDER BY value
        LOOP
          FOR affected_release IN
            SELECT release_id FROM sovereign_dogfood_training WHERE pack_id=affected_pack ORDER BY release_id
          LOOP
            PERFORM pg_advisory_xact_lock(hashtext(affected_release));
            UPDATE sovereign_dogfood_releases SET status='BLOCKED',
              drift_reason=COALESCE(drift_reason, 'Training source mutation requires re-approval'), updated_at=now()
              WHERE release_id=affected_release;
            DELETE FROM sovereign_dogfood_bundles WHERE release_id=affected_release;
          END LOOP;
        END LOOP;
        IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
        RETURN NEW;
      END $$;
    DO $install$
    BEGIN
      IF to_regclass('fpe_regulation_packs') IS NOT NULL THEN
        DROP TRIGGER IF EXISTS sovereign_dogfood_pack_mutation ON fpe_regulation_packs;
        CREATE TRIGGER sovereign_dogfood_pack_mutation AFTER INSERT OR UPDATE OR DELETE ON fpe_regulation_packs
          FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_training_source_mutated();
      END IF;
      IF to_regclass('fpe_regulation_corpus') IS NOT NULL THEN
        DROP TRIGGER IF EXISTS sovereign_dogfood_corpus_mutation ON fpe_regulation_corpus;
        CREATE TRIGGER sovereign_dogfood_corpus_mutation AFTER INSERT OR UPDATE OR DELETE ON fpe_regulation_corpus
          FOR EACH ROW EXECUTE FUNCTION sovereign_dogfood_training_source_mutated();
      END IF;
    END $install$;
  `).then(() => undefined);
  return schema!;
}

function signingAuthority() {
  const pem = process.env.SOVEREIGN_DOGFOOD_SIGNING_PRIVATE_KEY;
  const keyId = process.env.SOVEREIGN_DOGFOOD_SIGNING_KEY_ID;
  if (!pem || !keyId) throw new Error("Dogfood signing authority is not configured");
  const privateKey = createPrivateKey(pem.replace(/\\n/g, "\n"));
  return { privateKey, keyId, publicKey: createPublicKey(privateKey).export({ type: "spki", format: "pem" }).toString() };
}

function exactSet(a: unknown, b: string[]) {
  return Array.isArray(a) && a.length === b.length && new Set(a).size === a.length && a.every(x => typeof x === "string" && b.includes(x));
}
function currentReleaseBinding(release: any) {
  return resolveSovereignReleaseBinding(release.package_id, release.component_id ?? release.package_id, release.version);
}
function verifyStored(payload: any, signature: string, publicKey: string) {
  return !!payload && typeof signature === "string" &&
    verify(null, Buffer.from(canonicalJson(payload)), createPublicKey(publicKey), Buffer.from(signature, "base64"));
}
async function evaluateLocked(client: any, releaseId: string) {
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [releaseId]);
  const release = (await client.query("SELECT * FROM sovereign_dogfood_releases WHERE release_id=$1 FOR UPDATE", [releaseId])).rows[0];
  if (!release) throw new Error("Release not found");
  const reviews = (await client.query("SELECT * FROM sovereign_dogfood_reviews WHERE release_id=$1 FOR UPDATE", [releaseId])).rows;
  const training = (await client.query("SELECT * FROM sovereign_dogfood_training WHERE release_id=$1 FOR UPDATE", [releaseId])).rows[0];
  const runs = (await client.query("SELECT * FROM sovereign_dogfood_runs WHERE release_id=$1 FOR UPDATE", [releaseId])).rows;
  const reasons: string[] = [];
  if (release.drift_reason) reasons.push(`Release drift: ${release.drift_reason}`);
  let binding: any;
  try {
    binding = currentReleaseBinding(release);
    if (binding.manifestDigest !== release.manifest_digest || binding.artifactDigest !== release.artifact_digest) reasons.push("Canonical package source drifted");
    const testFixtureAllowsUnsigned = process.env.NODE_ENV === "test" && process.env.SOVEREIGN_DOGFOOD_TEST_ALLOW_UNSIGNED_FIXTURE === "1";
    if (!testFixtureAllowsUnsigned && binding.manifestSignatureVerified !== true) reasons.push("Canonical Sovereign manifest does not have a verified external Ed25519 signature");
    if (!testFixtureAllowsUnsigned && binding.sourceDescriptor.artifacts.some((artifact: any) => artifact.signatureVerified !== true)) reasons.push("Canonical release artifacts do not have verified Ed25519 signatures");
  } catch (error: any) { reasons.push(`Canonical package source cannot be revalidated: ${error.message}`); }
  if (release.state !== "TRAINING_APPROVED") reasons.push("Lessons are not TRAINING_APPROVED");
  if (!(await client.query("SELECT 1 FROM sovereign_dogfood_observations WHERE release_id=$1", [releaseId])).rowCount) reasons.push("At least one structured learning observation is required");
  const validRuns: any[] = [];
  for (const run of runs) {
    const key = run.key_id && (await client.query("SELECT public_key,expires_at FROM sovereign_dogfood_installer_keys WHERE actor=$1 AND key_id=$2 AND revoked_at IS NULL AND expires_at>now()", [run.installed_by, run.key_id])).rows[0];
    const p = run.canonical_payload;
    if (!key || !p || !verifyStored(p, run.signature, key.public_key) || !run.expires_at || new Date(run.expires_at) <= new Date() || new Date(run.expires_at) > new Date(key.expires_at) ||
      p.runId !== run.run_id || p.actor !== run.installed_by || p.keyId !== run.key_id || p.planDigest !== run.plan_digest ||
      p.receiptDigest !== run.receipt_digest || p.packageId !== release.package_id || p.componentId !== release.component_id ||
      p.manifestDigest !== release.manifest_digest || p.artifactDigest !== release.artifact_digest) continue;
    validRuns.push(run);
  }
  const runDigests = validRuns.map(r => r.receipt_digest).sort();
  if (!runDigests.length) reasons.push("No current cryptographically attested internal installation receipt");
  let currentTraining: any;
  try { currentTraining = training && await resolveTrainingPackBindingWithQuery(training.pack_id, client); }
  catch (error: any) { reasons.push(`Training pack cannot be revalidated: ${error.message}`); }
  if (!training || !currentTraining || training.pack_version !== currentTraining.packVersion || training.content_digest !== currentTraining.contentSha256) reasons.push("Exact training pack content/version drifted");
  else {
    const key = training.key_id && (await client.query("SELECT public_key,expires_at FROM sovereign_dogfood_reviewer_keys WHERE actor=$1 AND key_id=$2 AND revoked_at IS NULL AND expires_at>now()", [training.approval_actor, training.key_id])).rows[0];
    const p = training.canonical_payload;
    if (!key || training.approval_actor === release.owner_email || !verifyStored(p, training.signature, key.public_key) || !training.expires_at || new Date(training.expires_at) <= new Date() || new Date(training.expires_at) > new Date(key.expires_at) ||
      p.releaseId !== releaseId || p.actor !== training.approval_actor || p.packId !== training.pack_id || p.packVersion !== training.pack_version ||
      p.contentDigest !== training.content_digest || p.modelIdentity !== training.model_identity || p.adapterIdentity !== training.adapter_identity ||
      p.artifactDigest !== release.artifact_digest || p.manifestDigest !== release.manifest_digest || !exactSet(p.runDigests, runDigests)) reasons.push("Training approval is missing, invalid, expired, self-approved, or binding-drifted");
  }
  for (const role of DOGFOOD_ROLES) {
    const r = reviews.find((x: any) => x.role === role);
    const key = r?.key_id && (await client.query("SELECT public_key,expires_at FROM sovereign_dogfood_reviewer_keys WHERE actor=$1 AND key_id=$2 AND revoked_at IS NULL AND expires_at>now()", [r.actor, r.key_id])).rows[0];
    const p = r?.canonical_payload;
    if (!r?.approved || r.actor === release.owner_email || !key || !verifyStored(p, r.signature, key.public_key) || !r.expires_at || new Date(r.expires_at) <= new Date() || new Date(r.expires_at) > new Date(key.expires_at) ||
      p.releaseId !== releaseId || p.actor !== r.actor || p.role !== role || p.verdict !== true || p.artifactDigest !== release.artifact_digest ||
      p.manifestDigest !== release.manifest_digest || p.trainingContentDigest !== training?.content_digest || p.modelIdentity !== training?.model_identity ||
      p.adapterIdentity !== training?.adapter_identity || !exactSet(p.runDigests, runDigests)) reasons.push(`${role} review is missing, invalid, revoked, expired, or binding-drifted`);
  }
  if (new Set(reviews.map((r: any) => r.actor)).size !== DOGFOOD_ROLES.length) reasons.push("Each required role must have an independent actor");
  if (!training?.approval_actor || new Set([training.approval_actor, ...reviews.map((r: any) => r.actor)]).size !== DOGFOOD_ROLES.length + 1)
    reasons.push("Training approver and all six role reviewers must be seven distinct actors");
  if (!process.env.SOVEREIGN_DOGFOOD_SIGNING_PRIVATE_KEY || !process.env.SOVEREIGN_DOGFOOD_SIGNING_KEY_ID) reasons.push("Customer-ready signing authority is not configured");
  const status = reasons.length ? "BLOCKED" : "READY";
  await client.query("UPDATE sovereign_dogfood_releases SET status=$2, updated_at=now() WHERE release_id=$1", [releaseId, status]);
  return { release, status, reasons, training, reviews, runs: validRuns, binding };
}
export async function evaluateRelease(releaseId: string) {
  await ensureDogfoodingSchema(); const client = await pool.connect();
  try { await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE"); const result = await evaluateLocked(client, releaseId); await client.query("COMMIT"); return result; }
  catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
}

export async function advanceLesson(releaseId: string, actor: string, to: LessonState) {
  await ensureDogfoodingSchema();
  const client = await pool.connect();
  try {
    await client.query("BEGIN"); await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [releaseId]);
    if (!(await client.query("SELECT 1 FROM sovereign_dogfood_observations WHERE release_id=$1", [releaseId])).rowCount) throw new Error("At least one structured learning observation is required before lifecycle advancement");
    const result = await client.query<any>("UPDATE sovereign_dogfood_releases SET state=$3, updated_at=now() WHERE release_id=$1 AND state=$2 RETURNING *",
      [releaseId, Object.entries(order).find(([, value]) => value === order[to] - 1)?.[0] ?? "", to]);
    if (!result.rowCount) throw new Error(`Invalid lifecycle transition to ${to}; lesson states are monotonic`);
    await client.query("COMMIT"); void actor; return result.rows[0];
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
}

export async function buildSignedEvidence(releaseId: string) {
  await ensureDogfoodingSchema(); const client = await pool.connect();
  try {
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE"); const gate = await evaluateLocked(client, releaseId);
  if (gate.status !== "READY") throw new Error(`Customer-ready export blocked: ${gate.reasons.join("; ")}`);
  const authority = signingAuthority();
  const runs = gate.runs.map((r: any) => ({ runId: r.run_id, receiptDigest: r.receipt_digest, installedBy: r.installed_by, attestation: r.canonical_payload }));
  const payload = { version: 2, kind: "sovereign-customer-ready-evidence", release: { releaseId, packageId: gate.release.package_id, componentId: gate.release.component_id, version: gate.release.version, artifactDigest: gate.release.artifact_digest, manifestDigest: gate.release.manifest_digest, sourceDescriptor: gate.release.source_descriptor }, training: gate.training, reviews: gate.reviews.map((r: any) => ({ role: r.role, actor: r.actor, reviewDigest: r.review_digest, canonicalPayload: r.canonical_payload })), runs, generatedAt: new Date().toISOString() };
  const canonicalPayload = canonicalJson(payload), payloadDigest = sha256(canonicalPayload);
  const signature = sign(null, Buffer.from(canonicalPayload), authority.privateKey).toString("base64");
  await client.query(`INSERT INTO sovereign_dogfood_bundles(release_id,payload,payload_digest,signature,key_id,public_key)
    VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(release_id) DO UPDATE SET payload=$2,payload_digest=$3,signature=$4,key_id=$5,public_key=$6,created_at=now()`,
    [releaseId, payload, payloadDigest, signature, authority.keyId, authority.publicKey]);
  await client.query("COMMIT"); return { payload, payloadDigest, signature, keyId: authority.keyId, publicKey: authority.publicKey, algorithm: "Ed25519" };
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
}

export function verifyEvidenceBundle(
  bundle: {
    payload: unknown;
    payloadDigest: string;
    signature: string;
    keyId?: string;
    algorithm?: string;
    publicKey?: string;
  },
  trust: { expectedKeyId: string; trustedKeysJson?: string },
): boolean {
  if (!trust || typeof trust.expectedKeyId !== "string" || bundle.keyId !== trust.expectedKeyId) return false;
  try {
    const canonical = canonicalJson(bundle.payload);
    if (sha256(canonical) !== bundle.payloadDigest) return false;
    const registry = loadSovereignArtifactTrustedKeys(trust.trustedKeysJson);
    return verifyExternallyTrustedEd25519(Buffer.from(canonical), {
      algorithm: bundle.algorithm,
      keyId: bundle.keyId,
      signature: bundle.signature,
    }, registry);
  } catch {
    return false;
  }
}

export function verifySignedReview(input: { payload: any; signature: string; publicKey: string; actor: string; release: any }) {
  const p = input.payload;
  if (!p || p.actor !== input.actor || p.releaseId !== input.release.release_id || p.role === undefined ||
    p.artifactDigest !== input.release.artifact_digest || p.manifestDigest !== input.release.manifest_digest ||
    !DOGFOOD_ROLES.includes(p.role) || typeof p.verdict !== "boolean" || !p.expiresAt || new Date(p.expiresAt) <= new Date())
    throw new Error("Review payload is malformed, expired, or not bound to this release");
  // Reviews must bind a real installed run and the current exact training binding.
  if (!Array.isArray(p.runDigests) || p.runDigests.length === 0 || typeof p.trainingContentDigest !== "string" ||
    typeof p.modelIdentity !== "string" || !("adapterIdentity" in p))
    throw new Error("Review must bind exact install, training, model, and adapter evidence");
  const bytes = Buffer.from(canonicalJson(p));
  if (!verify(null, bytes, createPublicKey(input.publicKey), Buffer.from(input.signature, "base64")))
    throw new Error("Review Ed25519 signature verification failed");
  return { payload: p, digest: sha256(bytes) };
}

export function verifyInstallerAttestation(input: { payload: any; signature: string; publicKey: string; actor: string; keyId: string; release: any; run: any }) {
  const p = input.payload;
  if (!p || p.actor !== input.actor || p.keyId !== input.keyId || p.runId !== input.run.run_id ||
    p.packageId !== input.release.package_id || p.componentId !== input.release.component_id ||
    p.planDigest !== input.run.scope_digest || p.receiptDigest !== sha256(canonicalJson(input.run.receipt_json)) ||
    p.manifestDigest !== input.release.manifest_digest || p.artifactDigest !== input.release.artifact_digest ||
    !p.issuedAt || !p.expiresAt || new Date(p.issuedAt) > new Date() || new Date(p.expiresAt) <= new Date(p.issuedAt) || new Date(p.expiresAt) <= new Date())
    throw new Error("Installer attestation is malformed, expired, or not bound to the canonical run/release");
  if (!verifyStored(p, input.signature, input.publicKey)) throw new Error("Installer Ed25519 signature verification failed");
  return { payload: p, digest: sha256(canonicalJson(p)), receiptDigest: p.receiptDigest };
}

export function verifyTrainingApproval(input: { payload: any; signature: string; publicKey: string; actor: string; release: any; training: any; runDigests: string[] }) {
  const p = input.payload;
  if (!p || p.actor !== input.actor || p.releaseId !== input.release.release_id || p.verdict !== true ||
    p.packId !== input.training.pack_id || p.packVersion !== input.training.pack_version || p.contentDigest !== input.training.content_digest ||
    p.modelIdentity !== input.training.model_identity || p.adapterIdentity !== input.training.adapter_identity ||
    p.artifactDigest !== input.release.artifact_digest || p.manifestDigest !== input.release.manifest_digest ||
    !exactSet(p.runDigests, input.runDigests) || !p.expiresAt || new Date(p.expiresAt) <= new Date())
    throw new Error("Training approval is malformed, expired, or not bound to current release/training evidence");
  if (!verifyStored(p, input.signature, input.publicKey)) throw new Error("Training approval Ed25519 signature verification failed");
  return { payload: p, digest: sha256(canonicalJson(p)) };
}