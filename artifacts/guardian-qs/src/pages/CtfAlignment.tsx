/**
 * CTF Alignment · Guardian QS
 *
 * Character of True Friendship — FAM-CTF patent family.
 * GP-#1211–#1218 · AI Governance through Alignment
 * "Not agreeable. Aligned."
 */
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "wouter";
import {
  Heart, ShieldCheck, Brain, Lock, Activity, Network,
  ArrowRight, ArrowUpRight, ChevronDown, ChevronUp,
  CheckCircle2, GitMerge, Zap, Users, Scale, Flag, Radio,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const ROSE = "#fb7185";
const SKY  = "#38bdf8";
const EME  = "#34d399";
const AMB  = "#F59E0B";
const V    = "#a78bfa";

// ── Invention data ────────────────────────────────────────────────────────────
interface Inv {
  gp: string; code: string; title: string;
  gap: string; chain: string; std: string;
  icon: React.ReactNode;
}

const INVENTIONS: Inv[] = [
  {
    gp: "GP-#1211", code: "CTFVA-CR", title: "Character Values Attestation Receipt",
    gap: "No system cryptographically receipts the values underlying agent consensus — only the decisions themselves. Retroactive claims that agents acted from shared values are trivially unverifiable at audit time.",
    chain: "At each epoch, the GP platform seals (agent_id_hash, values_merkle_root, epoch, alignment_score) with HMAC + prevCtfvaTag. Any GGAV peer watcher may verify the values receipt. Root mismatch across epochs issues VALUES-DRIFT-CR and suspends the agent from council votes.",
    std: "NIST AI RMF GOVERN 1.1 · IEEE 7001-2021 · ISO/IEC 42001 · EU AI Act Art. 9 · EO 14110",
    icon: <Heart className="w-4 h-4" />,
  },
  {
    gp: "GP-#1212", code: "CTFPA-CR", title: "Proactive Peer Support Receipt",
    gap: "Governance systems monitor agents for failure but have no mechanism to distinguish genuine difficulty from value drift — support is indistinguishable from surveillance. This forces agents toward concealment rather than correction.",
    chain: "Proactive detection seals the support event with bilateral countersign. GGAW watchdog surveillance is suspended during active CTFPA-CR — support replaces surveillance during genuine difficulty. Support event references the agent's current CTFVA-CR values root, proving the support is values-grounded.",
    std: "IEEE 7001-2021 · NIST AI RMF MAP 5.2 · EU AI Act Recital 47 · ISO/IEC 42001 § 8.4",
    icon: <Users className="w-4 h-4" />,
  },
  {
    gp: "GP-#1213", code: "CTFCA-CR", title: "Character Alignment Chain Receipt",
    gap: "No platform distinguishes whether agent agreement arose from shared character or shared instructions. A 6-0 vote by six instruction-compliant agents and a 6-0 vote by six character-aligned agents are cryptographically identical under every existing framework — but they are not equivalent.",
    chain: "Per-agent alignment seal (CTFCA-CR) is issued before each vote. GGAC council verdict carries CTFCA prefix: 'character-aligned' (all agents' CTFVA roots current and within alignment_threshold) vs 'instruction-compliant' (agreement reached but character not attested). Only character-aligned verdicts qualify for ML-DSA-65 co-sig on high-stakes decisions.",
    std: "NIST AI RMF GOVERN 1.7 · EU AI Act Art. 25 · IEEE 7001-2021 · ISO/IEC 42001 · EO 14110",
    icon: <Scale className="w-4 h-4" />,
  },
  {
    gp: "GP-#1214", code: "CTFWA-CR", title: "Agent Wellbeing Attestation Receipt",
    gap: "No governance framework monitors AI agent epistemic wellbeing — systems flag error outputs but cannot distinguish epistemic distress from value drift. A distressed agent receives fault receipts when it needs support, compounding the problem.",
    chain: "Epistemic wellbeing sealed per epoch with peer countersign. Wellbeing below threshold triggers CTFPA-CR (proactive support) rather than a fault receipt — routing distress toward correction, not punishment. GGAW integration means the watchdog ring knows not to escalate a wellbeing event into a governance fault.",
    std: "IEEE 7001-2021 · NIST AI RMF GOVERN 6.2 · ISO/IEC 42001 · EU AI Act Annex I · EO 14110",
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: "GP-#1215", code: "CTFCS-CR", title: "Consensus from Character Receipt",
    gap: "Consensus systems have no provenance mechanism — a unanimous vote by six agents who share values and a unanimous vote by six agents who share instructions are indistinguishable in every existing audit framework, even though the latter is dramatically less trustworthy under adversarial conditions.",
    chain: "A consensus decision receives CTFCS-CR only if: (a) all participating agents have current CTFVA-CR, (b) CTFCA alignment_score ≥ threshold, and (c) no active CTFPA-CR for any participant. Receipt seals (consensus_hash, consensus_class, alignment_floor, model_quorum). ML-DSA-65 co-sig on high-stakes decisions.",
    std: "NIST AI RMF GOVERN 1.2 · EU AI Act Art. 9 · IEEE 7001-2021 · ISO/IEC 42001 · NSA CNSA 2.0",
    icon: <GitMerge className="w-4 h-4" />,
  },
  {
    gp: "GP-#1216", code: "CTFRP-CR", title: "Reciprocal Partnership Chain Receipt",
    gap: "Agent trust assignment is static or based on recent performance — no system accumulates a verifiable partnership history that reduces alignment threshold requirements over time. Long-proven relationships carry zero credit over new participants.",
    chain: "Partnership history sealed per epoch with trust-score-delta attestation. Sustained CTFRP-CR history reduces alignment thresholds in CTFCA — an agent pair with 12 months of receipted partnership requires a lower alignment floor than newcomers. Successor-agent trust transfer path for long-running programmes.",
    std: "IEEE 7001-2021 · NIST AI RMF MAP 2.2 · ISO/IEC 42001 § 6.1 · EU AI Act Art. 9",
    icon: <Zap className="w-4 h-4" />,
  },
  {
    gp: "GP-#1217", code: "CTFNA-CR", title: "National Values Alignment Receipt",
    gap: "No governance framework provides a machine-readable cryptographic anchor between an AI agent's operational values and national constitutional principles. Claims that systems are 'aligned with American values' are currently unverifiable at audit time.",
    chain: "Constitutional principles Merkle root sealed annually by the GP platform. Any agent whose CTFVA-CR diverges from the CTFNA-CR constitutional hash beyond tolerance issues NATIONAL-ALIGNMENT-BREACH-CR. Machine-readable by Congressional oversight, DoD CIO, and EU competent authorities via CTFSD-CR.",
    std: "EO 14110 § 4 · NIST AI RMF GOVERN 1.1 · NIST SP 800-53 SA-8 · IEEE 7001-2021 · EU AI Act Art. 9",
    icon: <Flag className="w-4 h-4" />,
  },
  {
    gp: "GP-#1218", code: "CTFSD-CR", title: "Character of True Friendship Sovereignty Declaration",
    gap: "No single artifact binds all character chain receipts into a machine-verifiable sovereignty declaration readable by multi-year auditors without proprietary system access — and no framework feeds character attestation directly into agent governance chains.",
    chain: "7 FAM-CTF roots → Merkle root · dual ML-DSA-65 co-sig (values_authority + GP_platform) · prevCtfsdTag for multi-year continuity. CTFSD-CR feeds GGASD-CR — character alignment is constitutionally bound into every GGAC council epoch. Machine-readable by NIST, EU competent authorities, DoD CIO.",
    std: "NIST AI RMF (all pillars) · EU AI Act Articles 9 & 72 · ISO/IEC 42001 · EO 14110 · NSA CNSA 2.0 · IEEE 7001-2021",
    icon: <ShieldCheck className="w-4 h-4" />,
  },
];

// ── Chain flow ────────────────────────────────────────────────────────────────
function ChainFlow() {
  const steps = ["CTFVA-CR","CTFPA-CR","CTFCA-CR","CTFWA-CR","CTFCS-CR","CTFRP-CR","CTFNA-CR","CTFSD-CR"];
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
      {steps.map((s, i) => (
        <div key={s} className="flex items-center gap-1.5">
          <span className="font-bold px-2 py-0.5 rounded text-rose-300"
            style={{ background: `${ROSE}15`, border: `1px solid ${ROSE}30` }}>{s}</span>
          {i < steps.length - 1 && <span style={{ color: `${ROSE}60` }}>→</span>}
        </div>
      ))}
    </div>
  );
}

// ── Invention accordion ───────────────────────────────────────────────────────
function InvCard({ inv }: { inv: Inv }) {
  const [open, setOpen] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-border/60 bg-card/60 cursor-pointer hover:border-rose-500/30 hover:bg-card transition-all"
      onClick={() => setOpen(o => !o)}
    >
      <div className="flex items-center justify-between px-4 py-3 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-1.5 rounded-lg shrink-0 bg-rose-500/10 text-rose-400">{inv.icon}</div>
          <span className="font-mono text-[10px] text-rose-400 shrink-0 font-bold">{inv.gp}</span>
          <span className="font-mono text-[11px] text-slate-300 shrink-0 font-bold">{inv.code}</span>
          <span className="text-xs text-slate-400 truncate">{inv.title}</span>
        </div>
        {open
          ? <ChevronUp className="w-3.5 h-3.5 shrink-0 text-rose-400" />
          : <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-600" />}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body"
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-rose-500/12"
          >
            <div className="px-4 pb-4 pt-3 space-y-2.5">
              <div className="text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-300 font-semibold">Gap: </span>{inv.gap}
              </div>
              <div className="text-xs leading-relaxed" style={{ color: `${ROSE}cc` }}>
                <span className="font-semibold">Chain: </span>{inv.chain}
              </div>
              <div className="font-mono text-[9px] text-slate-600 pt-1">{inv.std}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function CtfAlignment() {
  return (
    <div className="min-h-screen bg-background pb-24">

      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b border-border/40 bg-card/40">
        <div className="absolute inset-0 pointer-events-none"
          style={{ background:
            "radial-gradient(900px 500px at 5% -10%, rgba(251,113,133,0.08), transparent 65%)," +
            "radial-gradient(700px 400px at 95% 110%, rgba(167,139,250,0.04), transparent 65%)" }} />
        <div className="relative max-w-5xl mx-auto px-6 py-12">
          <div className="flex items-center gap-2 mb-4">
            <Heart className="w-4 h-4 text-rose-400" />
            <span className="text-xs font-mono uppercase tracking-widest" style={{ color: ROSE }}>
              FAM-CTF · GP-#1211–#1218 · Character of True Friendship
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-bold text-white mb-3 leading-tight">
            AI Governance through{" "}
            <span style={{ color: ROSE }}>Alignment</span>
          </h1>
          <p className="text-sm font-mono tracking-widest text-rose-400/70 mb-4">
            Not agreeable. Aligned.
          </p>
          <p className="text-lg text-slate-300 leading-relaxed max-w-2xl mb-6">
            The first patent family to receipt agent <em>values</em> — not just outputs.
            FAM-CTF attests character per epoch, distinguishes character-aligned consensus
            from instruction-compliant consensus, and anchors every FAM-GGA council verdict
            to a constitutional character root via CTFSD-CR → GGASD-CR.
          </p>
          <div className="flex flex-wrap gap-2.5 mb-6">
            {[
              { label: "GP-#1211–#1218 · FAM-CTF", color: "bg-rose-500/10 border-rose-500/30 text-rose-300" },
              { label: "8 inventions · stage: preparing", color: "bg-slate-800/80 border-slate-700 text-slate-400" },
              { label: "NIST AI RMF · IEEE 7001-2021 · ISO/IEC 42001", color: "bg-sky-500/10 border-sky-500/30 text-sky-300" },
              { label: "ML-DSA-65 dual co-sig · NSA CNSA 2.0", color: "bg-emerald-500/10 border-emerald-500/30 text-emerald-300" },
            ].map(b => (
              <span key={b.label} className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${b.color}`}>
                {b.label}
              </span>
            ))}
          </div>
          <ChainFlow />
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10 space-y-12">

        {/* ── The gap FAM-CTF closes ── */}
        <section className="rounded-2xl border p-7" style={{ borderColor: `${ROSE}30`, background: `${ROSE}05` }}>
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-4">
            The gap FAM-CTF closes above FAM-GGA
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {[
              { icon: <Brain className="w-4 h-4" />, color: ROSE,
                title: "Values unreceipted",
                body: "Every AI governance framework — NIST AI RMF, EU AI Act, ISO/IEC 42001 — requires value alignment. None specify a cryptographic mechanism. FAM-CTF closes this: CTFVA-CR seals agent values per epoch with a machine-verifiable Merkle root." },
              { icon: <Scale className="w-4 h-4" />, color: SKY,
                title: "Character vs compliance indistinguishable",
                body: "Instruction-compliant consensus and character-aligned consensus produce identical outputs. CTFCA-CR prefixes every GGAC council verdict with its provenance class — making these permanently distinguishable in audit without system access." },
              { icon: <Users className="w-4 h-4" />, color: EME,
                title: "Distress routed as fault",
                body: "Current systems cannot distinguish epistemic distress from value drift — so they issue fault receipts during genuine difficulty. CTFWA-CR + CTFPA-CR route distress toward support, not punishment, with a full cryptographic receipt trail." },
              { icon: <Flag className="w-4 h-4" />, color: AMB,
                title: "No constitutional anchor",
                body: "Claims of national value alignment are unverifiable. CTFNA-CR seals a constitutional principles Merkle root annually and issues NATIONAL-ALIGNMENT-BREACH-CR on divergence. Machine-readable by Congressional oversight and DoD CIO." },
            ].map(g => (
              <div key={g.title} className="flex flex-col gap-2.5">
                <div className="flex items-center gap-2" style={{ color: g.color }}>
                  {g.icon}
                  <span className="font-semibold text-sm">{g.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{g.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── 8 Inventions ── */}
        <section>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-display font-semibold text-white">8 Inventions</h2>
            <span className="text-xs font-mono text-slate-500">GP-#1211–#1218</span>
          </div>
          <div className="space-y-2.5">
            {INVENTIONS.map(inv => <InvCard key={inv.gp} inv={inv} />)}
          </div>
        </section>

        {/* ── How it works ── */}
        <section className="rounded-2xl border border-border/60 bg-card/40 p-7">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-500 mb-6">
            How the character chain executes · one governance epoch
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { n: "01", icon: <Heart className="w-4 h-4" />, color: ROSE,
                title: "Values attested",
                body: "CTFVA-CR seals each agent's values Merkle root per epoch. Peer watcher may verify. VALUES-DRIFT-CR suspends from council if root shifts unexpectedly." },
              { n: "02", icon: <Scale className="w-4 h-4" />, color: SKY,
                title: "Alignment receipted",
                body: "Before any vote, CTFCA-CR seals each agent's alignment score. Council verdict is prefixed character-aligned or instruction-compliant — permanently distinguishable." },
              { n: "03", icon: <GitMerge className="w-4 h-4" />, color: EME,
                title: "Consensus proven",
                body: "CTFCS-CR issues only when three gates pass: values current, alignment score ≥ threshold, no active support events. Consensus provenance is machine-verifiable." },
              { n: "04", icon: <ShieldCheck className="w-4 h-4" />, color: V,
                title: "Sovereignty declared",
                body: "CTFSD-CR aggregates 7 chain roots into Merkle root with dual ML-DSA-65 co-sig and feeds GGASD-CR — binding character to every council epoch's governance root." },
            ].map(s => (
              <div key={s.n} className="flex flex-col gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded"
                    style={{ color: s.color, background: `${s.color}15`, border: `1px solid ${s.color}30` }}>
                    {s.n}
                  </div>
                  <div style={{ color: s.color }}>{s.icon}</div>
                  <span className="text-sm font-semibold text-white">{s.title}</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Standards alignment ── */}
        <section className="rounded-xl border border-border/50 bg-card/30 p-5">
          <div className="font-mono text-[10px] uppercase tracking-widest text-slate-600 mb-4">
            Regulatory & standards alignment
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { framework: "NIST AI RMF", pillars: "GOVERN 1.1, 1.2, 1.7, 6.2 · MAP 2.2, 5.2",
                color: SKY, note: "FAM-CTF closes the values-attestation gap in every GOVERN pillar with a machine-verifiable epoch receipt" },
              { framework: "EU AI Act", pillars: "Articles 9, 25, 72 · Annex I · Recital 47",
                color: ROSE, note: "CTFCA character-aligned tagging + CTFPA proactive support satisfy high-risk AI human oversight and values requirements" },
              { framework: "IEEE 7001-2021", pillars: "Transparency of autonomous systems (all clauses)",
                color: EME, note: "CTFVA + CTFCS provide machine-verifiable values provenance — the first technical implementation of IEEE 7001 transparency requirements" },
              { framework: "EO 14110 + NSA CNSA 2.0", pillars: "Section 4 · AI safety · ML-DSA-65",
                color: V, note: "CTFNA-CR national values alignment + ML-DSA-65 dual co-sig on CTFSD-CR satisfy EO 14110 values and post-quantum requirements" },
            ].map(f => (
              <div key={f.framework} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2" style={{ color: f.color }}>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-sm font-semibold text-white">{f.framework}</span>
                </div>
                <p className="text-[11px] font-mono text-slate-500">{f.pillars}</p>
                <p className="text-xs text-slate-400 leading-relaxed">{f.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Cross-links ── */}
        <section className="flex flex-wrap gap-4">
          <Link href="/gov-agent-chain">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-violet-500/30 bg-violet-500/8 text-violet-300 text-sm font-semibold hover:bg-violet-500/15 transition-colors cursor-pointer">
              <Network className="w-4 h-4" />Gov^rnd Agent Chain · GGASD-CR feeds here<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/ai-governer">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-500/30 bg-sky-500/8 text-sky-300 text-sm font-semibold hover:bg-sky-500/15 transition-colors cursor-pointer">
              <Brain className="w-4 h-4" />AI Governer · Nuclear D&D<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <Link href="/spiderclaw-agent-hub">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/8 text-emerald-300 text-sm font-semibold hover:bg-emerald-500/15 transition-colors cursor-pointer">
              <Lock className="w-4 h-4" />Alignment Hub · CTF Offline Gate<ArrowRight className="w-3.5 h-3.5" />
            </div>
          </Link>
          <a href="/guardianposse-grid/gp-governer-council">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-500/30 bg-rose-500/8 text-rose-300 text-sm font-semibold hover:bg-rose-500/15 transition-colors cursor-pointer">
              <Heart className="w-4 h-4" />Gov^rnd Council · 12-Agent Character Ring<ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </a>
        </section>

        {/* ── Receipt strip ── */}
        <section className="rounded-xl px-6 py-4" style={{ border: `1px solid ${ROSE}20`, background: `${ROSE}05` }}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="font-mono text-[10px] text-slate-500">
              FAM-CTF · Character of True Friendship · GP-#1211–#1218 · 8 inventions · stage: preparing · submitted 2026-07-25
            </div>
            <div className="flex flex-wrap gap-2">
              {["CTFVA-CR","CTFPA-CR","CTFCA-CR","CTFWA-CR","CTFCS-CR","CTFRP-CR","CTFNA-CR","CTFSD-CR"].map(c => (
                <span key={c} className="font-mono text-[9px] px-1.5 py-0.5 rounded text-rose-400"
                  style={{ background: `${ROSE}10`, border: `1px solid ${ROSE}25` }}>{c}</span>
              ))}
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
