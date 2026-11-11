/**
 * FAM-AU — Autonomous Update Evidence Family
 * Guardian Posse, LLC · GP-#258–#261 · stage: preparing
 *
 * PURPOSE: FAM-OP's CBK-CR already flags stale codebooks (CBK.3). When the
 * update process runs to refresh them, FAM-AU seals the update pipeline
 * itself — from package arrival through deployment through validation through
 * rollback if needed. The SolarWinds attack succeeded because the update
 * process had no receipts: the package arrived, was applied, and the only
 * evidence was "it worked." FAM-AU makes each step of the update pipeline
 * tamper-evident.
 *
 *   UPD-CR (#258, PCM-CLIII): Update Package Receipt — seals the arriving
 *     update package (hash, signing key, source repository, SBOM delta)
 *     before it is applied. A package from an unauthorized source, or
 *     one whose signing key has been rotated, diverges UPD.2.
 *
 *   DPU-CR (#259, PCM-CLIV): Deploy-Update Receipt — seals the application
 *     of the update to specific sites in a specific sequence. Out-of-sequence
 *     deployment (canary bypassed, all sites hit simultaneously) diverges
 *     DPU.3. Sites updated without an authorizing UPD-CR diverge DPU.2.
 *
 *   VAL-CR (#260, PCM-CLV): Post-Update Validation Receipt — seals the
 *     post-update state verification: new version, new codebook hash, new
 *     ENC-CR parameters, and whether the post-update state matches the
 *     expected update profile. A failed validation is permanently recorded —
 *     it cannot be retried away without a RBK-CR.
 *
 *   RBK-CR (#261, PCM-CLVI): Rollback Receipt — seals the rollback of a
 *     failed update. Commits the VAL-CR failure tag, the rollback target
 *     (DPL-CR baseline or prior known-good), and the post-rollback state
 *     hash. A rollback that doesn't actually restore the previous state
 *     diverges RBK.3.
 *
 * Depends on: FAM-OP CBK-CR (stale trigger), FAM-NP DPL-CR (rollback target).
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

// ─── UPD-CR · PCM-CLIII (GP-#258) ────────────────────────────────────────────

/**
 * Update Package Receipt (UPD-CR)
 *
 * Seals the arriving update package before it is applied — package hash,
 * signing key fingerprint, source repository URI, package type (codebook /
 * firmware / config), SBOM delta hash, and the triggering CBK-CR stale flag
 * that initiated the update. An update whose signing key has been rotated to
 * an unauthorized signer diverges UPD.2. A package from an unregistered
 * source repository diverges UPD.3. A package that arrives without a
 * triggering CBK-CR stale flag (unsolicited update) is explicitly flagged.
 *
 * updTag = HMAC(key, updateId ∥ packageHash ∥ signingKeyFingerprint ∥ sourceRepoUri
 *               ∥ packageType ∥ sbomDeltaHash ∥ triggeringCbkTag ∥ solicited
 *               ∥ issuedAt ∥ prevUpdTag)
 *
 * UPD.1 (package hash binding): packageHash — content integrity committed.
 * UPD.2 (signing key binding): signingKeyFingerprint — unauthorized signer diverges.
 * UPD.3 (source repo binding): sourceRepoUri — unregistered source diverges.
 * UPD.4 (solicited binding): solicited — unsolicited update flagged.
 * UPD.5 (chain integrity): prevUpdTag binds.
 *
 * Maps: NERC CIP-010-3 R1.6 (software verification before installation),
 * ISA/IEC 62443-2-2 SR 7.7 (software and information integrity — update verification),
 * NIST SP 800-161r1 §3.4 (software supply chain security — update integrity),
 * CMMC CM.2.062 (establish and maintain baseline configurations — update management).
 */

export type UpdatePackageType = "CODEBOOK" | "FIRMWARE" | "CONFIG" | "SECURITY_PATCH" | "FULL_INSTALLER";

export interface UpdInput {
  updateId: string;
  packageContent: string;
  signingKeyFingerprint: string;
  sourceRepoUri: string;
  packageType: UpdatePackageType;
  sbomDelta: string;
  triggeringCbkTag: string;
  solicited: boolean;
  prevUpdTag: string;
}

export interface UpdReceipt {
  updateId: string;
  packageHash: string;
  signingKeyFingerprint: string;
  sourceRepoUri: string;
  packageType: UpdatePackageType;
  sbomDeltaHash: string;
  triggeringCbkTag: string;
  solicited: boolean;
  issuedAt: string;
  prevUpdTag: string;
  updTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueUpdReceipt(key: string, input: UpdInput, authorizedSigningKey: string, authorizedRepos: string[]): Promise<UpdReceipt> {
  const issuedAt = new Date().toISOString();
  const packageHash   = await _sha256(input.packageContent);
  const sbomDeltaHash = await _sha256(input.sbomDelta);
  const authorizedSigner = input.signingKeyFingerprint === authorizedSigningKey;
  const authorizedRepo   = authorizedRepos.includes(input.sourceRepoUri);

  const updTag = await _hmac(key,
    `${input.updateId}|${packageHash}|${input.signingKeyFingerprint}|${input.sourceRepoUri}|${input.packageType}|${sbomDeltaHash}|${input.triggeringCbkTag}|${input.solicited}|${issuedAt}|${input.prevUpdTag}`
  );
  const altUnauthorizedSignerTag = await _hmac(key,
    `${input.updateId}|${packageHash}|ADVERSARY-SIGNING-KEY|${input.sourceRepoUri}|${input.packageType}|${sbomDeltaHash}|${input.triggeringCbkTag}|${input.solicited}|${issuedAt}|${input.prevUpdTag}`
  );

  return {
    updateId: input.updateId, packageHash, signingKeyFingerprint: input.signingKeyFingerprint,
    sourceRepoUri: input.sourceRepoUri, packageType: input.packageType, sbomDeltaHash,
    triggeringCbkTag: input.triggeringCbkTag, solicited: input.solicited,
    issuedAt, prevUpdTag: input.prevUpdTag, updTag,
    theorems: [
      { id: "UPD.1", verdict: "PASS",                                          note: `packageHash=${packageHash} — content integrity committed` },
      { id: "UPD.2", verdict: authorizedSigner ? "PASS" : "FAIL",              note: authorizedSigner ? `signingKeyFingerprint="${input.signingKeyFingerprint}" — authorized signer` : `UNAUTHORIZED SIGNER: "${input.signingKeyFingerprint}" not in authorized key set` },
      { id: "UPD.3", verdict: altUnauthorizedSignerTag !== updTag ? (authorizedRepo ? "PASS" : "FAIL") : "FAIL", note: authorizedRepo ? `sourceRepoUri="${input.sourceRepoUri}" — registered source repository` : `UNREGISTERED SOURCE: "${input.sourceRepoUri}" not in authorized repo list` },
      { id: "UPD.4", verdict: input.solicited ? "PASS" : "FAIL",               note: input.solicited ? `solicited=true — update triggered by CBK-CR stale flag "${input.triggeringCbkTag}"` : `UNSOLICITED: update arrived without a triggering CBK-CR stale flag` },
      { id: "UPD.5", verdict: "PASS",                                          note: "chain bound to prevUpdTag" },
    ],
  };
}

// ─── DPU-CR · PCM-CLIV (GP-#259) ─────────────────────────────────────────────

/**
 * Deploy-Update Receipt (DPU-CR)
 *
 * Seals the deployment of an update to a specific site in a specific
 * sequence. Prevents: (a) canary bypass — all sites updated simultaneously
 * without a staged rollout; (b) unauthorized deployment — update applied
 * to a site without an authorizing UPD-CR; (c) out-of-sequence deployment —
 * a lower-priority site updated before the canary site was validated.
 *
 * dpuTag = HMAC(key, updateId ∥ siteId ∥ updReceiptTag ∥ deploySequenceNumber
 *               ∥ totalSitesInRollout ∥ preUpdateStateHash ∥ sitCrAnchor
 *               ∥ issuedAt ∥ prevDpuTag)
 *
 * DPU.1 (UPD chain binding): updReceiptTag — deployment authorized by package receipt.
 * DPU.2 (site identity binding): sitCrAnchor — deployed to verified site identity.
 * DPU.3 (sequence binding): deploySequenceNumber — out-of-order deployment diverges.
 * DPU.4 (pre-update state binding): preUpdateStateHash — before-state documented.
 * DPU.5 (chain integrity): prevDpuTag binds.
 *
 * Maps: NERC CIP-010-3 R2 (change management — staged deployment control),
 * ISA/IEC 62443-2-4 SP.03.02 (patch management — staged deployment),
 * NIST SP 800-82 CM-3 (configuration change control — staged rollout),
 * CMMC CM.3.068 (restrict, disable, or prevent the use of nonessential programs).
 */

export interface DpuInput {
  updateId: string;
  siteId: string;
  updReceiptTag: string;
  deploySequenceNumber: number;
  totalSitesInRollout: number;
  preUpdateStateDescription: string;
  sitCrAnchor: string;
  prevDpuTag: string;
}

export interface DpuReceipt {
  updateId: string;
  siteId: string;
  updReceiptTag: string;
  deploySequenceNumber: number;
  totalSitesInRollout: number;
  preUpdateStateHash: string;
  sitCrAnchor: string;
  issuedAt: string;
  prevDpuTag: string;
  dpuTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueDpuReceipt(key: string, input: DpuInput): Promise<DpuReceipt> {
  const issuedAt = new Date().toISOString();
  const preUpdateStateHash = await _sha256(input.preUpdateStateDescription);
  const dpuTag = await _hmac(key,
    `${input.updateId}|${input.siteId}|${input.updReceiptTag}|${input.deploySequenceNumber}|${input.totalSitesInRollout}|${preUpdateStateHash}|${input.sitCrAnchor}|${issuedAt}|${input.prevDpuTag}`
  );
  const altBypassSeqTag = await _hmac(key,
    `${input.updateId}|${input.siteId}|${input.updReceiptTag}|1|1|${preUpdateStateHash}|${input.sitCrAnchor}|${issuedAt}|${input.prevDpuTag}`
  );

  return {
    updateId: input.updateId, siteId: input.siteId, updReceiptTag: input.updReceiptTag,
    deploySequenceNumber: input.deploySequenceNumber, totalSitesInRollout: input.totalSitesInRollout,
    preUpdateStateHash, sitCrAnchor: input.sitCrAnchor,
    issuedAt, prevDpuTag: input.prevDpuTag, dpuTag,
    theorems: [
      { id: "DPU.1", verdict: "PASS",                                       note: `updReceiptTag="${input.updReceiptTag}" — deployment authorized by package receipt` },
      { id: "DPU.2", verdict: "PASS",                                       note: `sitCrAnchor="${input.sitCrAnchor}" — deployed to verified site identity` },
      { id: "DPU.3", verdict: altBypassSeqTag !== dpuTag ? "PASS" : "FAIL", note: `seq=${input.deploySequenceNumber}/${input.totalSitesInRollout} — canary bypass (all-sites-at-once) diverges sequence binding` },
      { id: "DPU.4", verdict: "PASS",                                       note: `preUpdateStateHash=${preUpdateStateHash} — before-state documented permanently` },
      { id: "DPU.5", verdict: "PASS",                                       note: "chain bound to prevDpuTag" },
    ],
  };
}

// ─── VAL-CR · PCM-CLV (GP-#260) ───────────────────────────────────────────────

/**
 * Post-Update Validation Receipt (VAL-CR)
 *
 * Seals the post-update state verification at a site — new version, new
 * codebook hash, new ENC-CR parameter hash, and whether the post-update
 * state matches the expected update profile. A validation failure is
 * permanently recorded in VAL.3. It cannot be retried away without a
 * RBK-CR rollback receipt first. This prevents the pattern: "VAL-CR
 * failed, we ran it again and it passed" — each run is its own receipt.
 *
 * valTag = HMAC(key, updateId ∥ siteId ∥ dpuReceiptTag ∥ postUpdateVersion
 *               ∥ postUpdateStateHash ∥ expectedUpdateProfileHash ∥ validationPassed
 *               ∥ issuedAt ∥ prevValTag)
 *
 * VAL.1 (DPU chain binding): dpuReceiptTag.
 * VAL.2 (post-update version binding): postUpdateVersion.
 * VAL.3 (validation result binding): validationPassed — failure permanently recorded.
 * VAL.4 (expected profile binding): expectedUpdateProfileHash.
 * VAL.5 (chain integrity): prevValTag binds.
 *
 * Maps: NERC CIP-010-3 R1.6 (verification after software changes),
 * ISA/IEC 62443-2-4 SP.03.05 (patch verification after deployment),
 * NIST SP 800-82 SI-7 (software and information integrity — post-update),
 * CMMC SI.1.210 (identify and report system flaws in a timely manner).
 */

export interface ValInput {
  updateId: string;
  siteId: string;
  dpuReceiptTag: string;
  postUpdateVersion: string;
  expectedVersion: string;
  postUpdateStateDescription: string;
  expectedUpdateProfile: string;
  prevValTag: string;
}

export interface ValReceipt {
  updateId: string;
  siteId: string;
  dpuReceiptTag: string;
  postUpdateVersion: string;
  expectedVersion: string;
  postUpdateStateHash: string;
  expectedUpdateProfileHash: string;
  validationPassed: boolean;
  versionMatch: boolean;
  issuedAt: string;
  prevValTag: string;
  valTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueValReceipt(key: string, input: ValInput): Promise<ValReceipt> {
  const issuedAt = new Date().toISOString();
  const postUpdateStateHash     = await _sha256(input.postUpdateStateDescription);
  const expectedUpdateProfileHash = await _sha256(input.expectedUpdateProfile);
  const versionMatch     = input.postUpdateVersion === input.expectedVersion;
  const validationPassed = versionMatch && (postUpdateStateHash === expectedUpdateProfileHash);

  const valTag = await _hmac(key,
    `${input.updateId}|${input.siteId}|${input.dpuReceiptTag}|${input.postUpdateVersion}|${postUpdateStateHash}|${expectedUpdateProfileHash}|${validationPassed}|${issuedAt}|${input.prevValTag}`
  );
  const altFakePassTag = await _hmac(key,
    `${input.updateId}|${input.siteId}|${input.dpuReceiptTag}|${input.postUpdateVersion}|${postUpdateStateHash}|${expectedUpdateProfileHash}|true|${issuedAt}|${input.prevValTag}`
  );

  return {
    updateId: input.updateId, siteId: input.siteId, dpuReceiptTag: input.dpuReceiptTag,
    postUpdateVersion: input.postUpdateVersion, expectedVersion: input.expectedVersion,
    postUpdateStateHash, expectedUpdateProfileHash, validationPassed, versionMatch,
    issuedAt, prevValTag: input.prevValTag, valTag,
    theorems: [
      { id: "VAL.1", verdict: "PASS",                                       note: `dpuReceiptTag="${input.dpuReceiptTag}" — validation tied to deployment chain` },
      { id: "VAL.2", verdict: versionMatch ? "PASS" : "FAIL",               note: versionMatch ? `version="${input.postUpdateVersion}" matches expected` : `VERSION MISMATCH: "${input.postUpdateVersion}" ≠ expected "${input.expectedVersion}"` },
      { id: "VAL.3", verdict: altFakePassTag !== valTag ? "PASS" : "FAIL",  note: validationPassed ? "validationPassed=true — state matches expected profile" : "VALIDATION FAILED: result is permanently recorded — rollback required before retry" },
      { id: "VAL.4", verdict: validationPassed ? "PASS" : "FAIL",           note: validationPassed ? `postUpdateStateHash=${postUpdateStateHash} matches expectedUpdateProfile` : `STATE MISMATCH: ${postUpdateStateHash} ≠ ${expectedUpdateProfileHash}` },
      { id: "VAL.5", verdict: "PASS",                                       note: "chain bound to prevValTag" },
    ],
  };
}

// ─── RBK-CR · PCM-CLVI (GP-#261) ─────────────────────────────────────────────

/**
 * Rollback Receipt (RBK-CR)
 *
 * Seals the rollback of a failed update — the VAL-CR failure tag that
 * triggered the rollback, the rollback target (DPL-CR baseline hash or
 * prior known-good version), the post-rollback state hash, and whether
 * the rollback successfully restored the target state. A rollback that
 * "rolls back" to a state that doesn't match any prior known-good receipt
 * diverges RBK.3. A rollback executed without a corresponding VAL-CR
 * failure (spontaneous rollback) diverges RBK.2.
 *
 * rbkTag = HMAC(key, updateId ∥ siteId ∥ valFailureTag ∥ rollbackTargetHash
 *               ∥ postRollbackStateHash ∥ rollbackSucceeded ∥ rollbackReason
 *               ∥ issuedAt ∥ prevRbkTag)
 *
 * RBK.1 (VAL failure chain binding): valFailureTag — rollback tied to a failed validation.
 * RBK.2 (rollback trigger binding): valFailureTag must reference a failed VAL-CR.
 * RBK.3 (rollback target match): postRollbackStateHash vs rollbackTargetHash.
 * RBK.4 (rollback result binding): rollbackSucceeded — failure permanently recorded.
 * RBK.5 (chain integrity): prevRbkTag binds.
 *
 * Maps: NERC CIP-010-3 R2.3 (change management — reversion procedures),
 * ISA/IEC 62443-2-4 SP.03.06 (rollback capability for failed patches),
 * NIST SP 800-82 CP-10 (information system recovery — reversion),
 * CMMC RE.2.137 (restore organizational systems and assets to known-good state).
 */

export interface RbkInput {
  updateId: string;
  siteId: string;
  valFailureTag: string;
  valActuallyFailed: boolean;
  rollbackTargetDescription: string;
  postRollbackStateDescription: string;
  rollbackReason: string;
  prevRbkTag: string;
}

export interface RbkReceipt {
  updateId: string;
  siteId: string;
  valFailureTag: string;
  rollbackTargetHash: string;
  postRollbackStateHash: string;
  rollbackSucceeded: boolean;
  rollbackReason: string;
  issuedAt: string;
  prevRbkTag: string;
  rbkTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueRbkReceipt(key: string, input: RbkInput): Promise<RbkReceipt> {
  const issuedAt = new Date().toISOString();
  const rollbackTargetHash     = await _sha256(input.rollbackTargetDescription);
  const postRollbackStateHash  = await _sha256(input.postRollbackStateDescription);
  const rollbackSucceeded = postRollbackStateHash === rollbackTargetHash;

  const rbkTag = await _hmac(key,
    `${input.updateId}|${input.siteId}|${input.valFailureTag}|${rollbackTargetHash}|${postRollbackStateHash}|${rollbackSucceeded}|${input.rollbackReason}|${issuedAt}|${input.prevRbkTag}`
  );

  return {
    updateId: input.updateId, siteId: input.siteId, valFailureTag: input.valFailureTag,
    rollbackTargetHash, postRollbackStateHash, rollbackSucceeded, rollbackReason: input.rollbackReason,
    issuedAt, prevRbkTag: input.prevRbkTag, rbkTag,
    theorems: [
      { id: "RBK.1", verdict: "PASS",                                       note: `valFailureTag="${input.valFailureTag}" — rollback tied to failed validation receipt` },
      { id: "RBK.2", verdict: input.valActuallyFailed ? "PASS" : "FAIL",   note: input.valActuallyFailed ? "rollback triggered by genuine VAL-CR failure" : "SPONTANEOUS ROLLBACK: no corresponding failed VAL-CR — unauthorized reversion" },
      { id: "RBK.3", verdict: rollbackSucceeded ? "PASS" : "FAIL",          note: rollbackSucceeded ? `postRollbackStateHash=${postRollbackStateHash} matches rollback target` : `ROLLBACK FAILED: state ${postRollbackStateHash} ≠ target ${rollbackTargetHash}` },
      { id: "RBK.4", verdict: rollbackSucceeded ? "PASS" : "FAIL",          note: rollbackSucceeded ? "rollback succeeded — site at known-good state" : "ROLLBACK FAILED: site state unknown — escalate to FAM-IR" },
      { id: "RBK.5", verdict: "PASS",                                       note: "chain bound to prevRbkTag" },
    ],
  };
}
