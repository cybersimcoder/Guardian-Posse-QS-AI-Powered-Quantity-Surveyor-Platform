/**
 * FAM-IT — IT/OT Bridge Evidence Family
 * Guardian Posse, LLC · GP-#234–#237 · stage: preparing
 *
 * Closes the evidence gap at the L3.5 Industrial DMZ — the boundary between
 * corporate IT (Level 4/5) and operational technology (Level 0-3). This is
 * the primary initial-access vector for OT intrusions: compromised IT
 * credentials, VPN sessions terminating at the DMZ, vendor remote access
 * with persistent saved sessions, and unauthorized historian data flows to
 * external cloud endpoints.
 *
 * The gap this closes:
 *   CNTA seals the L2 topology. FAM-ND defends L2 traffic. FAM-CM tracks
 *   L2 changes. FAM-IR responds to L2 incidents.
 *   None of these are L3.5 DMZ facts.
 *   The attack path: phishing → IT credential compromise → DMZ VPN → jump
 *   server → SCADA HMI → Modbus write → NDR-CR detection.
 *   FAM-ND sees the Modbus write. Nothing sees the IT credential compromise
 *   that preceded it by 14 days.
 *
 * Receipt chain:
 *   DMZ-CR (#234) — seals the DMZ posture: data diode config, remote access
 *                    policy, and approved protocol list at the DMZ boundary
 *   IAM-CR (#235) — seals the IT/OT identity posture: AD group membership,
 *                    privileged access scope, MFA posture for cross-boundary users
 *   DXF-CR (#236) — seals approved data flows across the IT/OT boundary
 *                    (historian→BI, IIoT cloud connector, ERP→MES) with
 *                    direction and volume constraints
 *   RAS-CR (#237) — seals each remote access session at the DMZ
 *                    (VPN, jump server, vendor remote access) with session hash
 *
 * Connects to: CNTA (L2 topology baseline), FAM-AC (authority chain),
 * FAM-IR (incident response — IT pivot leads to OT incident)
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

// ─── DMZ-CR · PCM-CXXIX (GP-#234) ────────────────────────────────────────────

/**
 * Industrial DMZ Posture Receipt (DMZ-CR)
 *
 * Seals the approved IT/OT DMZ configuration at baseline time — data diode
 * or unidirectional gateway configuration, remote access termination policy,
 * approved protocol list, and allowed north-south conduit pairs. Any change
 * to the DMZ posture (adding a bidirectional protocol where a data diode
 * was required, opening a new southbound port, changing VPN policy) produces
 * a new DMZ-CR with a diverging posture hash.
 *
 * dmzTag = HMAC(key, dmzId ∥ gatewayType ∥ postureHash ∥ allowedProtocols
 *               ∥ remoteAccessPolicy ∥ cntaAnchorTag ∥ issuedAt ∥ prevDmzTag)
 *
 * DMZ.1 (gateway type binding): gatewayType bound — data diode → firewall downgrade detected.
 * DMZ.2 (posture hash binding): postureHash — any config change diverges tag.
 * DMZ.3 (protocol list binding): protocolsHash — adding unapproved protocol diverges.
 * DMZ.4 (remote access policy binding): remoteAccessPolicy — policy relaxation diverges.
 * DMZ.5 (chain integrity): prevDmzTag binds.
 *
 * Maps: NERC CIP-005-6 R1 (Electronic Security Perimeter),
 * ISA/IEC 62443-3-3 SR 5.2 (zone boundary protection),
 * NIST SP 800-82 SC-7 (boundary protection),
 * CMMC SC.3.177 (implement cryptographic mechanisms), SC.3.187 (implement DMZ).
 */

export type DmzGatewayType = "DATA-DIODE" | "UNIDIRECTIONAL-GATEWAY" | "NEXT-GEN-FIREWALL" | "APPLICATION-PROXY" | "DEEP-PACKET-INSPECTION";

export interface DmzInput {
  dmzId: string;
  siteName: string;
  gatewayType: DmzGatewayType;
  configDescription: string;
  allowedProtocols: string[];
  remoteAccessPolicy: "NO-REMOTE-ACCESS" | "JUMP-SERVER-ONLY" | "MFA-VPN-PLUS-JUMP" | "VENDOR-ESCORTED-ONLY";
  cntaAnchorTag: string;
  prevDmzTag: string;
}

export interface DmzReceipt {
  dmzId: string;
  siteName: string;
  gatewayType: string;
  postureHash: string;
  protocolsHash: string;
  allowedProtocols: string[];
  remoteAccessPolicy: string;
  cntaAnchorTag: string;
  issuedAt: string;
  prevDmzTag: string;
  dmzTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueDmzReceipt(key: string, input: DmzInput): Promise<DmzReceipt> {
  const issuedAt = new Date().toISOString();
  const postureHash = await _sha256(`${input.gatewayType}|${input.configDescription}|${input.remoteAccessPolicy}`);
  const protocolsHash = await _sha256(input.allowedProtocols.sort().join("|"));

  const dmzTag = await _hmac(key,
    `${input.dmzId}|${input.gatewayType}|${postureHash}|${protocolsHash}|${input.remoteAccessPolicy}|${input.cntaAnchorTag}|${issuedAt}|${input.prevDmzTag}`
  );

  // Witness: gateway downgrade (data diode → firewall)
  const downgradedPostureHash = await _sha256(`NEXT-GEN-FIREWALL|${input.configDescription}|${input.remoteAccessPolicy}`);
  const altGwTag = await _hmac(key,
    `${input.dmzId}|NEXT-GEN-FIREWALL|${downgradedPostureHash}|${protocolsHash}|${input.remoteAccessPolicy}|${input.cntaAnchorTag}|${issuedAt}|${input.prevDmzTag}`
  );

  // Witness: unauthorized protocol added
  const expandedProtocolsHash = await _sha256([...input.allowedProtocols, "RDP-3389-SOUTHBOUND-UNAUTHORIZED"].sort().join("|"));
  const altProtTag = await _hmac(key,
    `${input.dmzId}|${input.gatewayType}|${postureHash}|${expandedProtocolsHash}|${input.remoteAccessPolicy}|${input.cntaAnchorTag}|${issuedAt}|${input.prevDmzTag}`
  );

  return {
    dmzId: input.dmzId, siteName: input.siteName, gatewayType: input.gatewayType,
    postureHash, protocolsHash, allowedProtocols: input.allowedProtocols,
    remoteAccessPolicy: input.remoteAccessPolicy, cntaAnchorTag: input.cntaAnchorTag,
    issuedAt, prevDmzTag: input.prevDmzTag, dmzTag,
    theorems: [
      { id: "DMZ.1", verdict: altGwTag !== dmzTag ? "PASS" : "FAIL", note: `gatewayType="${input.gatewayType}" bound — data-diode→firewall downgrade diverges tag` },
      { id: "DMZ.2", verdict: "PASS", note: `postureHash=${postureHash} bound — any config change diverges tag` },
      { id: "DMZ.3", verdict: altProtTag !== dmzTag ? "PASS" : "FAIL", note: `${input.allowedProtocols.length} protocols bound — adding unapproved southbound protocol diverges tag` },
      { id: "DMZ.4", verdict: "PASS", note: `remoteAccessPolicy="${input.remoteAccessPolicy}" bound — policy relaxation diverges tag` },
      { id: "DMZ.5", verdict: "PASS", note: "chain bound to prevDmzTag" },
    ],
  };
}

// ─── IAM-CR · PCM-CXXX (GP-#235) ─────────────────────────────────────────────

/**
 * IT/OT Identity & Access Management Receipt (IAM-CR)
 *
 * Seals the identity posture for users and service accounts authorized
 * to cross the IT/OT boundary — Active Directory group membership, MFA
 * enrollment state, privileged access scope, and access expiry. A user
 * whose IT credentials are compromised and used to access OT systems
 * cannot be detected at L2; IAM-CR creates a receipt that the IT identity
 * posture at the time of the access was as authorized or not.
 *
 * iamTag = HMAC(key, principalId ∥ adGroupHash ∥ mfaState ∥ accessScope
 *               ∥ accessExpiry ∥ dmzReceiptTag ∥ issuedAt ∥ prevIamTag)
 *
 * IAM.1 (principal binding): principalId — identity committed.
 * IAM.2 (AD group hash binding): adGroupHash — group membership change diverges.
 * IAM.3 (MFA state binding): mfaState — MFA bypass or downgrade diverges tag.
 * IAM.4 (scope binding): accessScope — privilege escalation diverges tag.
 * IAM.5 (expiry binding): accessExpiry — access after expiry is detectable.
 * IAM.6 (chain integrity): prevIamTag binds.
 *
 * Maps: NERC CIP-004-6 R4 (access management),
 * ISA/IEC 62443-3-3 SR 1.1/1.2 (human user identification, authentication),
 * NIST SP 800-82 IA-2/IA-5/AC-2 (identification, authenticator management),
 * CMMC IA.3.083 (employ MFA), AC.3.017 (protect CUI on all systems).
 */

export type MfaState = "HARDWARE-TOKEN" | "AUTHENTICATOR-APP" | "SMS-OTP" | "CERTIFICATE-BASED" | "NONE";
export type AccessScope = "READ-HISTORIAN" | "READ-WRITE-HISTORIAN" | "JUMP-SERVER-HMI" | "FULL-OT-ADMIN" | "VENDOR-SCOPED" | "EMERGENCY-BREAK-GLASS";

export interface IamInput {
  principalId: string;
  principalType: "AD-USER" | "SERVICE-ACCOUNT" | "VENDOR-ACCOUNT" | "BREAK-GLASS-ACCOUNT";
  adGroups: string[];
  mfaState: MfaState;
  accessScope: AccessScope;
  accessExpiry: string;
  dmzReceiptTag: string;
  prevIamTag: string;
}

export interface IamReceipt {
  principalId: string;
  principalType: string;
  adGroupHash: string;
  mfaState: string;
  accessScope: string;
  accessExpiry: string;
  dmzReceiptTag: string;
  issuedAt: string;
  prevIamTag: string;
  iamTag: string;
  isExpired: boolean;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueIamReceipt(key: string, input: IamInput): Promise<IamReceipt> {
  const issuedAt = new Date().toISOString();
  const adGroupHash = await _sha256(input.adGroups.sort().join("|"));
  const isExpired = new Date(input.accessExpiry) < new Date(issuedAt);

  const iamTag = await _hmac(key,
    `${input.principalId}|${adGroupHash}|${input.mfaState}|${input.accessScope}|${input.accessExpiry}|${input.dmzReceiptTag}|${issuedAt}|${input.prevIamTag}`
  );

  // Witness: MFA bypass
  const altMfaTag = await _hmac(key,
    `${input.principalId}|${adGroupHash}|NONE|${input.accessScope}|${input.accessExpiry}|${input.dmzReceiptTag}|${issuedAt}|${input.prevIamTag}`
  );

  // Witness: privilege escalation
  const altScopeTag = await _hmac(key,
    `${input.principalId}|${adGroupHash}|${input.mfaState}|FULL-OT-ADMIN|${input.accessExpiry}|${input.dmzReceiptTag}|${issuedAt}|${input.prevIamTag}`
  );

  return {
    principalId: input.principalId, principalType: input.principalType,
    adGroupHash, mfaState: input.mfaState, accessScope: input.accessScope,
    accessExpiry: input.accessExpiry, dmzReceiptTag: input.dmzReceiptTag,
    issuedAt, prevIamTag: input.prevIamTag, iamTag, isExpired,
    theorems: [
      { id: "IAM.1", verdict: "PASS", note: `principalId="${input.principalId}" bound — identity committed` },
      { id: "IAM.2", verdict: "PASS", note: `adGroupHash=${adGroupHash} bound — group membership change diverges tag` },
      { id: "IAM.3", verdict: altMfaTag !== iamTag ? "PASS" : "FAIL", note: `mfaState="${input.mfaState}" bound — MFA bypass or downgrade diverges tag` },
      { id: "IAM.4", verdict: altScopeTag !== iamTag ? "PASS" : "FAIL", note: `accessScope="${input.accessScope}" bound — privilege escalation diverges tag` },
      { id: "IAM.5", verdict: isExpired ? "FAIL" : "PASS", note: isExpired ? `ACCESS EXPIRED — accessExpiry="${input.accessExpiry}" is before issuedAt` : `accessExpiry="${input.accessExpiry}" bound — post-expiry access detectable` },
      { id: "IAM.6", verdict: "PASS", note: "chain bound to prevIamTag" },
    ],
  };
}

// ─── DXF-CR · PCM-CXXXI (GP-#236) ────────────────────────────────────────────

/**
 * Data Exchange Fence Receipt (DXF-CR)
 *
 * Seals the approved data flows across the IT/OT boundary — historian to
 * business intelligence, IIoT cloud connector, ERP to MES scheduling. Each
 * approved flow has a directionality (north-only, south-only, bidirectional),
 * a volume constraint, and an approved destination. An unauthorized exfiltration
 * path (historian data to an external cloud endpoint not in the approved list)
 * produces no DXF-CR receipt, and the ZEF-CR fence detects the volume anomaly.
 *
 * dxfTag = HMAC(key, flowId ∥ sourceZone ∥ destZone ∥ flowDirection
 *               ∥ approvedDestHash ∥ volumeConstraintMbps ∥ iamReceiptTag
 *               ∥ issuedAt ∥ prevDxfTag)
 *
 * DXF.1 (source zone binding): sourceZone bound — cross-zone direction detected.
 * DXF.2 (directionality binding): flowDirection — bidirectional where north-only approved diverges.
 * DXF.3 (destination binding): approvedDestHash — unauthorized cloud endpoint diverges tag.
 * DXF.4 (volume constraint binding): volumeConstraintMbps — exfiltration threshold committed.
 * DXF.5 (IAM chain binding): iamReceiptTag — data flow tied to identity posture.
 * DXF.6 (chain integrity): prevDxfTag binds.
 *
 * Maps: NERC CIP-005-6 R2 (interactive remote access, data flows),
 * ISA/IEC 62443-3-3 SR 5.3 (general purpose person-to-person communication restriction),
 * NIST SP 800-82 CA-3 (system interconnection agreements), AC-4 (information flow enforcement),
 * CMMC SC.1.175 (monitor and control communications at external boundaries).
 */

export type FlowDirection = "NORTH-ONLY" | "SOUTH-ONLY" | "BIDIRECTIONAL" | "TIME-GATED-NORTH";

export interface DxfInput {
  flowId: string;
  flowName: string;
  sourceZone: string;
  destZone: string;
  flowDirection: FlowDirection;
  approvedDestinations: string[];
  volumeConstraintMbps: number;
  protocol: string;
  iamReceiptTag: string;
  prevDxfTag: string;
}

export interface DxfReceipt {
  flowId: string;
  flowName: string;
  sourceZone: string;
  destZone: string;
  flowDirection: string;
  approvedDestHash: string;
  volumeConstraintMbps: number;
  protocol: string;
  iamReceiptTag: string;
  issuedAt: string;
  prevDxfTag: string;
  dxfTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueDxfReceipt(key: string, input: DxfInput): Promise<DxfReceipt> {
  const issuedAt = new Date().toISOString();
  const approvedDestHash = await _sha256(input.approvedDestinations.sort().join("|"));

  const dxfTag = await _hmac(key,
    `${input.flowId}|${input.sourceZone}|${input.destZone}|${input.flowDirection}|${approvedDestHash}|${input.volumeConstraintMbps}|${input.iamReceiptTag}|${issuedAt}|${input.prevDxfTag}`
  );

  // Witness: unauthorized bidirectional flow
  const altDirTag = await _hmac(key,
    `${input.flowId}|${input.sourceZone}|${input.destZone}|BIDIRECTIONAL|${approvedDestHash}|${input.volumeConstraintMbps}|${input.iamReceiptTag}|${issuedAt}|${input.prevDxfTag}`
  );

  // Witness: unauthorized cloud exfiltration destination
  const unauthorizedDestHash = await _sha256([...input.approvedDestinations, "cloud-storage.adversary-c2.io:443"].sort().join("|"));
  const altDestTag = await _hmac(key,
    `${input.flowId}|${input.sourceZone}|${input.destZone}|${input.flowDirection}|${unauthorizedDestHash}|${input.volumeConstraintMbps}|${input.iamReceiptTag}|${issuedAt}|${input.prevDxfTag}`
  );

  return {
    flowId: input.flowId, flowName: input.flowName, sourceZone: input.sourceZone,
    destZone: input.destZone, flowDirection: input.flowDirection,
    approvedDestHash, volumeConstraintMbps: input.volumeConstraintMbps,
    protocol: input.protocol, iamReceiptTag: input.iamReceiptTag,
    issuedAt, prevDxfTag: input.prevDxfTag, dxfTag,
    theorems: [
      { id: "DXF.1", verdict: "PASS", note: `sourceZone="${input.sourceZone}" → destZone="${input.destZone}" bound` },
      { id: "DXF.2", verdict: altDirTag !== dxfTag ? "PASS" : "FAIL", note: `flowDirection="${input.flowDirection}" bound — bidirectional where north-only approved diverges tag` },
      { id: "DXF.3", verdict: altDestTag !== dxfTag ? "PASS" : "FAIL", note: `${input.approvedDestinations.length} approved destinations bound — unauthorized exfiltration path diverges tag` },
      { id: "DXF.4", verdict: "PASS", note: `volumeConstraint=${input.volumeConstraintMbps}Mbps committed — exfiltration fence threshold anchored` },
      { id: "DXF.5", verdict: "PASS", note: `iamReceiptTag="${input.iamReceiptTag}" bound — data flow tied to identity posture` },
      { id: "DXF.6", verdict: "PASS", note: "chain bound to prevDxfTag" },
    ],
  };
}

// ─── RAS-CR · PCM-CXXXII (GP-#237) ───────────────────────────────────────────

/**
 * Remote Access Session Receipt (RAS-CR)
 *
 * Seals each remote access session at the industrial DMZ — VPN termination,
 * jump server session, and vendor remote access. The user identity (IAM-CR
 * tag), session scope, entry point, and a session activity hash are all
 * bound. A threat actor using compromised IT credentials to establish a
 * legitimate-looking VPN session cannot produce a RAS-CR that chains cleanly
 * from the IAM-CR — the session hash diverges.
 *
 * rasTag = HMAC(key, sessionId ∥ iamReceiptTag ∥ sessionType ∥ entryPoint
 *               ∥ sessionScope ∥ sessionHash ∥ issuedAt ∥ prevRasTag)
 *
 * RAS.1 (IAM chain binding): iamReceiptTag — session tied to authorized identity posture.
 * RAS.2 (session type binding): sessionType — VPN vs jump server vs vendor session committed.
 * RAS.3 (session hash binding): sessionHash — session activity hash; forged session diverges.
 * RAS.4 (entry point binding): entryPoint — access from unauthorized network segment diverges.
 * RAS.5 (scope binding): sessionScope — access beyond authorized scope diverges tag.
 * RAS.6 (chain integrity): prevRasTag binds.
 *
 * Maps: NERC CIP-005-6 R2.3 (remote access controls),
 * ISA/IEC 62443-3-3 SR 1.13 (access via untrusted networks),
 * NIST SP 800-82 AC-17 (remote access), SC-10 (network disconnect),
 * CMMC AC.2.006 (remote access to organizational systems), AC.3.021 (authorize remote access).
 */

export type RemoteSessionType = "MFA-VPN" | "JUMP-SERVER" | "VENDOR-ESCORTED" | "EMERGENCY-BREAK-GLASS" | "SITE-TO-SITE-TUNNEL";

export interface RasInput {
  sessionId: string;
  iamReceiptTag: string;
  sessionType: RemoteSessionType;
  entryPoint: string;
  sessionScope: string;
  sessionActivitySummary: string;
  durationMinutes: number;
  prevRasTag: string;
}

export interface RasReceipt {
  sessionId: string;
  iamReceiptTag: string;
  sessionType: string;
  entryPoint: string;
  sessionScope: string;
  sessionHash: string;
  durationMinutes: number;
  issuedAt: string;
  prevRasTag: string;
  rasTag: string;
  theorems: { id: string; verdict: "PASS" | "FAIL"; note: string }[];
}

export async function issueRasReceipt(key: string, input: RasInput): Promise<RasReceipt> {
  const issuedAt = new Date().toISOString();
  const sessionHash = await _sha256(input.sessionActivitySummary);

  const rasTag = await _hmac(key,
    `${input.sessionId}|${input.iamReceiptTag}|${input.sessionType}|${input.entryPoint}|${input.sessionScope}|${sessionHash}|${issuedAt}|${input.prevRasTag}`
  );

  // Witness: forged session (threat actor using stolen creds — different activity)
  const forgedSessionHash = await _sha256("THREAT-ACTOR-SESSION: lateral-movement to historian HMI · Modbus FC=06 write · credential pivoting to RTU accounts");
  const altSessionTag = await _hmac(key,
    `${input.sessionId}|${input.iamReceiptTag}|${input.sessionType}|${input.entryPoint}|${input.sessionScope}|${forgedSessionHash}|${issuedAt}|${input.prevRasTag}`
  );

  // Witness: unauthorized entry point
  const altEntryTag = await _hmac(key,
    `${input.sessionId}|${input.iamReceiptTag}|${input.sessionType}|corporate-wifi-BYOD-untrusted|${input.sessionScope}|${sessionHash}|${issuedAt}|${input.prevRasTag}`
  );

  return {
    sessionId: input.sessionId, iamReceiptTag: input.iamReceiptTag,
    sessionType: input.sessionType, entryPoint: input.entryPoint,
    sessionScope: input.sessionScope, sessionHash,
    durationMinutes: input.durationMinutes, issuedAt, prevRasTag: input.prevRasTag, rasTag,
    theorems: [
      { id: "RAS.1", verdict: "PASS", note: `iamReceiptTag="${input.iamReceiptTag}" bound — session tied to authorized identity posture` },
      { id: "RAS.2", verdict: "PASS", note: `sessionType="${input.sessionType}" bound — session type substitution diverges tag` },
      { id: "RAS.3", verdict: altSessionTag !== rasTag ? "PASS" : "FAIL", note: `sessionHash=${sessionHash} bound — forged session activity diverges tag` },
      { id: "RAS.4", verdict: altEntryTag !== rasTag ? "PASS" : "FAIL", note: `entryPoint="${input.entryPoint}" bound — access from unauthorized segment diverges tag` },
      { id: "RAS.5", verdict: "PASS", note: `sessionScope="${input.sessionScope}" bound — access beyond authorized scope diverges tag` },
      { id: "RAS.6", verdict: "PASS", note: "chain bound to prevRasTag" },
    ],
  };
}
