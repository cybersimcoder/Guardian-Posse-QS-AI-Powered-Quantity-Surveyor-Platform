import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { ClipboardCheck, Info, CheckCircle2, XCircle, Circle } from "lucide-react";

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

export default function CfrPart11Assessor() {
  const [statuses, setStatuses] = useState<Record<string, Status>>({});

  const setStatus = (id: string, s: Status) => setStatuses(prev => ({ ...prev, [id]: s }));

  const score = useMemo(() => {
    const applicable = CONTROLS.filter(c => statuses[c.id] !== "na");
    const earned = applicable.reduce((sum, c) => sum + STATUS_META[statuses[c.id] ?? "not-met"].weight, 0);
    const total = applicable.length;
    const pct = total > 0 ? Math.round((earned / total) * 100) : 0;
    const counts = {
      met:       CONTROLS.filter(c => statuses[c.id] === "met").length,
      partial:   CONTROLS.filter(c => statuses[c.id] === "partial").length,
      "not-met": CONTROLS.filter(c => statuses[c.id] === "not-met").length,
      na:        CONTROLS.filter(c => statuses[c.id] === "na").length,
      unanswered:CONTROLS.filter(c => !statuses[c.id]).length,
    };
    return { earned, total, pct, counts };
  }, [statuses]);

  const verdict = score.pct >= 90 ? { label: "Inspection-Ready", color: "text-emerald-300", bg: "bg-emerald-500/15 border-emerald-500/40" }
                : score.pct >= 70 ? { label: "Material Gaps",    color: "text-amber-300",   bg: "bg-amber-500/15 border-amber-500/40" }
                :                    { label: "Significant Risk",color: "text-rose-300",    bg: "bg-rose-500/15 border-rose-500/40" };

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
        description="Free 21 CFR Part 11 compliance self-assessment for FDA-regulated electronic records and signatures. 16-control checklist with weighted scoring and inspection readiness verdict."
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
              <div className="text-[11px] opacity-60 font-mono">{score.earned.toFixed(1)} / {score.total} applicable</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 mt-3 text-[11px] font-mono">
            <Tag k="met"      n={score.counts.met}     />
            <Tag k="partial"  n={score.counts.partial} />
            <Tag k="not-met"  n={score.counts["not-met"]} />
            <Tag k="na"       n={score.counts.na}      />
            <span className="opacity-60">· {score.counts.unanswered} unanswered</span>
          </div>
        </div>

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
                        <div className="font-mono text-[11px] text-muted-foreground">{c.cfr}</div>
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
                              className={`flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-mono transition-colors ${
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
