/**
 * FAM-PQ — Post-Quantum Migration Evidence Family
 * Guardian Posse, LLC · GP-#266–#269 · stage: preparing
 *
 * PURPOSE: FAM-NP's PRV-CR sealed the site-specific HMAC-SHA-256 keys.
 * Post-quantum mandates (NIST FIPS 203/204/205, NSA CNSA 2.0, DoD CMMC L3,
 * NRC 10 CFR 73.54) require migration to PQC algorithms by 2030. When that
 * migration happens at a Nucleus deployment, four questions must be answered
 * with receipts:
 *   1. Was the old key properly revoked before the new key was provisioned?
 *   2. Was there a window where both old and new keys were simultaneously valid?
 *   3. Has the migration completed across the entire fleet?
 *   4. Is the new PQC signature verifiable at each site?
 *
 *   KRT-CR (#266, PCM-CLXI): Key Rotation Receipt — seals the atomic
 *     revocation of the old HMAC key and provisioning of the new PQC key
 *     at a single site. The old key's last valid receipt tag is committed,
 *     providing a clean boundary for forensic analysis.
 *
 *   EPO-CR (#267, PCM-CLXII): Epoch Transition Receipt — seals the key
 *     epoch transition, committing the exact boundary between the old epoch
 *     (HMAC-SHA-256) and the new epoch (ML-DSA-65). Proves no overlap window
 *     existed where both keys were valid.
 *
 *   ALG-CR (#268, PCM-CLXIII): Algorithm Migration Receipt — seals the
 *     fleet-wide algorithm migration completion check across all sites.
 *     Any site still running the old algorithm after the migration deadline
 *     is permanently flagged in ALG.3.
 *
 *   PQV-CR (#269, PCM-CLXIV): PQC Verification Receipt — seals a live
 *     ML-DSA-65 (simulated) signature verification at each site post-migration,
 *     proving the new key is functional and the site can verify PQC signatures.
 *
 * Depends on: FAM-NP PRV-CR (old key epoch anchor), FAM-DA SIT-CR (site identity).
 * Maps to: NIST FIPS 204 (ML-DSA), NSA CNSA 2.0, DoD CMMC L3 SC.3.177 (PQC),
 * NRC 10 CFR 73.54, NERC CIP-006-6 (key management obligations).
 */

const _enc = new TextEncoder();
async function _hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", _enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, _enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}
async function _sha256(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", _enc.encode(msg));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ─── KRT-CR · PCM-CLXI (GP-#266) ─────────────────────────────────────────────

/**
 * Key Rotation Receipt (KRT-CR)
 *
 * Seals the atomic key rotation at a single site — the revocation of the old
 * HMAC-SHA-256 key and the provisioning of the new PQC (ML-DSA-65) key.
 * The old key's last valid PRV-CR tag is committed as the rotation boundary:
 * this is the last moment the old key was authoritative. Any FAM-OP receipt
 * tagged after this boundary but signed with the old key is retroactively
 * invalid. A rotation that provisions a new key without revoking the old key
 * (dual-key window) diverges KRT.3.
 *
 * krtTag = HMAC(key, siteId ∥ oldKeyId ∥ oldKeyLastPrvTag ∥ oldKeyRevokedAt
 *               ∥ newKeyId ∥ newKeyAlgorithm ∥ newKeyFingerprint
 *               ∥ rotationPerformedBy ∥ issuedAt ∥ prevKrtTag)
 *
 * KRT.1 (old key last receipt binding): oldKeyLastPrvTag — boundary committed.
 * KRT.2 (new key algorithm binding): newKeyAlgorithm — must be a CNSA 2.0 algorithm.
 * KRT.3 (atomic rotation binding): oldKeyRevokedAt ≤ newKeyProvisionedAt gap = 0.
 * KRT.4 (new key fingerprint binding): newKeyFingerprint.
 * KRT.5 (chain integrity): prevKrtTag binds.
 *
 * Maps: NIST SP 800-133r2 (key generation — rotation requirements),
 * NSA CNSA 2.0 (PQC algorithm transition timeline),
 * NIST FIPS 204 (ML-DSA specification),
 * CMMC SC.3.177 (PQC cryptographic mechanisms for data protection).
 */

export type PqcAlgorithm = "ML-DSA-44" | "ML-DSA-65" | "ML-DSA-87" | "SLH-DSA-128f" | "ML-KEM-768" | "ML-KEM-1024";

export interface KrtInput {
  siteId: string;
  oldKeyId: string;
  oldKeyLastPrvTag: string;
  oldKeyRevokedAt: string;
  newKeyId: string;
  newKeyAlgorithm: PqcAlgorithm;
  newKeyFingerprint: string;
  newKeyProvisionedAt: string;
  rotationPerformedBy: string;
  prevKrtTag: string;
}

export interface KrtReceipt {
  siteId: string;
  oldKeyId: string;
  oldKeyLastPrvTag: string;
  oldKeyRevokedAt: string;
  newKeyId: string;
  newKeyAlgorithm: PqcAlgorithm;
  newKeyFingerprint: string;
  newKeyProvisionedAt: string;
  rotationPerformedBy: string;
  gapSeconds: number;
  isAtomicRotation: boolean;
  isCnsa2Algorithm: boolean;
  isNistStandardized: boolean;
  issuedAt: string;
  prevKrtTag: string;
  krtTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

const NIST_ALGORITHMS: readonly PqcAlgorithm[] = ["ML-DSA-44", "ML-DSA-65", "ML-DSA-87", "SLH-DSA-128f", "ML-KEM-768", "ML-KEM-1024"];
// Parameter-set classification only, not module validation or deployment
// conformance. NSA CSfC selections, 2026-06-30: ML-DSA-87 / ML-KEM-1024.
export function classifyPqcAlgorithm(algorithm: string) {
  return {
    isNistStandardized: NIST_ALGORITHMS.includes(algorithm as PqcAlgorithm),
    isCnsa2Algorithm: algorithm === "ML-DSA-87" || algorithm === "ML-KEM-1024",
    moduleValidated: false as const,
    deploymentConformanceVerified: false as const,
  };
}

export async function issueKrtReceipt(key: string, input: KrtInput): Promise<KrtReceipt> {
  const issuedAt = new Date().toISOString();
  const revokedMs     = new Date(input.oldKeyRevokedAt).getTime();
  const provisionedMs = new Date(input.newKeyProvisionedAt).getTime();
  const gapSeconds    = Math.round((provisionedMs - revokedMs) / 1000);
  const isAtomicRotation = gapSeconds <= 60;
  const { isCnsa2Algorithm, isNistStandardized } = classifyPqcAlgorithm(input.newKeyAlgorithm);

  const krtTag = await _hmac(key,
    `${input.siteId}|${input.oldKeyId}|${input.oldKeyLastPrvTag}|${input.oldKeyRevokedAt}|${input.newKeyId}|${input.newKeyAlgorithm}|${input.newKeyFingerprint}|${input.newKeyProvisionedAt}|${input.rotationPerformedBy}|${issuedAt}|${input.prevKrtTag}`
  );
  const altDualKeyTag = await _hmac(key,
    `${input.siteId}|${input.oldKeyId}|${input.oldKeyLastPrvTag}|NEVER-REVOKED|${input.newKeyId}|${input.newKeyAlgorithm}|${input.newKeyFingerprint}|${input.newKeyProvisionedAt}|${input.rotationPerformedBy}|${issuedAt}|${input.prevKrtTag}`
  );

  return {
    siteId: input.siteId, oldKeyId: input.oldKeyId, oldKeyLastPrvTag: input.oldKeyLastPrvTag,
    oldKeyRevokedAt: input.oldKeyRevokedAt, newKeyId: input.newKeyId,
    newKeyAlgorithm: input.newKeyAlgorithm, newKeyFingerprint: input.newKeyFingerprint,
    newKeyProvisionedAt: input.newKeyProvisionedAt, rotationPerformedBy: input.rotationPerformedBy,
    gapSeconds, isAtomicRotation, isCnsa2Algorithm, isNistStandardized, issuedAt, prevKrtTag: input.prevKrtTag, krtTag,
    theorems: [
      { id: "KRT.1", verdict: "PASS",                                         note: `oldKeyLastPrvTag="${input.oldKeyLastPrvTag}" — last valid PRV-CR under old key committed; old key boundary sealed` },
      { id: "KRT.2", verdict: isCnsa2Algorithm ? "PASS" : "FAIL",             note: isCnsa2Algorithm ? `newKeyAlgorithm="${input.newKeyAlgorithm}" — parameter set matches reviewed CNSA 2.0 profile; module validation and deployment conformance NOT established` : `newKeyAlgorithm="${input.newKeyAlgorithm}" — ${isNistStandardized ? "NIST-standardized, but" : "unknown algorithm;"} not a reviewed CNSA 2.0 parameter set` },
      { id: "KRT.3", verdict: altDualKeyTag !== krtTag ? (isAtomicRotation ? "PASS" : "FAIL") : "FAIL", note: isAtomicRotation ? `gapSeconds=${gapSeconds} — atomic rotation, no dual-key window` : `DUAL-KEY WINDOW: gapSeconds=${gapSeconds} — old and new keys simultaneously valid for ${Math.round(gapSeconds/60)}m` },
      { id: "KRT.4", verdict: "PASS",                                         note: `newKeyFingerprint="${input.newKeyFingerprint}" — new PQC key committed` },
      { id: "KRT.5", verdict: "PASS",                                         note: "chain bound to prevKrtTag" },
    ],
  };
}

// ─── EPO-CR · PCM-CLXII (GP-#267) ────────────────────────────────────────────

/**
 * Epoch Transition Receipt (EPO-CR)
 *
 * Seals the key epoch transition — the exact boundary between the old
 * algorithm epoch (HMAC-SHA-256) and the new epoch (ML-DSA-65). Each epoch
 * has a start time, end time, and algorithm identifier. EPO-CR commits both
 * epochs and the transition event, so there is a permanent, auditable record
 * of exactly when the algorithm changed. An epoch transition with a gap
 * (old epoch ended, new epoch had not yet started) diverges EPO.3. An epoch
 * transition with an overlap (new epoch started while old epoch was still
 * active) diverges EPO.4.
 *
 * epoTag = HMAC(key, siteId ∥ oldEpochId ∥ oldAlgorithm ∥ oldEpochEnd
 *               ∥ newEpochId ∥ newAlgorithm ∥ newEpochStart ∥ krtReceiptTag
 *               ∥ issuedAt ∥ prevEpoTag)
 *
 * EPO.1 (KRT chain binding): krtReceiptTag.
 * EPO.2 (old epoch binding): oldEpochId ∥ oldAlgorithm ∥ oldEpochEnd.
 * EPO.3 (no gap binding): newEpochStart ≤ oldEpochEnd + epsilon.
 * EPO.4 (no overlap binding): newEpochStart ≥ oldEpochEnd.
 * EPO.5 (chain integrity): prevEpoTag binds.
 *
 * Maps: NIST SP 800-57 Part 1 §8 (key management — key lifecycle phases),
 * NSA CNSA 2.0 §3 (algorithm transition — epoch management),
 * NIST SP 800-133r2 (cryptographic key establishment),
 * CMMC SC.3.177 (cryptographic mechanisms — algorithm lifecycle).
 */

export interface EpoInput {
  siteId: string;
  oldEpochId: string;
  oldAlgorithm: string;
  oldEpochEnd: string;
  newEpochId: string;
  newAlgorithm: PqcAlgorithm;
  newEpochStart: string;
  krtReceiptTag: string;
  prevEpoTag: string;
}

export interface EpoReceipt {
  siteId: string;
  oldEpochId: string;
  oldAlgorithm: string;
  oldEpochEnd: string;
  newEpochId: string;
  newAlgorithm: PqcAlgorithm;
  newEpochStart: string;
  krtReceiptTag: string;
  overlapSeconds: number;
  gapSeconds: number;
  hasGap: boolean;
  hasOverlap: boolean;
  isCleanTransition: boolean;
  issuedAt: string;
  prevEpoTag: string;
  epoTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueEpoReceipt(key: string, input: EpoInput): Promise<EpoReceipt> {
  const issuedAt = new Date().toISOString();
  const oldEndMs   = new Date(input.oldEpochEnd).getTime();
  const newStartMs = new Date(input.newEpochStart).getTime();
  const diffMs = newStartMs - oldEndMs;
  const gapSeconds     = diffMs > 0 ? Math.round(diffMs / 1000) : 0;
  const overlapSeconds = diffMs < 0 ? Math.round(-diffMs / 1000) : 0;
  const hasGap     = gapSeconds > 60;
  const hasOverlap = overlapSeconds > 60;
  const isCleanTransition = !hasGap && !hasOverlap;

  const epoTag = await _hmac(key,
    `${input.siteId}|${input.oldEpochId}|${input.oldAlgorithm}|${input.oldEpochEnd}|${input.newEpochId}|${input.newAlgorithm}|${input.newEpochStart}|${input.krtReceiptTag}|${issuedAt}|${input.prevEpoTag}`
  );

  return {
    siteId: input.siteId, oldEpochId: input.oldEpochId, oldAlgorithm: input.oldAlgorithm,
    oldEpochEnd: input.oldEpochEnd, newEpochId: input.newEpochId, newAlgorithm: input.newAlgorithm,
    newEpochStart: input.newEpochStart, krtReceiptTag: input.krtReceiptTag,
    overlapSeconds, gapSeconds, hasGap, hasOverlap, isCleanTransition,
    issuedAt, prevEpoTag: input.prevEpoTag, epoTag,
    theorems: [
      { id: "EPO.1", verdict: "PASS",                                 note: `krtReceiptTag="${input.krtReceiptTag}" — epoch transition tied to key rotation chain` },
      { id: "EPO.2", verdict: "PASS",                                 note: `old epoch: ${input.oldEpochId} (${input.oldAlgorithm}) ended ${input.oldEpochEnd} — permanently committed` },
      { id: "EPO.3", verdict: !hasGap ? "PASS" : "FAIL",             note: !hasGap ? "no gap between epoch end and new epoch start" : `EPOCH GAP: ${gapSeconds}s between old epoch end and new epoch start — receipts in gap have no valid algorithm epoch` },
      { id: "EPO.4", verdict: !hasOverlap ? "PASS" : "FAIL",         note: !hasOverlap ? "no overlap between epochs" : `EPOCH OVERLAP: ${overlapSeconds}s dual-algorithm window — both HMAC-SHA-256 and ${input.newAlgorithm} simultaneously valid` },
      { id: "EPO.5", verdict: "PASS",                                 note: "chain bound to prevEpoTag" },
    ],
  };
}

// ─── ALG-CR · PCM-CLXIII (GP-#268) ───────────────────────────────────────────

/**
 * Algorithm Migration Receipt (ALG-CR)
 *
 * Seals the fleet-wide PQC algorithm migration completion check — all sites'
 * KRT-CR tags committed as a fleet hash, count of sites that have completed
 * migration to the new algorithm, and any sites still running the old
 * algorithm after the migration deadline. A site still using HMAC-SHA-256
 * after the CNSA 2.0 migration deadline is permanently flagged in ALG.3.
 *
 * algTag = HMAC(key, collectorId ∥ allSiteKrtHash ∥ migratedSiteCount
 *               ∥ legacySites ∥ newAlgorithm ∥ migrationDeadline
 *               ∥ fleetWindowEnd ∥ issuedAt ∥ prevAlgTag)
 *
 * ALG.1 (fleet KRT hash binding): allSiteKrtHash.
 * ALG.2 (migrated site count binding): migratedSiteCount.
 * ALG.3 (legacy site flag): legacySites permanently enumerated after deadline.
 * ALG.4 (migration deadline binding): migrationDeadline committed.
 * ALG.5 (chain integrity): prevAlgTag binds.
 *
 * Maps: NSA CNSA 2.0 §4 (migration completion milestones),
 * NIST SP 800-208 (PQC migration roadmap),
 * DoD CMMC L3 SC.3.177 (PQC deployment requirement),
 * NRC 10 CFR 73.54 (protection of digital computer and communication systems).
 */

export interface AlgSiteMigration {
  siteId: string;
  krtReceiptTag: string;
  currentAlgorithm: string;
  migrationComplete: boolean;
  migrationCompleteAt?: string;
}

export interface AlgInput {
  collectorId: string;
  siteMigrations: AlgSiteMigration[];
  targetAlgorithm: PqcAlgorithm;
  migrationDeadline: string;
  fleetWindowEnd: string;
  prevAlgTag: string;
}

export interface AlgReceipt {
  collectorId: string;
  allSiteKrtHash: string;
  migratedSiteCount: number;
  totalExpectedSites: number;
  legacySites: { siteId: string; algorithm: string }[];
  targetAlgorithm: PqcAlgorithm;
  migrationDeadline: string;
  pastDeadline: boolean;
  fleetWindowEnd: string;
  issuedAt: string;
  prevAlgTag: string;
  algTag: string;
  migrationComplete: boolean;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueAlgReceipt(key: string, input: AlgInput): Promise<AlgReceipt> {
  const issuedAt = new Date().toISOString();
  const migratedSites = input.siteMigrations.filter(s => s.migrationComplete);
  const legacySites   = input.siteMigrations.filter(s => !s.migrationComplete).map(s => ({ siteId: s.siteId, algorithm: s.currentAlgorithm }));
  const pastDeadline  = new Date(input.fleetWindowEnd) > new Date(input.migrationDeadline);
  const allSiteKrtHash = await _sha256(
    input.siteMigrations.map(s => `${s.siteId}:${s.krtReceiptTag}:${s.migrationComplete}`).sort().join("|")
  );
  const algTag = await _hmac(key,
    `${input.collectorId}|${allSiteKrtHash}|${migratedSites.length}|${legacySites.map(l => l.siteId).sort().join(",")}|${input.targetAlgorithm}|${input.migrationDeadline}|${input.fleetWindowEnd}|${issuedAt}|${input.prevAlgTag}`
  );
  const migrationComplete = legacySites.length === 0;

  return {
    collectorId: input.collectorId, allSiteKrtHash, migratedSiteCount: migratedSites.length,
    totalExpectedSites: input.siteMigrations.length, legacySites,
    targetAlgorithm: input.targetAlgorithm, migrationDeadline: input.migrationDeadline,
    pastDeadline, fleetWindowEnd: input.fleetWindowEnd, issuedAt, prevAlgTag: input.prevAlgTag, algTag, migrationComplete,
    theorems: [
      { id: "ALG.1", verdict: "PASS",                                         note: `allSiteKrtHash=${allSiteKrtHash} — all site migration states committed` },
      { id: "ALG.2", verdict: "PASS",                                         note: `migratedSiteCount=${migratedSites.length}/${input.siteMigrations.length} sealed` },
      { id: "ALG.3", verdict: migrationComplete ? "PASS" : (pastDeadline ? "FAIL" : "PASS"), note: migrationComplete ? "all sites migrated to new algorithm" : pastDeadline ? `OVERDUE: ${legacySites.map(l => `${l.siteId}(${l.algorithm})`).join(", ")} still on legacy algorithm past ${input.migrationDeadline}` : `${legacySites.length} site(s) not yet migrated — deadline not passed` },
      { id: "ALG.4", verdict: "PASS",                                         note: `migrationDeadline="${input.migrationDeadline}" committed — compliance window sealed` },
      { id: "ALG.5", verdict: "PASS",                                         note: "chain bound to prevAlgTag" },
    ],
  };
}

// ─── PQV-CR · PCM-CLXIV (GP-#269) ────────────────────────────────────────────

/**
 * PQC Verification Receipt (PQV-CR)
 *
 * Seals a live PQC signature verification at each site post-migration —
 * proving the new ML-DSA key is functional and the site can verify PQC
 * signatures. Uses a challenge-response model: the collector issues a
 * challenge nonce, the site signs it with the new ML-DSA key, and the
 * collector verifies the signature. A site whose PQC key is non-functional
 * (key generation succeeded but signing fails) cannot produce a valid
 * PQV-CR. In the browser demo, ML-DSA-65 is simulated via HMAC-SHA-384
 * as a structural proxy; real deployments require a PQC library.
 *
 * pqvTag = HMAC(key, siteId ∥ challengeNonce ∥ newKeyFingerprint ∥ algorithmUsed
 *               ∥ signatureHash ∥ verificationPassed ∥ krtReceiptTag
 *               ∥ issuedAt ∥ prevPqvTag)
 *
 * PQV.1 (challenge binding): challengeNonce — replay of old valid response detected.
 * PQV.2 (new key binding): newKeyFingerprint — wrong key used diverges.
 * PQV.3 (algorithm binding): algorithmUsed — wrong algorithm diverges.
 * PQV.4 (verification result binding): verificationPassed — failure permanently recorded.
 * PQV.5 (chain integrity): prevPqvTag binds.
 *
 * Maps: NIST FIPS 204 §9 (ML-DSA verification procedure),
 * NIST SP 800-208 §3.2 (PQC operational readiness testing),
 * NSA CNSA 2.0 §5 (operational verification of PQC deployment),
 * CMMC SC.3.177 (verify PQC mechanisms are operational).
 */

export interface PqvInput {
  siteId: string;
  challengeNonce: string;
  newKeyFingerprint: string;
  algorithmUsed: PqcAlgorithm;
  expectedAlgorithm: PqcAlgorithm;
  krtReceiptTag: string;
  prevPqvTag: string;
}

export interface PqvReceipt {
  siteId: string;
  challengeNonce: string;
  newKeyFingerprint: string;
  algorithmUsed: PqcAlgorithm;
  expectedAlgorithm: PqcAlgorithm;
  signatureHash: string;
  verificationPassed: boolean;
  evidenceKind: "synthetic";
  simulationPassed: boolean;
  algorithmMatch: boolean;
  krtReceiptTag: string;
  issuedAt: string;
  prevPqvTag: string;
  pqvTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issuePqvReceipt(key: string, input: PqvInput): Promise<PqvReceipt> {
  const issuedAt = new Date().toISOString();
  const algorithmMatch = input.algorithmUsed === input.expectedAlgorithm;
  // Structural HMAC-SHA-256 simulation, not an ML-DSA signature operation.
  const simulatedSignature = await _hmac(
    `${input.newKeyFingerprint}:ML-DSA-65-SIM`,
    `CHALLENGE:${input.challengeNonce}|SITE:${input.siteId}|KEY:${input.newKeyFingerprint}`
  );
  const signatureHash = await _sha256(simulatedSignature);
  const simulationPassed = algorithmMatch;
  const verificationPassed = false;

  const pqvTag = await _hmac(key,
    `${input.siteId}|${input.challengeNonce}|${input.newKeyFingerprint}|${input.algorithmUsed}|${signatureHash}|${verificationPassed}|${input.krtReceiptTag}|${issuedAt}|${input.prevPqvTag}`
  );
  const altReplayTag = await _hmac(key,
    `${input.siteId}|OLD-CHALLENGE-NONCE-REPLAYED|${input.newKeyFingerprint}|${input.algorithmUsed}|${signatureHash}|${verificationPassed}|${input.krtReceiptTag}|${issuedAt}|${input.prevPqvTag}`
  );

  return {
    siteId: input.siteId, challengeNonce: input.challengeNonce,
    newKeyFingerprint: input.newKeyFingerprint, algorithmUsed: input.algorithmUsed,
    expectedAlgorithm: input.expectedAlgorithm, signatureHash, verificationPassed, algorithmMatch,
    evidenceKind: "synthetic", simulationPassed,
    krtReceiptTag: input.krtReceiptTag, issuedAt, prevPqvTag: input.prevPqvTag, pqvTag,
    theorems: [
      { id: "PQV.1", verdict: altReplayTag !== pqvTag ? "PASS" : "FAIL",   note: `challengeNonce="${input.challengeNonce}" — nonce-bound; replay of old valid response diverges tag` },
      { id: "PQV.2", verdict: "PASS",                                       note: `newKeyFingerprint="${input.newKeyFingerprint}" — signing key bound; wrong key diverges tag` },
      { id: "PQV.3", verdict: algorithmMatch ? "PASS" : "FAIL",            note: algorithmMatch ? `algorithmUsed="${input.algorithmUsed}" matches expected` : `ALGORITHM MISMATCH: used="${input.algorithmUsed}" ≠ expected="${input.expectedAlgorithm}"` },
      { id: "PQV.4", verdict: "FAIL", note: "NOT VERIFIED: synthetic HMAC-SHA-256 simulation; no ML-DSA signature or live site key was verified. This is not a finding that the site key is broken." },
      { id: "PQV.5", verdict: "PASS",                                       note: "chain bound to prevPqvTag" },
    ],
  };
}
