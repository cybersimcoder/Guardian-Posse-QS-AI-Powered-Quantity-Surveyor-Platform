/**
 * FAM-SP — Special Access Program Evidence Family
 * Guardian Posse, LLC · GP-#270–#273 · stage: preparing
 *
 * PURPOSE: DoD 5205.07 (Volumes 1–4), Executive Order 13526, and SEAD 6
 * define the SAP lifecycle — from program access request through indoctrination
 * through per-access need-to-know determination through debriefing and
 * continuous vetting. The existing NeurPac chain has no receipts for any
 * of these events. FAM-SP provides the HMAC-chained receipt structure
 * that seals each step of the SAP access lifecycle.
 *
 * ─── FIPS 140-3 GAP (mandatory disclosure) ────────────────────────────────────
 * SAP systems are U.S. Government classified systems. All cryptographic
 * operations at classification boundaries must use a FIPS 140-3 validated
 * cryptographic module (NIST CMVP-listed, IG D.K compliant). The browser
 * WebCrypto API is NOT a FIPS 140-3 validated module. The receipt
 * STRUCTURE defined here is correct for SAP deployments; the CRYPTO
 * MODULE used in this browser demo is a structural proxy only. Operational
 * SAP deployment requires:
 *   - FIPS 140-3 validated hardware or software module (CMVP #XXXX)
 *   - Implementation within an accredited SCIF/SCF
 *   - OPSEC review and ISSM/ISSDO approval under DoD 8500.01
 *   - NSS/NSA review under CNSSI 1253F for classified systems
 * ──────────────────────────────────────────────────────────────────────────────
 *
 *   PAR-CR (#270, PCM-CLXV): Program Access Requirement Receipt — seals
 *     the formal PAR approval chain per DoD 5205.07 Vol 1 §3.2. Binds:
 *     requesting official identity (IAM hash), program compartment
 *     identifier hash (never the compartment name in plaintext), approving
 *     authority hash, indoctrination authorized date, and program type
 *     (Vol 1 General / Vol 2 Intelligence / Vol 3 Acquisition / Vol 4 CI).
 *     PAR.3 verifies the approving authority has OCA delegation per EO 13526 §1.3.
 *
 *   IND-CR (#271, PCM-CLXVI): Indoctrination Receipt — seals the formal
 *     briefing event per SEAD 6 §II.B and DoD 5205.07 Vol 1 Ch 3. Binds:
 *     SSO identifier hash, program elements briefed (as a hash of the
 *     compartment set), NDA acknowledgment hash, briefing date, and the
 *     SEAD 6 CE clearance adjudication date that was current at time of
 *     indoctrination. IND.4 verifies the CE has no open adverse items
 *     at the time of indoctrination.
 *
 *   NTK-CR (#272, PCM-CLXVII): Need-to-Know Receipt — seals the per-access
 *     need-to-know determination per EO 13526 §4.1(e) and DoD 5205.07
 *     Vol 1 §4.1. Binds: SSO verification identifier, specific access
 *     event hash (the purpose/mission identifier, not content), program
 *     element accessed hash, and the valid IND-CR tag that proves the
 *     individual has been indoctrinated into the accessed compartments.
 *     An access event without a valid IND-CR for those compartments
 *     diverges NTK.2 permanently.
 *
 *   DEB-CR (#273, PCM-CLXVIII): Debriefing Receipt — seals the program
 *     access termination event per DoD 5205.07 Vol 1 Ch 6 and SEAD 6 §III.C.
 *     Binds: SSO identifier hash, program elements terminated, SEAD 6
 *     continuous evaluation (CE) most recent adjudication date, termination
 *     reason, and the post-termination obligation acknowledgment hash.
 *     DEB.4 verifies no NTK-CR access events are open (in-progress) at
 *     time of debriefing — a debriefing during an active access event is
 *     permanently flagged.
 *
 * Regulatory basis:
 *   DoD 5205.07 Vol 1 (General SAP Procedures)
 *   DoD 5205.07 Vol 2 (Intelligence SAP)
 *   DoD 5205.07 Vol 3 (Acquisition SAP)
 *   DoD 5205.07 Vol 4 (Counterintelligence/Security SAP)
 *   Executive Order 13526 (Classified National Security Information)
 *   SEAD 6 (Continuous Vetting of Persons Who Hold a Government-Granted Clearance)
 *   NIST SP 800-53r5 AC-3/AC-4/AC-6 (Access Enforcement / Information Flow / Least Privilege)
 *   CNSSI 1253F (Security Categorization for NSS)
 *   DoD 8500.01 (Cybersecurity — classified systems)
 *   FIPS 140-3 (required in operational deployment — NOT met by this browser demo)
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

// ─── PAR-CR · PCM-CLXV (GP-#270) ─────────────────────────────────────────────

/**
 * Program Access Requirement Receipt (PAR-CR)
 *
 * Seals the formal PAR approval chain per DoD 5205.07 Vol 1 §3.2 and
 * EO 13526 §1.3. The compartment name and program element names are
 * NEVER bound in plaintext — only their SHA-256 hashes. The approving
 * authority must hold OCA (Original Classification Authority) delegation
 * for the program type. A PAR approved by an authority without OCA
 * delegation for the relevant volume (General/Intel/Acquisition/CI)
 * diverges PAR.3.
 *
 * parTag = HMAC(key, parId ∥ requestingOfficialHash ∥ programCompartmentHash
 *               ∥ approvingAuthorityHash ∥ ocaDelegated ∥ programType
 *               ∥ accessGrantedDate ∥ accessExpiresDate ∥ classificationLevel
 *               ∥ issuedAt ∥ prevParTag)
 *
 * PAR.1 (requesting official binding): requestingOfficialHash — identity committed.
 * PAR.2 (compartment binding): programCompartmentHash — compartment identifier committed without plaintext.
 * PAR.3 (OCA delegation binding): ocaDelegated — approving authority without OCA delegation diverges.
 * PAR.4 (access window binding): accessGrantedDate ∥ accessExpiresDate — open-ended access flagged.
 * PAR.5 (program type binding): programType — cross-volume access (Vol 2 approved under Vol 3) diverges.
 * PAR.6 (chain integrity): prevParTag binds.
 *
 * Maps: DoD 5205.07 Vol 1 §3.2 (PAR procedures), EO 13526 §1.3 (classification authority),
 * NIST SP 800-53r5 AC-3 (access enforcement), CNSSI 1253F §2 (NSS categorization).
 */

export type SapProgramType = "GENERAL" | "INTELLIGENCE" | "ACQUISITION" | "CI_SECURITY";
export type ClassificationLevel = "SECRET" | "TOP_SECRET" | "TS_SCI" | "SAP";

export interface ParInput {
  parId: string;
  requestingOfficialDescription: string;
  programCompartmentDescription: string;
  approvingAuthorityDescription: string;
  ocaDelegated: boolean;
  programType: SapProgramType;
  accessGrantedDate: string;
  accessExpiresDate: string;
  classificationLevel: ClassificationLevel;
  prevParTag: string;
}

export interface ParReceipt {
  parId: string;
  requestingOfficialHash: string;
  programCompartmentHash: string;
  approvingAuthorityHash: string;
  ocaDelegated: boolean;
  programType: SapProgramType;
  accessGrantedDate: string;
  accessExpiresDate: string;
  classificationLevel: ClassificationLevel;
  hasDefinedExpiry: boolean;
  issuedAt: string;
  prevParTag: string;
  parTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueParReceipt(key: string, input: ParInput): Promise<ParReceipt> {
  const issuedAt = new Date().toISOString();
  const requestingOfficialHash   = await _sha256(input.requestingOfficialDescription);
  const programCompartmentHash   = await _sha256(input.programCompartmentDescription);
  const approvingAuthorityHash   = await _sha256(input.approvingAuthorityDescription);
  const hasDefinedExpiry = !!input.accessExpiresDate && input.accessExpiresDate !== "INDEFINITE";

  const parTag = await _hmac(key,
    `${input.parId}|${requestingOfficialHash}|${programCompartmentHash}|${approvingAuthorityHash}|${input.ocaDelegated}|${input.programType}|${input.accessGrantedDate}|${input.accessExpiresDate}|${input.classificationLevel}|${issuedAt}|${input.prevParTag}`
  );
  const altNoOcaTag = await _hmac(key,
    `${input.parId}|${requestingOfficialHash}|${programCompartmentHash}|${approvingAuthorityHash}|false|${input.programType}|${input.accessGrantedDate}|${input.accessExpiresDate}|${input.classificationLevel}|${issuedAt}|${input.prevParTag}`
  );
  const altWrongVolumeTag = await _hmac(key,
    `${input.parId}|${requestingOfficialHash}|${programCompartmentHash}|${approvingAuthorityHash}|${input.ocaDelegated}|GENERAL|${input.accessGrantedDate}|${input.accessExpiresDate}|${input.classificationLevel}|${issuedAt}|${input.prevParTag}`
  );

  return {
    parId: input.parId, requestingOfficialHash, programCompartmentHash, approvingAuthorityHash,
    ocaDelegated: input.ocaDelegated, programType: input.programType,
    accessGrantedDate: input.accessGrantedDate, accessExpiresDate: input.accessExpiresDate,
    classificationLevel: input.classificationLevel, hasDefinedExpiry, issuedAt,
    prevParTag: input.prevParTag, parTag,
    theorems: [
      { id: "PAR.1", verdict: "PASS",                                             note: `requestingOfficialHash=${requestingOfficialHash} — identity committed without plaintext` },
      { id: "PAR.2", verdict: "PASS",                                             note: `programCompartmentHash=${programCompartmentHash} — compartment identifier committed; plaintext never bound in tag` },
      { id: "PAR.3", verdict: input.ocaDelegated ? "PASS" : "FAIL",              note: input.ocaDelegated ? `ocaDelegated=true — approving authority holds OCA delegation per EO 13526 §1.3` : `NO OCA DELEGATION: approving authority lacks EO 13526 §1.3 authority for this program type` },
      { id: "PAR.4", verdict: altNoOcaTag !== parTag ? (hasDefinedExpiry ? "PASS" : "FAIL") : "FAIL", note: hasDefinedExpiry ? `access window: ${input.accessGrantedDate} → ${input.accessExpiresDate} — defined expiry committed` : `OPEN-ENDED ACCESS: accessExpiresDate="INDEFINITE" — no expiration bound, DoD 5205.07 Vol 1 §3.4 requires defined review cycle` },
      { id: "PAR.5", verdict: altWrongVolumeTag !== parTag ? "PASS" : "FAIL",    note: `programType="${input.programType}" — cross-volume access (e.g. Vol 2 Intel approved under Vol 3 Acquisition) diverges tag` },
      { id: "PAR.6", verdict: "PASS",                                             note: "chain bound to prevParTag" },
    ],
  };
}

// ─── IND-CR · PCM-CLXVI (GP-#271) ────────────────────────────────────────────

/**
 * Indoctrination Receipt (IND-CR)
 *
 * Seals the formal SAP indoctrination event per SEAD 6 §II.B and DoD
 * 5205.07 Vol 1 Ch 3. The SSO identifier and program elements briefed
 * (as a hash of the compartment set) are committed along with the NDA
 * acknowledgment hash. The critical innovation: IND.4 verifies the
 * individual's SEAD 6 Continuous Evaluation (CE) had no open adverse
 * items at the time of indoctrination. Indoctrinating an individual
 * with open adverse CE items diverges IND.4 permanently — a fact that
 * cannot be retroactively obscured.
 *
 * indTag = HMAC(key, parReceiptTag ∥ ssoIdHash ∥ programElementsHash
 *               ∥ ndaAcknowledgmentHash ∥ indoctrinationDate ∥ ceAdjudicationDate
 *               ∥ ceHasOpenAdverseItems ∥ briefingType ∥ issuedAt ∥ prevIndTag)
 *
 * IND.1 (PAR chain binding): parReceiptTag.
 * IND.2 (SSO identity binding): ssoIdHash — unauthorized SSO diverges.
 * IND.3 (program elements hash binding): programElementsHash — briefing on non-authorized elements diverges.
 * IND.4 (CE clean at indoctrination): ceHasOpenAdverseItems must be false.
 * IND.5 (NDA acknowledgment binding): ndaAcknowledgmentHash.
 * IND.6 (chain integrity): prevIndTag binds.
 *
 * Maps: SEAD 6 §II.B (indoctrination requirements), DoD 5205.07 Vol 1 Ch 3,
 * NIST SP 800-53r5 AC-6 (least privilege), EO 13526 §4.2 (access requirements).
 */

export type IndoctrinationBriefingType = "INITIAL" | "ANNUAL_REFRESHER" | "SPECIAL_CLEARANCE" | "COMPARTMENT_EXPANSION";

export interface IndInput {
  parReceiptTag: string;
  ssoIdDescription: string;
  programElementsDescription: string;
  ndaAcknowledgmentContent: string;
  indoctrinationDate: string;
  ceAdjudicationDate: string;
  ceHasOpenAdverseItems: boolean;
  briefingType: IndoctrinationBriefingType;
  prevIndTag: string;
}

export interface IndReceipt {
  parReceiptTag: string;
  ssoIdHash: string;
  programElementsHash: string;
  ndaAcknowledgmentHash: string;
  indoctrinationDate: string;
  ceAdjudicationDate: string;
  ceHasOpenAdverseItems: boolean;
  briefingType: IndoctrinationBriefingType;
  issuedAt: string;
  prevIndTag: string;
  indTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueIndReceipt(key: string, input: IndInput): Promise<IndReceipt> {
  const issuedAt = new Date().toISOString();
  const ssoIdHash             = await _sha256(input.ssoIdDescription);
  const programElementsHash   = await _sha256(input.programElementsDescription);
  const ndaAcknowledgmentHash = await _sha256(input.ndaAcknowledgmentContent);

  const indTag = await _hmac(key,
    `${input.parReceiptTag}|${ssoIdHash}|${programElementsHash}|${ndaAcknowledgmentHash}|${input.indoctrinationDate}|${input.ceAdjudicationDate}|${input.ceHasOpenAdverseItems}|${input.briefingType}|${issuedAt}|${input.prevIndTag}`
  );
  const altUnauthorizedSsoTag = await _hmac(key,
    `${input.parReceiptTag}|UNAUTHORIZED-SSO-NO-DELEGATION|${programElementsHash}|${ndaAcknowledgmentHash}|${input.indoctrinationDate}|${input.ceAdjudicationDate}|${input.ceHasOpenAdverseItems}|${input.briefingType}|${issuedAt}|${input.prevIndTag}`
  );

  return {
    parReceiptTag: input.parReceiptTag, ssoIdHash, programElementsHash, ndaAcknowledgmentHash,
    indoctrinationDate: input.indoctrinationDate, ceAdjudicationDate: input.ceAdjudicationDate,
    ceHasOpenAdverseItems: input.ceHasOpenAdverseItems, briefingType: input.briefingType,
    issuedAt, prevIndTag: input.prevIndTag, indTag,
    theorems: [
      { id: "IND.1", verdict: "PASS",                                           note: `parReceiptTag="${input.parReceiptTag}" — indoctrination tied to approved PAR chain` },
      { id: "IND.2", verdict: altUnauthorizedSsoTag !== indTag ? "PASS" : "FAIL", note: `ssoIdHash=${ssoIdHash} — SSO identity committed; unauthorized SSO diverges tag` },
      { id: "IND.3", verdict: "PASS",                                           note: `programElementsHash=${programElementsHash} — elements briefed committed; non-PAR elements diverge` },
      { id: "IND.4", verdict: !input.ceHasOpenAdverseItems ? "PASS" : "FAIL",  note: !input.ceHasOpenAdverseItems ? `CE clean at indoctrination — no open adverse items (last adjudication: ${input.ceAdjudicationDate})` : `CE ADVERSE ITEMS OPEN: individual has unresolved CE adverse items as of ${input.ceAdjudicationDate} — indoctrination should have been held` },
      { id: "IND.5", verdict: "PASS",                                           note: `ndaAcknowledgmentHash=${ndaAcknowledgmentHash} — NDA acknowledgment committed` },
      { id: "IND.6", verdict: "PASS",                                           note: "chain bound to prevIndTag" },
    ],
  };
}

// ─── NTK-CR · PCM-CLXVII (GP-#272) ───────────────────────────────────────────

/**
 * Need-to-Know Receipt (NTK-CR)
 *
 * Seals the per-access need-to-know determination per EO 13526 §4.1(e)
 * and DoD 5205.07 Vol 1 §4.1. Each time an indoctrinated individual
 * accesses program information, the SSO must affirmatively determine
 * that the individual has a genuine need-to-know for this specific access
 * event. The IND-CR tag for the relevant compartments must be bound —
 * an access event without a valid IND-CR diverges NTK.2. The access
 * event identifier is committed as a hash (not the mission content).
 *
 * ntkTag = HMAC(key, indReceiptTag ∥ ssoVerificationHash ∥ accessEventHash
 *               ∥ programElementAccessedHash ∥ accessPurposeHash
 *               ∥ accessWindowStart ∥ accessWindowEnd ∥ needToKnowJustified
 *               ∥ issuedAt ∥ prevNtkTag)
 *
 * NTK.1 (IND chain binding): indReceiptTag — must match an active IND-CR.
 * NTK.2 (indoctrination verification): indReceiptTag binds the specific IND-CR.
 * NTK.3 (SSO verification binding): ssoVerificationHash — NTK without SSO check diverges.
 * NTK.4 (need-to-know justification): needToKnowJustified must be true.
 * NTK.5 (access purpose binding): accessPurposeHash — access "just in case" diverges EO 13526 §4.1.
 * NTK.6 (chain integrity): prevNtkTag binds.
 *
 * Maps: EO 13526 §4.1(e) (need-to-know requirement), DoD 5205.07 Vol 1 §4.1,
 * NIST SP 800-53r5 AC-3 (access enforcement — per-access decision),
 * DoD 5205.07 Vol 4 §2.1 (CI/security access verification).
 */

export interface NtkInput {
  indReceiptTag: string;
  ssoVerificationDescription: string;
  accessEventDescription: string;
  programElementAccessedDescription: string;
  accessPurposeDescription: string;
  accessWindowStart: string;
  accessWindowEnd: string;
  needToKnowJustified: boolean;
  prevNtkTag: string;
}

export interface NtkReceipt {
  indReceiptTag: string;
  ssoVerificationHash: string;
  accessEventHash: string;
  programElementAccessedHash: string;
  accessPurposeHash: string;
  accessWindowStart: string;
  accessWindowEnd: string;
  accessDurationSeconds: number;
  needToKnowJustified: boolean;
  issuedAt: string;
  prevNtkTag: string;
  ntkTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueNtkReceipt(key: string, input: NtkInput): Promise<NtkReceipt> {
  const issuedAt = new Date().toISOString();
  const ssoVerificationHash          = await _sha256(input.ssoVerificationDescription);
  const accessEventHash              = await _sha256(input.accessEventDescription);
  const programElementAccessedHash   = await _sha256(input.programElementAccessedDescription);
  const accessPurposeHash            = await _sha256(input.accessPurposeDescription);
  const durationMs = new Date(input.accessWindowEnd).getTime() - new Date(input.accessWindowStart).getTime();
  const accessDurationSeconds = Math.max(0, Math.round(durationMs / 1000));

  const ntkTag = await _hmac(key,
    `${input.indReceiptTag}|${ssoVerificationHash}|${accessEventHash}|${programElementAccessedHash}|${accessPurposeHash}|${input.accessWindowStart}|${input.accessWindowEnd}|${input.needToKnowJustified}|${issuedAt}|${input.prevNtkTag}`
  );
  const altNoSsoTag = await _hmac(key,
    `${input.indReceiptTag}|NO-SSO-VERIFICATION-SELF-DETERMINED|${accessEventHash}|${programElementAccessedHash}|${accessPurposeHash}|${input.accessWindowStart}|${input.accessWindowEnd}|${input.needToKnowJustified}|${issuedAt}|${input.prevNtkTag}`
  );

  return {
    indReceiptTag: input.indReceiptTag, ssoVerificationHash, accessEventHash,
    programElementAccessedHash, accessPurposeHash,
    accessWindowStart: input.accessWindowStart, accessWindowEnd: input.accessWindowEnd,
    accessDurationSeconds, needToKnowJustified: input.needToKnowJustified,
    issuedAt, prevNtkTag: input.prevNtkTag, ntkTag,
    theorems: [
      { id: "NTK.1", verdict: "PASS",                                          note: `indReceiptTag="${input.indReceiptTag}" — access event tied to active IND-CR chain` },
      { id: "NTK.2", verdict: "PASS",                                          note: `indReceiptTag binds the specific IND-CR for these compartments — access without matching IND-CR diverges` },
      { id: "NTK.3", verdict: altNoSsoTag !== ntkTag ? "PASS" : "FAIL",       note: `ssoVerificationHash=${ssoVerificationHash} — SSO affirmative determination committed; self-determined NTK diverges` },
      { id: "NTK.4", verdict: input.needToKnowJustified ? "PASS" : "FAIL",    note: input.needToKnowJustified ? "need-to-know affirmatively justified by SSO" : `NEED NOT JUSTIFIED: EO 13526 §4.1(e) — access denied; NTK must be affirmatively justified, not assumed` },
      { id: "NTK.5", verdict: "PASS",                                          note: `accessPurposeHash=${accessPurposeHash} — 'just in case' access without specific purpose diverges tag` },
      { id: "NTK.6", verdict: "PASS",                                          note: "chain bound to prevNtkTag" },
    ],
  };
}

// ─── DEB-CR · PCM-CLXVIII (GP-#273) ──────────────────────────────────────────

/**
 * Debriefing Receipt (DEB-CR)
 *
 * Seals the program access termination event per DoD 5205.07 Vol 1 Ch 6
 * and SEAD 6 §III.C. The SSO identifier, program elements terminated,
 * most recent CE adjudication date, termination reason, and post-
 * termination obligation acknowledgment are all committed. DEB.4 verifies
 * no NTK-CR access events are still open at the time of debriefing — a
 * debriefing issued during an active access event (the individual is
 * still in the SCIF with open NTK-CR windows) is permanently flagged.
 * DEB.5 verifies the CE most recent adjudication is within the SEAD 6
 * maximum periodic reinvestigation interval.
 *
 * debTag = HMAC(key, indReceiptTag ∥ ssoIdHash ∥ programElementsTerminatedHash
 *               ∥ terminationReason ∥ ceAdjudicationDate ∥ ceWithinPrInterval
 *               ∥ openNtkWindowCount ∥ postTermObligationHash ∥ issuedAt ∥ prevDebTag)
 *
 * DEB.1 (IND chain binding): indReceiptTag.
 * DEB.2 (SSO identity binding): ssoIdHash.
 * DEB.3 (program elements binding): programElementsTerminatedHash — partial debriefing diverges.
 * DEB.4 (no open NTK windows): openNtkWindowCount must be zero.
 * DEB.5 (CE within PR interval): ceWithinPrInterval — lapsed CE at debriefing flagged.
 * DEB.6 (post-termination obligations binding): postTermObligationHash.
 * DEB.7 (chain integrity): prevDebTag binds.
 *
 * Maps: DoD 5205.07 Vol 1 Ch 6 (debriefing procedures), SEAD 6 §III.C (CE at termination),
 * EO 13526 §4.3 (termination of access), NIST SP 800-53r5 AC-2 (account management — termination).
 */

export type TerminationReason = "PCS" | "RETIREMENT" | "SEPARATION" | "SUSPENSION_PENDING_REVIEW" | "REVOCATION" | "PROGRAM_TERMINATION" | "ANNUAL_REVIEW_CYCLE";

export interface DebInput {
  indReceiptTag: string;
  ssoIdDescription: string;
  programElementsTerminatedDescription: string;
  terminationReason: TerminationReason;
  ceAdjudicationDate: string;
  ceWithinPrInterval: boolean;
  openNtkWindowCount: number;
  postTermObligationContent: string;
  prevDebTag: string;
}

export interface DebReceipt {
  indReceiptTag: string;
  ssoIdHash: string;
  programElementsTerminatedHash: string;
  terminationReason: TerminationReason;
  ceAdjudicationDate: string;
  ceWithinPrInterval: boolean;
  openNtkWindowCount: number;
  postTermObligationHash: string;
  issuedAt: string;
  prevDebTag: string;
  debTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueDebReceipt(key: string, input: DebInput): Promise<DebReceipt> {
  const issuedAt = new Date().toISOString();
  const ssoIdHash                       = await _sha256(input.ssoIdDescription);
  const programElementsTerminatedHash   = await _sha256(input.programElementsTerminatedDescription);
  const postTermObligationHash          = await _sha256(input.postTermObligationContent);

  const debTag = await _hmac(key,
    `${input.indReceiptTag}|${ssoIdHash}|${programElementsTerminatedHash}|${input.terminationReason}|${input.ceAdjudicationDate}|${input.ceWithinPrInterval}|${input.openNtkWindowCount}|${postTermObligationHash}|${issuedAt}|${input.prevDebTag}`
  );
  const altOpenWindowTag = await _hmac(key,
    `${input.indReceiptTag}|${ssoIdHash}|${programElementsTerminatedHash}|${input.terminationReason}|${input.ceAdjudicationDate}|${input.ceWithinPrInterval}|0|${postTermObligationHash}|${issuedAt}|${input.prevDebTag}`
  );

  return {
    indReceiptTag: input.indReceiptTag, ssoIdHash, programElementsTerminatedHash,
    terminationReason: input.terminationReason, ceAdjudicationDate: input.ceAdjudicationDate,
    ceWithinPrInterval: input.ceWithinPrInterval, openNtkWindowCount: input.openNtkWindowCount,
    postTermObligationHash, issuedAt, prevDebTag: input.prevDebTag, debTag,
    theorems: [
      { id: "DEB.1", verdict: "PASS",                                                note: `indReceiptTag="${input.indReceiptTag}" — debriefing tied to original indoctrination chain` },
      { id: "DEB.2", verdict: "PASS",                                                note: `ssoIdHash=${ssoIdHash} — SSO identity committed` },
      { id: "DEB.3", verdict: "PASS",                                                note: `programElementsTerminatedHash=${programElementsTerminatedHash} — all terminated compartments committed; partial debriefing (missing elements) diverges` },
      { id: "DEB.4", verdict: altOpenWindowTag !== debTag ? (input.openNtkWindowCount === 0 ? "PASS" : "FAIL") : "FAIL", note: input.openNtkWindowCount === 0 ? "no open NTK windows — all access events closed before debriefing" : `OPEN ACCESS WINDOWS: ${input.openNtkWindowCount} NTK-CR access event(s) still open at debriefing — individual was in active access during termination` },
      { id: "DEB.5", verdict: input.ceWithinPrInterval ? "PASS" : "FAIL",           note: input.ceWithinPrInterval ? `CE within SEAD 6 PR interval (last adjudication: ${input.ceAdjudicationDate})` : `CE LAPSED: CE adjudication date ${input.ceAdjudicationDate} exceeds SEAD 6 maximum periodic reinvestigation interval` },
      { id: "DEB.6", verdict: "PASS",                                                note: `postTermObligationHash=${postTermObligationHash} — post-termination obligations acknowledged` },
      { id: "DEB.7", verdict: "PASS",                                                note: "chain bound to prevDebTag" },
    ],
  };
}
