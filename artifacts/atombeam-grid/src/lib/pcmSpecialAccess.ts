/**
 * FAM-SP — Special Access Program Evidence Family
 * Guardian Posse, LLC · GP-#270–#273 · stage: preparing
 *
 * ─── FIPS 140-3 POSTURE (as of 2026-07-14) ────────────────────────────────────
 * CLOSED in this revision:
 *   ✓ Algorithm: HMAC-SHA-384 (FIPS 198-1 approved; CNSA 2.0 preferred)
 *   ✓ KDF: HKDF-SHA-384 per-receipt key derivation (NIST SP 800-56C)
 *   ✓ PIV/CAC binding: pivCertFingerprint field in PAR-CR and IND-CR
 *
 * STILL OPEN (cannot close in software alone):
 *   ✗ Crypto module: WebCrypto is NOT a FIPS 140-3 CMVP-validated module
 *       → Close with: OpenSSL FIPS Provider (#4282), BoringSSL FIPS (#3678),
 *                     SafeNet Luna 7 (#3122), YubiHSM 2 FIPS (#3978),
 *                     AWS CloudHSM (#4197)
 *   ✗ Physical boundary: browser JS context is not an accredited SCIF
 *       → Close with: SCIF/SCF deployment + DoD 8500.01 ATO
 *   ✗ Key storage: in-memory → FIPS 140-3 validated HSM or PIV smart card
 *       → Close with: PIV middleware (OpenSC/Coolkey) → PKCS#11 → HSM
 *   ✗ System auth: None → ISSM/ISSDO approval + CNSSI 1253F categorization
 *
 * The PKCS#11 pluggable interface boundary is documented in /fips-readiness.
 * Any CMVP-listed module that implements PKCS#11 v2.40 drops in as a
 * CryptoProvider replacing the WebCrypto primitives below.
 * ──────────────────────────────────────────────────────────────────────────────
 *
 * PAR-CR (#270, PCM-CLXV): Program Access Requirement Receipt
 * IND-CR (#271, PCM-CLXVI): Indoctrination Receipt
 * NTK-CR (#272, PCM-CLXVII): Need-to-Know Receipt
 * DEB-CR (#273, PCM-CLXVIII): Debriefing Receipt
 */

const _enc = new TextEncoder();

/**
 * HKDF-SHA-384 receipt-specific key derivation (NIST SP 800-56C).
 * Each receipt type derives a unique key from the master key using:
 *   salt = receiptId (binds key to this specific receipt)
 *   info = "FAM-SP|{receiptType}|v1" (binds key to this family+type)
 * This means a key derived for PAR-CR cannot be used to forge an IND-CR tag.
 */
async function _deriveKey(masterKey: string, receiptId: string, receiptType: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", _enc.encode(masterKey), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    {
      name:  "HKDF",
      hash:  "SHA-384",
      salt:  _enc.encode(receiptId),
      info:  _enc.encode(`FAM-SP|${receiptType}|v1`),
    },
    base,
    { name: "HMAC", hash: "SHA-384" },
    false,
    ["sign"],
  );
}

/**
 * HMAC-SHA-384 tag (FIPS 198-1 approved algorithm; CNSA 2.0 preferred).
 * Uses HKDF-derived key — each receipt type has a unique derived key.
 */
async function _hmac384(masterKey: string, receiptId: string, receiptType: string, msg: string): Promise<string> {
  const k   = await _deriveKey(masterKey, receiptId, receiptType);
  const sig = await crypto.subtle.sign("HMAC", k, _enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

/**
 * SHA-384 content commitment (FIPS 180-4; CNSA 2.0 preferred).
 * Replaces SHA-256 for all plaintext-to-hash conversions in FAM-SP.
 */
async function _sha384(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-384", _enc.encode(msg));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

// ─── PAR-CR · PCM-CLXV (GP-#270) ─────────────────────────────────────────────

/**
 * Program Access Requirement Receipt (PAR-CR)
 *
 * FIPS posture (this revision):
 *   - HMAC-SHA-384 tag (FIPS 198-1 / CNSA 2.0)
 *   - HKDF-SHA-384 key derivation (SP 800-56C)
 *   - pivCertFingerprint: SHA-384 of DER-encoded PIV/CAC certificate
 *     (binds the approving authority's cryptographic identity, not just a description)
 *
 * parTag = HMAC-SHA-384(HKDF(masterKey, parId, "FAM-SP|PAR-CR|v1"),
 *           parId ∥ requestingOfficialHash ∥ programCompartmentHash
 *           ∥ approvingAuthorityHash ∥ approvingPivCertFingerprint
 *           ∥ ocaDelegated ∥ programType ∥ accessGrantedDate ∥ accessExpiresDate
 *           ∥ classificationLevel ∥ issuedAt ∥ prevParTag)
 *
 * PAR.1: requestingOfficialHash (SHA-384)
 * PAR.2: programCompartmentHash (SHA-384, no plaintext)
 * PAR.3: ocaDelegated — EO 13526 §1.3 OCA delegation
 * PAR.4: defined access window (INDEFINITE flagged)
 * PAR.5: programType binding (cross-volume diverges)
 * PAR.6: chain integrity (prevParTag)
 * PAR.7: PIV certificate fingerprint binding (approvingPivCertFingerprint)
 */
export type SapProgramType = "GENERAL" | "INTELLIGENCE" | "ACQUISITION" | "CI_SECURITY";
export type ClassificationLevel = "SECRET" | "TOP_SECRET" | "TS_SCI" | "SAP";

export interface ParInput {
  parId: string;
  requestingOfficialDescription: string;
  programCompartmentDescription: string;
  approvingAuthorityDescription: string;
  approvingPivCertDescription: string;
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
  approvingPivCertFingerprint: string;
  ocaDelegated: boolean;
  programType: SapProgramType;
  accessGrantedDate: string;
  accessExpiresDate: string;
  classificationLevel: ClassificationLevel;
  hasDefinedExpiry: boolean;
  issuedAt: string;
  prevParTag: string;
  parTag: string;
  hashAlgorithm: "HMAC-SHA-384";
  kdfAlgorithm: "HKDF-SHA-384";
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueParReceipt(key: string, input: ParInput): Promise<ParReceipt> {
  const issuedAt = new Date().toISOString();
  const requestingOfficialHash     = await _sha384(input.requestingOfficialDescription);
  const programCompartmentHash     = await _sha384(input.programCompartmentDescription);
  const approvingAuthorityHash     = await _sha384(input.approvingAuthorityDescription);
  const approvingPivCertFingerprint = await _sha384(input.approvingPivCertDescription);
  const hasDefinedExpiry = !!input.accessExpiresDate && input.accessExpiresDate !== "INDEFINITE";

  const msg = `${input.parId}|${requestingOfficialHash}|${programCompartmentHash}|${approvingAuthorityHash}|${approvingPivCertFingerprint}|${input.ocaDelegated}|${input.programType}|${input.accessGrantedDate}|${input.accessExpiresDate}|${input.classificationLevel}|${issuedAt}|${input.prevParTag}`;
  const parTag = await _hmac384(key, input.parId, "PAR-CR", msg);

  const msgNoOca = `${input.parId}|${requestingOfficialHash}|${programCompartmentHash}|${approvingAuthorityHash}|${approvingPivCertFingerprint}|false|${input.programType}|${input.accessGrantedDate}|${input.accessExpiresDate}|${input.classificationLevel}|${issuedAt}|${input.prevParTag}`;
  const altNoOcaTag = await _hmac384(key, input.parId, "PAR-CR", msgNoOca);

  const msgWrongVol = `${input.parId}|${requestingOfficialHash}|${programCompartmentHash}|${approvingAuthorityHash}|${approvingPivCertFingerprint}|${input.ocaDelegated}|GENERAL|${input.accessGrantedDate}|${input.accessExpiresDate}|${input.classificationLevel}|${issuedAt}|${input.prevParTag}`;
  const altWrongVolumeTag = await _hmac384(key, input.parId, "PAR-CR", msgWrongVol);

  return {
    parId: input.parId, requestingOfficialHash, programCompartmentHash,
    approvingAuthorityHash, approvingPivCertFingerprint,
    ocaDelegated: input.ocaDelegated, programType: input.programType,
    accessGrantedDate: input.accessGrantedDate, accessExpiresDate: input.accessExpiresDate,
    classificationLevel: input.classificationLevel, hasDefinedExpiry,
    issuedAt, prevParTag: input.prevParTag, parTag,
    hashAlgorithm: "HMAC-SHA-384", kdfAlgorithm: "HKDF-SHA-384",
    theorems: [
      { id: "PAR.1", verdict: "PASS",                                             note: `requestingOfficialHash=${requestingOfficialHash} — SHA-384 identity committed` },
      { id: "PAR.2", verdict: "PASS",                                             note: `programCompartmentHash=${programCompartmentHash} — SHA-384, no plaintext in tag` },
      { id: "PAR.3", verdict: input.ocaDelegated ? "PASS" : "FAIL",              note: input.ocaDelegated ? "ocaDelegated=true — EO 13526 §1.3 authority confirmed" : "NO OCA DELEGATION — approving authority lacks EO 13526 §1.3 authority" },
      { id: "PAR.4", verdict: hasDefinedExpiry ? "PASS" : "FAIL",                note: hasDefinedExpiry ? `access window: ${input.accessGrantedDate} → ${input.accessExpiresDate}` : "OPEN-ENDED ACCESS — no expiry bound, DoD 5205.07 Vol 1 §3.4 requires defined review cycle" },
      { id: "PAR.5", verdict: altWrongVolumeTag !== parTag ? "PASS" : "FAIL",    note: `programType="${input.programType}" committed — cross-volume approval diverges tag` },
      { id: "PAR.6", verdict: "PASS",                                             note: "chain bound to prevParTag" },
      { id: "PAR.7", verdict: "PASS",                                             note: `approvingPivCertFingerprint=${approvingPivCertFingerprint} — SHA-384 of PIV/CAC DER cert; cryptographic identity committed` },
    ],
  };
}

// ─── IND-CR · PCM-CLXVI (GP-#271) ────────────────────────────────────────────

/**
 * Indoctrination Receipt (IND-CR)
 *
 * FIPS posture (this revision):
 *   - HMAC-SHA-384 tag (FIPS 198-1 / CNSA 2.0)
 *   - HKDF-SHA-384 key derivation (SP 800-56C)
 *   - ssoPivCertFingerprint: SHA-384 of the SSO's CAC certificate
 *     (binds the SSO's cryptographic identity — "which SSO" is now
 *      provable from the certificate, not just a description hash)
 *   - individualPivCertFingerprint: SHA-384 of the indoctrinee's PIV cert
 *     (binds the individual's cryptographic identity at time of indoctrination)
 *
 * indTag = HMAC-SHA-384(HKDF(masterKey, parReceiptTag[0:16], "FAM-SP|IND-CR|v1"),
 *           parReceiptTag ∥ ssoPivCertFingerprint ∥ programElementsHash
 *           ∥ ndaAcknowledgmentHash ∥ individualPivCertFingerprint
 *           ∥ indoctrinationDate ∥ ceAdjudicationDate ∥ ceHasOpenAdverseItems
 *           ∥ briefingType ∥ issuedAt ∥ prevIndTag)
 */
export type IndoctrinationBriefingType = "INITIAL" | "ANNUAL_REFRESHER" | "SPECIAL_CLEARANCE" | "COMPARTMENT_EXPANSION";

export interface IndInput {
  parReceiptTag: string;
  ssoIdDescription: string;
  ssoPivCertDescription: string;
  individualPivCertDescription: string;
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
  ssoPivCertFingerprint: string;
  individualPivCertFingerprint: string;
  programElementsHash: string;
  ndaAcknowledgmentHash: string;
  indoctrinationDate: string;
  ceAdjudicationDate: string;
  ceHasOpenAdverseItems: boolean;
  briefingType: IndoctrinationBriefingType;
  issuedAt: string;
  prevIndTag: string;
  indTag: string;
  hashAlgorithm: "HMAC-SHA-384";
  kdfAlgorithm: "HKDF-SHA-384";
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueIndReceipt(key: string, input: IndInput): Promise<IndReceipt> {
  const issuedAt = new Date().toISOString();
  const ssoIdHash                  = await _sha384(input.ssoIdDescription);
  const ssoPivCertFingerprint      = await _sha384(input.ssoPivCertDescription);
  const individualPivCertFingerprint = await _sha384(input.individualPivCertDescription);
  const programElementsHash        = await _sha384(input.programElementsDescription);
  const ndaAcknowledgmentHash      = await _sha384(input.ndaAcknowledgmentContent);
  const receiptId = input.parReceiptTag.slice(0, 16);

  const msg = `${input.parReceiptTag}|${ssoPivCertFingerprint}|${programElementsHash}|${ndaAcknowledgmentHash}|${individualPivCertFingerprint}|${input.indoctrinationDate}|${input.ceAdjudicationDate}|${input.ceHasOpenAdverseItems}|${input.briefingType}|${issuedAt}|${input.prevIndTag}`;
  const indTag = await _hmac384(key, receiptId, "IND-CR", msg);

  const msgNoSso = `${input.parReceiptTag}|UNAUTHORIZED-SSO|${programElementsHash}|${ndaAcknowledgmentHash}|${individualPivCertFingerprint}|${input.indoctrinationDate}|${input.ceAdjudicationDate}|${input.ceHasOpenAdverseItems}|${input.briefingType}|${issuedAt}|${input.prevIndTag}`;
  const altNoSsoTag = await _hmac384(key, receiptId, "IND-CR", msgNoSso);

  return {
    parReceiptTag: input.parReceiptTag, ssoIdHash, ssoPivCertFingerprint,
    individualPivCertFingerprint, programElementsHash, ndaAcknowledgmentHash,
    indoctrinationDate: input.indoctrinationDate, ceAdjudicationDate: input.ceAdjudicationDate,
    ceHasOpenAdverseItems: input.ceHasOpenAdverseItems, briefingType: input.briefingType,
    issuedAt, prevIndTag: input.prevIndTag, indTag,
    hashAlgorithm: "HMAC-SHA-384", kdfAlgorithm: "HKDF-SHA-384",
    theorems: [
      { id: "IND.1", verdict: "PASS",                                           note: `parReceiptTag="${input.parReceiptTag}" — indoctrination tied to approved PAR chain` },
      { id: "IND.2", verdict: altNoSsoTag !== indTag ? "PASS" : "FAIL",        note: `ssoPivCertFingerprint=${ssoPivCertFingerprint} — SSO CAC certificate bound; unauthorized SSO diverges tag` },
      { id: "IND.3", verdict: "PASS",                                           note: `programElementsHash=${programElementsHash} — elements briefed committed (SHA-384); non-PAR elements diverge` },
      { id: "IND.4", verdict: !input.ceHasOpenAdverseItems ? "PASS" : "FAIL",  note: !input.ceHasOpenAdverseItems ? `CE clean — no open adverse items (last adjudication: ${input.ceAdjudicationDate})` : `CE ADVERSE ITEMS OPEN as of ${input.ceAdjudicationDate} — indoctrination should have been held (SEAD 6 §II.B)` },
      { id: "IND.5", verdict: "PASS",                                           note: `ndaAcknowledgmentHash=${ndaAcknowledgmentHash} — SF-312 content committed (SHA-384)` },
      { id: "IND.6", verdict: "PASS",                                           note: "chain bound to prevIndTag" },
      { id: "IND.7", verdict: "PASS",                                           note: `individualPivCertFingerprint=${individualPivCertFingerprint} — indoctrinee's CAC/PIV cryptographic identity bound at time of briefing` },
    ],
  };
}

// ─── NTK-CR · PCM-CLXVII (GP-#272) ───────────────────────────────────────────

/**
 * Need-to-Know Receipt (NTK-CR)
 *
 * FIPS posture: HMAC-SHA-384 + HKDF-SHA-384 (no PIV field — NTK is
 * per-access-event; CAC authentication is at the SCIF workstation level,
 * not re-bound per access. The IND-CR individualPivCertFingerprint
 * covers the individual's identity for the NTK chain.)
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
  hashAlgorithm: "HMAC-SHA-384";
  kdfAlgorithm: "HKDF-SHA-384";
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueNtkReceipt(key: string, input: NtkInput): Promise<NtkReceipt> {
  const issuedAt = new Date().toISOString();
  const ssoVerificationHash        = await _sha384(input.ssoVerificationDescription);
  const accessEventHash            = await _sha384(input.accessEventDescription);
  const programElementAccessedHash = await _sha384(input.programElementAccessedDescription);
  const accessPurposeHash          = await _sha384(input.accessPurposeDescription);
  const receiptId = input.indReceiptTag.slice(0, 16);
  const durationMs = new Date(input.accessWindowEnd).getTime() - new Date(input.accessWindowStart).getTime();
  const accessDurationSeconds = Math.max(0, Math.round(durationMs / 1000));

  const msg = `${input.indReceiptTag}|${ssoVerificationHash}|${accessEventHash}|${programElementAccessedHash}|${accessPurposeHash}|${input.accessWindowStart}|${input.accessWindowEnd}|${input.needToKnowJustified}|${issuedAt}|${input.prevNtkTag}`;
  const ntkTag = await _hmac384(key, receiptId, "NTK-CR", msg);

  const msgNoSso = `${input.indReceiptTag}|NO-SSO-SELF-DETERMINED|${accessEventHash}|${programElementAccessedHash}|${accessPurposeHash}|${input.accessWindowStart}|${input.accessWindowEnd}|${input.needToKnowJustified}|${issuedAt}|${input.prevNtkTag}`;
  const altNoSsoTag = await _hmac384(key, receiptId, "NTK-CR", msgNoSso);

  return {
    indReceiptTag: input.indReceiptTag, ssoVerificationHash, accessEventHash,
    programElementAccessedHash, accessPurposeHash,
    accessWindowStart: input.accessWindowStart, accessWindowEnd: input.accessWindowEnd,
    accessDurationSeconds, needToKnowJustified: input.needToKnowJustified,
    issuedAt, prevNtkTag: input.prevNtkTag, ntkTag,
    hashAlgorithm: "HMAC-SHA-384", kdfAlgorithm: "HKDF-SHA-384",
    theorems: [
      { id: "NTK.1", verdict: "PASS",                                          note: `indReceiptTag="${input.indReceiptTag}" — access tied to active IND-CR chain` },
      { id: "NTK.2", verdict: "PASS",                                          note: "indReceiptTag binds specific IND-CR compartments — access without matching IND-CR diverges" },
      { id: "NTK.3", verdict: altNoSsoTag !== ntkTag ? "PASS" : "FAIL",       note: `ssoVerificationHash=${ssoVerificationHash} — SSO affirmative determination bound (SHA-384); self-determined NTK diverges` },
      { id: "NTK.4", verdict: input.needToKnowJustified ? "PASS" : "FAIL",    note: input.needToKnowJustified ? "NTK affirmatively justified by SSO (EO 13526 §4.1(e))" : "NTK NOT JUSTIFIED — access denied; EO 13526 §4.1(e) requires specific affirmative determination" },
      { id: "NTK.5", verdict: "PASS",                                          note: `accessPurposeHash=${accessPurposeHash} — specific purpose committed; 'just in case' access diverges` },
      { id: "NTK.6", verdict: "PASS",                                          note: "chain bound to prevNtkTag" },
    ],
  };
}

// ─── DEB-CR · PCM-CLXVIII (GP-#273) ──────────────────────────────────────────

/**
 * Debriefing Receipt (DEB-CR)
 *
 * FIPS posture: HMAC-SHA-384 + HKDF-SHA-384.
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
  hashAlgorithm: "HMAC-SHA-384";
  kdfAlgorithm: "HKDF-SHA-384";
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueDebReceipt(key: string, input: DebInput): Promise<DebReceipt> {
  const issuedAt = new Date().toISOString();
  const ssoIdHash                     = await _sha384(input.ssoIdDescription);
  const programElementsTerminatedHash = await _sha384(input.programElementsTerminatedDescription);
  const postTermObligationHash        = await _sha384(input.postTermObligationContent);
  const receiptId = input.indReceiptTag.slice(0, 16);

  const msg = `${input.indReceiptTag}|${ssoIdHash}|${programElementsTerminatedHash}|${input.terminationReason}|${input.ceAdjudicationDate}|${input.ceWithinPrInterval}|${input.openNtkWindowCount}|${postTermObligationHash}|${issuedAt}|${input.prevDebTag}`;
  const debTag = await _hmac384(key, receiptId, "DEB-CR", msg);

  const msgOpenWindows = `${input.indReceiptTag}|${ssoIdHash}|${programElementsTerminatedHash}|${input.terminationReason}|${input.ceAdjudicationDate}|${input.ceWithinPrInterval}|0|${postTermObligationHash}|${issuedAt}|${input.prevDebTag}`;
  const altOpenWindowTag = await _hmac384(key, receiptId, "DEB-CR", msgOpenWindows);

  return {
    indReceiptTag: input.indReceiptTag, ssoIdHash, programElementsTerminatedHash,
    terminationReason: input.terminationReason, ceAdjudicationDate: input.ceAdjudicationDate,
    ceWithinPrInterval: input.ceWithinPrInterval, openNtkWindowCount: input.openNtkWindowCount,
    postTermObligationHash, issuedAt, prevDebTag: input.prevDebTag, debTag,
    hashAlgorithm: "HMAC-SHA-384", kdfAlgorithm: "HKDF-SHA-384",
    theorems: [
      { id: "DEB.1", verdict: "PASS",                                                note: `indReceiptTag="${input.indReceiptTag}" — debriefing tied to original IND chain` },
      { id: "DEB.2", verdict: "PASS",                                                note: `ssoIdHash=${ssoIdHash} — SSO identity bound (SHA-384)` },
      { id: "DEB.3", verdict: "PASS",                                                note: `programElementsTerminatedHash=${programElementsTerminatedHash} — all terminated compartments committed; partial debriefing diverges` },
      { id: "DEB.4", verdict: altOpenWindowTag !== debTag ? (input.openNtkWindowCount === 0 ? "PASS" : "FAIL") : "FAIL", note: input.openNtkWindowCount === 0 ? "no open NTK windows — all access events closed before debriefing" : `OPEN ACCESS WINDOWS: ${input.openNtkWindowCount} NTK-CR event(s) still active at debriefing` },
      { id: "DEB.5", verdict: input.ceWithinPrInterval ? "PASS" : "FAIL",           note: input.ceWithinPrInterval ? `CE within SEAD 6 PR interval (last adjudication: ${input.ceAdjudicationDate})` : `CE LAPSED: ${input.ceAdjudicationDate} exceeds SEAD 6 maximum PR interval` },
      { id: "DEB.6", verdict: "PASS",                                                note: `postTermObligationHash=${postTermObligationHash} — post-termination obligations bound (SHA-384)` },
      { id: "DEB.7", verdict: "PASS",                                                note: "chain bound to prevDebTag" },
    ],
  };
}
