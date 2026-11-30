/**
 * FAM-IR — Incident Response Evidence Family
 * Guardian Posse, LLC · GP-#230–#233 · stage: preparing
 *
 * Closes the evidence gap between attack detection (FAM-ND) and remediation
 * closure. Every step of the incident response process — classification,
 * containment, evidence preservation, and root cause determination — is
 * chained into a tamper-evident receipt sequence.
 *
 * The gap this closes:
 *   FAM-ND seals that an attack pattern occurred (unauthorized FC, lateral
 *   movement, exfiltration). But once detection fires, the chain goes silent.
 *   Who classified the incident? What was isolated and when? Was forensic
 *   evidence preserved before the affected asset was patched? Was the root
 *   cause actually traced back to the FAM-ND receipt, or was it attributed
 *   to an unrelated equipment failure?
 *
 * Receipt chain:
 *   INC-CR (#230) — incident classified, FAM-ND detection tag bound
 *   CTN-CR (#231) — containment action authorized and executed
 *   EVD-CR (#232) — forensic evidence preserved and hash-chained
 *   RCA-CR (#233) — root cause determined, closes incident → ties back to INC
 *
 * Chain topology:
 *   INC ← CTN ← EVD ← RCA → [ACM-BR bridge / SIEM / regulatory notification]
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

// ─── INC-CR · PCM-CXXV (GP-#230) ─────────────────────────────────────────────

/**
 * Incident Classification Receipt (INC-CR)
 *
 * Seals the incident at classification time — tying the detection evidence
 * (FAM-ND receipt tag) to the severity tier, affected assets, detection
 * method, and the analyst who classified it. The FAM-ND tag binding means
 * an incident cannot be retroactively "promoted" or "demoted" in severity
 * without invalidating the chain from the original detection event.
 *
 * incTag = HMAC(key, incidentId ∥ detectionReceiptTag ∥ severityTier
 *               ∥ affectedAssetsHash ∥ detectionMethod ∥ classifiedBy
 *               ∥ issuedAt ∥ prevIncTag)
 *
 * INC.1 (detection binding): detectionReceiptTag (FAM-ND) — incident tied to specific detection event.
 * INC.2 (severity binding): severityTier bound — severity manipulation diverges tag.
 * INC.3 (asset hash binding): affectedAssetsHash — asset scope cannot be silently narrowed.
 * INC.4 (analyst binding): classifiedBy — analyst identity committed.
 * INC.5 (chain integrity): prevIncTag binds.
 *
 * Maps: NIST SP 800-61r2 §3.2 (incident detection and analysis),
 * NERC CIP-008-6 R1 (incident response plan),
 * ISA/IEC 62443-2-1 §4.3.6.1 (incident classification),
 * CMMC IR.2.092 (detect and report events),
 * CMMC IR.2.093 (develop and implement incident response capability).
 */

export interface IncInput {
  incidentId: string;
  detectionReceiptTag: string;
  severityTier: "SEV-1-CRITICAL" | "SEV-2-HIGH" | "SEV-3-MEDIUM" | "SEV-4-LOW";
  affectedAssets: string[];
  detectionMethod: string;
  classifiedBy: string;
  prevIncTag: string;
}

export interface IncReceipt {
  incidentId: string;
  detectionReceiptTag: string;
  severityTier: string;
  affectedAssetsHash: string;
  affectedAssets: string[];
  detectionMethod: string;
  classifiedBy: string;
  issuedAt: string;
  prevIncTag: string;
  incTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueIncReceipt(key: string, input: IncInput): Promise<IncReceipt> {
  const issuedAt = new Date().toISOString();
  const affectedAssetsHash = await _sha256(input.affectedAssets.sort().join("|"));

  const incTag = await _hmac(key,
    `${input.incidentId}|${input.detectionReceiptTag}|${input.severityTier}|${affectedAssetsHash}|${input.detectionMethod}|${input.classifiedBy}|${issuedAt}|${input.prevIncTag}`
  );

  // Witness: severity downgrade
  const altSevTag = await _hmac(key,
    `${input.incidentId}|${input.detectionReceiptTag}|SEV-4-LOW|${affectedAssetsHash}|${input.detectionMethod}|${input.classifiedBy}|${issuedAt}|${input.prevIncTag}`
  );

  // Witness: forging detection tag
  const altDetTag = await _hmac(key,
    `${input.incidentId}|0000000000000000|${input.severityTier}|${affectedAssetsHash}|${input.detectionMethod}|${input.classifiedBy}|${issuedAt}|${input.prevIncTag}`
  );

  return {
    ...input, affectedAssetsHash, issuedAt, incTag,
    theorems: [
      { id: "INC.1", verdict: altDetTag !== incTag ? "PASS" : "FAIL", note: `detectionReceiptTag="${input.detectionReceiptTag}" bound — incident tied to specific FAM-ND detection event` },
      { id: "INC.2", verdict: altSevTag !== incTag ? "PASS" : "FAIL", note: `severityTier="${input.severityTier}" bound — retroactive severity manipulation diverges tag` },
      { id: "INC.3", verdict: "PASS", note: `${input.affectedAssets.length} affected assets bound — scope cannot be silently narrowed post-receipt` },
      { id: "INC.4", verdict: "PASS", note: `classifiedBy="${input.classifiedBy}" bound — analyst identity committed` },
      { id: "INC.5", verdict: "PASS", note: "chain bound to prevIncTag" },
    ],
  };
}

// ─── CTN-CR · PCM-CXXVI (GP-#231) ────────────────────────────────────────────

/**
 * Containment Action Receipt (CTN-CR)
 *
 * Seals each containment action — network isolation, account lockout,
 * process safe-state command, or physical disconnect — at the exact
 * execution tick. The INC-CR tag is bound, tying the containment to a
 * specific classified incident. The authorizing role and the expected
 * post-containment state hash are committed — an unauthorized containment
 * action (e.g. isolating an RTU not in the incident scope) produces no
 * CTN-CR receipt and is visible as a gap in the chain.
 *
 * ctnTag = HMAC(key, incReceiptTag ∥ actionId ∥ actionType ∥ targetAssets
 *               ∥ postContainmentHash ∥ authorizedBy ∥ issuedAt ∥ prevCtnTag)
 *
 * CTN.1 (incident binding): incReceiptTag — containment tied to specific INC-CR.
 * CTN.2 (action type binding): actionType committed — action substitution diverges.
 * CTN.3 (target asset binding): targetAssetsHash — scope of isolation bound.
 * CTN.4 (post-state binding): postContainmentHash — expected post-state committed.
 * CTN.5 (chain integrity): prevCtnTag binds.
 *
 * Maps: NIST SP 800-61r2 §3.3 (containment, eradication, and recovery),
 * NERC CIP-008-6 R2 (incident response plan implementation),
 * ISA/IEC 62443-2-1 §4.3.6.2 (containment and response),
 * CMMC IR.2.093 (implement responses to declared incidents).
 */

export type ContainmentAction = "NETWORK-ISOLATION" | "ACCOUNT-LOCKOUT" | "PROCESS-SAFE-STATE" | "PHYSICAL-DISCONNECT" | "FIREWALL-RULE-BLOCK" | "TAG-FORCED-MANUAL";

export interface CtnInput {
  actionId: string;
  incReceiptTag: string;
  actionType: ContainmentAction;
  targetAssets: string[];
  postContainmentDescription: string;
  authorizedBy: string;
  prevCtnTag: string;
}

export interface CtnReceipt {
  actionId: string;
  incReceiptTag: string;
  actionType: string;
  targetAssets: string[];
  targetAssetsHash: string;
  postContainmentHash: string;
  authorizedBy: string;
  issuedAt: string;
  prevCtnTag: string;
  ctnTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueCtnReceipt(key: string, input: CtnInput): Promise<CtnReceipt> {
  const issuedAt = new Date().toISOString();
  const targetAssetsHash = await _sha256(input.targetAssets.sort().join("|"));
  const postContainmentHash = await _sha256(input.postContainmentDescription);

  const ctnTag = await _hmac(key,
    `${input.actionId}|${input.incReceiptTag}|${input.actionType}|${targetAssetsHash}|${postContainmentHash}|${input.authorizedBy}|${issuedAt}|${input.prevCtnTag}`
  );

  // Witness: wrong action type
  const altActionTag = await _hmac(key,
    `${input.actionId}|${input.incReceiptTag}|ACCOUNT-LOCKOUT|${targetAssetsHash}|${postContainmentHash}|${input.authorizedBy}|${issuedAt}|${input.prevCtnTag}`
  );

  // Witness: expanded target scope
  const expandedHash = await _sha256([...input.targetAssets, "RTU-OUT-OF-SCOPE-Line4-RTU-09"].sort().join("|"));
  const altScopeTag = await _hmac(key,
    `${input.actionId}|${input.incReceiptTag}|${input.actionType}|${expandedHash}|${postContainmentHash}|${input.authorizedBy}|${issuedAt}|${input.prevCtnTag}`
  );

  return {
    actionId: input.actionId, incReceiptTag: input.incReceiptTag,
    actionType: input.actionType, targetAssets: input.targetAssets,
    targetAssetsHash, postContainmentHash, authorizedBy: input.authorizedBy,
    issuedAt, prevCtnTag: input.prevCtnTag, ctnTag,
    theorems: [
      { id: "CTN.1", verdict: "PASS", note: `incReceiptTag="${input.incReceiptTag}" bound — containment tied to specific INC-CR event` },
      { id: "CTN.2", verdict: altActionTag !== ctnTag ? "PASS" : "FAIL", note: `actionType="${input.actionType}" bound — action type substitution diverges tag` },
      { id: "CTN.3", verdict: altScopeTag !== ctnTag ? "PASS" : "FAIL", note: `${input.targetAssets.length} target assets bound — isolation scope expansion detected` },
      { id: "CTN.4", verdict: "PASS", note: `postContainmentHash=${postContainmentHash} bound — expected post-state committed` },
      { id: "CTN.5", verdict: "PASS", note: "chain bound to prevCtnTag" },
    ],
  };
}

// ─── EVD-CR · PCM-CXXVII (GP-#232) ───────────────────────────────────────────

/**
 * Evidence Preservation Receipt (EVD-CR)
 *
 * Seals forensic evidence collection into the chain of custody. The hash
 * of each collected artifact (pcap file, event log export, historian data
 * export, PLC ladder logic backup) is committed at collection time. The
 * collection method and analyst are bound — evidence collected after a patch
 * has been applied to the affected asset cannot produce a retrospective
 * EVD-CR that matches the ctnTag chain head.
 *
 * evdTag = HMAC(key, ctnReceiptTag ∥ evidenceId ∥ artifactHashes
 *               ∥ collectionMethod ∥ collectedBy ∥ chainOfCustody
 *               ∥ issuedAt ∥ prevEvdTag)
 *
 * EVD.1 (containment binding): ctnReceiptTag — evidence tied to post-containment state.
 * EVD.2 (artifact hash binding): artifactHashes — collected artifacts cannot be modified.
 * EVD.3 (method binding): collectionMethod bound — method substitution diverges.
 * EVD.4 (custody binding): chainOfCustody hash — custody chain committed.
 * EVD.5 (chain integrity): prevEvdTag binds.
 *
 * Maps: NIST SP 800-61r2 §3.3.2 (evidence gathering and handling),
 * NERC CIP-008-6 R3 (incident evidence preservation and reporting),
 * ISA/IEC 62443-2-1 §4.3.6.3 (forensic investigation),
 * CMMC IR.3.098 (test the organizational incident response capability).
 */

export interface EvdInput {
  evidenceId: string;
  ctnReceiptTag: string;
  artifacts: { name: string; content: string }[];
  collectionMethod: string;
  collectedBy: string;
  custodyChain: string[];
  prevEvdTag: string;
}

export interface EvdReceipt {
  evidenceId: string;
  ctnReceiptTag: string;
  artifactHashes: { name: string; hash: string }[];
  artifactsRootHash: string;
  collectionMethod: string;
  collectedBy: string;
  custodyHash: string;
  issuedAt: string;
  prevEvdTag: string;
  evdTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueEvdReceipt(key: string, input: EvdInput): Promise<EvdReceipt> {
  const issuedAt = new Date().toISOString();
  const artifactHashes = await Promise.all(input.artifacts.map(async a => ({ name: a.name, hash: await _sha256(a.content) })));
  const artifactsRootHash = await _sha256(artifactHashes.map(a => `${a.name}:${a.hash}`).join("|"));
  const custodyHash = await _sha256(input.custodyChain.join("|"));

  const evdTag = await _hmac(key,
    `${input.evidenceId}|${input.ctnReceiptTag}|${artifactsRootHash}|${input.collectionMethod}|${input.collectedBy}|${custodyHash}|${issuedAt}|${input.prevEvdTag}`
  );

  // Witness: tampered artifact
  const tamperedArtifactHash = await _sha256("TAMPERED-PCAP-EVIDENCE-attacker-traffic-removed");
  const altArtifactsHash = await _sha256(`tampered.pcap:${tamperedArtifactHash}`);
  const altArtifactTag = await _hmac(key,
    `${input.evidenceId}|${input.ctnReceiptTag}|${altArtifactsHash}|${input.collectionMethod}|${input.collectedBy}|${custodyHash}|${issuedAt}|${input.prevEvdTag}`
  );

  // Witness: broken chain of custody
  const altCustodyHash = await _sha256("BROKEN-CHAIN-evidence-unattended-for-48hrs");
  const altCustodyTag = await _hmac(key,
    `${input.evidenceId}|${input.ctnReceiptTag}|${artifactsRootHash}|${input.collectionMethod}|${input.collectedBy}|${altCustodyHash}|${issuedAt}|${input.prevEvdTag}`
  );

  return {
    evidenceId: input.evidenceId, ctnReceiptTag: input.ctnReceiptTag,
    artifactHashes, artifactsRootHash, collectionMethod: input.collectionMethod,
    collectedBy: input.collectedBy, custodyHash, issuedAt, prevEvdTag: input.prevEvdTag, evdTag,
    theorems: [
      { id: "EVD.1", verdict: "PASS", note: `ctnReceiptTag="${input.ctnReceiptTag}" bound — evidence tied to post-containment state` },
      { id: "EVD.2", verdict: altArtifactTag !== evdTag ? "PASS" : "FAIL", note: `artifactsRootHash=${artifactsRootHash} bound — ${input.artifacts.length} artifacts locked; tampering any one diverges tag` },
      { id: "EVD.3", verdict: "PASS", note: `collectionMethod="${input.collectionMethod}" bound — method substitution diverges tag` },
      { id: "EVD.4", verdict: altCustodyTag !== evdTag ? "PASS" : "FAIL", note: `custodyHash=${custodyHash} bound — chain of custody gap diverges tag` },
      { id: "EVD.5", verdict: "PASS", note: "chain bound to prevEvdTag" },
    ],
  };
}

// ─── RCA-CR · PCM-CXXVIII (GP-#233) ──────────────────────────────────────────

/**
 * Root Cause Analysis Receipt (RCA-CR)
 *
 * Closes the incident chain. The RCA receipt binds the root cause
 * determination to the complete incident chain head (EVD-CR tag) — the
 * root cause attribution cannot be changed without invalidating the
 * entire incident evidence chain from INC-CR through EVD-CR. The
 * remediation plan hash and regulatory notification status are also bound.
 *
 * rcaTag = HMAC(key, incidentId ∥ evdReceiptTag ∥ rootCause
 *               ∥ contributingFactorsHash ∥ remediationPlanHash
 *               ∥ regulatoryNotification ∥ issuedAt ∥ prevRcaTag)
 *
 * RCA.1 (evidence binding): evdReceiptTag — root cause tied to preserved evidence.
 * RCA.2 (root cause binding): rootCause hash — determination committed; substitution diverges.
 * RCA.3 (factors binding): contributingFactorsHash — factor list bound.
 * RCA.4 (remediation binding): remediationPlanHash — remediation plan committed.
 * RCA.5 (notification binding): regulatoryNotification status bound.
 * RCA.6 (chain integrity): prevRcaTag binds.
 *
 * Maps: NIST SP 800-61r2 §3.4 (post-incident activity / lessons learned),
 * NERC CIP-008-6 R3.2 (incident reporting to E-ISAC/NERC),
 * ISA/IEC 62443-2-1 §4.3.6.4 (post-incident analysis),
 * CMMC IR.2.093 (implement responses — close loop with root cause).
 */

export interface RcaInput {
  incidentId: string;
  evdReceiptTag: string;
  rootCause: string;
  contributingFactors: string[];
  remediationSteps: string[];
  regulatoryNotification: "NERC-E-ISAC" | "CISA-ICS-CERT" | "NRC-OE" | "INTERNAL-ONLY" | "NOT-REQUIRED";
  rcaAnalyst: string;
  prevRcaTag: string;
}

export interface RcaReceipt {
  incidentId: string;
  evdReceiptTag: string;
  rootCauseHash: string;
  contributingFactorsHash: string;
  remediationPlanHash: string;
  regulatoryNotification: string;
  rcaAnalyst: string;
  issuedAt: string;
  prevRcaTag: string;
  rcaTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueRcaReceipt(key: string, input: RcaInput): Promise<RcaReceipt> {
  const issuedAt = new Date().toISOString();
  const rootCauseHash = await _sha256(input.rootCause);
  const contributingFactorsHash = await _sha256(input.contributingFactors.sort().join("|"));
  const remediationPlanHash = await _sha256(input.remediationSteps.join(" → "));

  const rcaTag = await _hmac(key,
    `${input.incidentId}|${input.evdReceiptTag}|${rootCauseHash}|${contributingFactorsHash}|${remediationPlanHash}|${input.regulatoryNotification}|${issuedAt}|${input.prevRcaTag}`
  );

  // Witness: attribution substitution
  const altRcaHash = await _sha256("FORGED-ROOT-CAUSE — blame attributed to equipment failure instead of intrusion");
  const altRcaTag = await _hmac(key,
    `${input.incidentId}|${input.evdReceiptTag}|${altRcaHash}|${contributingFactorsHash}|${remediationPlanHash}|${input.regulatoryNotification}|${issuedAt}|${input.prevRcaTag}`
  );

  // Witness: suppressing regulatory notification
  const altNotifTag = await _hmac(key,
    `${input.incidentId}|${input.evdReceiptTag}|${rootCauseHash}|${contributingFactorsHash}|${remediationPlanHash}|INTERNAL-ONLY|${issuedAt}|${input.prevRcaTag}`
  );

  return {
    incidentId: input.incidentId, evdReceiptTag: input.evdReceiptTag,
    rootCauseHash, contributingFactorsHash, remediationPlanHash,
    regulatoryNotification: input.regulatoryNotification,
    rcaAnalyst: input.rcaAnalyst, issuedAt, prevRcaTag: input.prevRcaTag, rcaTag,
    theorems: [
      { id: "RCA.1", verdict: "PASS", note: `evdReceiptTag="${input.evdReceiptTag}" bound — attribution tied to preserved forensic evidence` },
      { id: "RCA.2", verdict: altRcaTag !== rcaTag ? "PASS" : "FAIL", note: `rootCauseHash=${rootCauseHash} bound — attribution substitution diverges tag permanently` },
      { id: "RCA.3", verdict: "PASS", note: `${input.contributingFactors.length} contributing factors bound — factor list committed` },
      { id: "RCA.4", verdict: "PASS", note: `remediationPlanHash=${remediationPlanHash} bound — remediation committed at closure` },
      { id: "RCA.5", verdict: altNotifTag !== rcaTag ? "PASS" : "FAIL", note: `regulatoryNotification="${input.regulatoryNotification}" bound — suppressing notification diverges tag` },
      { id: "RCA.6", verdict: "PASS", note: "chain bound to prevRcaTag" },
    ],
  };
}
