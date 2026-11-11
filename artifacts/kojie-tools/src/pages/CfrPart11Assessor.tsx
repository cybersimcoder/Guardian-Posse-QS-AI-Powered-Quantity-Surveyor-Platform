import { useState, useMemo, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import { ClipboardCheck, Info, CheckCircle2, XCircle, Circle, Sparkles } from "lucide-react";
import {
  bridgeCfrPart11,
  bridgeFdaPathway,
  bridgeIso14971,
  type FdaPathwayBridgeData,
  type Iso14971BridgeData,
  type Part11Verdict,
} from "@/lib/calcDataBridge";

type Status = "met" | "partial" | "not-met" | "na";

interface Control {
  id: string;
  cfr: string;
  category: "Validation" | "Audit Trail" | "Access" | "E-Signature" | "System Documentation";
  question: string;
  detail: string;
}

const CONTROLS: Control[] = [
  // Validation
  { id: "11.10a", cfr: "§11.10(a)", category: "Validation",        question: "Systems are validated to ensure accuracy, reliability, consistent intended performance.",                       detail: "Validation per GAMP 5 v2 lifecycle: URS → FS → DS → IQ/OQ/PQ → traceability matrix." },
  { id: "11.10b", cfr: "§11.10(b)", category: "System Documentation", question: "Ability to generate accurate and complete copies of records in human-readable and electronic form for inspection.", detail: "PDF/A export, CSV/XML for FDA inspection. Demonstrate during MR review." },
  { id: "11.10c", cfr: "§11.10(c)", category: "System Documentation", question: "Records are protected to enable accurate and ready retrieval throughout the records retention period.",       detail: "Backup, disaster recovery, and archive plan. Retention per 21 CFR Part 211 / Part 820." },
  // Access
  { id: "11.10d", cfr: "§11.10(d)", category: "Access",            question: "System access is limited to authorized individuals.",                                                              detail: "Unique user accounts, role-based access (RBAC), no shared credentials. Periodic access reviews." },
  { id: "11.10g", cfr: "§11.10(g)", category: "Access",            question: "Authority checks ensure only authorized individuals can use the system, sign records, access, alter, or perform operations.", detail: "Permission matrix per role; approval workflow for changes." },
  { id: "11.10h", cfr: "§11.10(h)", category: "Access",            question: "Device checks determine validity of source of data input or operational instruction.",                            detail: "MAC/IP allow-listing, certificate-based device auth where applicable." },
  // Audit Trail
  { id: "11.10e", cfr: "§11.10(e)", category: "Audit Trail",       question: "Secure, computer-generated, time-stamped audit trails record operator entries and actions that create, modify, or delete records.", detail: "Audit trail captures user, timestamp, old value, new value, reason for change. Tamper-evident, retained per record retention." },
  { id: "11.10f", cfr: "§11.10(f)", category: "Audit Trail",       question: "Operational system checks enforce permitted sequencing of steps and events.",                                    detail: "Workflow engine prevents out-of-sequence operations (e.g., review before approval)." },
  // System Documentation & Training
  { id: "11.10i", cfr: "§11.10(i)", category: "System Documentation", question: "Persons who develop, maintain, or use the system have the education, training, and experience to perform their assigned tasks.", detail: "Training records and competency assessments retained for inspection." },
  { id: "11.10j", cfr: "§11.10(j)", category: "System Documentation", question: "Written policies hold individuals accountable for actions initiated under their electronic signatures.",      detail: "Signed policy acknowledgement; consequences of falsification documented." },
  { id: "11.10k", cfr: "§11.10(k)", category: "System Documentation", question: "Appropriate controls over systems documentation including distribution, access, change control.",              detail: "Document management system with controlled distribution and revision control." },
  // E-Signatures
  { id: "11.50",  cfr: "§11.50",    category: "E-Signature",       question: "Signed electronic records contain the printed name of the signer, date and time, and the meaning of the signature.", detail: "Manifestation: name, timestamp (UTC + offset), reason (e.g., authored, reviewed, approved)." },
  { id: "11.70",  cfr: "§11.70",    category: "E-Signature",       question: "Electronic signatures and handwritten signatures executed to electronic records are linked to ensure they cannot be excised, copied, or transferred to falsify a record.", detail: "Cryptographic binding (digital signature, hash) prevents detachment from the signed record." },
  { id: "11.200a",cfr: "§11.200(a)",category: "E-Signature",       question: "E-signatures use at least two distinct identification components (e.g., ID + password) for non-biometric signatures.", detail: "First signing in a session: both components. Subsequent within same continuous session: one component." },
  { id: "11.200b",cfr: "§11.200(b)",category: "E-Signature",       question: "Biometric e-signatures are designed so they cannot be used by anyone other than the genuine owner.",               detail: "Liveness detection, anti-spoofing controls if biometrics are used." },
  { id: "11.300", cfr: "§11.300",   category: "Access",            question: "Identification codes and passwords are unique, periodically reviewed/revised, and de-authorized when stolen or lost.", detail: "Unique IDs, password complexity, periodic rotation, immediate revocation procedures, loss management." },
];

const STATUS_META: Record<Status, { label: string; color: string; bg: string; icon: typeof Circle; weight: number }> = {
  met:       { label: "Met",         color: "text-emerald-300", bg: "bg-emerald-500/15 border-emerald-500/40", icon: CheckCircle2, weight: 1.0 },
  partial:   { label: "Partial",     color: "text-amber-300",   bg: "bg-amber-500/15 border-amber-500/40",     icon: Circle,        weight: 0.5 },
  "not-met": { label: "Not Met",     color: "text-rose-300",    bg: "bg-rose-500/15 border-rose-500/40",       icon: XCircle,       weight: 0.0 },
  na:        { label: "N/A",         color: "text-muted-foreground", bg: "bg-background border-border",       icon: Circle,        weight: 0.0 },
};

// Default Part 11 inspection threshold (FDA Guidance 2003 — predicate-rule
// based scoping). Context bridges below can raise it for higher-risk routes.
const DEFAULT_PASS_THRESHOLD = 90;

// Context-aware threshold: PMA software ships into life-critical use, so the
// bar is 95 %; Class I Exempt drops to 80 %; an open ISO 14971 intolerable
// risk adds +5 pt regardless of pathway. Capped at 99 % (perfect score is
// not realistic for live systems and would dead-letter the verdict).
function recommendedThreshold(
  fda: FdaPathwayBridgeData | null,
  iso: Iso14971BridgeData | null,
): { threshold: number; reasons: string[] } {
  let t = DEFAULT_PASS_THRESHOLD;
  const reasons: string[] = [];
  if (fda?.pathway === "PMA") { t = 95; reasons.push("PMA pathway → 95 % bar (Class III, life-critical)"); }
  else if (fda?.pathway === "Class I Exempt") { t = 80; reasons.push("Class I Exempt → 80 % bar (general controls only)"); }
  else if (fda?.pathway === "510(k)" || fda?.pathway === "De Novo") { reasons.push(`${fda.pathway} pathway → 90 % bar (default)`); }
  else if (fda?.pathway === "Pre-Submission Recommended") { reasons.push("Pre-Submission pending → 90 % bar (provisional)"); }
  if (iso?.region === "intolerable") { t = Math.min(99, t + 5); reasons.push("ISO 14971 intolerable risk open → +5 pt"); }
  return { threshold: t, reasons };
}

function pickVerdict(pct: number, threshold: number) {
  // Material-Gaps band is always 20 pt below the inspection threshold so the
  // three-band shape is preserved as the threshold slides (90/70 → 95/75 → 80/60).
  const materialBar = Math.max(0, threshold - 20);
  if (pct >= threshold)   return { label: "Inspection-Ready" as Part11Verdict, color: "text-emerald-300", bg: "bg-emerald-500/15 border-emerald-500/40" };
  if (pct >= materialBar) return { label: "Material Gaps"    as Part11Verdict, color: "text-amber-300",   bg: "bg-amber-500/15 border-amber-500/40" };
  return                          { label: "Significant Risk" as Part11Verdict, color: "text-rose-300",    bg: "bg-rose-500/15 border-rose-500/40" };
}

export default function CfrPart11Assessor() {
  const [statuses, setStatuses] = useState<Record<string, Status>>({});

  const setStatus = (id: string, s: Status) => setStatuses(prev => ({ ...prev, [id]: s }));

  // ── Read upstream Kojie bridges (intra-Kojie context) ─────────────────────
  // Re-read on every render is fine: bridge.load() is a memoised localStorage
  // hit. We store in state so an unrelated localStorage write (e.g. another
  // tab) doesn't drift the UI mid-session — but we refresh on focus.
  const [fda, setFda] = useState<FdaPathwayBridgeData | null>(() => bridgeFdaPathway.load());
  const [iso, setIso] = useState<Iso14971BridgeData | null>(() => bridgeIso14971.load());
  useEffect(() => {
    const refresh = () => { setFda(bridgeFdaPathway.load()); setIso(bridgeIso14971.load()); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  const ctx = useMemo(() => recommendedThreshold(fda, iso), [fda, iso]);

  // Treat an unanswered control identically to "not-met" everywhere — score,
  // counts, and failedControls all use the same `effective(c)` mapping so the
  // bridge payload is internally consistent (verdict severity is always
  // accompanied by matching failed-control detail). Conservative-by-default:
  // an inspector arriving at a half-filled assessment should see the gaps.
  const effective = (id: string): Status => (statuses[id] ?? "not-met");

  const score = useMemo(() => {
    const applicable = CONTROLS.filter(c => effective(c.id) !== "na");
    const earned = applicable.reduce((sum, c) => sum + STATUS_META[effective(c.id)].weight, 0);
    const total = applicable.length;
    const pct = total > 0 ? Math.round((earned / total) * 100) : 0;
    const counts = {
      met:       CONTROLS.filter(c => effective(c.id) === "met").length,
      partial:   CONTROLS.filter(c => effective(c.id) === "partial").length,
      "not-met": CONTROLS.filter(c => effective(c.id) === "not-met").length,
      na:        CONTROLS.filter(c => effective(c.id) === "na").length,
      unanswered:CONTROLS.filter(c => !statuses[c.id]).length,
    };
    return { earned, total, pct, counts };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statuses]);

  const verdict = pickVerdict(score.pct, ctx.threshold);

  // ── Bridge → Guardian Compliance Dashboard ────────────────────────────────
  // Verdict is derived from the *context-aware* threshold so the Guardian
  // banner inherits the same severity Kojie surfaces. failedControls feeds
  // the "outstanding remediation" section of the dashboard panel — and is
  // built from the same `effective()` mapping as the bucket counts so the
  // reader invariant `failedControls.length === partialCount + notMetCount`
  // always holds (no severe-verdict-with-empty-controls drift).
  useEffect(() => {
    const applicableCount = CONTROLS.length - score.counts.na;
    if (applicableCount === 0) return;  // nothing to assert yet — skip save
    const failedControls = CONTROLS
      .filter(c => effective(c.id) === "partial" || effective(c.id) === "not-met")
      .map(c => ({ id: c.id, cfr: c.cfr, category: c.category, status: effective(c.id) as "partial" | "not-met" }));
    bridgeCfrPart11.save({
      totalControls:    CONTROLS.length,
      applicableCount,
      metCount:         score.counts.met,
      partialCount:     score.counts.partial,
      notMetCount:      score.counts["not-met"],
      naCount:          score.counts.na,
      weightedScorePct: score.pct,
      verdict:          verdict.label,
      inspectionReady:  verdict.label === "Inspection-Ready",
      failedControls,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statuses, score, verdict.label]);

  const grouped = useMemo(() => {
    const g: Record<Control["category"], Control[]> = {
      Validation: [], "Audit Trail": [], Access: [], "E-Signature": [], "System Documentation": [],
    };
    CONTROLS.forEach(c => g[c.category].push(c));
    return g;
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="21 CFR Part 11 Self-Assessment — Electronic Records & Signatures"
        description="Licensed 21 CFR Part 11 compliance self-assessment for FDA-regulated electronic records and signatures. 16-control checklist with weighted scoring and inspection readiness verdict."
        path="/cfr-part-11-assessor"
      />

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <header className="space-y-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-emerald-400" />
            <h1 className="text-2xl md:text-3xl font-bold">21 CFR Part 11 Self-Assessment</h1>
          </div>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Electronic records and electronic signatures compliance check per
            <span className="font-mono text-foreground"> 21 CFR Part 11</span> for FDA-regulated systems
            (pharma, medical device, biotech). Aligned with FDA Guidance &quot;Part 11 — Scope and Application&quot; (2003).
          </p>
        </header>

        {/* SCORE */}
        <div className={`rounded-xl border-2 p-5 ${verdict.bg}`}>
          <div className="flex items-baseline justify-between flex-wrap gap-3">
            <div>
              <div className="text-xs font-mono uppercase tracking-wider opacity-70">Compliance Verdict</div>
              <div className={`text-2xl font-bold ${verdict.color}`}>{verdict.label}</div>
            </div>
            <div className="text-right">
              <div className="text-xs font-mono uppercase tracking-wider opacity-70">Score</div>
              <div className={`text-3xl font-bold font-mono ${verdict.color}`}>{score.pct}<span className="text-base opacity-60">%</span></div>
              <div className="text-[13px] opacity-60 font-mono">{score.earned.toFixed(1)} / {score.total} applicable</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 mt-3 text-[13px] font-mono">
            <Tag k="met"      n={score.counts.met}     />
            <Tag k="partial"  n={score.counts.partial} />
            <Tag k="not-met"  n={score.counts["not-met"]} />
            <Tag k="na"       n={score.counts.na}      />
            <span className="opacity-60">· {score.counts.unanswered} unanswered</span>
          </div>
          <div className="mt-3 pt-3 border-t border-white/10 text-[13px] font-mono opacity-80">
            Inspection-Ready threshold: <span className="text-foreground font-bold">{ctx.threshold} %</span>
            <span className="opacity-60"> · Material-Gaps band: ≥ {Math.max(0, ctx.threshold - 20)} %</span>
          </div>
        </div>

        {/* CONTEXT-AWARE THRESHOLD — driven by FDA Pathway + ISO 14971 bridges */}
        {(fda || iso) && (
          <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-4">
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-cyan-300 mt-0.5 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="text-xs font-mono uppercase tracking-wider text-cyan-300">
                  Context-Aware Threshold ({ctx.threshold} %)
                </div>
                <div className="text-xs text-cyan-100/90">
                  The pass bar above is auto-tuned from your latest decisions in the FDA Pathway Selector
                  and the ISO 14971 Risk Matrix. Re-run either tool to update.
                </div>
                <div className="grid sm:grid-cols-2 gap-2 text-[13px] font-mono">
                  {fda && (
                    <div className="bg-background/40 rounded px-2 py-1.5 border border-white/5">
                      <div className="opacity-60">FDA Pathway</div>
                      <div className="text-cyan-200">{fda.pathway} · Class {fda.deviceClass}</div>
                    </div>
                  )}
                  {iso && (
                    <div className="bg-background/40 rounded px-2 py-1.5 border border-white/5">
                      <div className="opacity-60">ISO 14971</div>
                      <div className={iso.region === "intolerable" ? "text-rose-300" : iso.region === "alarp" ? "text-amber-300" : "text-emerald-300"}>
                        {iso.region.toUpperCase()} · S{iso.severity} × P{iso.probability} = {iso.score}
                      </div>
                    </div>
                  )}
                </div>
                {ctx.reasons.length > 0 && (
                  <ul className="space-y-1 text-[13px] text-cyan-100/80">
                    {ctx.reasons.map((r, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="opacity-60 font-mono">·</span><span>{r}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* CONTROLS */}
        {(Object.keys(grouped) as Control["category"][]).map(cat => (
          <div key={cat} className="bg-card border border-border rounded-xl p-4 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-emerald-400">{cat}</div>
            <div className="space-y-2">
              {grouped[cat].map(c => {
                const cur = statuses[c.id];
                return (
                  <div key={c.id} className="border border-border rounded-lg p-3 space-y-2">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex-1 min-w-[260px]">
                        <div className="font-mono text-[13px] text-muted-foreground">{c.cfr}</div>
                        <div className="text-sm font-medium">{c.question}</div>
                        <div className="text-xs text-muted-foreground mt-1">{c.detail}</div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {(["met", "partial", "not-met", "na"] as Status[]).map(s => {
                          const m = STATUS_META[s];
                          const Icon = m.icon;
                          const sel = cur === s;
                          return (
                            <button
                              key={s}
                              onClick={() => setStatus(c.id, s)}
                              className={`flex items-center gap-1 px-2 py-1 rounded border text-[13px] font-mono transition-colors ${
                                sel ? `${m.bg} ${m.color}` : "bg-background border-border text-muted-foreground hover:border-emerald-500/30 hover:text-foreground"
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div className="bg-card/50 border border-border rounded-xl p-4 text-xs text-muted-foreground">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-foreground font-semibold">Reference:</span> 21 CFR Part 11 — Electronic Records;
              Electronic Signatures (Final Rule, 1997). FDA Guidance for Industry &quot;Part 11, Electronic Records;
              Electronic Signatures — Scope and Application&quot; (August 2003). Scoring is weighted (Met = 1.0,
              Partial = 0.5, Not Met = 0.0). N/A controls are excluded from the denominator.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Tag({ k, n }: { k: Status; n: number }) {
  const m = STATUS_META[k];
  return (
    <span className={`px-2 py-0.5 rounded ${m.bg} ${m.color}`}>
      {m.label}: {n}
    </span>
  );
}
