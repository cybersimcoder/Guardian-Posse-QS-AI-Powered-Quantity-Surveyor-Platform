/** Operator-signed PUBLIC trust inventory. Never creates or rotates credentials. */
import { createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";
import { execFileSync } from "node:child_process";
import { z } from "zod";
import { hash } from "./pcmRoundTripContract.js";
import { signBody, verifyBody, type Signer } from "./verigateNucleusContract.js";
import { NucleusExchangeStore } from "./verigateNucleusStore.js";

export const trustLabel = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,159}$/);
const instant = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const httpsEndpoint = z.string().url().refine(value => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.search &&
    !url.hash && url.href === value;
}, "exact_https_endpoint_required");
const credential = z.object({
  id: trustLabel, purpose: z.enum(["source", "receiver", "authority"]),
  publicKey: z.string().min(80).max(2048),
  validFrom: instant, validUntil: instant.nullable(), revoked: z.boolean(),
}).strict();
export const enrollmentBodySchema = z.object({
  schema: z.literal("gp.verigate.nc2-host.enrollment.v1"),
  owner: trustLabel, workspace: trustLabel, source: trustLabel,
  requester: z.string().min(1).max(160),
  receiver: trustLabel, receiverEndpoint: httpsEndpoint, authorityEndpoint: httpsEndpoint,
  issuerKeyId: trustLabel, approvalReference: z.string().min(1).max(200),
  approvedBy: z.string().min(1).max(160), approvedAt: instant,
  generation: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  previousDigest: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  keys: z.array(credential).min(3).max(100),
}).strict();
export const signedEnrollmentSchema = z.object({
  body: enrollmentBodySchema, signature: z.string().regex(/^[A-Za-z0-9+/]{86}==$/),
}).strict();
export type Enrollment = z.infer<typeof enrollmentBodySchema>;
export type Purpose = Enrollment["keys"][number]["purpose"];
const retainedInventories = new WeakSet<NucleusEnrollment>();
export function assertRetainedNucleusEnrollment(trust: NucleusEnrollment) {
  if (!retainedInventories.has(trust)) throw Error("durably_retained_enrollment_required");
}

/** Admin pin is provisioned separately, not read from this signed document.
 * Private inventory and anti-rollback persistence are the operator's boundary.
 */
export class NucleusEnrollment {
  readonly body: Enrollment;
  constructor(value: unknown, issuer: { id: string; publicKey: KeyObject }) {
    const record = signedEnrollmentSchema.parse(value);
    if (record.body.issuerKeyId !== issuer.id) throw Error("enrollment_issuer_not_pinned");
    verifyBody(record.body, record.signature, issuer.publicKey);
    this.body = structuredClone(record.body);
    const seen = new Set<string>();
    const fingerprints = new Set<string>([hash(issuer.publicKey.export({ type: "spki", format: "pem" }).toString())]);
    for (const key of this.body.keys) {
      if (seen.has(key.id) || (key.validUntil !== null && key.validUntil <= key.validFrom))
        throw Error("ambiguous_credential_history");
      seen.add(key.id);
      const publicKey = createPublicKey(key.publicKey);
      if (publicKey.asymmetricKeyType !== "ed25519")
        throw Error("ed25519_public_key_required");
      const fingerprint = hash(publicKey.export({ type: "spki", format: "pem" }).toString());
      if (fingerprints.has(fingerprint)) throw Error("credential_role_separation_required");
      fingerprints.add(fingerprint);
    }
    for (const role of ["source", "receiver", "authority"] as const)
      if (!this.body.keys.some(key => key.purpose === role)) throw Error("credential_role_missing");
    // Freeze so callers cannot alter owner or key history after verification.
    for (const key of this.body.keys) Object.freeze(key);
    Object.freeze(this.body.keys); Object.freeze(this.body);
  }
  assertScope(owner: string, workspace: string, source: string) {
    if (owner !== this.body.owner || workspace !== this.body.workspace || source !== this.body.source)
      throw Error("owner_workspace_source_not_enrolled");
  }
  key(purpose: Purpose, id: string, issuedAt: number): KeyObject {
    const key = this.body.keys.find(key => key.id === id && key.purpose === purpose);
    if (!key || key.revoked || !Number.isSafeInteger(issuedAt) || issuedAt < key.validFrom ||
        (key.validUntil !== null && issuedAt >= key.validUntil))
      throw Error("historical_credential_not_trusted");
    return createPublicKey(key.publicKey);
  }
  assertSigner(purpose: Purpose, signer: Signer, now = Date.now()) {
    const challenge = { purpose, owner: this.body.owner, keyId: signer.id, now };
    verifyBody(challenge, signBody(challenge, signer.key), this.key(purpose, signer.id, now));
  }
}

/** Retains every signed key-history update. The private journal is trusted custody,
 * not external WORM/rollback protection. Replacing it is a new enrollment event.
 */
export function retainNucleusEnrollment(
  directory: string, value: unknown, issuer: { id: string; publicKey: KeyObject },
) {
  const next = new NucleusEnrollment(value, issuer), record = signedEnrollmentSchema.parse(value);
  const store = new NucleusExchangeStore(directory);
  try {
    store.transaction(() => {
      const latest = store.read("enrollment:latest");
      const nextDigest = hash(record);
      if (latest) {
        const pointer = z.object({ digest: z.string(), generation: z.number().int() }).strict()
          .parse(JSON.parse(latest.ack ?? "null"));
        // Authenticate the entire retained lineage, not just the latest pointer.
        let cursor: string | null = pointer.digest;
        let generation = pointer.generation;
        let prior: NucleusEnrollment | undefined;
        while (cursor !== null) {
          const row = store.read(`enrollment:${cursor}`);
          if (!row) throw Error("enrollment_history_missing");
          const retained = signedEnrollmentSchema.parse(JSON.parse(row.envelope));
          if (hash(retained) !== cursor) throw Error("enrollment_history_corrupt");
          const verified = new NucleusEnrollment(retained, issuer);
          if (verified.body.generation !== generation--) throw Error("enrollment_history_corrupt");
          prior ??= verified;
          cursor = verified.body.previousDigest;
        }
        if (generation !== 0 || !prior) throw Error("enrollment_history_corrupt");
        if (pointer.digest === nextDigest) return;
        const old = prior.body, fresh = next.body;
        if (fresh.previousDigest !== pointer.digest || fresh.generation !== old.generation + 1 ||
            fresh.approvedAt < old.approvedAt ||
            ["owner", "workspace", "source", "requester", "receiver"].some(field =>
              old[field as keyof Enrollment] !== fresh[field as keyof Enrollment]))
          throw Error("enrollment_rollback_or_rebinding");
        for (const key of old.keys) {
          const updated = fresh.keys.find(k => k.id === key.id);
          if (!updated || updated.purpose !== key.purpose || updated.publicKey !== key.publicKey ||
              updated.validFrom !== key.validFrom || (key.revoked && !updated.revoked) ||
              (key.validUntil !== null && (updated.validUntil === null || updated.validUntil > key.validUntil)))
            throw Error("historical_key_rewrite_denied");
        }
      } else if (next.body.generation !== 1 || next.body.previousDigest !== null) {
        throw Error("enrollment_genesis_required");
      }
      store.insert(`enrollment:${nextDigest}`, JSON.stringify(record));
      const pointer = JSON.stringify({ digest: nextDigest, generation: next.body.generation });
      if (!latest) store.insert("enrollment:latest", "{}", pointer);
      else store.acknowledge("enrollment:latest", pointer);
    });
  } finally { store.close(); }
  retainedInventories.add(next);
  return next;
}

/** Invoke ONLY on the operator's Mac, after enrollment/custody approval.
 * Existing Keychain item only; absent/partial/mismatched material fails closed.
 * PEM remains in memory. Never print exceptions from the credential command.
 */
export function loadEnrolledKeychainSigner(
  enrollment: NucleusEnrollment, purpose: Purpose,
  custody: { keyId: string; service: string; account: string },
): Signer {
  if (process.platform !== "darwin") throw Error("native_mac_keychain_required");
  const item = z.object({ keyId: trustLabel, service: trustLabel, account: trustLabel }).strict().parse(custody);
  let pem: Buffer | undefined;
  try {
    pem = execFileSync("/usr/bin/security", [
      "find-generic-password", "-s", item.service, "-a", item.account, "-w",
    ], { timeout: 3000, maxBuffer: 8192, stdio: ["ignore", "pipe", "pipe"] });
    // Importing does not create an item, fall back to a file, or enroll this key.
    const signer = { id: item.keyId, key: createPrivateKey(pem) };
    enrollment.assertSigner(purpose, signer);
    return signer;
  } catch { throw Error("enrolled_native_credential_unavailable"); }
  finally { pem?.fill(0); }
}
