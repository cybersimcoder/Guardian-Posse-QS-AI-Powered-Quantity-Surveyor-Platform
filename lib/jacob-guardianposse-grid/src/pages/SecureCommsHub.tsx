import { useState, useCallback, useEffect } from "react";
import { Link } from "wouter";
import {
  Lock, FileText, Video, Radio, Key, Users, ArrowLeftRight,
  AlertTriangle, WifiOff, Bot, Shield, CheckCircle2, Zap,
  ChevronRight, Eye, EyeOff,
  Network, FileKey, Server, Compass, Atom, ClipboardCheck,
  AlertOctagon, RefreshCw, Layers, Globe, Monitor, Link2, UserCheck,
  Calendar, Clock, Mic, HardDrive, Disc, Mail,
  Send,
} from "lucide-react";
import {
  PATENT_770, PATENT_771, PATENT_772, PATENT_773, PATENT_774,
  PATENT_775, PATENT_776, PATENT_777, PATENT_778, PATENT_779,
  PATENT_780, PATENT_781, PATENT_782, PATENT_783, PATENT_784,
  PATENT_785, PATENT_786, PATENT_787, PATENT_788, PATENT_789,
  PATENT_800, PATENT_801, PATENT_802, PATENT_803, PATENT_804,
  PATENT_805, PATENT_806, PATENT_807, PATENT_808, PATENT_809,
  PATENT_810, PATENT_811, PATENT_812, PATENT_813, PATENT_814,
  PATENT_815, PATENT_816, PATENT_817, PATENT_818, PATENT_819,
  PATENT_820, PATENT_821, PATENT_822, PATENT_823, PATENT_824,
  PATENT_825, PATENT_826, PATENT_827, PATENT_828, PATENT_829,
  PATENT_830, PATENT_831, PATENT_832, PATENT_833, PATENT_834,
  PATENT_835, PATENT_836, PATENT_837, PATENT_838, PATENT_839,
  PATENT_840, PATENT_841, PATENT_842, PATENT_843, PATENT_844,
  PATENT_845, PATENT_846, PATENT_847, PATENT_848, PATENT_849,
  PATENT_850, PATENT_851, PATENT_852, PATENT_853, PATENT_854,
  PATENT_855, PATENT_856, PATENT_857, PATENT_858, PATENT_859,
  PATENT_1151, PATENT_1152, PATENT_1153, PATENT_1154, PATENT_1155,
  PATENT_1156, PATENT_1157, PATENT_1158, PATENT_1159, PATENT_1160,
  PATENT_1161, PATENT_1162, PATENT_1163, PATENT_1164, PATENT_1165,
  PATENT_1166, PATENT_1167, PATENT_1168, PATENT_1169, PATENT_1170,
} from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";
import { PageMeta } from "@/components/PageMeta";

async function sha16(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

interface ScDemo {
  capability: string;
  receipt: string;
  fields: { label: string; value: string; highlight?: boolean }[];
  ms: number;
}

async function runScDemo(capability: string, contextId: string): Promise<ScDemo> {
  const t0 = performance.now();
  const ts = Date.now().toString(36).toUpperCase();
  const a = await sha16(`sc:${capability}:${contextId}:a:${ts}`);
  const b = await sha16(`sc:${capability}:${contextId}:b:${ts}`);
  const prev = await sha16(`sc:${capability}:prev:${ts}`);
  const receipt = await sha16(`${capability.toLowerCase()}:a=${a}:b=${b}:prev=${prev}`);
  return {
    capability, receipt,
    fields: [
      { label: "FIELD A", value: a },
      { label: "FIELD B", value: b },
      { label: "PREV TAG", value: prev },
      { label: `${capability} TAG`, value: receipt, highlight: true },
    ],
    ms: +(performance.now() - t0).toFixed(2),
  };
}

const INVENTIONS_SC = [
  { gp: "GP-#770", id: "SCFR-CR", patent: PATENT_770, icon: FileText, color: "#00FFC8", family: "FAM-SC",
    title: "Secure File Transfer Receipt", standard: "NIST FIPS 203/204 · NIST SP 800-175B",
    desc: "ML-KEM-768 key-wrap + ML-DSA-65 sender binding sealed at transfer. Zero-plaintext proof of quantum-resistant delivery.",
    claims: ["PQ key-wrap binding (classical downgrade is chain-detectable)", "File integrity binding (content hash committed)", "Sender non-repudiation (ML-DSA-65 sealed at transfer)", "Transfer chain ordering (prevScfrTag)"] },
  { gp: "GP-#771", id: "SCVC-CR", patent: PATENT_771, icon: Video, color: "#00E5FF", family: "FAM-SC",
    title: "Secure Voice/Video Call Receipt", standard: "NIST FIPS 203/204 · RFC 8827 WebRTC",
    desc: "Per-call ML-KEM-768 session key sealed with participant Merkle root, duration, and dropout events.",
    claims: ["PQ session key sealing (ECDH downgrade detectable)", "Participant-set integrity (Merkle root committed)", "Call-dropout sealing (disconnects part of record)", "Zero-content audit (duration + participants without recording)"] },
  { gp: "GP-#772", id: "SCBE-CR", patent: PATENT_772, icon: Radio, color: "#A78BFA", family: "FAM-SC",
    title: "Broadcast Encryption Receipt", standard: "NIST FIPS 203/204 · OASIS CAP 1.2",
    desc: "1-to-N ML-KEM-768 encapsulation root + ML-DSA-65 broadcaster signature. Proves quantum-resistant broadcast without revealing plaintext.",
    claims: ["Per-recipient PQ encapsulation binding", "Broadcaster non-repudiation (ML-DSA-65 sealed)", "Recipient-set integrity (Merkle root — no retroactive additions)", "Epoch chain ordering (broadcast sequence tamper-evident)"] },
  { gp: "GP-#773", id: "SCKR-CR", patent: PATENT_773, icon: Key, color: "#F59E0B", family: "FAM-SC",
    title: "Key Rotation Chain Receipt", standard: "NIST FIPS 203 · NIST SP 800-57 Part 1",
    desc: "ML-KEM-768 predecessor/successor key binding + outgoing member identity sealed at every rekeying event.",
    claims: ["PQ predecessor/successor key binding", "Outgoing member sealing (removal cannot be backdated)", "Rotation-reason binding (post-compromise vs scheduled sealed)", "Full rekeying chain (prevSckrTag — complete history verifiable)"] },
  { gp: "GP-#774", id: "SCID-CR", patent: PATENT_774, icon: Users, color: "#00FFC8", family: "FAM-SC",
    title: "Identity Binding Receipt", standard: "NIST FIPS 204 · NIST SP 800-63-4",
    desc: "ML-DSA-65 identity enrollment sealed with authority hash and key-rotation lineage.",
    claims: ["PQ identity key binding (classical substitution detectable)", "Enrollment authority sealing (unauthorized enrollment detectable)", "Key rotation lineage (identity spans rotations with no gap)", "Optional biometric binding (commitment without exposure)"] },
  { gp: "GP-#775", id: "SCXD-CR", patent: PATENT_775, icon: ArrowLeftRight, color: "#00E5FF", family: "FAM-SC",
    title: "Cross-Domain Relay Receipt", standard: "DoDI 8540.01 · UCDMO Baseline · NSA CNSA 2.0",
    desc: "ML-KEM-768 re-encapsulation at the SECRET→UNCLASS boundary, filter decision, and guard instance sealed in one receipt.",
    claims: ["PQ re-encapsulation binding (classical substitution at boundary detectable)", "Classification transition sealing (level change immutable)", "Filter-decision binding (allow/deny sealed at the guard)", "Guard-instance accountability (which guard processed is provable)"] },
  { gp: "GP-#776", id: "SCEA-CR", patent: PATENT_776, icon: AlertTriangle, color: "#EF4444", family: "FAM-SC",
    title: "Emergency Alert Sovereignty Receipt", standard: "FCC 47 CFR Part 11 · FEMA IPAWS · 3GPP TS 23.041",
    desc: "ML-DSA-65 authorizing-official binding + ML-KEM-768 broadcast root for life-safety alerts.",
    claims: ["PQ authorization binding (quantum-forged alert chain-detectable)", "Broadcast root sealing (distribution to registered receivers provable)", "Geographic scope binding (alert scope immutable)", "Endpoint verification (constrained devices verify without live CA)"] },
  { gp: "GP-#777", id: "SCOF-CR", patent: PATENT_777, icon: WifiOff, color: "#A78BFA", family: "FAM-SC",
    title: "Offline Comms Sovereignty Receipt", standard: "MIL-STD-188-181D · STANAG 5066 · FirstNet",
    desc: "ML-KEM-768 capsule root for disconnected message stores sealed with offline period and gap hash.",
    claims: ["PQ offline capsule binding (classical store substitution detectable on reconnect)", "Disconnection-period sealing (exact offline window is tamper-evident)", "Offline sender authentication (ML-DSA-65 root for all offline messages)", "Gap chain ordering (injection during disconnect is chain-detectable)"] },
  { gp: "GP-#778", id: "SCAD-CR", patent: PATENT_778, icon: Bot, color: "#F59E0B", family: "FAM-SC",
    title: "AI-Assisted Comms Audit Receipt", standard: "NIST AI RMF 1.0 · EU AI Act Article 12",
    desc: "AI-generated summaries and compliance reports bound to their source session chain via SCVC-CR tag.",
    claims: ["Source-session binding (AI output cannot be disassociated from its session)", "Model identity binding (specific model version sealed)", "Output tamper-evidence (content hash committed)", "Purpose-code binding (compliance report ≠ casual summary retroactively)"] },
  { gp: "GP-#779", id: "SCSD-CR", patent: PATENT_779, icon: Shield, color: "#00FFC8", family: "FAM-SC",
    title: "Secure Communications Sovereignty Declaration", standard: "CNSSP-15 · DoD 8523.01 · NSA CNSA 2.0",
    desc: "Annual cross-capability seal binding all 9 FAM-SC chain roots under one sovereignty receipt.",
    claims: ["Nine-domain chain binding (silent compromise of any domain detectable)", "Single-receipt auditability (all 9 chains verified without database access)", "Declaration continuity (year-over-year chain)", "Authority non-repudiation (declaring entity cannot disavow)"] },
  { gp: "GP-#780", id: "SCNE-CR", patent: PATENT_780, icon: Network, color: "#60A5FA", family: "FAM-SC2",
    title: "Network Layer Encryption Receipt", standard: "NIST FIPS 203/204 · RFC 8446 TLS 1.3 · RFC 9001 QUIC",
    desc: "ML-KEM-768 ClientHello key_share + ML-DSA-65 server cert + negotiated cipher suite sealed at every PQ TLS/QUIC session.",
    claims: ["PQ handshake binding (ECDH/RSA downgrade chain-detectable)", "Server authentication sealing (ML-DSA-65 cert swap detectable)", "Cipher-suite binding (suite downgrade sealed at handshake time)", "Transcript integrity (session transcript immutable post-handshake)"] },
  { gp: "GP-#781", id: "SCPK-CR", patent: PATENT_781, icon: FileKey, color: "#A78BFA", family: "FAM-SC2",
    title: "Post-Quantum PKI Certificate Receipt", standard: "NIST FIPS 204 · NIST SP 800-57 Part 3 · RFC 5280",
    desc: "ML-DSA-65 certificate issuance, OCSP stapling, and revocation events sealed into a lifecycle chain.",
    claims: ["ML-DSA-65 cert binding (classical cert substitution detectable)", "Issuer non-repudiation (unauthorized issuance cannot be disavowed)", "Revocation sealing (revocation cannot be denied or backdated)", "OCSP staple binding (freshness of revocation status sealed at check)"] },
  { gp: "GP-#782", id: "SCEP-CR", patent: PATENT_782, icon: Server, color: "#34D399", family: "FAM-SC2",
    title: "Endpoint Protection Receipt", standard: "NIST FIPS 204 · TCG TPM 2.0 · IETF RFC 9334 RATS",
    desc: "TPM measurement log root + ML-DSA-65 device attestation + comms session join tag sealed together.",
    claims: ["TPM measurement binding (device software state at join is sealed)", "PQ device attestation (classical attestation substitution detectable)", "Session-join binding (which attested device joined is immutable)", "Software integrity binding (version mismatch between attestation and session detectable)"] },
  { gp: "GP-#783", id: "SCMR-CR", patent: PATENT_783, icon: Compass, color: "#F59E0B", family: "FAM-SC2",
    title: "Message Routing Sovereignty Receipt", standard: "CNSSI 1253 · STANAG 4406 · NSA CNSA 2.0",
    desc: "Zero-knowledge path sealing for classified message routing. Proves routing by a specific authority without revealing next-hop identities.",
    claims: ["Zero-knowledge path sealing (routing path auditable without exposing relays)", "Routing authority binding (unauthorized routing chain-detectable)", "Classification label sealing (label stripping during transit detectable)", "Transit count binding (unexpected relay insertion detectable)"] },
  { gp: "GP-#784", id: "SCQK-CR", patent: PATENT_784, icon: Atom, color: "#00E5FF", family: "FAM-SC2",
    title: "Quantum Key Distribution Bridge Receipt", standard: "ETSI GS QKD 014 · ITU-T Y.3800 · NIST FIPS 203",
    desc: "QKD channel ID + QKD key freshness + ML-KEM-768 encapsulation sealed under one hybrid session root.",
    claims: ["QKD-layer binding (physical-layer QKD bypass chain-detectable)", "PQ-layer binding (computational-layer PQ bypass detectable)", "Hybrid root sealing (session key cannot be derived from either layer alone)", "Freshness proof (stale QKD key replay detectable)"] },
  { gp: "GP-#785", id: "SCCP-CR", patent: PATENT_785, icon: ClipboardCheck, color: "#60A5FA", family: "FAM-SC2",
    title: "Comms Policy Compliance Receipt", standard: "CNSSI 1253 · EO 13526 · DoD 5200.01 · NSA CNSA 2.0",
    desc: "Subject clearance level + data classification + need-to-know authorization + policy rule set sealed per session.",
    claims: ["Clearance-level sealing (session opened above clearance chain-detectable)", "Classification binding (label downgrade during session detectable)", "Need-to-know sealing (unauthorized access sealed in policy chain)", "Policy version binding (sessions under superseded policy detectable)"] },
  { gp: "GP-#786", id: "SCIR-CR", patent: PATENT_786, icon: AlertOctagon, color: "#EF4444", family: "FAM-SC2",
    title: "Incident Response Comms Receipt", standard: "NIST SP 800-61 Rev 2 · CISA CIRCIA · NSA CNSA 2.0",
    desc: "Incident ID + channel activation authority + escalation tier + responder identity Merkle root sealed together.",
    claims: ["Incident binding (IR comms irrevocably linked to the incident record)", "Channel activation sealing (who activated the IR channel cannot be disavowed)", "Escalation chain (escalation sequence tamper-evident)", "Responder identity binding (retroactive responder additions detectable)"] },
  { gp: "GP-#787", id: "SCFW-CR", patent: PATENT_787, icon: RefreshCw, color: "#A78BFA", family: "FAM-SC2",
    title: "Forward Secrecy Window Receipt", standard: "NIST FIPS 203 · NIST SP 800-52 Rev 2 · NSA CNSA 2.0",
    desc: "Ephemeral key epoch count + deletion event Merkle root sealed across the full session lifecycle.",
    claims: ["Ephemeral-key epoch binding (missed rekeying epochs detectable)", "Deletion event sealing (retained ephemeral key diverges from chain)", "PQ algorithm binding (classical ephemeral key substitution detectable)", "Forward secrecy chain (complete enforcement history verifiable)"] },
  { gp: "GP-#788", id: "SCMS-CR", patent: PATENT_788, icon: Layers, color: "#34D399", family: "FAM-SC2",
    title: "Multi-Session Sovereignty Receipt", standard: "NIST SP 800-53 AU-12 · NATO STANAG 5048 · DoD 8523.01",
    desc: "Concurrent session Merkle root + operator ML-DSA-65 attestation + session count sealed per watch epoch.",
    claims: ["Concurrent session root (any missing-PQ session detectable against Merkle root)", "Operator identity binding (who attested the epoch cannot be disavowed)", "Session-count binding (undisclosed session in epoch chain-detectable)", "SOC/NOC chain ordering (full watch-period governance history verifiable)"] },
  { gp: "GP-#789", id: "SC2D-CR", patent: PATENT_789, icon: Globe, color: "#00FFC8", family: "FAM-SC2",
    title: "End-to-End PQC Sovereignty Declaration", standard: "NSA CNSA 2.0 · CNSSP-15 · ETSI GS QKD 014 · DoD 8523.01",
    desc: "Master cross-family declaration binding all 20 FAM-SC + FAM-SC2 + PGMS-CR chain roots under one E2E PQC receipt.",
    claims: ["Twenty-layer E2E binding (silent compromise of any layer detectable)", "Single-receipt E2E auditability (full PQC stack verified without per-layer access)", "Cross-family bridge (FAM-SC SCSD-CR and FAM-SC2 cryptographically linked)", "Declaration continuity (multi-year E2E PQC history in one verifiable chain)"] },
];

const INVENTIONS_ML = [
  { gp: "GP-#800", id: "MLLS-CR", patent: PATENT_800, icon: Link2, color: "#00E5FF", family: "FAM-ML",
    title: "Meeting Link Share Receipt", standard: "NIST FIPS 203/204 · RFC 7519 JWT · NSA CNSA 2.0",
    desc: "Seals host identity, invite token, expiry, domain policy, and capacity at link generation. Link forgery and expiry extension are chain-detectable.",
    claims: ["Host-identity binding (unauthorized link generation chain-detectable)", "Expiry sealing (link expiry cannot be retroactively extended)", "Domain-policy binding (join domain restriction committed — bypass detectable)", "Capacity sealing (max joins committed — over-capacity admits detectable)"] },
  { gp: "GP-#801", id: "MLJN-CR", patent: PATENT_801, icon: Users, color: "#00E5FF", family: "FAM-ML",
    title: "Participant Join Receipt", standard: "NIST FIPS 203/204 · NIST SP 800-63B AAL3 · NIST SP 800-53 AU-10",
    desc: "Identity committed at session-key binding moment. Ghost-joins, retroactive list manipulation, and device substitution are all chain-detectable.",
    claims: ["Identity-at-join (retroactive list manipulation detectable)", "Ghost-join prevention (join without valid ML-KEM-768 encapsulation chain-detectable)", "Link-provenance binding (specific MLLS-CR link used to join committed)", "Device attestation binding (device substitution mid-session chain-detectable)"] },
  { gp: "GP-#802", id: "MLAT-CR", patent: PATENT_802, icon: CheckCircle2, color: "#34D399", family: "FAM-ML",
    title: "Waiting Room Admit/Deny Receipt", standard: "NIST FIPS 204 ML-DSA · NIST SP 800-53 AC-3 · ISO/IEC 27001 A.9.1",
    desc: "Admitting authority identity and admit/deny decision sealed together. Unauthorized admit-by-proxy and retroactive status alteration are chain-detectable.",
    claims: ["Authority binding (who admitted or denied is committed)", "Decision immutability (admitted/denied status cannot be retroactively altered)", "Timestamp sealing (admit time committed — temporal manipulation detectable)", "Reason-code sealing (policy reason committed without exposing plaintext)"] },
  { gp: "GP-#803", id: "MLSC-CR", patent: PATENT_803, icon: Monitor, color: "#A78BFA", family: "FAM-ML",
    title: "Screen Share Authorization Receipt", standard: "NIST FIPS 204 ML-DSA · NIST SP 800-53 AU-10 · DoD Instruction 8523.01",
    desc: "Sharer identity, authorizing host, content type, and share duration committed at authorization. Unauthorized share initiation is chain-detectable.",
    claims: ["Sharer-identity binding (who shared committed — unauthorized share chain-detectable)", "Authorization binding (the authority who granted share permission committed)", "Content-type sealing (category committed without recording screen content)", "Duration sealing (share window cannot be retroactively lengthened or shortened)"] },
  { gp: "GP-#804", id: "MLRN-CR", patent: PATENT_804, icon: UserCheck, color: "#F59E0B", family: "FAM-ML",
    title: "Identity / Display-Name Binding Receipt", standard: "NIST FIPS 204 ML-DSA · NIST SP 800-63B AAL3 · NIST SP 800-53 IA-2",
    desc: "Display name bound to verified ML-DSA-65 identity at join and at every rename event. Impersonation and retroactive identity manipulation are chain-detectable.",
    claims: ["Identity-name binding (impersonation by display-name change chain-detectable)", "Rename event sealing (mid-session rename committed with timestamp)", "Non-repudiation (participant cannot deny presence)", "Multi-IdP binding (identity-provider substitution chain-detectable)"] },
  { gp: "GP-#805", id: "MLRC-CR", patent: PATENT_805, icon: Video, color: "#EF4444", family: "FAM-ML",
    title: "Recording Consent Receipt", standard: "NIST FIPS 203/204 · GDPR Art. 7 · CCPA § 1798.100 · NIST SP 800-53 AU-14",
    desc: "Each participant's consent decision sealed individually with timestamp. Recording cannot start before required consents are committed.",
    claims: ["Per-participant consent sealing (retroactive insertion chain-detectable)", "Consent-to-recording timing (recording cannot start before consents committed)", "Host-recorder binding (who initiated recording committed)", "Deny-consent immutability (DENY decision cannot be retroactively changed to GRANT)"] },
  { gp: "GP-#806", id: "MLBR-CR", patent: PATENT_806, icon: Layers, color: "#00E5FF", family: "FAM-ML",
    title: "Breakout Room Sovereignty Receipt", standard: "NIST FIPS 203 ML-KEM-768 · NIST SP 800-57 Part 1 · CNSSI 1253",
    desc: "Per-room ML-KEM-768 key isolated from main session. Participant assignment committed in Merkle root. Silent reassignment and cross-room eavesdropping chain-detectable.",
    claims: ["Per-room key isolation (main-session key compromise does not expose room content)", "Participant-assignment sealing (silent reassignment chain-detectable)", "Host-assignment binding (who created and assigned the room committed)", "Duration sealing (room open/close window tamper-evident)"] },
  { gp: "GP-#807", id: "MLCO-CR", patent: PATENT_807, icon: Key, color: "#A78BFA", family: "FAM-ML",
    title: "Co-Host Delegation Receipt", standard: "NIST FIPS 204 ML-DSA · NIST SP 800-53 AC-6 · NIST SP 800-162 ABAC",
    desc: "Delegation issuer, co-host identity, capability scope, and expiry committed at grant. Unauthorized privilege escalation and scope creep are chain-detectable.",
    claims: ["Host-identity binding (unauthorized co-host grant chain-detectable)", "Scope sealing (exact co-host capabilities committed — scope creep detectable)", "Expiry sealing (co-host authority cannot extend beyond committed window)", "Delegation non-repudiation (host cannot deny having granted co-host authority)"] },
  { gp: "GP-#808", id: "MLCL-CR", patent: PATENT_808, icon: Lock, color: "#34D399", family: "FAM-ML",
    title: "Meeting Closure Receipt", standard: "NIST FIPS 203/204 · NIST SP 800-53 AU-12 · ISO/IEC 27001",
    desc: "Closing authority, session duration, final participant count, and ejected participants sealed at closure. Post-session count manipulation and silent removal chain-detectable.",
    claims: ["Closing-authority binding (who ended the meeting committed — unauthorized termination detectable)", "Duration sealing (session length cannot be retroactively altered)", "Ejection sealing (removed participants committed — silent removal detectable)", "Final-count sealing (participant count at close tamper-evident)"] },
  { gp: "GP-#809", id: "MLSD-CR", patent: PATENT_809, icon: Shield, color: "#00E5FF", family: "FAM-ML",
    title: "Live Meeting Sovereignty Declaration", standard: "NIST FIPS 203/204 · NSA CNSA 2.0 · CNSSP-15 · NIST SP 800-53 AU-10",
    desc: "Master seal binding all 9 FAM-ML chain roots (MLLS/MLJN/MLAT/MLSC/MLRN/MLRC/MLBR/MLCO/MLCL). Full meeting governance posture verifiable from a single receipt.",
    claims: ["Nine-layer meeting binding (compromise of any governance layer detectable)", "Single-receipt meeting auditability (full FAM-ML posture without per-layer access)", "Session-hash binding (chains bound to specific meeting — reuse chain-detectable)", "Declaration continuity (mlsdTag chains across meetings — full daily history verifiable)"] },
];

const INVENTIONS_MB = [
  { gp: "GP-#810", id: "MBBG-CR", patent: PATENT_810, icon: Eye, color: "#00E5FF", family: "FAM-MB",
    title: "Virtual Background Governance Receipt", standard: "NIST FIPS 203/204 · W3C WebCrypto API · NIST SP 800-53 AU-10",
    desc: "Background content hash, type, and identity committed at pre-join selection. Retroactive background claims and silent mid-session swaps are chain-detectable.",
    claims: ["Pre-join background commitment (retroactive 'I had background X' claim chain-detectable)", "Mid-session change receipt (background swap creates new timestamped receipt)", "Identity-background binding (background spoof by impersonator chain-detectable)", "Session-key continuity (background commitment persists across ML-KEM-768 session)"] },
  { gp: "GP-#811", id: "MBBR-CR", patent: PATENT_811, icon: EyeOff, color: "#A78BFA", family: "FAM-MB",
    title: "Background Replace/Blur Policy Receipt", standard: "NIST FIPS 204 ML-DSA · NIST SP 800-53 AC-3 · NIST SP 800-53 CM-7",
    desc: "Host background policy tier sealed at meeting creation. Participant violations committed in receipt — no video capture required for policy audit.",
    claims: ["Host-policy commitment (background tier sealed at creation — retroactive policy change detectable)", "Participant-policy binding (out-of-policy join chain-detectable without video capture)", "Violation sealing (policy breach committed — denial of violation chain-detectable)", "Approved-image binding (exact approved background set committed via Merkle root)"] },
  { gp: "GP-#812", id: "MBWC-CR", patent: PATENT_812, icon: Globe, color: "#34D399", family: "FAM-MB",
    title: "WebCrypto Cross-Browser Consistency Receipt", standard: "NIST FIPS 203 ML-KEM-768 · W3C WebCrypto API Level 1 · NSA CNSA 2.0",
    desc: "Browser PQC implementation mode (native/WASM/hybrid), algorithm param fingerprint, and WASM module hash committed. Cross-browser parameter drift and downgrade attacks chain-detectable.",
    claims: ["Capability-attestation binding (NATIVE vs WASM substitution chain-detectable)", "Algorithm-param commitment (ML-KEM-768 parameter set sealed — cross-browser drift detectable)", "WASM-module binding (WASM polyfill hash committed — module substitution detectable)", "Cross-participant consistency (all receipts in session must commit to same algorithmParamFingerprint)"] },
  { gp: "GP-#813", id: "MBWF-CR", patent: PATENT_813, icon: Server, color: "#F59E0B", family: "FAM-MB",
    title: "WASM PQC Fallback Receipt", standard: "NIST FIPS 203 ML-KEM-768 · WebAssembly 2.0 · W3C Subresource Integrity",
    desc: "WASM module hash, PQC library version, fallback trigger reason, and key-gen timestamp committed before key generation. Module substitution chain-detectable.",
    claims: ["WASM-integrity binding (module hash committed before key generation — substitution chain-detectable)", "Fallback-reason sealing (why WASM was used committed — forced-downgrade attack evidence sealed)", "Library-version binding (PQC library version committed — silent library downgrade detectable)", "Keygen-timestamp sealing (TOCTOU substitution detectable)"] },
  { gp: "GP-#814", id: "MBKS-CR", patent: PATENT_814, icon: FileKey, color: "#60A5FA", family: "FAM-MB",
    title: "Cross-Browser Key Serialization Receipt", standard: "NIST FIPS 204 ML-DSA-65 · RFC 5480 · RFC 8410 · W3C WebCrypto API",
    desc: "ML-DSA-65 public key serialization format, SPKI bytes, and browser engine class committed. Cross-browser key-format attacks chain-detectable.",
    claims: ["Key-format binding (cross-browser key-format substitution chain-detectable)", "SPKI byte commitment (exact exported public key bytes committed — encoding attack detectable)", "Engine-class binding (browser engine class committed without UA disclosure)", "Export-timestamp sealing (post-export key substitution detectable)"] },
  { gp: "GP-#815", id: "MBPJ-CR", patent: PATENT_815, icon: UserCheck, color: "#00FFC8", family: "FAM-MB",
    title: "Pre-Join Identity Seal Receipt", standard: "NIST FIPS 203/204 · NIST SP 800-63B AAL3 · W3C WebAuthn L3",
    desc: "Lobby-entry state (identity, background MBBG-CR, browser MBWC-CR, device attestation) committed before session-key exchange. 'I never entered the meeting' is chain-detectable.",
    claims: ["Lobby-presence commitment (entering pre-join lobby irrevocably committed)", "Pre-join bundle binding (background + browser + device all committed before session-key exchange)", "Decision sealing (join/decline decision committed — retroactive attendance alteration detectable)", "Cross-chain continuity (MBPJ-CR references MBBG-CR and MBWC-CR — full pre-join state verifiable)"] },
  { gp: "GP-#816", id: "MBBC-CR", patent: PATENT_816, icon: Layers, color: "#EF4444", family: "FAM-MB",
    title: "Background Content Tier Governance Receipt", standard: "NIST FIPS 204 ML-DSA · NIST AI RMF 1.0 MAP-2 · NIST SP 800-53 AU-10",
    desc: "Background content tier (AI-generated / static / blur) and provider/AI model hash committed. AI-generated background provenance chain-detectable without video capture.",
    claims: ["Tier-provenance binding (AI vs static vs blur committed — retroactive provenance alteration detectable)", "AI-model binding (generation model committed — model substitution for policy evasion chain-detectable)", "Provider-source binding (background source library committed — unauthorized source detectable)", "Enterprise-tier enforcement (policy requiring specific tier sealed per participant)"] },
  { gp: "GP-#817", id: "MBCB-CR", patent: PATENT_817, icon: ArrowLeftRight, color: "#00E5FF", family: "FAM-MB",
    title: "Cross-Browser Session Handshake Receipt", standard: "NIST FIPS 203 ML-KEM-768 · RFC 9180 HPKE · W3C WebCrypto API · NSA CNSA 2.0",
    desc: "Both participants' capability receipts and algorithm negotiation transcript committed in one handshake receipt. MITM downgrade across browsers chain-detectable.",
    claims: ["Cross-browser handshake binding (browser-asymmetric downgrade attack chain-detectable)", "Algorithm-negotiation sealing (forced-downgrade via negotiation manipulation detectable)", "KEM-ciphertext commitment (ML-KEM-768 ciphertext root committed without secret exposure)", "Cross-pair verifiability (auditor verifies cross-browser PQC handshake without shared key access)"] },
  { gp: "GP-#818", id: "MBPA-CR", patent: PATENT_818, icon: Atom, color: "#A78BFA", family: "FAM-MB",
    title: "PQC Parameter Agreement Receipt", standard: "NIST FIPS 203/204 · NSA CNSA 2.0 · IETF TLS 1.3 RFC 8446 · CNSSP-15",
    desc: "All participant capabilities committed to one agreed ML-KEM-768/ML-DSA-65 parameter set. Per-participant downgrade (e.g. ML-KEM-512) chain-detectable from session receipt.",
    claims: ["Session-wide param agreement (per-participant downgrade chain-detectable from session receipt)", "KEM-suite sealing (agreed ML-KEM security level committed — downgrade to ML-KEM-512 detectable)", "DSA-suite sealing (agreed ML-DSA parameter set committed — signature-scheme downgrade detectable)", "Negotiation-transcript binding (post-negotiation param substitution chain-detectable)"] },
  { gp: "GP-#819", id: "MBSD-CR", patent: PATENT_819, icon: Shield, color: "#00E5FF", family: "FAM-MB",
    title: "Meeting Browser & Background Sovereignty Declaration", standard: "NIST FIPS 203/204 · NSA CNSA 2.0 · CNSSP-15 · W3C WebCrypto API",
    desc: "Master seal binding all 9 FAM-MB capability receipts (MBBG/MBBR/MBWC/MBWF/MBKS/MBPJ/MBBC/MBCB/MBPA). Full cross-browser + background governance posture verifiable from one receipt.",
    claims: ["Nine-layer browser/background binding (compromise of any layer chain-detectable)", "Single-receipt cross-browser auditability (full FAM-MB posture without per-layer access)", "Session-level binding (all 9 chains bound to specific meeting instance)", "Declaration continuity (MBSD-CR chains across meetings — full background governance history verifiable)"] },
];

const INVENTIONS_CI = [
  { gp: "GP-#820", id: "CILS-CR", patent: PATENT_820, icon: Calendar, color: "#60A5FA", family: "FAM-CI",
    title: "Calendar Invite Link Sovereignty", standard: "RFC 5545 iCalendar · NIST SP 800-53 AU-10 · FIPS 180-4",
    desc: "Every calendar invite sealed with host identity, attendee list hash, and proposed time range — invite content manipulation after issuance is chain-detectable.",
    claims: ["Invite-content binding (post-issue attendee list or link manipulation chain-detectable)", "Amendment chain (each attendee addition produces a new CILS-CR chained to prior receipt)", "Host identity attestation (invite provenance bound to issuer UUID at creation time)", "Cross-platform delivery (receipt embedded in Google Cal / Outlook / .ics without modification)"] },
  { gp: "GP-#821", id: "CIRA-CR", patent: PATENT_821, icon: UserCheck, color: "#34D399", family: "FAM-CI",
    title: "Invite RSVP Audit Receipt", standard: "RFC 5545 · NIST SP 800-53 AU-10 · GDPR Art. 5(1)(f)",
    desc: "Each attendee accept / tentative / decline response sealed as a CIRA-CR receipt chained to the invite's CILS-CR root — tamper-evident attendance ledger before the meeting starts.",
    claims: ["Per-attendee RSVP sealing (status + timestamp bound to CILS-CR parent)", "Quorum indicator (CIRA-CR receipts aggregate to confirmed/total ratio)", "Response-time chain (RSVP order and timing auditable from receipt sequence)", "Late-response detection (RSVP received after meeting start flagged in audit trail)"] },
  { gp: "GP-#822", id: "CIST-CR", patent: PATENT_822, icon: Clock, color: "#F59E0B", family: "FAM-CI",
    title: "Schedule Time Sovereignty Receipt", standard: "IANA TZDB · RFC 5545 · NIST SP 800-53 AU-10",
    desc: "Proposed meeting time sealed with UTC epoch, IANA timezone, UTC offset, and DST flag — calendar ambiguity attacks and silent timezone drift are chain-detectable.",
    claims: ["Timezone-anchored sealing (DST-aware UTC epoch prevents calendar ambiguity attacks)", "Multi-calendar consistency (receipt resolves to same instant across all calendar systems)", "Duration binding (meeting length committed at scheduling time — post-issue extension detectable)", "Reschedule chaining (each time change chains a new CIST-CR to prior receipt)"] },
  { gp: "GP-#823", id: "CIRE-CR", patent: PATENT_823, icon: RefreshCw, color: "#A78BFA", family: "FAM-CI",
    title: "Recurring Meeting Epoch Chain", standard: "RFC 5545 RRULE · NIST SP 800-53 AU-10 · FIPS 180-4",
    desc: "Each occurrence of a recurring series sealed with its index, series UUID, and previous-occurrence root — unauthorized insertion or deletion of any instance detectable by chain gap analysis.",
    claims: ["Series-root binding (occurrence index + series UUID committed in every receipt)", "Gap detection (missing or inserted occurrence chain-detectable across series history)", "Occurrence tombstoning (deletions recorded as tombstone CIRE-CR maintaining chain continuity)", "Cross-occurrence audit (full series history verifiable from series-root receipt alone)"] },
  { gp: "GP-#824", id: "CIAT-CR", patent: PATENT_824, icon: Key, color: "#00FFC8", family: "FAM-CI",
    title: "Attendee Admission Token Receipt", standard: "NIST SP 800-63B · FIPS 180-4 · RFC 7519",
    desc: "Calendar-confirmed attendees receive single-use, time-bounded CIAT tokens sealed to their RSVP receipt — meeting room verifies token commitment on entry, rejecting unconfirmed participants.",
    claims: ["Calendar-to-room bridge (CIAT token links RSVP receipt to room admission)", "Single-use enforcement (token consumption chained to CIAT-CR — reuse detectable)", "Expiry binding (token lifetime committed at issue — expired tokens chain-rejected)", "Unauthorized-join detection (room entry without valid CIAT-CR flagged in audit trail)"] },
  { gp: "GP-#825", id: "CIRM-CR", patent: PATENT_825, icon: ArrowLeftRight, color: "#EF4444", family: "FAM-CI",
    title: "Reschedule Modification Receipt", standard: "RFC 5545 · NIST SP 800-53 CM-3, AU-10",
    desc: "Meeting time changes sealed with before/after CIST-CR roots and actor identity — all attendees issued updated CILS-CR receipts chaining the CIRM-CR reschedule event.",
    claims: ["Before/after state binding (original and new CIST-CR roots committed in CIRM-CR)", "Actor attestation (rescheduling identity hash bound — unauthorized reschedule detectable)", "Attendee notification chain (all RSVP'd attendees issued updated CILS-CR chaining CIRM-CR)", "Unauthorized-reschedule audit (failed reschedule attempts recorded as rejected-modification events)"] },
  { gp: "GP-#826", id: "CICB-CR", patent: PATENT_826, icon: Globe, color: "#60A5FA", family: "FAM-CI",
    title: "Cross-Calendar Bridge Receipt", standard: "RFC 4791 CalDAV · RFC 5545 · NIST SP 800-53 AU-10",
    desc: "Unified governance receipt issued regardless of calendar platform (Google, Outlook, Apple, CalDAV) — heterogeneous ecosystem attendance chains are always complete and platform-attributed.",
    claims: ["Platform normalization (Google/Outlook/Apple/CalDAV RSVP signals unified to canonical receipt)", "Platform provenance (receipt attributes each attendance event to its source calendar system)", "Ecosystem completeness (audit chain complete even when attendees span heterogeneous calendars)", "Adapter isolation (per-platform adapter failure does not corrupt canonical CICB-CR chain)"] },
  { gp: "GP-#827", id: "CICC-CR", patent: PATENT_827, icon: ClipboardCheck, color: "#34D399", family: "FAM-CI",
    title: "Calendar Compliance Attestation Receipt", standard: "NIST SP 800-53 PL-2, AU-10 · ISO/IEC 27001 A.6.1.1",
    desc: "Meeting sealed against organizational time policies (advance notice, duration, quorum, blocked windows) — compliance verdict committed at scheduling and re-evaluated at each policy change.",
    claims: ["Policy-set binding (advance notice, duration, quorum, and blocked window rules all committed)", "Scheduling-time attestation (compliance verdict sealed before invite is sent)", "Policy-delta chaining (policy updates trigger re-evaluation chained to prior CICC-CR)", "Waiver tracking (policy exceptions sealed as WAIVER receipts with authorizer identity)"] },
  { gp: "GP-#828", id: "CIAG-CR", patent: PATENT_828, icon: Bot, color: "#F59E0B", family: "FAM-CI",
    title: "AI Meeting Summary Governance Receipt", standard: "NIST AI RMF 1.0 · EU AI Act Art. 13 · NIST SP 800-53 AU-10",
    desc: "AI-generated meeting notes sealed to the live session's CRTA sovereignty root — tamper-evident link between the recorded governance chain and the downstream AI-produced deliverable.",
    claims: ["Summary-to-session binding (AI summary hash chained to MLSD-CR sovereignty root)", "Model provenance (AI model identifier committed — summary re-generation detectable)", "Amendment chain (summary revisions produce amendment receipts chained to CIAG-CR)", "Cross-compliance bridge (CIAG-CR cross-referenced to EU AI Act Art. 13 transparency obligations)"] },
  { gp: "GP-#829", id: "CISD-CR", patent: PATENT_829, icon: Shield, color: "#00E5FF", family: "FAM-CI",
    title: "Calendar & Invite Sovereignty Declaration", standard: "NIST SP 800-53 AU-10, PL-2 · FIPS 180-4 · RFC 5545",
    desc: "Master seal binding all 9 FAM-CI receipt roots (CILS/CIRA/CIST/CIRE/CIAT/CIRM/CICB/CICC/CIAG) — entire invite lifecycle from calendar creation through AI summary verifiable from one receipt.",
    claims: ["Nine-layer invite binding (compromise of any lifecycle layer chain-detectable from master receipt)", "Cross-family linkage (CISD-CR cross-referenced to MLSD-CR and MBSD-CR for complete meeting bundle)", "Session-indexed storage (CISD-CR persisted in governance evidence store indexed by room ID)", "Declaration continuity (CISD-CR chains across meetings — full invite governance history verifiable)"] },
];

const INVENTIONS_AG = [
  { gp: "GP-#830", id: "AGTR-CR", patent: PATENT_830, icon: Mic, color: "#60A5FA", family: "FAM-AG",
    title: "AI Transcript Sovereignty Receipt", standard: "NIST AI RMF 1.0 · EU AI Act Art. 13 · NIST SP 800-53 AU-10 · FIPS 180-4",
    desc: "Every AI-generated utterance sealed with speaker identity hash, timestamp epoch, and session root — transcript fabrication or post-session editing is chain-detectable.",
    claims: ["Per-utterance sealing (speaker ID + text hash + session epoch committed per utterance)", "Session binding (every AGTR-CR chains to the session MLSD-CR sovereignty root)", "Fabrication detection (post-session utterance insertion detectable by chain gap)", "Speaker-attributed audit (full session transcript auditable per-speaker from single root)"] },
  { gp: "GP-#831", id: "AGSP-CR", patent: PATENT_831, icon: Users, color: "#34D399", family: "FAM-AG",
    title: "Speaker Profile Attestation", standard: "NIST SP 800-63B · FIPS 180-4 · ISO/IEC 27001 A.9",
    desc: "Each participant's voice profile bound to their admission token (CIAT-CR) and sealed as AGSP-CR — speaker misattribution in AI transcripts is chain-refutable.",
    claims: ["Identity-to-voice binding (admission token hash + voice profile UUID committed)", "Cross-session continuity (AGSP-CR chains across recurring series via CIRE-CR linkage)", "Profile update chain (voice profile changes produce amendment receipts)", "Misattribution audit (transcript speaker disagreement chain-refutable from AGSP-CR)"] },
  { gp: "GP-#832", id: "AGSU-CR", patent: PATENT_832, icon: FileText, color: "#A78BFA", family: "FAM-AG",
    title: "AI Summary Governance Receipt", standard: "NIST AI RMF 1.0 GOVERN 1.1 · EU AI Act Art. 13 · NIST SP 800-53 AU-10",
    desc: "AI summaries sealed to both the full transcript root (AGTR-CR) and session sovereignty root (MLSD-CR) — summary drift from the recorded meeting is chain-detectable.",
    claims: ["Transcript-to-summary binding (summary hash chained to AGTR-CR root)", "Model provenance (AI model version + temperature committed — re-generation produces divergence receipt)", "Amendment chain (human corrections to AI summary produce AGSU-CR amendment receipts)", "Regulatory disclosure bridge (cross-referenced to EU AI Act Art. 13 transparency log)"] },
  { gp: "GP-#833", id: "AGAI-CR", patent: PATENT_833, icon: ClipboardCheck, color: "#F59E0B", family: "FAM-AG",
    title: "Action Item Chain Receipt", standard: "NIST SP 800-53 PM-15, AU-10 · ISO/IEC 27001 A.6.1.1",
    desc: "AI-extracted action items sealed with owner identity hash, due date epoch, and parent transcript receipt — tampering or unauthorized reassignment is chain-detectable.",
    claims: ["Owner-to-item binding (assignee identity hash + due epoch committed per item)", "Parent linkage (AGAI-CR chains to the utterance AGTR-CR that generated the item)", "Status update chain (completion and reassignment events chain to original AGAI-CR)", "Audit export (full action item governance history exportable from single root)"] },
  { gp: "GP-#834", id: "AGKW-CR", patent: PATENT_834, icon: AlertTriangle, color: "#EF4444", family: "FAM-AG",
    title: "Keyword Compliance Monitor Receipt", standard: "NIST SP 800-53 SI-12, AU-10 · GDPR Art. 5 · HIPAA § 164.312",
    desc: "Regulated keyword detections (PII, PHI, financial terms) sealed in real-time AGKW-CR receipts — post-session compliance disputes are resoluble from the immutable detection chain.",
    claims: ["Real-time sealing (keyword detection sealed within 500ms — timing auditable)", "Keyword-class attestation (PII/PHI/financial classification committed per detection)", "Policy-version binding (compliance rule set version committed — policy drift detectable)", "Redaction audit (redaction events produce tombstone receipts maintaining chain)"] },
  { gp: "GP-#835", id: "AGRT-CR", patent: PATENT_835, icon: Zap, color: "#00FFC8", family: "FAM-AG",
    title: "Real-Time Transcription Gate Receipt", standard: "NIST SP 800-53 AC-17, AU-10 · FIPS 180-4",
    desc: "Transcription pipeline's active status sealed as AGRT-CR receipts every 30 seconds — gaps in the gate chain indicate unauthorized AI-off intervals.",
    claims: ["Periodic liveness sealing (AGRT-CR emitted every 30s — gap width detects AI-off intervals)", "Model-state binding (transcription model load state committed — model swap detectable)", "Latency attestation (per-segment inference latency committed — SLA compliance provable)", "Failure-mode receipts (transcription errors produce typed failure events in chain)"] },
  { gp: "GP-#836", id: "AGPV-CR", patent: PATENT_836, icon: Lock, color: "#60A5FA", family: "FAM-AG",
    title: "Privacy Vault Attestation Receipt", standard: "GDPR Art. 25 · HIPAA § 164.312 · NIST SP 800-53 AC-3, SC-28",
    desc: "Transcript data classified by privacy tier (public / confidential / PHI) and sealed into access-controlled vaults — cross-tier transcript leakage is chain-detectable.",
    claims: ["Privacy-tier sealing (transcript segments classified per tier at capture time)", "Vault access chain (read operations on vaulted transcript produce AGPV-CR access receipts)", "Retention binding (vault expiry epoch committed — purge compliance provable)", "Cross-tier leak detection (segment crossing privacy boundaries produces anomaly receipt)"] },
  { gp: "GP-#837", id: "AGCL-CR", patent: PATENT_837, icon: AlertOctagon, color: "#F59E0B", family: "FAM-AG",
    title: "AI Claim Liability Receipt", standard: "EU AI Act Art. 13, 14 · NIST AI RMF MAP 1.5 · NIST SP 800-53 AU-10",
    desc: "Every AI-generated factual or advisory statement sealed with a confidence score and model citation — liability disputes over AI outputs are chain-resolvable.",
    claims: ["Confidence-score binding (model confidence committed per AI claim)", "Model citation (model identifier + version committed — AI output attributable to specific state)", "Retraction chain (AI claim corrections produce retraction receipts chaining AGCL-CR)", "Cross-compliance citation (cross-referenced to EU AI Act Art. 14 human oversight log)"] },
  { gp: "GP-#838", id: "AGEX-CR", patent: PATENT_838, icon: Globe, color: "#34D399", family: "FAM-AG",
    title: "Export Chain Receipt", standard: "NIST SP 800-53 AU-9 · GDPR Art. 20 · ISO/IEC 27001 A.13",
    desc: "Each transcript or summary export sealed with recipient identity, export format, and privacy-tier attestation — unauthorized transcript exfiltration is chain-detectable.",
    claims: ["Recipient binding (export target identity hash committed)", "Format attestation (format committed — content stripping detectable)", "Privacy-tier carry-forward (AGPV-CR tier committed in export receipt)", "Export-count chain (sequential export receipts — bulk exfiltration volume auditable)"] },
  { gp: "GP-#839", id: "AGSD-CR", patent: PATENT_839, icon: Shield, color: "#00E5FF", family: "FAM-AG",
    title: "AI Governance Sovereignty Declaration", standard: "NIST AI RMF 1.0 · EU AI Act Art. 13 · NIST SP 800-53 AU-10",
    desc: "Master seal binding all 9 FAM-AG receipt roots — entire AI governance lifecycle from transcript capture through export verifiable from a single AGSD-CR root.",
    claims: ["Nine-layer AI binding (AGTR/AGSP/AGSU/AGAI/AGKW/AGRT/AGPV/AGCL/AGEX roots committed)", "Cross-family linkage (cross-referenced to CISD-CR and MLSD-CR for complete meeting AI bundle)", "Regulatory attestation (embeds NIST AI RMF and EU AI Act compliance assertions)", "Continuous governance (chains across meeting series — AI governance history fully auditable)"] },
];

const INVENTIONS_RC = [
  { gp: "GP-#840", id: "RCRK-CR", patent: PATENT_840, icon: Key, color: "#F59E0B", family: "FAM-RC",
    title: "Recording Key Sovereignty Receipt", standard: "NIST SP 800-53 SC-12, SC-28 · FIPS 140-3 · FIPS 180-4",
    desc: "The symmetric key used to encrypt every meeting recording sealed as RCRK-CR at record-start — key rotation, compromise, and escrow events all chain to the original recording root.",
    claims: ["Key-at-record binding (encryption key hash committed before first byte recorded)", "Rotation chain (key rotation events chain to original RCRK-CR — gap = unauthorized re-key)", "Escrow attestation (escrow key delivery to compliance officer sealed as RCRK-CR variant)", "FIPS mode binding (FIPS 140-3 validated cipher mode committed — downgrade detectable)"] },
  { gp: "GP-#841", id: "RCCC-CR", patent: PATENT_841, icon: Layers, color: "#34D399", family: "FAM-RC",
    title: "Custody Chain Certificate", standard: "NIST SP 800-53 AU-10 · ISO/IEC 27001 A.12.4 · FRE 901",
    desc: "Unbroken chain of custody from recording start through every storage tier (RAM→disk→archive) sealed as RCCC-CR — recording admissibility in legal proceedings chain-provable.",
    claims: ["Tier-transition sealing (RCCC-CR emitted at each storage tier transition — gap = tampering window)", "Integrity re-verification (each tier transition includes hash-chain re-verify of prior segment)", "Legal admissibility attestation (RCCC-CR chain satisfies FRE 901 authentication foundation)", "Multi-custodian support (co-custodian identity hashes committed — shared custody provable)"] },
  { gp: "GP-#842", id: "RCAR-CR", patent: PATENT_842, icon: Users, color: "#A78BFA", family: "FAM-RC",
    title: "Access Rights Attestation Receipt", standard: "NIST SP 800-53 AC-3, AU-10 · GDPR Art. 25 · ISO/IEC 27001 A.9",
    desc: "Access control list sealed at recording start and at every policy change — unauthorized viewer access is chain-detectable regardless of downstream ACL drift.",
    claims: ["ACL-at-record binding (authorized viewer list hash committed before first byte recorded)", "Policy-change chain (ACL updates produce RCAR-CR amendments chained to original receipt)", "Access event sealing (each recording playback produces RCAR-CR access receipt)", "Unauthorized-access audit (playback without valid RCAR-CR token flagged in chain)"] },
  { gp: "GP-#843", id: "RCRP-CR", patent: PATENT_843, icon: Clock, color: "#60A5FA", family: "FAM-RC",
    title: "Retention Policy Receipt", standard: "NIST SP 800-53 SI-12 · GDPR Art. 5(1)(e) · HIPAA § 164.530(j)",
    desc: "Retention schedule (minimum hold, maximum hold, legal hold flag) sealed at recording start — premature deletion and legal-hold violations are chain-detectable.",
    claims: ["Retention-at-record binding (min/max hold epochs + legal-hold flag committed)", "Legal-hold chain (legal hold activation and release each produce RCRP-CR events)", "Purge compliance gate (deletion blocked without valid RCRP-CR purge authorization)", "Retention-policy audit (full retention lifecycle provable from single RCRP-CR root)"] },
  { gp: "GP-#844", id: "RCWA-CR", patent: PATENT_844, icon: FileKey, color: "#EF4444", family: "FAM-RC",
    title: "Watermark Anchor Receipt", standard: "NIST SP 800-53 AU-10 · ISO/IEC 27001 A.13 · FIPS 180-4",
    desc: "Per-viewer invisible watermark baked into every recording playback and its hash sealed as RCWA-CR — leak source attribution provable from watermark recovery alone.",
    claims: ["Per-viewer watermark binding (viewer identity hash encoded in watermark at playback time)", "Watermark-receipt linkage (watermark payload hash committed in RCWA-CR)", "Leak attribution (recovered watermark cross-references RCWA-CR → viewer identity)", "Tamper-resistant encoding (watermark survives format conversion — RCWA-CR covers re-encoded derivatives)"] },
  { gp: "GP-#845", id: "RCTR-CR", patent: PATENT_845, icon: Link2, color: "#00FFC8", family: "FAM-RC",
    title: "Transcript-Recording Bind Receipt", standard: "NIST SP 800-53 AU-10 · FIPS 180-4 · NIST AI RMF 1.0",
    desc: "Recording root hash and AI transcript root hash (AGTR-CR) bound in a single RCTR-CR receipt — divergence between recording content and AI-generated transcript is chain-detectable.",
    claims: ["Dual-root binding (recording hash + AGTR-CR root committed in same RCTR-CR)", "Content-transcript sync (transcript segment timestamps cross-referenced to recording byte offsets)", "Divergence detection (transcript revision without matching recording edit chain-detectable)", "Cross-family audit (RCTR-CR bridges FAM-RC and FAM-AG for unified evidence submission)"] },
  { gp: "GP-#846", id: "RCEX-CR", patent: PATENT_846, icon: Globe, color: "#A78BFA", family: "FAM-RC",
    title: "Export Compliance Receipt", standard: "NIST SP 800-53 AU-9 · GDPR Art. 20 · ITAR 22 CFR 120",
    desc: "Recording exports sealed with recipient identity, export jurisdiction, and format attestation — ITAR, GDPR, and HIPAA export obligations provable from RCEX-CR chain.",
    claims: ["Recipient-jurisdiction binding (export target identity + jurisdiction committed)", "Format attestation (export codec + quality committed — downgrade detectable)", "Regulatory overlay (ITAR/GDPR/HIPAA export classification committed per export)", "Export-count chain (sequential receipts — bulk exfiltration volume auditable per jurisdiction)"] },
  { gp: "GP-#847", id: "RCPU-CR", patent: PATENT_847, icon: AlertTriangle, color: "#F59E0B", family: "FAM-RC",
    title: "Purge Audit Receipt", standard: "NIST SP 800-53 MP-6, AU-10 · GDPR Art. 17 · HIPAA § 164.530(j)",
    desc: "Secure deletion events sealed as RCPU-CR receipts with policy authorization, wipe method, and post-wipe verification hash — purge compliance under GDPR right-to-erasure and HIPAA is chain-provable.",
    claims: ["Policy-gated deletion (purge blocked without RCRP-CR retention authorization)", "Wipe-method attestation (DoD 5220.22-M or NIST 800-88 method committed per purge)", "Post-wipe verification (storage sector verification hash committed — incomplete wipe detectable)", "Right-to-erasure bridge (RCPU-CR satisfies GDPR Art. 17 erasure verification requirement)"] },
  { gp: "GP-#848", id: "RCCO-CR", patent: PATENT_848, icon: ClipboardCheck, color: "#34D399", family: "FAM-RC",
    title: "Compliance Overlay Receipt", standard: "HIPAA § 164.312 · FINRA Rule 4511 · MiFID II Art. 16 · GDPR Art. 5",
    desc: "Recording sealed against the active regulatory overlay (HIPAA / FINRA / MiFID II / GDPR) at record-start — multi-jurisdictional compliance posture locked in from first byte.",
    claims: ["Regulatory-at-record binding (active overlay version committed before recording starts)", "Overlay-update chain (regulatory rule updates trigger RCCO-CR re-attestation)", "Multi-jurisdiction support (overlapping HIPAA + FINRA + GDPR layers each committed)", "Compliance posture audit (full regulatory lifecycle provable from RCCO-CR chain)"] },
  { gp: "GP-#849", id: "RCSD-CR", patent: PATENT_849, icon: Shield, color: "#00E5FF", family: "FAM-RC",
    title: "Recording Sovereignty Declaration", standard: "NIST SP 800-53 AU-10, PL-2 · FIPS 180-4 · GDPR Art. 5",
    desc: "Master seal binding all 9 FAM-RC receipt roots — entire recording lifecycle from key issuance through purge verifiable from a single RCSD-CR root receipt.",
    claims: ["Nine-layer recording binding (RCRK/RCCC/RCAR/RCRP/RCWA/RCTR/RCEX/RCPU/RCCO roots committed)", "Cross-family linkage (cross-referenced to AGSD-CR, MLSD-CR, and CISD-CR for complete meeting bundle)", "Legal-grade declaration (RCSD-CR satisfies evidence chain requirements for litigation hold)", "Continuous compliance (chains across sessions — full recording governance history auditable)"] },
];

const INVENTIONS_ME = [
  { gp: "GP-#850", id: "MEIN-CR", patent: PATENT_850, icon: Mail, color: "#34D399", family: "FAM-ME",
    title: "Meeting Invite Email Notification Receipt", standard: "CAN-SPAM Act · NIST SP 800-53 AU-10 · RFC 5321 SMTP",
    desc: "CRTA-sealed receipt for every meeting invite email dispatched — attendee list, room link, and dispatch timestamp committed before delivery. Retroactive attendee modification is chain-detectable.",
    claims: ["Attendee-at-dispatch binding (recipient list hash committed before email sent)", "Room-link sealing (meet link committed — link swap post-dispatch detectable)", "Dispatch-time binding (timestamp sealed — pre-dated invite detectable)", "Chain linkage (MEIN-CR cross-references CILS-CR invite chain)"] },
  { gp: "GP-#851", id: "MERR-CR", patent: PATENT_851, icon: Users, color: "#60A5FA", family: "FAM-ME",
    title: "RSVP Response Receipt", standard: "RFC 5546 iCalendar ITIP · NIST SP 800-53 AU-2",
    desc: "Per-attendee RSVP accept/decline/tentative status sealed as MERR-CR bound to the MEIN-CR invite chain — forged RSVP status diverges from chain and is detectable at verification.",
    claims: ["Status-at-response binding (accept/decline/tentative committed at response time)", "Attendee identity binding (respondent identity hash committed)", "Chain linkage (MERR-CR bound to originating MEIN-CR)", "Multi-response chain (re-responses chain to prior MERR-CR — retroactive status change detectable)"] },
  { gp: "GP-#852", id: "MERS-CR", patent: PATENT_852, icon: Disc, color: "#F59E0B", family: "FAM-ME",
    title: "Recording Sealed Email Receipt", standard: "NIST SP 800-53 AU-10 · GDPR Art. 5 · NIST SP 800-171 3.3.1",
    desc: "Email notification dispatched when RCRK-CR recording seal is complete, bound to the recording key sovereignty receipt — recording and notification form an irrevocable chain.",
    claims: ["Recording-notification binding (RCRK-CR root committed in MERS-CR tag)", "Recipient-set sealing (notification recipients committed at dispatch — silent exclusion detectable)", "Custody linkage (MERS-CR cross-references RCCO-CR compliance overlay)", "Auto-dispatch gate (notification triggered on RCRK-CR seal event — dispatch gap auditable)"] },
  { gp: "GP-#853", id: "MESU-CR", patent: PATENT_853, icon: FileText, color: "#A78BFA", family: "FAM-ME",
    title: "AI Summary Distribution Receipt", standard: "NIST AI RMF 1.0 · EU AI Act Art. 13 · NIST SP 800-53 AU-10",
    desc: "CRTA-sealed receipt governing email distribution of AI meeting summaries — summary content hash committed at dispatch, post-distribution tampering chain-detectable.",
    claims: ["Summary-content binding (AI summary hash committed before email dispatch)", "AGSU-CR linkage (MESU-CR bound to AI summary chain root)", "Recipient-set sealing (distribution list committed — silent exclusion detectable)", "Post-dispatch integrity (delivered content verifiable against MESU-CR hash)"] },
  { gp: "GP-#854", id: "MEAI-CR", patent: PATENT_854, icon: CheckCircle2, color: "#34D399", family: "FAM-ME",
    title: "Action Item Email Assignment Chain", standard: "NIST SP 800-53 PL-2 · NIST SP 800-171 3.3.1 · ISO 27001 A.6.1.1",
    desc: "Per-action-item email assignment sealed with assignee identity, due date, and AGAI-CR parent chain — silent re-assignment cannot occur without chain divergence.",
    claims: ["Assignee-at-dispatch binding (assignee identity hash committed per action item)", "Due-date sealing (deadline committed — retroactive extension detectable)", "AGAI-CR linkage (each MEAI-CR bound to originating action item receipt)", "Chain ordering (MEAI-CR chain enforces sequential assignment accountability)"] },
  { gp: "GP-#855", id: "MEKW-CR", patent: PATENT_855, icon: AlertTriangle, color: "#EF4444", family: "FAM-ME",
    title: "Compliance Keyword Alert Email", standard: "NIST SP 800-53 AU-6 · CMMC Level 2 AC.2.006 · EU AI Act Art. 9",
    desc: "Compliance keyword alert emails sealed with the AGKW-CR keyword chain root and specific transcript segment — false-positive denial prevented by binding alert to exact trigger.",
    claims: ["Trigger-segment binding (transcript segment that fired alert committed in MEKW-CR)", "AGKW-CR linkage (MEKW-CR bound to keyword compliance chain root)", "Recipient-set sealing (compliance officer recipients committed at dispatch)", "Alert-chain ordering (sequential MEKW-CR chain — alert suppression gap detectable)"] },
  { gp: "GP-#856", id: "MERC-CR", patent: PATENT_856, icon: HardDrive, color: "#00E5FF", family: "FAM-ME",
    title: "Recording Custody Email Chain", standard: "NIST SP 800-53 AU-9 · Federal Rules of Evidence 901(b)(9) · GDPR Art. 5",
    desc: "Email receipt for every recording custody transfer, carrying the RCCC-CR custody chain root — the full chain of custody is reconstructable from email headers alone.",
    claims: ["Custody-transfer binding (RCCC-CR root committed in transfer email)", "Custodian identity sealing (transferor and transferee identity hashes committed)", "Transfer-reason binding (custody transfer reason committed — unauthorized transfer detectable)", "Header-reconstruction (MERC-CR tag embedded in email header for standalone verification)"] },
  { gp: "GP-#857", id: "MEPH-CR", patent: PATENT_857, icon: ArrowLeftRight, color: "#60A5FA", family: "FAM-ME",
    title: "Post-Meeting Handoff Email Receipt", standard: "NIST SP 800-53 PL-2 · IETF RFC 5545 iCalendar · ISO 27001 A.6.1",
    desc: "Post-meeting workflow handoff emails sealed with MLSD-CR sovereignty close — tamper-evident bridge between the meeting chain and the downstream workflow record.",
    claims: ["MLSD-CR bridge (MEPH-CR bound to meeting sovereignty declaration close)", "Handoff-target sealing (next workflow owner identity committed at dispatch)", "Summary-reference binding (summary artifact hash committed in handoff email)", "Workflow-chain linkage (MEPH-CR creates irrevocable join between meeting and follow-on chain)"] },
  { gp: "GP-#858", id: "MEPU-CR", patent: PATENT_858, icon: AlertOctagon, color: "#F59E0B", family: "FAM-ME",
    title: "Purge Notification Email Receipt", standard: "GDPR Art. 17 · NIST SP 800-53 SI-12 · CCPA § 1798.105",
    desc: "Compliance purge notification emails sealed with RCPU-CR audit receipt — irrevocable audit trail proving purge notification was dispatched before data deletion.",
    claims: ["Pre-deletion dispatch proof (MEPU-CR sealed before purge command issued)", "RCPU-CR linkage (purge notification bound to purge audit receipt chain)", "Recipient-set sealing (compliance officer notification list committed at dispatch)", "Regulatory binding (GDPR/CCPA right-to-erasure compliance provable from MEPU-CR chain)"] },
  { gp: "GP-#859", id: "MESD-CR", patent: PATENT_859, icon: Shield, color: "#34D399", family: "FAM-ME",
    title: "Meeting Email Sovereignty Declaration", standard: "GDPR Art. 5 · NIST SP 800-53 AU-10 · CAN-SPAM · RFC 5321",
    desc: "Top-level email governance sovereignty declaration binding all 9 FAM-ME receipt roots — complete meeting email lifecycle verifiable from a single MESD-CR with cross-references to AGSD-CR, RCSD-CR, MLSD-CR, and CISD-CR.",
    claims: ["Nine-receipt root binding (MEIN/MERR/MERS/MESU/MEAI/MEKW/MERC/MEPH/MEPU roots committed)", "Cross-family linkage (cross-referenced to AGSD-CR, RCSD-CR, MLSD-CR, CISD-CR)", "GDPR accountability proof (MESD-CR satisfies Art. 5 accountability obligation)", "Non-repudiation guarantee (NIST SP 800-53 AU-10 non-repudiation satisfied)"] },
];

const INVENTIONS_FS = [
  { gp: "GP-#1151", id: "FSHP-CR", patent: PATENT_1151, icon: Radio, color: "#F97316", family: "FAM-FS",
    title: "FHSS Hop Pattern Sovereignty Receipt", standard: "MIL-STD-188-220 · HAVE QUICK II · SINCGARS ECCM · NSA CNSA 2.0 · NIST FIPS 204",
    desc: "GPS-synchronized hop sequence + authorized-user Merkle root sealed at each epoch. Unauthorized hop pattern divergence is chain-detectable without exposing the classified hop set.",
    claims: ["GPS epoch binding (hop sequence tied to authorized time source — replay detectable)", "Hop digest sealing (classified hop set never exposed; digest chain-verifiable)", "Authorized-user Merkle root (unauthorized participant chain-detectable)", "HAVE QUICK II compliance flag sealed (downgrade to non-AJ bearer detectable)"] },
  { gp: "GP-#1152", id: "FSAJ-CR", patent: PATENT_1152, icon: Zap, color: "#EF4444", family: "FAM-FS",
    title: "Anti-Jam Link Proof Receipt", standard: "MIL-STD-188-181D · SINCGARS ECCM · MIL-STD-461G · NIST SP 800-53 SC-8",
    desc: "Jamming margin (Jm), burn-through range measurement, and active ECCM technique sealed at link establishment. Threshold breach triggers a chain-detectable fail-safe.",
    claims: ["Jamming margin sealing (Jm ≥ threshold binding — sub-threshold transmit chain-detectable)", "ECCM technique binding (technique substitution or downgrade sealed)", "Burn-through range commitment (adversary power estimate immutable at seal time)", "Fail-safe chain (threshold breach → locked out of chain until remediated)"] },
  { gp: "GP-#1153", id: "FSLP-CR", patent: PATENT_1153, icon: EyeOff, color: "#A78BFA", family: "FAM-FS",
    title: "LPI/LPD Signal Sovereignty Receipt", standard: "MIL-STD-188-220 · NSTISSAM TEMPEST/1-92 · NSA CNSA 2.0",
    desc: "Low Probability of Intercept/Detection: power spectral density, symbol rate, and spreading code family sealed per transmission epoch. Above-threshold emission is chain-detectable.",
    claims: ["Power density sealing (PSD ≤ threshold binding — overt emission chain-detectable)", "Symbol-rate binding (rate exceeding LPI band detectable against sealed value)", "Spreading code family sealing (code family substitution or reuse chain-detectable)", "Epoch chain ordering (unauthorized epoch insertion or gap detectable)"] },
  { gp: "GP-#1154", id: "FSSL-CR", patent: PATENT_1154, icon: Layers, color: "#00E5FF", family: "FAM-FS",
    title: "Spread Spectrum Link Sovereignty Receipt", standard: "IEEE 802.11 DSSS/FHSS · MIL-STD-188-110C · NIST SP 800-52 Rev 2",
    desc: "DSSS/FHSS chip rate, processing gain, occupied bandwidth, and spreading code commitment sealed per link epoch. Processing-gain downgrade and code substitution are chain-detectable.",
    claims: ["Processing gain sealing (Gp binding — gain reduction detectable)", "Chip rate commitment (rate change breaking LPI contract detectable)", "Bandwidth sealing (occupied BW commitment — expansion chain-detectable)", "Code commitment (spreading code substitution without new FSSL-CR detectable)"] },
  { gp: "GP-#1155", id: "FSTP-CR", patent: PATENT_1155, icon: Shield, color: "#34D399", family: "FAM-FS",
    title: "TEMPEST Emanation Compliance Receipt", standard: "NSTISSAM TEMPEST/1-92 · CNSSAM TEMPEST/01-13 · NSA CSS PM 3-1-003(N)",
    desc: "Shielding zone classification (RED/BLACK separation), attenuation measurement in dB, and TEMPEST inspector identity sealed per facility audit event. Reclassification is chain-detectable.",
    claims: ["Zone-classification sealing (RED/BLACK boundary committed — reclassification chain-detectable)", "Attenuation measurement binding (dB reading immutable at audit time)", "Inspector identity sealing (inspector substitution detectable)", "Audit period ordering (consecutive audit chain — coverage gap chain-detectable)"] },
  { gp: "GP-#1156", id: "FSEM-CR", patent: PATENT_1156, icon: AlertTriangle, color: "#F59E0B", family: "FAM-FS",
    title: "EMI/EMC Compliance Receipt", standard: "MIL-STD-461G · MIL-STD-464C · IEC 61000-4 · NIST SP 800-53 PE-19",
    desc: "MIL-STD-461G limit category (CE/CS/RE/RS), pass/fail determination, DUT hardware revision, and test-chamber identity sealed per test event. Re-use of a prior pass on a modified device is chain-detectable.",
    claims: ["Limit-category sealing (applied category immutable — retroactive downgrade detectable)", "Pass/fail binding (result cannot be retroactively changed to pass)", "Test-chamber identity sealing (different test lab not attributable to this receipt)", "DUT configuration commitment (hardware revision sealed — result not portable to modified device)"] },
  { gp: "GP-#1157", id: "FSCN-CR", patent: PATENT_1157, icon: Lock, color: "#00FFC8", family: "FAM-FS",
    title: "CNSA 2.0 Transmission Encryption Receipt", standard: "NSA CNSA 2.0 · NIST FIPS 203 ML-KEM · NIST FIPS 204 ML-DSA · CNSSP-15",
    desc: "ML-KEM-768 key epoch, ML-DSA-65 link authentication, and CNSA 2.0 algorithm version sealed as the TRANSEC layer receipt. Classical downgrade of the transmission bearer is chain-detectable.",
    claims: ["ML-KEM-768 key epoch sealing (stale or rolled-back epoch detectable)", "ML-DSA-65 link auth binding (classical signature substitution chain-detectable)", "Algorithm version sealing (CNSA 2.0 downgrade to Suite B detectable)", "TRANSEC chain ordering (link epoch sequence tamper-evident)"] },
  { gp: "GP-#1158", id: "FSNC-CR", patent: PATENT_1158, icon: Atom, color: "#60A5FA", family: "FAM-FS",
    title: "NRC/NTIA Frequency Assignment Receipt", standard: "NRC 10 CFR 73.54 · NTIA Manual Ch. 9 · FCC Part 90 · NERC CIP-005",
    desc: "Nuclear facility frequency license number, NTIA/FCC channel assignment, and NRC 10 CFR 73.54 comms compliance acknowledgment sealed per operating period. Unauthorized frequency use is chain-detectable.",
    claims: ["License binding (transmit on unlicensed frequency detectable against NTIA/FCC seal)", "NRC 10 CFR 73.54 compliance flag sealing (non-compliant operation chain-detectable)", "Operating-period sealing (transmission outside authorized window detectable)", "NERC CIP-005 Electronic Security Perimeter alignment (comms boundary compliance committed)"] },
  { gp: "GP-#1159", id: "FSSC-CR", patent: PATENT_1159, icon: Network, color: "#00E5FF", family: "FAM-FS",
    title: "SCIP/STANAG 5068 Interoperability Receipt", standard: "STANAG 5068 · SCIP-216 · NSA Type 1 · NIST FIPS 203/204 · DoD 8523.01",
    desc: "NATO-compatible secure voice/data session: partner nation identity, algorithm negotiation result, and session classification sealed at call setup. Unauthorized algorithm downgrade and partner impersonation are chain-detectable.",
    claims: ["Partner identity binding (partner impersonation chain-detectable)", "Algorithm negotiation sealing (negotiation result immutable — downgrade detectable)", "Session classification binding (classification stripping in transit detectable)", "SCIP compliance flag (non-STANAG session cannot masquerade as SCIP-compliant)"] },
  { gp: "GP-#1160", id: "FSSD-CR", patent: PATENT_1160, icon: Globe, color: "#F97316", family: "FAM-FS",
    title: "Frequency Sovereignty Declaration", standard: "NSA CNSA 2.0 · NSTISSAM TEMPEST/1-92 · MIL-STD-461G · NRC 10 CFR 73.54 · STANAG 5068",
    desc: "Master cross-domain frequency sovereignty seal binding all nine FAM-FS chain roots. Complete anti-jam, TEMPEST, spread spectrum, TRANSEC, and NRC comms compliance history verifiable from a single receipt.",
    claims: ["Nine-domain chain binding (FSHP/FSAJ/FSLP/FSSL/FSTP/FSEM/FSCN/FSNC/FSSC roots committed)", "Single-receipt auditability (full frequency sovereignty stack verified without per-layer access)", "Cross-standard alignment (HAVE QUICK II + TEMPEST + CNSA 2.0 + NRC 10 CFR 73.54 + STANAG 5068 sealed)", "Declaration continuity (multi-year frequency governance chain)"] },
];

const INVENTIONS_SMC = [
  { gp: "GP-#1161", id: "SMVG-CR", patent: PATENT_1161, icon: Network, color: "#818CF8", family: "FAM-SMC",
    title: "VeriGate Thread Seal Receipt", standard: "NIST SP 800-53 AU-10 · NIST FIPS 204 ML-DSA · NSA CNSA 2.0 · CNSSI 1253",
    desc: "Every message thread rooted in a VeriGate CRTA chain receipt. Thread tampering and retroactive message insertion are chain-detectable without access to message plaintext.",
    claims: ["VeriGate root binding (thread content hash committed to VeriGate CRTA chain)", "Sender identity sealing (ML-DSA-65 identity bound at thread creation)", "Message-append chain (each append sealed to prevSmvgTag — insertion detectable)", "Auditor verifiability (receipt verifiable with public keys only — no platform access required)"] },
  { gp: "GP-#1162", id: "SMRR-CR", patent: PATENT_1162, icon: Server, color: "#00E5FF", family: "FAM-SMC",
    title: "Relay Store-and-Forward Sovereignty Receipt", standard: "NIST SP 800-53 SC-8/SI-12 · NSA CNSA 2.0 · NIST FIPS 203/204 · DoD 8523.01",
    desc: "GP zero-knowledge relay carries encrypted payload + sovereignty receipt across network gaps. Relay node cannot decrypt content. Custody proved without plaintext exposure.",
    claims: ["Relay-blind flag sealing (relay decryption attempt diverges from sealed flag)", "Delivery timestamp binding (delivery time immutable at relay signature)", "Node identity sealing (relay node identity committed — node substitution detectable)", "Payload digest binding (ciphertext substitution in transit chain-detectable)"] },
  { gp: "GP-#1163", id: "SMAG-CR", patent: PATENT_1163, icon: WifiOff, color: "#60A5FA", family: "FAM-SMC",
    title: "Air-Gap Comms Bridge Receipt", standard: "NIST SP 800-53 SC-8/CA-3 · CNSSI 1253 · DoD 8510.01 · NSA CNSA 2.0",
    desc: "Air-gap crossing event sealed: entry time, exit time, carrier identity, classification level, and payload digest — without content exposure. Chain gap bridged by receipt.",
    claims: ["Entry/exit timestamp sealing (transit window immutable — temporal manipulation detectable)", "Carrier identity binding (carrier substitution without new SMAG-CR chain-detectable)", "Classification binding (classification level committed — downgrade in transit detectable)", "Chain bridge (gap between last in-network and first post-gap SMRR-CR bridged by SMAG-CR)"] },
  { gp: "GP-#1164", id: "SMSA-CR", patent: PATENT_1164, icon: FileText, color: "#34D399", family: "FAM-SMC",
    title: "Service Agreement Comms Receipt", standard: "NIST SP 800-53 SA-9/AU-10 · FedRAMP Rev 5 SA family · CMMC L2 CA.2.061",
    desc: "Brown Federal/GP managed service SLA sealed per contract period: uptime, key-rotation schedule, audit delivery obligation, and authorized-contact Merkle root committed.",
    claims: ["Uptime commitment sealing (uptime below committed level chain-detectable without internal log access)", "Key-rotation interval binding (missed rotation epoch detectable against chain)", "Audit delivery sealing (delivery date commitment — late delivery chain-detectable)", "Contact Merkle root (unauthorized service modification detectable)"] },
  { gp: "GP-#1165", id: "SMC2-CR", patent: PATENT_1165, icon: Zap, color: "#EF4444", family: "FAM-SMC",
    title: "C2 Link Messenger Bridge Receipt", standard: "NSA CNSA 2.0 · DoD 8523.01 · NIST SP 800-53 SC-8/AU-10 · STANAG 5048",
    desc: "VeriGate C2 platform feeds session priority and command escalation into the messenger. Priority commands sealed under ML-DSA-65. Unauthorized priority override is chain-detectable.",
    claims: ["Priority class sealing (priority level committed — unauthorized elevation detectable)", "C2 link identity binding (command provenance sealed to originating C2 link)", "Escalation chain (escalation tier sequence tamper-evident)", "Command non-repudiation (command issuer cannot deny priority injection)"] },
  { gp: "GP-#1166", id: "SMCC-CR", patent: PATENT_1166, icon: Shield, color: "#00FFC8", family: "FAM-SMC",
    title: "Compliance-Continuous Messenger Receipt", standard: "CMMC L2 AC/AU/SC · FedRAMP Rev 5 SC family · NERC CIP-005 · NIST SP 800-53 SC-8",
    desc: "CMMC L2, FedRAMP Moderate, and NERC CIP-005 comms compliance flags sealed per session. Non-compliant sessions rejected before message delivery.",
    claims: ["CMMC L2 flag sealing (non-compliant session cannot obtain valid SMCC-CR)", "FedRAMP compliance binding (SC family posture sealed per session epoch)", "NERC CIP-005 ESP flag (comms outside Electronic Security Perimeter chain-detectable)", "Continuous ATO evidence (session epoch chain delivers continuous compliance evidence)"] },
  { gp: "GP-#1167", id: "SMKO-CR", patent: PATENT_1167, icon: Key, color: "#A78BFA", family: "FAM-SMC",
    title: "Key Orchestration Messenger Receipt", standard: "NIST FIPS 203 ML-KEM · NIST SP 800-57 Part 1 · NSA CNSA 2.0 · NIST SP 800-53 SC-12",
    desc: "ML-KEM-768 key rotation lifecycle — generation, activation, expiry, deletion — sealed in a continuous key governance chain. FISA-compliant escrow policy sealed at account creation.",
    claims: ["Key epoch sealing (key rotation event committed — missed epoch detectable)", "Escrow policy binding (escrow terms immutable at account seal time)", "Deletion sealing (key deletion cannot be denied — retention beyond epoch detectable)", "Cross-user chain (per-user key chain verifiable without exposing key material)"] },
  { gp: "GP-#1168", id: "SMID-CR", patent: PATENT_1168, icon: Users, color: "#F59E0B", family: "FAM-SMC",
    title: "Identity Continuity Messenger Receipt", standard: "NIST SP 800-63B AAL3 · NIST FIPS 204 ML-DSA · NSA CNSA 2.0 · NIST SP 800-53 IA-2",
    desc: "User identity continuity across devices, relay nodes, and air-gap crossings sealed with ML-DSA-65 cross-device attestation. Impersonation and device substitution are chain-detectable.",
    claims: ["Identity root sealing (ML-DSA-65 root bound at account creation — root substitution detectable)", "Cross-device attestation (device join events committed — unauthorized device chain-detectable)", "Relay-hop identity binding (identity claim at each relay hop sealed)", "Air-gap continuity (identity chain bridges air-gap crossings via SMAG-CR linkage)"] },
  { gp: "GP-#1169", id: "SMAU-CR", patent: PATENT_1169, icon: Eye, color: "#60A5FA", family: "FAM-SMC",
    title: "Audit Trail Messenger Receipt", standard: "NIST SP 800-53 AU-10/AU-12 · CMMC L2 AU.2.042 · FedRAMP Rev 5 AU family · NSA CNSA 2.0",
    desc: "Immutable per-thread audit chain (NIST AU-10). Delivers CMMC L2/FedRAMP audit evidence to assessors without content disclosure.",
    claims: ["Thread root sealing (audit receipt rooted in thread hash — evidence cannot be fabricated post-hoc)", "Session epoch binding (session epoch committed in audit root)", "Auditor delivery sealing (assessor identity and delivery timestamp committed)", "Content-free evidence (audit receipt verifiable without plaintext access)"] },
  { gp: "GP-#1170", id: "SMSD-CR", patent: PATENT_1170, icon: Globe, color: "#818CF8", family: "FAM-SMC",
    title: "Sovereign Messenger Service Declaration", standard: "NIST SP 800-53 SA-9/AU-10 · CMMC L2 · FedRAMP Rev 5 · NERC CIP-005 · NSA CNSA 2.0",
    desc: "Master managed-service sovereignty declaration co-signed by Brown Federal Services and Guardian Posse. Binds all nine FAM-SMC roots under dual ML-DSA-65 authority in a multi-year service chain.",
    claims: ["Nine-root Merkle binding (SMVG/SMRR/SMAG/SMSA/SMC2/SMCC/SMKO/SMID/SMAU roots committed)", "Dual-authority co-signature (BFS + GP ML-DSA-65 — single-party forgery detectable)", "Single-receipt auditability (full managed comms governance stack verified without per-layer access)", "Declaration continuity (multi-year service chain — governance history non-repudiable)"] },
];

type InvItem = typeof INVENTIONS_SC[number];

function FamilySection({ id, label, gp, count, color, inventions }: {
  id: string; label: string; gp: string; count: number; color: string; inventions: InvItem[];
}) {
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <section id={id} className="relative z-10 py-10 px-4">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-1 h-8 rounded-full shrink-0" style={{ background: color }} />
          <div>
            <div className="text-[13px] font-mono font-bold uppercase tracking-[0.2em]" style={{ color }}>{label} · {gp} · {count} inventions</div>
            <h2 className="text-lg font-bold text-white">{inventions[0]?.family === "FAM-SC" ? "End-to-End PQC Comms Stack" :
              inventions[0]?.family === "FAM-SC2" ? "E2E PQC Comms Hardening" :
              inventions[0]?.family === "FAM-ML" ? "Live Meeting Governance" :
              inventions[0]?.family === "FAM-CI" ? "Calendar & Invite Sovereignty" :
              inventions[0]?.family === "FAM-AG" ? "AI Meeting Governance" :
              inventions[0]?.family === "FAM-RC" ? "Recording Compliance Chain" :
              inventions[0]?.family === "FAM-ME" ? "Meeting Email Governance" :
              inventions[0]?.family === "FAM-FS" ? "Frequency Sovereignty & Signal Security" :
              inventions[0]?.family === "FAM-SMC" ? "Sovereign Messenger C2 Chain — Brown Federal × GP" :
              "Meeting Browser & Background Governance"}</h2>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {inventions.map(inv => {
            const isOpen = expanded === inv.id;
            return (
              <div
                key={inv.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] hover:border-white/20 transition-colors cursor-pointer"
                onClick={() => setExpanded(isOpen ? null : inv.id)}
              >
                <div className="p-5">
                  <div className="flex items-start gap-4">
                    <div className="p-2.5 rounded-xl shrink-0" style={{ background: `${inv.color}18` }}>
                      <inv.icon className="w-5 h-5" style={{ color: inv.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[13px] font-mono" style={{ color: `${inv.color}99` }}>{inv.gp} · {inv.id}</span>
                        <span className="text-[13px] font-mono text-white/60">stage: {inv.patent.stage}</span>
                      </div>
                      <h3 className="text-sm font-bold text-white mb-1">{inv.title}</h3>
                      <p className="text-[13px] text-white/70 font-mono mb-2">{inv.standard}</p>
                      <p className="text-xs text-white/85 leading-relaxed">{inv.desc}</p>
                    </div>
                    <div className="shrink-0 text-white/50">
                      {isOpen ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </div>
                  </div>
                  {isOpen && (
                    <div className="mt-4 pt-4 border-t border-white/10">
                      <p className="text-[13px] font-mono text-white/70 uppercase tracking-widest mb-2">Claims</p>
                      <ul className="space-y-1.5">
                        {inv.claims.map((c, i) => (
                          <li key={i} className="flex items-start gap-2 text-xs text-white/85">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: inv.color }} />
                            {c}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const ALL_IDS = [...INVENTIONS_SC, ...INVENTIONS_ML, ...INVENTIONS_MB, ...INVENTIONS_CI, ...INVENTIONS_AG, ...INVENTIONS_RC, ...INVENTIONS_ME, ...INVENTIONS_FS, ...INVENTIONS_SMC].map(i => i.id);

type CuiCommsDocument = { id: string; filename: string; lifecycle: string; purpose: string; ciphertextSha256: string; recipientId: string | null; transferId: string | null };
type CuiRecipient = { id: string; displayName: string; principalEmail: string; certificateFingerprint: string; allowedPurposes: string[] };
type CuiTransfer = { id: string; documentId: string; recipientId: string; purpose: string; lifecycle: string; envelopeDigest: string; expiresAt: string; recipient?: { displayName: string; principalEmail: string } | null };
const CUI_ENCLAVE_ORIGIN = String(import.meta.env.VITE_CUI_ENCLAVE_ORIGIN ?? "").replace(/\/+$/, "");
function cuiApiUrl(path: string): string {
  if (!CUI_ENCLAVE_ORIGIN) throw new Error("CUI enclave is unavailable: VITE_CUI_ENCLAVE_ORIGIN is not configured.");
  if (!/^https:\/\//.test(CUI_ENCLAVE_ORIGIN) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(CUI_ENCLAVE_ORIGIN)) {
    throw new Error("CUI enclave origin must use HTTPS.");
  }
  return `${CUI_ENCLAVE_ORIGIN}/api/${path.replace(/^\/+/, "")}`;
}

function cuiHeaders(json = false): Record<string, string> {
  const token = localStorage.getItem("gp_session_token") ?? localStorage.getItem("gp_token") ?? localStorage.getItem("platform_token");
  return { ...(json ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

function CuiTransferConsole() {
  const [documents, setDocuments] = useState<CuiCommsDocument[]>([]);
  const [recipients, setRecipients] = useState<CuiRecipient[]>([]);
  const [transfers, setTransfers] = useState<CuiTransfer[]>([]);
  const [documentId, setDocumentId] = useState("");
  const [recipientId, setRecipientId] = useState("");
  const [purpose, setPurpose] = useState("authorized CUI compliance review");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [transportReady, setTransportReady] = useState(false);

  const refresh = async () => {
    const [docsRes, recipientRes, transfersRes, statusRes] = await Promise.all([
      fetch(cuiApiUrl("cui-exchange/documents"), { headers: cuiHeaders(), credentials: "include" }),
      fetch(cuiApiUrl("cui-exchange/recipients"), { headers: cuiHeaders(), credentials: "include" }),
      fetch(cuiApiUrl("cui-exchange/transfers"), { headers: cuiHeaders(), credentials: "include" }),
      fetch(cuiApiUrl("cui-exchange/status"), { headers: cuiHeaders(), credentials: "include" }),
    ]);
    if (![docsRes, recipientRes, transfersRes].every(r => r.ok)) throw new Error("Sign in to load the enclave exchange.");
    const docs = await docsRes.json() as { documents: CuiCommsDocument[] };
    const recs = await recipientRes.json() as { recipients: CuiRecipient[] };
    const txs = await transfersRes.json() as { transfers: CuiTransfer[] };
    const status = statusRes.ok ? await statusRes.json() as { transport?: { directMtlsConfigured?: boolean; clientCertificateVerified?: boolean } } : {};
    setDocuments(docs.documents); setRecipients(recs.recipients); setTransfers(txs.transfers);
    setTransportReady(Boolean(status.transport?.directMtlsConfigured && status.transport?.clientCertificateVerified));
    if (!documentId) setDocumentId(docs.documents.find(d => d.lifecycle === "sealed")?.id ?? "");
    if (!recipientId) setRecipientId(recs.recipients[0]?.id ?? "");
  };
  useEffect(() => { void refresh().catch(error => setMessage(error instanceof Error ? error.message : "Exchange unavailable")); }, []);

  const post = async (url: string, body?: unknown) => {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(cuiApiUrl(url), {
        method: "POST",
        headers: cuiHeaders(true),
        credentials: "include",
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? `Exchange action failed (${response.status})`);
      await refresh(); setMessage("Transfer decision appended to the enclave receipt chain.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Exchange action failed"); }
    finally { setBusy(false); }
  };

  const sealed = documents.filter(d => d.lifecycle === "sealed");
  return (
    <section className="relative z-10 py-12 px-4 border-y border-[#00FFC8]/15 bg-[#00FFC8]/[0.025]">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex items-start gap-3">
          <FileKey className="w-6 h-6 text-[#00FFC8] mt-0.5" />
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#00FFC8]/70">Shared enclave backend · CUI transfer control plane</div>
            <h2 className="text-2xl font-black text-white mt-1">Controlled document send / receive</h2>
            <p className="text-sm text-white/60 mt-2 max-w-3xl">Only reviewer-sealed ciphertext can enter the outbox. A queued item is not delivered; acknowledgement and plaintext release require the registered recipient identity and matching mTLS certificate fingerprint. Email, SMS, generic relays, and hosted AI are not transfer options.</p>
          </div>
        </div>
        {message && <div className="rounded border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs text-amber-200">{message}</div>}
        {!transportReady && <div className="rounded border border-red-400/25 bg-red-400/5 px-3 py-2 text-xs text-red-200">Transfer retrieval and acknowledgement unavailable: this session does not have a client certificate verified by the directly terminating enclave mTLS listener. Custody records remain read-only here.</div>}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-white/10 bg-black/20 p-4 space-y-3">
            <div className="flex items-center justify-between"><span className="text-sm font-bold">Encrypted outbox</span><span className="text-[10px] font-mono text-white/35">{sealed.length} sealed</span></div>
            <select value={documentId} onChange={e => setDocumentId(e.target.value)} className="w-full rounded border border-white/10 bg-[#08101d] px-3 py-2 text-xs text-white">
              <option value="">Select reviewer-sealed document</option>{sealed.map(d => <option key={d.id} value={d.id}>{d.filename}</option>)}
            </select>
            <select value={recipientId} onChange={e => setRecipientId(e.target.value)} className="w-full rounded border border-white/10 bg-[#08101d] px-3 py-2 text-xs text-white">
              <option value="">Select pre-authorized recipient</option>{recipients.map(r => <option key={r.id} value={r.id}>{r.displayName} · {r.principalEmail}</option>)}
            </select>
            <input value={purpose} onChange={e => setPurpose(e.target.value)} className="w-full rounded border border-white/10 bg-[#08101d] px-3 py-2 text-xs text-white" aria-label="Transfer purpose" />
            <button disabled={busy || !documentId || !recipientId || !transportReady} onClick={() => void post(`cui-exchange/documents/${documentId}/transfer`, { recipientId, purpose })} className="w-full rounded bg-[#00FFC8] px-3 py-2 text-sm font-black text-black disabled:opacity-40"><Send className="w-4 h-4 inline mr-2" />Queue encrypted envelope</button>
            {recipients.length === 0 && <p className="text-[11px] text-amber-200/70">No recipient is authorized for this identity. An enclave administrator must register the recipient principal, allowed purpose, and certificate fingerprint.</p>}
          </div>
          <div className="rounded-xl border border-white/10 bg-black/20 p-4 space-y-3">
            <div className="flex items-center justify-between"><span className="text-sm font-bold">Inbox / delivery verification</span><button onClick={() => void refresh().catch(error => setMessage(error instanceof Error ? error.message : "Refresh failed"))} className="text-[10px] text-[#00FFC8]"><RefreshCw className="w-3 h-3 inline mr-1" />Refresh</button></div>
            <div className="rounded border border-cyan-400/15 bg-cyan-400/5 px-3 py-2 text-[11px] text-cyan-100/70">Envelope retrieval and acknowledgement use the client certificate negotiated by the browser/device with the enclave endpoint. A typed fingerprint or request header is never accepted as mTLS proof.</div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {transfers.length === 0 && <div className="text-xs text-white/35 py-3">No visible transfer records.</div>}
              {transfers.map(transfer => (
                <div key={transfer.id} className="rounded-lg border border-white/8 bg-white/[0.025] p-3">
                  <div className="flex items-center justify-between gap-2"><span className="text-xs text-white/80">{documents.find(d => d.id === transfer.documentId)?.filename ?? transfer.documentId.slice(0, 12)}</span><span className="text-[10px] font-mono text-[#00FFC8]">{transfer.lifecycle}</span></div>
                  <div className="mt-1 text-[10px] text-white/35 font-mono">envelope {transfer.envelopeDigest.slice(0, 16)}… · expires {new Date(transfer.expiresAt).toLocaleTimeString()}</div>
                  <div className="mt-2 flex gap-2">
                    {transfer.lifecycle === "queued_for_transfer" && <button disabled={busy || !transportReady} onClick={() => void post(`cui-exchange/transfers/${transfer.id}/ack`)} className="rounded bg-emerald-400/15 px-2 py-1 text-[11px] text-emerald-200 disabled:opacity-40"><CheckCircle2 className="w-3 h-3 inline mr-1" />mTLS acknowledge</button>}
                    {transfer.lifecycle === "queued_for_transfer" && <button disabled={busy} onClick={() => void post(`cui-exchange/transfers/${transfer.id}/revoke`)} className="rounded bg-red-400/10 px-2 py-1 text-[11px] text-red-200">Revoke</button>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {["Encrypted", "Compressed", "Reviewer verified", "mTLS acknowledged", "Receipt chained"].map((label, index) => <div key={label} className="rounded border border-white/8 bg-black/15 px-3 py-2 text-center"><div className={`w-1.5 h-1.5 rounded-full mx-auto mb-1 ${index < 3 ? "bg-[#00FFC8]" : "bg-amber-400"}`} /><span className="text-[10px] text-white/50">{label}</span></div>)}
        </div>
      </div>
    </section>
  );
}

export default function SecureCommsHub() {
  const [running, setRunning] = useState(false);
  const [demo, setDemo] = useState<ScDemo | null>(null);
  const [selectedCap, setSelectedCap] = useState("SCFR-CR");
  const [contextId, setContextId] = useState("TSEC-RELAY-ALPHA");

  const runDemo = useCallback(async () => {
    setRunning(true);
    setDemo(null);
    await new Promise(r => setTimeout(r, 400));
    const d = await runScDemo(selectedCap, contextId);
    setDemo(d);
    setRunning(false);
  }, [selectedCap, contextId]);

  return (
    <div className="min-h-screen bg-[#050A14] text-white relative overflow-hidden">
      <PageMeta
        title="Secure Comms Hub — Post-Quantum Sovereign Communications | Guardian Posse"
        description="Post-quantum secure communications hub with CRTA receipt chain, PQ Messenger, VeriGate-sealed meeting rooms, and zero-trust sovereignty across 91 inventions."
        path="/secure-comms"
      />
      <div className="pcm-grid-bg" />
      <aside className="relative z-10 mx-auto max-w-4xl px-4 pt-8 text-sm text-white">
        <p className="rounded border border-white/20 bg-black/40 p-4">
          Customer operations: <a className="underline" href="/sovereign-wl-composer/communications">open tenant-authorized, non-CUI project communications</a>.
          {" "}The demonstrations and codec receipts below are not evidence that email was delivered or a video call connected.
          Customer communications require verified workspace membership and separate recipient/content authorization. CUI stays blocked.
        </p>
      </aside>

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 pt-20 pb-12 px-4 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono mb-6">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
          🔴 Secure Meet (Live) · 12 Families · GP-#769–#1170 · 111 Inventions
        </div>
        <h1 className="text-4xl md:text-6xl font-black leading-tight mb-4">
          Guardian Posse™<br />
          <span className="text-[#00FFC8]">Secure Communications Suite</span>
        </h1>
        <p className="text-lg text-white/85 max-w-2xl mx-auto mb-8">
          111 post-quantum sovereign communications inventions across twelve families — covering PQ platform governance,
          end-to-end comms hardening, video codec governance, live meeting governance, background/browser security,
          calendar invite sovereignty, AI meeting governance, recording compliance chains, meeting email governance,
          frequency sovereignty (FHSS/anti-jam/TEMPEST/CNSA 2.0/NRC comms/STANAG 5068),
          and the Sovereign Messenger Service (VeriGate thread seal · GP relay · air-gap bridge · BFS + GP co-managed).
          Every layer sealed as a CRTA chain receipt.
        </p>

        {/* Family navigation */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-w-2xl mx-auto mb-8 text-left">
          {[
            { label: "FAM-PQM", gp: "#769", count: 1, desc: "PQ Platform Master", href: "/pq-messenger", color: "#A78BFA" },
            { label: "FAM-SC",  gp: "#770–779", count: 10, desc: "PQ Comms Stack", href: "#fam-sc", color: "#00FFC8" },
            { label: "FAM-SC2", gp: "#780–789", count: 10, desc: "E2E Hardening", href: "#fam-sc2", color: "#00FFC8" },
            { label: "FAM-VC",  gp: "#790–799", count: 10, desc: "Video Codec Gov", href: "/nucleus-video-codec", color: "#F59E0B" },
            { label: "FAM-ML",  gp: "#800–809", count: 10, desc: "Live Meeting Gov",    href: "#fam-ml", color: "#00E5FF" },
            { label: "FAM-MB",  gp: "#810–819", count: 10, desc: "Browser/BG Gov",      href: "#fam-mb", color: "#00E5FF" },
            { label: "FAM-CI",  gp: "#820–829", count: 10, desc: "Calendar Invite Gov",   href: "#fam-ci", color: "#60A5FA" },
            { label: "FAM-AG",  gp: "#830–839", count: 10, desc: "AI Meeting Gov",        href: "#fam-ag", color: "#A78BFA" },
            { label: "FAM-RC",  gp: "#840–849", count: 10, desc: "Recording Compliance",  href: "#fam-rc", color: "#F59E0B" },
            { label: "FAM-ME",  gp: "#850–859",   count: 10, desc: "Email Governance",       href: "#fam-me", color: "#34D399" },
            { label: "FAM-FS",  gp: "#1151–1160", count: 10, desc: "Frequency Sovereignty",  href: "#fam-fs",  color: "#F97316" },
            { label: "FAM-SMC", gp: "#1161–1170", count: 10, desc: "Sovereign Messenger C2", href: "#fam-smc", color: "#818CF8" },
          ].map(f => (
            <a key={f.label} href={f.href}
              className="flex flex-col gap-0.5 px-3 py-2.5 rounded-lg border border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06] transition-all">
              <span className="text-[13px] font-mono font-bold" style={{ color: f.color }}>{f.label}</span>
              <span className="text-[13px] font-mono text-white/60">GP-{f.gp} · {f.count} inv.</span>
              <span className="text-[13px] text-white/85 mt-0.5">{f.desc}</span>
            </a>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link href="/secure-meet/start"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            Launch Live Meeting
          </Link>
          <Link href="/pq-messenger"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/20 text-white font-semibold text-sm hover:border-[#00FFC8]/50 hover:text-white transition-colors">
            PQ Messenger Hub
            <ChevronRight className="w-4 h-4" />
          </Link>
          <Link href="/nucleus-pq-evidence"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/20 text-white font-semibold text-sm hover:border-[#00E5FF]/50 hover:text-white transition-colors">
            PQ Evidence Chain
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      <CuiTransferConsole />

      {/* ── FAM-SC: 10 inventions ─────────────────────────────────────────────── */}
      <FamilySection
        id="fam-sc"
        label="FAM-SC"
        gp="GP-#770–779"
        count={10}
        color="#00FFC8"
        inventions={INVENTIONS_SC.filter(i => i.family === "FAM-SC")}
      />

      {/* ── FAM-SC2: 10 inventions ────────────────────────────────────────────── */}
      <FamilySection
        id="fam-sc2"
        label="FAM-SC2"
        gp="GP-#780–789"
        count={10}
        color="#60A5FA"
        inventions={INVENTIONS_SC.filter(i => i.family === "FAM-SC2")}
      />

      {/* ── Sovereignty Declarations ──────────────────────────────────────────── */}
      <section className="relative z-10 py-10 px-4 bg-white/[0.02] border-y border-white/10">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="p-6 rounded-xl border border-[#00FFC8]/20 bg-[#00FFC8]/5">
            <div className="flex items-center gap-3 mb-3">
              <Shield className="w-6 h-6 text-[#00FFC8]" />
              <div>
                <span className="text-[13px] font-mono text-[#00FFC8]/70 uppercase tracking-widest block">GP-#779 · SCSD-CR · FAM-SC</span>
                <h3 className="text-base font-bold text-white">Secure Communications Sovereignty Declaration</h3>
              </div>
            </div>
            <p className="text-sm text-white/85 leading-relaxed mb-4">
              SCSD-CR seals all 9 FAM-SC chain roots under a single annual sovereignty receipt.
              Any auditor verifies all 9 PQ comms domains from one receipt — no per-capability access.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["SCFR-CR", "SCVC-CR", "SCBE-CR", "SCKR-CR", "SCID-CR", "SCXD-CR", "SCEA-CR", "SCOF-CR", "SCAD-CR"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-[#00FFC8]/30 bg-[#00FFC8]/8 text-[#00FFC8]/80 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>
          <div className="p-6 rounded-xl border border-[#00FFC8]/30 bg-[#00FFC8]/8">
            <PcmCellGrid className="opacity-20 mb-4" />
            <div className="flex items-center gap-3 mb-3">
              <Globe className="w-6 h-6 text-[#00FFC8]" />
              <div>
                <span className="text-[13px] font-mono text-[#00FFC8]/70 uppercase tracking-widest block">GP-#789 · SC2D-CR · FAM-SC2 · MASTER</span>
                <h3 className="text-base font-bold text-white">End-to-End PQC Sovereignty Declaration</h3>
              </div>
            </div>
            <p className="text-sm text-white/85 leading-relaxed mb-4">
              SC2D-CR binds all 20 FAM-SC + FAM-SC2 + PGMS-CR chain roots under one E2E PQC receipt.
              Full 20-layer comms posture verifiable from a single receipt — no per-layer access.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["SCSD-CR", "SCNE-CR", "SCPK-CR", "SCEP-CR", "SCMR-CR", "SCQK-CR", "SCCP-CR", "SCIR-CR", "SCFW-CR", "SCMS-CR", "PGMS-CR"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8]/80 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── FAM-ML: 10 inventions ────────────────────────────────────────────── */}
      <FamilySection
        id="fam-ml"
        label="FAM-ML"
        gp="GP-#800–809"
        count={10}
        color="#00E5FF"
        inventions={INVENTIONS_ML}
      />

      {/* ── FAM-MB: 10 inventions ────────────────────────────────────────────── */}
      <FamilySection
        id="fam-mb"
        label="FAM-MB"
        gp="GP-#810–819"
        count={10}
        color="#00E5FF"
        inventions={INVENTIONS_MB}
      />

      {/* ── FAM-CI: 10 inventions ────────────────────────────────────────────── */}
      <FamilySection
        id="fam-ci"
        label="FAM-CI"
        gp="GP-#820–829"
        count={10}
        color="#60A5FA"
        inventions={INVENTIONS_CI}
      />

      {/* ── FAM-AG: 10 inventions ────────────────────────────────────────────── */}
      <FamilySection
        id="fam-ag"
        label="FAM-AG"
        gp="GP-#830–839"
        count={10}
        color="#A78BFA"
        inventions={INVENTIONS_AG}
      />

      {/* ── FAM-RC: 10 inventions ────────────────────────────────────────────── */}
      <FamilySection
        id="fam-rc"
        label="FAM-RC"
        gp="GP-#840–849"
        count={10}
        color="#F59E0B"
        inventions={INVENTIONS_RC}
      />

      {/* ── FAM-ME: 10 inventions ────────────────────────────────────────────── */}
      <FamilySection
        id="fam-me"
        label="FAM-ME"
        gp="GP-#850–859"
        count={10}
        color="#34D399"
        inventions={INVENTIONS_ME}
      />

      {/* ── FAM-FS: 10 inventions ────────────────────────────────────────────── */}
      <FamilySection
        id="fam-fs"
        label="FAM-FS"
        gp="GP-#1151–1160"
        count={10}
        color="#F97316"
        inventions={INVENTIONS_FS}
      />

      {/* ── FAM-SMC: 10 inventions ───────────────────────────────────────────── */}
      <FamilySection
        id="fam-smc"
        label="FAM-SMC"
        gp="GP-#1161–1170"
        count={10}
        color="#818CF8"
        inventions={INVENTIONS_SMC}
      />

      {/* ── Live Receipt Demo ─────────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4 bg-white/[0.02] border-y border-white/10">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <span className="text-xs font-mono text-[#00FFC8]/70 uppercase tracking-widest">FAM-SC + FAM-SC2 · Live Browser Demo</span>
            <h2 className="text-2xl font-bold text-white mt-2">Generate Any SC Receipt — In the Browser</h2>
            <p className="text-sm text-white/85 mt-2">
              Select any FAM-SC / FAM-SC2 capability and run the CRTA receipt chain live using WebCrypto SHA-256.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              <div>
                <label className="text-xs text-white/80 font-mono mb-1 block">CAPABILITY</label>
                <select
                  value={selectedCap}
                  onChange={e => setSelectedCap(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white focus:outline-none focus:border-[#00FFC8]/50"
                >
                  {INVENTIONS_SC.map(inv => (
                    <option key={inv.id} value={inv.id}>{inv.id} — {inv.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-white/80 font-mono mb-1 block">CONTEXT ID</label>
                <input
                  value={contextId}
                  onChange={e => setContextId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white focus:outline-none focus:border-[#00FFC8]/50"
                />
              </div>
            </div>

            <button
              onClick={runDemo}
              disabled={running}
              className="w-full py-2.5 rounded-lg bg-[#00FFC8] text-black font-bold text-sm hover:bg-[#00E5B0] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 mb-5"
            >
              {running ? (
                <><span className="animate-spin w-4 h-4 border-2 border-black/30 border-t-black rounded-full inline-block" /> Sealing…</>
              ) : (
                <><Zap className="w-4 h-4" /> Seal Receipt</>
              )}
            </button>

            {demo && (
              <div className="space-y-2 font-mono text-xs">
                <div className="flex items-center gap-2 text-[#00FFC8] font-semibold mb-3">
                  <CheckCircle2 className="w-4 h-4" />
                  {demo.capability} sealed in {demo.ms} ms
                </div>
                {demo.fields.map(f => (
                  <div key={f.label} className={`flex gap-3 p-2 rounded ${f.highlight ? "bg-[#00FFC8]/10 border border-[#00FFC8]/30" : "bg-black/20"}`}>
                    <span className="text-white/70 w-44 shrink-0">{f.label}</span>
                    <span className={f.highlight ? "text-[#00FFC8] break-all" : "text-white/85 break-all"}>{f.value}</span>
                  </div>
                ))}
                <p className="text-white/70 pt-2">Every input field is committed before the receipt tag is produced. Altering any input changes the tag.</p>
              </div>
            )}
            {!demo && !running && (
              <p className="text-xs text-white/70 text-center py-3">Select a capability and click "Seal Receipt"</p>
            )}
          </div>
        </div>
      </section>

      {/* ── Receipt chain context panel ───────────────────────────────────────── */}
      <section className="relative z-10 py-10 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="text-[13px] font-mono text-[#00FFC8]/70 uppercase tracking-widest mb-4">
            Active Receipt Chains — Session-Level
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { id: "PGMS-CR", gp: "#769", label: "Platform Master Receipt", color: "#A78BFA" },
              { id: "SCPK-CR", gp: "#781", label: "Key Exchange (ML-KEM-768)", color: "#00FFC8" },
              { id: "SCEP-CR", gp: "#782", label: "Payload Encryption", color: "#00FFC8" },
              { id: "SCNE-CR", gp: "#780", label: "Network Envelope (TLS)", color: "#00FFC8" },
              { id: "SCID-CR", gp: "#774", label: "Identity Binding", color: "#00E5FF" },
              { id: "MLLS-CR", gp: "#800", label: "Meeting Link Share Seal", color: "#00E5FF" },
              { id: "MLJN-CR", gp: "#801", label: "Participant Join Receipt", color: "#00E5FF" },
              { id: "MBBG-CR", gp: "#810", label: "Background Gov Receipt", color: "#00E5FF" },
              { id: "MBWC-CR", gp: "#812", label: "Cross-Browser PQC Attestation", color: "#34D399" },
              { id: "SC2D-CR", gp: "#789", label: "E2E Sovereignty Declaration", color: "#00FFC8" },
            ].map(r => (
              <div key={r.id} className="flex items-center gap-3 rounded-lg px-3 py-2 border border-white/8 bg-white/[0.02]">
                <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: r.color }} />
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-mono text-white/85">{r.id} · GP-{r.gp}</div>
                  <div className="text-[13px] text-white/70 truncate">{r.label}</div>
                </div>
                <CheckCircle2 className="w-3 h-3 shrink-0" style={{ color: r.color, opacity: 0.7 }} />
              </div>
            ))}
          </div>
          <Link
            href="/pq-messenger-bridge"
            className="flex items-center gap-2 mt-4 px-4 py-2.5 rounded-lg border border-[#00FFC8]/30 bg-[#00FFC8]/8 text-[#00FFC8] text-xs font-semibold hover:bg-[#00FFC8]/15 transition-colors"
          >
            <Shield className="w-3.5 h-3.5" />
            All 51 patent → feature mappings
            <ChevronRight className="w-3.5 h-3.5 ml-auto" />
          </Link>
        </div>
      </section>

      {/* ── CTA ───────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4 text-center border-t border-white/10">
        <h2 className="text-3xl font-black mb-4 text-white">The complete E2E PQC comms stack — in production today.</h2>
        <p className="text-white/85 mb-8 max-w-xl mx-auto text-sm">
          91 inventions across 10 families. All FAM-SC + FAM-SC2 + FAM-ML + FAM-MB + FAM-CI + FAM-AG + FAM-RC + FAM-ME
          capabilities are chain-receipt backed and auditable without plaintext access.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/nucleus-pq-evidence"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors"
          >
            <Zap className="w-5 h-5" />
            Post-Quantum Evidence Chain
          </Link>
          <Link
            href="/pq-messenger-bridge"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg border border-white/20 text-white font-semibold text-base hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            Governance Bridge
            <ChevronRight className="w-5 h-5" />
          </Link>
        </div>
        <div className="mt-8 text-xs text-white/60 font-mono">
          FAM-SC + FAM-SC2 · GP-#770–#789 · FAM-ML · GP-#800–#809 · FAM-MB · GP-#810–#819 · FAM-CI · GP-#820–#829 · FAM-AG · GP-#830–#839 · FAM-RC · GP-#840–#849 · FAM-ME · GP-#850–#859 · all 91 preparing
        </div>
      </section>
    </div>
  );
}
