import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  Scale, Shield, ShieldCheck, BookOpen, ArrowRight,
  ChevronDown, ChevronUp, CheckCircle2, AlertTriangle,
  Lock, FileText, Layers, Users,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

// ── Three governance gaps LAGR closes ────────────────────────────────────────

const GAPS = [
  {
    icon: <Users className="w-5 h-5" />,
    color: "text-cyan-400",
    border: "border-cyan-500/20",
    bg: "bg-cyan-500/5",
    title: "Attorney Authorization",
    rule: "ABA Model Rules 5.1 / 5.3",
    gap: "Who authorized this AI for this matter? An API key provisioned by a paralegal is not supervision. The firm has no chain-of-custody record binding a responsible attorney's bar credential to the AI model used in a specific engagement.",
    answer: "LAGR carries the authorizing attorney's bar admission hash — the legal-domain equivalent of a mission authorization credential. One attorney authorizes the AI per engagement; every inference run in that matter references the LAGR. ABA 5.1/5.3 compliance is demonstrated by the presence of the attorney_credential in the chain, not by a post-hoc claim that someone 'reviewed' the output.",
  },
  {
    icon: <Scale className="w-5 h-5" />,
    color: "text-violet-400",
    border: "border-violet-500/20",
    bg: "bg-violet-500/5",
    title: "Practice Area & Jurisdiction Scope",
    rule: "ABA Rule 1.1 — Competence",
    gap: "Grounding is not authorization. A model grounded on a real-estate corpus can still analyze a securities question when asked — the RAG system retrieves the closest-match documents regardless of authorized scope. LCRA proves the citations exist; it cannot detect that the entire analysis was outside the authorized practice area for this engagement.",
    answer: "LAGR carries authorized_practice_areas[] and authorized_jurisdictions[]. At inference time, the AI system's practice area classification is compared against the LAGR's authorized scope. An out-of-scope inference generates PRACTICE_AREA_VIOLATION in the chain. The responsible attorney cannot later claim they were unaware the AI analyzed an out-of-scope matter.",
  },
  {
    icon: <AlertTriangle className="w-5 h-5" />,
    color: "text-amber-400",
    border: "border-amber-500/20",
    bg: "bg-amber-500/5",
    title: "Model Version Continuity",
    rule: "Analogous to AGCR model governance in operational AI",
    gap: "A model provider's silent update mid-engagement changes how the model classifies conflicting authority, scores confidence on circuit splits, and orders citation preferences. The LCRA chain before and after the update is continuous and tamper-evident — but a citation treated as controlling by version V1 may be persuasive under V2. Legal AI has no mechanism to declare that a model version change is a governance event.",
    answer: "LAGR seals the authorized model_id and version_hash at engagement start. When a version change is detected at inference time, LAGR issues MODEL_VERSION_CHANGE — a governance event requiring the responsible attorney to review affected analyses before continued reliance. The review disposition is sealed into the chain. The version change cannot be retroactively characterized as immaterial.",
  },
];

// ── Five-event inference chain ────────────────────────────────────────────────

const CHAIN = [
  {
    step: "Pass 1",
    agent: "Draft Model",
    color: "text-sky-400",
    dot: "bg-sky-400",
    body: "Generates the initial legal thesis and candidate citations from the verified corpus. This is the naive inference — the model's output depends on its training distribution, not self-critique. LAGR monitors: model authorization, practice area scope, confidence score.",
  },
  {
    step: "Pass 2a",
    agent: "Citation Verifier",
    color: "text-cyan-400",
    dot: "bg-cyan-400",
    body: "Confirms each citation exists in the verified corpus and supports the claimed proposition. LCRA (Invention #07) binds each citation to the corpus version at inference time. LAGR monitors: model version consistency (flags MODEL_VERSION_CHANGE if this agent uses a different version from the Draft).",
  },
  {
    step: "Pass 2b",
    agent: "Good-Law Citator",
    color: "text-emerald-400",
    dot: "bg-emerald-400",
    body: "Checks whether each cited authority is current — not overruled, vacated, or limited. LAGR monitors: citator scope (a currency check against unauthorized jurisdictions generates JURISDICTION_OUT_OF_SCOPE on this agent's receipt).",
  },
  {
    step: "Pass 2c",
    agent: "Adversarial Reviewer",
    color: "text-violet-400",
    dot: "bg-violet-400",
    body: "Surfaces opposing arguments and unaddressed exceptions. LAGR monitors: adversarial scope — adversarial analysis frequently surfaces arguments from adjacent practice areas. The LAGR records whether each identified exception is within or outside the authorized scope.",
  },
  {
    step: "Pass 2d",
    agent: "Provenance & Confidence",
    color: "text-amber-400",
    dot: "bg-amber-400",
    body: "Scores the run's overall confidence and determines whether to abstain. This agent's output is the confidence_score checked against the LAGR's confidence_floor. If below floor, ABA_SUPERVISION_REQUIRED is flagged — making the oversight obligation explicit and traceable.",
  },
];

// ── LAGR receipt fields ───────────────────────────────────────────────────────

const FIELDS = [
  { field: "attorney_credential",        category: "Authorization", note: "Responsible attorney's bar admission hash — the ABA 5.1/5.3 authorization record for this AI on this engagement" },
  { field: "authorized_practice_areas[]", category: "Scope",       note: "Practice areas explicitly within scope: real estate / contract / employment / litigation / regulatory" },
  { field: "authorized_jurisdictions[]",  category: "Scope",       note: "Governing jurisdictions: state bars, federal circuits, international frameworks as applicable" },
  { field: "model_id + version_hash",    category: "Reference",    note: "Authorized inference model identity and version — version change at inference time triggers MODEL_VERSION_CHANGE governance event" },
  { field: "confidence_floor",           category: "Threshold",    note: "Below this score, output requires attorney review before reliance — maps to ABA Rule 1.1 Competence standard" },
  { field: "scope_flags[]",             category: "Governance",    note: "PRACTICE_AREA_VIOLATION / JURISDICTION_OUT_OF_SCOPE / MODEL_VERSION_CHANGE / CONFIDENCE_BELOW_FLOOR / ABA_SUPERVISION_REQUIRED" },
  { field: "aba_supervision_record",    category: "Compliance",    note: "Log of attorney review events: reviewer credential, timestamp, disposition (APPROVED / REJECTED / SCOPE_EXPANDED)" },
  { field: "run_receipt_hash",          category: "Reference",     note: "Hash of the Merkle bundle root for this inference run — links LAGR to the output integrity chain (Invention #11)" },
  { field: "lagr_signature",           category: "Integrity",     note: "Signed by the attorney_credential — authorization is on record in the chain, not as a post-hoc attestation" },
];

// ── Regulatory mapping ────────────────────────────────────────────────────────

const REGS = [
  { framework: "ABA Rule 1.1 — Competence", how: "Confidence floor enforcement. Below-threshold inferences generate ABA_SUPERVISION_REQUIRED. The attorney cannot claim competence review occurred without the LAGR record showing it." },
  { framework: "ABA Rules 5.1/5.3 — Supervisory Responsibility", how: "Attorney credential in LAGR is the per-matter, per-model supervisory record. Responsibility is not a general firm policy — it is a chain-committed authorization event." },
  { framework: "EU AI Act Article 6 — High-Risk Classification", how: "Legal AI systems assisting in legal proceedings may qualify as high-risk under Annex III. LAGR's regulatory_refs[] includes EU AI Act classification alongside ABA rules." },
  { framework: "EU AI Act Article 14 — Human Oversight", how: "aba_supervision_record provides the human oversight evidence Article 14 requires: which human reviewed which AI output, when, with what disposition. Per-inference oversight records, not a generic 'human in the loop' policy claim." },
  { framework: "State Bar AI Guidance (CA, NY, FL, and emerging)", how: "authorized_jurisdictions[] includes jurisdiction-specific AI guidance as a secondary regulatory reference alongside core ABA rules." },
];

function GapCard({ g }: { g: typeof GAPS[0] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded-xl border ${g.border} ${g.bg} overflow-hidden`}>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full text-left px-5 py-4 flex items-start gap-3 hover:bg-white/[0.02] transition-colors"
      >
        <div className={`${g.color} shrink-0 mt-0.5`}>{g.icon}</div>
        <div className="flex-1 min-w-0">
          <div className={`text-xs font-mono font-bold ${g.color} uppercase tracking-widest mb-0.5`}>{g.title}</div>
          <div className="text-[10px] font-mono text-white/40">{g.rule}</div>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-white/30 shrink-0 mt-0.5" /> : <ChevronDown className="w-4 h-4 text-white/30 shrink-0 mt-0.5" />}
      </button>
      {open && (
        <div className="px-5 pb-5 pt-1 border-t border-white/5 grid md:grid-cols-2 gap-4">
          <div>
            <div className="text-[9px] font-mono uppercase tracking-widest text-red-400 mb-1.5">Gap today</div>
            <p className="text-[11px] font-mono text-white/50 leading-relaxed">{g.gap}</p>
          </div>
          <div>
            <div className="text-[9px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">LAGR answer</div>
            <p className="text-[11px] font-mono text-white/50 leading-relaxed">{g.answer}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AiGovernance() {
  useEffect(() => {
    document.title = "Legal AI Governance — Verified Legal AI | Guardian Posse";
  }, []);

  return (
    <div className="min-h-screen flex flex-col w-full selection:bg-primary selection:text-primary-foreground">
      <Header />
      <main className="flex-1 w-full">

        {/* ── Hero ────────────────────────────────────────────────────────── */}
        <section className="relative py-20 px-6 overflow-hidden border-b border-border/40">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-500/8 via-transparent to-transparent" />
          <div className="relative max-w-4xl mx-auto">
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground border border-border/60 rounded px-2.5 py-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                Legal AI Governance Receipt · LAGR · GP-#316 · PCM-CCIII
              </span>
              <span className="text-[10px] font-mono text-muted-foreground/50 border border-border/40 rounded px-2.5 py-1">
                FAM-LX · FAM-LP · FAM-LE · preparing
              </span>
            </div>
            <h1 className="text-4xl md:text-5xl font-bold leading-tight mb-4">
              The governance chain
              <br />
              <span className="text-primary">every legal AI needs.</span>
            </h1>
            <p className="text-lg text-white/60 max-w-2xl leading-relaxed mb-8">
              LCRA proves citations are real. The Merkle bundle proves outputs weren't altered.
              Neither governs who authorized the AI, what practice areas are in scope, or what
              happens when the model silently updates mid-engagement. LAGR closes all three.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/demo"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors"
              >
                Try the verification demo
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/certification"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border text-sm font-medium text-muted-foreground hover:text-foreground hover:border-border/80 transition-colors"
              >
                <FileText className="w-4 h-4" />
                Certification package
              </Link>
            </div>
          </div>
        </section>

        {/* ── Three governance gaps ───────────────────────────────────────── */}
        <section className="py-16 px-6 border-b border-border/40">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <p className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-2">Three gaps LCRA + Merkle cannot close</p>
              <h2 className="text-2xl font-bold">What the chain was missing.</h2>
              <p className="text-sm text-white/50 mt-2 max-w-2xl">
                Output integrity and citation provenance are solved. Attorney authorization,
                scope enforcement, and model version governance are not — until LAGR.
              </p>
            </div>
            <div className="space-y-3">
              {GAPS.map((g) => <GapCard key={g.title} g={g} />)}
            </div>
          </div>
        </section>

        {/* ── Five-agent inference chain ──────────────────────────────────── */}
        <section className="py-16 px-6 border-b border-border/40 bg-card/20">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <p className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-2">LAGR governance across the full pipeline</p>
              <h2 className="text-2xl font-bold">Five inference events. One authorization chain.</h2>
              <p className="text-sm text-white/50 mt-2 max-w-2xl">
                Every legal question runs a two-pass pipeline: one Draft agent + four independent verification agents.
                LAGR monitors scope, authorization, and version continuity across all five events simultaneously.
              </p>
            </div>
            <div className="relative">
              {/* Connecting line */}
              <div className="absolute left-[19px] top-6 bottom-6 w-px bg-gradient-to-b from-sky-500/30 via-cyan-500/20 to-amber-500/30 hidden md:block" />
              <div className="space-y-4">
                {CHAIN.map((c) => (
                  <div key={c.agent} className="flex gap-4">
                    <div className="shrink-0 flex flex-col items-center gap-1">
                      <div className={`w-10 h-10 rounded-full ${c.dot}/20 border border-white/10 flex items-center justify-center`}>
                        <div className={`w-2 h-2 rounded-full ${c.dot}`} />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0 pb-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono uppercase tracking-widest ${c.color} font-bold`}>{c.step}</span>
                        <span className="text-sm font-semibold text-white/90">{c.agent}</span>
                      </div>
                      <p className="text-[11px] font-mono text-white/45 leading-relaxed">{c.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── LAGR receipt fields ─────────────────────────────────────────── */}
        <section className="py-16 px-6 border-b border-border/40">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <p className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-2">Receipt structure</p>
              <h2 className="text-2xl font-bold">What LAGR commits to the chain.</h2>
              <p className="text-sm text-white/50 mt-2">
                One receipt per engagement — not per run. The LAGR covers all AI inference within a legal matter.
              </p>
            </div>
            <div className="rounded-xl border border-border/60 overflow-hidden">
              <div className="grid grid-cols-[140px_100px_1fr] text-[9px] font-mono uppercase tracking-widest text-white/30 px-4 py-2 border-b border-border/40 bg-muted/10">
                <span>Field</span>
                <span>Category</span>
                <span>Purpose</span>
              </div>
              {FIELDS.map((f, i) => (
                <div key={f.field} className={`grid grid-cols-[140px_100px_1fr] px-4 py-3 text-[11px] font-mono gap-3 ${i % 2 === 0 ? "" : "bg-white/[0.015]"} border-b border-border/20 last:border-0`}>
                  <span className="text-primary font-semibold break-all">{f.field}</span>
                  <span className="text-white/40">{f.category}</span>
                  <span className="text-white/55 leading-relaxed">{f.note}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Regulatory binding ──────────────────────────────────────────── */}
        <section className="py-16 px-6 border-b border-border/40 bg-card/20">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <p className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-2">Regulatory framework</p>
              <h2 className="text-2xl font-bold">Every obligation mapped to the chain.</h2>
            </div>
            <div className="space-y-3">
              {REGS.map((r) => (
                <div key={r.framework} className="rounded-xl border border-border/50 bg-card/30 px-5 py-4 grid md:grid-cols-[260px_1fr] gap-4">
                  <div>
                    <div className="text-[10px] font-mono font-bold text-primary uppercase tracking-wider leading-tight">{r.framework}</div>
                  </div>
                  <p className="text-[11px] font-mono text-white/50 leading-relaxed">{r.how}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA ────────────────────────────────────────────────────────── */}
        <section className="py-16 px-6">
          <div className="max-w-2xl mx-auto text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 mb-5">
              <ShieldCheck className="w-6 h-6 text-primary" />
            </div>
            <h2 className="text-2xl font-bold mb-3">See LAGR governance in action.</h2>
            <p className="text-sm text-white/50 mb-6 leading-relaxed">
              The live verification demo runs every inference through the full five-agent pipeline.
              Scope enforcement, citation verification, and confidence calibration — all receipted.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Link
                href="/demo"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 transition-colors"
              >
                Open verification demo
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/governer-bridge"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border text-sm font-medium text-white/50 hover:text-white hover:border-border/80 transition-colors"
              >
                <Shield className="w-4 h-4" />
                AI Gov^rnd Bridge →
              </Link>
            </div>
            <p className="text-[10px] font-mono text-white/25 mt-6">
              LAGR · GP-#316 · PCM-CCIII · FAM-LX, FAM-LP, FAM-LE · Guardian Posse IP · preparing for filing
            </p>
          </div>
        </section>

      </main>
      <Footer />
    </div>
  );
}
