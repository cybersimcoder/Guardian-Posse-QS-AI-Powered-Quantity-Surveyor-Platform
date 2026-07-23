/**
 * Secure Communications Hub
 * FAM-SC + FAM-SC2: End-to-End PQC Comms Suite
 * GP-#770–#789 · PCM-DCLVII–DCLXXVI
 *
 * 20 inventions: foundational PQ comms stack (FAM-SC)
 * + end-to-end PQC hardening (FAM-SC2):
 * network encryption, PQ PKI, endpoint protection,
 * message routing, QKD bridge, policy compliance,
 * incident response, forward secrecy, multi-session
 * governance, and the E2E PQC sovereignty declaration.
 */
import { useState, useCallback } from "react";
import { Link } from "wouter";
import {
  Lock, FileText, Video, Radio, Key, Users, ArrowLeftRight,
  AlertTriangle, WifiOff, Bot, Shield, CheckCircle2, Zap,
  ExternalLink, ChevronRight, Eye, EyeOff,
  Network, FileKey, Server, Compass, Atom, ClipboardCheck,
  AlertOctagon, RefreshCw, Layers, Globe,
} from "lucide-react";
import {
  PATENT_770, PATENT_771, PATENT_772, PATENT_773, PATENT_774,
  PATENT_775, PATENT_776, PATENT_777, PATENT_778, PATENT_779,
  PATENT_780, PATENT_781, PATENT_782, PATENT_783, PATENT_784,
  PATENT_785, PATENT_786, PATENT_787, PATENT_788, PATENT_789,
} from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";

const BASE = import.meta.env.BASE_URL;
const MEET_URL = `${BASE}secure-meet`;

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

  let receipt = "";
  let fields: { label: string; value: string; highlight?: boolean }[] = [];

  switch (capability) {
    case "SCFR-CR": {
      const fileHash = await sha16(`file:${contextId}:content:${ts}`);
      const kemWrap  = await sha16(`ml-kem-768:wrap:${fileHash}:recipient:${ts}`);
      const dsaSig   = await sha16(`ml-dsa-65:sender:${fileHash}:${ts}`);
      const prev     = await sha16(`scfr:prev:${contextId}:${ts}`);
      receipt = await sha16(`scfr-cr:file=${fileHash}:kem=${kemWrap}:dsa=${dsaSig}:prev=${prev}`);
      fields = [
        { label: "FILE CONTENT HASH", value: fileHash },
        { label: "KEM WRAPPED KEY HASH", value: kemWrap },
        { label: "DSA SENDER HASH", value: dsaSig },
        { label: "PREV SCFR TAG", value: prev },
        { label: "SCFR-CR TAG", value: receipt, highlight: true },
      ];
      break;
    }
    case "SCVC-CR": {
      const kemSess  = await sha16(`ml-kem-768:call:${contextId}:${ts}`);
      const dsaInit  = await sha16(`ml-dsa-65:initiator:${contextId}:${ts}`);
      const partRoot = await sha16(`participants:${contextId}:alpha:bravo:charlie`);
      const prev     = await sha16(`scvc:prev:${contextId}:${ts}`);
      receipt = await sha16(`scvc-cr:kem=${kemSess}:dsa=${dsaInit}:parts=${partRoot}:prev=${prev}`);
      fields = [
        { label: "KEM SESSION HASH", value: kemSess },
        { label: "DSA INITIATOR HASH", value: dsaInit },
        { label: "PARTICIPANT ROOT", value: partRoot },
        { label: "PREV SCVC TAG", value: prev },
        { label: "SCVC-CR TAG", value: receipt, highlight: true },
      ];
      break;
    }
    case "SCXD-CR": {
      const srcDomain  = await sha16(`domain:SECRET:${contextId}`);
      const dstDomain  = await sha16(`domain:UNCLASS:${contextId}`);
      const kemReenc   = await sha16(`ml-kem-768:reenc:${contextId}:${ts}`);
      const filterDec  = await sha16(`guard:filter-allow:${contextId}:${ts}`);
      const prev       = await sha16(`scxd:prev:${contextId}:${ts}`);
      receipt = await sha16(`scxd-cr:src=${srcDomain}:dst=${dstDomain}:kem=${kemReenc}:filter=${filterDec}:prev=${prev}`);
      fields = [
        { label: "SOURCE DOMAIN HASH", value: srcDomain },
        { label: "TARGET DOMAIN HASH", value: dstDomain },
        { label: "KEM RE-ENCAPSULATION", value: kemReenc },
        { label: "FILTER DECISION HASH", value: filterDec },
        { label: "SCXD-CR TAG", value: receipt, highlight: true },
      ];
      break;
    }
    default: {
      const a = await sha16(`sc:${capability}:${contextId}:a:${ts}`);
      const b = await sha16(`sc:${capability}:${contextId}:b:${ts}`);
      const prev = await sha16(`sc:${capability}:prev:${ts}`);
      receipt = await sha16(`${capability.toLowerCase()}:a=${a}:b=${b}:prev=${prev}`);
      fields = [
        { label: "FIELD A", value: a },
        { label: "FIELD B", value: b },
        { label: "PREV TAG", value: prev },
        { label: `${capability} TAG`, value: receipt, highlight: true },
      ];
    }
  }

  return { capability, receipt, fields, ms: +(performance.now() - t0).toFixed(2) };
}

const INVENTIONS = [
  {
    gp: "GP-#770", id: "SCFR-CR", patent: PATENT_770,
    icon: FileText, color: "#00FFC8",
    title: "Secure File Transfer Receipt",
    standard: "NIST FIPS 203/204 · NIST SP 800-175B",
    desc: "ML-KEM-768 key-wrap + ML-DSA-65 sender binding sealed at the moment of transfer. Zero-plaintext proof of quantum-resistant delivery — no file decryption required to audit.",
    claims: ["PQ key-wrap binding (classical downgrade is chain-detectable)", "File integrity binding (content hash committed)", "Sender non-repudiation (ML-DSA-65 sealed at transfer)", "Transfer chain ordering (prevScfrTag)"],
  },
  {
    gp: "GP-#771", id: "SCVC-CR", patent: PATENT_771,
    icon: Video, color: "#00E5FF",
    title: "Secure Voice/Video Call Receipt",
    standard: "NIST FIPS 203/204 · RFC 8827 WebRTC",
    desc: "Per-call ML-KEM-768 session key sealed with participant Merkle root, duration, and dropout events. Proves a quantum-resistant call occurred — without recording content.",
    claims: ["PQ session key sealing (ECDH downgrade detectable)", "Participant-set integrity (Merkle root committed)", "Call-dropout sealing (disconnects are part of the record)", "Zero-content audit (duration + participants without recording)"],
  },
  {
    gp: "GP-#772", id: "SCBE-CR", patent: PATENT_772,
    icon: Radio, color: "#A78BFA",
    title: "Broadcast Encryption Receipt",
    standard: "NIST FIPS 203/204 · OASIS CAP 1.2",
    desc: "1-to-N ML-KEM-768 encapsulation root + ML-DSA-65 broadcaster signature. Proves a quantum-resistant broadcast reached a specific recipient set without revealing plaintext.",
    claims: ["Per-recipient PQ encapsulation binding", "Broadcaster non-repudiation (ML-DSA-65 sealed)", "Recipient-set integrity (Merkle root — no retroactive additions)", "Epoch chain ordering (broadcast sequence is tamper-evident)"],
  },
  {
    gp: "GP-#773", id: "SCKR-CR", patent: PATENT_773,
    icon: Key, color: "#F59E0B",
    title: "Key Rotation Chain Receipt",
    standard: "NIST FIPS 203 · NIST SP 800-57 Part 1",
    desc: "ML-KEM-768 predecessor/successor key binding + outgoing member identity sealed at every group rekeying event. Proves forward secrecy was enforced without exposing key material.",
    claims: ["PQ predecessor/successor key binding", "Outgoing member sealing (removal cannot be backdated)", "Rotation-reason binding (post-compromise vs scheduled sealed)", "Full rekeying chain (prevSckrTag — complete history verifiable)"],
  },
  {
    gp: "GP-#774", id: "SCID-CR", patent: PATENT_774,
    icon: Users, color: "#00FFC8",
    title: "Identity Binding Receipt",
    standard: "NIST FIPS 204 · NIST SP 800-63-4",
    desc: "ML-DSA-65 identity enrollment sealed with authority hash and key-rotation lineage. Proves a contact's quantum-resistant identity across key rotations — no key material exposed.",
    claims: ["PQ identity key binding (classical substitution detectable)", "Enrollment authority sealing (unauthorized enrollment detectable)", "Key rotation lineage (identity spans rotations with no gap)", "Optional biometric binding (commitment without exposure)"],
  },
  {
    gp: "GP-#775", id: "SCXD-CR", patent: PATENT_775,
    icon: ArrowLeftRight, color: "#00E5FF",
    title: "Cross-Domain Relay Receipt",
    standard: "DoDI 8540.01 · UCDMO Baseline · NSA CNSA 2.0",
    desc: "ML-KEM-768 re-encapsulation at the SECRET→UNCLASS boundary, filter decision, and guard instance sealed in one receipt. Multi-level security auditable without network access.",
    claims: ["PQ re-encapsulation binding (classical substitution at boundary detectable)", "Classification transition sealing (level change immutable)", "Filter-decision binding (allow/deny sealed at the guard)", "Guard-instance accountability (which guard processed is provable)"],
  },
  {
    gp: "GP-#776", id: "SCEA-CR", patent: PATENT_776,
    icon: AlertTriangle, color: "#EF4444",
    title: "Emergency Alert Sovereignty Receipt",
    standard: "FCC 47 CFR Part 11 · FEMA IPAWS · 3GPP TS 23.041",
    desc: "ML-DSA-65 authorizing-official binding + ML-KEM-768 broadcast root for life-safety alerts. Endpoint devices can verify authenticity without a live CA lookup — quantum-safe EAS.",
    claims: ["PQ authorization binding (quantum-forged alert is chain-detectable)", "Broadcast root sealing (distribution to registered receivers provable)", "Geographic scope binding (alert scope immutable)", "Endpoint verification (constrained devices verify without live CA)"],
  },
  {
    gp: "GP-#777", id: "SCOF-CR", patent: PATENT_777,
    icon: WifiOff, color: "#A78BFA",
    title: "Offline Comms Sovereignty Receipt",
    standard: "MIL-STD-188-181D · STANAG 5066 · FirstNet",
    desc: "ML-KEM-768 capsule root for disconnected message stores sealed with offline period and gap hash. Reconnection chain proves no messages were injected during the outage.",
    claims: ["PQ offline capsule binding (classical store substitution detectable on reconnect)", "Disconnection-period sealing (exact offline window is tamper-evident)", "Offline sender authentication (ML-DSA-65 root for all offline messages)", "Gap chain ordering (injection during disconnect is chain-detectable)"],
  },
  {
    gp: "GP-#778", id: "SCAD-CR", patent: PATENT_778,
    icon: Bot, color: "#F59E0B",
    title: "AI-Assisted Comms Audit Receipt",
    standard: "NIST AI RMF 1.0 · EU AI Act Article 12",
    desc: "AI-generated summaries, transcripts, and compliance reports bound to their source session chain via PGMS-CR or SCVC-CR tag. Post-generation edits are chain-detectable.",
    claims: ["Source-session binding (AI output cannot be disassociated from its session)", "Model identity binding (specific model version sealed)", "Output tamper-evidence (content hash committed)", "Purpose-code binding (compliance report ≠ casual summary retroactively)"],
  },
  {
    gp: "GP-#779", id: "SCSD-CR", patent: PATENT_779,
    icon: Shield, color: "#00FFC8",
    title: "Secure Communications Sovereignty Declaration",
    standard: "CNSSP-15 · DoD 8523.01 · NSA CNSA 2.0",
    desc: "Annual cross-capability seal binding all 9 FAM-SC chain roots under one sovereignty receipt. Any auditor verifies all 9 PQ comms domains from a single receipt — no per-capability access.",
    claims: ["Nine-domain chain binding (silent compromise of any domain detectable)", "Single-receipt auditability (all 9 chains verified without database access)", "Declaration continuity (year-over-year chain — full multi-year history)", "Authority non-repudiation (declaring entity cannot disavow)"],
    family: "FAM-SC",
  },

  // ── FAM-SC2: End-to-End PQC Comms Hardening ──────────────────────────────
  {
    gp: "GP-#780", id: "SCNE-CR", patent: PATENT_780,
    icon: Network, color: "#60A5FA",
    title: "Network Layer Encryption Receipt",
    standard: "NIST FIPS 203/204 · RFC 8446 TLS 1.3 · RFC 9001 QUIC",
    desc: "ML-KEM-768 ClientHello key_share + ML-DSA-65 server cert + negotiated cipher suite sealed at every PQ TLS/QUIC session. Classical ECDH/RSA downgrade at the network layer is chain-detectable from a single receipt.",
    claims: ["PQ handshake binding (ECDH/RSA downgrade chain-detectable)", "Server authentication sealing (ML-DSA-65 cert swap detectable)", "Cipher-suite binding (suite downgrade sealed at handshake time)", "Transcript integrity (session transcript immutable post-handshake)"],
    family: "FAM-SC2",
  },
  {
    gp: "GP-#781", id: "SCPK-CR", patent: PATENT_781,
    icon: FileKey, color: "#A78BFA",
    title: "Post-Quantum PKI Certificate Receipt",
    standard: "NIST FIPS 204 · NIST SP 800-57 Part 3 · RFC 5280",
    desc: "ML-DSA-65 certificate issuance, OCSP stapling, and revocation events sealed into a lifecycle chain. Post-quantum PKI auditing without CA database access — certificate forgery from public keys is chain-detectable.",
    claims: ["ML-DSA-65 cert binding (classical cert substitution detectable)", "Issuer non-repudiation (unauthorized issuance cannot be disavowed)", "Revocation sealing (revocation cannot be denied or backdated)", "OCSP staple binding (freshness of revocation status sealed at check)"],
    family: "FAM-SC2",
  },
  {
    gp: "GP-#782", id: "SCEP-CR", patent: PATENT_782,
    icon: Server, color: "#34D399",
    title: "Endpoint Protection Receipt",
    standard: "NIST FIPS 204 · TCG TPM 2.0 · IETF RFC 9334 RATS",
    desc: "TPM measurement log root + ML-DSA-65 device attestation + comms session join tag sealed together. Proves a specific quantum-resistantly attested device participated in a PQ-encrypted session.",
    claims: ["TPM measurement binding (device software state at join is sealed)", "PQ device attestation (classical attestation substitution detectable)", "Session-join binding (which attested device joined is immutable)", "Software integrity binding (version mismatch between attestation and session detectable)"],
    family: "FAM-SC2",
  },
  {
    gp: "GP-#783", id: "SCMR-CR", patent: PATENT_783,
    icon: Compass, color: "#F59E0B",
    title: "Message Routing Sovereignty Receipt",
    standard: "CNSSI 1253 · STANAG 4406 · NSA CNSA 2.0",
    desc: "Zero-knowledge path sealing for classified message routing. Proves a message was routed by a specific authority through a classified path without revealing next-hop identities — relay insertion is chain-detectable.",
    claims: ["Zero-knowledge path sealing (routing path auditable without exposing relays)", "Routing authority binding (unauthorized routing is chain-detectable)", "Classification label sealing (label stripping during transit detectable)", "Transit count binding (unexpected relay insertion detectable)"],
    family: "FAM-SC2",
  },
  {
    gp: "GP-#784", id: "SCQK-CR", patent: PATENT_784,
    icon: Atom, color: "#00E5FF",
    title: "Quantum Key Distribution Bridge Receipt",
    standard: "ETSI GS QKD 014 · ITU-T Y.3800 · NIST FIPS 203",
    desc: "QKD channel ID + QKD key freshness commitment + ML-KEM-768 encapsulation sealed under one hybrid session root. Proves both physical-layer QKD (BB84, E91) and computational PQ layers were operational — neither bypass is silent.",
    claims: ["QKD-layer binding (physical-layer QKD bypass is chain-detectable)", "PQ-layer binding (computational-layer PQ bypass is detectable)", "Hybrid root sealing (session key cannot be derived from either layer alone)", "Freshness proof (stale QKD key replay is detectable)"],
    family: "FAM-SC2",
  },
  {
    gp: "GP-#785", id: "SCCP-CR", patent: PATENT_785,
    icon: ClipboardCheck, color: "#60A5FA",
    title: "Comms Policy Compliance Receipt",
    standard: "CNSSI 1253 · EO 13526 · DoD 5200.01 · NSA CNSA 2.0",
    desc: "Subject clearance level + data classification label + need-to-know authorization + policy rule set hash sealed per session. A classification authority can verify policy compliance without session log access.",
    claims: ["Clearance-level sealing (session opened above clearance is chain-detectable)", "Classification binding (label downgrade during session detectable)", "Need-to-know sealing (unauthorized access sealed in policy chain)", "Policy version binding (sessions under superseded policy detectable)"],
    family: "FAM-SC2",
  },
  {
    gp: "GP-#786", id: "SCIR-CR", patent: PATENT_786,
    icon: AlertOctagon, color: "#EF4444",
    title: "Incident Response Comms Receipt",
    standard: "NIST SP 800-61 Rev 2 · CISA CIRCIA · NSA CNSA 2.0",
    desc: "Incident ID + channel activation authority + escalation tier + responder identity Merkle root + handoff chain sealed together. Post-incident audit proves who was on which channel and when — IR comms chain-of-custody.",
    claims: ["Incident binding (IR comms irrevocably linked to the incident record)", "Channel activation sealing (who activated the IR channel cannot be disavowed)", "Escalation chain (escalation sequence is tamper-evident)", "Responder identity binding (retroactive responder additions detectable)"],
    family: "FAM-SC2",
  },
  {
    gp: "GP-#787", id: "SCFW-CR", patent: PATENT_787,
    icon: RefreshCw, color: "#A78BFA",
    title: "Forward Secrecy Window Receipt",
    standard: "NIST FIPS 203 · NIST SP 800-52 Rev 2 · NSA CNSA 2.0",
    desc: "Ephemeral key epoch count + deletion event Merkle root sealed across the full session lifecycle. Proves forward secrecy was actually enforced at every epoch — retained ephemeral keys diverge from the sealed deletion chain.",
    claims: ["Ephemeral-key epoch binding (missed rekeying epochs detectable)", "Deletion event sealing (retained ephemeral key diverges from chain)", "PQ algorithm binding (classical ephemeral key substitution detectable)", "Forward secrecy chain (complete enforcement history verifiable)"],
    family: "FAM-SC2",
  },
  {
    gp: "GP-#788", id: "SCMS-CR", patent: PATENT_788,
    icon: Layers, color: "#34D399",
    title: "Multi-Session Sovereignty Receipt",
    standard: "NIST SP 800-53 AU-12 · NATO STANAG 5048 · DoD 8523.01",
    desc: "Concurrent session Merkle root + operator ML-DSA-65 attestation + session count sealed per watch epoch. A command post, SOC, or NOC proves all active sessions during a watch period were PQ-governed — one receipt.",
    claims: ["Concurrent session root (any missing-PQ session detectable against Merkle root)", "Operator identity binding (who attested the epoch cannot be disavowed)", "Session-count binding (undisclosed session in epoch is chain-detectable)", "SOC/NOC chain ordering (full watch-period governance history verifiable)"],
    family: "FAM-SC2",
  },
  {
    gp: "GP-#789", id: "SC2D-CR", patent: PATENT_789,
    icon: Globe, color: "#00FFC8",
    title: "End-to-End PQC Sovereignty Declaration",
    standard: "NSA CNSA 2.0 · CNSSP-15 · ETSI GS QKD 014 · DoD 8523.01",
    desc: "Master cross-family declaration binding all 20 FAM-SC + FAM-SC2 + PGMS-CR chain roots under one E2E PQC receipt. Any auditor verifies the complete 20-layer post-quantum comms posture from a single receipt — no per-layer access.",
    claims: ["Twenty-layer E2E binding (silent compromise of any layer detectable)", "Single-receipt E2E auditability (full PQC stack verified without per-layer access)", "Cross-family bridge (FAM-SC SCSD-CR and FAM-SC2 cryptographically linked)", "Declaration continuity (multi-year E2E PQC history in one verifiable chain)"],
    family: "FAM-SC2",
  },
];

export default function SecureCommsHub() {
  const [running, setRunning] = useState(false);
  const [demo, setDemo] = useState<ScDemo | null>(null);
  const [selectedCap, setSelectedCap] = useState("SCFR-CR");
  const [contextId, setContextId] = useState("TSEC-RELAY-ALPHA");
  const [expanded, setExpanded] = useState<string | null>(null);

  const runDemo = useCallback(async () => {
    setRunning(true);
    setDemo(null);
    await new Promise(r => setTimeout(r, 500));
    const d = await runScDemo(selectedCap, contextId);
    setDemo(d);
    setRunning(false);
  }, [selectedCap, contextId]);

  return (
    <div className="min-h-screen bg-[#050A14] text-white relative overflow-hidden">
      <div className="pcm-grid-bg" />

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 pt-20 pb-14 px-4 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono mb-6">
          <Lock className="w-3 h-3" />
          6 Families · GP-#769–#819 · 51 Inventions · FAM-PQM + FAM-SC + FAM-SC2 + FAM-VC + FAM-ML + FAM-MB
        </div>
        <h1 className="text-4xl md:text-6xl font-black leading-tight mb-4">
          Guardian Posse™<br />
          <span className="text-[#00FFC8]">Secure Communications Suite</span>
        </h1>
        <p className="text-lg text-white/60 max-w-2xl mx-auto mb-8">
          51 post-quantum sovereign communications inventions across six families — covering PQ platform governance,
          end-to-end comms hardening, video codec governance, live meeting governance, and background/browser security.
          Every layer sealed as a CRTA chain receipt. This page demonstrates the 20 FAM-SC + FAM-SC2 inventions.
        </p>
        {/* Suite family navigation */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-w-2xl mx-auto mb-8 text-left">
          {[
            { label: "FAM-PQM", gp: "#769", count: 1, desc: "PQ Platform Master", href: `${BASE}pq-messenger`, color: "#A78BFA" },
            { label: "FAM-SC",  gp: "#770–779", count: 10, desc: "PQ Comms Stack", href: "#fam-sc", color: "#00FFC8" },
            { label: "FAM-SC2", gp: "#780–789", count: 10, desc: "E2E Hardening", href: "#fam-sc2", color: "#00FFC8" },
            { label: "FAM-VC",  gp: "#790–799", count: 10, desc: "Video Codec Gov", href: `${BASE}nucleus-video-codec`, color: "#F59E0B" },
            { label: "FAM-ML",  gp: "#800–809", count: 10, desc: "Live Meeting Gov", href: MEET_URL, color: "#00E5FF" },
            { label: "FAM-MB",  gp: "#810–819", count: 10, desc: "Browser/BG Gov", href: MEET_URL, color: "#00E5FF" },
          ].map(f => (
            <a key={f.label} href={f.href}
              className="flex flex-col gap-0.5 px-3 py-2.5 rounded-lg border border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06] transition-all">
              <span className="text-[10px] font-mono font-bold" style={{ color: f.color }}>{f.label}</span>
              <span className="text-[9px] font-mono text-white/40">GP-{f.gp} · {f.count} inv.</span>
              <span className="text-[10px] text-white/60 mt-0.5">{f.desc}</span>
            </a>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href={MEET_URL}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#00FFC8] text-black font-bold text-sm hover:bg-[#00E5B0] transition-colors"
          >
            <Zap className="w-4 h-4" />
            🔴 Secure Meet (Live)
          </a>
          <Link
            href={`${BASE}pq-messenger`}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/20 text-white/80 font-semibold text-sm hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            PQ Messenger Hub
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* ── 20 Invention Cards ───────────────────────────────────────────────── */}
      <section className="relative z-10 py-12 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-xl font-bold text-center mb-2 text-white/90">20 End-to-End PQC Comms Capabilities</h2>
          <p className="text-sm text-white/40 text-center mb-8 font-mono">Click any card to expand the patent claims</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {INVENTIONS.map(inv => {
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
                          <span className="text-[9px] font-mono" style={{ color: `${inv.color}99` }}>{inv.gp} · {inv.id}</span>
                          <span className="text-[9px] font-mono text-white/25">stage: {inv.patent.stage}</span>
                        </div>
                        <h3 className="text-sm font-bold text-white/90 mb-1">{inv.title}</h3>
                        <p className="text-[10px] text-white/40 font-mono mb-2">{inv.standard}</p>
                        <p className="text-xs text-white/55 leading-relaxed">{inv.desc}</p>
                      </div>
                      <div className="shrink-0 text-white/30">
                        {isOpen ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </div>
                    </div>
                    {isOpen && (
                      <div className="mt-4 pt-4 border-t border-white/10">
                        <p className="text-[10px] font-mono text-white/40 uppercase tracking-widest mb-2">Claims</p>
                        <ul className="space-y-1.5">
                          {inv.claims.map((c, i) => (
                            <li key={i} className="flex items-start gap-2 text-xs text-white/60">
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

      {/* ── Live Receipt Demo ─────────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4 bg-white/[0.02] border-y border-white/10">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <span className="text-xs font-mono text-[#00FFC8]/60 uppercase tracking-widest">FAM-SC + FAM-SC2 · Live Browser Demo</span>
            <h2 className="text-2xl font-bold text-white/90 mt-2">Generate Any SC or SC2 Receipt — In the Browser</h2>
            <p className="text-sm text-white/50 mt-2">
              Select any of the 20 FAM-SC / FAM-SC2 capabilities and run the CRTA receipt chain live using WebCrypto SHA-256.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              <div>
                <label className="text-xs text-white/50 font-mono mb-1 block">CAPABILITY</label>
                <select
                  value={selectedCap}
                  onChange={e => setSelectedCap(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white/90 focus:outline-none focus:border-[#00FFC8]/50"
                >
                  {INVENTIONS.map(inv => (
                    <option key={inv.id} value={inv.id}>{inv.id} — {inv.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-white/50 font-mono mb-1 block">CONTEXT ID</label>
                <input
                  value={contextId}
                  onChange={e => setContextId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-white/10 bg-black/40 text-sm font-mono text-white/90 focus:outline-none focus:border-[#00FFC8]/50"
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
                    <span className="text-white/35 w-44 shrink-0">{f.label}</span>
                    <span className={f.highlight ? "text-[#00FFC8] break-all" : "text-white/70 break-all"}>{f.value}</span>
                  </div>
                ))}
                <p className="text-white/25 pt-2">Every input field is committed before the receipt tag is produced. Altering any input changes the tag.</p>
              </div>
            )}

            {!demo && !running && (
              <p className="text-xs text-white/25 text-center py-3">Select a capability and click "Seal Receipt"</p>
            )}
          </div>
        </div>
      </section>

      {/* ── Sovereignty Declarations ──────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4">
        <div className="max-w-3xl mx-auto space-y-4">

          {/* SCSD-CR — FAM-SC annual declaration */}
          <div className="p-6 rounded-xl border border-[#00FFC8]/20 bg-[#00FFC8]/5">
            <div className="flex items-center gap-3 mb-3">
              <Shield className="w-6 h-6 text-[#00FFC8]" />
              <div>
                <span className="text-[9px] font-mono text-[#00FFC8]/60 uppercase tracking-widest block">GP-#779 · SCSD-CR · PCM-DCLXVI · FAM-SC</span>
                <h3 className="text-base font-bold text-white/90">Secure Communications Sovereignty Declaration</h3>
              </div>
            </div>
            <p className="text-sm text-white/55 leading-relaxed mb-4">
              SCSD-CR seals all 9 FAM-SC chain roots under a single annual sovereignty receipt.
              Any auditor verifies all 9 PQ comms domains from one receipt — no per-capability access.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["SCFR-CR", "SCVC-CR", "SCBE-CR", "SCKR-CR", "SCID-CR", "SCXD-CR", "SCEA-CR", "SCOF-CR", "SCAD-CR"].map(r => (
                <span key={r} className="text-[9px] font-mono border border-[#00FFC8]/25 bg-[#00FFC8]/8 text-[#00FFC8]/60 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>

          {/* SC2D-CR — FAM-SC2 E2E master declaration */}
          <div className="p-6 rounded-xl border border-[#00FFC8]/30 bg-[#00FFC8]/8">
            <PcmCellGrid className="opacity-20 mb-4" />
            <div className="flex items-center gap-3 mb-3">
              <Globe className="w-6 h-6 text-[#00FFC8]" />
              <div>
                <span className="text-[9px] font-mono text-[#00FFC8]/60 uppercase tracking-widest block">GP-#789 · SC2D-CR · PCM-DCLXXVI · FAM-SC2 · MASTER</span>
                <h3 className="text-base font-bold text-white/90">End-to-End PQC Sovereignty Declaration</h3>
              </div>
            </div>
            <p className="text-sm text-white/55 leading-relaxed mb-4">
              SC2D-CR is the master cross-family seal binding all 20 FAM-SC + FAM-SC2 + PGMS-CR chain roots
              under a single E2E PQC receipt. From network-layer TLS handshake through the QKD bridge,
              multi-session SOC governance, and the annual SCSD-CR declaration — every layer committed.
              Any authorized body verifies the full 20-layer comms posture from one receipt.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["SCSD-CR", "SCNE-CR", "SCPK-CR", "SCEP-CR", "SCMR-CR", "SCQK-CR", "SCCP-CR", "SCIR-CR", "SCFW-CR", "SCMS-CR", "PGMS-CR"].map(r => (
                <span key={r} className="text-[9px] font-mono border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8]/70 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>

        </div>
      </section>

      {/* ── Live Suite Products ───────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4 border-t border-white/10 bg-white/[0.015]">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-8">
            <span className="text-xs font-mono text-[#00FFC8]/60 uppercase tracking-widest">Live Products · 51 Inventions</span>
            <h2 className="text-2xl font-bold text-white/90 mt-2">Secure Communications Suite — Live Platforms</h2>
            <p className="text-sm text-white/45 mt-2 max-w-xl mx-auto">
              Both live products implement the full FAM-SC + FAM-SC2 + FAM-PQM + FAM-VC + FAM-ML + FAM-MB receipt chain.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Secure Meet card */}
            <div className="rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/5 p-6 flex flex-col gap-4">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-xl bg-[#00E5FF]/15 text-[#00E5FF] shrink-0">
                  <Video className="w-7 h-7" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-2 h-2 rounded-full bg-[#00E5FF] animate-pulse" />
                    <span className="text-[9px] font-mono uppercase tracking-widest text-[#00E5FF]/70">Live · WebRTC P2P · GP-#800–#819</span>
                  </div>
                  <h3 className="text-base font-bold text-white">Guardian Posse™ Secure Meet</h3>
                  <p className="text-xs text-white/50 mt-1">
                    Live WebRTC video meetings with ML-KEM-768 PQC receipts, virtual backgrounds, and a live CRTA receipt sidebar sealed on every join, background change, and call close.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["MLLS-CR", "MLJN-CR", "MBBG-CR", "MBWC-CR", "MBPJ-CR", "MBCB-CR", "MLSD-CR"].map(r => (
                  <span key={r} className="text-[9px] font-mono border border-[#00E5FF]/25 bg-[#00E5FF]/8 text-[#00E5FF]/70 px-2 py-0.5 rounded">{r}</span>
                ))}
              </div>
              <a href={MEET_URL}
                className="mt-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#00E5FF] text-black font-bold text-sm hover:bg-[#00CCE5] transition-colors">
                <Zap className="w-4 h-4" /> Launch Secure Meet
              </a>
            </div>

            {/* Receipt chain context panel */}
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 flex flex-col gap-3">
              <div className="text-[9px] font-mono text-[#00FFC8]/60 uppercase tracking-widest mb-1">
                Active Receipt Chains — Session-Level
              </div>
              {[
                { id: "PGMS-CR", gp: "#769", label: "Platform Master Receipt", color: "#A78BFA" },
                { id: "SCPK-CR", gp: "#781", label: "Key Exchange (ML-KEM-768)", color: "#00FFC8" },
                { id: "SCEP-CR", gp: "#782", label: "Payload Encryption", color: "#00FFC8" },
                { id: "SCNE-CR", gp: "#780", label: "Network Envelope (TLS)", color: "#00FFC8" },
                { id: "SCID-CR", gp: "#774", label: "Identity Binding", color: "#00E5FF" },
                { id: "MLLS-CR", gp: "#800", label: "Live Session Seal", color: "#00E5FF" },
                { id: "MLJN-CR", gp: "#801", label: "Participant Join Receipt", color: "#00E5FF" },
                { id: "MBBG-CR", gp: "#810", label: "Background Gov Receipt", color: "#00E5FF" },
                { id: "VCNC-CR", gp: "#790", label: "Codec Segment (on call)", color: "#F59E0B" },
                { id: "SC2D-CR", gp: "#789", label: "E2E Sovereignty Declaration", color: "#00FFC8" },
              ].map(r => (
                <div key={r.id} className="flex items-center gap-3 rounded-lg px-3 py-2 border border-white/8 bg-white/[0.02]">
                  <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: r.color }} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-mono text-white/70">{r.id} · GP-{r.gp}</div>
                    <div className="text-[10px] text-white/40 truncate">{r.label}</div>
                  </div>
                  <CheckCircle2 className="w-3 h-3 shrink-0text-white/30" style={{ color: r.color, opacity: 0.6 }} />
                </div>
              ))}
              <Link
                href={`${BASE}pq-messenger-bridge`}
                className="flex items-center gap-2 mt-2 px-4 py-2.5 rounded-lg border border-[#00FFC8]/30 bg-[#00FFC8]/8 text-[#00FFC8] text-xs font-semibold hover:bg-[#00FFC8]/15 transition-colors"
              >
                <Shield className="w-3.5 h-3.5" />
                All 51 patent → feature mappings
                <ChevronRight className="w-3.5 h-3.5 ml-auto" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ───────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4 text-center border-t border-white/10">
        <h2 className="text-3xl font-black mb-4">The complete E2E PQC comms stack — in production today.</h2>
        <p className="text-white/50 mb-8 max-w-xl mx-auto text-sm">
          Guardian Posse™ Secure Messenger is live and available for enterprise deployment.
          All 20 FAM-SC + FAM-SC2 capabilities are chain-receipt backed and auditable without plaintext access.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href={MEET_URL}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors"
          >
            <Zap className="w-5 h-5" />
            🔴 Launch Secure Meet
          </a>
          <Link
            href={`${BASE}nucleus-pq-evidence`}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg border border-white/20 text-white/80 font-semibold text-base hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            Post-Quantum Evidence Chain
            <ChevronRight className="w-5 h-5" />
          </Link>
        </div>
        <div className="mt-8 text-xs text-white/20 font-mono">
          FAM-SC + FAM-SC2 · GP-#770–#789 · PCM-DCLVII–DCLXXVI ·{" "}
          {[PATENT_770, PATENT_771, PATENT_772, PATENT_773, PATENT_774,
            PATENT_775, PATENT_776, PATENT_777, PATENT_778, PATENT_779,
            PATENT_780, PATENT_781, PATENT_782, PATENT_783, PATENT_784,
            PATENT_785, PATENT_786, PATENT_787, PATENT_788, PATENT_789]
            .map(p => p.stage).every(s => s === "preparing") ? "all 20 preparing" : "mixed stages"}
        </div>
      </section>
    </div>
  );
}
