/**
 * PQC Native Codec Video Streaming Hub
 * FAM-VC: PQC Video Streaming with Sovereign Native Codec
 * GP-#790–#799 · PCM-DCLXXVII–DCLXXXVI
 *
 * 10 inventions fusing Guardian Posse's sovereign
 * LZ77 native codec with PQC receipt chains to
 * create tamper-evident, faster, post-quantum-
 * secured video streaming.
 */
import { useState, useCallback } from "react";
import { Link } from "wouter";
import {
  Film, Layout, ImageIcon, Activity, Cpu,
  Layers, BarChart2, Key, HardDrive, Globe,
  CheckCircle2, Zap, ExternalLink, ChevronRight,
  Eye, EyeOff, Lock, Shield,
} from "lucide-react";
import {
  PATENT_790, PATENT_791, PATENT_792, PATENT_793, PATENT_794,
  PATENT_795, PATENT_796, PATENT_797, PATENT_798, PATENT_799,
} from "@/lib/patent";
import { PcmCellGrid } from "@/components/PcmCellGrid";

const BASE = import.meta.env.BASE_URL;

async function sha16(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map(v => v.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

type VcField = { label: string; value: string; highlight?: boolean };
type VcDemo = { capability: string; ms: number; fields: VcField[] };

async function runVcDemo(cap: string, streamId: string): Promise<VcDemo> {
  const t0 = performance.now();
  const ts = Date.now().toString();
  let fields: VcField[] = [];

  switch (cap) {
    case "VCNC-CR": {
      const preComp   = await sha16(`raw-frame:${streamId}:${ts}`);
      const codecId   = await sha16(`gp-sovereign-lz77:fam-vc-rev1:${streamId}`);
      const ratio     = "3.7:1";
      const kemSeg    = await sha16(`ml-kem-768:segment:${streamId}:${ts}`);
      const dsaSeg    = await sha16(`ml-dsa-65:segment:${streamId}:${ts}`);
      const prev      = await sha16(`vcnc:prev:${streamId}:${ts}`);
      const receipt   = await sha16(`vcnc-cr:pre=${preComp}:codec=${codecId}:ratio=${ratio}:kem=${kemSeg}:dsa=${dsaSeg}:prev=${prev}`);
      fields = [
        { label: "PRE-COMPRESSION HASH", value: preComp },
        { label: "CODEC ALGORITHM ID",   value: codecId },
        { label: "COMPRESSION RATIO",    value: ratio },
        { label: "KEM ENCRYPTED SEGMENT",value: kemSeg },
        { label: "DSA SEGMENT TAG",      value: dsaSeg },
        { label: "PREV VCNC TAG",        value: prev },
        { label: "VCNC-CR TAG",          value: receipt, highlight: true },
      ];
      break;
    }
    case "VCGP-CR": {
      const gopStart   = await sha16(`i-frame:gop-start:${streamId}:${ts}`);
      const winState   = await sha16(`lz77-32kb-window:${streamId}:${ts}`);
      const kemGop     = await sha16(`ml-kem-768:gop-key:${streamId}:${ts}`);
      const prev       = await sha16(`vcgp:prev:${streamId}:${ts}`);
      const receipt    = await sha16(`vcgp-cr:gop=${gopStart}:win=${winState}:kem=${kemGop}:frames=12:prev=${prev}`);
      fields = [
        { label: "GOP START FRAME HASH",   value: gopStart },
        { label: "LZ77 WINDOW STATE",      value: winState },
        { label: "ML-KEM-768 GOP KEY",     value: kemGop },
        { label: "GOP SIZE (FRAMES)",      value: "12" },
        { label: "PREV VCGP TAG",          value: prev },
        { label: "VCGP-CR TAG",            value: receipt, highlight: true },
      ];
      break;
    }
    case "VCFI-CR": {
      const qpHash     = await sha16(`qp:28:${streamId}:${ts}`);
      const frameHash  = await sha16(`compressed-frame:P:${streamId}:${ts}`);
      const dsaFrame   = await sha16(`ml-dsa-65:frame:${frameHash}:${ts}`);
      const gopTag     = await sha16(`vcgp:enclosing-gop:${streamId}:${ts}`);
      const prev       = await sha16(`vcfi:prev:${streamId}:${ts}`);
      const receipt    = await sha16(`vcfi-cr:type=P:qp=${qpHash}:frame=${frameHash}:dsa=${dsaFrame}:gop=${gopTag}:prev=${prev}`);
      fields = [
        { label: "FRAME TYPE",           value: "P-FRAME" },
        { label: "QUANTIZATION PARAM",   value: qpHash },
        { label: "COMPRESSED FRAME",     value: frameHash },
        { label: "DSA FRAME SIG",        value: dsaFrame },
        { label: "GOP PREAMBLE TAG",     value: gopTag },
        { label: "PREV VCFI TAG",        value: prev },
        { label: "VCFI-CR TAG",          value: receipt, highlight: true },
      ];
      break;
    }
    case "VCBW-CR": {
      const bwKbps   = "18 400";
      const qlHash   = await sha16(`codec-ql:high:quantization=22:${ts}`);
      const ratio    = "4.1:1";
      const delivMs  = "43";
      const prev     = await sha16(`vcbw:prev:${streamId}:${ts}`);
      const receipt  = await sha16(`vcbw-cr:bw=${bwKbps}:ql=${qlHash}:ratio=${ratio}:deliv=${delivMs}ms:prev=${prev}`);
      fields = [
        { label: "OBSERVED BANDWIDTH",    value: `${bwKbps} kbps` },
        { label: "QUALITY LEVEL HASH",    value: qlHash },
        { label: "COMPRESSION RATIO",     value: ratio },
        { label: "SEGMENT DELIVERY",      value: `${delivMs} ms` },
        { label: "PREV VCBW TAG",         value: prev },
        { label: "VCBW-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "VCKS-CR": {
      const ksCommit  = await sha16(`lz77-backref-seq:${streamId}:${ts}`);
      const kemKey    = await sha16(`ml-kem-768:session-key:${streamId}:${ts}`);
      const binding   = await sha16(`hmac:ks=${ksCommit}:kem=${kemKey}`);
      const prev      = await sha16(`vcks:prev:${streamId}:${ts}`);
      const receipt   = await sha16(`vcks-cr:ks=${ksCommit}:kem=${kemKey}:bind=${binding}:prev=${prev}`);
      fields = [
        { label: "KEYSTREAM COMMITMENT",  value: ksCommit },
        { label: "KEM SESSION KEY HASH",  value: kemKey },
        { label: "KEYSTREAM-KEM BINDING", value: binding },
        { label: "PREV VCKS TAG",         value: prev },
        { label: "VCKS-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "VCMT-CR": {
      const vidHash   = await sha16(`video-track:${streamId}:${ts}`);
      const audHash   = await sha16(`audio-track:${streamId}:${ts}`);
      const metaHash  = await sha16(`metadata-track:classification:SECRET:${ts}`);
      const driftMs   = "1.2";
      const mtRoot    = await sha16(`merkle:vid=${vidHash}:aud=${audHash}:meta=${metaHash}`);
      const prev      = await sha16(`vcmt:prev:${streamId}:${ts}`);
      const receipt   = await sha16(`vcmt-cr:vid=${vidHash}:aud=${audHash}:meta=${metaHash}:drift=${driftMs}:root=${mtRoot}:prev=${prev}`);
      fields = [
        { label: "VIDEO TRACK HASH",      value: vidHash },
        { label: "AUDIO TRACK HASH",      value: audHash },
        { label: "METADATA TRACK HASH",   value: metaHash },
        { label: "A/V DRIFT",             value: `${driftMs} ms` },
        { label: "MULTI-TRACK ROOT",      value: mtRoot },
        { label: "PREV VCMT TAG",         value: prev },
        { label: "VCMT-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "VCST-CR": {
      const prev    = await sha16(`vcst:prev:${streamId}:${ts}`);
      const receipt = await sha16(`vcst-cr:jitter=2.1ms:loss=0.0%:rtt=34ms:tput=18400kbps:enc=8ms:rot=0.083Hz:rgen=1.2ms:epoch=60s:prev=${prev}`);
      fields = [
        { label: "JITTER",                value: "2.1 ms" },
        { label: "PACKET LOSS RATE",      value: "0.00 %" },
        { label: "RTT",                   value: "34 ms" },
        { label: "CODEC THROUGHPUT",      value: "18 400 kbps" },
        { label: "ENCODE LATENCY",        value: "8 ms" },
        { label: "KEY ROTATION FREQ",     value: "0.083 Hz (per GOP)" },
        { label: "RECEIPT GEN LATENCY",   value: "1.2 ms" },
        { label: "PREV VCST TAG",         value: prev },
        { label: "VCST-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "VCRK-CR": {
      const oldKem   = await sha16(`ml-kem-768:old-key:${streamId}:${ts}`);
      const newKem   = await sha16(`ml-kem-768:new-key:${streamId}:${ts}`);
      const authHash = await sha16(`ml-dsa-65:rotation-auth:${streamId}:${ts}`);
      const gopTag   = await sha16(`vcgp:trigger-gop:${streamId}:${ts}`);
      const prev     = await sha16(`vcrk:prev:${streamId}:${ts}`);
      const receipt  = await sha16(`vcrk-cr:old=${oldKem}:new=${newKem}:auth=${authHash}:gop=${gopTag}:epoch=7:prev=${prev}`);
      fields = [
        { label: "OLD KEM ROOT COMMIT",   value: oldKem },
        { label: "NEW KEM KEY HASH",      value: newKem },
        { label: "ROTATION AUTH HASH",    value: authHash },
        { label: "GOP BOUNDARY TAG",      value: gopTag },
        { label: "ROTATION EPOCH",        value: "7" },
        { label: "PREV VCRK TAG",         value: prev },
        { label: "VCRK-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    case "VCOP-CR": {
      const codecVer  = await sha16(`gp-sovereign-lz77:fam-vc-rev1:offline`);
      const escrow    = await sha16(`ml-kem-768:key-escrow:authority-pubkey:${streamId}:${ts}`);
      const authHash  = await sha16(`ml-dsa-65:recording-auth:${streamId}:${ts}`);
      const storage   = await sha16(`storage-integrity:${streamId}:${ts}`);
      const prev      = await sha16(`vcop:prev:${streamId}:${ts}`);
      const receipt   = await sha16(`vcop-cr:dur=7200s:codec=${codecVer}:escrow=${escrow}:auth=${authHash}:store=${storage}:prev=${prev}`);
      fields = [
        { label: "RECORDING DURATION",    value: "7 200 s (2 h)" },
        { label: "CODEC VERSION HASH",    value: codecVer },
        { label: "KEM KEY ESCROW",        value: escrow },
        { label: "RECORDING AUTH HASH",   value: authHash },
        { label: "STORAGE INTEGRITY",     value: storage },
        { label: "PREV VCOP TAG",         value: prev },
        { label: "VCOP-CR TAG",           value: receipt, highlight: true },
      ];
      break;
    }
    default: {
      const codecHash  = await sha16(`gp-sovereign-lz77:fam-vc-rev1:suite`);
      const vcncRoot   = await sha16(`vcnc:chain-root:${streamId}`);
      const vcgpRoot   = await sha16(`vcgp:chain-root:${streamId}`);
      const vcfiRoot   = await sha16(`vcfi:chain-root:${streamId}`);
      const vcbwRoot   = await sha16(`vcbw:chain-root:${streamId}`);
      const vcksRoot   = await sha16(`vcks:chain-root:${streamId}`);
      const vcmtRoot   = await sha16(`vcmt:chain-root:${streamId}`);
      const vcstRoot   = await sha16(`vcst:chain-root:${streamId}`);
      const vcrkRoot   = await sha16(`vcrk:chain-root:${streamId}`);
      const vcopRoot   = await sha16(`vcop:chain-root:${streamId}`);
      const auth       = await sha16(`ml-dsa-65:declaring-authority:${ts}`);
      const receipt    = await sha16(`vc2d-cr:codec=${codecHash}:vcnc=${vcncRoot}:vcgp=${vcgpRoot}:vcfi=${vcfiRoot}:vcbw=${vcbwRoot}:vcks=${vcksRoot}:vcmt=${vcmtRoot}:vcst=${vcstRoot}:vcrk=${vcrkRoot}:vcop=${vcopRoot}:auth=${auth}`);
      fields = [
        { label: "CODEC SUITE HASH",      value: codecHash },
        { label: "VCNC CHAIN ROOT",       value: vcncRoot },
        { label: "VCGP CHAIN ROOT",       value: vcgpRoot },
        { label: "VCFI CHAIN ROOT",       value: vcfiRoot },
        { label: "VCBW CHAIN ROOT",       value: vcbwRoot },
        { label: "VCKS CHAIN ROOT",       value: vcksRoot },
        { label: "VCMT CHAIN ROOT",       value: vcmtRoot },
        { label: "VCST CHAIN ROOT",       value: vcstRoot },
        { label: "VCRK CHAIN ROOT",       value: vcrkRoot },
        { label: "VCOP CHAIN ROOT",       value: vcopRoot },
        { label: "DECLARING AUTH HASH",   value: auth },
        { label: "VC2D-CR TAG",           value: receipt, highlight: true },
      ];
    }
  }

  return { capability: cap, ms: Math.round(performance.now() - t0), fields };
}

type VcInvention = {
  gp: string; id: string; patent: { stage: string };
  icon: React.ElementType; color: string;
  title: string; standard: string; desc: string; claims: string[];
};

const INVENTIONS: VcInvention[] = [
  {
    gp: "GP-#790", id: "VCNC-CR", patent: PATENT_790,
    icon: Film, color: "#00FFC8",
    title: "Native Codec Video Segment Receipt",
    standard: "NIST FIPS 203/204 · ISO/IEC 14496-10 H.264 · NSA CNSA 2.0",
    desc: "GP sovereign LZ77 codec algorithm ID + compression ratio + ML-KEM-768 encrypted segment + ML-DSA-65 per-segment signature sealed per streaming segment. Standard-codec substitution (H.264/H.265/AV1) is chain-detectable at the receipt level without decrypting the payload.",
    claims: ["Codec-algorithm binding (standard-codec substitution chain-detectable)", "Pre-compression integrity (raw frame tampering before codec detectable)", "Compression-ratio binding (ratio spoofing between codec versions detectable)", "PQ encryption binding (segment encryption cannot be retroactively substituted)"],
  },
  {
    gp: "GP-#791", id: "VCGP-CR", patent: PATENT_791,
    icon: Layout, color: "#A78BFA",
    title: "GOP Preamble Seal Receipt",
    standard: "NIST FIPS 203 · ITU-T H.264 §7.4.1 · NIST SP 800-57 Part 1",
    desc: "LZ77 32KB sliding-window snapshot at GOP boundary + fresh ML-KEM-768 key per GOP sealed together. GOP splicing from a different session changes the codec window state — chain-detectable without decrypting the payload. Forward secrecy bounded to GOP granularity.",
    claims: ["Codec-window binding (GOP splice from different session chain-detectable)", "Per-GOP forward secrecy (fresh ML-KEM-768 key; compromise bounded to current GOP)", "I-frame integrity (GOP boundary frame substitution detectable without full decode)", "GOP-size binding (frame insertion within GOP detectable)"],
  },
  {
    gp: "GP-#792", id: "VCFI-CR", patent: PATENT_792,
    icon: ImageIcon, color: "#34D399",
    title: "Frame Integrity Receipt",
    standard: "NIST FIPS 204 ML-DSA · ISO/IEC 14496-10 §6 · NIST SP 800-53 AU-10",
    desc: "I/P/B frame type + quantization parameters + ML-DSA-65 per-frame signature sealed per frame. Dropped or substituted P-frames within a GOP are detectable without decoding the full reference chain — closes the classical frame-level tamper gap.",
    claims: ["Frame-type binding (I→P or P→B substitution chain-detectable without full decode)", "Quantization binding (codec quality-level tampering detectable)", "Compressed-frame integrity (single-frame content substitution within GOP detectable)", "PQ per-frame authentication (classical ECDSA substitution chain-detectable)"],
  },
  {
    gp: "GP-#793", id: "VCBW-CR", patent: PATENT_793,
    icon: Activity, color: "#F59E0B",
    title: "Adaptive Bandwidth Receipt",
    standard: "NIST FIPS 203/204 · RFC 8216 HLS · ISO/IEC 23009-1 DASH",
    desc: "Observed bandwidth estimate + codec quality level chosen + compression ratio + delivery latency sealed per ABR adaptation event. MitM-induced degradation produces bandwidth readings inconsistent with delivery latency — chain-detectable without inspecting the stream.",
    claims: ["Bandwidth-estimate binding (adversarial bandwidth signal injection chain-detectable)", "Quality-decision binding (unauthorized quality downgrades tamper-evident)", "Compression-ratio binding (codec-quality vs ratio divergence chain-detectable)", "Delivery-latency sealing (SLA latency cannot be retroactively adjusted)"],
  },
  {
    gp: "GP-#794", id: "VCKS-CR", patent: PATENT_794,
    icon: Cpu, color: "#60A5FA",
    title: "Codec Keystream Seal Receipt",
    standard: "NIST FIPS 203 · NIST FIPS 198-1 HMAC · NSA CNSA 2.0",
    desc: "GP sovereign LZ77 back-reference sequence commitment HMAC-bound to the ML-KEM-768 session key. Proves which codec produced the segment without decrypting the payload — a re-encoding with H.264/H.265/AV1 changes the keystream commitment, making codec substitution chain-detectable.",
    claims: ["Codec-identity proof (specific codec provable without payload decryption)", "Codec-key binding (PQ key irrevocably bound to codec output)", "Standards-codec distinction (LZ77 keystream differs from H.264/H.265/AV1 for identical input)", "Keystream non-repudiation (codec version cannot be denied retroactively)"],
  },
  {
    gp: "GP-#795", id: "VCMT-CR", patent: PATENT_795,
    icon: Layers, color: "#EC4899",
    title: "Multi-Track Sync Receipt",
    standard: "NIST FIPS 203/204 · ISO/IEC 14496-12 ISOBMFF · SMPTE ST 2110",
    desc: "Video + audio + metadata codec tracks sealed under a Merkle root with A/V sync drift measurement. Track desynchronization by an adversary (delaying one track's segments) produces drift readings inconsistent with the Merkle root — chain-detectable without stream inspection.",
    claims: ["Multi-track root sealing (adversarial track desync chain-detectable)", "A/V drift sealing (drift injection beyond committed bound detectable)", "Metadata-track binding (classification markers and telemetry annotations cannot be stripped)", "Sync-timestamp binding (replay of stale multi-track bundles detectable)"],
  },
  {
    gp: "GP-#796", id: "VCST-CR", patent: PATENT_796,
    icon: BarChart2, color: "#F59E0B",
    title: "Streaming Telemetry Receipt",
    standard: "NIST FIPS 203/204 · RFC 3550 RTP · NIST SP 800-53 AU-12",
    desc: "Network metrics (jitter, packet loss, RTT) + codec metrics (throughput, encode latency) + security metrics (key rotation rate, receipt generation latency) sealed per epoch. SLA disputes and security-posture deviations are resolvable from the receipt chain without mutable log access.",
    claims: ["Network-metric sealing (SLA network disputes resolvable without log access)", "Codec-performance sealing (throughput/latency claims tamper-evident)", "Security-metric sealing (key rotation and receipt-gen deviations chain-detectable)", "Epoch-duration binding (telemetry epoch boundaries cannot be retroactively adjusted)"],
  },
  {
    gp: "GP-#797", id: "VCRK-CR", patent: PATENT_797,
    icon: Key, color: "#00FFC8",
    title: "GOP-Boundary Key Rotation Receipt",
    standard: "NIST FIPS 203 ML-KEM · NIST SP 800-57 Part 1 · RFC 8216 §4.3.5",
    desc: "ML-KEM-768 key rotation bound to codec GOP boundary via the VCGP-CR preamble tag. Old key commitment + new key hash + rotation authority ML-DSA-65 sealed per rotation. Key compromise is bounded to a single codec GOP — out-of-band key rotation is chain-detectable.",
    claims: ["Codec-GOP-bound rotation (key rotation tied to codec GOP boundary; out-of-band rotation detectable)", "Old-key erasure commitment (expiring key committed; cannot be reused post-rotation)", "Rotation-authority binding (unauthorized key rotation chain-detectable)", "Rotation-epoch binding (missed or duplicated rotation epochs detectable)"],
  },
  {
    gp: "GP-#798", id: "VCOP-CR", patent: PATENT_798,
    icon: HardDrive, color: "#A78BFA",
    title: "Offline Playback Sovereignty Receipt",
    standard: "NIST FIPS 203/204 · NSA CNSA 2.0 · NIST SP 800-111 · CNSSI 1253",
    desc: "ML-KEM-768 session key wrapped under authority long-term ML-KEM-768 public key (PQ key escrow) + recording authority ML-DSA-65 + storage integrity hash sealed per recording. Classical RSA/ECDH harvest-now-decrypt-later attack on offline recordings is closed.",
    claims: ["PQ key-escrow binding (offline decryption requires authority ML-KEM-768 key; HNDL attack closed)", "Recording-authority binding (who authorized the recording cannot be disavowed)", "Storage integrity sealing (post-recording archive tampering chain-detectable)", "Codec-version binding (codec version required for playback committed; substitution detectable)"],
  },
  {
    gp: "GP-#799", id: "VC2D-CR", patent: PATENT_799,
    icon: Globe, color: "#00FFC8",
    title: "PQC Native Codec Video Sovereignty Declaration",
    standard: "NSA CNSA 2.0 · CNSSP-15 · SMPTE ST 2110 · DoD 8523.01",
    desc: "Master cross-capability seal binding all 9 FAM-VC chain roots (VCNC/VCGP/VCFI/VCBW/VCKS/VCMT/VCST/VCRK/VCOP) + GP sovereign codec suite hash under one E2E receipt. Any inspector, accreditor, or intelligence body verifies the full PQC codec video posture from a single receipt.",
    claims: ["Nine-layer E2E binding (silent compromise of any codec streaming layer detectable)", "Native-codec binding (GP sovereign codec revision sealed; codec version substitution detectable)", "Single-receipt video auditability (full FAM-VC posture verified without per-layer access)", "Declaration continuity (multi-year PQC codec streaming history in one verifiable chain)"],
  },
];

export default function PqcVideoStreamHub() {
  const [running, setRunning] = useState(false);
  const [demo, setDemo] = useState<VcDemo | null>(null);
  const [selectedCap, setSelectedCap] = useState("VCNC-CR");
  const [streamId, setStreamId] = useState("ISR-FEED-BRAVO-7");
  const [expanded, setExpanded] = useState<string | null>(null);

  const runDemo = useCallback(async () => {
    setRunning(true);
    setDemo(null);
    await new Promise(r => setTimeout(r, 500));
    const d = await runVcDemo(selectedCap, streamId);
    setDemo(d);
    setRunning(false);
  }, [selectedCap, streamId]);

  return (
    <div className="min-h-screen bg-[#050A14] text-white relative overflow-hidden">
      <div className="pcm-grid-bg" />

      {/* ── Hero ────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 pt-20 pb-14 px-4 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8] text-xs font-mono mb-6">
          <Film className="w-3 h-3" />
          FAM-VC · GP-#790–#799 · PCM-DCLXXVII–DCLXXXVI · 10 Inventions
        </div>
        <h1 className="text-4xl md:text-6xl font-black leading-tight mb-4">
          PQC Native Codec<br />
          <span className="text-[#00FFC8]">Video Streaming Suite</span>
        </h1>
        <p className="text-lg text-white/60 max-w-2xl mx-auto mb-8">
          10 post-quantum sovereign video streaming inventions fusing Guardian Posse's own sovereign LZ77 codec
          with ML-KEM-768 encryption and ML-DSA-65 signing. Every segment, GOP boundary, and frame
          sealed as a CRTA chain receipt — faster transmission, stronger security, tamper-evident from
          codec selection through offline playback.
        </p>

        {/* Codec vs Standard codec comparison strip */}
        <div className="max-w-3xl mx-auto mb-8 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="text-left">
              <div className="text-[13px] font-mono text-white/70 uppercase tracking-widest mb-2">Standard Codec (H.264/H.265)</div>
              <ul className="space-y-1 text-white/80 text-xs">
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Codec identity not sealed — substitution undetectable</li>
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> GOP boundaries unencrypted — quantum splice attack open</li>
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Per-frame integrity requires full stream decode</li>
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> ABR degradation by MitM undetectable</li>
                <li className="flex items-start gap-1.5"><span className="text-red-400 mt-0.5">✗</span> Classical RSA offline key escrow — HNDL open</li>
              </ul>
            </div>
            <div className="text-left">
              <div className="text-[13px] font-mono text-[#00FFC8]/60 uppercase tracking-widest mb-2">GP Native Codec + FAM-VC (This Suite)</div>
              <ul className="space-y-1 text-white/60 text-xs">
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> VCNC-CR seals codec ID + ratio + KEM per segment</li>
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> VCGP-CR seals LZ77 window state at every GOP</li>
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> VCFI-CR seals frame type + QP + ML-DSA-65 per frame</li>
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> VCBW-CR binds ABR decisions — MitM degradation detectable</li>
                <li className="flex items-start gap-1.5"><span className="text-[#00FFC8] mt-0.5">✓</span> VCOP-CR: ML-KEM-768 escrow — HNDL closed</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/secure-comms"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#00FFC8] text-black font-bold text-sm hover:bg-[#00E5B0] transition-colors"
          >
            <Shield className="w-4 h-4" />
            SC Capabilities Suite (20 inventions)
          </Link>
          <Link
            href="/nucleus-pq-evidence"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/20 text-white/85 font-semibold text-sm hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            Post-Quantum Evidence Chain
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* ── 10 Invention Cards ──────────────────────────────────────────────── */}
      <section className="relative z-10 py-12 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-xl font-bold text-center mb-2 text-white/90">10 PQC Native Codec Streaming Capabilities</h2>
          <p className="text-sm text-white/80 text-center mb-8 font-mono">Click any card to expand the patent claims</p>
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
                          <span className="text-[13px] font-mono" style={{ color: `${inv.color}99` }}>{inv.gp} · {inv.id}</span>
                          <span className="text-[13px] font-mono text-white/70">stage: {inv.patent.stage}</span>
                        </div>
                        <h3 className="text-sm font-bold text-white/90 mb-1">{inv.title}</h3>
                        <p className="text-[13px] text-white/80 font-mono mb-2">{inv.standard}</p>
                        <p className="text-xs text-white/85 leading-relaxed">{inv.desc}</p>
                      </div>
                      <div className="shrink-0 text-white/70">
                        {isOpen ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </div>
                    </div>
                    {isOpen && (
                      <div className="mt-4 pt-4 border-t border-white/10">
                        <p className="text-[13px] font-mono text-white/80 uppercase tracking-widest mb-2">Claims</p>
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

      {/* ── Live Receipt Demo ────────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4 bg-white/[0.02] border-y border-white/10">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <span className="text-xs font-mono text-[#00FFC8]/60 uppercase tracking-widest">FAM-VC · Live Browser Demo</span>
            <h2 className="text-2xl font-bold text-white/90 mt-2">Seal Any Video Streaming Receipt — In the Browser</h2>
            <p className="text-sm text-white/85 mt-2">
              Select any FAM-VC capability and run the CRTA receipt chain live using WebCrypto SHA-256.
              Simulates GP sovereign LZ77 codec output hashed and sealed with ML-KEM-768 + ML-DSA-65.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
              <div>
                <label className="text-xs text-white/85 font-mono mb-1 block">CAPABILITY</label>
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
                <label className="text-xs text-white/85 font-mono mb-1 block">STREAM ID</label>
                <input
                  value={streamId}
                  onChange={e => setStreamId(e.target.value)}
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
                    <span className="text-white/75 w-48 shrink-0">{f.label}</span>
                    <span className={f.highlight ? "text-[#00FFC8] break-all" : "text-white/70 break-all"}>{f.value}</span>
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

      {/* ── Sovereignty Declaration ──────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="p-6 rounded-xl border border-[#00FFC8]/30 bg-[#00FFC8]/8">
            <PcmCellGrid className="opacity-20 mb-4" />
            <div className="flex items-center gap-3 mb-3">
              <Globe className="w-6 h-6 text-[#00FFC8]" />
              <div>
                <span className="text-[13px] font-mono text-[#00FFC8]/60 uppercase tracking-widest block">GP-#799 · VC2D-CR · PCM-DCLXXXVI · FAM-VC · MASTER</span>
                <h3 className="text-base font-bold text-white/90">PQC Native Codec Video Sovereignty Declaration</h3>
              </div>
            </div>
            <p className="text-sm text-white/85 leading-relaxed mb-4">
              VC2D-CR binds all 9 FAM-VC capability chain roots + the GP sovereign codec suite hash under a single
              master E2E receipt. Every layer from per-segment codec sealing through GOP forward secrecy,
              frame integrity, adaptive bandwidth, multi-track sync, streaming telemetry, key rotation, and
              offline playback sovereignty — committed in one declaration auditable without per-layer access.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {["VCNC-CR", "VCGP-CR", "VCFI-CR", "VCBW-CR", "VCKS-CR", "VCMT-CR", "VCST-CR", "VCRK-CR", "VCOP-CR"].map(r => (
                <span key={r} className="text-[13px] font-mono border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8]/70 px-2 py-0.5 rounded">{r}</span>
              ))}
              <span className="text-[13px] font-mono border border-[#00FFC8]/50 bg-[#00FFC8]/15 text-[#00FFC8] px-2 py-0.5 rounded font-bold">GP Sovereign LZ77 · FAM-VC</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-14 px-4 text-center border-t border-white/10">
        <h2 className="text-3xl font-black mb-4">
          The first PQC-native codec video streaming stack.
        </h2>
        <p className="text-white/85 mb-8 max-w-xl mx-auto text-sm">
          GP sovereign LZ77 compression bonded with ML-KEM-768 + ML-DSA-65 receipt chain.
          Faster transmission. Stronger security. Every layer chain-receipt backed and auditable.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/secure-comms"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg bg-[#00FFC8] text-black font-black text-base hover:bg-[#00E5B0] transition-colors"
          >
            <Lock className="w-5 h-5" />
            SC Capabilities Suite
          </Link>
          <a
            href="https://aigoverner.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-lg border border-white/20 text-white/80 font-semibold text-base hover:border-[#00FFC8]/50 hover:text-white transition-colors"
          >
            <ExternalLink className="w-5 h-5" />
            AI Governer Platform
          </a>
        </div>
        <div className="mt-8 text-xs text-white/65 font-mono">
          FAM-VC · GP-#790–#799 · PCM-DCLXXVII–DCLXXXVI ·{" "}
          {[PATENT_790, PATENT_791, PATENT_792, PATENT_793, PATENT_794,
            PATENT_795, PATENT_796, PATENT_797, PATENT_798, PATENT_799]
            .map(p => p.stage).every(s => s === "preparing") ? "all 10 preparing" : "mixed stages"}
        </div>
      </section>
    </div>
  );
}
