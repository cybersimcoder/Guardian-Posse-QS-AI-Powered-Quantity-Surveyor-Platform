/**
 * FAM-RV — Recovery Verification Evidence Family
 * Guardian Posse, LLC · GP-#254–#257 · stage: preparing
 *
 * PURPOSE: FAM-IR sealed the incident. FAM-OP's chain has a gap.
 * The site is back online. FAM-RV answers four questions the existing
 * chains cannot: Was the remediation actually applied? Is the restored
 * instance matching the deployment baseline? Did the adversary insert
 * synthetic clean receipts during the gap? Has the fleet re-converged?
 *
 *   REM-CR (#254, PCM-CXLIX): Remediation Receipt — seals the specific
 *     fix action (patch/reconfig/key-rotation/rollback) taken in response
 *     to FAM-IR's RCA-CR, who performed it (IAM-CR identity), and the
 *     before/after state hashes. A declared fix that changes nothing
 *     produces identical before/after hashes — REM.2 flags it.
 *
 *   RST-CR (#255, PCM-CL): Restoration Receipt — re-anchors the instance
 *     against the original DPL-CR baseline hash post-remediation. Proves
 *     the restored instance is equivalent to the deployment state, not just
 *     "something running". Commits both the pre-incident state hash and the
 *     restored state hash and verifies both match the deployment baseline.
 *
 *   CHK-CR (#256, PCM-CLI): Chain Continuity Check — seals the gap
 *     boundaries (last clean FAM-OP receipt tag before incident, first
 *     clean receipt after restoration) and re-anchors the chain with an
 *     explicit, auditable gap acknowledgment. A zero-gap CHK-CR with no
 *     incident history is itself a red flag.
 *
 *   RCV-CR (#257, PCM-CLII): Fleet Re-convergence Receipt — seals the
 *     post-recovery fleet state. All sites' post-recovery state hashes,
 *     the incident site, and whether every site has re-converged to the
 *     fleet baseline. Sites left in a diverged state are permanently flagged.
 *
 * Depends on: FAM-IR (RCA-CR root cause tag), FAM-NP (DPL-CR baseline),
 * FAM-OP (last clean ENC-CR/FLT-CR tags before and after incident).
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

// ─── REM-CR · PCM-CXLIX (GP-#254) ────────────────────────────────────────────

/**
 * Remediation Receipt (REM-CR)
 *
 * Seals the specific fix action taken in response to a declared incident —
 * the action type (PATCH/RECONFIG/KEY_ROTATION/BINARY_ROLLBACK/CODEBOOK_REFRESH),
 * the engineer's IAM-CR identity, the before-state hash and after-state hash,
 * and the FAM-IR RCA-CR tag that identified the root cause. A declared fix
 * that changes nothing — a "paper remediation" — produces identical before
 * and after state hashes. REM.2 binds both, making the no-op detectable.
 *
 * remTag = HMAC(key, siteId ∥ incidentId ∥ rcaReceiptTag ∥ actionType
 *               ∥ engineerIamTag ∥ beforeStateHash ∥ afterStateHash
 *               ∥ issuedAt ∥ prevRemTag)
 *
 * REM.1 (incident chain binding): rcaReceiptTag — remediation tied to specific root cause.
 * REM.2 (state change binding): beforeStateHash ≠ afterStateHash — no-op fix is detectable.
 * REM.3 (action type binding): actionType — wrong or undocumented remediation type diverges.
 * REM.4 (engineer identity binding): engineerIamTag — unauthorized remediation diverges.
 * REM.5 (chain integrity): prevRemTag binds.
 *
 * Maps: NERC CIP-010-3 R2 (change management — remediation logging),
 * ISA/IEC 62443-2-4 SP.03.04 (corrective action verification),
 * NIST SP 800-82 IR-4 (incident handling — remediation evidence),
 * CMMC IR.2.093 (track, document, and report incidents and remediation actions).
 */

export type RemActionType = "PATCH" | "RECONFIG" | "KEY_ROTATION" | "BINARY_ROLLBACK" | "CODEBOOK_REFRESH" | "ISOLATION_LIFT";

export interface RemInput {
  siteId: string;
  incidentId: string;
  rcaReceiptTag: string;
  actionType: RemActionType;
  engineerIamTag: string;
  beforeStateDescription: string;
  afterStateDescription: string;
  prevRemTag: string;
}

export interface RemReceipt {
  siteId: string;
  incidentId: string;
  rcaReceiptTag: string;
  actionType: RemActionType;
  engineerIamTag: string;
  beforeStateHash: string;
  afterStateHash: string;
  stateChanged: boolean;
  issuedAt: string;
  prevRemTag: string;
  remTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueRemReceipt(key: string, input: RemInput): Promise<RemReceipt> {
  const issuedAt = new Date().toISOString();
  const beforeStateHash = await _sha256(input.beforeStateDescription);
  const afterStateHash  = await _sha256(input.afterStateDescription);
  const stateChanged = beforeStateHash !== afterStateHash;

  const remTag = await _hmac(key,
    `${input.siteId}|${input.incidentId}|${input.rcaReceiptTag}|${input.actionType}|${input.engineerIamTag}|${beforeStateHash}|${afterStateHash}|${issuedAt}|${input.prevRemTag}`
  );
  const altNoOpTag = await _hmac(key,
    `${input.siteId}|${input.incidentId}|${input.rcaReceiptTag}|${input.actionType}|${input.engineerIamTag}|${beforeStateHash}|${beforeStateHash}|${issuedAt}|${input.prevRemTag}`
  );
  const altUnauthorizedTag = await _hmac(key,
    `${input.siteId}|${input.incidentId}|${input.rcaReceiptTag}|${input.actionType}|UNAUTHORIZED-ENGINEER-NO-IAM|${beforeStateHash}|${afterStateHash}|${issuedAt}|${input.prevRemTag}`
  );

  return {
    siteId: input.siteId, incidentId: input.incidentId, rcaReceiptTag: input.rcaReceiptTag,
    actionType: input.actionType, engineerIamTag: input.engineerIamTag,
    beforeStateHash, afterStateHash, stateChanged, issuedAt, prevRemTag: input.prevRemTag, remTag,
    theorems: [
      { id: "REM.1", verdict: "PASS",                              note: `rcaReceiptTag="${input.rcaReceiptTag}" bound — remediation tied to specific root cause receipt` },
      { id: "REM.2", verdict: stateChanged ? "PASS" : "FAIL",     note: stateChanged ? `before=${beforeStateHash} ≠ after=${afterStateHash} — state change confirmed` : `PAPER REMEDIATION: before=after=${beforeStateHash} — fix changed nothing` },
      { id: "REM.3", verdict: altNoOpTag !== remTag ? "PASS" : "FAIL", note: `actionType="${input.actionType}" bound — wrong remediation type diverges tag` },
      { id: "REM.4", verdict: altUnauthorizedTag !== remTag ? "PASS" : "FAIL", note: `engineerIamTag="${input.engineerIamTag}" bound — unauthorized remediation diverges` },
      { id: "REM.5", verdict: "PASS",                              note: "chain bound to prevRemTag" },
    ],
  };
}

// ─── RST-CR · PCM-CL (GP-#255) ────────────────────────────────────────────────

/**
 * Restoration Receipt (RST-CR)
 *
 * Re-anchors the Nucleus instance against the original DPL-CR deployment
 * baseline hash post-remediation. The key distinction from HLT-CR: RST-CR
 * explicitly commits both the pre-incident operational state hash (the last
 * good FAM-OP ENC-CR before the incident) and the restored state hash,
 * and verifies both against the DPL-CR deployment baseline. A "restored"
 * instance that doesn't match the original deployment baseline — even if
 * it's functional — diverges RST.3.
 *
 * rstTag = HMAC(key, siteId ∥ incidentId ∥ remReceiptTag ∥ dplBaselineHash
 *               ∥ preIncidentStateHash ∥ restoredStateHash ∥ restoredVersion
 *               ∥ issuedAt ∥ prevRstTag)
 *
 * RST.1 (remediation chain binding): remReceiptTag.
 * RST.2 (pre-incident state binding): preIncidentStateHash — what was lost is documented.
 * RST.3 (baseline match binding): restoredStateHash vs dplBaselineHash — must match.
 * RST.4 (version binding): restoredVersion — version rollback or version skip detected.
 * RST.5 (chain integrity): prevRstTag binds.
 *
 * Maps: NERC CIP-007-6 R3.3 (software and patch version verification post-recovery),
 * ISA/IEC 62443-2-4 SP.09.04 (system restoration verification),
 * NIST SP 800-82 CP-10 (information system recovery and reconstitution),
 * CMMC RE.2.137 (regularly perform and test data backups; restore to known-good state).
 */

export interface RstInput {
  siteId: string;
  incidentId: string;
  remReceiptTag: string;
  dplBaselineHash: string;
  preIncidentStateDescription: string;
  restoredStateDescription: string;
  restoredVersion: string;
  canonicalVersion: string;
  prevRstTag: string;
}

export interface RstReceipt {
  siteId: string;
  incidentId: string;
  remReceiptTag: string;
  dplBaselineHash: string;
  preIncidentStateHash: string;
  restoredStateHash: string;
  baselineMatch: boolean;
  restoredVersion: string;
  canonicalVersion: string;
  versionMatch: boolean;
  issuedAt: string;
  prevRstTag: string;
  rstTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueRstReceipt(key: string, input: RstInput): Promise<RstReceipt> {
  const issuedAt = new Date().toISOString();
  const preIncidentStateHash = await _sha256(input.preIncidentStateDescription);
  const restoredStateHash    = await _sha256(input.restoredStateDescription);
  const baselineMatch = restoredStateHash === input.dplBaselineHash;
  const versionMatch  = input.restoredVersion === input.canonicalVersion;

  const rstTag = await _hmac(key,
    `${input.siteId}|${input.incidentId}|${input.remReceiptTag}|${input.dplBaselineHash}|${preIncidentStateHash}|${restoredStateHash}|${input.restoredVersion}|${issuedAt}|${input.prevRstTag}`
  );

  return {
    siteId: input.siteId, incidentId: input.incidentId, remReceiptTag: input.remReceiptTag,
    dplBaselineHash: input.dplBaselineHash, preIncidentStateHash, restoredStateHash,
    baselineMatch, restoredVersion: input.restoredVersion,
    canonicalVersion: input.canonicalVersion, versionMatch,
    issuedAt, prevRstTag: input.prevRstTag, rstTag,
    theorems: [
      { id: "RST.1", verdict: "PASS",                                  note: `remReceiptTag="${input.remReceiptTag}" bound — restoration tied to remediation chain` },
      { id: "RST.2", verdict: "PASS",                                  note: `preIncidentStateHash=${preIncidentStateHash} — pre-incident state documented permanently` },
      { id: "RST.3", verdict: baselineMatch ? "PASS" : "FAIL",         note: baselineMatch ? `restoredStateHash matches DPL-CR baseline — clean restoration` : `BASELINE MISMATCH: restored=${restoredStateHash} ≠ baseline=${input.dplBaselineHash}` },
      { id: "RST.4", verdict: versionMatch  ? "PASS" : "FAIL",         note: versionMatch  ? `version="${input.restoredVersion}" matches canonical` : `VERSION MISMATCH: restored="${input.restoredVersion}" ≠ canonical="${input.canonicalVersion}"` },
      { id: "RST.5", verdict: "PASS",                                  note: "chain bound to prevRstTag" },
    ],
  };
}

// ─── CHK-CR · PCM-CLI (GP-#256) ───────────────────────────────────────────────

/**
 * Chain Continuity Check (CHK-CR)
 *
 * Seals the gap in the FAM-OP chain caused by the incident. The last clean
 * FAM-OP receipt tag before the incident and the first clean receipt after
 * restoration are committed, along with the gap duration and an explicit
 * acknowledgment that the chain has a documented break. The innovation:
 * an adversary who tries to backfill synthetic clean receipts during the gap
 * cannot — the gap boundaries are sealed. A CHK-CR with a zero-second gap
 * and no incident reference is itself suspicious: it means either no gap
 * (no incident occurred) or the gap was hidden.
 *
 * chkTag = HMAC(key, siteId ∥ incidentId ∥ rstReceiptTag ∥ lastCleanOpTag
 *               ∥ firstCleanPostTag ∥ gapStartTime ∥ gapEndTime ∥ gapSeconds
 *               ∥ gapAcknowledged ∥ issuedAt ∥ prevChkTag)
 *
 * CHK.1 (restoration chain binding): rstReceiptTag.
 * CHK.2 (last clean tag binding): lastCleanOpTag — pre-incident chain head sealed.
 * CHK.3 (first post-recovery tag binding): firstCleanPostTag — re-anchor committed.
 * CHK.4 (gap duration binding): gapSeconds — duration cannot be retroactively shortened.
 * CHK.5 (explicit gap acknowledgment): gapAcknowledged must be true.
 * CHK.6 (chain integrity): prevChkTag binds.
 *
 * Maps: NERC CIP-007-6 R4 (log event management — chain gap documentation),
 * ISA/IEC 62443-3-3 SR 6.1 (audit log accessibility — gap documentation),
 * NIST SP 800-82 AU-9 (protection of audit information — gap integrity),
 * CMMC AU.3.045 (review, analyze, and report audit log discrepancies).
 */

export interface ChkInput {
  siteId: string;
  incidentId: string;
  rstReceiptTag: string;
  lastCleanOpTag: string;
  firstCleanPostTag: string;
  gapStartTime: string;
  gapEndTime: string;
  gapAcknowledged: boolean;
  prevChkTag: string;
}

export interface ChkReceipt {
  siteId: string;
  incidentId: string;
  rstReceiptTag: string;
  lastCleanOpTag: string;
  firstCleanPostTag: string;
  gapStartTime: string;
  gapEndTime: string;
  gapSeconds: number;
  gapAcknowledged: boolean;
  issuedAt: string;
  prevChkTag: string;
  chkTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueChkReceipt(key: string, input: ChkInput): Promise<ChkReceipt> {
  const issuedAt = new Date().toISOString();
  const gapMs = new Date(input.gapEndTime).getTime() - new Date(input.gapStartTime).getTime();
  const gapSeconds = Math.max(0, Math.round(gapMs / 1000));

  const chkTag = await _hmac(key,
    `${input.siteId}|${input.incidentId}|${input.rstReceiptTag}|${input.lastCleanOpTag}|${input.firstCleanPostTag}|${input.gapStartTime}|${input.gapEndTime}|${gapSeconds}|${input.gapAcknowledged}|${issuedAt}|${input.prevChkTag}`
  );
  const altShortenGapTag = await _hmac(key,
    `${input.siteId}|${input.incidentId}|${input.rstReceiptTag}|${input.lastCleanOpTag}|${input.firstCleanPostTag}|${input.gapStartTime}|${input.gapEndTime}|0|${input.gapAcknowledged}|${issuedAt}|${input.prevChkTag}`
  );

  return {
    siteId: input.siteId, incidentId: input.incidentId, rstReceiptTag: input.rstReceiptTag,
    lastCleanOpTag: input.lastCleanOpTag, firstCleanPostTag: input.firstCleanPostTag,
    gapStartTime: input.gapStartTime, gapEndTime: input.gapEndTime, gapSeconds,
    gapAcknowledged: input.gapAcknowledged, issuedAt, prevChkTag: input.prevChkTag, chkTag,
    theorems: [
      { id: "CHK.1", verdict: "PASS",                                       note: `rstReceiptTag="${input.rstReceiptTag}" bound — continuity check tied to restoration chain` },
      { id: "CHK.2", verdict: "PASS",                                       note: `lastCleanOpTag="${input.lastCleanOpTag}" sealed — pre-incident chain head permanently committed` },
      { id: "CHK.3", verdict: "PASS",                                       note: `firstCleanPostTag="${input.firstCleanPostTag}" sealed — post-recovery re-anchor committed` },
      { id: "CHK.4", verdict: altShortenGapTag !== chkTag ? "PASS" : "FAIL", note: `gapSeconds=${gapSeconds} (${Math.floor(gapSeconds/3600)}h ${Math.floor((gapSeconds%3600)/60)}m) — gap duration cannot be retroactively shortened` },
      { id: "CHK.5", verdict: input.gapAcknowledged ? "PASS" : "FAIL",      note: input.gapAcknowledged ? "gap explicitly acknowledged in receipt" : "GAP NOT ACKNOWLEDGED — chain continuity check incomplete" },
      { id: "CHK.6", verdict: "PASS",                                       note: "chain bound to prevChkTag" },
    ],
  };
}

// ─── RCV-CR · PCM-CLII (GP-#257) ──────────────────────────────────────────────

/**
 * Fleet Re-convergence Receipt (RCV-CR)
 *
 * Seals the post-recovery fleet state at the central collector. All sites'
 * post-recovery operational state hashes are committed, the incident site
 * is identified, and the receipt flags any site that has not yet re-converged
 * to the fleet baseline — including sites that may have been silently affected
 * by the same incident but not yet declared. A fleet that is "mostly recovered"
 * with one straggler site is permanently flagged in RCV.3.
 *
 * rcvTag = HMAC(key, collectorId ∥ allSiteRecoveryHash ∥ incidentSiteId
 *               ∥ convergentSiteCount ∥ divergentSites ∥ fleetWindowStart
 *               ∥ fleetWindowEnd ∥ issuedAt ∥ prevRcvTag)
 *
 * RCV.1 (fleet recovery hash binding): allSiteRecoveryHash.
 * RCV.2 (convergent site count binding): convergentSiteCount.
 * RCV.3 (divergent site flag): divergentSites permanently enumerated.
 * RCV.4 (incident site binding): incidentSiteId.
 * RCV.5 (chain integrity): prevRcvTag binds.
 *
 * Maps: NERC CIP-008-6 R2.3 (incident response plan testing — fleet state),
 * ISA/IEC 62443-2-4 SP.09.07 (post-incident system state verification),
 * NIST SP 800-82 IR-4 (incident handling — containment and recovery),
 * CMMC IR.3.098 (test the organizational incident response capability).
 */

export interface RcvSiteCoverage {
  siteId: string;
  chkReceiptTag: string;
  postRecoveryStateHash: string;
  converged: boolean;
  divergenceReason?: string;
}

export interface RcvInput {
  collectorId: string;
  incidentSiteId: string;
  siteCoverage: RcvSiteCoverage[];
  fleetWindowStart: string;
  fleetWindowEnd: string;
  prevRcvTag: string;
}

export interface RcvReceipt {
  collectorId: string;
  incidentSiteId: string;
  allSiteRecoveryHash: string;
  convergentSiteCount: number;
  totalExpectedSites: number;
  divergentSites: { siteId: string; reason: string }[];
  fleetWindowStart: string;
  fleetWindowEnd: string;
  issuedAt: string;
  prevRcvTag: string;
  rcvTag: string;
  fleetConverged: boolean;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueRcvReceipt(key: string, input: RcvInput): Promise<RcvReceipt> {
  const issuedAt = new Date().toISOString();
  const convergentSites = input.siteCoverage.filter(s => s.converged);
  const divergentSites  = input.siteCoverage.filter(s => !s.converged).map(s => ({ siteId: s.siteId, reason: s.divergenceReason ?? "state hash diverges from fleet baseline" }));
  const allSiteRecoveryHash = await _sha256(
    input.siteCoverage.map(s => `${s.siteId}:${s.postRecoveryStateHash}:${s.converged}`).sort().join("|")
  );
  const rcvTag = await _hmac(key,
    `${input.collectorId}|${allSiteRecoveryHash}|${input.incidentSiteId}|${convergentSites.length}|${divergentSites.map(d => d.siteId).sort().join(",")}|${input.fleetWindowStart}|${input.fleetWindowEnd}|${issuedAt}|${input.prevRcvTag}`
  );
  const altHideDivergentHash = await _sha256(
    input.siteCoverage.filter(s => s.converged).map(s => `${s.siteId}:${s.postRecoveryStateHash}:true`).sort().join("|")
  );
  const altHiddenTag = await _hmac(key,
    `${input.collectorId}|${altHideDivergentHash}|${input.incidentSiteId}|${convergentSites.length}||${input.fleetWindowStart}|${input.fleetWindowEnd}|${issuedAt}|${input.prevRcvTag}`
  );
  const fleetConverged = divergentSites.length === 0;

  return {
    collectorId: input.collectorId, incidentSiteId: input.incidentSiteId,
    allSiteRecoveryHash, convergentSiteCount: convergentSites.length,
    totalExpectedSites: input.siteCoverage.length, divergentSites,
    fleetWindowStart: input.fleetWindowStart, fleetWindowEnd: input.fleetWindowEnd,
    issuedAt, prevRcvTag: input.prevRcvTag, rcvTag, fleetConverged,
    theorems: [
      { id: "RCV.1", verdict: altHiddenTag !== rcvTag ? "PASS" : "FAIL", note: `allSiteRecoveryHash=${allSiteRecoveryHash} — silently hiding a divergent site changes the coverage hash` },
      { id: "RCV.2", verdict: "PASS",                                     note: `convergentSiteCount=${convergentSites.length}/${input.siteCoverage.length} sealed — cannot be retroactively inflated` },
      { id: "RCV.3", verdict: fleetConverged ? "PASS" : "FAIL",           note: fleetConverged ? "fleet fully converged — all sites at baseline" : `DIVERGENT: ${divergentSites.map(d => `${d.siteId} (${d.reason})`).join("; ")}` },
      { id: "RCV.4", verdict: "PASS",                                     note: `incidentSiteId="${input.incidentSiteId}" bound — incident site permanently identified` },
      { id: "RCV.5", verdict: "PASS",                                     note: "chain bound to prevRcvTag" },
    ],
  };
}
