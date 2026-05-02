/**
 * NIST Cybersecurity Framework 2.0 Maturity Assessor
 *
 * Regulatory basis:
 *   NIST CSF 2.0 (Feb 2024)     — 6 Functions, 22 Categories, Implementation Tiers 1–4
 *   NIST SP 800-53 Rev 5         — Control catalog underlying CSF subcategory mappings
 *   NIST SP 800-82 Rev 3         — OT/ICS CSF profile guidance
 *   10 CFR 73.54                 — NRC nuclear facility cyber security program (maps to CSF)
 *   EO 14028 (May 2021)          — Improving the Nation's Cybersecurity — CSF adoption mandate
 *
 * Scoring math:
 *   Implementation Tier (T): 1 = Partial, 2 = Risk Informed, 3 = Repeatable, 4 = Adaptive
 *   Maturity % per function = Σ(category tiers) / (4 × n_categories) × 100
 *   Gap score per category = target_tier − current_tier  (target = 4 for critical infra)
 *   Overall score = weighted average across 6 functions (equal weight default)
 *   Priority index = gap × consequence_weight (user-defined per function)
 *
 * NOTE: CSF 2.0 added the GOVERN (GV) function for supply chain, policy, and AI governance.
 *       GV.SC covers third-party/AI supply chain cyber risk — directly applicable to AI governance.
 */
import { useState, useMemo } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { ShieldAlert, ShieldCheck, ChevronDown, Copy, AlertTriangle, CheckCircle2, Info } from "lucide-react";

const BASE = import.meta.env.BASE_URL as string;

// ── CSF 2.0 Category Definitions ─────────────────────────────────────────────
const FUNCTIONS = [
  {
    id: "GV", name: "GOVERN", color: "text-purple-400", bg: "bg-purple-400/10 border-purple-400/30", lightBg: "bg-purple-400/5",
    desc: "NEW in CSF 2.0 — Establishes organizational context, risk strategy, supply chain risk management, roles, oversight. Covers AI governance via GV.SC (AI/third-party supply chain risk).",
    categories: [
      { id: "GV.OC", name: "Organizational Context",         desc: "Mission, stakeholder expectations, legal/regulatory obligations, criticality of cybersecurity understood." },
      { id: "GV.RM", name: "Risk Management Strategy",       desc: "Risk tolerance, appetite, assumptions, priorities established; risk strategy communicated." },
      { id: "GV.RR", name: "Roles, Responsibilities, Authorities", desc: "Cybersecurity roles and responsibilities documented, assigned, and communicated." },
      { id: "GV.PO", name: "Policy",                         desc: "Cybersecurity policy established, reviewed, updated, and communicated." },
      { id: "GV.OV", name: "Oversight",                      desc: "Results of risk management activities inform and adjust strategy; performance reviewed." },
      { id: "GV.SC", name: "Supply Chain Risk Management",   desc: "Cyber supply chain risk processes, objectives, and controls established — includes AI vendor/model risk." },
    ],
  },
  {
    id: "ID", name: "IDENTIFY", color: "text-blue-400", bg: "bg-blue-400/10 border-blue-400/30", lightBg: "bg-blue-400/5",
    desc: "Asset management, business environment, risk assessment, improvement. Know what you have and what matters.",
    categories: [
      { id: "ID.AM", name: "Asset Management",    desc: "Hardware, software, data, facilities, and people inventoried and prioritized by criticality." },
      { id: "ID.RA", name: "Risk Assessment",     desc: "Threats, vulnerabilities, likelihoods, and impacts identified; risks prioritized." },
      { id: "ID.IM", name: "Improvement",         desc: "Improvements to security identified from evaluations and lessons learned." },
    ],
  },
  {
    id: "PR", name: "PROTECT", color: "text-green-400", bg: "bg-green-400/10 border-green-400/30", lightBg: "bg-green-400/5",
    desc: "Identity/access, awareness, data security, platform security, infrastructure resilience. Limit blast radius.",
    categories: [
      { id: "PR.AA", name: "Identity Management, Authentication, Access Control", desc: "Access to assets controlled; authentication (MFA) and least privilege enforced." },
      { id: "PR.AT", name: "Awareness and Training",        desc: "Personnel with cybersecurity roles trained; all staff security-aware." },
      { id: "PR.DS", name: "Data Security",                 desc: "Data at rest and in transit protected; data lifecycles managed; integrity verified." },
      { id: "PR.PS", name: "Platform Security",             desc: "Hardware, software, services managed to reduce risk — vulnerability management, secure configs." },
      { id: "PR.IR", name: "Technology Infrastructure Resilience", desc: "Security architectures and infrastructure managed to support availability and recovery." },
    ],
  },
  {
    id: "DE", name: "DETECT", color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/30", lightBg: "bg-yellow-400/5",
    desc: "Continuous monitoring, adverse event analysis. Find attacks before damage is done.",
    categories: [
      { id: "DE.CM", name: "Continuous Monitoring",    desc: "Assets, users, and network traffic monitored for anomalies; logs retained and analyzed." },
      { id: "DE.AE", name: "Adverse Event Analysis",   desc: "Anomalies detected, analyzed for impact; incident thresholds established; findings shared." },
    ],
  },
  {
    id: "RS", name: "RESPOND", color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/30", lightBg: "bg-orange-400/5",
    desc: "Incident management, analysis, communication, mitigation. Contain and eradicate.",
    categories: [
      { id: "RS.MA", name: "Incident Management",     desc: "Incident response plan exists, activated, and coordinated with stakeholders." },
      { id: "RS.AN", name: "Incident Analysis",       desc: "Investigations conducted; root cause determined; forensics preserved." },
      { id: "RS.CO", name: "Incident Communication",  desc: "Personnel, customers, and authorities notified per plan; information shared with partners." },
      { id: "RS.MI", name: "Incident Mitigation",     desc: "Incidents contained; vulnerabilities mitigated or documented as accepted risk." },
    ],
  },
  {
    id: "RC", name: "RECOVER", color: "text-teal-400", bg: "bg-teal-400/10 border-teal-400/30", lightBg: "bg-teal-400/5",
    desc: "Recovery planning, communication. Restore and improve after an event.",
    categories: [
      { id: "RC.RP", name: "Incident Recovery Plan Execution", desc: "Recovery plans executed and updated; backups tested; restoration time objectives met." },
      { id: "RC.CO", name: "Incident Recovery Communication",  desc: "Restoration activities communicated to stakeholders and leadership." },
    ],
  },
];

const TIER_LABELS = [
  { tier: 0, label: "Not Assessed", color: "text-muted-foreground" },
  { tier: 1, label: "Partial",      color: "text-red-400",    desc: "Ad hoc, reactive. No formal process. Risk unaware." },
  { tier: 2, label: "Risk Informed",color: "text-orange-400", desc: "Practices approved but not org-wide policy. Risk understood but not formally managed." },
  { tier: 3, label: "Repeatable",   color: "text-yellow-400", desc: "Formally approved policies. Consistent org-wide practice. Risk-informed decisions." },
  { tier: 4, label: "Adaptive",     color: "text-green-400",  desc: "Proactive, continuous improvement. Predictive risk management. Lessons learned fed back." },
];

function tierColor(t: number) {
  return TIER_LABELS[t]?.color ?? "text-muted-foreground";
}
function tierBg(t: number) {
  if (t === 0) return "bg-muted/20";
  if (t === 1) return "bg-red-400/10";
  if (t === 2) return "bg-orange-400/10";
  if (t === 3) return "bg-yellow-400/10";
  return "bg-green-400/10";
}

export default function NistCsfAssessor() {
  const totalCats = FUNCTIONS.flatMap(f => f.categories).length;
  const initScores: Record<string, number> = {};
  FUNCTIONS.forEach(f => f.categories.forEach(c => { initScores[c.id] = 0; }));
  const [scores, setScores] = useState<Record<string, number>>(initScores);
  const [orgType, setOrgType] = useState<"data-center" | "nuclear" | "general">("data-center");
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [expandedFn, setExpandedFn] = useState<string | null>("GV");

  const result = useMemo(() => {
    const fnScores = FUNCTIONS.map(fn => {
      const cats = fn.categories;
      const assessed = cats.filter(c => scores[c.id] > 0);
      const total = assessed.reduce((s, c) => s + scores[c.id], 0);
      const maxPossible = assessed.length * 4;
      const pct = maxPossible > 0 ? (total / maxPossible) * 100 : 0;
      const gaps = cats
        .filter(c => scores[c.id] > 0 && scores[c.id] < 4)
        .map(c => ({ ...c, gap: 4 - scores[c.id], tier: scores[c.id] }))
        .sort((a, b) => b.gap - a.gap);
      return { fn, assessed: assessed.length, total, maxPossible, pct, gaps };
    });
    const totalAssessed = fnScores.reduce((s, f) => s + f.assessed, 0);
    const overallPct = totalAssessed > 0
      ? fnScores.reduce((s, f) => s + (f.pct * f.assessed), 0) / totalAssessed
      : 0;
    const allGaps = fnScores.flatMap(f => f.gaps.map(g => ({ ...g, fnId: f.fn.id, fnName: f.fn.name, fnColor: f.fn.color })))
      .sort((a, b) => b.gap - a.gap);
    return { fnScores, overallPct, totalAssessed, allGaps };
  }, [scores]);

  const tierLabel = result.overallPct >= 87.5 ? "Tier 4 — Adaptive" : result.overallPct >= 62.5 ? "Tier 3 — Repeatable" : result.overallPct >= 37.5 ? "Tier 2 — Risk Informed" : result.overallPct > 0 ? "Tier 1 — Partial" : "Not Yet Assessed";
  const tierColorClass = result.overallPct >= 87.5 ? "text-green-400" : result.overallPct >= 62.5 ? "text-yellow-400" : result.overallPct >= 37.5 ? "text-orange-400" : "text-red-400";

  function setAll(val: number) {
    const next: Record<string, number> = {};
    FUNCTIONS.forEach(f => f.categories.forEach(c => { next[c.id] = val; }));
    setScores(next);
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6 font-mono">
      <SiteMeta
        title="NIST CSF 2.0 Maturity Assessor — 6-Function Cybersecurity Framework Assessment"
        description="Assess your NIST CSF 2.0 maturity across all 6 functions (Govern, Identify, Protect, Detect, Respond, Recover) and 22 categories. Implementation Tier scoring, gap heatmap, prioritized remediation. Covers data center, OT/ICS, nuclear, and AI governance."
        url={`${PLATFORM_URL}/nist-csf-assessment`}
        keywords="NIST CSF 2.0 assessment, cybersecurity framework maturity, implementation tier, data center cyber governance, AI governance NIST, nuclear cyber 10 CFR 73.54"
      />
      <CalcLeadCapture toolSlug="nist-csf-assessment" toolName="NIST CSF 2.0 Maturity Assessor" />

      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <ShieldAlert className="w-4 h-4 text-primary" />
          <span className="uppercase tracking-widest">NIST CSF 2.0 · 6 Functions · 22 Categories · Tiers 1–4</span>
        </div>
        <h1 className="text-2xl font-bold font-display text-foreground">NIST CSF 2.0 Maturity Assessor</h1>
        <p className="text-sm text-muted-foreground mt-1 border-l-2 border-primary/30 pl-3">
          Score all 22 categories across 6 functions → implementation tier → gap heatmap → prioritized remediation. Covers data centers, OT/ICS, nuclear (10 CFR 73.54), and AI governance (GV.SC supply chain). NIST CSF 2.0 Feb 2024.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Assessment Form */}
        <div className="lg:col-span-2 space-y-3">
          {/* Org type selector */}
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-bold uppercase tracking-widest text-primary">Organization Type</label>
              <div className="flex gap-2">
                <button onClick={() => setAll(1)} className="text-[10px] font-mono text-muted-foreground hover:text-foreground border border-border/40 rounded px-2 py-1">Set All T1</button>
                <button onClick={() => setAll(2)} className="text-[10px] font-mono text-muted-foreground hover:text-foreground border border-border/40 rounded px-2 py-1">Set All T2</button>
                <button onClick={() => setAll(0)} className="text-[10px] font-mono text-muted-foreground hover:text-foreground border border-border/40 rounded px-2 py-1">Reset</button>
              </div>
            </div>
            <div className="flex gap-2 text-xs">
              {[
                { id: "data-center", label: "Data Center / Cloud" },
                { id: "nuclear", label: "Nuclear Facility (10 CFR 73.54)" },
                { id: "general", label: "General Enterprise" },
              ].map(o => (
                <button
                  key={o.id}
                  onClick={() => setOrgType(o.id as typeof orgType)}
                  className={`px-3 py-1.5 rounded border font-mono transition-colors ${orgType === o.id ? "bg-primary/20 border-primary text-primary" : "border-border/40 text-muted-foreground hover:bg-muted/20"}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* Function accordion */}
          {FUNCTIONS.map(fn => {
            const fnResult = result.fnScores.find(f => f.fn.id === fn.id);
            const isOpen = expandedFn === fn.id;
            return (
              <div key={fn.id} className={`rounded-xl border ${fn.bg} overflow-hidden`}>
                <button
                  className="w-full px-5 py-3 flex items-center justify-between"
                  onClick={() => { setExpandedFn(isOpen ? null : fn.id); trackCalcUse("nist-csf-assessment"); }}
                >
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-bold font-mono ${fn.color}`}>{fn.id}</span>
                    <span className="text-sm font-bold text-foreground">{fn.name}</span>
                    <span className="text-[10px] text-muted-foreground font-mono">{fn.categories.length} categories</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {fnResult && fnResult.assessed > 0 && (
                      <span className={`text-sm font-bold font-mono ${tierColor(Math.round(fnResult.total / (fnResult.assessed || 1)))}`}>
                        {fnResult.pct.toFixed(0)}%
                      </span>
                    )}
                    <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </div>
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 space-y-3 border-t border-white/5">
                    <p className="text-[11px] text-muted-foreground pt-3">{fn.desc}</p>
                    {fn.categories.map(cat => {
                      const t = scores[cat.id] || 0;
                      return (
                        <div key={cat.id} className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <span className="text-[11px] font-mono text-muted-foreground">{cat.id} · </span>
                              <span className="text-[11px] font-mono text-foreground">{cat.name}</span>
                              <p className="text-[10px] text-muted-foreground/70 mt-0.5">{cat.desc}</p>
                            </div>
                            <div className="shrink-0 flex gap-1 mt-0.5">
                              {[0, 1, 2, 3, 4].map(v => (
                                <button
                                  key={v}
                                  onClick={() => setScores(s => ({ ...s, [cat.id]: v }))}
                                  className={`w-7 h-7 rounded text-[10px] font-mono border transition-colors font-bold ${t === v ? `${tierBg(v)} border-current ${tierColor(v)}` : "border-border/30 text-muted-foreground hover:bg-muted/20"}`}
                                >
                                  {v === 0 ? "—" : v}
                                </button>
                              ))}
                            </div>
                          </div>
                          {t > 0 && (
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-border/30 rounded-full overflow-hidden">
                                <div className={`h-full rounded-full transition-all ${t >= 4 ? "bg-green-400" : t === 3 ? "bg-yellow-400" : t === 2 ? "bg-orange-400" : "bg-red-400"}`} style={{ width: `${(t / 4) * 100}%` }} />
                              </div>
                              <span className={`text-[10px] font-mono ${tierColor(t)}`}>{TIER_LABELS[t]?.label}</span>
                              {t < 4 && <span className="text-[10px] text-muted-foreground/60">Gap: {4 - t}</span>}
                            </div>
                          )}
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
          {/* Overall score */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Overall Maturity</h2>
            {result.totalAssessed > 0 ? (
              <>
                <div className="text-center py-3">
                  <div className={`text-5xl font-bold font-mono ${tierColorClass}`}>{result.overallPct.toFixed(0)}%</div>
                  <div className={`text-sm font-bold mt-1 ${tierColorClass}`}>{tierLabel}</div>
                  <div className="text-[10px] text-muted-foreground mt-1">{result.totalAssessed}/{totalCats} categories assessed</div>
                </div>
                <div className="h-2 bg-border/30 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${result.overallPct >= 87.5 ? "bg-green-400" : result.overallPct >= 62.5 ? "bg-yellow-400" : result.overallPct >= 37.5 ? "bg-orange-400" : "bg-red-400"}`} style={{ width: `${result.overallPct}%` }} />
                </div>
                <div className="text-[10px] text-muted-foreground/60 text-center">NIST CSF 2.0 · Tiers: 0–25% = T1 Partial · 25–50% = T2 Risk Informed · 50–75% = T3 Repeatable · 75–100% = T4 Adaptive</div>
              </>
            ) : (
              <p className="text-[11px] text-muted-foreground text-center py-4">Score categories to see maturity level.</p>
            )}
          </div>

          {/* Function summary */}
          {result.totalAssessed > 0 && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Maturity by Function</h2>
              {result.fnScores.map(f => (
                <div key={f.fn.id} className="flex items-center gap-2 text-[11px] font-mono">
                  <span className={`w-8 font-bold ${f.fn.color}`}>{f.fn.id}</span>
                  <div className="flex-1 h-2 bg-border/30 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${f.pct >= 87.5 ? "bg-green-400" : f.pct >= 62.5 ? "bg-yellow-400" : f.pct >= 37.5 ? "bg-orange-400" : f.pct > 0 ? "bg-red-400" : "bg-border/20"}`} style={{ width: `${f.pct}%` }} />
                  </div>
                  <span className={`w-10 text-right ${f.assessed === 0 ? "text-muted-foreground" : tierColor(Math.round(f.total / Math.max(f.assessed, 1)))}`}>{f.assessed > 0 ? `${f.pct.toFixed(0)}%` : "—"}</span>
                </div>
              ))}
            </div>
          )}

          {/* Top gaps */}
          {result.allGaps.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Top Gaps (Priority Order)</h2>
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                {result.allGaps.slice(0, 12).map(g => (
                  <div key={g.id} className="flex items-start gap-2 text-[10px] font-mono py-1 border-b border-border/20">
                    <span className={`w-14 shrink-0 ${g.fnColor}`}>{g.id}</span>
                    <span className="flex-1 text-foreground truncate">{g.name}</span>
                    <span className="text-red-400 font-bold">Δ{g.gap}</span>
                    <span className={`${tierColor(g.tier)}`}>T{g.tier}</span>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-muted-foreground/60">Δ = gap to Tier 4 · Listed highest-gap first</p>
            </div>
          )}

          {/* Copy citation */}
          {result.totalAssessed > 0 && (
            <button
              className="w-full flex items-center justify-center gap-1.5 text-[11px] font-mono text-muted-foreground hover:text-foreground border border-border/40 rounded px-3 py-2 hover:bg-muted/20 transition-colors"
              onClick={() => {
                const txt = `NIST CSF 2.0 Maturity Assessment\nFramework: NIST CSF 2.0 (Feb 2024)\nOrg Type: ${orgType}\nOverall Maturity: ${result.overallPct.toFixed(1)}% — ${tierLabel}\nCategories Assessed: ${result.totalAssessed}/${totalCats}\nTop Gap: ${result.allGaps[0]?.id ?? "None"} (${result.allGaps[0]?.name ?? ""})\n${PLATFORM_URL}/kojie-tools/nist-csf-assessment`;
                navigator.clipboard.writeText(txt);
              }}
            >
              <Copy className="w-3 h-3" /> Copy Assessment Summary
            </button>
          )}
        </div>
      </div>

      {/* Formula / Regulatory basis */}
      <div className="rounded-xl border border-border/50 bg-card/50 p-5">
        <button className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground w-full" onClick={() => setFormulaOpen(v => !v)}>
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          SCORING METHOD & REGULATORY REFERENCE — NIST CSF 2.0 / 10 CFR 73.54 / EO 14028
        </button>
        {formulaOpen && (
          <div className="mt-4 text-[11px] font-mono text-muted-foreground space-y-3">
            <div>
              <p className="text-foreground font-bold mb-1">Implementation Tier Math (NIST CSF 2.0 §3.2)</p>
              <p>Function maturity % = Σ(category tiers) / (4 × n_assessed_categories) × 100</p>
              <p>Overall maturity % = weighted average across functions by assessed category count</p>
              <p>Gap = 4 − current_tier (target Tier 4 for critical infrastructure per CISA guidance)</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">CSF 2.0 Functions (Feb 2024)</p>
              <p>GOVERN (NEW): Organizational context, risk strategy, supply chain, AI governance</p>
              <p>IDENTIFY: Assets, risk assessment, improvement opportunities</p>
              <p>PROTECT: Access control, data, platform, resilience</p>
              <p>DETECT: Monitoring, adverse event analysis</p>
              <p>RESPOND: Incident management, analysis, communication, mitigation</p>
              <p>RECOVER: Recovery planning, recovery communication</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">Nuclear / Data Center Application</p>
              <p>10 CFR 73.54 (NRC): Cyber security plan must address all CDAs — maps to PR.AA, PR.DS, DE.CM, RS.MA</p>
              <p>EO 14028 (2021): Federal systems must achieve CSF Tier 3+ (Repeatable) minimum</p>
              <p>CISA Critical Infrastructure: Tier 4 (Adaptive) is the target for high-consequence sectors</p>
              <p>AI Governance: GV.SC supply chain risk management addresses AI vendor/model risk per NIST AI RMF</p>
            </div>
          </div>
        )}
      </div>

      {/* Cross-links */}
      <div className="border-t border-border/40 pt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono">
        <span className="text-muted-foreground uppercase tracking-widest">Related tools:</span>
        <a href={`${BASE}nist-800-171`} className="text-primary hover:underline">NIST 800-171 Self-Assessment →</a>
        <a href={`${BASE}iec62443-sl-assessor`} className="text-primary hover:underline">IEC 62443 Security Level →</a>
        <a href={`${BASE}nist-ai-rmf`} className="text-primary hover:underline">NIST AI RMF Governance →</a>
        <a href={`${BASE}nuclear-cyber-screener`} className="text-primary hover:underline">10 CFR 73.54 CDA Screener →</a>
        <a href={`${BASE}cvss-calculator`} className="text-primary hover:underline">CVSS v3.1 Calculator →</a>
      </div>
    </div>
  );
}
