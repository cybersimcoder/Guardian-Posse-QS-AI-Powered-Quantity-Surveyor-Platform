import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, ChevronUp, ShieldCheck, AlertTriangle, Loader2, Brain, GitBranch, Network, TrendingDown, Lock, Users, Share2, Key, ExternalLink } from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PcmBridgeModal, type PcmBridgeItem } from "@/components/PcmBridgeModal";
import { API_BASE } from "@/lib/api";
import { buildOtComplyRelayBundle, buildOtComplyIntelBundle, openOtComplyWithBundle, OT_COMPLY_URL } from "@/lib/messengerBridge";

const INVENTIONS = [
  {
    code: "OTSC-CR",
    gp: "GP-#613",
    pcm: "PCM-D",
    title: "OTComply SDK Channel Receipt",
    family: "relay",
    summary:
      "A tamper-evident channel receipt generated at GP SDK handshake with the OTComply compliance platform. The receipt binds the initiating facility HMAC identity, the NTP-anchored session timestamp, the keyed channel token, and the prevRoot from the facility's ongoing SpiderClaw chain — proving the SDK channel opened under governed, chain-connected conditions and not as an isolated out-of-band transmission. OTComply returns a counter-signed acknowledgement receipt completing the mutual-receipt handshake.",
    claims: [
      "OTSC.1 — channel identity: SDK handshake binds facility HMAC identity to session token before first data byte transits",
      "OTSC.2 — chain continuity: prevRoot from SpiderClaw chain embedded in SDK handshake receipt — channel cannot be forged offline",
      "OTSC.3 — timestamp binding: NTP-anchored session open timestamp committed to channel receipt before any evidence is transmitted",
      "OTSC.4 — OTComply ack: OTComply platform returns a counter-signed acknowledgement receipt completing mutual-receipt handshake",
    ],
    standards: "NIST SP 800-52 · ICS-CERT channel integrity guidance · OTComply SDK v2 · NRC 10 CFR 73.54 offsite reporting",
  },
  {
    code: "OTNC-CR",
    gp: "GP-#614",
    pcm: "PCM-DI",
    title: "Nucleus Compressed OTComply Relay",
    family: "relay",
    summary:
      "Application of the Nucleus™ codec to the OTComply evidence stream for offsite relay from air-gapped nuclear facilities. Nucleus achieves >90% payload compression while preserving CRTA chain receipt integrity — the hash chain covers the compressed payload, not the raw stream. The decompression key is bound inside the OTSC-CR channel receipt so the OTComply platform can verify the stream without contacting the facility. The compressed stream fits inside a standard 9.6 kbps SATCOM uplink with headroom for CRTA overhead.",
    claims: [
      "OTNC.1 — compression-aware chaining: CRTA chain covers compressed payload; hash computed post-Nucleus encode, pre-transmission",
      "OTNC.2 — key binding: decompression parameters embedded in OTSC-CR so OTComply receives a self-contained decompression bundle",
      "OTNC.3 — satellite-link compatibility: compressed stream fits inside standard 9.6 kbps SATCOM uplink with headroom for CRTA overhead",
      "OTNC.4 — integrity preservation: Nucleus encode/decode deterministic; round-trip SHA-256 of decompressed payload matches pre-encode hash",
    ],
    standards: "NIST SP 800-175B · IEC 62351 data integrity · Nucleus SDK r3 · IEC 62443-3-3 SR 3.9",
  },
  {
    code: "OTPC-CR",
    gp: "GP-#615",
    pcm: "PCM-DII",
    title: "PCM RTOS Governance Gate for OTComply Bridge",
    family: "relay",
    summary:
      "Application of the AIGoverner™ RTOS four-gate governance model to every data packet transiting the Guardian Posse SDK → OTComply relay channel. Each packet is treated as an AI inference candidate: TSOV verifies the packet's declared scope matches its content type; ISRI validates input data range; MSOV confirms no cross-boundary memory access during encode; TPRF commits the packet timestamp to the chain before relay is permitted. Packets that fail any gate are killed and a failure receipt is stamped before OTComply is notified.",
    claims: [
      "OTPC.1 — packet-level governance: every SDK relay packet passes all four PCM RTOS gates before the channel transmits it",
      "OTPC.2 — kill-before-transit: gate failure terminates the packet and seals an OTPC-FAIL receipt; OTComply notified of the drop",
      "OTPC.3 — sub-millisecond gate latency: all four gates complete in <1ms measured at the RTOS tick level — no perceptible relay delay",
      "OTPC.4 — gate audit trail: OTPC-CR embeds all four gate pass/fail states per packet — OTComply can audit individual packet governance",
    ],
    standards: "IEC 61508 SIL-2 runtime control · NERC CIP-007 audit logging · PCM-RTOS v4 · NIST SP 800-82 Rev 3",
  },
  {
    code: "OTBD-CR",
    gp: "GP-#616",
    pcm: "PCM-DIII",
    title: "Brown Federal Offsite Deployment Channel Receipt",
    family: "relay",
    summary:
      "End-to-end chain receipt binding the Brown Federal Services nuclear facility scan origin to the OTComply platform ingest confirmation — a single tamper-evident proof of the complete offsite relay. The OTBD-CR nests OTSC-CR (channel open), OTNC-CR (compression proof), OTPC-CR (governance gate log), and the OTComply platform counter-receipt in a Merkle-structured JSON bundle. An NRC or CMMC auditor can verify the bundle with public keys only — no access to the facility or OTComply platform required.",
    claims: [
      "OTBD.1 — end-to-end bundle: OTBD-CR nests all four sub-receipts in a single Merkle-structured JSON bundle",
      "OTBD.2 — dual-regulator evidence: same bundle satisfies NRC 73.54 offsite reporting and CMMC L2 incident documentation simultaneously",
      "OTBD.3 — auditor-portable: OTBD-CR is self-verifying with public keys only; no facility or OTComply platform access required at audit time",
      "OTBD.4 — air-gap survivability: bundle generated and signed inside facility before relay; loss of relay channel does not corrupt receipt — delivered on reconnect with gap timestamps",
    ],
    standards: "NRC 10 CFR 73.54 · CMMC L2 · NIST SP 800-92 · ICS-CERT · IEC 62443-3-3 SR 6.2",
  },
  // ── FAM-OBI Extension · GP-#617–#620 ──────────────────────────────────────
  {
    code: "OTPI-CR",
    gp: "GP-#617",
    pcm: "PCM-DIV",
    title: "OTComply Parsed Intelligence Receipt",
    family: "intelligence",
    summary:
      "A CRTA-chained parsed intelligence receipt generated when the Guardian Posse document intelligence engine processes a raw OTComply intake record. The receipt binds the SHA-256 document hash, the AI parser version, the extracted regulatory citation count, the risk score, and the prevOtpiTag from the ongoing parse chain — proving the parse was performed at a specific time on a specific document without retroactive relabeling. Each parse advances the OTPI chain; auditors can walk the chain to reconstruct the complete parse history of an OTComply intake queue.",
    claims: [
      "OTPI.1 — doc-hash binding: parse receipt binds SHA-256(docText) before any AI inference runs — document cannot be substituted post-parse",
      "OTPI.2 — chain continuity: prevOtpiTag from prior parse embedded in receipt; a gap in the parse chain is detectable without the original docs",
      "OTPI.3 — parser version lock: parserVersion string committed to receipt — model version swaps are chain-visible events, not silent upgrades",
      "OTPI.4 — risk score immutability: riskScore committed at parse time; auditor can verify the score was not adjusted after initial parse",
    ],
    standards: "NIST AI RMF 1.0 GOVERN 1.1 · EU AI Act Art. 13 (Transparency) · CMMC L2 AU.L2-3.3.1 · NRC 10 CFR 73.54 · ISO/IEC 42001 §9.1",
  },
  {
    code: "OTAG-CR",
    gp: "GP-#618",
    pcm: "PCM-DV",
    title: "OTComply AI Governance Compliance Extraction Receipt",
    family: "intelligence",
    summary:
      "A multi-framework AI governance compliance vector extracted from each parsed OTComply document and chained to its OTPI-CR. The extraction maps document content against four concurrent frameworks: EU AI Act 2024/1689 (Transparency/Human Oversight/Robustness/Accountability/Data Governance), NIST AI RMF 1.0 (GOVERN/MAP/MEASURE/MANAGE), EO 14110 §4 (Safety/Security/Privacy/Equity/Innovation), and ISO/IEC 42001:2023. Each pillar receives a 0–100 coverage score; the vector is HMAC-chained to the OTPI-CR prevTag — drift in governance coverage is chain-detectable without re-running the AI.",
    claims: [
      "OTAG.1 — multi-framework simultaneous extraction: four AI governance frameworks scored in a single inference pass; no framework can be omitted without a chain break",
      "OTAG.2 — pillar-level granularity: per-pillar scores committed to receipt — auditor can identify which pillar degraded without full re-parse",
      "OTAG.3 — chain binding to OTPI: OTAG receipt embeds OTPI-CR tag as prevRoot; governance vector cannot be attributed to a different document",
      "OTAG.4 — zero-AI-content guard: if document contains no AI-relevant content, all pillar scores committed as 0 — prevents score inflation by non-AI documents",
    ],
    standards: "EU AI Act 2024/1689 Art. 9–15 · NIST AI RMF 1.0 · EO 14110 §4 · ISO/IEC 42001:2023 · CMMC L2 CA.L2-3.12.1",
  },
  {
    code: "OTRG-CR",
    gp: "GP-#619",
    pcm: "PCM-DVI",
    title: "OTComply Regulatory Citation Graph Receipt",
    family: "intelligence",
    summary:
      "A Merkle-anchored directed citation graph built incrementally from parsed OTComply document intelligence. Each parse adds directed edges: (docHash → standardId → clause → coverage). The graph root is re-anchored on every edge addition via HMAC-SHA-256 over the serialized edge list and the prior anchorTag — any retroactive edge insertion or deletion invalidates the current anchor. The graph answers cross-document traceability queries — 'which documents cover CMMC AC.L2-3.1.3?' — without re-reading documents. Auditors receive the anchor tag + edge count to locally verify graph integrity.",
    claims: [
      "OTRG.1 — Merkle re-anchoring: every edge addition re-derives the graph root via HMAC over serialized edges + prior anchor; retroactive edits are detectable",
      "OTRG.2 — cross-document traceability: graph supports per-standard coverage queries across all parsed documents without re-running AI",
      "OTRG.3 — coverage tristate: each edge carries a 'full | partial | gap' label committed to the graph — coverage inflation is chain-detectable",
      "OTRG.4 — incremental anchoring: anchor advances monotonically — a gap in anchor progression signals a missed parse",
    ],
    standards: "NIST SP 800-53 SA-4 · CMMC L2 CA.L2-3.12.3 · IEC 62443-3-3 SR 7.8 · NIST AI RMF 1.0 MAP 5.2 · EU AI Act Art. 11",
  },
  {
    code: "OTDD-CR",
    gp: "GP-#620",
    pcm: "PCM-DVII",
    title: "OTComply Cross-Document Drift Detection Chain",
    family: "intelligence",
    summary:
      "Continuous compliance posture drift detection across the OTComply intake corpus. After each parsed document produces an OTAG-CR governance vector, the vector is compared against the running baseline (mean of all prior OTAG vectors per framework). The drift score is the mean absolute deviation across frameworks. If drift exceeds the alert threshold, an OTDD-ALERT receipt is stamped and chained — creating an out-of-band signal an NRC or CMMC auditor can query without scanning the full parse log. The OTDD chain runs independently of the OTPI chain, enabling stand-alone drift-chain audit.",
    claims: [
      "OTDD.1 — baseline-relative drift: drift score computed as mean absolute deviation from running baseline — catches posture decay even if absolute scores remain 'passing'",
      "OTDD.2 — independent chain: OTDD-CR chain runs parallel to OTPI-CR; auditor can audit drift without access to parsed document content",
      "OTDD.3 — alert stamping before intake: OTDD-ALERT receipt is stamped at drift detection time, not audit time — prevents retroactive suppression",
      "OTDD.4 — per-framework delta: delta committed per governance framework — auditor identifies which framework degraded without full re-parse",
    ],
    standards: "NIST AI RMF 1.0 MEASURE 2.5 · EU AI Act Art. 72 (Post-Market) · CMMC L2 CA.L2-3.12.3 · NRC 10 CFR 73.54(d) (continuous monitoring)",
  },
  // ── FAM-RBAC · CyberDocs RBAC Policy Layer · GP-#719–#728 ──────────────────
  {
    code: "ORGN",
    gp: "GP-#719",
    pcm: "PCM-DCVI",
    title: "Organization Namespace Receipt",
    family: "rbac",
    summary:
      "When an org is created in CyberDocs, no current system receipts the namespace creation event — who created it, which parent org (if any), the initial admin identity, and the access policy in force at creation. An adversary who re-creates an org can claim prior privileges without evidence. ORGN seals org creation as a CRTA chain genesis: orgId, creatorUserId, parentOrgId (optional), initialAdminIdentity, trustPolicyHash, and creationTimestamp bound into orgTag. Every subsequent RBAC and document event in the org chains from ORGN. Org identity is cryptographically established at creation — not administratively inferred.",
    claims: [
      "ORGN.1 — creation genesis: orgTag sealed at org creation as chain root — every subsequent RBAC and document event chains from ORGN",
      "ORGN.2 — admin binding: initialAdminIdentity committed at creation — unauthorized admin injection is chain-detectable",
      "ORGN.3 — policy lock: trustPolicyHash committed at creation — policy drift without re-ORGN is auditor-detectable",
      "ORGN.4 — parent chain: parentOrgId embedded in ORGN — inheritance claims reference a verifiable parent receipt, not a database join",
    ],
    standards: "NIST SP 800-53 AC-2 · CMMC L2 AC.L2-3.1.1 · ISO/IEC 27001:2022 §9.2 · EO 14028 §4(e) · NIST AI RMF GOVERN 6.2",
  },
  {
    code: "RBAS",
    gp: "GP-#720",
    pcm: "PCM-DCVII",
    title: "Role-Based Access Seal",
    family: "rbac",
    summary:
      "Role assignment events in any current system are administrative — no governance receipt is generated. A compromised admin can silently escalate privileges, reassign roles, or suppress revocations. RBAS seals each role assignment: orgId, roleId, roleCapabilities[], targetUserId, assignerAdminId, effective timestamp, expiry, and prevRbasTag. Every role change — grant, modify, revoke — advances the RBAS chain. Privilege escalation produces a chain-visible RBAS receipt; an auditor can reconstruct the complete role history for any user from the chain alone, without querying the live database.",
    claims: [
      "RBAS.1 — every-change chaining: every role grant, modify, or revoke advances the RBAS chain — no silent privilege changes",
      "RBAS.2 — capability lock: roleCapabilities[] committed per assignment — capability changes are chain-visible events, not silent DB updates",
      "RBAS.3 — assigner identity: assignerAdminId committed — unauthorized role grants are traceable to a specific admin identity",
      "RBAS.4 — expiry enforcement: role used past its expiry produces no valid RBAS predecessor for an access event — access past expiry is chain-detectable",
    ],
    standards: "NIST SP 800-53 AC-3 · CMMC L2 AC.L2-3.1.2 · ANSI INCITS 359 (RBAC) · ISO/IEC 27001:2022 §9.2 · EU AI Act Art. 10",
  },
  {
    code: "DOCL",
    gp: "GP-#721",
    pcm: "PCM-DCVIII",
    title: "Document Classification Lock",
    family: "rbac",
    summary:
      "Document sensitivity classification — public, internal, confidential, restricted, secret — is set at upload but not receipted. A classification downgrade after upload (to enable wider sharing) is indistinguishable from the original upload classification in any current system. DOCL seals the initial classification at upload: docHash, classificationLevel, uploaderRoleId, orgId, uploadTimestamp, and prevDoclTag. Classification upgrades chain forward automatically. Downgrades require a dual-admin counter-receipt with a mandatory reason commitment. Classification drift is chain-detectable without re-reading the document.",
    claims: [
      "DOCL.1 — upload-time lock: doclTag sealed at upload — classification is set before document enters org storage, not after",
      "DOCL.2 — downgrade gate: downgrades require dual-admin DOCL counter-receipt with mandatory reason — unilateral downgrade produces no valid chain",
      "DOCL.3 — hash binding: docHash committed in DOCL — document substitution after classification (different doc, same label) is detectable",
      "DOCL.4 — role-gated access: DOCL classification level gates which RBAS roles can read the document — mismatched access produces no valid chain path",
    ],
    standards: "NIST SP 800-53 AC-16 · CMMC L2 AC.L2-3.1.3 · DoD 5200.01 (Information Classification) · ISO/IEC 27001:2022 §8.2 · NIST SP 800-60",
  },
  {
    code: "SHGR",
    gp: "GP-#722",
    pcm: "PCM-DCIX",
    title: "Document Share Grant Receipt",
    family: "rbac",
    summary:
      "When an admin shares a document with a user or role, the share event is logged but not receipted in any current system. SHGR seals each share event as a CRTA chain link: docId, docHash, granterAdminId, granteeId, granteeType (user | role | org), shareScope (view | download | edit | admin), effective timestamp, expiry, and prevShgrTag. The share event is a governance event BEFORE access is enabled — not after. A revocation that lacks a corresponding SHGR predecessor is detectable as a falsified revocation. An auditor can prove who had access to a document at any point in time from the SHGR chain alone.",
    claims: [
      "SHGR.1 — pre-access sealing: shgrTag sealed before access is enabled — not a log entry written after the fact",
      "SHGR.2 — scope commitment: shareScope committed per grant — scope escalation (view → admin) requires a new SHGR, a chain-visible event",
      "SHGR.3 — revocation ancestry: every REVK receipt must reference a valid SHGR predecessor — orphaned revocations are chain-detectable",
      "SHGR.4 — expiry chain: expired grants produce no valid SHGR predecessor for subsequent access — access past expiry is chain-detectable",
    ],
    standards: "NIST SP 800-53 AC-21 · CMMC L2 AC.L2-3.1.3 · ISO/IEC 27001:2022 §8.3 · FRE 901/902 · NIST AI RMF GOVERN 1.3",
  },
  {
    code: "ORGF",
    gp: "GP-#723",
    pcm: "PCM-DCX",
    title: "Organization Federation Receipt",
    family: "rbac",
    summary:
      "When two organizations want to share CyberDocs documents between them, there is no governance receipt for the federation agreement — who authorized it, which document classes are eligible, and when it expires. Cross-org sharing without a receipted federation is invisible to auditors. ORGF seals the federation: orgId-A, orgId-B, federationScope (eligible DOCL classification levels), mutual admin signatures from BOTH orgs, effective timestamp, and expiry. Documents shared cross-org must reference an active ORGF receipt. Cross-org sharing outside a valid ORGF is detectable as an unauthorized share.",
    claims: [
      "ORGF.1 — mutual signatures: both org admins sign the orgfTag — unilateral federation is not a valid ORGF receipt",
      "ORGF.2 — scope limitation: federationScope limits which classification levels are eligible — higher-classified docs require a new ORGF",
      "ORGF.3 — expiry enforcement: expired ORGF produces no valid chain anchor for new DOCX receipts — ongoing shares under expired federation are detectable",
      "ORGF.4 — revocability: ORGF revocation seals the revocation timestamp — all DOCX receipts after that timestamp referencing this ORGF are invalid",
    ],
    standards: "NIST SP 800-53 AC-21 · CMMC L2 CA.L2-3.12.1 · ISO/IEC 27001:2022 §8.4 · NIST SP 800-207 (ZTA) §3.3 · FedRAMP Federation Controls",
  },
  {
    code: "PERM",
    gp: "GP-#724",
    pcm: "PCM-DCXI",
    title: "Permission Epoch Manifest",
    family: "rbac",
    summary:
      "The effective permissions of a user across all documents in an org is a derived state from the RBAS and SHGR chains. This state cannot be independently verified without replaying every chain event from genesis. PERM periodically seals a permission epoch manifest: orgId, epochTimestamp, and a Merkle tree over all {userId, docId, effectivePermissions} tuples derived from the live chain state. An auditor can verify a claimed permission set at a past epoch from the PERM Merkle root without replaying the full chain. Permission disputes resolve against the committed PERM — not against mutable database state.",
    claims: [
      "PERM.1 — derived state seal: permTag computed from live chain state — cannot be falsified without chain manipulation",
      "PERM.2 — Merkle membership: any {userId, docId, effectivePermissions} tuple is provable from the PERM root with a compact Merkle proof",
      "PERM.3 — epoch anchoring: permTag advances monotonically — gap in epoch progression signals un-manifested chain state",
      "PERM.4 — dispute resolution: permission disputes reference PERM Merkle root — database migrations cannot retroactively change historical permissions",
    ],
    standards: "NIST SP 800-53 AC-3 · CMMC L2 AC.L2-3.1.1 · ISO/IEC 27001:2022 §9.4 · NIST AI RMF MEASURE 2.5 · FRE 901/902",
  },
  {
    code: "ADMR",
    gp: "GP-#725",
    pcm: "PCM-DCXII",
    title: "Admin Action Receipt",
    family: "rbac",
    summary:
      "Admin operations in CyberDocs — role assignment, document reclassification, share grant, revocation, org invite, org federation — currently lack a unified receipting model. Each admin action that modifies org state produces an ADMR: adminId, actionType (ROLE_ASSIGN | DOC_CLASSIFY | SHARE_GRANT | SHARE_REVOKE | ORG_INVITE | ORG_FEDERATE), targetId, orgId, actionPayloadHash, and prevAdmrTag. The ADMR chain runs independently of RBAS, DOCL, and SHGR — a second audit surface. A compromised admin account cannot suppress the ADMR chain: every action is receipted before execution, not logged after.",
    claims: [
      "ADMR.1 — pre-execution sealing: admrTag sealed before the action is applied — post-hoc logging is insufficient for chain integrity",
      "ADMR.2 — unified action type: ROLE_ASSIGN, DOC_CLASSIFY, SHARE_GRANT, SHARE_REVOKE, ORG_INVITE, ORG_FEDERATE all produce the same ADMR shape — one chain, not six logs",
      "ADMR.3 — payload hash: actionPayloadHash commits the exact action parameters — parameter modification after receipt is chain-detectable",
      "ADMR.4 — independent chain: ADMR runs parallel to RBAS/DOCL/SHGR — admin behavior auditable without access to document content",
    ],
    standards: "NIST SP 800-53 AU-2 · CMMC L2 AU.L2-3.3.1 · ISO/IEC 27001:2022 §9.1 · NIST SP 800-92 §4.1 · EO 14028 §4(e)",
  },
  {
    code: "REVK",
    gp: "GP-#726",
    pcm: "PCM-DCXIII",
    title: "Access Revocation Chain Receipt",
    family: "rbac",
    summary:
      "Revoking access in current systems deletes or deactivates the permission record — there is no proof that access WAS granted and then revoked (vs. never granted). An auditor investigating an unauthorized access event cannot distinguish between 'access was never granted' and 'access was granted and then revoked before the audit.' REVK seals each revocation: docId, revokedUserId, revokerAdminId, priorShgrTag (the share grant being revoked), revocationTimestamp, reason, and prevRevkTag. Revocations chain from their corresponding SHGR — a revocation without a valid SHGR predecessor is a falsified revocation. Compliance auditors can prove time-bounded access without querying the live permission store.",
    claims: [
      "REVK.1 — SHGR ancestry: every revkTag references a valid priorShgrTag — revocation of a non-existent grant is chain-detectable",
      "REVK.2 — reason commitment: revocation reason committed in revkTag — reason modification after revocation is detectable",
      "REVK.3 — timestamp proof: revkTag timestamp proves when access ended — access-duration disputes resolve against the REVK chain",
      "REVK.4 — chain continuity: re-grant after revocation requires a new SHGR with revkTag as predecessor — no silent re-grant",
    ],
    standards: "NIST SP 800-53 AC-2 · CMMC L2 AC.L2-3.1.1 · ISO/IEC 27001:2022 §9.2 · NIST SP 800-57 §5.3 · FRE 901/902",
  },
  {
    code: "DOCX",
    gp: "GP-#727",
    pcm: "PCM-DCXIV",
    title: "Cross-Organization Document Export Receipt",
    family: "rbac",
    summary:
      "When a document is exported or downloaded by a user from an external org, the export event is unreceipted in current systems — a document that leaves an org boundary has no verifiable exit record. Data exfiltration is distinguishable from authorized export only by post-hoc log analysis. DOCX seals the export: docId, docHash, exporterOrgId, recipientOrgId, exporterUserId, classificationLevel, orgfTag (the active ORGF receipt authorizing the cross-org share), and exportTimestamp. The export event chains to the originating org's SHGR chain. An export without a valid ORGF reference produces a DOCX_UNAUTH receipt — exfiltration is a governance event.",
    claims: [
      "DOCX.1 — exit seal: docxTag sealed at the org boundary before payload is transmitted — no valid export without a receipt",
      "DOCX.2 — ORGF reference: every docxTag references an active orgfTag — cross-org export outside a valid federation is chain-detectable",
      "DOCX.3 — exfiltration detection: export without valid ORGF produces a DOCX_UNAUTH receipt — the unauthorized event is itself receipted",
      "DOCX.4 — classification lock: downgrading classification to enable export requires a DOCL counter-receipt before DOCX can proceed",
    ],
    standards: "NIST SP 800-53 AC-21 · CMMC L2 AC.L2-3.1.3 · ISO/IEC 27001:2022 §8.5 · NIST SP 800-82r3 §6.2 · DLP boundary controls",
  },
  {
    code: "IATR",
    gp: "GP-#728",
    pcm: "PCM-DCXV",
    title: "Immutable Access Timeline Receipt",
    family: "rbac",
    summary:
      "The complete access history for a document — who had access, when, under what role, when revoked — is stored in mutable database records in current systems. During a breach or regulatory investigation, records can be deleted or modified. IATR periodically seals the complete access timeline for a document: docId, docHash, epochTimestamp, and a Merkle tree over all access events {SHGR + REVK + DOCX} up to the seal timestamp. IATR receipts are the chain of custody for document access — every who-had-access, for-how-long, and under-what-authority question is answerable from the Merkle tree without querying mutable state. Admissible under FRE 901/902 and FRCP Rule 34.",
    claims: [
      "IATR.1 — Merkle timeline: SHGR + REVK + DOCX events committed in one Merkle root — compact proof for the full access history of a document",
      "IATR.2 — tamper-evidence: IATR epoch advances monotonically — event deletion or modification invalidates the next epoch root",
      "IATR.3 — breach survivability: IATR receipts stored independently of document store — breach cannot retroactively alter access history",
      "IATR.4 — regulatory admissibility: iatrTag + Merkle proof = chain-of-custody evidence for document access under FRE 901/902 and FRCP Rule 34",
    ],
    standards: "NIST SP 800-53 AU-9 · CMMC L2 AU.L2-3.3.2 · ISO/IEC 27001:2022 §9.1 · FRE 901/902 · FRCP Rule 34 · EO 14028 §4(e)",
  },
  {
    code: "OTAL-CR",
    gp: "GP-#750",
    pcm: "PCM-DCXXXVII",
    title: "OTComply Audit Log Chain Receipt",
    family: "relay",
    summary:
      "The OTComply platform maintains its own internal audit log of compliance events, user actions, and regulatory submissions. This log is not bound to the Guardian Posse receipt chain — OTComply log modification, truncation, or backdating after the fact is undetectable from the GP chain. A regulatory inspector verifying compliance history must trust OTComply's internal audit log independently of the GP receipt chain. OTAL-CR seals each OTComply audit log batch: logBatchId, logPeriod, logEntriesHash (Merkle root of the log batch), and affectedFacilities[]. OTSC-CR session receipts reference otalTag for the log period covered by the session — an OTComply audit log modification after OTAL-CR commitment is chain-detectable without accessing OTComply directly.",
    claims: [
      "OTAL.1 — log-batch binding: logEntriesHash Merkle root committed — OTComply audit log modification or truncation after OTAL-CR is chain-detectable without accessing OTComply",
      "OTAL.2 — period-lock: logPeriod committed — retroactive log entries claimed for a prior period require a new OTAL-CR that would advance the chain",
      "OTAL.3 — OTSC-CR reference: session receipt references otalTag for the covered log period — session activity with no audit log commitment is chain-detectable",
      "OTAL.4 — facility-binding: affectedFacilities[] committed — an OTComply log record attributed to a specific facility must match the facility list in the OTAL-CR",
    ],
    standards: "NRC 10 CFR 50.9 · NRC Inspection Manual IP 71111.12 · IEC 62443-2-2 §4.2 · NIST SP 800-92 log management",
  },
  {
    code: "OTRL-CR",
    gp: "GP-#751",
    pcm: "PCM-DCXXXVIII",
    title: "OTComply Regulatory Lifecycle Receipt",
    family: "relay",
    summary:
      "Nuclear regulatory compliance obligations have defined lifecycle stages — Assessment, Gap Analysis, Remediation, Certification, Maintenance. Each stage transition is recorded in OTComply's internal workflow but is not committed to the GP receipt chain. A compliance program claimed to have reached Certification without a chained record of prior Remediation cannot be independently verified — regulators must trust OTComply's workflow state rather than a cryptographic chain. OTRL-CR seals each lifecycle stage transition: regulationId, fromStage, toStage, transitionEvidence (hash of supporting documentation), and transitionTimestamp. Chain order enforces lifecycle sequencing — a Certification claim without a chain-traceable path through Remediation has no valid OTRL-CR chain predecessor.",
    claims: [
      "OTRL.1 — stage-sequence enforcement: prevOtrlTag commits the prior stage — CERTIFICATION without a chain-traceable OTRL-CR path through REMEDIATION has no valid chain predecessor",
      "OTRL.2 — evidence-binding: transitionEvidence hash committed — stage advancement without documented evidence is chain-detectable",
      "OTRL.3 — regulation-binding: regulationId committed — a lifecycle receipt for one regulation cannot be used to advance a different regulation's chain",
      "OTRL.4 — maintenance-chain: MAINTENANCE stage references prior CERTIFICATION OTRL-CR — a facility claiming active maintenance on an uncertified regulation has no valid chain",
    ],
    standards: "NRC 10 CFR 73.54 · IEC 62443-2-1 §4.3.6 operational lifecycle · NIST SP 800-82r3 ICS cybersecurity lifecycle · NRC Regulatory Guide 5.71",
  },
];

const FAMILY_COLOR: Record<string, string> = {
  relay:        "text-orange-400",
  intelligence: "text-violet-400",
  rbac:         "text-emerald-400",
};

const FAMILY_LABEL: Record<string, string> = {
  relay:        "SDK Relay Layer",
  intelligence: "Intelligence Layer",
  rbac:         "CyberDocs RBAC Policy Layer",
};

interface ParseLiveResult {
  ok: boolean;
  riskScore?: number;
  summary?: string;
  gaps?: string[];
  findings?: string[];
  citations?: { standardId: string; clause: string; coverage: string }[];
  receipts?: Record<string, { tag: string; overall?: number; driftScore?: number; alert?: boolean; edgesAdded?: number; invention: string; desc: string }>;
  error?: string;
  detail?: string;
}

export default function NucleusOtComplyBridge() {
  const [open, setOpen]       = useState<number | null>(null);
  const [selected, setSelected] = useState<PcmBridgeItem | null>(null);

  const [otCopied, setOtCopied] = useState<"relay" | "intel" | null>(null);

  // SDK relay demo
  const [demoResult, setDemoResult] = useState<null | { ok: boolean; msg: string; tag: string }>(null);
  const [running, setRunning]       = useState(false);

  // Live intelligence parse demo
  const [docText, setDocText]       = useState("");
  const [parseResult, setParseResult] = useState<ParseLiveResult | null>(null);
  const [parsing, setParsing]       = useState(false);

  async function runDemo(scenario: "clean" | "fail") {
    setRunning(true);
    setDemoResult(null);
    const KEY = new Uint8Array(32);
    const cryptoKey = await crypto.subtle.importKey("raw", KEY, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const record = {
      facilityId: "brown-federal-services · NRC-site-047",
      sessionToken: "sess-" + Date.now().toString(16),
      prevSpiderClawRoot: scenario === "clean" ? "sha256:a3f9c2d1b84e09f6" : "MISSING",
      facilityHmac: scenario === "clean" ? "hmac:8b2e4d6f1c7a3e09" : "UNVERIFIED",
      nucleusRatio: scenario === "clean" ? 0.914 : null,
      pcmGates: { tsov: scenario === "clean", isri: scenario === "clean", msov: scenario === "clean", tprf: scenario === "clean" },
      otcomplyAck: scenario === "clean" ? "receipt-ingested · counter-signed" : null,
      timestamp: new Date().toISOString(),
    };
    const msg = new TextEncoder().encode(JSON.stringify(record));
    const sig = await crypto.subtle.sign("HMAC", cryptoKey, msg);
    const tag = Array.from(new Uint8Array(sig)).slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
    if (scenario === "fail") {
      setDemoResult({ ok: false, msg: "OTSC-CR REJECTED: facility HMAC unverified + SpiderClaw prevRoot missing — SDK channel cannot open without chain continuity proof · OTPC-CR: TSOV gate FAIL — packet scope mismatch, packet killed before transit · OTBD-CR: bundle incomplete, relay blocked", tag });
    } else {
      setDemoResult({ ok: true, msg: "OTSC-CR ACCEPTED: facility HMAC bound + SpiderClaw prevRoot sha256:a3f9…f6 verified · OTNC-CR: Nucleus compression 91.4%, chain integrity preserved · OTPC-CR: TSOV✓ ISRI✓ MSOV✓ TPRF✓ all packets cleared · OTBD-CR: end-to-end bundle sealed, OTComply counter-signed", tag });
    }
    setRunning(false);
  }

  async function runParse() {
    if (!docText.trim() || docText.trim().length < 20) return;
    setParsing(true);
    setParseResult(null);
    try {
      const r = await fetch(`${API_BASE}/otcomply/intelligence/parse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ docText, docName: "live-demo-document", sourceId: "bridge-demo" }),
      });
      const data = await r.json() as ParseLiveResult;
      setParseResult(data);
    } catch (e: any) {
      setParseResult({ ok: false, error: "network_error", detail: e?.message });
    }
    setParsing(false);
  }

  const relayInventions = INVENTIONS.filter(i => i.family === "relay");
  const intelInventions = INVENTIONS.filter(i => i.family === "intelligence");
  const rbacInventions  = INVENTIONS.filter(i => i.family === "rbac");

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden"><PcmCellGrid maxHeight={340} />
      <div className="border-b border-border/40 bg-card/30 px-4 py-2 text-xs font-mono flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
        <span className="text-orange-400 font-semibold">FAM-OB + FAM-OBI</span>
        <span className="text-emerald-400 font-semibold">+ FAM-RBAC</span>
        <span>GUARDIAN POSSE IP</span>
        <span>GP-#613–#620 · GP-#719–#728 · GP-#750–#751 · PREPARING</span>
        <span>PCM-D–DVII · PCM-DCVI–DCXV</span>
        <span>OTCOMPLY SDK BRIDGE · NUCLEUS OFFSITE RELAY · PCM RTOS GATE · DOCUMENT INTELLIGENCE · CYBERDOCS RBAC POLICY</span>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-12 space-y-10">
        <div>
          <h1 className="text-4xl font-bold tracking-tight mb-4">OTComply SDK Bridge, Intelligence &amp; CyberDocs RBAC</h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            Twenty inventions across three layers. The <span className="text-orange-400 font-semibold">SDK Relay Layer</span> (FAM-OB,
            GP-#613–#616) governs, compresses, and receipts every compliance byte from an air-gapped nuclear facility to
            OTComply. The <span className="text-violet-400 font-semibold">Intelligence Layer</span> (FAM-OBI, GP-#617–#620)
            transforms raw OTComply records into structured AI governance evidence — parsed, scored against four frameworks,
            mapped into a Merkle-anchored citation graph, and continuously monitored for compliance posture drift. The{" "}
            <span className="text-emerald-400 font-semibold">CyberDocs RBAC Policy Layer</span> (FAM-RBAC, GP-#719–#728)
            makes every org, role, document classification, share grant, and access revocation a CRTA-chained governance event —
            tamper-evident policy posture from org creation to cross-org data export.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-orange-500/20 bg-card/30 p-5 space-y-2">
            <div className="text-xs font-mono text-orange-400 font-semibold">SDK RELAY LAYER · GP-#613–#616</div>
            <p className="text-sm text-muted-foreground">The offsite relay gap: evidence leaves a nuclear facility with no tamper-evident chain of custody. FAM-OB closes it — OTSC-CR receipts the channel open, OTNC-CR seals Nucleus compression integrity, OTPC-CR gates every packet through all four PCM RTOS pillars, OTBD-CR bundles the full chain into one auditor-portable proof.</p>
          </div>
          <div className="rounded-xl border border-violet-500/20 bg-card/30 p-5 space-y-2">
            <div className="text-xs font-mono text-violet-400 font-semibold">INTELLIGENCE LAYER · GP-#617–#620</div>
            <p className="text-sm text-muted-foreground">Raw OTComply intake records are compliance data, not intelligence. FAM-OBI makes them intelligence — OTPI-CR chains every AI parse to a specific document hash, OTAG-CR extracts a four-framework AI governance vector, OTRG-CR builds a Merkle-anchored citation graph, OTDD-CR detects posture drift across the corpus.</p>
          </div>
          <div className="rounded-xl border border-emerald-500/20 bg-card/30 p-5 space-y-2">
            <div className="text-xs font-mono text-emerald-400 font-semibold">CYBERDOCS RBAC POLICY LAYER · GP-#719–#728</div>
            <p className="text-sm text-muted-foreground">The document sharing gap: orgs, roles, and permissions have no governance receipt. FAM-RBAC closes it — ORGN seals org creation as chain genesis, RBAS chains every role change, DOCL locks classification at upload, SHGR receipts every share grant before access is enabled, ORGF governs cross-org federation, PERM seals the permission epoch manifest, ADMR chains every admin action, REVK receipts revocations to prior grants, DOCX seals cross-org export exits, IATR seals the immutable access timeline.</p>
          </div>
        </div>

        <div className="flex gap-3 flex-wrap">
          <Link href="/nucleus-physics-ai" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            ← FAM-PI Physics-Informed AI
          </Link>
          <a href="/on-prem-deploy" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            On-Prem Deploy Guide →
          </a>
          <a href="/guardian-qs/partners/brown-ai" className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border/40 text-xs text-muted-foreground hover:text-foreground transition-colors">
            Brown Federal Partner Story →
          </a>
        </div>

        {/* OT Comply Bridge Card */}
        <div className="rounded-xl border border-orange-500/30 bg-orange-500/[0.05] p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 space-y-1">
            <div className="text-xs font-mono uppercase tracking-widest text-orange-400 font-semibold flex items-center gap-2">
              <ExternalLink className="w-3 h-3" /> OT COMPLY BRIDGE — SEPARATE APP, SHARED CHAIN
            </div>
            <p className="text-sm text-muted-foreground">
              OT Comply runs its own ED25519 + RFC 3161 evidence bundles. The GP receipt chain
              (OTSC-CR → OTNC-CR → OTPC-CR → OTBD-CR) and OT Comply bundles are independent —
              but they can share the same chain root. Run a demo below, then send the receipt bundle
              to OT Comply so both platforms carry the same tamper-evident custody record.
            </p>
          </div>
          <a
            href={OT_COMPLY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-orange-500/15 border border-orange-500/40 text-orange-300 text-xs font-mono font-semibold hover:bg-orange-500/25 transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open OT Comply ↗
          </a>
        </div>

        {/* SDK Relay Inventions */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-orange-400/70">
            SDK Relay Layer · FAM-OB · GP-#613–#616
          </h2>
          <div className="space-y-2">
            {relayInventions.map((inv, i) => (
              <InventionRow key={inv.code} inv={inv} idx={i} open={open} setOpen={setOpen} setSelected={setSelected} />
            ))}
          </div>
        </div>

        {/* Intelligence Inventions */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-violet-400/70">
            Intelligence Layer · FAM-OBI · GP-#617–#620
          </h2>
          <div className="space-y-1 text-xs text-muted-foreground font-mono mb-3 flex gap-4 flex-wrap">
            <span className="flex items-center gap-1.5"><Brain className="w-3 h-3 text-violet-400" />OTPI-CR — Parse &amp; Chain</span>
            <span className="flex items-center gap-1.5"><Network className="w-3 h-3 text-violet-400" />OTAG-CR — AI Gov Vector</span>
            <span className="flex items-center gap-1.5"><GitBranch className="w-3 h-3 text-violet-400" />OTRG-CR — Citation Graph</span>
            <span className="flex items-center gap-1.5"><TrendingDown className="w-3 h-3 text-violet-400" />OTDD-CR — Drift Detection</span>
          </div>
          <div className="space-y-2">
            {intelInventions.map((inv, i) => (
              <InventionRow key={inv.code} inv={inv} idx={relayInventions.length + i} open={open} setOpen={setOpen} setSelected={setSelected} />
            ))}
          </div>
        </div>

        {/* RBAC Policy Inventions */}
        <div className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-emerald-400/70">
            CyberDocs RBAC Policy Layer · FAM-RBAC · GP-#719–#728
          </h2>
          <div className="space-y-1 text-xs text-muted-foreground font-mono mb-3 flex gap-4 flex-wrap">
            <span className="flex items-center gap-1.5"><Lock    className="w-3 h-3 text-emerald-400" />ORGN — Org Namespace</span>
            <span className="flex items-center gap-1.5"><Users   className="w-3 h-3 text-emerald-400" />RBAS — Role Seal</span>
            <span className="flex items-center gap-1.5"><Key     className="w-3 h-3 text-emerald-400" />DOCL — Doc Classification</span>
            <span className="flex items-center gap-1.5"><Share2  className="w-3 h-3 text-emerald-400" />SHGR — Share Grant</span>
            <span className="flex items-center gap-1.5"><Network className="w-3 h-3 text-emerald-400" />ORGF — Org Federation</span>
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-3 h-3 text-emerald-400" />PERM — Permission Epoch</span>
            <span className="flex items-center gap-1.5"><GitBranch className="w-3 h-3 text-emerald-400" />ADMR — Admin Action</span>
            <span className="flex items-center gap-1.5"><TrendingDown className="w-3 h-3 text-emerald-400" />REVK — Revocation Chain</span>
            <span className="flex items-center gap-1.5"><Brain   className="w-3 h-3 text-emerald-400" />DOCX — Cross-Org Export</span>
            <span className="flex items-center gap-1.5"><Lock    className="w-3 h-3 text-emerald-400" />IATR — Access Timeline</span>
          </div>
          <div className="space-y-2">
            {rbacInventions.map((inv, i) => (
              <InventionRow key={inv.code} inv={inv} idx={relayInventions.length + intelInventions.length + i} open={open} setOpen={setOpen} setSelected={setSelected} />
            ))}
          </div>
        </div>

        {/* SDK Relay Demo */}
        <div className="rounded-xl border border-orange-500/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — SDK Relay (OTSC-CR, OTPC-CR, OTBD-CR)</h2>
          <p className="text-xs text-muted-foreground">WebCrypto HMAC-SHA-256 in browser. Simulates a clean SDK channel handshake vs a failed handshake.</p>
          <div className="flex gap-3 flex-wrap">
            <button onClick={() => runDemo("clean")} disabled={running}
              className="px-4 py-2 rounded bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✓ Clean channel — all receipts sealed"}
            </button>
            <button onClick={() => runDemo("fail")} disabled={running}
              className="px-4 py-2 rounded bg-destructive/80 text-white text-xs font-semibold hover:bg-destructive disabled:opacity-50 transition-colors">
              {running ? "Running…" : "✗ Broken chain — HMAC missing + TSOV gate failure"}
            </button>
          </div>
          {demoResult && (
            <div className="space-y-2">
              <div className={`rounded-lg border p-4 font-mono text-xs ${demoResult.ok ? "border-primary/30 bg-primary/5 text-primary" : "border-destructive/30 bg-destructive/5 text-destructive"}`}>
                <div className="flex items-start gap-2">
                  {demoResult.ok ? <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
                  <div className="space-y-1">
                    <div>{demoResult.msg}</div>
                    <div className="text-muted-foreground/60">OTSC-CR tag: {demoResult.tag}</div>
                  </div>
                </div>
              </div>
              {demoResult.ok && (
                <button
                  onClick={async () => {
                    const bundle = buildOtComplyRelayBundle(
                      "brown-federal-services · NRC-site-047",
                      demoResult.tag,
                      demoResult.msg,
                      new Date().toISOString(),
                    );
                    const result = await openOtComplyWithBundle(bundle);
                    if (result === "copied") {
                      setOtCopied("relay");
                      setTimeout(() => setOtCopied(null), 4000);
                    }
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg border border-orange-500/40 bg-orange-500/10 text-orange-300 text-xs font-mono font-semibold hover:bg-orange-500/20 transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  {otCopied === "relay" ? "Bundle copied — paste into OT Comply" : "Send Receipt Chain to OT Comply"}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Intelligence Parse Demo */}
        <div className="rounded-xl border border-violet-500/20 bg-card/30 p-6 space-y-4">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Live Demo — Document Intelligence (OTPI + OTAG + OTRG + OTDD)</h2>
          <p className="text-xs text-muted-foreground">
            Paste any compliance document text — NRC inspection report, ICS risk assessment, CMMC SSP excerpt, AI governance policy.
            The intelligence engine parses it with AI, scores it against four governance frameworks, updates the citation graph, and
            runs drift detection — all four CRTA receipts are returned.
          </p>
          <textarea
            className="w-full h-36 rounded-lg border border-border/40 bg-muted/20 px-3 py-2 text-xs font-mono text-foreground placeholder:text-muted-foreground/40 resize-none focus:outline-none focus:ring-1 focus:ring-violet-400/50"
            placeholder={`Paste compliance document text here…\n\nExample: "This facility assessment covers NRC 10 CFR 73.54 cybersecurity requirements. The OT network segmentation between the safety instrumented system and the DCS was reviewed. Access control policies were verified against CMMC Level 2 AC domain requirements. The AI-assisted anomaly detection system in use was evaluated against EU AI Act transparency obligations and NIST AI RMF GOVERN function requirements…"`}
            value={docText}
            onChange={e => setDocText(e.target.value)}
          />
          <button
            onClick={runParse}
            disabled={parsing || docText.trim().length < 20}
            className="flex items-center gap-2 px-4 py-2 rounded bg-violet-600 text-white text-xs font-semibold hover:bg-violet-500 disabled:opacity-50 transition-colors"
          >
            {parsing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Brain className="w-3.5 h-3.5" />}
            {parsing ? "Parsing + chaining…" : "Parse → OTPI-CR · OTAG-CR · OTRG-CR · OTDD-CR"}
          </button>

          {parseResult && (
            <div className={`rounded-lg border p-4 space-y-4 text-xs font-mono ${parseResult.ok ? "border-violet-400/20 bg-violet-400/5" : "border-destructive/30 bg-destructive/5"}`}>
              {!parseResult.ok ? (
                <div className="text-destructive flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>{parseResult.error}: {parseResult.detail}</div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-4 text-muted-foreground">
                    <span>Risk Score: <span className={`font-bold ${(parseResult.riskScore ?? 0) > 70 ? "text-destructive" : (parseResult.riskScore ?? 0) > 40 ? "text-yellow-400" : "text-primary"}`}>{parseResult.riskScore}/100</span></span>
                    <span>Citations: <span className="text-foreground">{parseResult.citations?.length ?? 0}</span></span>
                    <span>Gaps: <span className="text-foreground">{parseResult.gaps?.length ?? 0}</span></span>
                  </div>

                  {parseResult.summary && (
                    <p className="text-muted-foreground leading-relaxed">{parseResult.summary}</p>
                  )}

                  {(parseResult.findings?.length ?? 0) > 0 && (
                    <div>
                      <div className="text-violet-400 mb-1">Key Findings</div>
                      <ul className="space-y-0.5">
                        {parseResult.findings!.map((f, i) => (
                          <li key={i} className="text-muted-foreground/80">› {f}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {(parseResult.gaps?.length ?? 0) > 0 && (
                    <div>
                      <div className="text-yellow-400 mb-1">Compliance Gaps</div>
                      <ul className="space-y-0.5">
                        {parseResult.gaps!.map((g, i) => (
                          <li key={i} className="text-muted-foreground/80">⚠ {g}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {parseResult.receipts && (
                    <div className="space-y-2 pt-2 border-t border-border/30">
                      <div className="text-violet-400">Chain Receipts</div>
                      {Object.entries(parseResult.receipts).map(([code, r]) => (
                        <div key={code} className="rounded border border-violet-400/15 bg-card/30 p-3 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-violet-300 font-semibold">{code}</span>
                            <span className="text-muted-foreground/50 text-[10px]">{r.invention}</span>
                          </div>
                          <div className="text-muted-foreground/70 text-[10px]">{r.desc}</div>
                          <div className="text-muted-foreground/50 break-all">tag: {r.tag.slice(0, 24)}…</div>
                          {r.overall !== undefined && (
                            <div>AI Gov Overall: <span className="text-foreground">{r.overall}/100</span></div>
                          )}
                          {r.driftScore !== undefined && (
                            <div className={r.alert ? "text-yellow-400" : "text-primary"}>
                              Drift Score: {r.driftScore}{r.alert ? " ⚠ ALERT" : " ✓ nominal"}
                            </div>
                          )}
                          {r.edgesAdded !== undefined && (
                            <div>Graph edges added: <span className="text-foreground">{r.edgesAdded}</span></div>
                          )}
                        </div>
                      ))}
                      <button
                        onClick={async () => {
                          const bundle = buildOtComplyIntelBundle(
                            parseResult.receipts!,
                            parseResult.riskScore,
                            parseResult.summary,
                          );
                          const result = await openOtComplyWithBundle(bundle);
                          if (result === "copied") {
                            setOtCopied("intel");
                            setTimeout(() => setOtCopied(null), 4000);
                          }
                        }}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg border border-violet-500/40 bg-violet-500/10 text-violet-300 text-xs font-mono font-semibold hover:bg-violet-500/20 transition-colors"
                      >
                        <ExternalLink className="w-3 h-3" />
                        {otCopied === "intel" ? "Bundle copied — paste into OT Comply" : "Export Intelligence Bundle to OT Comply"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/20 bg-card/10 p-4 font-mono text-xs text-muted-foreground/50 space-y-1">
          <div>FAM-OB + FAM-OBI + FAM-RBAC · 20 inventions · GP-#613–#620 · GP-#719–#728 · GP-#750–#751 · PCM-D–DVII · PCM-DCVI–DCXV · DCXXXVII–DCXXXVIII · stage: preparing</div>
          <div>Standards: NRC 10 CFR 73.54 · CMMC L2 · NIST SP 800-52/53/57/60/82/92/207 · IEC 62443-3-3 · IEC 62351 · NERC CIP-007 · EU AI Act 2024/1689 · NIST AI RMF 1.0 · ISO/IEC 27001:2022 · ISO/IEC 42001 · ANSI INCITS 359 · FRE 901/902 · FRCP Rule 34 · EO 14028/14110 · DoD 5200.01 · contact: kojie@kojie.works</div>
        </div>
      </div>
      <PcmBridgeModal item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

interface InventionRowProps {
  inv: typeof INVENTIONS[number];
  idx: number;
  open: number | null;
  setOpen: (n: number | null) => void;
  setSelected: (i: PcmBridgeItem | null) => void;
}

function InventionRow({ inv, idx, open, setOpen, setSelected }: InventionRowProps) {
  const color = FAMILY_COLOR[inv.family] ?? "text-orange-400";
  return (
    <div className="rounded-xl border border-border/40 bg-card/30 overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-card/60 transition-colors"
        onClick={() => setOpen(open === idx ? null : idx)}
      >
        <div>
          <span className={`font-mono text-xs ${color} mr-3`}>{inv.code}</span>
          <span className="font-semibold text-sm">{inv.title}</span>
          <span className="ml-3 font-mono text-xs text-muted-foreground/60">{inv.gp} · {inv.pcm}</span>
        </div>
        {open === idx ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>
      {open === idx && (
        <div className="px-5 pb-5 space-y-3 border-t border-border/30">
          <p className="text-sm text-muted-foreground mt-3">{inv.summary}</p>
          <ul className="space-y-1">
            {inv.claims.map(c => (
              <li key={c} className={`font-mono text-xs text-muted-foreground/80 flex gap-2`}>
                <span className={`${color}/60`}>›</span>{c}
              </li>
            ))}
          </ul>
          <p className="font-mono text-xs text-muted-foreground/50">{inv.standards}</p>
          <button
            onClick={(e) => { e.stopPropagation(); setSelected(inv); }}
            className="mt-1 text-[10px] font-mono border border-primary/30 text-primary/80 rounded px-2 py-1 hover:bg-primary/10 transition-colors"
          >
            Bridge Structural Brief ↗
          </button>
        </div>
      )}
    </div>
  );
}
