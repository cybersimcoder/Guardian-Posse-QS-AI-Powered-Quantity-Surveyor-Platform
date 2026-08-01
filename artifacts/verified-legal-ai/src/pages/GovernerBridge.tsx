import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  Shield, ShieldCheck, Database, Eye, Lock, AlertTriangle,
  ArrowRight, ChevronDown, ChevronUp, FileText, Scale,
  CheckCircle2, BookOpen, Layers, Video,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { AiGovernerShield } from "@/components/AiGovernerShield";

// ── Three training governance gaps ────────────────────────────────────────────

const TRAINING_GAPS = [
  {
    icon: <Database className="w-5 h-5" />,
    color: "text-violet-400",
    border: "border-violet-500/20",
    bg: "bg-violet-500/5",
    badge: "TPRV-CR",
    title: "Training Provenance",
    gap: "A legal AI fine-tuned on a firm's document corpus ingests real client matter documents, privileged communications, and sensitive case strategy. No receipt records which corpus was used, at which revision, or under which data governance authorization. When a model produces output that appears to reflect prior client matters, there is no chain of evidence to determine whether the training set included those documents.",
    answer: "TPRV-CR (Training Provenance Receipt) seals the exact state of the training corpus at the moment training begins: corpus_hash (Merkle root of all training documents), data_split_hashes, model_architecture_hash, hyperparameter_set, and the authorizing_attorney_credential who approved this corpus for training use. Every downstream inference model references the TPRV-CR. If a document appears in a model's output matching a known client matter, the TPRV-CR either contains that document's hash or excludes it.",
  },
  {
    icon: <Eye className="w-5 h-5" />,
    color: "text-purple-400",
    border: "border-purple-500/20",
    bg: "bg-purple-500/5",
    badge: "TMEM-CR",
    title: "Memorization Detection",
    gap: "Large language models are known to memorize and reproduce training data verbatim when prompted appropriately. A legal AI fine-tuned on real client documents has, in the absence of memorization detection, no guarantee that its outputs do not reproduce privileged content from other clients' matters. The output could be fluent, legally coherent, and entirely derived from a different client's privileged strategy document — with no signal visible to the reviewing attorney.",
    answer: "TMEM-CR (Training Memorization Detection Receipt) is generated at each evaluation epoch during training. It seals three memorization probes: (1) canary token injection — unique strings embedded in training data checked for verbatim reproduction; (2) extraction attack surface metric — fraction of training tokens reproducible under optimal prompting; (3) verbatim reproduction threshold — maximum N-gram overlap between any inference output and any training document. TMEM-CR sets memorization_risk_level (LOW / MEDIUM / HIGH / UNACCEPTABLE). UNACCEPTABLE triggers TRAINING_HALTED and blocks inference authorization pending attorney review.",
  },
  {
    icon: <Lock className="w-5 h-5" />,
    color: "text-emerald-400",
    border: "border-emerald-500/20",
    bg: "bg-emerald-500/5",
    badge: "DLKP-CR",
    title: "Output Data Leakage Shield",
    gap: "Every legal AI inference output is potentially a data leakage vector. Three categories are distinct but equally dangerous: PII leakage (a client name, SSN, or identifying detail from a different matter), cross-matter contamination (strategy or arguments from Matter A appearing in Matter B's output), and memorized verbatim reproduction (a passage from a confidential training document reproduced in the current output). None of these are detectable by LCRA, the Merkle bundle, or LAGR scope enforcement — they require an output-side gate that runs after generation but before attorney delivery.",
    answer: "DLKP-CR (Data Leakage Protection Receipt) is generated for every inference output before delivery. It seals three output scans: (1) PII gate — entity recognition against the matter's known PII registry; matches generate PII_LEAKAGE_CANDIDATE; (2) cross-matter contamination — semantic similarity against a redacted digest of all active matters; above threshold generates CROSS_MATTER_CANDIDATE; (3) verbatim reproduction — N-gram overlap against the TPRV-CR training corpus; above 0.5% generates MEMORIZED_CONTENT_CANDIDATE. DLKP-CR seals the disposition (CLEARED / FLAGGED / BLOCKED) into the inference chain alongside LCRA and LAGR.",
  },
];

// ── Five-layer chain architecture ─────────────────────────────────────────────

const CHAIN_LAYERS = [
  {
    layer: "TPRV-CR — Training Provenance",
    role: "Seals the training corpus, architecture, hyperparameters, and attorney authorization at training time. The root of the legal AI governance chain — every downstream receipt traces back to this origin.",
    color: "text-violet-400",
    dot: "bg-violet-400",
  },
  {
    layer: "TMEM-CR — Memorization Detection",
    role: "Epoch-by-epoch memorization probe chain during training. If UNACCEPTABLE, TRAINING_HALTED and inference authorization is blocked until attorney review. References TPRV-CR.",
    color: "text-purple-400",
    dot: "bg-purple-400",
  },
  {
    layer: "LAGR — Legal AI Governance Receipt (GP-#316)",
    role: "Per-engagement attorney authorization: who authorized the model for this matter, practice area and jurisdiction scope, ABA 5.1/5.3 supervision records. References TPRV-CR for training provenance of the authorized model.",
    color: "text-sky-400",
    dot: "bg-sky-400",
  },
  {
    layer: "LCRA + Merkle Bundle (Invention #07 + #11)",
    role: "Per-run output chain integrity: citations bound to corpus version at inference time, six-leaf Merkle bundle seals the run output. The ground truth of what the model said and why.",
    color: "text-cyan-400",
    dot: "bg-cyan-400",
  },
  {
    layer: "DLKP-CR — Data Leakage Shield",
    role: "Per-output PII scan, cross-matter contamination check, verbatim reproduction check. CLEARED, FLAGGED, or BLOCKED before attorney delivery. References LAGR + TPRV-CR + Merkle bundle root. The final seal in the chain.",
    color: "text-emerald-400",
    dot: "bg-emerald-400",
  },
];

// ── Regulatory binding ────────────────────────────────────────────────────────

const REGS = [
  {
    framework: "ABA Rule 1.6 — Confidentiality",
    color: "text-cyan-400",
    how: "DLKP-CR PII scan and cross-matter contamination check are the machine-verifiable records that the firm took 'reasonable measures' (Rule 1.6(c)) to prevent inadvertent disclosure through AI inference. Not a policy statement — a per-output receipt in the chain.",
  },
  {
    framework: "ABA Rule 1.7 — Conflict of Interest",
    color: "text-violet-400",
    how: "Cross-matter contamination score in DLKP-CR is the Rule 1.7 evidence record. A CROSS_MATTER_CANDIDATE flag triggers conflict review before output delivery. The conflict check is sealed into the inference chain, not a separate administrative step.",
  },
  {
    framework: "EU AI Act Article 10 — Training Data",
    color: "text-amber-400",
    how: "TPRV-CR is the Article 10 training data documentation required for high-risk AI systems. Data governance authorization, corpus hash, and data split hashes satisfy Article 10(3) data quality and relevance requirements.",
  },
  {
    framework: "EU AI Act Article 12 — Record-Keeping",
    color: "text-emerald-400",
    how: "TMEM-CR memorization probe chain and DLKP-CR output shield receipts are the Article 12 automatic logging required for high-risk AI systems. Tamper-evident chains — not log files, which can be altered.",
  },
  {
    framework: "NIST AI RMF MANAGE 2.2 — Data Provenance",
    color: "text-primary",
    how: "TPRV-CR corpus hash and authorizing_credential satisfy MANAGE 2.2 data provenance requirements. The provenance is cryptographically committed at training time — not reconstructed post-deployment.",
  },
  {
    framework: "NIST AI RMF MEASURE 2.6 — Risk Monitoring",
    color: "text-primary",
    how: "TMEM-CR epoch-by-epoch memorization risk levels satisfy MEASURE 2.6 ongoing risk monitoring requirements. The trend in memorization_risk_level across epochs is the AI risk monitoring record.",
  },
];

// ── Compliance use cases ──────────────────────────────────────────────────────

const COMPLIANCE_CASES = [
  {
    icon: <CheckCircle2 className="w-4 h-4" />,
    color: "text-cyan-400",
    border: "border-cyan-500/20",
    title: "SOC II Type II — Continuous Monitoring Evidence",
    body: "SOC II Availability and Change Management criteria require evidence that controls ran continuously over the audit period, not just at snapshot time. FAM-CM CHG-CR (GP-#227) / CAB-CR (GP-#228) and FAM-IR INC-CR (GP-#230) provide pre-deployment authorization receipts and incident lifecycle chains that prove the period was monitored — not reconstructed the week before the auditor arrives.",
  },
  {
    icon: <Scale className="w-4 h-4" />,
    color: "text-violet-400",
    border: "border-violet-500/20",
    title: "JAG / UCMJ — Article 32 Digital Evidence",
    body: "Defense counsel's first motion in any Article 32 hearing involving digital evidence: prove this exhibit has not been altered since collection. VeriGate CRTA chain (GP-#02/#28) answers that motion mathematically — the cryptographic anchor was issued at the moment of collection. Any subsequent alteration breaks every frame tag. The receipt is the answer, not an administrator's affidavit.",
  },
  {
    icon: <FileText className="w-4 h-4" />,
    color: "text-amber-400",
    border: "border-amber-500/20",
    title: "Civil Practice — eDiscovery & Legal Hold",
    body: "FRCP Rule 34 requires production of ESI in the form it is ordinarily maintained. FAM-IT IAM-CR (GP-#235) provides tamper-evident access records: who accessed what, when, under which authorization — bound at access time, not reconstructed from mutable logs. Legal hold compliance is a chain event, not a flag in a document management system.",
  },
];

function GapCard({ g }: { g: typeof TRAINING_GAPS[0] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded-xl border ${g.border} ${g.bg} overflow-hidden`}>
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full text-left px-5 py-4 flex items-start gap-3 hover:bg-white/[0.02] transition-colors"
      >
        <div className={`${g.color} shrink-0 mt-0.5`}>{g.icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className={`text-[9px] font-mono font-bold ${g.color} border ${g.border} rounded px-1.5 py-0.5`}>{g.badge}</span>
            <span className="text-sm font-semibold text-white/90">{g.title}</span>
          </div>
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
            <div className="text-[9px] font-mono uppercase tracking-widest text-emerald-400 mb-1.5">GP answer</div>
            <p className="text-[11px] font-mono text-white/50 leading-relaxed">{g.answer}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GovernerBridge() {
  useEffect(() => {
    document.title = "AI Gov^rnd Bridge — Verified Legal AI | Guardian Posse";
  }, []);

  return (
    <div className="min-h-screen flex flex-col w-full selection:bg-primary selection:text-primary-foreground">
      <Header />
      <main className="flex-1 w-full">

        {/* ── Hero ────────────────────────────────────────────────────────── */}
        <section className="relative py-20 px-6 overflow-hidden border-b border-border/40">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-500/8 via-transparent to-transparent" />
          <div className="relative max-w-4xl mx-auto">
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground border border-border/60 rounded px-2.5 py-1">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-400 animate-pulse" />
                AI Gov^rnd Bridge · TPRV-CR · TMEM-CR · DLKP-CR · preparing
              </span>
            </div>
            <h1 className="text-4xl md:text-5xl font-bold leading-tight mb-4">
              Governance from training
              <br />
              <span className="text-violet-400">to attorney delivery.</span>
            </h1>
            <p className="text-lg text-white/60 max-w-2xl leading-relaxed mb-8">
              Output chain integrity and citation provenance are solved. What happens before
              the model generates output — training corpus authorization, memorization risk,
              and data leakage at inference time — is not. The AI Gov^rnd Bridge closes the gap
              with three new receipt families that extend the chain back to training time.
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
                href="/ai-governance"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border text-sm font-medium text-white/50 hover:text-white hover:border-border/80 transition-colors"
              >
                <Scale className="w-4 h-4" />
                LAGR governance →
              </Link>
            </div>
          </div>
        </section>

        {/* ── AI Governer Shield live widget ──────────────────────────────── */}
        <section className="py-12 px-6 border-b border-border/40 bg-card/10">
          <div className="max-w-4xl mx-auto">
            <div className="mb-6">
              <p className="text-[10px] font-mono uppercase tracking-widest text-violet-400/80 mb-2">Live interactive demo</p>
              <h2 className="text-2xl font-bold">The AI Gov^rnd Shield.</h2>
              <p className="text-sm text-white/50 mt-2 max-w-2xl">
                Run a simulated DLKP-CR output scan in your browser — WebCrypto HMAC-SHA-256,
                no server required. See the difference between a cleared output and a flagged
                risk scenario with PII detection, cross-matter contamination, and verbatim overlap.
              </p>
            </div>
            <AiGovernerShield />
          </div>
        </section>

        {/* ── Three training governance gaps ──────────────────────────────── */}
        <section className="py-16 px-6 border-b border-border/40">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <p className="text-[10px] font-mono uppercase tracking-widest text-violet-400/80 mb-2">Three gaps the output chain cannot close</p>
              <h2 className="text-2xl font-bold">What happens before generation.</h2>
              <p className="text-sm text-white/50 mt-2 max-w-2xl">
                LCRA + Merkle + LAGR govern what the model says and who authorized it.
                TPRV-CR, TMEM-CR, and DLKP-CR govern what the model was trained on,
                what it memorized, and whether its outputs carry leaked content.
              </p>
            </div>
            <div className="space-y-3">
              {TRAINING_GAPS.map((g) => <GapCard key={g.badge} g={g} />)}
            </div>
          </div>
        </section>

        {/* ── Five-layer chain ─────────────────────────────────────────────── */}
        <section className="py-16 px-6 border-b border-border/40 bg-card/20">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <p className="text-[10px] font-mono uppercase tracking-widest text-violet-400/80 mb-2">Complete chain architecture</p>
              <h2 className="text-2xl font-bold">Five layers. One unbroken chain.</h2>
              <p className="text-sm text-white/50 mt-2 max-w-2xl">
                From training corpus authorization through attorney delivery — every governance event
                in the legal AI lifecycle is a receipt in the chain, not a policy claim.
              </p>
            </div>
            <div className="relative">
              <div className="absolute left-[19px] top-6 bottom-6 w-px bg-gradient-to-b from-violet-500/30 via-cyan-500/20 to-emerald-500/30 hidden md:block" />
              <div className="space-y-4">
                {CHAIN_LAYERS.map((c, i) => (
                  <div key={c.layer} className="flex gap-4">
                    <div className="shrink-0 flex flex-col items-center">
                      <div className={`w-10 h-10 rounded-full ${c.dot}/20 border border-white/10 flex items-center justify-center`}>
                        <span className={`text-[10px] font-mono font-bold ${c.color}`}>{i + 1}</span>
                      </div>
                    </div>
                    <div className="flex-1 min-w-0 pb-4">
                      <div className={`text-xs font-mono font-bold ${c.color} uppercase tracking-widest mb-1`}>{c.layer}</div>
                      <p className="text-[11px] font-mono text-white/45 leading-relaxed">{c.role}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Regulatory binding ──────────────────────────────────────────── */}
        <section className="py-16 px-6 border-b border-border/40">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <p className="text-[10px] font-mono uppercase tracking-widest text-violet-400/80 mb-2">Regulatory framework</p>
              <h2 className="text-2xl font-bold">Every receipt mapped to an obligation.</h2>
            </div>
            <div className="grid md:grid-cols-2 gap-3">
              {REGS.map((r) => (
                <div key={r.framework} className="rounded-xl border border-border/50 bg-card/30 px-5 py-4">
                  <div className={`text-[10px] font-mono font-bold ${r.color} uppercase tracking-wider mb-2`}>{r.framework}</div>
                  <p className="text-[11px] font-mono text-white/50 leading-relaxed">{r.how}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Compliance use cases ─────────────────────────────────────────── */}
        <section className="py-16 px-6 border-b border-border/40 bg-card/20">
          <div className="max-w-4xl mx-auto">
            <div className="mb-8">
              <p className="text-[10px] font-mono uppercase tracking-widest text-primary/80 mb-2">Compliance use cases</p>
              <h2 className="text-2xl font-bold">The receipt chain in the real world.</h2>
              <p className="text-sm text-white/50 mt-2 max-w-2xl">
                VeriGate evidence receipts apply across legal and compliance domains —
                from SOC II audits to military justice proceedings to civil eDiscovery.
              </p>
            </div>
            <div className="space-y-4">
              {COMPLIANCE_CASES.map((c) => (
                <div key={c.title} className={`rounded-xl border ${c.border} bg-card/30 px-5 py-4`}>
                  <div className="flex items-center gap-2 mb-2">
                    <div className={c.color}>{c.icon}</div>
                    <span className={`text-xs font-mono font-bold ${c.color} uppercase tracking-wider`}>{c.title}</span>
                  </div>
                  <p className="text-[11px] font-mono text-white/50 leading-relaxed">{c.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA ────────────────────────────────────────────────────────── */}
        <section className="py-16 px-6">
          <div className="max-w-2xl mx-auto text-center">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-violet-500/10 border border-violet-500/20 mb-5">
              <Shield className="w-6 h-6 text-violet-400" />
            </div>
            <h2 className="text-2xl font-bold mb-3">The full governance chain. Training to delivery.</h2>
            <p className="text-sm text-white/50 mb-6 leading-relaxed">
              Run the live verification demo to see how the output integrity layer works today.
              The training governance bridge — TPRV-CR, TMEM-CR, DLKP-CR — is preparing for filing.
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
                href="/certification"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border text-sm font-medium text-white/50 hover:text-white hover:border-border/80 transition-colors"
              >
                <FileText className="w-4 h-4" />
                Certification package
              </Link>
            </div>
            <p className="text-[10px] font-mono text-white/25 mt-6">
              TPRV-CR · TMEM-CR · DLKP-CR · LAGR GP-#316 · FAM-LX, FAM-LP, FAM-LE · Guardian Posse IP · preparing for filing
            </p>
          </div>
        </section>

      {/* ── GP Innovation Suite cross-links ──────────────────────────────── */}
      <section className="py-12 px-6 border-t border-white/8">
        <div className="max-w-4xl mx-auto">
          <p className="text-[10px] font-mono uppercase tracking-widest text-white/30 mb-5 text-center">
            Related GP innovations · guardian-qs
          </p>
          <div className="grid sm:grid-cols-3 gap-4">
            {[
              {
                href: "/guardian-qs/verigate-sovereign-bridge",
                badge: "VGSSD-CR",
                label: "VeriGate Sovereign Bridge",
                desc: "Gate A (7-layer) + Gate B (6-layer) run on sovereign site output — same verification math as legal governance.",
                color: "#22c55e",
              },
              {
                href: "/guardian-qs/secure-law-infrastructure",
                badge: "SLNB-CR → SLISD-CR",
                label: "Secure Law Infrastructure",
                desc: "FAM-SLI: Nucleus + PCM^RTOS on the full legal data path — 8 inventions, GP-#1280–#1287.",
                color: "#8b5cf6",
              },
              {
                href: "/guardian-qs/",
                badge: "GP-#1–#1642",
                label: "Guardian QS — Full Innovation Suite",
                desc: "160+ GP receipt chains across legal, medical, nuclear, grid, and federal compliance.",
                color: "#f59e0b",
              },
            ].map((link) => (
              <a
                key={link.badge}
                href={link.href}
                className="flex flex-col gap-2 p-4 rounded-xl border hover:opacity-90 transition-all group"
                style={{ borderColor: `${link.color}20`, background: `${link.color}05` }}
              >
                <span className="text-[10px] font-mono" style={{ color: link.color }}>{link.badge}</span>
                <p className="text-sm font-semibold text-white/80 group-hover:text-white transition-colors">{link.label}</p>
                <p className="text-[11px] text-white/35 leading-relaxed flex-1">{link.desc}</p>
                <span className="text-[10px] font-mono" style={{ color: `${link.color}60` }}>→ View innovation</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      </main>
      <Footer />
    </div>
  );
}
