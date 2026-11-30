import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import { ShieldCheck, Info, ChevronDown, ChevronUp } from "lucide-react";

type Status = "met" | "partial" | "not";
const STATUS_LABELS: Record<Status, string> = { met: "Met", partial: "Partial", not: "Not Met" };
const STATUS_COLORS: Record<Status, string> = {
  met: "bg-green-500/15 border-green-500/40 text-green-300",
  partial: "bg-yellow-500/15 border-yellow-500/40 text-yellow-300",
  not: "bg-red-500/15 border-red-500/40 text-red-300",
};

interface Family {
  id: string; name: string; abbr: string; count: number; desc: string;
}
const FAMILIES: Family[] = [
  { id:"3.1",  name:"Access Control",                    abbr:"AC", count:22, desc:"Limit system access to authorized users, processes, and devices. Control remote access, wireless, and mobile device use." },
  { id:"3.2",  name:"Awareness and Training",             abbr:"AT", count:3,  desc:"Ensure personnel are aware of security risks and training is provided for security-related duties." },
  { id:"3.3",  name:"Audit and Accountability",           abbr:"AU", count:9,  desc:"Create, protect, and retain system audit logs to enable monitoring, analysis, investigation, and reporting of unlawful activity." },
  { id:"3.4",  name:"Configuration Management",           abbr:"CM", count:9,  desc:"Establish and maintain baseline configurations and inventories of organizational systems and components." },
  { id:"3.5",  name:"Identification and Authentication",  abbr:"IA", count:11, desc:"Identify system users, processes, and devices and authenticate their identities before access." },
  { id:"3.6",  name:"Incident Response",                  abbr:"IR", count:3,  desc:"Establish an operational incident-handling capability including preparation, detection, analysis, containment, recovery, and response." },
  { id:"3.7",  name:"Maintenance",                        abbr:"MA", count:6,  desc:"Perform maintenance on organizational systems and provide controls on tools, techniques, and personnel for maintenance." },
  { id:"3.8",  name:"Media Protection",                   abbr:"MP", count:9,  desc:"Protect system media containing CUI, both paper and digital, during transport, use, sanitization, and disposal." },
  { id:"3.9",  name:"Personnel Security",                 abbr:"PS", count:2,  desc:"Screen individuals prior to authorizing access to systems containing CUI. Ensure CUI is protected during and after personnel actions." },
  { id:"3.10", name:"Physical Protection",                abbr:"PE", count:6,  desc:"Limit physical access to systems, equipment, and operating environments to authorized individuals." },
  { id:"3.11", name:"Risk Assessment",                    abbr:"RA", count:3,  desc:"Periodically assess the risk to operations, assets, and individuals resulting from CUI operations." },
  { id:"3.12", name:"Security Assessment",                abbr:"CA", count:4,  desc:"Periodically assess security controls to determine if they are effective. Develop and implement plans of action." },
  { id:"3.13", name:"System and Comms Protection",        abbr:"SC", count:16, desc:"Monitor, control, and protect organizational communications. Implement architectural designs, software development, and engineering principles." },
  { id:"3.14", name:"System and Information Integrity",   abbr:"SI", count:7,  desc:"Identify, report, and correct information system flaws. Protect from malicious code and monitor system security alerts." },
];

export default function NIST171Tracker() {
  const [statuses, setStatuses] = useState<Record<string, Status>>(
    Object.fromEntries(FAMILIES.map(f => [f.abbr, "not"]))
  );
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const setStatus = (abbr: string, s: Status) => setStatuses(prev => ({ ...prev, [abbr]: s }));
  const toggle = (abbr: string) => setExpanded(prev => ({ ...prev, [abbr]: !prev[abbr] }));

  const r = useMemo(() => {
    let totalPossible = 0;
    let totalScore = 0;
    const byFamily = FAMILIES.map(f => {
      const s = statuses[f.abbr];
      const possible = f.count;
      const score = s === "met" ? possible : s === "partial" ? possible * 0.5 : 0;
      totalPossible += possible;
      totalScore += score;
      return { ...f, s, score, possible, pct: Math.round((score / possible) * 100) };
    });
    const overallPct = Math.round((totalScore / totalPossible) * 100);
    const metFamilies = byFamily.filter(f => f.s === "met").length;
    const partialFamilies = byFamily.filter(f => f.s === "partial").length;
    const notFamilies = byFamily.filter(f => f.s === "not").length;
    return { byFamily, overallPct, totalScore, totalPossible, metFamilies, partialFamilies, notFamilies };
  }, [statuses]);

  const scoreColor = r.overallPct >= 80 ? "text-green-400" : r.overallPct >= 60 ? "text-yellow-400" : r.overallPct >= 40 ? "text-orange-400" : "text-red-400";
  const barColor = r.overallPct >= 80 ? "bg-green-400" : r.overallPct >= 60 ? "bg-yellow-400" : r.overallPct >= 40 ? "bg-orange-400" : "bg-red-400";

  const setAll = (s: Status) => setStatuses(Object.fromEntries(FAMILIES.map(f => [f.abbr, s])));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="NIST 800-171 Self-Assessment Tracker — CUI Compliance Score | Kojie Tools"
        description="Track your NIST SP 800-171 self-assessment across all 14 control families and 110 requirements. Calculate your compliance score, identify gaps, and prepare for CMMC Level 2 certification. Free."
        keywords="nist 800-171 self assessment, nist 800-171 score calculator, cmmc compliance calculator, cui compliance tracker, nist 800-171 gap analysis, cmmc level 2 assessment, nist 800-53 control families"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <ShieldCheck className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">NIST 800-171 Self-Assessment Tracker</h1>
              <p className="text-sm text-muted-foreground">110 requirements · 14 control families · CUI compliance score · CMMC Level 2 readiness</p>
            </div>
          </div>
          <div className="bg-card border border-emerald-500/15 rounded-xl p-3 flex gap-2 text-xs text-muted-foreground mt-3">
            <Info className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
            <span>NIST SP 800-171 protects Controlled Unclassified Information (CUI) in non-federal systems. All 110 requirements map directly to CMMC Level 2 practices. DoD CMMC assessment methodology (DoD-CMMC-M-001) uses the same 110-point scoring basis — each fully Met requirement = full credit, Partial = 50%, Not Met = 0. A score of ≥ 110 is required for DoD contracts handling CUI.</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2 bg-card border border-border rounded-xl p-4">
            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">Self-Assessment Score</p>
            <div className="flex items-baseline gap-2">
              <span className={`text-4xl font-mono font-black ${scoreColor}`}>{r.totalScore.toFixed(0)}</span>
              <span className="text-lg text-muted-foreground font-mono">/ {r.totalPossible} ({r.overallPct}%)</span>
            </div>
            <div className="mt-2 h-2 bg-border rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${r.overallPct}%` }} />
            </div>
          </div>
          {[
            { label: "Families Met", value: r.metFamilies, color: "text-green-400" },
            { label: "Families Partial", value: r.partialFamilies, color: "text-yellow-400" },
            { label: "Families Not Met", value: r.notFamilies, color: "text-red-400" },
          ].map(k => (
            <div key={k.label} className="bg-card border border-border rounded-xl p-4">
              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{k.label}</p>
              <p className={`text-3xl font-mono font-bold ${k.color}`}>{k.value}</p>
            </div>
          ))}
        </div>

        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setAll("met")} className="text-xs px-3 py-1.5 rounded-lg border border-green-500/30 bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors">Set All Met</button>
          <button onClick={() => setAll("partial")} className="text-xs px-3 py-1.5 rounded-lg border border-yellow-500/30 bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 transition-colors">Set All Partial</button>
          <button onClick={() => setAll("not")} className="text-xs px-3 py-1.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors">Reset All</button>
        </div>

        <div className="space-y-2">
          {r.byFamily.map(f => (
            <div key={f.abbr} className="bg-card border border-border rounded-xl overflow-hidden">
              <div className="flex items-center gap-3 p-4 cursor-pointer" onClick={() => toggle(f.abbr)}>
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <span className="text-xs font-mono font-bold text-emerald-400">{f.abbr}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold text-foreground">{f.id} {f.name}</p>
                    <span className="text-[13px] text-muted-foreground font-mono">{f.count} requirements</span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 h-1.5 bg-border rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${f.pct >= 100 ? "bg-green-400" : f.pct >= 50 ? "bg-yellow-400" : "bg-red-400"}`}
                        style={{ width: `${f.pct}%` }} />
                    </div>
                    <span className="text-xs font-mono text-muted-foreground shrink-0">{f.pct}%</span>
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {(["met", "partial", "not"] as Status[]).map(s => (
                    <button key={s} onClick={e => { e.stopPropagation(); setStatus(f.abbr, s); }}
                      className={`text-[13px] font-mono px-2 py-1 rounded border transition-colors ${f.s === s ? STATUS_COLORS[s] : "bg-background border-border text-muted-foreground hover:border-border"}`}>
                      {STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
                <button onClick={e => { e.stopPropagation(); toggle(f.abbr); }} className="text-muted-foreground shrink-0">
                  {expanded[f.abbr] ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
              {expanded[f.abbr] && (
                <div className="border-t border-border px-4 py-3 bg-background/30">
                  <p className="text-xs text-muted-foreground leading-relaxed">{f.desc}</p>
                  <p className="text-xs text-emerald-400/70 mt-2 font-mono">NIST SP 800-171r2 § {f.id} · {f.count} requirements · Maps to CMMC Level 2 practices</p>
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="bg-card border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-1.5">
          <p className="font-semibold text-foreground/80">Export / Next Steps</p>
          <p className="text-emerald-400/80"><strong>CMMC class scheduled: July 13–17, 2026.</strong> A preparation step toward formal assessment — not a certification.</p>
          <p>A DoD CMMC Level 2 assessment requires third-party assessment by a C3PAO (CMMC Third Party Assessor Organization). This self-assessment identifies gaps for remediation before that formal assessment. Scores below 110 points require a Plan of Action & Milestones (POA&M) submitted to the Supplier Performance Risk System (SPRS). NIST 800-172 provides enhanced requirements for CUI associated with critical programs and high-value assets — 35 additional practices beyond 800-171.</p>
          <p>For integration with Sovereign144 compliance verification, this score maps directly to the System Security Plan (SSP) control status table. GPCybersecurity.com provides the full 2800-tool red/blue/purple team framework mapped to each of these control families.</p>
        </div>
      </div>
    </div>
  );
}
