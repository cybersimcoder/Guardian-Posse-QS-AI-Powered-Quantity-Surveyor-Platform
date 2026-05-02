/**
 * NIST AI Risk Management Framework (AI RMF) Governance Scorer
 *
 * Regulatory basis:
 *   NIST AI RMF 1.0 (Jan 2023)   — Govern, Map, Measure, Manage functions; 72 subcategories
 *   NIST AI RMF Playbook 1.0     — AI RMF actions and suggested practices
 *   ISO/IEC 42001:2023           — AI Management System standard (AIMS)
 *   EO 14110 (Oct 2023)          — Safe, Secure, and Trustworthy AI; agency AI governance mandates
 *   NIST SP 800-218A (2024)      — Secure Software Development Framework for AI/ML systems
 *   EU AI Act (2024)             — Risk-based AI classification: Prohibited / High-Risk / Limited / Minimal
 *   OMB Memo M-24-10 (Mar 2024) — Advancing Governance, Innovation, and Risk Management for Agency AI
 *
 * Scoring math:
 *   Each subcategory: 0 = Not Implemented, 1 = Partial, 2 = Implemented
 *   Function score (%) = Σ(scores) / (2 × n_categories) × 100
 *   AI Risk Tier: score-weighted + high-risk flag override from EU AI Act risk class
 *   Overall AI Governance Score = weighted avg across 4 functions
 *   Residual risk = (4 − maturity_tier) × consequence_multiplier
 */
import { useState, useMemo } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { Cpu, ChevronDown, Copy, AlertTriangle, CheckCircle2, Info, Shield } from "lucide-react";

const BASE = import.meta.env.BASE_URL as string;

// ── NIST AI RMF Core Functions & Key Subcategories ───────────────────────────
const AI_FUNCTIONS = [
  {
    id: "GOVERN", name: "GOVERN", color: "text-purple-400", bg: "bg-purple-400/10 border-purple-400/30",
    desc: "Establishes organizational policies, processes, and accountability for AI risk management. Prerequisite for all other functions.",
    weight: 1.5,
    cats: [
      { id: "GV-1.1", name: "AI Risk Policy",           desc: "Documented AI risk management policy established, approved by leadership, communicated org-wide." },
      { id: "GV-1.2", name: "AI Risk Roles & Accountability", desc: "Roles and responsibilities for AI risk defined; accountability clear from technical to executive." },
      { id: "GV-1.3", name: "Organizational AI Culture", desc: "AI risk awareness training; culture of responsible AI embedded in workflows." },
      { id: "GV-2.1", name: "AI Risk Tolerance",        desc: "Risk tolerance thresholds for AI applications documented; prioritization criteria established." },
      { id: "GV-2.2", name: "AI Incident Tracking",     desc: "AI incidents, near-misses, and anomalies tracked and reviewed; lessons fed back into governance." },
      { id: "GV-4.1", name: "AI Supply Chain Risk",     desc: "Third-party AI components, models, and data sources assessed for cybersecurity and bias risk (maps to CSF GV.SC)." },
      { id: "GV-6.1", name: "AI Regulatory Compliance", desc: "Applicable regulations inventoried (EO 14110, EU AI Act, sector-specific); compliance monitored." },
    ],
  },
  {
    id: "MAP", name: "MAP", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/30",
    desc: "Frames the AI context, purpose, and risk — establishing who the AI affects and what can go wrong.",
    weight: 1.2,
    cats: [
      { id: "MP-1.1", name: "AI System Context",        desc: "AI system purpose, intended users, operating environment, and use cases documented." },
      { id: "MP-1.5", name: "Interdependency Mapping",  desc: "Dependencies between AI system and other systems (cybersecurity, safety, OT) documented." },
      { id: "MP-2.2", name: "Trustworthiness Characteristics", desc: "AI trustworthiness properties assessed: fairness, reliability, explainability, privacy, security, resilience." },
      { id: "MP-3.5", name: "Harmful Bias & Discrimination", desc: "Potential for biased outputs assessed; vulnerable group impacts identified; testing performed." },
      { id: "MP-4.1", name: "Risk Categorization",      desc: "AI system classified by EU AI Act risk category (Prohibited/High/Limited/Minimal) or equivalent." },
      { id: "MP-5.1", name: "Likelihood & Impact",      desc: "Likelihood and impact of AI risks estimated; quantitative where feasible." },
    ],
  },
  {
    id: "MEASURE", name: "MEASURE", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/30",
    desc: "Analyzes and assesses AI risks quantitatively — performance metrics, bias detection, security testing, human oversight.",
    weight: 1.2,
    cats: [
      { id: "MS-1.1", name: "AI Performance Metrics",   desc: "Accuracy, precision, recall, F1, AUC, etc. defined and tracked; performance baselines established." },
      { id: "MS-2.1", name: "Testing & Red-Teaming",    desc: "AI system tested under adversarial and edge-case conditions; red-team exercises conducted." },
      { id: "MS-2.5", name: "Data Bias & Quality",      desc: "Training and inference data quality assessed; bias detection tools applied; data provenance tracked." },
      { id: "MS-2.6", name: "AI Security Testing",      desc: "Adversarial attacks (prompt injection, model evasion, data poisoning) tested per NIST SP 800-218A." },
      { id: "MS-3.2", name: "Explainability / Interpretability", desc: "AI decisions explainable to relevant users; SHAP, LIME, or equivalent applied where required." },
      { id: "MS-4.1", name: "Human-AI Interaction Monitoring", desc: "Human-AI teaming performance monitored; over-reliance and automation bias detected." },
      { id: "MS-4.2", name: "Incident Metrics Tracked", desc: "AI-related incidents tracked with quantitative metrics; MTTD and MTTR for AI failures measured." },
    ],
  },
  {
    id: "MANAGE", name: "MANAGE", color: "text-green-400", bg: "bg-green-400/10 border-green-400/30",
    desc: "Prioritizes and addresses AI risks — response plans, deployment controls, decommissioning, and continuous improvement.",
    weight: 1.1,
    cats: [
      { id: "MG-1.1", name: "Risk Treatment Decisions",  desc: "AI risks accepted, mitigated, transferred, or avoided with documented rationale." },
      { id: "MG-2.2", name: "AI Incident Response Plan", desc: "AI-specific incident response plan documented; escalation path includes executive and regulatory notification." },
      { id: "MG-2.4", name: "AI Decommissioning Controls", desc: "Decommissioning procedures for AI systems exist; model retirement tracked; data disposition documented." },
      { id: "MG-3.1", name: "Feedback Integration",     desc: "Performance feedback, user reports, and monitoring data fed back into AI risk management cycle." },
      { id: "MG-3.2", name: "Continuous Monitoring",    desc: "AI system behavior monitored post-deployment; drift detection; automated alerting on degradation." },
      { id: "MG-4.1", name: "Third-Party AI Oversight",  desc: "Vendor AI systems under equivalent governance; contractual AI risk requirements enforced." },
    ],
  },
];

const EU_AI_RISK_CLASSES = [
  { id: "prohibited",  label: "Prohibited",              color: "text-red-500",    desc: "Social scoring, emotion inference at work, biometric categorization (banned EU AI Act Art. 5)" },
  { id: "high",        label: "High-Risk",               color: "text-red-400",    desc: "Critical infrastructure, safety systems, medical devices, law enforcement, employment decisions (EU AI Act Annex III)" },
  { id: "limited",     label: "Limited Risk",            color: "text-orange-400", desc: "Chatbots, deepfakes — transparency obligations only" },
  { id: "minimal",     label: "Minimal / No Risk",       color: "text-green-400",  desc: "Spam filters, AI-assisted search, recommendation systems" },
];

export default function NistAiRmf() {
  const initScores: Record<string, number> = {};
  AI_FUNCTIONS.forEach(fn => fn.cats.forEach(c => { initScores[c.id] = 0; }));

  const [scores, setScores] = useState<Record<string, number>>(initScores);
  const [euRiskClass, setEuRiskClass] = useState("limited");
  const [aiSystem, setAiSystem] = useState("Data center AI workload management / predictive cooling");
  const [expandedFn, setExpandedFn] = useState<string>("GOVERN");
  const [formulaOpen, setFormulaOpen] = useState(false);

  const result = useMemo(() => {
    const fnScores = AI_FUNCTIONS.map(fn => {
      const assessed = fn.cats.filter(c => scores[c.id] > 0);
      const total = fn.cats.reduce((s, c) => s + (scores[c.id] ?? 0), 0);
      const max = fn.cats.length * 2;
      const pct = max > 0 ? (total / max) * 100 : 0;
      const gaps = fn.cats.filter(c => scores[c.id] < 2).map(c => ({ ...c, score: scores[c.id] })).sort((a, b) => a.score - b.score);
      return { fn, assessed: assessed.length, total, max, pct, gaps };
    });
    const weightedSum = fnScores.reduce((s, f) => s + f.pct * f.fn.weight, 0);
    const weightTotal = AI_FUNCTIONS.reduce((s, f) => s + f.weight, 0);
    const overallPct = weightedSum / weightTotal;

    // Risk tier: high-risk EU class lowers governance tier
    const euPenalty = euRiskClass === "prohibited" ? 20 : euRiskClass === "high" ? 10 : 0;
    const adjustedPct = Math.max(0, overallPct - euPenalty);

    const riskTier = adjustedPct >= 80 ? "Tier 4 — Adaptive AI Governance" :
      adjustedPct >= 60 ? "Tier 3 — Repeatable" :
        adjustedPct >= 35 ? "Tier 2 — Risk Informed" : "Tier 1 — Partial (Significant Gaps)";
    const riskColor = adjustedPct >= 80 ? "text-green-400" : adjustedPct >= 60 ? "text-yellow-400" : adjustedPct >= 35 ? "text-orange-400" : "text-red-400";

    const allGaps = fnScores.flatMap(f => f.gaps.map(g => ({ ...g, fnId: f.fn.id, fnColor: f.fn.color })))
      .sort((a, b) => a.score - b.score);

    return { fnScores, overallPct, adjustedPct, riskTier, riskColor, allGaps };
  }, [scores, euRiskClass]);

  const scoreLabel = (s: number) => s === 2 ? "Implemented" : s === 1 ? "Partial" : "Not Implemented";
  const scoreColor = (s: number) => s === 2 ? "text-green-400" : s === 1 ? "text-orange-400" : "text-red-400";

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6 font-mono">
      <SiteMeta
        title="NIST AI RMF Governance Scorer — AI Risk Management Framework Assessment"
        description="Score your AI governance program against NIST AI RMF 1.0 (Govern, Map, Measure, Manage), ISO 42001, and EU AI Act risk classification. For data center AI workloads, nuclear AI applications, and enterprise AI governance."
        url={`${PLATFORM_URL}/nist-ai-rmf`}
        keywords="NIST AI RMF assessment, AI governance framework, ISO 42001, EU AI Act compliance, AI risk management, data center AI governance"
      />
      <CalcLeadCapture toolSlug="nist-ai-rmf" toolName="NIST AI RMF Governance Scorer" />

      <div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <Cpu className="w-4 h-4 text-primary" />
          <span className="uppercase tracking-widest">NIST AI RMF 1.0 · ISO 42001 · EU AI Act · EO 14110</span>
        </div>
        <h1 className="text-2xl font-bold font-display text-foreground">NIST AI RMF Governance Scorer</h1>
        <p className="text-sm text-muted-foreground mt-1 border-l-2 border-primary/30 pl-3">
          Score your AI governance program across 4 RMF functions (Govern, Map, Measure, Manage) and 26 key subcategories. EU AI Act risk class modifier applied. Covers data center AI, nuclear AI, and enterprise AI governance programs. NIST AI RMF 1.0 Jan 2023.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Input */}
        <div className="lg:col-span-2 space-y-4">
          {/* System info */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-primary">AI System Being Assessed</h2>
            <div>
              <label className="text-[10px] text-muted-foreground mb-1 block">AI System Description</label>
              <input value={aiSystem} onChange={e => setAiSystem(e.target.value)}
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                placeholder="e.g. Predictive maintenance AI for nuclear D&D facility systems" />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground mb-1 block">EU AI Act Risk Classification</label>
              <div className="grid grid-cols-2 gap-2">
                {EU_AI_RISK_CLASSES.map(r => (
                  <button key={r.id} onClick={() => setEuRiskClass(r.id)}
                    className={`text-left p-2 rounded border text-[10px] font-mono transition-colors ${euRiskClass === r.id ? `border-current ${r.color} bg-current/10` : "border-border/30 text-muted-foreground hover:bg-muted/20"}`}>
                    <div className={`font-bold ${r.color}`}>{r.label}</div>
                    <div className="text-muted-foreground/80 mt-0.5">{r.desc}</div>
                  </button>
                ))}
              </div>
              {(euRiskClass === "high" || euRiskClass === "prohibited") && (
                <div className="flex items-start gap-2 mt-2 text-[10px] text-orange-400 border border-orange-400/30 rounded p-2 bg-orange-400/5">
                  <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
                  {euRiskClass === "prohibited" ? "PROHIBITED: EU AI Act Article 5 — deploying this AI system in the EU is illegal." : "HIGH-RISK: EU AI Act requires conformity assessment, CE marking, technical documentation, and registration in EU database before deployment."}
                </div>
              )}
            </div>
          </div>

          {/* RMF Functions */}
          {AI_FUNCTIONS.map(fn => {
            const fnRes = result.fnScores.find(f => f.fn.id === fn.id);
            const isOpen = expandedFn === fn.id;
            return (
              <div key={fn.id} className={`rounded-xl border ${fn.bg} overflow-hidden`}>
                <button className="w-full px-5 py-3 flex items-center justify-between" onClick={() => { setExpandedFn(isOpen ? "" : fn.id); trackCalcUse("nist-ai-rmf"); }}>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded border ${fn.color} border-current/30`}>{fn.id}</span>
                    <span className="text-sm font-bold text-foreground">{fn.name}</span>
                    <span className="text-[10px] text-muted-foreground">{fn.cats.length} subcategories</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {fnRes && <span className={`text-sm font-bold font-mono ${fnRes.pct >= 80 ? "text-green-400" : fnRes.pct >= 50 ? "text-yellow-400" : "text-red-400"}`}>{fnRes.pct.toFixed(0)}%</span>}
                    <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </div>
                </button>
                {isOpen && (
                  <div className="border-t border-white/5 px-5 pb-4 space-y-3">
                    <p className="text-[11px] text-muted-foreground pt-3">{fn.desc}</p>
                    {fn.cats.map(cat => {
                      const s = scores[cat.id] ?? 0;
                      return (
                        <div key={cat.id} className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1">
                              <span className="text-[10px] font-mono text-muted-foreground">{cat.id} · </span>
                              <span className="text-[11px] font-mono text-foreground">{cat.name}</span>
                              <p className="text-[10px] text-muted-foreground/70 mt-0.5">{cat.desc}</p>
                            </div>
                            <div className="shrink-0 flex gap-1">
                              {[0, 1, 2].map(v => (
                                <button key={v} onClick={() => setScores(ps => ({ ...ps, [cat.id]: v }))}
                                  className={`px-2 py-1 rounded text-[10px] font-mono border transition-colors ${s === v ? (v === 2 ? "bg-green-400/20 border-green-400 text-green-400" : v === 1 ? "bg-orange-400/20 border-orange-400 text-orange-400" : "bg-red-400/20 border-red-400 text-red-400") : "border-border/30 text-muted-foreground hover:bg-muted/20"}`}>
                                  {v === 0 ? "✗" : v === 1 ? "~" : "✓"}
                                </button>
                              ))}
                            </div>
                          </div>
                          {s > 0 && <div className={`text-[10px] font-mono ${scoreColor(s)}`}>{scoreLabel(s)}</div>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Results */}
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">AI Governance Score</h2>
            <div className="text-center py-3">
              <div className={`text-5xl font-bold font-mono ${result.riskColor}`}>{result.adjustedPct.toFixed(0)}%</div>
              <div className={`text-sm font-bold mt-1 ${result.riskColor}`}>{result.riskTier}</div>
              {euRiskClass === "high" && <div className="text-[10px] text-orange-400 mt-1">−10% EU High-Risk penalty applied</div>}
              {euRiskClass === "prohibited" && <div className="text-[10px] text-red-400 mt-1">−20% EU Prohibited class penalty applied</div>}
            </div>
            <div className="h-2 bg-border/30 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${result.adjustedPct >= 80 ? "bg-green-400" : result.adjustedPct >= 60 ? "bg-yellow-400" : result.adjustedPct >= 35 ? "bg-orange-400" : "bg-red-400"}`} style={{ width: `${result.adjustedPct}%` }} />
            </div>
          </div>

          {/* Function scores */}
          <div className="rounded-xl border border-border bg-card p-4 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Score by Function</h2>
            {result.fnScores.map(f => (
              <div key={f.fn.id} className="flex items-center gap-2 text-[11px] font-mono">
                <span className={`w-16 font-bold ${f.fn.color}`}>{f.fn.id}</span>
                <div className="flex-1 h-1.5 bg-border/30 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${f.pct >= 80 ? "bg-green-400" : f.pct >= 50 ? "bg-yellow-400" : f.pct >= 25 ? "bg-orange-400" : f.pct > 0 ? "bg-red-400" : "bg-border/20"}`} style={{ width: `${f.pct}%` }} />
                </div>
                <span className={`w-10 text-right ${f.pct >= 80 ? "text-green-400" : f.pct >= 50 ? "text-yellow-400" : "text-red-400"}`}>{f.pct.toFixed(0)}%</span>
              </div>
            ))}
          </div>

          {/* Top gaps */}
          {result.allGaps.filter(g => g.score < 2).length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Top Governance Gaps</h2>
              <div className="space-y-1 max-h-64 overflow-y-auto">
                {result.allGaps.filter(g => g.score < 2).slice(0, 10).map(g => (
                  <div key={g.id} className="flex items-start gap-2 text-[10px] font-mono py-1 border-b border-border/20">
                    <span className={`w-14 shrink-0 ${g.fnColor}`}>{g.id}</span>
                    <span className="flex-1 text-foreground">{g.name}</span>
                    <span className={scoreColor(g.score)}>{g.score === 0 ? "✗ None" : "~ Part"}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button className="w-full flex items-center justify-center gap-1.5 text-[11px] font-mono text-muted-foreground hover:text-foreground border border-border/40 rounded px-3 py-2 hover:bg-muted/20 transition-colors"
            onClick={() => {
              const txt = `NIST AI RMF Governance Assessment\nSystem: ${aiSystem}\nEU AI Act Class: ${euRiskClass}\nGovernance Score: ${result.adjustedPct.toFixed(1)}% — ${result.riskTier}\nFramework: NIST AI RMF 1.0 (Jan 2023) / ISO 42001:2023 / EO 14110\n${PLATFORM_URL}/kojie-tools/nist-ai-rmf`;
              navigator.clipboard.writeText(txt);
            }}>
            <Copy className="w-3 h-3" /> Copy Assessment Summary
          </button>
        </div>
      </div>

      {/* Regulatory reference */}
      <div className="rounded-xl border border-border/50 bg-card/50 p-5">
        <button className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground w-full" onClick={() => setFormulaOpen(v => !v)}>
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          SCORING METHOD & REGULATORY REFERENCE — NIST AI RMF / ISO 42001 / EU AI Act / EO 14110
        </button>
        {formulaOpen && (
          <div className="mt-4 text-[11px] font-mono text-muted-foreground space-y-3">
            <div>
              <p className="text-foreground font-bold mb-1">NIST AI RMF Scoring (Jan 2023)</p>
              <p>Score = Σ(subcategory scores) / (2 × n_categories) × 100 per function</p>
              <p>GOVERN weighted 1.5× (prerequisite for all other functions)</p>
              <p>Overall = weighted average across 4 functions</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">EU AI Act Risk Modifier (2024)</p>
              <p>High-Risk: −10% score (conformity assessment required before deployment)</p>
              <p>Prohibited: −20% score (deployment banned; development should stop)</p>
              <p>High-Risk AI examples: SCADA AI, medical AI, employment AI, critical infra AI</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">ISO/IEC 42001:2023 Alignment</p>
              <p>AI Management System (AIMS) — clause structure maps to NIST AI RMF functions</p>
              <p>Clause 4 (Context) → GOVERN GV-1.1; Clause 6 (Risk) → MAP; Clause 9 (Performance) → MEASURE; Clause 10 (Improvement) → MANAGE</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">Data Center AI Governance Context</p>
              <p>EO 14110 §4: Federal agencies must designate Chief AI Officers; adopt AI risk management</p>
              <p>OMB M-24-10: All high-impact AI uses require annual impact assessments and public disclosure</p>
              <p>NIST SP 800-218A: AI/ML systems must follow SSDF secure development practices</p>
              <p>Nuclear + AI: NRC considers AI in safety-critical systems as digital I&C subject to 10 CFR 50.55a</p>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-border/40 pt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono">
        <span className="text-muted-foreground uppercase tracking-widest">Related tools:</span>
        <a href={`${BASE}nist-csf-assessment`} className="text-primary hover:underline">NIST CSF 2.0 Assessor →</a>
        <a href={`${BASE}iec62443-sl-assessor`} className="text-primary hover:underline">IEC 62443 Security Level →</a>
        <a href={`${BASE}nist-800-171`} className="text-primary hover:underline">NIST 800-171 Self-Assessment →</a>
        <a href={`${BASE}nuclear-cyber-screener`} className="text-primary hover:underline">10 CFR 73.54 CDA Screener →</a>
      </div>
    </div>
  );
}
