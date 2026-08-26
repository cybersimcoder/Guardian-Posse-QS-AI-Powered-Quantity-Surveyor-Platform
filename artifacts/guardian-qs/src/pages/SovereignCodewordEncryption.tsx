import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Key, Shield, Link2, BarChart3, RefreshCw, Layers, Lock,
  RotateCcw, Fingerprint, CheckCircle2, ChevronDown, ChevronUp,
  ArrowRight, Activity, Zap, BookOpen, FileText
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { getApiBase, apiHeaders } from "@/lib/api";

type EncryptionSessionResult = {
  ok: true;
  sessionId: string;
  domainId: string;
  receipts: Record<string, unknown>;
  [key: string]: unknown;
};

type EncryptionStatus = "idle" | "loading" | "done" | "error";

const CWESD_RECEIPT_KEY = "CWESD-CR (GP-#1672)";

function isEncryptionSessionResult(value: unknown): value is EncryptionSessionResult {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  const receipts = candidate.receipts;
  return candidate.ok === true
    && typeof candidate.sessionId === "string"
    && candidate.sessionId.length > 0
    && typeof candidate.domainId === "string"
    && !!receipts
    && typeof receipts === "object"
    && typeof (receipts as Record<string, unknown>)[CWESD_RECEIPT_KEY] === "string"
    && ((receipts as Record<string, unknown>)[CWESD_RECEIPT_KEY] as string).length > 0;
}

function responseErrorMessage(payload: unknown, status: number): string {
  if (payload && typeof payload === "object") {
    const message = (payload as Record<string, unknown>).error;
    if (typeof message === "string" && message.trim()) return message;
  }
  return `Encryption request failed (HTTP ${status}). Please retry or contact an administrator.`;
}

/* ── FAM-CWE — Codeword Encryption & Verification Suite ───────────────────────
 * GP-#1663–#1672 · Guardian Posse IP · Filed 2026-08-01
 *
 * The codebook (CBSSD-CR) produces 4-10 bit variable-length codewords.
 * FAM-CWE encrypts and verifies every codeword, making the entire compressed
 * stream cryptographically sovereign — no third party can reverse-engineer the
 * codebook, inject unauthorized codewords, or tamper with the stream order.
 *
 * CWESD-CR = SHA-256(CWEGF-CR ∥ CBSSD-CR ∥ session_id ∥ total_codewords)
 *
 * The Nucleus encoder receives CWESD-CR on every encode run.
 * Zero Trust. Zero duplication. Unambiguously GP.
 * ─────────────────────────────────────────────────────────────────────────── */

const INVENTIONS = [
  {
    code: "CWEGK-CR", gp: "#1663",
    icon: Key, color: "#7c3aed",
    title: "Codeword Genesis Key Receipt",
    description: "The encryption key for all codewords in a session is derived directly from CBSSD-CR — the codebook sovereignty declaration. K_codeword = HMAC(CBSSD-CR, domainId ∥ session_nonce). This makes it architecturally impossible to encrypt GP codewords with a key that doesn't trace back to the governed, domain-bound codebook they came from. A session key derived from an ungoverned codebook produces a CWEGK-CR that fails verification against the public CBSSD-CR anchor.",
    claims: [
      "CWEGK.1 Corpus-root derivation: K_codeword = HMAC(CBSSD-CR, domainId ∥ session_nonce)",
      "CWEGK.2 Governance inheritance: CBSSD-CR is the cryptographic parent of every session key",
      "CWEGK.3 Session isolation: distinct session_nonce yields independent K_codeword per session",
    ],
    standards: ["NIST SP 800-108 Rev 1 (KDF)", "FIPS 198-1 (HMAC)", "CMMC L2 SC.3.177"],
  },
  {
    code: "CWESC-CR", gp: "#1664",
    icon: Shield, color: "#6d28d9",
    title: "Codeword Symbol Cipher Receipt",
    description: "Each 4-10 bit codeword is encrypted as a unit: E(K_codeword, symbol_id ∥ bit_length ∥ stratum ∥ position). Critically, the bit-length field is encrypted alongside the symbol — an attacker cannot substitute a 10-bit codeword for a 4-bit one without breaking the authenticated encryption tag. The variable-length structure (4-10 bits) that defines GP's compression advantage is now cryptographically sealed against length oracle attacks.",
    claims: [
      "CWESC.1 Authenticated encryption: AES-256-GCM(K_codeword, symbol_id ∥ bit_length ∥ stratum ∥ pos)",
      "CWESC.2 Bit-length seal: bit_length field encrypted-and-authenticated; modification breaks GCM tag",
      "CWESC.3 4-10 bit invariant: bit_length must be in [4,10] or CWESC-CR refuses issuance",
    ],
    standards: ["NIST SP 800-38D (GCM)", "FIPS 197 (AES-256)", "RFC 5116 (authenticated encryption)"],
  },
  {
    code: "CWESP-CR", gp: "#1665",
    icon: Link2, color: "#5b21b6",
    title: "Codeword Substitution Prevention Receipt",
    description: "Position binding. Each encrypted codeword is HMAC-bound to its absolute position in the stream. CWESP-CR = HMAC(K_pos, position ∥ E(symbol) ∥ session_id). An attacker who intercepts two encrypted codewords cannot swap their positions — the HMAC for position N includes N. This prevents all substitution, replay, and reordering attacks on the compressed stream, independently of the encryption layer.",
    claims: [
      "CWESP.1 Position HMAC: HMAC(K_pos, position ∥ E(symbol) ∥ session_id)",
      "CWESP.2 K_pos derivation: K_pos = HMAC(K_codeword, 'pos-binding' ∥ session_id)",
      "CWESP.3 Anti-replay: position must be monotonically increasing; gap or repeat breaks CWESP-CR",
    ],
    standards: ["NIST SP 800-38A §6.1 (CTR mode analogy)", "RFC 8446 §5.3 (sequence number binding)", "CMMC L2 SC.3.185"],
  },
  {
    code: "CWECV-CR", gp: "#1666",
    icon: BarChart3, color: "#4c1d95",
    title: "Codeword Coverage Verification Receipt",
    description: "Completeness proof. Proves the generated codeword set covers 100% of the symbol space defined in CBSCP-CR's Merkle tree. Coverage = |assigned codewords| / |codebook symbol space|. Any symbol without an assigned codeword is a compression hole — the codec would fail on that symbol. CWECV-CR issues only at 100% coverage and seals a Merkle proof demonstrating each symbol has an entry in the codeword table.",
    claims: [
      "CWECV.1 Coverage seal: sha256(symbolCount ∥ codewordCount ∥ coverageMerkleRoot)",
      "CWECV.2 100% gate: CWECV-CR refuses issuance if any symbol in CBSCP-CR lacks a codeword assignment",
      "CWECV.3 Merkle proof: each codeword entry provable against CBSCP-CR codebookMerkleRoot",
    ],
    standards: ["RFC 6962 §2.1 (completeness proof)", "NIST SP 800-57 §5.2", "ISO/IEC 15444 §A.4"],
  },
  {
    code: "CWERT-CR", gp: "#1667",
    icon: RefreshCw, color: "#3b0764",
    title: "Codeword Round-Trip Receipt",
    description: "The lossless guarantee as a receipt. CWERT-CR = SHA-256(symbol_id ∥ encode_output ∥ decode_output ∥ identity_hash) where identity_hash = SHA-256(encode_output ∥ decode_output) must equal SHA-256(symbol_id ∥ symbol_id). GP's 4-10 bit codec claims lossless compression — CWERT-CR makes that claim a cryptographic commitment. If the codec is not lossless for any symbol, CWERT-CR will not match across encoder/decoder instances.",
    claims: [
      "CWERT.1 Round-trip seal: sha256(symbol_id ∥ encode(symbol) ∥ decode(encode(symbol)) ∥ identity_hash)",
      "CWERT.2 Lossless gate: decode(encode(x)) must equal x for all x in codebook space",
      "CWERT.3 Cross-instance: CWERT-CR must match across independent encoder and decoder instances",
    ],
    standards: ["Shannon lossless coding theorem", "ISO/IEC 15948 §C.2 (lossless verification)", "IEEE 1857 §A.1"],
  },
  {
    code: "CWECC-CR", gp: "#1668",
    icon: Layers, color: "#1e1b4b",
    title: "Codeword Chain Continuity Receipt",
    description: "Sequential linking of codewords. Each encrypted codeword receipt includes a hash of the previous. CWECC-CR_n = HMAC(K_chain, codeword_n ∥ CWECC-CR_{n-1}). The entire compressed stream is a linked chain — remove, reorder, or insert any single codeword and every downstream CWECC-CR breaks. Auditors can verify the stream's integrity by checking only the final CWECC-CR against the initial seed, without scanning every codeword individually.",
    claims: [
      "CWECC.1 Chain receipt: HMAC(K_chain, codeword_n ∥ CWECC-CR_{n-1})",
      "CWECC.2 Genesis seed: CWECC-CR_0 = HMAC(K_chain, session_id ∥ 'genesis')",
      "CWECC.3 Full-stream audit: final CWECC-CR commits to all codewords in stream order",
    ],
    standards: ["NIST SP 800-90A (chained PRF)", "RFC 4226 §5.3 (HOTP chain analogy)", "FIPS 198-1"],
  },
  {
    code: "CWEVL-CR", gp: "#1669",
    icon: Lock, color: "#312e81",
    title: "Codeword Volume Lock Receipt",
    description: "Codeword injection prevention. Seals the exact count of codewords issued in a session. CWEVL-CR = SHA-256(session_id ∥ total_count ∥ CWECC-CR_final). Any unauthorized codeword added to the stream changes total_count, which invalidates CWEVL-CR. Combined with CWECC-CR (chain continuity), the stream is fully integrity-locked: no codeword can be removed (chain breaks), and no codeword can be added (volume lock breaks).",
    claims: [
      "CWEVL.1 Volume seal: sha256(session_id ∥ total_count ∥ CWECC-CR_final)",
      "CWEVL.2 Injection gate: total_count at decode must equal total_count at encode",
      "CWEVL.3 CWECC complement: CWEVL prevents addition; CWECC prevents removal/reorder",
    ],
    standards: ["NIST SP 800-38F (wrap mode)", "RFC 8452 §2 (AES-GCM-SIV length commitment)", "CMMC L2 SI.3.218"],
  },
  {
    code: "CWEAK-CR", gp: "#1670",
    icon: RotateCcw, color: "#4338ca",
    title: "Codeword Agility Key Receipt",
    description: "Post-quantum key rotation for long sessions. As a session extends, the encryption key can be rotated — but the rotation is itself a receipt. CWEAK-CR = SHA-256(K_old ∥ K_new ∥ rotation_nonce ∥ CWEGK-CR). The rotation event is anchored to the original CWEGK-CR, preserving the governance chain back to CBSSD-CR. New keys do not break the audit trail — they extend it. This enables CNSA 2.0 post-quantum key agility without disrupting the codeword sovereignty chain.",
    claims: [
      "CWEAK.1 Rotation receipt: sha256(K_old ∥ K_new ∥ rotation_nonce ∥ CWEGK-CR)",
      "CWEAK.2 CWEGK anchor: K_new must trace to same CBSSD-CR as K_old via CWEGK-CR",
      "CWEAK.3 CNSA 2.0 readiness: ML-KEM-768 compatible; rotation receipt is algorithm-agnostic",
    ],
    standards: ["CNSA 2.0 (CNSSP-15)", "NIST SP 800-57 §5.6.1 (key transitions)", "FIPS 203 (ML-KEM)"],
  },
  {
    code: "CWEGF-CR", gp: "#1671",
    icon: Fingerprint, color: "#4f46e5",
    title: "Codeword Encryption Fusion Receipt",
    description: "Eight-head fusion under a session key rooted in CBSSD-CR. K_cwe = HMAC(CBSSD-CR, session_nonce). CWEGF-CR = HMAC(K_cwe, GK ∥ SC ∥ SP ∥ CV ∥ RT ∥ CC ∥ VL ∥ AK). A single primitive for complete codeword security audit: key governance, symbol cipher, substitution prevention, coverage, round-trip proof, chain continuity, volume lock, and key agility — all fused and verifiable without access to the underlying session data.",
    claims: [
      "CWEGF.1 Eight-head fusion: HMAC(K_cwe, GK∥SC∥SP∥CV∥RT∥CC∥VL∥AK)",
      "CWEGF.2 CBSSD-root key: K_cwe = HMAC(CBSSD-CR, session_nonce)",
      "CWEGF.3 Single-primitive audit: complete codeword security verifiable from CWEGF-CR alone",
    ],
    standards: ["NIST SP 800-108 (KDF chaining)", "RFC 2104", "ISO/IEC 19941 §6.3"],
  },
  {
    code: "CWESD-CR", gp: "#1672",
    icon: Zap, color: "#6366f1",
    title: "Codeword Encryption Sovereignty Declaration",
    description: "Terminal receipt of FAM-CWE. CWESD-CR = SHA-256(CWEGF-CR ∥ CBSSD-CR ∥ session_id ∥ total_codewords). CBSSD-CR is embedded — codeword encryption is architecturally inseparable from codebook sifting. Every Nucleus encoder run that issues CWESD-CR can be audited from raw corpus to final compressed bit — the entire GP codec stack is a continuous receipt chain. No other codec system on Earth has this. The 4-10 bit variable-length advantage is not only a compression claim — it is a governance claim.",
    claims: [
      "CWESD.1 Sovereignty declaration: SHA-256(CWEGF-CR ∥ CBSSD-CR ∥ session_id ∥ total_codewords)",
      "CWESD.2 CBSSD dependency: codeword encryption inherits codebook sovereignty chain",
      "CWESD.3 Nucleus integration: Nucleus encoder embeds CWESD-CR in every encoded stream header",
    ],
    standards: ["NIST AI RMF 2.0 GOVERN-6.2", "FedRAMP AU-9 (audit protection)", "NERC CIP-007-6 R4 · CMMC L2 AU.3.048"],
  },
];

const PIPELINE = [
  { label: "Raw Corpus",    color: "#94a3b8", symbol: "∅",   desc: "Domain data: nuclear / OT / medical / financial" },
  { label: "CBSDI-CR",     color: "#f59e0b", symbol: "①",   desc: "Domain inventory" },
  { label: "CBSFT-CR",     color: "#f97316", symbol: "②",   desc: "Statistical sift" },
  { label: "CBSCS-CR",     color: "#ef4444", symbol: "③",   desc: "Stratify corpus" },
  { label: "CBSEC-CR",     color: "#dc2626", symbol: "④",   desc: "Entropy calibrate" },
  { label: "CBSVA-CR",     color: "#b91c1c", symbol: "⑤",   desc: "Anchor variance" },
  { label: "CBSCP-CR",     color: "#9f1239", symbol: "⑥",   desc: "Compose codebook" },
  { label: "CBSSD-CR",     color: "#4c1d95", symbol: "↓",   desc: "Codebook sovereignty ← genesis anchor", bold: true },
  { label: "4–10 bit CW",  color: "#7c3aed", symbol: "Ω",   desc: "Variable-length codewords", bold: true },
  { label: "CWEGK-CR",     color: "#7c3aed", symbol: "⑦",   desc: "Genesis key ← CBSSD-CR root" },
  { label: "CWESC-CR",     color: "#6d28d9", symbol: "⑧",   desc: "Symbol cipher (4-10 bit sealed)" },
  { label: "CWESP-CR",     color: "#5b21b6", symbol: "⑨",   desc: "Substitution prevention" },
  { label: "CWECV-CR",     color: "#4c1d95", symbol: "⑩",   desc: "Coverage 100% gate" },
  { label: "CWERT-CR",     color: "#3b0764", symbol: "↻",   desc: "Round-trip lossless proof" },
  { label: "CWECC-CR",     color: "#312e81", symbol: "⛓",   desc: "Chain continuity" },
  { label: "CWEVL-CR",     color: "#312e81", symbol: "🔒",  desc: "Volume lock (injection prevention)" },
  { label: "CWESD-CR",     color: "#6366f1", symbol: "✦",   desc: "Codeword sovereignty declaration", bold: true },
  { label: "Nucleus Enc",  color: "#22c55e", symbol: "E",   desc: "Nucleus encoder — CWESD-CR in stream header" },
  { label: "Nucleus Dec",  color: "#10b981", symbol: "D",   desc: "Nucleus decoder — verifies CWESD-CR on open" },
];

const CROSS_LINKS = [
  { label: "Codebook Sovereignty Suite", href: "/codebook-sovereignty", badge: "CBSSD-CR", desc: "CBSSD-CR is the encryption key root for all CWE session keys", color: "#f59e0b" },
  { label: "VeriGate Sovereign Bridge",  href: "/verigate-sovereign-bridge", badge: "VGSSD-CR", desc: "Ω₁–Ω₄ VGS codewords gain CWESD-CR encryption provenance",  color: "#22c55e" },
  { label: "AI Intelligence Router",     href: "/sovereign-ai-router",        badge: "AIRSD-CR", desc: "AI routing session contexts receive CWESD-CR stream headers",  color: "#818cf8" },
];

export default function SovereignCodewordEncryption() {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [encStatus, setEncStatus] = useState<EncryptionStatus>("idle");
  const [encResult, setEncResult] = useState<EncryptionSessionResult | null>(null);
  const [encError, setEncError] = useState<string | null>(null);
  const requestInFlight = useRef(false);

  async function runEncDemo() {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setEncStatus("loading");
    setEncError(null);
    setEncResult(null);

    try {
      const res = await fetch(`${getApiBase()}/api/cwe/encrypt-session`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ domainId: "nuclear-safety", codewordCount: 32 }),
      });

      const responseText = await res.text();
      let data: unknown;
      try {
        data = responseText ? JSON.parse(responseText) : null;
      } catch {
        if (!res.ok) throw new Error(responseErrorMessage(null, res.status));
        throw new Error("The encryption service returned malformed data. No receipt was accepted.");
      }

      if (!res.ok) throw new Error(responseErrorMessage(data, res.status));
      if (!isEncryptionSessionResult(data)) {
        throw new Error("The encryption service returned an incomplete CWESD-CR receipt. No success was recorded.");
      }

      setEncResult(data);
      setEncStatus("done");
    } catch (error) {
      setEncError(
        error instanceof Error && error.message
          ? error.message
          : "Unable to reach the encryption service. Check the API connection and try again.",
      );
      setEncStatus("error");
    } finally {
      requestInFlight.current = false;
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Codeword Encryption & Verification — FAM-CWE | Guardian QS"
        description="FAM-CWE: 10 inventions encrypting and verifying every 4-10 bit GP codeword. Zero Trust codec — no third party can reverse-engineer the codebook, inject codewords, or tamper with the compressed stream."
      />

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/40">
        <div className="pointer-events-none absolute inset-0" style={{
          background: "radial-gradient(ellipse 80% 55% at 50% 0%, rgba(124,58,237,0.09) 0%, rgba(99,102,241,0.06) 60%, transparent 100%)"
        }} />
        <div className="relative mx-auto max-w-5xl px-6 py-20 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-violet-500/30 bg-violet-500/5 text-violet-300 text-xs font-mono mb-6">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
            FAM-CWE · GP-#1663–#1672 · Codeword Encryption & Verification Suite
          </div>

          <h1 className="text-5xl sm:text-7xl font-display font-black tracking-tight mb-6">
            <span className="text-foreground">Codeword</span>{" "}
            <span style={{ background: "linear-gradient(135deg, #7c3aed 0%, #6366f1 50%, #818cf8 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
              Zero Trust
            </span>
          </h1>

          <p className="text-xl text-slate-300 max-w-3xl mx-auto leading-relaxed mb-4">
            The codebook (CBSSD-CR) produces <strong className="text-violet-300">4–10 bit variable-length codewords</strong>.
            FAM-CWE encrypts and verifies every single one — making the compressed stream
            cryptographically sovereign, unduplicatable, and entirely GP.
          </p>

          <p className="text-sm font-mono text-violet-400/50 mb-8">
            CWEGK · CWESC · CWESP · CWECV · CWERT · CWECC · CWEVL · CWEAK · CWEGF · CWESD-CR
          </p>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-violet-500/30 bg-violet-500/8 text-sm font-mono text-violet-300 mb-3">
            <Zap className="h-4 w-4" />
            CWESD-CR = SHA-256(CWEGF-CR ∥{" "}
            <span className="text-amber-400 font-bold">CBSSD-CR</span>
            {" "}∥ session_id ∥ total_codewords)
          </div>
          <p className="text-xs text-slate-500 max-w-lg mx-auto">
            Codeword encryption is architecturally inseparable from codebook sovereignty.
            The Nucleus encoder embeds CWESD-CR in every stream header.
            <strong className="text-slate-400"> No other codec system has this.</strong>
          </p>
        </div>
      </section>

      {/* ── Full pipeline ── */}
      <section className="border-b border-border/40 py-16 px-6">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-violet-400/60 mb-2">Complete Codec Sovereignty Pipeline</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">Raw corpus → governed codewords → encrypted stream → Nucleus decode.</h2>
            <p className="text-sm text-slate-500 mt-2">Every step a receipt. Every receipt GP-owned. No third party in the loop.</p>
          </div>
          <div className="relative">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {PIPELINE.map((step, i) => (
                <motion.div key={step.label} initial={{ opacity: 0, scale: 0.92 }} whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }} transition={{ duration: 0.3, delay: i * 0.04 }}
                  className={`relative p-3 rounded-xl border transition-colors ${step.bold ? "border-white/20 bg-white/5" : "border-white/6 bg-white/2"}`}
                  style={step.bold ? { borderColor: `${step.color}40`, background: `${step.color}0d` } : {}}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm font-bold" style={{ color: step.color }}>{step.symbol}</span>
                    <span className={`text-[11px] font-mono font-bold ${step.bold ? "" : "text-slate-400"}`}
                      style={step.bold ? { color: step.color } : {}}>{step.label}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 leading-tight">{step.desc}</p>
                  {step.bold && (
                    <div className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full" style={{ background: step.color }} />
                  )}
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── 10 inventions ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-10">
            <p className="text-xs font-mono uppercase tracking-widest text-violet-400/60 mb-2">10 Patent Inventions · GP-#1663–#1672</p>
            <h2 className="text-2xl sm:text-3xl font-display font-bold">Every codeword encrypted, verified, and chained.</h2>
          </div>
          <div className="space-y-2.5">
            {INVENTIONS.map((inv, i) => {
              const open = expanded === i;
              const IconComp = inv.icon;
              return (
                <motion.div key={inv.code} initial={{ opacity: 0, y: 6 }} whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }} transition={{ duration: 0.35, delay: i * 0.04 }}
                  className="rounded-xl border border-white/8 overflow-hidden">
                  <button onClick={() => setExpanded(open ? null : i)}
                    className="w-full flex items-center gap-4 p-4 text-left hover:bg-white/3 transition-colors">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: `${inv.color}14`, border: `1px solid ${inv.color}28` }}>
                      <IconComp className="h-4 w-4" style={{ color: inv.color }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                        <span className="text-[11px] font-mono font-bold" style={{ color: inv.color }}>{inv.code}</span>
                        <span className="text-[10px] font-mono text-slate-600">GP-{inv.gp}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-emerald-500/25 bg-emerald-500/6 text-emerald-400/70">Patent application filed 2026-08-01</span>
                      </div>
                      <p className="text-sm font-semibold text-slate-200">{inv.title}</p>
                    </div>
                    {open ? <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" /> : <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />}
                  </button>
                  <AnimatePresence>
                    {open && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
                        <div className="px-5 pb-5 pt-1 border-t border-white/5 space-y-4">
                          <p className="text-sm text-slate-300 leading-relaxed">{inv.description}</p>
                          <div>
                            <p className="text-[10px] font-mono uppercase tracking-widest text-violet-400/60 mb-2">Patent Claims</p>
                            <ul className="space-y-1">
                              {inv.claims.map(c => (
                                <li key={c} className="flex items-start gap-2 text-xs text-slate-400">
                                  <CheckCircle2 className="h-3.5 w-3.5 text-violet-400 shrink-0 mt-0.5" />
                                  <span className="font-mono">{c}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {inv.standards.map(s => (
                              <span key={s} className="text-[10px] font-mono px-2 py-0.5 rounded border border-violet-500/20 text-violet-400/70">{s}</span>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Cross-links ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-display font-bold mb-2">CWESD-CR closes into the sovereignty chain.</h2>
            <p className="text-sm text-slate-400 max-w-lg mx-auto">Every codeword encrypted. Every chain verifiable. Unambiguously GP.</p>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {CROSS_LINKS.map(cl => (
              <a key={cl.badge} href={cl.href}
                className="flex items-start gap-3 p-4 rounded-xl border hover:opacity-90 transition-all group"
                style={{ borderColor: `${cl.color}25`, background: `${cl.color}06` }}>
                <div className="p-2 rounded-lg shrink-0" style={{ background: `${cl.color}12`, border: `1px solid ${cl.color}25` }}>
                  <Link2 className="h-4 w-4" style={{ color: cl.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-sm font-semibold text-slate-200 group-hover:text-white">{cl.label}</p>
                    <span className="text-[10px] font-mono shrink-0" style={{ color: cl.color }}>{cl.badge}</span>
                  </div>
                  <p className="text-xs text-slate-500">{cl.desc}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-600 group-hover:text-slate-400 shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* ── Filing Notice ── */}
      <section className="py-16 px-6 border-b border-border/40">
        <div className="mx-auto max-w-5xl text-center">
          <p className="text-xs font-mono uppercase tracking-widest text-violet-400/60 mb-2">USPTO Filing Packet · Application #57 · Filed 2026-08-01</p>
          <h2 className="text-2xl font-display font-bold mb-3">Patent Filing</h2>
          <div className="flex items-center justify-center gap-2 mb-3">
            <FileText className="h-4 w-4 text-violet-400" />
            <p className="text-sm font-semibold text-slate-300">Position-Bound Codeword Encryption System</p>
          </div>
          <p className="text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
            Patent drawings and technical specifications are on file with the USPTO and held under
            Guardian Posse, LLC IP security. Contact us for partner-level access.
          </p>
          <p className="text-[10px] font-mono text-slate-400 mt-6">
            CWEGK-CR · CWESC-CR · CWESP-CR · CWECV-CR · CWERT-CR · CWECC-CR · CWEVL-CR · CWEAK-CR · CWEGF-CR · CWESD-CR
          </p>
        </div>
      </section>

      {/* ── Live demo ── */}
      <section className="py-16 px-6">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-violet-500/10 border border-violet-500/20 mb-5">
            <Key className="w-6 h-6 text-violet-400" />
          </div>
          <h2 className="text-2xl font-bold mb-3">Live codeword encryption session</h2>
          <p className="text-sm text-slate-400 mb-6 max-w-lg mx-auto leading-relaxed">
            Issue a full 10-receipt CWE chain for a <span className="text-violet-300 font-semibold">nuclear-safety</span> domain session —
            genesis key through CWESD-CR sovereignty declaration.
          </p>
          <p className="text-[11px] font-mono text-slate-500 mb-5">
            Requires a signed-in Guardian QS session, a reachable API, and writable receipt storage.
          </p>
          {encStatus !== "done" && (
            <button
              type="button"
              onClick={runEncDemo}
              disabled={encStatus === "loading"}
              aria-busy={encStatus === "loading"}
              className="inline-flex min-w-72 items-center justify-center gap-2 px-6 py-3 rounded-lg font-semibold text-sm transition-all disabled:cursor-wait disabled:opacity-70"
              style={{ background: "#7c3aed15", border: "1px solid #7c3aed40", color: "#a78bfa", boxShadow: "0 0 20px rgba(124,58,237,0.1)" }}
            >
              {encStatus === "loading" ? (
                <>
                  <motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
                    <Activity className="h-4 w-4" />
                  </motion.span>
                  Encrypting codewords…
                </>
              ) : (
                <>
                  <Key className="h-4 w-4" />
                  {encStatus === "error" ? "Retry encryption session" : "Encrypt codeword session → CWESD-CR"}
                </>
              )}
            </button>
          )}
          {encStatus === "loading" && (
            <div className="mt-3 flex items-center justify-center gap-2 text-violet-400" role="status" aria-live="polite">
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
                <Activity className="h-3.5 w-3.5" />
              </motion.div>
              <span className="text-xs font-mono">Request in progress; the action is locked until it settles.</span>
            </div>
          )}
          {encStatus === "error" && encError && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-500/25 bg-red-500/5 p-4 text-left"
            >
              <p className="text-sm font-semibold text-red-300">CWESD-CR was not issued</p>
              <p className="mt-1 text-xs leading-relaxed text-red-200/80">{encError}</p>
            </div>
          )}
          {encStatus === "done" && encResult && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              className="text-left rounded-xl border border-violet-500/20 bg-violet-500/5 p-5">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 className="h-4 w-4 text-violet-400" />
                <span className="text-sm font-semibold text-violet-300">Codewords encrypted · CWESD-CR issued</span>
              </div>
              <div className="mb-3 rounded-lg border border-violet-500/20 bg-black/20 p-3">
                <p className="text-[10px] font-mono uppercase tracking-widest text-violet-400/70">CWESD-CR (GP-#1672)</p>
                <p className="mt-1 break-all text-xs font-mono text-violet-200">
                  {String(encResult.receipts[CWESD_RECEIPT_KEY])}
                </p>
              </div>
              <pre className="text-[10px] font-mono text-slate-400 overflow-auto max-h-64 leading-relaxed">
                {JSON.stringify(encResult, null, 2)}
              </pre>
              <button onClick={() => { setEncStatus("idle"); setEncResult(null); setEncError(null); }}
                className="mt-3 text-xs font-mono text-slate-500 hover:text-slate-300 transition-colors">← Reset</button>
            </motion.div>
          )}
          <p className="text-[10px] font-mono text-slate-600 mt-8">
            CWEGK-CR · CWESC-CR · CWESP-CR · CWECV-CR · CWERT-CR · CWECC-CR · CWEVL-CR · CWEAK-CR · CWEGF-CR · CWESD-CR
            <br />GP-#1663–#1672 · Filed 2026-08-01 · Guardian Posse IP
          </p>
        </div>
      </section>
    </div>
  );
}
