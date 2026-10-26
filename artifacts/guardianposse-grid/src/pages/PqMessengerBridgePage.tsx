/**
 * PQ Messenger Governance Bridge
 * Maps every FAM-PQM + FAM-SC + FAM-VC patent claim
 * to a live feature in the Guardian Posse™ Secure Messenger.
 *
 * GP-#769 (FAM-PQM / PGMS-CR)
 * GP-#770–#789 (FAM-SC / 20 inventions)
 * GP-#790–#799 (FAM-VC / 10 inventions)
 */
import { useState } from "react";
import { Link } from "wouter";
import {
  MessageSquare, Lock, FileText, Video, Radio, Key, Users,
  ArrowLeftRight, AlertTriangle, WifiOff, Bot, Shield,
  CheckCircle2, ExternalLink, ChevronRight, Film, Layout,
  ImageIcon, Activity, Cpu, Layers, BarChart2, HardDrive,
  Globe, Zap, Info,
} from "lucide-react";
import { PcmCellGrid } from "@/components/PcmCellGrid";

const BASE = import.meta.env.BASE_URL;
const MESSENGER_URL = "https://post-quantum-messnger.replit.app";

type PatentMap = {
  gp: string;
  id: string;
  icon: React.ElementType;
  color: string;
  title?: string;
  family: "FAM-PQM" | "FAM-SC" | "FAM-SC2" | "FAM-VC";
  feature: string;        // live messenger feature name
  featureDesc: string;    // what the user sees in the app
  claim: string;          // what the patent seals / proves
  standards: string;
};

const MAPPINGS: PatentMap[] = [
  /* ── FAM-PQM ─────────────────────────────────────────────────────────── */
  {
    gp: "GP-#769", id: "PGMS-CR", icon: MessageSquare, color: "#00FFC8",
    family: "FAM-PQM",
    feature: "Secure Messenger Platform",
    featureDesc: "The live app at post-quantum-messnger.replit.app — every message, call, and file transfer.",
    claim: "PGMS-CR is the master receipt sealing the entire session: ML-KEM-768 group key + ML-DSA-65 sender + participant Merkle root. It is the chain root from which all 30 FAM-SC/FAM-VC receipts hang.",
    standards: "NIST FIPS 203/204 · NSA CNSA 2.0 · CNSSI 1253",
  },
  /* ── FAM-SC ─────────────────────────────────────────────────────────── */
  {
    gp: "GP-#770", id: "SCFR-CR", icon: FileText, color: "#00FFC8",
    family: "FAM-SC",
    feature: "Send File",
    featureDesc: "Attach and send any file — policy doc, audit finding, incident report, or baseline config.",
    claim: "Seals the file content hash + ML-KEM-768 recipient key-wrap + ML-DSA-65 sender signature. Proves quantum-resistant delivery without decrypting the file.",
    standards: "NIST FIPS 203/204 · NIST SP 800-175B",
  },
  {
    gp: "GP-#771", id: "SCVC-CR", icon: Video, color: "#00E5FF",
    family: "FAM-SC",
    feature: "Voice / Video Call",
    featureDesc: "Start a PQ-secured call with one or more participants.",
    claim: "Seals the per-call ML-KEM-768 session key + participant Merkle root + duration + dropout events. Proves a quantum-resistant call occurred without recording content.",
    standards: "NIST FIPS 203/204 · RFC 8827 WebRTC",
  },
  {
    gp: "GP-#772", id: "SCBE-CR", icon: Radio, color: "#A78BFA",
    family: "FAM-SC",
    feature: "Broadcast Message",
    featureDesc: "Send a 1-to-N encrypted message to a group, team, or channel.",
    claim: "Seals the 1-to-N ML-KEM-768 encapsulation root + ML-DSA-65 broadcaster signature. Proves a quantum-resistant broadcast reached a specific recipient set without revealing plaintext.",
    standards: "NIST FIPS 203/204 · OASIS CAP 1.2",
  },
  {
    gp: "GP-#773", id: "SCKR-CR", icon: Key, color: "#F59E0B",
    family: "FAM-SC",
    feature: "Automatic Key Rotation",
    featureDesc: "Keys rotate automatically at each session boundary — users don't see this; it happens silently.",
    claim: "Seals old key commitment + new key commitment + rotation authority signature. Compromise bounded to one session; out-of-band rotation is chain-detectable.",
    standards: "NIST FIPS 203 · NIST SP 800-57 Part 1",
  },
  {
    gp: "GP-#774", id: "SCID-CR", icon: Users, color: "#34D399",
    family: "FAM-SC",
    feature: "User Identity / Login",
    featureDesc: "Sign in with your Guardian Posse™ identity — every message is bound to your verified identity.",
    claim: "Seals the identity proof (credential type + ML-DSA-65 public key commitment) into every message receipt. Identity substitution between sessions is chain-detectable.",
    standards: "NIST FIPS 204 · NIST SP 800-63B",
  },
  {
    gp: "GP-#775", id: "SCXD-CR", icon: ArrowLeftRight, color: "#60A5FA",
    family: "FAM-SC",
    feature: "Cross-Organization Messaging",
    featureDesc: "Message a contact in a different organization, classification domain, or sovereign boundary.",
    claim: "Seals the source domain hash + target domain hash + ML-KEM-768 re-encapsulation + guard filter decision. Cross-domain information flow is chain-evidenced without exposing payload.",
    standards: "NIST FIPS 203/204 · DISA Cross-Domain Policy",
  },
  {
    gp: "GP-#776", id: "SCEA-CR", icon: AlertTriangle, color: "#EF4444",
    family: "FAM-SC",
    feature: "Emergency Authentication",
    featureDesc: "Authenticate and send a message when the normal credential chain is unavailable (network outage, device loss).",
    claim: "Seals the emergency credential type + time-bounded ML-KEM-768 key + ML-DSA-65 authority grant. Emergency auth cannot be extended beyond its committed window.",
    standards: "NIST FIPS 203/204 · NIST SP 800-63B · CNSSI 1253",
  },
  {
    gp: "GP-#777", id: "SCOF-CR", icon: WifiOff, color: "#A78BFA",
    family: "FAM-SC",
    feature: "Offline / Air-Gap Mode",
    featureDesc: "Continue messaging without network connectivity — receipts queue locally and sync when reconnected.",
    claim: "Seals the offline session bound + queued receipt root + sync attestation. Offline messages cannot be silently injected or reordered on reconnect.",
    standards: "NIST FIPS 203/204 · NSA CNSA 2.0 · DoD 8523.01",
  },
  {
    gp: "GP-#778", id: "SCAD-CR", icon: Bot, color: "#F59E0B",
    family: "FAM-SC",
    feature: "Admin Delegation",
    featureDesc: "An admin delegates send-on-behalf or moderation authority to another user.",
    claim: "Seals the delegating identity + delegated identity + scope hash + expiry. Unauthorized delegation scope expansion is chain-detectable.",
    standards: "NIST FIPS 204 · NIST SP 800-162 ABAC",
  },
  {
    gp: "GP-#779", id: "SCSD-CR", icon: Globe, color: "#00FFC8",
    family: "FAM-SC",
    feature: "Annual Sovereignty Declaration",
    featureDesc: "Yearly audit declaration of the full comms posture — submitted to accreditation authority.",
    claim: "Master annual seal binding all FAM-SC chain roots. Any auditor can verify the full PQC comms posture for the calendar year from one receipt.",
    standards: "NSA CNSA 2.0 · CNSSP-15 · NIST SP 800-53 CA-2",
  },
  /* ── FAM-SC2 ────────────────────────────────────────────────────────── */
  {
    gp: "GP-#780", id: "SCNE-CR", icon: Shield, color: "#00FFC8",
    family: "FAM-SC2",
    feature: "Network Transport (TLS)",
    featureDesc: "Every connection from the messenger app to the server uses PQ-hardened TLS.",
    claim: "Seals the TLS handshake transcript + ML-KEM-768 encapsulation + ML-DSA-65 server cert. Network-layer interception or downgrade to classical TLS is chain-detectable.",
    standards: "IETF RFC 9420 MLS · NIST FIPS 203/204 · NSA CNSA 2.0",
  },
  {
    gp: "GP-#781", id: "SCPK-CR", icon: Key, color: "#A78BFA",
    family: "FAM-SC2",
    feature: "Key Exchange (Session Start)",
    featureDesc: "At the start of every conversation, PQ keys are exchanged and committed.",
    claim: "Seals the ML-KEM-768 public key commitment + initiator ML-DSA-65 + responder ML-DSA-65. Classical ECDH downgrade at session initiation is chain-detectable.",
    standards: "NIST FIPS 203/204 · IETF RFC 9420 MLS",
  },
  {
    gp: "GP-#782", id: "SCEP-CR", icon: Lock, color: "#34D399",
    family: "FAM-SC2",
    feature: "Send Message (Payload)",
    featureDesc: "Every message payload — text, emoji, link — is encrypted and committed per-message.",
    claim: "Seals ciphertext hash + ML-KEM-768 session key binding + ML-DSA-65 sender. Ciphertext substitution between encrypt and deliver is chain-detectable.",
    standards: "NIST FIPS 203/204 · IETF RFC 9420 MLS",
  },
  {
    gp: "GP-#783", id: "SCMR-CR", icon: CheckCircle2, color: "#60A5FA",
    family: "FAM-SC2",
    feature: "Message Read Receipt",
    featureDesc: "Blue tick / read receipt — the recipient's confirmation that a message was received and decrypted.",
    claim: "Seals the message ID commitment + recipient identity + decryption attestation + timestamp. Read receipts cannot be forged or retroactively inserted.",
    standards: "NIST FIPS 203/204 · NIST SP 800-53 AU-10",
  },
  {
    gp: "GP-#784", id: "SCQK-CR", icon: Cpu, color: "#F59E0B",
    family: "FAM-SC2",
    feature: "QKD Bridge (Hardware Key Source)",
    featureDesc: "When a QKD appliance is present, keys originate from quantum hardware — the messenger transparently uses QKD-sourced keying material.",
    claim: "Seals the QKD device identifier + key material commitment + ML-KEM-768 binding. QKD-to-software key substitution is chain-detectable.",
    standards: "ETSI GS QKD 014 · NIST IR 8413 · NSA CNSA 2.0",
  },
  {
    gp: "GP-#785", id: "SCCP-CR", icon: Layers, color: "#A78BFA",
    family: "FAM-SC2",
    feature: "Channel Security Policy",
    featureDesc: "Each channel (room, thread, group) has a committed security policy — classification level, allowed domains, key rotation frequency.",
    claim: "Seals the channel policy hash + enforcing authority signature. Unauthorized policy downgrade on a channel is chain-detectable.",
    standards: "NIST FIPS 203/204 · NIST SP 800-53 AC-3 · CNSSI 1253",
  },
  {
    gp: "GP-#786", id: "SCIR-CR", icon: AlertTriangle, color: "#EF4444",
    family: "FAM-SC2",
    feature: "Security Incident Trigger",
    featureDesc: "When a security event is detected (invalid key, anomalous read, unauthorized attempt) the messenger triggers an incident receipt.",
    claim: "Seals incident type + affected session ID + evidence hash + responder authority. Incident records cannot be silently deleted from the audit chain.",
    standards: "NIST FIPS 203/204 · NIST SP 800-61 · CMMC L2 IR.2.092",
  },
  {
    gp: "GP-#787", id: "SCFW-CR", icon: HardDrive, color: "#34D399",
    family: "FAM-SC2",
    feature: "Device Attestation (Session Start)",
    featureDesc: "The device's firmware and OS state is attested at the start of every messenger session.",
    claim: "Seals the firmware version hash + platform TPM/enclave quote + session key binding. A compromised device starting a session without valid attestation is chain-detectable.",
    standards: "NIST SP 800-193 · TCG TPM 2.0 · NIST FIPS 203",
  },
  {
    gp: "GP-#788", id: "SCMS-CR", icon: BarChart2, color: "#00E5FF",
    family: "FAM-SC2",
    feature: "Multi-Session Governance",
    featureDesc: "The governance posture of all active and historical sessions is tracked and provable as a single chain.",
    claim: "Seals session-set Merkle root + SOC governance score + anomaly flag. Cross-session pattern suppression by an adversary is chain-detectable.",
    standards: "NIST FIPS 203/204 · NIST SP 800-53 AU-12 · CMMC L2",
  },
  {
    gp: "GP-#789", id: "SC2D-CR", icon: Globe, color: "#00FFC8",
    family: "FAM-SC2",
    feature: "E2E Sovereignty Declaration (Master)",
    featureDesc: "The master annual declaration binding all 20 FAM-SC + FAM-SC2 + PGMS-CR receipts — one receipt covering the full stack.",
    claim: "Seals all 20 chain roots + codec suite hash + declaring authority ML-DSA-65. Any auditor verifies the full 21-layer PQC comms posture from one receipt without per-layer access.",
    standards: "NSA CNSA 2.0 · CNSSP-15 · SMPTE ST 2110 · DoD 8523.01",
  },
  /* ── FAM-VC ─────────────────────────────────────────────────────────── */
  {
    gp: "GP-#790", id: "VCNC-CR", icon: Film, color: "#00FFC8",
    family: "FAM-VC",
    feature: "Video Call — Codec Segment",
    featureDesc: "Each video segment in a call is compressed by the Nucleus LZ77 codec and sealed.",
    claim: "Seals Nucleus LZ77 codec ID + compression ratio + ML-KEM-768 encrypted segment + ML-DSA-65 per-segment signature. Codec substitution mid-call (H.264/H.265 swap) is chain-detectable without decrypting the video.",
    standards: "NIST FIPS 203/204 · ISO/IEC 14496-10 H.264 · NSA CNSA 2.0",
  },
  {
    gp: "GP-#791", id: "VCGP-CR", icon: Layout, color: "#A78BFA",
    family: "FAM-VC",
    feature: "Video Call — GOP Boundary",
    featureDesc: "At each Group-of-Pictures boundary in the video call, a fresh PQ key and codec window state is committed.",
    claim: "Seals LZ77 32KB window state + fresh ML-KEM-768 key per GOP. GOP splicing from a different call session changes the codec window state — chain-detectable without decrypting the video.",
    standards: "NIST FIPS 203 · ITU-T H.264 §7.4.1 · NIST SP 800-57",
  },
  {
    gp: "GP-#792", id: "VCFI-CR", icon: ImageIcon, color: "#34D399",
    family: "FAM-VC",
    feature: "Video Call — Frame Integrity",
    featureDesc: "Every individual video frame (I, P, or B frame) in the call is signed.",
    claim: "Seals frame type + quantization parameters + ML-DSA-65 per-frame signature. Single-frame substitution within a GOP is detectable without decoding the full reference chain.",
    standards: "NIST FIPS 204 ML-DSA · ISO/IEC 14496-10 §6 · NIST SP 800-53 AU-10",
  },
  {
    gp: "GP-#793", id: "VCBW-CR", icon: Activity, color: "#F59E0B",
    family: "FAM-VC",
    feature: "Video Call — Quality Adaptation",
    featureDesc: "When the call quality drops and the codec adapts (lower bitrate, reduced resolution), that decision is sealed.",
    claim: "Seals observed bandwidth + quality level chosen + compression ratio + delivery latency. MitM-induced quality degradation produces readings inconsistent with delivery latency — chain-detectable.",
    standards: "NIST FIPS 203/204 · RFC 8216 HLS · ISO/IEC 23009-1 DASH",
  },
  {
    gp: "GP-#794", id: "VCKS-CR", icon: Cpu, color: "#60A5FA",
    family: "FAM-VC",
    feature: "Video Call — Codec Identity Proof",
    featureDesc: "Proves which codec produced the video call without decrypting the stream.",
    claim: "Seals Nucleus LZ77 back-reference sequence commitment HMAC-bound to ML-KEM-768 session key. A re-encode with H.264/H.265/AV1 changes the keystream commitment — codec substitution chain-detectable.",
    standards: "NIST FIPS 203 · NIST FIPS 198-1 HMAC · NSA CNSA 2.0",
  },
  {
    gp: "GP-#795", id: "VCMT-CR", icon: Layers, color: "#EC4899",
    family: "FAM-VC",
    feature: "Video Call — Audio + Video Sync",
    featureDesc: "The audio track, video track, and metadata track of the call are sealed together with A/V drift measurement.",
    claim: "Seals video + audio + metadata track hashes under a Merkle root with A/V drift. Adversarial track desync (delay one track's segments) produces drift inconsistent with the Merkle root — chain-detectable.",
    standards: "NIST FIPS 203/204 · ISO/IEC 14496-12 ISOBMFF · SMPTE ST 2110",
  },
  {
    gp: "GP-#796", id: "VCST-CR", icon: BarChart2, color: "#F59E0B",
    family: "FAM-VC",
    feature: "Video Call — Call Quality Telemetry",
    featureDesc: "Call quality metrics (jitter, packet loss, RTT, encode latency) are sealed per epoch during the call.",
    claim: "Seals network metrics + codec metrics + security metrics per epoch. SLA disputes and security-posture deviations are resolvable from the receipt chain without mutable log access.",
    standards: "NIST FIPS 203/204 · RFC 3550 RTP · NIST SP 800-53 AU-12",
  },
  {
    gp: "GP-#797", id: "VCRK-CR", icon: Key, color: "#00FFC8",
    family: "FAM-VC",
    feature: "Video Call — Video Key Rotation",
    featureDesc: "The ML-KEM-768 key rotates at every GOP boundary during the call — forward secrecy bounded to one GOP.",
    claim: "Seals old key commitment + new key hash + rotation authority ML-DSA-65 + GOP boundary tag. Key compromise is bounded to one codec GOP; out-of-band rotation is chain-detectable.",
    standards: "NIST FIPS 203 ML-KEM · NIST SP 800-57 Part 1 · RFC 8216 §4.3.5",
  },
  {
    gp: "GP-#798", id: "VCOP-CR", icon: HardDrive, color: "#A78BFA",
    family: "FAM-VC",
    feature: "Call Recording — Offline Playback",
    featureDesc: "Recorded calls sealed for authorized offline playback. The decryption key is escrowed under the authority's PQ key.",
    claim: "Seals ML-KEM-768 session key wrapped under authority long-term ML-KEM-768 public key (PQ key escrow) + recording authority ML-DSA-65 + storage integrity hash. Classical RSA harvest-now-decrypt-later attack on recordings is closed.",
    standards: "NIST FIPS 203/204 · NSA CNSA 2.0 · NIST SP 800-111 · CNSSI 1253",
  },
  {
    gp: "GP-#799", id: "VC2D-CR", icon: Globe, color: "#00FFC8",
    title: "Video Sovereignty Declaration",
    family: "FAM-VC",
    feature: "Video Sovereignty Declaration (Master)",
    featureDesc: "Master cross-capability seal binding all 9 FAM-VC chain roots + Nucleus codec suite hash — the full video streaming posture in one receipt.",
    claim: "Seals all 9 FAM-VC chain roots + codec suite hash under one E2E receipt. Any inspector verifies the full PQC codec video posture from one receipt without per-layer access.",
    standards: "NSA CNSA 2.0 · CNSSP-15 · SMPTE ST 2110 · DoD 8523.01",
  },
];

const FAMILY_META = {
  "FAM-PQM": { color: "#00FFC8", label: "FAM-PQM · GP-#769 · 1 invention", desc: "The master receipt — every session sealed at the platform level." },
  "FAM-SC":  { color: "#00E5FF", label: "FAM-SC · GP-#770–#779 · 10 inventions", desc: "Foundational PQ comms stack: file transfer, calls, broadcast, key rotation, identity, cross-domain, emergency auth, offline, admin delegation, sovereignty." },
  "FAM-SC2": { color: "#A78BFA", label: "FAM-SC2 · GP-#780–#789 · 10 inventions", desc: "End-to-end PQC hardening: network TLS, key exchange, payload encryption, read receipts, QKD bridge, channel policy, incident response, device attestation, multi-session governance, E2E declaration." },
  "FAM-VC":  { color: "#F59E0B", label: "FAM-VC · GP-#790–#799 · 10 inventions", desc: "Native codec video streaming: Nucleus LZ77 + ML-KEM-768 per-segment seal, GOP boundary, per-frame integrity, adaptive bandwidth, codec identity, multi-track sync, telemetry, key rotation, offline playback, video sovereignty." },
} as const;

function FamilySection({ family, items }: { family: keyof typeof FAMILY_META; items: PatentMap[] }) {
  const meta = FAMILY_META[family];
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <div className="mb-10">
      <div className="flex items-center gap-3 mb-4">
        <div className="h-px flex-1" style={{ background: `${meta.color}30` }} />
        <div className="text-[13px] font-mono uppercase tracking-widest px-3 py-1 rounded-full border" style={{ color: meta.color, borderColor: `${meta.color}40`, background: `${meta.color}10` }}>
          {meta.label}
        </div>
        <div className="h-px flex-1" style={{ background: `${meta.color}30` }} />
      </div>
      <p className="text-xs text-white/40 text-center mb-5">{meta.desc}</p>
      <div className="space-y-2">
        {items.map(m => {
          const isOpen = expanded === m.id;
          return (
            <div
              key={m.id}
              className="rounded-lg border border-white/8 bg-white/[0.025] hover:border-white/15 transition-colors cursor-pointer"
              onClick={() => setExpanded(isOpen ? null : m.id)}
            >
              <div className="flex items-center gap-4 px-4 py-3">
                <div className="p-1.5 rounded-lg shrink-0" style={{ background: `${m.color}18` }}>
                  <m.icon className="w-4 h-4" style={{ color: m.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="text-xs font-bold text-white/90">{m.feature}</span>
                    <span className="text-[13px] font-mono text-white/30">{m.gp} · {m.id}</span>
                  </div>
                  <p className="text-[13px] text-white/45 leading-snug mt-0.5">{m.featureDesc}</p>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 text-white/25 shrink-0 transition-transform ${isOpen ? "rotate-90" : ""}`} />
              </div>
              {isOpen && (
                <div className="border-t border-white/8 px-4 py-3 space-y-3">
                  <div>
                    <p className="text-[13px] font-mono text-white/30 uppercase tracking-widest mb-1">What {m.id} seals / proves</p>
                    <p className="text-xs text-white/65 leading-relaxed">{m.claim}</p>
                  </div>
                  <p className="text-[13px] font-mono" style={{ color: `${m.color}80` }}>{m.standards}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function PqMessengerBridgePage() {
  const families = (["FAM-PQM", "FAM-SC", "FAM-SC2", "FAM-VC"] as const);
  const grouped = Object.fromEntries(
    families.map(f => [f, MAPPINGS.filter(m => m.family === f)])
  ) as Record<typeof families[number], PatentMap[]>;

  return (
    <div className="min-h-screen bg-[#050A14] text-white relative overflow-hidden">
      <div className="pcm-grid-bg" />

      {/* ── Hero ── */}
      <section className="relative z-10 pt-20 pb-12 px-4 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono mb-6">
          <MessageSquare className="w-3 h-3" />
          PQ Messenger Governance Bridge · 31 Inventions · FAM-PQM + FAM-SC + FAM-SC2 + FAM-VC
        </div>
        <h1 className="text-4xl md:text-5xl font-black leading-tight mb-4">
          Every Messenger Feature,<br />
          <span className="text-[#00FFC8]">Every Patent — Mapped.</span>
        </h1>
        <p className="text-base text-white/55 max-w-2xl mx-auto mb-8">
          The Guardian Posse™ Secure Messenger at{" "}
          <a href={MESSENGER_URL} target="_blank" rel="noopener noreferrer" className="text-[#00FFC8] hover:underline">post-quantum-messnger.replit.app</a>{" "}
          is the live product where 31 patents (GP-#769–#799) run in production.
          This page maps every app feature to the specific patent claim it exercises.
        </p>

        {/* Quick stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-2xl mx-auto mb-8">
          {[
            { label: "FAM-PQM", value: "1", sub: "Platform master receipt" },
            { label: "FAM-SC", value: "10", sub: "Comms stack patents" },
            { label: "FAM-SC2", value: "10", sub: "E2E hardening patents" },
            { label: "FAM-VC", value: "10", sub: "Video streaming patents" },
          ].map(s => (
            <div key={s.label} className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-center">
              <div className="text-2xl font-black text-[#00FFC8]">{s.value}</div>
              <div className="text-[13px] font-mono text-white/50 uppercase tracking-widest">{s.label}</div>
              <div className="text-[13px] text-white/30 mt-0.5">{s.sub}</div>
            </div>
          ))}
        </div>

        {/* Launch + docs buttons */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href={MESSENGER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-7 py-3 rounded-lg bg-[#00FFC8] text-black font-black text-sm hover:bg-[#00E5B0] transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
            Open Live Messenger
          </a>
          <Link
            href={`${BASE}secure-comms`}
            className="inline-flex items-center gap-2 px-7 py-3 rounded-lg border border-white/20 text-white/80 font-semibold text-sm hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            <Shield className="w-4 h-4" />
            SC Capabilities Hub (20 inv)
          </Link>
          <Link
            href={`${BASE}pqc-video-stream`}
            className="inline-flex items-center gap-2 px-7 py-3 rounded-lg border border-white/20 text-white/80 font-semibold text-sm hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            <Film className="w-4 h-4" />
            Video Streaming Hub (10 inv)
          </Link>
        </div>
      </section>

      {/* ── How it connects ── */}
      <section className="relative z-10 py-8 px-4 border-y border-white/8 bg-white/[0.02]">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-[#00FFC8] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-white/90 mb-1">How the patents connect to the live app</p>
              <p className="text-sm text-white/50 leading-relaxed">
                The live messenger implements the ML-KEM-768 + ML-DSA-65 cryptographic stack and CRTA receipt
                architecture described in these 31 patents. Each patent defines <em>what gets sealed and how the
                seal proves a specific security property</em> — not just that encryption happened, but that a
                specific algorithm, key, participant set, or codec was used, and that tampering with any of those
                elements is chain-detectable. The live receipts the messenger generates are the same structure as
                the WebCrypto demos on our hub pages. The patent claims are the formal legal claims on that architecture.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Feature → Patent mapping ── */}
      <section className="relative z-10 py-14 px-4">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-xl font-bold text-center mb-2 text-white/90">31 Patent Claims → Live Messenger Features</h2>
          <p className="text-xs text-white/35 text-center font-mono mb-10">Click any row to see what the patent seals and which standards it cites</p>
          {families.map(f => (
            <FamilySection key={f} family={f} items={grouped[f]} />
          ))}
        </div>
      </section>

      {/* ── Sovereignty declaration ── */}
      <section className="relative z-10 py-12 px-4 border-t border-white/8">
        <div className="max-w-3xl mx-auto">
          <div className="p-6 rounded-xl border border-[#00FFC8]/30 bg-[#00FFC8]/8">
            <PcmCellGrid className="opacity-20 mb-4" />
            <div className="flex items-center gap-3 mb-3">
              <Globe className="w-6 h-6 text-[#00FFC8]" />
              <div>
                <span className="text-[13px] font-mono text-[#00FFC8]/60 uppercase tracking-widest block">SC2D-CR · VC2D-CR · PGMS-CR · MASTER BRIDGE</span>
                <h3 className="text-base font-bold text-white/90">Three Master Receipts, One Messenger</h3>
              </div>
            </div>
            <p className="text-sm text-white/55 leading-relaxed mb-4">
              Every live messenger session generates receipts at three sovereignty levels simultaneously:
              PGMS-CR (platform master), SC2D-CR (20-layer comms stack), and VC2D-CR (10-layer video codec stack).
              An authorized auditor can verify the full 31-patent posture from those three receipts — without
              inspecting message content, recording streams, or accessing server logs.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["PGMS-CR", "SC2D-CR", "VC2D-CR", "ML-KEM-768", "ML-DSA-65", "Nucleus LZ77", "NIST FIPS 203", "NIST FIPS 204", "NSA CNSA 2.0"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8]/70 px-2 py-0.5 rounded">{r}</span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="relative z-10 py-14 px-4 text-center border-t border-white/8">
        <h2 className="text-3xl font-black mb-4">31 patents. One live product.</h2>
        <p className="text-white/45 mb-8 max-w-xl mx-auto text-sm">
          The only post-quantum secure messenger where every feature is chain-receipt backed,
          every algorithm is patent-protected, and every session is auditable without plaintext access.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <a
            href={MESSENGER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors"
          >
            <Zap className="w-5 h-5" />
            Open Messenger
          </a>
          <Link
            href={`${BASE}pq-messenger`}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg border border-white/20 text-white/80 font-semibold text-base hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            PGMS-CR Patent Page
            <ChevronRight className="w-5 h-5" />
          </Link>
        </div>
        <div className="mt-8 text-xs text-white/20 font-mono">
          FAM-PQM · FAM-SC · FAM-SC2 · FAM-VC · GP-#769–#799 · PCM-DCLVI–DCLXXXVI · 31 inventions
        </div>
      </section>
    </div>
  );
}
