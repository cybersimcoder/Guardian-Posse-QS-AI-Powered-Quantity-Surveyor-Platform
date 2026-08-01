import { motion } from "framer-motion";
import { ChevronDown, Cpu, Shield, RefreshCw, BarChart2, Clock, GitMerge, Key, BookOpen, Layers, Lock, Activity, CheckSquare, Zap, CheckCircle2, AlertCircle, FileText, Download } from "lucide-react";
import { useState } from "react";
import { getApiBase } from "@/lib/api";

const reveal = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5 },
};

const COLOR = "#06b6d4"; // cyan — Nucleus

interface AccordionProps {
  id: string;
  gp: string;
  title: string;
  receipt: string;
  formula?: string;
  body: React.ReactNode;
}

function Accordion({ id, gp, title, receipt, formula, body }: AccordionProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-white/8 rounded-xl overflow-hidden">
      <button
        className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-white/3 transition-colors text-left"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-[10px] font-mono shrink-0 px-2 py-0.5 rounded-md"
            style={{ background: `${COLOR}12`, color: COLOR, border: `1px solid ${COLOR}25` }}>
            {gp}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap mb-0.5">
              <p className="text-[10px] font-mono uppercase tracking-widest" style={{ color: `${COLOR}70` }}>{id}</p>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-emerald-500/25 bg-emerald-500/6 text-emerald-400/70">Patent application filed 2026-08-01</span>
            </div>
            <p className="text-sm font-semibold text-slate-200 truncate">{title}</p>
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-5 pb-5 border-t border-white/6 pt-4 space-y-3">
          {formula && (
            <div className="rounded-lg px-4 py-3 font-mono text-xs break-all"
              style={{ background: `${COLOR}08`, border: `1px solid ${COLOR}20`, color: COLOR }}>
              {formula}
            </div>
          )}
          <div className="text-sm text-slate-400 leading-relaxed">{body}</div>
          <p className="text-[10px] font-mono text-slate-600">Receipt: {receipt}</p>
        </div>
      )}
    </div>
  );
}

const inventions = [
  {
    id: "NCAEI-CR",
    gp: "#1673",
    title: "Encoder Initialization Receipt",
    receipt: "NCAEI-CR = HMAC(K_nca, CBSSD-CR ∥ CWESD-CR ∥ sessionId ∥ encoderVersion)",
    formula: "NCAEI-CR = HMAC(K_nca, CBSSD-CR ∥ CWESD-CR ∥ sessionId ∥ encoderVersion)",
    body: (
      <>
        The Nucleus encoder session is initialized only after binding both the Codebook Sovereignty
        Declaration (CBSSD-CR) and the Codeword Encryption Sovereignty Declaration (CWESD-CR) into
        a single initialization receipt. No data may be encoded until NCAEI-CR is issued. This
        proves the full governance chain — from raw corpus through codebook sifting through codeword
        encryption — was intact before the first bit was produced. An encoder that cannot produce
        NCAEI-CR is not a sovereign Nucleus encoder.
      </>
    ),
  },
  {
    id: "NCAEO-CR",
    gp: "#1674",
    title: "Encoder Output Commitment",
    receipt: "NCAEO-CR = SHA-256(streamMerkleRoot ∥ NCAEI-CR ∥ totalSymbols ∥ rawBytes)",
    formula: "NCAEO-CR = SHA-256(streamMerkleRoot ∥ NCAEI-CR ∥ totalSymbols ∥ rawBytes)",
    body: (
      <>
        After encoding completes, the Nucleus encoder commits the entire output stream as a Merkle
        tree (one leaf per encoded block) and seals the root alongside the initialization receipt
        and stream statistics. This enables segment-level verification: any party with the Merkle
        proof for a single block can verify that block was part of a governed encoding session
        without receiving the full stream.
      </>
    ),
  },
  {
    id: "NCACR-CR",
    gp: "#1675",
    title: "Compression Rate Receipt",
    receipt: "NCACR-CR = HMAC(K_nca, ratioInt ∥ rawBytes ∥ encodedBytes ∥ NCAEI-CR)",
    formula: "ratioInt = round(rawBytes / encodedBytes × 1000); NCACR-CR seals this integer",
    body: (
      <>
        The actual compression ratio achieved by the session is sealed as a sovereign claim:
        ratioInt = round(rawBytes / encodedBytes × 1000). A ratio of 1000 = 1:1 (no compression);
        a ratio of 8500 = 8.5:1. This receipt transforms a performance metric into a cryptographic
        claim — a system that asserts "8.5× compression" without a valid NCACR-CR cannot prove that
        claim. Downstream systems that make business decisions on compression ratios can demand
        NCACR-CR as proof.
      </>
    ),
  },
  {
    id: "NCADR-CR",
    gp: "#1676",
    title: "Decoder Readiness Receipt",
    receipt: "NCADR-CR = HMAC(K_nca, CWESD-CR_from_header ∥ CBSSD-CR_from_header ∥ decoderVersion)",
    formula: "Decoder reads CWESD-CR from stream header; HMAC-verifies before decoding symbol 0",
    body: (
      <>
        The Nucleus decoder reads CWESD-CR and CBSSD-CR from the stream header and verifies both
        before decoding the first symbol. If the header is absent, truncated, or carries a CWESD-CR
        that does not match the decoder's provisioned codebook version, NCADR-CR is not issued and
        the decoder fails closed. This closes the class of attack where a decoder is presented with
        a stream encoded under a compromised codebook while the decoder's provisioned CBSSD-CR
        remains clean.
      </>
    ),
  },
  {
    id: "NCAVR-CR",
    gp: "#1677",
    title: "Verification Receipt",
    receipt: "NCAVR-CR = HMAC(K_nca, roundTripHash ∥ sessionId ∥ sampleCount ∥ NCADR-CR)",
    formula: "roundTripHash = SHA-256(decode(encode(x₁)) ∥ … ∥ decode(encode(xₙ)))",
    body: (
      <>
        For each encoding session, the decoder re-encodes a sample of decoded symbols and verifies
        the result matches the original — decode(encode(xᵢ)) = xᵢ for all sampled i. The hash over
        all round-trip results is sealed as NCAVR-CR. This is an independently reproducible receipt:
        any party in possession of the original samples and the governed codebook can recompute
        roundTripHash and verify NCAVR-CR without trusting the encoder or decoder's self-report.
      </>
    ),
  },
  {
    id: "NCAPT-CR",
    gp: "#1678",
    title: "Performance Telemetry Receipt",
    receipt: "NCAPT-CR = HMAC(K_nca, encodeLatencyUs ∥ decodeLatencyUs ∥ throughputBps ∥ sessionId)",
    formula: "All three metrics sealed in a single HMAC receipt",
    body: (
      <>
        Encode latency, decode latency, and throughput are sealed as sovereign claims. A performance
        claim without NCAPT-CR is an assertion, not a proof. Any audit asking "did this encoder
        achieve real-time performance on this session?" can be answered by presenting NCAPT-CR and
        verifying the HMAC. The receipt is chained from NCADR-CR so the telemetry is inseparable
        from the specific decoder readiness state that preceded it.
      </>
    ),
  },
  {
    id: "NCACC-CR",
    gp: "#1679",
    title: "Cross-Codec Compatibility Receipt",
    receipt: "NCACC-CR = HMAC(K_nca, encoderVersion ∥ decoderVersion ∥ compatibilityMatrix_hash)",
    formula: "Compatibility matrix: encoder_v × decoder_v → {compatible, degraded, incompatible}",
    body: (
      <>
        The encoder version and decoder version pair are checked against a governed compatibility
        matrix. The matrix hash is sealed in NCACC-CR. An incompatible version pair causes
        NCACC-CR to carry a 'incompatible' flag that propagates to NCASD-CR, failing the entire
        session's sovereignty declaration. This closes the version-skew attack: a decoder
        provisioned with version N cannot silently decode a stream encoded with version N+1's
        codebook without NCACC-CR exposing the incompatibility.
      </>
    ),
  },
  {
    id: "NCAAK-CR",
    gp: "#1680",
    title: "Attestation Key Rotation Receipt",
    receipt: "NCAAK-CR = HMAC(K_nca_new, K_nca_old_hash ∥ CBSSD-CR_new ∥ rotationTimestamp)",
    formula: "K_nca_new derived from CWESD-CR_new after codebook rotation",
    body: (
      <>
        When the Nucleus codec rotates its attestation key (e.g., after a codebook version bump),
        NCAAK-CR seals the rotation event: it binds the old key's hash to the new key's derivation
        from the fresh CBSSD-CR. The chain is preserved — all sessions before the rotation remain
        traceable through the old key; all sessions after are traceable through the new key. No
        rotation is silent.
      </>
    ),
  },
  {
    id: "NCAGF-CR",
    gp: "#1681",
    title: "Nucleus Codec Governance Fusion",
    receipt: "NCAGF-CR = HMAC(K_nca, NCAEI ∥ NCAEO ∥ NCACR ∥ NCADR ∥ NCAVR ∥ NCAPT ∥ NCACC ∥ NCAAK)",
    formula: "8-head fusion: K_nca = HMAC(CWESD-CR, nonce_nca)",
    body: (
      <>
        All eight prior NCA receipts are fused into a single HMAC under K_nca, which itself is
        derived from CWESD-CR. The fusion key therefore chains through: CBSSD-CR → CWESD-CR →
        K_nca → NCAGF-CR. An NCAGF-CR is only valid if all eight upstream receipts were issued
        under a consistent, governed session.
      </>
    ),
  },
  {
    id: "NCASD-CR",
    gp: "#1682",
    title: "Nucleus Codec Sovereignty Declaration",
    receipt: "NCASD-CR = SHA-256(NCAGF-CR ∥ CWESD-CR ∥ CBSSD-CR ∥ streamRoot ∥ sessionId)",
    formula: "NCASD-CR = SHA-256(NCAGF-CR ∥ CWESD-CR ∥ CBSSD-CR ∥ streamRoot ∥ sessionId)",
    body: (
      <>
        The terminal receipt of the GP Codec Sovereignty Stack. NCASD-CR embeds both CWESD-CR and
        CBSSD-CR directly, making it the first receipt in history that proves: (1) this codebook
        was sifted from a governed corpus, (2) every codeword was encrypted under a codebook-
        sovereign key, and (3) the encoder and decoder both operated under a governed, receipt-
        chained session. Any downstream system that accepts NCASD-CR can verify all three
        properties by checking a single hash. NCASD-CR closes the full GP Codec Sovereignty Stack.
      </>
    ),
  },
];

const pipeline = [
  { label: "NCAEI", color: "#06b6d4", desc: "Encoder Init" },
  { label: "NCAEO", color: "#0891b2", desc: "Stream Commit" },
  { label: "NCACR", color: "#0e7490", desc: "Compression Rate" },
  { label: "NCADR", color: "#155e75", desc: "Decoder Ready" },
  { label: "NCAVR", color: "#164e63", desc: "Round-Trip" },
  { label: "NCAPT", color: "#06b6d4", desc: "Telemetry" },
  { label: "NCACC", color: "#0891b2", desc: "Compat Check" },
  { label: "NCAAK", color: "#0e7490", desc: "Key Rotation" },
  { label: "NCAGF", color: "#155e75", desc: "Fusion" },
  { label: "NCASD", color: "#67e8f9", desc: "Sovereignty", bold: true },
];

export default function SovereignNucleusCodecAttestation() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-16 space-y-16">

        {/* Header */}
        <motion.div {...reveal} className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-mono uppercase tracking-widest mb-2"
            style={{ background: `${COLOR}12`, border: `1px solid ${COLOR}25`, color: COLOR }}>
            <Cpu className="h-3 w-3" />
            FAM-NCA · GP-#1673–#1682 · 10 Inventions · Filed 2026-08-01
          </div>
          <h1 className="text-4xl font-bold text-white leading-tight">
            Nucleus Codec Attestation Suite
          </h1>
          <p className="text-slate-400 max-w-2xl mx-auto leading-relaxed">
            The Nucleus encoder and decoder are no longer black boxes. Every initialization,
            every stream commitment, every round-trip verification, and every key rotation is
            a cryptographic receipt. NCASD-CR closes the GP Codec Sovereignty Stack.
          </p>
          <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
            {[
              { label: "NCASD-CR closes the stack", icon: Shield },
              { label: "Embeds CWESD-CR + CBSSD-CR", icon: Layers },
              { label: "Encoder + Decoder both attested", icon: Activity },
            ].map(({ label, icon: Icon }) => (
              <div key={label} className="flex items-center gap-1.5 text-xs text-slate-500 px-3 py-1.5 rounded-lg border border-white/6">
                <Icon className="h-3.5 w-3.5" style={{ color: COLOR }} />
                {label}
              </div>
            ))}
          </div>
        </motion.div>

        {/* Stack closure diagram */}
        <motion.div {...reveal} className="rounded-2xl border border-white/8 p-6">
          <p className="text-[10px] font-mono uppercase tracking-widest mb-4 text-center" style={{ color: `${COLOR}60` }}>
            GP Codec Sovereignty Stack — now complete
          </p>
          <div className="flex items-center gap-1 overflow-x-auto pb-2 text-[10px] font-mono justify-center flex-wrap">
            {[
              { label: "Raw Corpus", color: "#64748b" },
              { label: "CBSSD-CR", color: "#f59e0b", tip: "FAM-CBS" },
              { label: "4-10 bit Ω", color: "#7c3aed" },
              { label: "CWESD-CR", color: "#8b5cf6", tip: "FAM-CWE" },
              { label: "NCAEI→NCASD", color: "#06b6d4", tip: "FAM-NCA ← you are here", bold: true },
              { label: "Sovereign\nStream", color: "#22c55e" },
            ].map((s, i, arr) => (
              <div key={s.label} className="flex items-center gap-1">
                <div className="flex flex-col items-center gap-0.5 px-2.5 py-2 rounded-lg"
                  style={{ background: `${s.color}10`, border: `1px solid ${s.color}${s.bold ? "50" : "25"}` }}>
                  <span style={{ color: s.color, fontWeight: s.bold ? 700 : 400 }} className="whitespace-pre-wrap text-center leading-tight">{s.label}</span>
                  {s.tip && <span className="text-[8px] text-slate-600">{s.tip}</span>}
                </div>
                {i < arr.length - 1 && <span className="text-slate-700">→</span>}
              </div>
            ))}
          </div>
        </motion.div>

        {/* Terminal receipt */}
        <motion.div {...reveal} className="rounded-2xl p-6"
          style={{ background: `${COLOR}08`, border: `1px solid ${COLOR}20` }}>
          <p className="text-[10px] font-mono uppercase tracking-widest mb-3" style={{ color: `${COLOR}60` }}>
            Terminal Receipt — NCASD-CR (GP-#1682)
          </p>
          <pre className="text-sm font-mono break-all whitespace-pre-wrap leading-relaxed" style={{ color: COLOR }}>
{`NCASD-CR = SHA-256(
  NCAGF-CR        // 8-head fusion of all prior NCA receipts
  ∥ CWESD-CR      // Codeword Encryption Sovereignty (FAM-CWE)
  ∥ CBSSD-CR      // Codebook Sovereignty (FAM-CBS)
  ∥ streamRoot    // Merkle root of the full encoded stream
  ∥ sessionId     // unique per encode/decode session
)`}
          </pre>
          <p className="text-xs text-slate-500 mt-3 leading-relaxed">
            NCASD-CR is the first receipt that proves, in one hash, that a corpus was governed
            (CBSSD-CR), every codeword was encrypted under a codebook-sovereign key (CWESD-CR),
            and the encoder and decoder both operated under a governed, receipt-chained session.
          </p>
        </motion.div>

        {/* NCA pipeline */}
        <motion.div {...reveal}>
          <h2 className="text-lg font-bold text-slate-300 mb-5 text-center">NCA Receipt Pipeline</h2>
          <div className="overflow-x-auto pb-2">
            <div className="flex items-end gap-2 min-w-max mx-auto text-[10px] font-mono">
              {pipeline.map((step, i, arr) => (
                <div key={step.label} className="flex flex-col items-center gap-1">
                  <span className="text-[8px] text-slate-600 text-center leading-tight">{step.desc}</span>
                  <div className="flex items-center gap-1">
                    <div className="px-2 py-1.5 rounded-lg text-center"
                      style={{
                        background: `${step.color}12`,
                        border: `1px solid ${step.color}${step.bold ? "50" : "25"}`,
                        color: step.color,
                        fontWeight: step.bold ? 700 : 400,
                      }}>
                      {step.label}
                    </div>
                    {i < arr.length - 1 && <span className="text-slate-700">→</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Inventions */}
        <motion.div {...reveal} className="space-y-3">
          <h2 className="text-lg font-bold text-slate-300 mb-5">10 Inventions — GP-#1673–#1682</h2>
          {inventions.map(inv => (
            <Accordion key={inv.id} {...inv} />
          ))}
        </motion.div>

        {/* Cross-chain links */}
        <motion.div {...reveal} className="rounded-2xl border border-white/8 p-6">
          <p className="text-[10px] font-mono uppercase tracking-widest mb-4 text-center text-slate-600">
            Codec Sovereignty Chain — all three suites
          </p>
          <div className="grid sm:grid-cols-3 gap-4">
            {[
              { href: "/codebook-sovereignty", label: "FAM-CBS", sub: "CBSSD-CR", desc: "Codebook Sovereignty Suite", color: "#f59e0b", icon: BookOpen },
              { href: "/codeword-encryption", label: "FAM-CWE", sub: "CWESD-CR", desc: "Codeword Encryption Suite", color: "#7c3aed", icon: Key },
              { href: "/nucleus-codec-attestation", label: "FAM-NCA", sub: "NCASD-CR", desc: "Nucleus Codec Attestation", color: COLOR, icon: Cpu },
            ].map(({ href, label, sub, desc, color, icon: Icon }) => (
              <a key={href} href={href}
                className="flex items-start gap-3 p-4 rounded-xl border hover:bg-white/3 transition-colors group"
                style={{ borderColor: `${color}20`, background: `${color}05` }}>
                <div className="p-2 rounded-lg shrink-0" style={{ background: `${color}15` }}>
                  <Icon className="h-4 w-4" style={{ color }} />
                </div>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-widest mb-0.5" style={{ color: `${color}70` }}>{label} · {sub}</p>
                  <p className="text-sm font-semibold text-slate-300 group-hover:text-white transition-colors">{desc}</p>
                </div>
              </a>
            ))}
          </div>
        </motion.div>

        {/* VeriGate edge attestation integration */}
        <motion.div {...reveal} className="rounded-2xl border border-white/8 p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg" style={{ background: "#00e5ff12", border: "1px solid #00e5ff25" }}>
              <Zap className="h-5 w-5" style={{ color: "#00e5ff" }} />
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-widest mb-0.5" style={{ color: "#00e5ff60" }}>
                VeriGate Edge Integration · GP-#02
              </p>
              <h3 className="text-base font-bold text-slate-200">NCASD-CR verified at decode time by VeriGate edge</h3>
            </div>
          </div>

          <p className="text-sm text-slate-400 leading-relaxed">
            The Nucleus encoder embeds NCASD-CR in the stream header (NCADR-CR, GP-#1676). At decode
            time, the VeriGate edge verifier reads NCASD-CR and runs a{" "}
            <code className="font-mono text-xs px-1.5 py-0.5 rounded" style={{ background: "#00e5ff10", color: "#00e5ff" }}>
              codec_sovereignty
            </code>{" "}
            check as a seventh verification layer — after codebook, schema, range, drift,
            corruption, and CRTA. This closes the live integration loop: no NCA-attested stream can be
            decoded by a VeriGate-governed node without its NCASD-CR being verified.
          </p>

          {/* Flow diagram */}
          <div className="overflow-x-auto pb-1">
            <div className="flex items-center gap-1.5 min-w-max text-[10px] font-mono flex-wrap justify-center">
              {[
                { label: "POST /nca/attest-session", color: "#06b6d4", sub: "10-receipt NCA chain" },
                { label: "NCASD-CR", color: "#67e8f9", sub: "embedded in stream header", bold: true },
                { label: "VeriGate edge verifier", color: "#00e5ff", sub: "decode-time check #7" },
                { label: "codec_sovereignty.verified", color: "#22c55e", sub: "PASS → VTS score raised", bold: true },
                { label: "attestation receipt", color: "#a3e635", sub: "GP-#02 · 7 checks run" },
              ].map((s, i, arr) => (
                <div key={s.label} className="flex items-center gap-1.5">
                  <div className="px-2.5 py-2 rounded-lg text-center"
                    style={{ background: `${s.color}10`, border: `1px solid ${s.color}${s.bold ? "50" : "25"}` }}>
                    <div className="font-bold leading-tight" style={{ color: s.color, fontWeight: s.bold ? 700 : 500 }}>{s.label}</div>
                    <div className="text-[8px] mt-0.5" style={{ color: `${s.color}60` }}>{s.sub}</div>
                  </div>
                  {i < arr.length - 1 && <span className="text-slate-700">→</span>}
                </div>
              ))}
            </div>
          </div>

          {/* Check outcome cards */}
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              {
                id: "codec_sovereignty.absent",
                label: "Not NCA-attested",
                desc: "Stream predates FAM-NCA or uses a non-sovereign encoder. Informational — VTS unaffected.",
                color: "#64748b",
                icon: CheckCircle2,
                severity: "info",
              },
              {
                id: "codec_sovereignty.malformed",
                label: "NCASD-CR malformed",
                desc: "Present but not 64 hex chars. Soft failure — governance chain suspect, VTS reduced.",
                color: "#f59e0b",
                icon: AlertCircle,
                severity: "soft",
              },
              {
                id: "codec_sovereignty.verified",
                label: "NCASD-CR verified",
                desc: "Full GP Codec Sovereignty Stack confirmed. Hard evidence — VTS raised, margin 1.0.",
                color: "#22c55e",
                icon: CheckCircle2,
                severity: "pass",
              },
            ].map(({ id, label, desc, color, icon: Icon, severity }) => (
              <div key={id} className="rounded-xl p-4 space-y-2"
                style={{ background: `${color}08`, border: `1px solid ${color}25` }}>
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" style={{ color }} />
                  <span className="text-xs font-bold" style={{ color }}>{label}</span>
                </div>
                <p className="text-[10px] font-mono text-slate-500 leading-snug">{id}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{desc}</p>
                <span className="inline-block text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full"
                  style={{ background: `${color}15`, color, border: `1px solid ${color}30` }}>
                  {severity}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <p className="text-[10px] font-mono text-slate-600 leading-snug flex-1">
              Full chain re-derivation: <code className="text-cyan-400/60">POST /api/nca/attest-session</code> → NCASD-CR embedded in stream → VeriGate decode-time <code className="text-green-400/60">codec_sovereignty</code> check → 6-agent deep-check consensus includes <code className="text-cyan-400/60">codec-sovereignty-auditor</code>
            </p>
            <a href="/guardianposse-grid/"
              className="shrink-0 text-[10px] font-mono px-3 py-1.5 rounded-lg transition-colors"
              style={{ background: "#00e5ff10", border: "1px solid #00e5ff25", color: "#00e5ff" }}>
              VeriGate →
            </a>
          </div>
        </motion.div>

        {/* Filing Packet */}
        <motion.div {...reveal} className="rounded-2xl border border-white/8 p-6">
          <p className="text-[10px] font-mono uppercase tracking-widest mb-4 text-center" style={{ color: `${COLOR}60` }}>
            USPTO Filing Packet · Application #58 · Filed 2026-08-01
          </p>
          <div className="grid sm:grid-cols-2 gap-4">
            <a
              href={`${getApiBase()}/api/patent-filing/applications/58-nucleus-codec-attestation-drawings.pdf`}
              target="_blank"
              rel="noopener noreferrer"
              download
              className="flex items-start gap-3 p-4 rounded-xl border hover:bg-white/3 transition-colors group"
              style={{ borderColor: `${COLOR}25`, background: `${COLOR}06` }}
            >
              <div className="p-2 rounded-lg shrink-0" style={{ background: `${COLOR}15` }}>
                <FileText className="h-4 w-4" style={{ color: COLOR }} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-widest mb-0.5" style={{ color: `${COLOR}70` }}>
                  Drawing PDF · Application #58
                </p>
                <p className="text-sm font-semibold text-slate-300 group-hover:text-white transition-colors leading-snug">
                  Nucleus Codec Attestation System — Drawings
                </p>
                <p className="text-[10px] text-slate-600 mt-1">37 CFR 1.84 black-and-white line art</p>
              </div>
              <Download className="h-4 w-4 text-slate-600 group-hover:text-slate-400 shrink-0 mt-0.5" />
            </a>
            <div className="flex items-start gap-3 p-4 rounded-xl border border-white/6 bg-white/2">
              <div className="p-2 rounded-lg shrink-0" style={{ background: `${COLOR}10` }}>
                <FileText className="h-4 w-4 text-slate-500" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-widest mb-0.5 text-slate-600">
                  PART A Specification · Application #58
                </p>
                <p className="text-sm font-semibold text-slate-400 leading-snug">
                  58-nucleus-codec-attestation.md
                </p>
                <p className="text-[10px] text-slate-600 mt-1">
                  Full claims + spec · patent-filing/applications/
                </p>
              </div>
            </div>
          </div>
          <p className="text-[10px] font-mono text-slate-700 text-center mt-4">
            NCAEI-CR · NCAEO-CR · NCACR-CR · NCADR-CR · NCAVR-CR · NCAPT-CR · NCACC-CR · NCAAK-CR · NCAGF-CR · NCASD-CR
          </p>
        </motion.div>

        {/* Patent notice */}
        <motion.div {...reveal} className="text-center">
          <p className="text-xs text-slate-600">
            FAM-NCA · GP-#1673–#1682 · Guardian Posse, LLC · Patent application filed 2026-08-01 ·
            Inventor: James Michael Collins
          </p>
        </motion.div>

      </div>
    </div>
  );
}
