/**
 * /verigate-sovereign-bridge
 * FAM-VGS (GP-#1623–#1632) — VeriGate Sovereign Bridge
 *
 * Blockchain-on-blockchain sovereign composer bridge.
 * Gate A (7-layer structural) + Gate B (6-layer semantic),
 * codewords Ω₁–Ω₄, VGSSD-CR handshake-bound receipt chain.
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronRight, Shield, ShieldCheck, Network, Lock,
  ArrowRight, CheckCircle2, Layers, GitBranch, Cpu,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

// ── Gate A — 7-layer structural checks ───────────────────────────────────────
const GATE_A = [
  { n: 1, name: "Schema Integrity",     desc: "Source chain conforms to CRTA envelope schema v2+. Malformed envelopes are rejected before any semantic evaluation." },
  { n: 2, name: "Sequence Monotonicity",desc: "Receipt sequence numbers are strictly increasing across the bridge boundary. Any gap or reversal triggers a VGSSD-CR REJECT." },
  { n: 3, name: "Hash-Chain Continuity",desc: "crta_tag_{n} == SHA-256(payload_n || seq_n || crta_tag_{n-1}). Chain continuity is verified structurally before payload inspection." },
  { n: 4, name: "Timestamp Ordering",   desc: "Receipts are causally ordered. A receipt timestamped before its predecessor is a structural violation — not a clock-skew tolerance." },
  { n: 5, name: "Codeword Namespace",   desc: "All codewords belong to the registered Ω-namespace (Ω₁–Ω₄). Unknown codewords are quarantined pending governance review." },
  { n: 6, name: "Provenance Binding",   desc: "Each receipt carries a provenance_root that matches the originating chain's genesis receipt. Orphaned receipts cannot cross the bridge." },
  { n: 7, name: "VGSSD-CR Handshake",  desc: "The bridge itself issues a VGSSD-CR receipt binding Gate A verdicts to the handshake session. The handshake receipt is the root of the cross-chain evidence." },
];

// ── Gate B — 6-layer semantic checks ─────────────────────────────────────────
const GATE_B = [
  { n: 1, name: "Codeword Semantic Validity",  desc: "Ω₁–Ω₄ payloads are decoded and validated against their registered semantic contracts. A syntactically valid codeword with a semantically invalid payload is a Gate B REJECT." },
  { n: 2, name: "Governance Continuity",       desc: "The source chain's governance context (AI Governer receipt, AECC classification) is carried across the bridge boundary without semantic loss." },
  { n: 3, name: "Cross-Chain Ancestry Proof",  desc: "The destination chain can prove the ancestry of any bridged receipt back to its source genesis — without holding the full source chain." },
  { n: 4, name: "Conflict Resolution",         desc: "When two source chains assert conflicting facts about the same payload, Gate B applies the VGSSD-CR arbitration protocol — the more recent VeriGate-sealed assertion wins." },
  { n: 5, name: "Semantic Completeness",       desc: "The bridged receipt set is semantically complete — all receipts required to reconstruct the governance context on the destination chain are present." },
  { n: 6, name: "Destination Chain Admission", desc: "The destination chain's admission policy (trust level, codeword whitelist, governance tier) is evaluated before the VGSSD-CR handshake is sealed." },
];

// ── Codewords ─────────────────────────────────────────────────────────────────
const CODEWORDS = [
  { sym: "Ω₁", name: "Structural Bond",    color: "text-primary",   desc: "Binds two independent chain structures into a single provenance graph. Gate A Layer 7 issues an Ω₁ bond receipt." },
  { sym: "Ω₂", name: "Semantic Bridge",    color: "text-cyan-400",  desc: "Carries governance context (AI classification, verification parameters) across the bridge without re-evaluation on the destination chain." },
  { sym: "Ω₃", name: "Arbitration Signal", color: "text-amber-400", desc: "Signals a conflict between two source chain assertions. Triggers Gate B Layer 4 arbitration." },
  { sym: "Ω₄", name: "Closure Receipt",    color: "text-violet-400",desc: "Seals the bridge session. No further receipts from this session can cross after Ω₄ is issued. The closure receipt is the audit anchor for the entire bridge event." },
];

export default function VerigateSovereignBridge() {
  const [openGateA, setOpenGateA] = useState<number | null>(null);
  const [openGateB, setOpenGateB] = useState<number | null>(null);
  const [openCw,    setOpenCw]    = useState<number | null>(null);

  return (
    <>
      <PageMeta
        title="VeriGate Sovereign Bridge — GP-#1623–#1632 — Guardian Posse"
        description="FAM-VGS: Blockchain-on-blockchain sovereign composer bridge. Gate A (7-layer structural) + Gate B (6-layer semantic), codewords Ω₁–Ω₄, VGSSD-CR handshake-bound receipt chain."
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-10 space-y-12">

          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground/50">
            <Link href="/verigate-pi-testbed" className="hover:text-primary transition-colors">VeriGate</Link>
            <ChevronRight className="w-3 h-3" />
            <span className="text-foreground/70">Sovereign Bridge</span>
          </div>

          {/* ── MASTHEAD ──────────────────────────────────────────────────────── */}
          <div className="border border-border/60 bg-muted/5 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60">
                Guardian Posse, LLC · Verified AI Systems
              </span>
              <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400/70 border border-emerald-500/30 px-2 py-0.5 inline-block">
                Built · GP-#1623–#1632
              </span>
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-serif font-bold tracking-tight text-foreground leading-tight">
                VeriGate Sovereign Bridge
              </h1>
              <p className="text-sm font-mono text-muted-foreground/60 mt-1 tracking-wide">
                FAM-VGS · Blockchain-on-Blockchain Sovereign Composer Bridge
              </p>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-muted-foreground/60 border-t border-border/30 pt-3">
              <span className="text-emerald-400">■</span><span>Gate A — 7-layer structural</span>
              <span className="text-cyan-400">■</span><span>Gate B — 6-layer semantic</span>
              <span className="text-primary">■</span><span>Codewords Ω₁–Ω₄</span>
              <span className="text-violet-400">■</span><span>VGSSD-CR handshake receipt chain</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-border/30 pt-3 text-[10px] font-mono">
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Document No.</div><div className="text-foreground/80">GP-VGS-001</div></div>
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Family</div><div className="text-foreground/80">FAM-VGS</div></div>
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Patents</div><div className="text-foreground/80">GP-#1623–#1632</div></div>
              <div><div className="text-muted-foreground/40 uppercase tracking-widest mb-0.5">Status</div><div className="text-emerald-400/80">Built</div></div>
            </div>
          </div>

          {/* ── §1 WHAT THE BRIDGE SOLVES ─────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-primary/40 pl-4">
              <span className="text-xs font-mono text-primary/60 mt-0.5 shrink-0">§1</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">The Cross-Chain Governance Problem</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · GP-#1623</p>
              </div>
            </div>
            <div className="text-sm text-muted-foreground/80 leading-relaxed space-y-3 pl-7">
              <p>
                Two independently-operated CRTA chains — a nuclear facility's evidence chain and a
                regulatory agency's audit chain, for example — cannot share a receipt without first
                establishing a trust handshake. Without a bridge, the destination chain must either
                trust the source chain blindly (no verification) or re-derive every receipt from
                scratch (prohibitively expensive for long chains).
              </p>
              <p>
                The VeriGate Sovereign Bridge solves this with a two-gate protocol. <strong className="text-foreground/80">Gate A</strong> verifies
                structural integrity — the source chain is well-formed before any semantic evaluation
                begins. <strong className="text-foreground/80">Gate B</strong> verifies semantic completeness — the governance context
                travels with the receipts. The <strong className="text-primary">VGSSD-CR handshake receipt</strong> seals both
                gates into a single tamper-evident bridge event.
              </p>
            </div>
          </section>

          {/* ── §2 GATE A — STRUCTURAL ────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-emerald-500/40 pl-4">
              <span className="text-xs font-mono text-emerald-400/60 mt-0.5 shrink-0">§2</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">Gate A — Structural Integrity (7 Layers)</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · GP-#1624–#1626</p>
              </div>
            </div>
            <div className="pl-7 space-y-1.5">
              {GATE_A.map(layer => (
                <div key={layer.n} className="rounded border border-border/40 overflow-hidden">
                  <button
                    onClick={() => setOpenGateA(openGateA === layer.n ? null : layer.n)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/10 transition-colors"
                  >
                    <span className="text-[10px] font-mono text-emerald-400/60 w-5 shrink-0">A{layer.n}</span>
                    <span className="text-xs font-mono font-bold text-foreground/80">{layer.name}</span>
                    <ChevronRight className={`w-3 h-3 text-muted-foreground/30 ml-auto transition-transform ${openGateA === layer.n ? "rotate-90" : ""}`} />
                  </button>
                  <AnimatePresence>
                    {openGateA === layer.n && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden"
                      >
                        <p className="px-3 pb-3 text-xs text-muted-foreground/70 leading-relaxed border-t border-border/20 pt-2 ml-8">
                          {layer.desc}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </section>

          {/* ── §3 GATE B — SEMANTIC ──────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-cyan-500/40 pl-4">
              <span className="text-xs font-mono text-cyan-400/60 mt-0.5 shrink-0">§3</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">Gate B — Semantic Completeness (6 Layers)</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · GP-#1627–#1629</p>
              </div>
            </div>
            <div className="pl-7 space-y-1.5">
              {GATE_B.map(layer => (
                <div key={layer.n} className="rounded border border-border/40 overflow-hidden">
                  <button
                    onClick={() => setOpenGateB(openGateB === layer.n ? null : layer.n)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/10 transition-colors"
                  >
                    <span className="text-[10px] font-mono text-cyan-400/60 w-5 shrink-0">B{layer.n}</span>
                    <span className="text-xs font-mono font-bold text-foreground/80">{layer.name}</span>
                    <ChevronRight className={`w-3 h-3 text-muted-foreground/30 ml-auto transition-transform ${openGateB === layer.n ? "rotate-90" : ""}`} />
                  </button>
                  <AnimatePresence>
                    {openGateB === layer.n && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden"
                      >
                        <p className="px-3 pb-3 text-xs text-muted-foreground/70 leading-relaxed border-t border-border/20 pt-2 ml-8">
                          {layer.desc}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          </section>

          {/* ── §4 CODEWORDS Ω₁–Ω₄ ─────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-primary/40 pl-4">
              <span className="text-xs font-mono text-primary/60 mt-0.5 shrink-0">§4</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">Codewords Ω₁–Ω₄</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · GP-#1630–#1631</p>
              </div>
            </div>
            <div className="pl-7 grid sm:grid-cols-2 gap-3">
              {CODEWORDS.map((cw, i) => (
                <button
                  key={i}
                  onClick={() => setOpenCw(openCw === i ? null : i)}
                  className="rounded border border-border/40 p-4 text-left hover:border-border/70 transition-colors"
                >
                  <div className="flex items-center gap-3 mb-2">
                    <span className={`text-2xl font-serif font-bold ${cw.color}`}>{cw.sym}</span>
                    <span className="text-xs font-mono font-bold text-foreground/80 uppercase tracking-widest">{cw.name}</span>
                  </div>
                  <AnimatePresence>
                    {openCw === i && (
                      <motion.p
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="text-xs text-muted-foreground/65 leading-relaxed"
                      >
                        {cw.desc}
                      </motion.p>
                    )}
                  </AnimatePresence>
                  {openCw !== i && <p className="text-xs text-muted-foreground/50 leading-relaxed line-clamp-2">{cw.desc}</p>}
                </button>
              ))}
            </div>
          </section>

          {/* ── §5 VGSSD-CR HANDSHAKE ────────────────────────────────────────── */}
          <section className="space-y-4">
            <div className="flex items-start gap-3 border-l-2 border-violet-400/40 pl-4">
              <span className="text-xs font-mono text-violet-400/60 mt-0.5 shrink-0">§5</span>
              <div>
                <h2 className="font-serif text-lg font-bold text-foreground">VGSSD-CR Handshake Receipt Chain</h2>
                <p className="text-[11px] font-mono text-muted-foreground/50 uppercase tracking-widest mt-0.5">Built · GP-#1632</p>
              </div>
            </div>
            <div className="pl-7 text-sm text-muted-foreground/80 leading-relaxed space-y-3">
              <p>
                The VGSSD-CR receipt is the single artifact that proves a valid bridge event occurred.
                It binds: the Gate A verdict set, the Gate B verdict set, the codeword namespace in use,
                the session timestamp, and the SHA-256 of the full receipt payload from the source chain.
                An auditor who holds the VGSSD-CR receipt and the public codeword registry can verify
                the bridge event offline without holding either source or destination chain in full.
              </p>
              <div className="rounded border border-violet-400/20 bg-violet-500/5 p-4 font-mono text-[11px] space-y-1.5">
                <div className="text-violet-400/80 font-bold uppercase tracking-widest text-[10px] mb-2">VGSSD-CR receipt fields</div>
                {[
                  ["vgssd_id",         "Unique per bridge session"],
                  ["gate_a_verdict",   "PASS | FAIL per layer (A1–A7)"],
                  ["gate_b_verdict",   "PASS | FAIL per layer (B1–B6)"],
                  ["codeword_set",     "Ω-namespace used in this session"],
                  ["source_chain_root","SHA-256 of the source chain's most recent crta_tag"],
                  ["bridge_timestamp", "ISO 8601 UTC — session start to Ω₄ closure"],
                  ["vgssd_crta_tag",   "SHA-256(gate_a || gate_b || codewords || source_root || ts)"],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-3">
                    <span className="text-foreground/60 w-44 shrink-0">{k}</span>
                    <span className="text-muted-foreground/55">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ── ATTESTATION ───────────────────────────────────────────────────── */}
          <div className="border border-border/50 bg-muted/5 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-muted-foreground/40" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">Attestation — GP-VGS-001</span>
            </div>
            <p className="text-xs font-mono text-muted-foreground/60 leading-relaxed">
              FAM-VGS (GP-#1623–#1632) is <span className="text-emerald-400">built and running</span>. The gate logic and
              codeword protocol are patent-filed (submitted 2026-07-07). The VGSSD-CR receipt structure
              is stable. Fielded cross-chain deployments may or may not require updates as operational
              data arrives. No external blockchain platform, token, or smart contract is required.
            </p>
            <div className="border-t border-border/30 pt-3 flex flex-wrap items-center justify-between gap-3 text-[10px] font-mono text-muted-foreground/40">
              <span>Guardian Posse, LLC · GP-VGS-001 · 2026</span>
              <div className="flex items-center gap-3">
                <Link href="/sovereign-platform-network" className="hover:text-primary transition-colors flex items-center gap-1">
                  <ChevronRight className="w-3 h-3" />Sovereign Platform Network →
                </Link>
                <Link href="/governed-evidence-chain" className="hover:text-primary transition-colors flex items-center gap-1">
                  <ChevronRight className="w-3 h-3" />Governed Evidence Chain →
                </Link>
              </div>
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
