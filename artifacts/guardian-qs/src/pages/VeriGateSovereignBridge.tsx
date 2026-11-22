// VeriGateSovereignBridge.tsx — FAM-VGS (GP-#1623–#1632)
//
// "Blockchain on blockchain with codewords."
//
// Each GP chain's terminal declaration becomes a CODEWORD (Ω₁–Ω₄).
// The bridge binds all four codewords into a single sovereign meta-chain.
// VeriGate² Gate A (7-layer structural) + Gate B (6-layer semantic)
// re-run on the Sovereign Site Composer output — proving the site is
// verifiable through the same dual-gate math that governs every data stream.

import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { SpiderClawV2 } from "@/components/SpiderClawV2";
import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, Activity, Hash, Lock, CheckCircle2, GitMerge,
  Network, Layers, Globe, RefreshCw, ChevronRight, BadgeCheck,
  Fingerprint, Zap, AlertTriangle, Eye, Database,
} from "lucide-react";
import { Link } from "wouter";
import { apiHeaders, getApiBase } from "@/lib/api";

// ── Palette ──────────────────────────────────────────────────────────────────
const VTG    = "#f59e0b"; // VeriGate Trade Governance
const VG2    = "#06b6d4"; // VeriGate² Dual Gate
const VSF    = "#8b5cf6"; // Sovereign Site Composer
const SCO    = "#6366f1"; // Sovereign Composer CO
const BRIDGE = "#22c55e"; // FAM-VGS bridge
const BG     = "#030810";
const CARD   = "#060b18";
const BORDER = "#0f1a30";

const reveal = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.5 },
};

// ── 4 codeword chains ────────────────────────────────────────────────────────
const CHAINS = [
  {
    omega: "Ω₁", color: VTG, chain: "VTG", family: "FAM-VTG",
    name: "VeriGate Trade Governance", terminal: "VTGSD-CR", gp: "GP-#1368–#1377",
    desc: "Win-rate as a cryptographic claim. VTGWR-CR seals every trade outcome. VTGSD-CR = sha256(all 9 VTG receipts ∥ epoch).",
    receipts: ["VTGPP-CR", "VTGPL-CR", "VTGRK-CR", "VTGPR-CR", "VTGSC-CR", "VTGAI-CR", "VTGOF-CR", "VTGPQ-CR", "VTGWR-CR"],
  },
  {
    omega: "Ω₂", color: VG2, chain: "VG2", family: "FAM-VG2",
    name: "VeriGate² Dual Gate", terminal: "VG2SD-CR", gp: "GP-#1272–#1279",
    desc: "Gate A (7-layer structural) × Gate B (6-layer semantic). Handshake hash binds both gates. VG2SD-CR closes over Merkle root of all 7 inventions.",
    receipts: ["VG2GS-CR", "VG2SE-CR", "VG2MR-CR", "VG2TC-CR", "VG2UI-CR", "VG2BC-CR", "VG2VD-CR"],
  },
  {
    omega: "Ω₃", color: VSF, chain: "VSF", family: "FAM-VSF",
    name: "Sovereign Site Composer", terminal: "VSFSD-CR", gp: "GP-#1563–#1572",
    desc: "Every white-label site topology sealed under one sovereign declaration. VSFGF-CR fuses all vertical τ_n heads. VSFSD-CR = HMAC(site-key, canon{all vertical τ_n}).",
    receipts: ["VSFSM-CR", "VSFCR-CR", "VSFWL-CR", "VSFRM-CR", "VSFBP-CR", "VSFMV-CR", "VSFUL-CR", "VSFOC-CR", "VSFGF-CR"],
  },
  {
    omega: "Ω₄", color: SCO, chain: "SCO", family: "FAM-SCO",
    name: "Sovereign Composer CO Process", terminal: "SCOSD-CR", gp: "GP-#1603–#1612",
    desc: "Change Order governance. SCOAG-CR enforces Software Agreement acknowledgment before any CO is accepted. SCOSD-CR closes the orchestration chain.",
    receipts: ["SCOAM-CR", "SCOBR-CR", "SCOSK-CR", "SCOPS-CR", "SCOCO-CR", "SCOAG-CR", "SCOGV-CR", "SCOOF-CR", "SCOGF-CR"],
  },
];

// ── Gate A: 7 structural layers ───────────────────────────────────────────────
const GATE_A_LAYERS = [
  { id: "L0", name: "Schema Validation",     desc: "Structural schema check — object non-empty, top-level keys exist" },
  { id: "L1", name: "Hash Integrity",         desc: "SHA-256(payload) — must produce 64-char hex; anchors subsequent layers" },
  { id: "L2", name: "CRTA Chain",             desc: "Receipt/CRTA field presence — proves chain ancestry" },
  { id: "L3", name: "Codebook Lock",          desc: "Payload must not be primitive null/number — Nucleus codebook reference" },
  { id: "L4", name: "Monotone Sequence",      desc: "Array length > 0 OR object has ≥ 2 keys — prevents degenerate payloads" },
  { id: "L5", name: "Merkle Window",          desc: "SHA-256(L1_hash ∥ 'MKL') hex-initial digit check — entropy seed" },
  { id: "L6", name: "Entropy Floor",          desc: "Serialized length > 10 bytes — prevents trivial bypass" },
];

// ── Gate B: 6 semantic layers ─────────────────────────────────────────────────
const GATE_B_LAYERS = [
  { id: "L0", name: "Field Consistency",      desc: "All top-level keys are strings — no accidental numeric index corruption" },
  { id: "L1", name: "Z-Score Drift",          desc: "Payload < 64 KB — anomaly gate prevents data injection overflow" },
  { id: "L2", name: "Temporal Coherence",     desc: "timestamp/ts/created_at must be number or ISO-8601 string if present" },
  { id: "L3", name: "Cross-Field Correlation", desc: "Not all values are nested objects — prevents schema camouflage" },
  { id: "L4", name: "Range Plausibility",     desc: "No NaN or Infinity numeric values — arithmetic integrity" },
  { id: "L5", name: "Spike/Null Detection",   desc: "< 20% null/undefined values — flags corrupted or sparse records" },
];

// ── 10 FAM-VGS inventions ────────────────────────────────────────────────────
const INVENTIONS = [
  { code: "VGSVB-CR",  gp: "GP-#1623", title: "VeriGate-VSC Sovereign Bridge Receipt",      color: BRIDGE },
  { code: "VGSCW-CR",  gp: "GP-#1624", title: "Codeword Registry Receipt",                  color: VG2    },
  { code: "VGSG1-CR",  gp: "GP-#1625", title: "Structural Gate A Re-Verification Receipt",  color: VTG    },
  { code: "VGSG2-CR",  gp: "GP-#1626", title: "Semantic Gate B Re-Verification Receipt",    color: VG2    },
  { code: "VGSNC-CR",  gp: "GP-#1627", title: "Nested Chain Composition Receipt",           color: VSF    },
  { code: "VGSCX-CR",  gp: "GP-#1628", title: "Cross-Chain Codeword Exchange Receipt",      color: SCO    },
  { code: "VGSQI-CR",  gp: "GP-#1629", title: "Quantum-Integrity Bridge Receipt",           color: VTG    },
  { code: "VGSOR-CR",  gp: "GP-#1630", title: "Ordered Receipt Chain",                      color: BRIDGE },
  { code: "VGSGF-CR",  gp: "GP-#1631", title: "Sovereign VeriGate-Composer Fusion",         color: VG2    },
  { code: "VGSSD-CR",  gp: "GP-#1632", title: "Sovereign VeriGate Declaration",             color: BRIDGE },
];

// ── Component ─────────────────────────────────────────────────────────────────
export default function VeriGateSovereignBridge() {
  const [expandedChain, setExpandedChain]   = useState<number | null>(null);
  const [expandedGateA, setExpandedGateA]   = useState<string | null>(null);
  const [expandedGateB, setExpandedGateB]   = useState<string | null>(null);
  const [composeOpen,   setComposeOpen]     = useState(false);
  const [gateTestOpen,  setGateTestOpen]    = useState(false);

  // Compose form
  const [form, setForm] = useState({ chainId: "", omega1: "", omega2: "", omega3: "", omega4: "" });
  const [composing,       setComposing]     = useState(false);
  const [composeResult,   setComposeResult] = useState<{
    receipts: Record<string, string>;
    gateA: { verdict: string; layers: Record<string, boolean>; root: string };
    gateB: { verdict: string; layers: Record<string, boolean>; root: string };
    handshakeHash: string;
  } | null>(null);
  const [composeError, setComposeError] = useState<string | null>(null);

  // Gate test form
  const [gateDoc,     setGateDoc]     = useState('{"chainId":"test","receipt":"VGSVB-CR","ts":1722499200000}');
  const [gateResult,  setGateResult]  = useState<{
    gateA: { verdict: string; layers: Record<string, boolean> };
    gateB: { verdict: string; layers: Record<string, boolean> };
    handshakeHash: string;
  } | null>(null);
  const [gateTesting, setGateTesting] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);

  const handleCompose = useCallback(async () => {
    setComposing(true); setComposeError(null);
    try {
      const r = await fetch(`${getApiBase()}/api/vgs/compose`, {
        method: "POST", credentials: "include",
        headers: apiHeaders(),
        body: JSON.stringify({
          chainId: form.chainId.trim(),
          omega1: form.omega1.trim() || undefined,
          omega2: form.omega2.trim() || undefined,
          omega3: form.omega3.trim() || undefined,
          omega4: form.omega4.trim() || undefined,
        }),
      });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error ?? "Compose failed");
      setComposeResult(d);
    } catch (e: unknown) {
      setComposeError(e instanceof Error ? e.message : "Unknown error");
    } finally { setComposing(false); }
  }, [form]);

  const handleGateTest = useCallback(async () => {
    setGateTesting(true);
    setGateError(null);
    try {
      const doc = JSON.parse(gateDoc);
      const r = await fetch(`${getApiBase()}/api/vgs/verify-gate`, {
        method: "POST", credentials: "include",
        headers: apiHeaders(),
        body: JSON.stringify({ document: doc }),
      });
      const d = await r.json();
      if (!d.ok) throw new Error(d.error ?? "Gate test failed");
      setGateResult(d);
    } catch (e: unknown) {
      setGateResult(null);
      setGateError(e instanceof Error ? e.message : "Gate demonstration failed.");
    } finally { setGateTesting(false); }
  }, [gateDoc]);

  return (
    <div style={{ background: BG, minHeight: "100vh", color: "#e2e8f0" }}>
      <div className="mx-auto max-w-5xl px-6 pt-4">
        <div className="mb-3 flex flex-wrap gap-3 text-xs">
          <Link href="/verigate-admission" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300">Admission preparation (read-only, NOT_READY)</Link>
          <Link href="/governance-chains" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300">Governance chains directory</Link>
        </div>
        <NativeBridgeResults />
        <SpiderClawV2 />
        <aside role="note" data-testid="bridge-demonstration-boundary" className="my-6 rounded-xl border border-amber-800 bg-amber-950/30 p-4 text-sm text-amber-200">
          The composition and Gate A/B examples below are demonstrations, not SpiderClaw execution authority.
          Their public hashes and field checks do not verify source provenance, establish post-quantum protection,
          or prove installed enforcement. VCG Supercharge uses its separate approved baseline, authorization
          checks and independently provisioned custody key above.
        </aside>
      </div>

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b" style={{ borderColor: BORDER }}>
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[800px] h-[400px] rounded-full opacity-10 blur-3xl"
               style={{ background: `radial-gradient(ellipse, ${VG2}, transparent)` }} />
          <div className="absolute top-0 right-1/3 w-[500px] h-[300px] rounded-full opacity-8 blur-3xl"
               style={{ background: `radial-gradient(ellipse, ${VSF}, transparent)` }} />
          <div className="absolute bottom-0 left-1/3 w-[400px] h-[200px] rounded-full opacity-6 blur-3xl"
               style={{ background: `radial-gradient(ellipse, ${BRIDGE}, transparent)` }} />
        </div>
        <div className="relative mx-auto max-w-5xl px-4 pt-16 pb-14 text-center">
          <motion.div {...reveal} className="flex flex-wrap items-center justify-center gap-2 mb-8">
            {[
              { text: "FAM-VGS · GP-#1623–#1632", color: BRIDGE },
              { text: "VSF × VTG × VG2 × SCO", color: VG2 },
              { text: "10 inventions · submitted", color: BRIDGE },
              { text: "Gate A (7L) × Gate B (6L)", color: VTG },
              { text: "Codewords Ω₁–Ω₄", color: VSF },
            ].map(b => (
              <span key={b.text} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                    style={{ background: `${b.color}15`, border: `1px solid ${b.color}45`, color: b.color }}>
                {b.text}
              </span>
            ))}
          </motion.div>

          <motion.h1 {...reveal} className="text-4xl sm:text-6xl font-display font-bold leading-tight mb-5">
            VeriGate{" "}
            <span style={{ color: VG2 }}>Sovereign</span>{" "}
            <span style={{ color: BRIDGE }}>Bridge</span>
          </motion.h1>

          <motion.p {...reveal} className="text-lg sm:text-xl text-slate-300/80 max-w-3xl mx-auto leading-relaxed mb-4">
            Blockchain on blockchain with codewords. Each GP chain's terminal declaration
            becomes a <strong style={{ color: VG2 }}>codeword</strong> (Ω₁–Ω₄). The bridge
            binds all four into one sovereign meta-chain root — verified by VeriGate²'s dual-gate
            math running directly on the Site Composer output.
          </motion.p>

          <motion.p {...reveal} className="text-sm font-mono mb-10" style={{ color: `${VG2}bb` }}>
            VGSVB-CR · VGSCW-CR · VGSG1-CR · VGSG2-CR · VGSNC-CR · VGSCX-CR · VGSQI-CR · VGSOR-CR · VGSGF-CR · VGSSD-CR
          </motion.p>

          <motion.div {...reveal} className="flex flex-wrap justify-center gap-4">
            <button onClick={() => setComposeOpen(true)}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl font-bold text-base transition-all hover:scale-105"
              style={{ background: `linear-gradient(135deg, ${VG2}, ${BRIDGE})`, color: "#030810",
                       boxShadow: `0 0 36px ${VG2}35` }}>
              <GitMerge className="w-5 h-5" /> Compose Meta-Chain
            </button>
            <button onClick={() => setGateTestOpen(true)}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
              style={{ borderColor: `${VTG}50`, color: VTG, background: `${VTG}10` }}>
              <Eye className="w-4 h-4" /> Run Gate A + B
            </button>
          </motion.div>
        </div>
      </section>

      {/* ── Blockchain-on-blockchain architecture ─────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 py-14">
        <motion.div {...reveal}>
          <h2 className="text-2xl font-display font-bold mb-2">
            Four-Chain Codeword Architecture
          </h2>
          <p className="text-sm text-slate-500 mb-6 max-w-2xl">
            Each GP chain is an independent ordered hash-chain (like a blockchain). Its terminal
            declaration — the last receipt in the chain — becomes a <strong style={{ color: VG2 }}>codeword</strong>.
            The bridge consumes all four codewords to produce VGSVB-CR, the outer "block zero" of the meta-chain.
          </p>
        </motion.div>

        {/* Chain lattice */}
        <div className="space-y-3">
          {CHAINS.map((chain, i) => (
            <motion.div key={i}
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}>
              <button
                className="w-full rounded-2xl border p-4 text-left transition-all hover:scale-[1.005]"
                style={{
                  background: expandedChain === i ? `${chain.color}08` : CARD,
                  borderColor: expandedChain === i ? `${chain.color}45` : BORDER,
                }}
                onClick={() => setExpandedChain(expandedChain === i ? null : i)}
              >
                <div className="flex items-center gap-4">
                  {/* Omega badge */}
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center text-lg font-black shrink-0"
                       style={{ background: `${chain.color}18`, border: `1px solid ${chain.color}40`, color: chain.color }}>
                    {chain.omega}
                  </div>

                  {/* Receipt chain strip */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-sm">{chain.name}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded"
                            style={{ background: `${chain.color}12`, color: chain.color }}>{chain.family}</span>
                      <span className="text-[10px] font-mono text-slate-600">{chain.gp}</span>
                    </div>
                    {/* Mini chain visualisation */}
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {chain.receipts.map((r, j) => (
                        <div key={j} className="flex items-center gap-1 shrink-0">
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded"
                                style={{ background: `${chain.color}10`, color: chain.color, border: `1px solid ${chain.color}20` }}>
                            {r}
                          </span>
                          {j < chain.receipts.length - 1 && (
                            <ChevronRight className="w-2.5 h-2.5 shrink-0" style={{ color: `${chain.color}50` }} />
                          )}
                        </div>
                      ))}
                      <span className="ml-1 shrink-0 text-[9px] font-mono font-bold px-2 py-0.5 rounded"
                            style={{ background: `${chain.color}25`, color: chain.color, border: `1px solid ${chain.color}50` }}>
                        → {chain.terminal} = {chain.omega}
                      </span>
                    </div>
                  </div>

                  <Lock className="w-4 h-4 shrink-0" style={{ color: chain.color }} />
                </div>

                <AnimatePresence>
                  {expandedChain === i && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                      <p className="text-sm text-slate-400 mt-3 pt-3 border-t leading-relaxed" style={{ borderColor: BORDER }}>
                        {chain.desc}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </button>
            </motion.div>
          ))}
        </div>

        {/* Bridge arrow */}
        <motion.div {...reveal} className="mt-6 rounded-2xl border p-5" style={{ background: `${BRIDGE}06`, borderColor: `${BRIDGE}35` }}>
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="flex gap-2 flex-wrap justify-center">
              {["Ω₁", "Ω₂", "Ω₃", "Ω₄"].map((o, i) => (
                <div key={o} className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm"
                     style={{ background: `${[VTG,VG2,VSF,SCO][i]}18`, border: `1px solid ${[VTG,VG2,VSF,SCO][i]}45`, color: [VTG,VG2,VSF,SCO][i] }}>
                  {o}
                </div>
              ))}
            </div>
            <ChevronRight className="w-6 h-6 rotate-0 sm:block hidden" style={{ color: BRIDGE }} />
            <div className="rounded-xl border px-4 py-3 text-center"
                 style={{ borderColor: `${BRIDGE}50`, background: `${BRIDGE}08` }}>
              <div className="text-xs font-mono font-bold mb-0.5" style={{ color: BRIDGE }}>VGSVB-CR · GP-#1623</div>
              <div className="text-[10px] font-mono text-slate-500">
                SHA-256(Ω₁ ∥ Ω₂ ∥ Ω₃ ∥ Ω₄ ∥ chainId ∥ ts)
              </div>
              <div className="text-[10px] text-slate-600 mt-1">Bridge "block zero" — the outer meta-chain genesis</div>
            </div>
            <ChevronRight className="w-5 h-5" style={{ color: BRIDGE }} />
            <div className="rounded-xl border px-4 py-3 text-center"
                 style={{ borderColor: `${BRIDGE}40`, background: `${BRIDGE}06` }}>
              <div className="text-xs font-mono font-bold mb-0.5" style={{ color: BRIDGE }}>VGSSD-CR · GP-#1632</div>
              <div className="text-[10px] font-mono text-slate-500">
                SHA-256(VGSGF-CR ∥ Ω₁ ∥ Ω₂ ∥ Ω₃ ∥ Ω₄)
              </div>
              <div className="text-[10px] text-slate-600 mt-1">Sovereign declaration — terminal receipt</div>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-4 leading-relaxed">
            <strong style={{ color: BRIDGE }}>VGSVB-CR</strong> is the "block zero" of the meta-chain —
            it cannot exist without all four inner-chain terminal declarations.
            Any tampering with any inner chain invalidates VGSVB-CR, which cascades to invalidate
            all subsequent bridge receipts (VGSCW-CR through VGSSD-CR). This is how blockchain-on-blockchain
            security is achieved without a consensus network: the HMAC binding serves as the
            "consensus rule," and the codewords serve as the "light client proofs."
          </p>
        </motion.div>
      </section>

      {/* ── Dual-Gate Re-Verification ─────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <h2 className="text-2xl font-display font-bold mb-2">
            Dual-Gate Re-Verification on Site Composition Output
          </h2>
          <p className="text-sm text-slate-500 mb-6 max-w-3xl">
            VeriGate²'s math doesn't just verify financial data streams — it verifies the
            Sovereign Site Composer output document as a first-class data stream.
            Gate A (structural) and Gate B (semantic) run on the site composition JSON,
            producing VGSG1-CR and VGSG2-CR. The resulting handshake proves the site
            was constructed on a structurally and semantically coherent chain.
          </p>
        </motion.div>

        <div className="grid sm:grid-cols-2 gap-5">
          {/* Gate A */}
          <div className="rounded-2xl border p-5" style={{ background: CARD, borderColor: `${VTG}25` }}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm"
                   style={{ background: `${VTG}20`, border: `1px solid ${VTG}40`, color: VTG }}>A</div>
              <div>
                <div className="font-bold text-sm">Gate A — Structural</div>
                <div className="text-[10px] font-mono text-slate-500">VGSG1-CR · GP-#1625 · 7 layers</div>
              </div>
            </div>
            <div className="space-y-2">
              {GATE_A_LAYERS.map((layer) => (
                <button key={layer.id} onClick={() => setExpandedGateA(expandedGateA === layer.id ? null : layer.id)}
                  className="w-full rounded-lg border px-3 py-2 text-left transition-all"
                  style={{ background: expandedGateA === layer.id ? `${VTG}08` : "transparent",
                           borderColor: expandedGateA === layer.id ? `${VTG}40` : BORDER }}>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold w-5" style={{ color: VTG }}>{layer.id}</span>
                    <span className="text-xs font-semibold flex-1">{layer.name}</span>
                    <CheckCircle2 className="w-3 h-3" style={{ color: VTG }} />
                  </div>
                  <AnimatePresence>
                    {expandedGateA === layer.id && (
                      <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                        className="text-[11px] text-slate-500 mt-1.5 pl-7 leading-relaxed overflow-hidden">
                        {layer.desc}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </button>
              ))}
            </div>
            <div className="mt-3 text-[9px] font-mono text-slate-600">
              Gate A root = SHA-256(GATE-A ∥ 7-bit verdict string ∥ L1-hash)
            </div>
          </div>

          {/* Gate B */}
          <div className="rounded-2xl border p-5" style={{ background: CARD, borderColor: `${VG2}25` }}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-xl flex items-center justify-center font-bold text-sm"
                   style={{ background: `${VG2}20`, border: `1px solid ${VG2}40`, color: VG2 }}>B</div>
              <div>
                <div className="font-bold text-sm">Gate B — Semantic</div>
                <div className="text-[10px] font-mono text-slate-500">VGSG2-CR · GP-#1626 · 6 layers</div>
              </div>
            </div>
            <div className="space-y-2">
              {GATE_B_LAYERS.map((layer) => (
                <button key={layer.id} onClick={() => setExpandedGateB(expandedGateB === layer.id ? null : layer.id)}
                  className="w-full rounded-lg border px-3 py-2 text-left transition-all"
                  style={{ background: expandedGateB === layer.id ? `${VG2}08` : "transparent",
                           borderColor: expandedGateB === layer.id ? `${VG2}40` : BORDER }}>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono font-bold w-5" style={{ color: VG2 }}>{layer.id}</span>
                    <span className="text-xs font-semibold flex-1">{layer.name}</span>
                    <CheckCircle2 className="w-3 h-3" style={{ color: VG2 }} />
                  </div>
                  <AnimatePresence>
                    {expandedGateB === layer.id && (
                      <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                        className="text-[11px] text-slate-500 mt-1.5 pl-7 leading-relaxed overflow-hidden">
                        {layer.desc}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </button>
              ))}
            </div>
            <div className="mt-3 text-[9px] font-mono text-slate-600">
              Gate B root = SHA-256(GATE-B ∥ 6-bit verdict string ∥ payload[0:64])
            </div>
          </div>
        </div>

        {/* Handshake binding */}
        <motion.div {...reveal} className="mt-5 rounded-xl border p-4"
                    style={{ background: `${VG2}06`, borderColor: `${VG2}30` }}>
          <div className="text-xs font-mono font-bold mb-1" style={{ color: VG2 }}>VG2 Handshake Pattern (FAM-VGS extension)</div>
          <code className="text-xs font-mono text-slate-300 block">
            handshake_hash = SHA-256(Gate_A_verdict : Gate_B_verdict : VGSVB-CR : ts : chainId)
          </code>
          <p className="text-[11px] text-slate-500 mt-2">
            This mirrors VeriGate²'s original binding formula (VG2BC-CR, GP-#1277) but applies it
            to the cross-chain bridge composition. If either gate changes verdict, the handshake hash
            changes, invalidating the entire meta-chain. This is the FAM-VGS extension of VG2BC-CR.
          </p>
        </motion.div>
      </section>

      {/* ── Codeword Registry (VGSCW-CR) ─────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <h2 className="text-2xl font-display font-bold mb-2">
            Codeword Registry — VGSCW-CR
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            The sovereign codeword table. Each inner chain's terminal hash is registered under
            a named codeword. Collision-resistant by construction (each terminal hash is
            SHA-256 or HMAC-SHA256 of that chain's full receipt set). External parties
            can reference any chain by its codeword without needing the full chain.
          </p>
          <div className="rounded-2xl border overflow-hidden" style={{ borderColor: BORDER }}>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: `${VG2}08`, borderBottom: `1px solid ${BORDER}` }}>
                  <th className="px-4 py-3 text-left text-[10px] font-mono uppercase tracking-widest text-slate-500">Codeword</th>
                  <th className="px-4 py-3 text-left text-[10px] font-mono uppercase tracking-widest text-slate-500">Terminal Receipt</th>
                  <th className="px-4 py-3 text-left text-[10px] font-mono uppercase tracking-widest text-slate-500">Chain</th>
                  <th className="px-4 py-3 text-left text-[10px] font-mono uppercase tracking-widest text-slate-500">GP Range</th>
                  <th className="px-4 py-3 text-left text-[10px] font-mono uppercase tracking-widest text-slate-500">Hash Algorithm</th>
                </tr>
              </thead>
              <tbody>
                {CHAINS.map((c, i) => (
                  <tr key={i} style={{ borderBottom: i < 3 ? `1px solid ${BORDER}` : "none", background: i % 2 === 0 ? CARD : "transparent" }}>
                    <td className="px-4 py-3 font-black text-base" style={{ color: c.color }}>{c.omega}</td>
                    <td className="px-4 py-3 font-mono text-xs" style={{ color: c.color }}>{c.terminal}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">{c.name}</td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-500">{c.gp}</td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-600">
                      {c.chain === "VSF" ? "HMAC-SHA256" : "SHA-256"}
                    </td>
                  </tr>
                ))}
                <tr style={{ background: `${BRIDGE}06`, borderTop: `1px solid ${BORDER}` }}>
                  <td className="px-4 py-3 font-black text-base" style={{ color: BRIDGE }}>VGSVB</td>
                  <td className="px-4 py-3 font-mono text-xs" style={{ color: BRIDGE }}>VGSVB-CR</td>
                  <td className="px-4 py-3 text-xs text-slate-300">FAM-VGS Bridge</td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-500">GP-#1623</td>
                  <td className="px-4 py-3 text-xs font-mono text-slate-600">SHA-256(Ω₁∥Ω₂∥Ω₃∥Ω₄∥ts)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </motion.div>
      </section>

      {/* ── Ordered Chain Topology ────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <h2 className="text-2xl font-display font-bold mb-2">
            Nested Chain Topology — VGSNC-CR
          </h2>
          <p className="text-sm text-slate-500 mb-6">
            VGSOR-CR (GP-#1630) proves temporal ordering. No receipt can precede its dependency.
            The chain order is: VTG → VG2 → VSF → SCO → Bridge. Each codeword timestamps
            the previous via inclusion in the next chain's terminal hash.
          </p>

          {/* Stacked chain layers */}
          <div className="space-y-2">
            {[
              { n: "1", label: "VeriGate Trade Governance", color: VTG, receipt: "VTGSD-CR = Ω₁",
                sub: "Deepest layer. Win-rate cryptographic claim. VTGPQ-CR extends into PQ space. 9 receipts → VTGSD-CR." },
              { n: "2", label: "VeriGate² Dual Gate", color: VG2, receipt: "VG2SD-CR = Ω₂",
                sub: "Structural + semantic math. 7-layer Gate A × 6-layer Gate B. VG2BC-CR handshake. 7 receipts → VG2SD-CR." },
              { n: "3", label: "Sovereign Site Composer", color: VSF, receipt: "VSFSD-CR = Ω₃",
                sub: "Site topology layer. 6 vertical τ_n heads. VSFGF-CR fusion. VSFUL + VSFOC continuity. 9 receipts → VSFSD-CR." },
              { n: "4", label: "Sovereign Composer CO Process", color: SCO, receipt: "SCOSD-CR = Ω₄",
                sub: "Change Order governance. SCOAG-CR Software Agreement gate. Partner stage timeline. 9 receipts → SCOSD-CR." },
              { n: "5", label: "FAM-VGS Bridge (this chain)", color: BRIDGE, receipt: "VGSSD-CR",
                sub: "Outer meta-chain. Consumes Ω₁–Ω₄. Runs Gate A+B re-verification. VGSGF-CR fuses all 8 invention heads. 10 receipts → VGSSD-CR." },
            ].map((row, i) => (
              <motion.div key={i}
                initial={{ opacity: 0, x: i * 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.07 }}
                className="rounded-xl border p-4 flex items-start gap-4"
                style={{ background: CARD, borderColor: `${row.color}25`, paddingLeft: `${16 + i * 16}px` }}>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black shrink-0"
                     style={{ background: `${row.color}20`, border: `1px solid ${row.color}40`, color: row.color }}>
                  L{row.n}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <span className="font-bold text-sm">{row.label}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded"
                          style={{ background: `${row.color}15`, color: row.color }}>{row.receipt}</span>
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">{row.sub}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── 10 Inventions ────────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal}>
          <h2 className="text-xl font-display font-bold mb-6">FAM-VGS — 10 Patent Inventions (GP-#1623–#1632)</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {INVENTIONS.map((inv, i) => (
              <motion.div key={i}
                initial={{ opacity: 0, x: i % 2 === 0 ? -10 : 10 }}
                whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.04 }}
                className="rounded-xl border p-4 flex items-center gap-3"
                style={{ background: CARD, borderColor: `${inv.color}25` }}>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                     style={{ background: `${inv.color}15`, border: `1px solid ${inv.color}30` }}>
                  <CheckCircle2 className="w-4 h-4" style={{ color: inv.color }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-mono text-xs font-bold" style={{ color: inv.color }}>{inv.code}</div>
                  <div className="text-sm font-semibold">{inv.title}</div>
                  <div className="text-[10px] text-slate-600 font-mono">{inv.gp}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <div className="w-1.5 h-1.5 rounded-full" style={{ background: BRIDGE }} />
                  <span className="text-[10px] font-mono" style={{ color: BRIDGE }}>submitted</span>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── Fusion Formula ───────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <motion.div {...reveal} className="rounded-2xl border p-6" style={{ background: `${VG2}06`, borderColor: `${VG2}30` }}>
          <div className="text-xs font-mono uppercase tracking-widest mb-3 flex items-center gap-2" style={{ color: VG2 }}>
            <Activity className="w-3.5 h-3.5" /> VGSGF-CR — Sovereign VeriGate-Composer Fusion Formula
          </div>
          <code className="text-xs font-mono text-slate-300 leading-loose block">
            K_vgs = VGSVB-CR (the bridge "block zero")<br />
            VGSGF-CR = HMAC-SHA256(K_vgs,<br />
            &nbsp;&nbsp;VGSVB-CR ∥ VGSCW-CR ∥ VGSG1-CR ∥ VGSG2-CR<br />
            &nbsp;&nbsp;∥ VGSNC-CR ∥ VGSCX-CR ∥ VGSQI-CR ∥ VGSOR-CR)<br /><br />
            VGSSD-CR = SHA-256(VGSGF-CR ∥ Ω₁ ∥ Ω₂ ∥ Ω₃ ∥ Ω₄)
          </code>
          <p className="text-xs text-slate-500 mt-3">
            This composition formula uses public chain hashes as codewords. They are not
            secret keys or proof of trusted provenance. These demonstration receipts and
            structural/semantic checks do not authorize SpiderClaw execution. VCG Supercharge
            uses a separate, independently provisioned server key and an owner-scoped
            integrity policy at the actual read-only operation boundary.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {INVENTIONS.slice(0, 8).map(inv => (
              <span key={inv.code} className="px-2 py-0.5 rounded text-[9px] font-mono"
                    style={{ background: `${inv.color}12`, color: inv.color, border: `1px solid ${inv.color}25` }}>
                {inv.code}
              </span>
            ))}
            <span className="px-2 py-0.5 rounded text-[9px] font-mono"
                  style={{ background: `${BRIDGE}12`, color: BRIDGE, border: `1px solid ${BRIDGE}25` }}>
              → VGSSD-CR
            </span>
          </div>
        </motion.div>
      </section>

      {/* ── Compose Modal ────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {composeOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.85)" }}
            onClick={e => { if (e.target === e.currentTarget) { setComposeOpen(false); setComposeResult(null); } }}>
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
              className="w-full max-w-lg rounded-2xl border p-6 relative max-h-[90vh] overflow-y-auto"
              style={{ background: CARD, borderColor: `${VG2}50` }}>
              <button onClick={() => { setComposeOpen(false); setComposeResult(null); }}
                      className="absolute top-4 right-4 text-slate-500 hover:text-slate-300">✕</button>

              {composeResult ? (
                <div>
                  <div className="flex items-center gap-3 mb-5">
                    <ShieldCheck className="w-8 h-8" style={{ color: BRIDGE }} />
                    <div>
                      <div className="font-bold">Meta-Chain Composed</div>
                      <div className="text-xs text-slate-500">Gate A: {composeResult.gateA.verdict} · Gate B: {composeResult.gateB.verdict}</div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {Object.entries(composeResult.receipts).map(([k, v]) => (
                      <div key={k} className="rounded-lg border p-2.5" style={{ borderColor: `${BRIDGE}25`, background: `${BRIDGE}04` }}>
                        <div className="text-[10px] font-mono text-slate-500 mb-0.5">{k}</div>
                        <div className="text-[11px] font-mono break-all" style={{ color: BRIDGE }}>{v as string}</div>
                      </div>
                    ))}
                    <div className="rounded-lg border p-2.5" style={{ borderColor: `${VG2}25` }}>
                      <div className="text-[10px] font-mono text-slate-500 mb-0.5">handshake_hash (Gate A×B binding)</div>
                      <div className="text-[11px] font-mono break-all" style={{ color: VG2 }}>{composeResult.handshakeHash}</div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-3 mb-5">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                         style={{ background: `${VG2}20`, border: `1px solid ${VG2}50` }}>
                      <GitMerge className="w-4 h-4" style={{ color: VG2 }} />
                    </div>
                    <div>
                      <h3 className="font-bold">Compose Meta-Chain</h3>
                      <p className="text-xs text-slate-500 font-mono">Supply Ω₁–Ω₄ → receive VGSVB-CR through VGSSD-CR</p>
                    </div>
                  </div>
                  {composeError && (
                    <div className="rounded-lg border px-4 py-3 mb-4 text-sm" style={{ borderColor: "#f43f5e40", background: "#f43f5e10", color: "#f43f5e" }}>
                      {composeError}
                    </div>
                  )}
                  <div className="space-y-3">
                    <label className="block">
                      <span className="text-xs text-slate-400 mb-1 block">Chain ID *</span>
                      <input className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-slate-200 focus:outline-none"
                             style={{ borderColor: BORDER }} placeholder="VGS-META-001"
                             value={form.chainId} onChange={e => setForm(f => ({ ...f, chainId: e.target.value }))} />
                    </label>
                    {[
                      { field: "omega1" as const, label: "Ω₁ — VTGSD-CR hash (VeriGate Trade)", color: VTG },
                      { field: "omega2" as const, label: "Ω₂ — VG2SD-CR hash (VeriGate² Dual Gate)", color: VG2 },
                      { field: "omega3" as const, label: "Ω₃ — VSFSD-CR hash (Site Composer)", color: VSF },
                      { field: "omega4" as const, label: "Ω₄ — SCOSD-CR hash (Sovereign Composer)", color: SCO },
                    ].map(({ field, label, color }) => (
                      <label key={field} className="block">
                        <span className="text-xs mb-1 block" style={{ color }}>{label}</span>
                        <input className="w-full rounded-lg border px-3 py-2 text-sm bg-transparent focus:outline-none font-mono"
                               style={{ borderColor: BORDER, color }}
                               placeholder="sha256 hash (optional — demo mode if empty)"
                               value={form[field]} onChange={e => setForm(f => ({ ...f, [field]: e.target.value }))} />
                      </label>
                    ))}
                    <button onClick={handleCompose} disabled={composing || !form.chainId.trim()}
                      className="w-full py-3 rounded-xl font-bold text-sm transition-all hover:scale-[1.01] disabled:opacity-50"
                      style={{ background: `linear-gradient(135deg, ${VG2}, ${BRIDGE})`, color: "#030810",
                               boxShadow: `0 0 24px ${VG2}30` }}>
                      {composing ? <><RefreshCw className="w-4 h-4 inline mr-2 animate-spin" />Composing…</> : <><GitMerge className="w-4 h-4 inline mr-2" />Compose &amp; Issue Receipts</>}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Gate Test Modal ──────────────────────────────────────────────────── */}
      <AnimatePresence>
        {gateTestOpen && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            style={{ background: "rgba(0,0,0,0.85)" }}
            onClick={e => { if (e.target === e.currentTarget) { setGateTestOpen(false); setGateResult(null); } }}>
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}
              className="w-full max-w-lg rounded-2xl border p-6 relative max-h-[90vh] overflow-y-auto"
              style={{ background: CARD, borderColor: `${VTG}50` }}>
              <button onClick={() => { setGateTestOpen(false); setGateResult(null); }}
                      className="absolute top-4 right-4 text-slate-500 hover:text-slate-300">✕</button>
              <h3 className="font-bold mb-1">Run Gate A + Gate B</h3>
              <p className="text-xs text-slate-500 mb-4">Standalone structural/semantic demonstration only, not SpiderClaw execution authority. Paste a non-sensitive JSON document.</p>
              {gateError && <p role="alert" className="mb-3 rounded-lg border border-red-900 p-3 text-sm text-red-300">{gateError}</p>}
              <textarea className="w-full rounded-lg border px-3 py-2.5 text-sm font-mono bg-transparent text-slate-200 focus:outline-none resize-none"
                        style={{ borderColor: BORDER, minHeight: "120px" }}
                        value={gateDoc} onChange={e => setGateDoc(e.target.value)} />
              {gateResult && (
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {[
                    { gate: "Gate A", res: gateResult.gateA, color: VTG },
                    { gate: "Gate B", res: gateResult.gateB, color: VG2 },
                  ].map(({ gate, res, color }) => (
                    <div key={gate} className="rounded-xl border p-3" style={{ borderColor: `${color}30`, background: `${color}06` }}>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-bold" style={{ color }}>{gate}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded font-bold"
                              style={{ background: res.verdict === "PASS" ? `${BRIDGE}20` : "#f43f5e20",
                                       color: res.verdict === "PASS" ? BRIDGE : "#f43f5e" }}>
                          {res.verdict}
                        </span>
                      </div>
                      {Object.entries(res.layers).map(([k, v]) => (
                        <div key={k} className="flex items-center gap-1.5 text-[10px] font-mono mb-0.5">
                          <span style={{ color: v ? BRIDGE : "#f43f5e" }}>{v ? "✓" : "✗"}</span>
                          <span style={{ color: v ? "#94a3b8" : "#f43f5e" }}>{k}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                  <div className="col-span-2 rounded-lg border p-2.5" style={{ borderColor: `${VG2}25` }}>
                    <div className="text-[10px] font-mono text-slate-500 mb-0.5">handshake_hash</div>
                    <div className="text-[11px] font-mono break-all" style={{ color: VG2 }}>{gateResult.handshakeHash}</div>
                  </div>
                </div>
              )}
              <button onClick={handleGateTest} disabled={gateTesting}
                className="w-full mt-4 py-3 rounded-xl font-bold text-sm transition-all hover:scale-[1.01] disabled:opacity-50"
                style={{ background: `linear-gradient(135deg, ${VTG}, ${VG2})`, color: "#030810" }}>
                {gateTesting ? <><RefreshCw className="w-4 h-4 inline mr-2 animate-spin" />Running Gates…</> : <><Eye className="w-4 h-4 inline mr-2" />Run Gate A + Gate B</>}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Links ────────────────────────────────────────────────────────────── */}
      <section className="border-t py-10" style={{ borderColor: BORDER, background: "#040810" }}>
        <div className="mx-auto max-w-5xl px-4">
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { href: "/verigate-squared", label: "VeriGate² Dual Gate", color: VG2 },
              { href: "/vcg-trade-governance", label: "VeriGate Trade Governance", color: VTG },
              { href: "/sovereign-site-composer", label: "Sovereign Site Composer", color: VSF },
              { href: "/sovereign-composer", label: "Sovereign Composer (CO)", color: SCO },
            ].map(link => (
              <a key={link.href} href={link.href}
                 className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm border transition-all hover:scale-105"
                 style={{ borderColor: `${link.color}50`, color: link.color, background: `${link.color}10` }}>
                <ShieldCheck className="w-4 h-4" /> {link.label}
              </a>
            ))}
          </div>
          <p className="text-center text-[11px] font-mono text-slate-400 mt-6">
            FAM-VGS · GP-#1623–#1632 · Blockchain on blockchain with codewords Ω₁–Ω₄ · Gate A (7L) × Gate B (6L) · All submissions 2026-08-01
          </p>
        </div>
      </section>
    </div>
  );
}
