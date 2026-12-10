/**
 * ALARA Job Dose Budget Tracker
 *
 * Per-person annual dose math is at /alara-calculator. This tool tracks
 * COLLECTIVE dose for a job — workers × stay-time × dose-rate × entries against
 * an ALARA goal in person-mrem, with NRC-style action-level tiers (50/75/100%
 * of goal) and a defensible variance receipt.
 *
 * Per task:
 *   collective_dose (person-mrem) = workers × stay_time_hr × dose_rate_mrem_h × entries
 *
 * Job rollup:
 *   Σ collective per task → projected job dose
 *   accruals (actual electronic-dosimeter readouts entered daily) → actual to-date
 *   variance = (actual − projected_to_date) / projected_to_date
 *   Action levels (NRC RG 8.10 / DOE-STD-1098-2008 §1.5):
 *     ≤50% goal — green
 *     50–75% — yellow (review)
 *     75–100% — orange (ALARA review trigger)
 *     >100% — red (escalate, document overrun)
 *
 * Codes:
 *   10 CFR 20.1101(b)   NRC ALARA program requirement
 *   10 CFR 20.1201      Occupational annual TEDE limit (5 rem)
 *   10 CFR 835.1002     DOE ALARA implementation
 *   10 CFR 835.202      DOE annual occupational dose limits
 *   NRC RG 8.10         Operating philosophy for ALARA occupational exposure
 *   NRC RG 8.29         Risks from occupational radiation exposure (action-level rationale)
 *   DOE-STD-1098-2008 §1.5  ALARA process (planning, accruals, variance review)
 *   DOE G 441.1-1C      DOE ALARA implementation guide
 */
import { useState, useMemo } from "react";
import { Activity, Plus, Trash2, Download, Info, AlertTriangle, Printer } from "lucide-react";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { openNuclearReport, type NuclearReportConfig } from "@/lib/openNuclearReport";
import { emailCalcSheet } from "@/lib/emailCalcSheet";
import { toast } from "sonner";

const bg = "#080b0d";
const card = "#0f1316";
const cardDeep = "#0a0d10";
const fg = "#ffffff";
const muted = "rgba(255,255,255,0.72)";
const mutedHi = "rgba(255,255,255,0.88)";
const border = "rgba(255,255,255,0.08)";
const primary = "#00c8a0";
const gold = "#d4a843";
const violet = "#a78bfa";
const danger = "#ef6b6b";

interface Task {
  id: string;
  name: string;
  workers: number;
  stayHr: number;        // hr per worker per entry
  doseRateMremH: number; // mrem/h at the work location
  entries: number;       // total worker-entries planned
}
const newTask = (): Task => ({ id: Math.random().toString(36).slice(2, 9), name: "", workers: 1, stayHr: 1, doseRateMremH: 0, entries: 1 });

interface Accrual {
  id: string;
  date: string;     // ISO yyyy-mm-dd
  personMrem: number;
  note?: string;
}
const newAccrual = (): Accrual => ({ id: Math.random().toString(36).slice(2, 9), date: new Date().toISOString().slice(0, 10), personMrem: 0 });

function actionTier(pct: number): { label: string; color: string; trigger: string } {
  if (pct > 100) return { label: "RED · OVERRUN",  color: danger, trigger: "Document overrun, ALARA review by RP manager, regulator notification if dose-limit threatened" };
  if (pct >= 75) return { label: "ORANGE · REVIEW",color: gold,    trigger: "Mandatory ALARA review per RG 8.10 — re-baseline goal or implement additional controls" };
  if (pct >= 50) return { label: "YELLOW · WATCH", color: gold,    trigger: "Crew notification, review tools/methods/dose-rate at work face" };
  return                 { label: "GREEN · OK",     color: primary, trigger: "Within ALARA budget — continue work and monitor" };
}

export default function AlaraDoseBudget() {
  trackCalcUse("alara-dose-budget");

  const [jobId, setJobId] = useState("JOB-2026-014");
  const [jobName, setJobName] = useState("Hot Cell B-12 Cs-137 Source Removal");
  const [goalPersonMrem, setGoalPersonMrem] = useState(2500);     // job-level person-mrem goal
  const [crewSize, setCrewSize] = useState(8);
  const [startDate, setStartDate] = useState("2026-05-12");
  const [endDate, setEndDate] = useState("2026-05-30");
  const [percentComplete, setPercentComplete] = useState(35);    // % of job complete to-date

  const [tasks, setTasks] = useState<Task[]>([
    { id: "t1", name: "Source survey & characterization",     workers: 2, stayHr: 1.0, doseRateMremH: 50,  entries: 4  },
    { id: "t2", name: "Tooling installation",                  workers: 3, stayHr: 1.5, doseRateMremH: 40,  entries: 6  },
    { id: "t3", name: "Source extraction (lead-shielded cask)",workers: 2, stayHr: 0.5, doseRateMremH: 220, entries: 8  },
    { id: "t4", name: "Decon + closeout survey",               workers: 4, stayHr: 2.0, doseRateMremH: 15,  entries: 5  },
  ]);
  const updateTask = (id: string, patch: Partial<Task>) => setTasks(s => s.map(r => r.id === id ? { ...r, ...patch } : r));
  const removeTask = (id: string) => setTasks(s => s.filter(r => r.id !== id));
  const addTask    = () => setTasks(s => [...s, newTask()]);

  const [accruals, setAccruals] = useState<Accrual[]>([
    { id: "a1", date: "2026-05-12", personMrem: 95,  note: "Day 1 — survey crew" },
    { id: "a2", date: "2026-05-13", personMrem: 180, note: "Tooling crew, no extraction yet" },
    { id: "a3", date: "2026-05-14", personMrem: 240, note: "First extraction attempt — higher than expected dose rate" },
    { id: "a4", date: "2026-05-15", personMrem: 310, note: "Continued extraction; added shielding mid-shift" },
  ]);
  const updateAccrual = (id: string, patch: Partial<Accrual>) => setAccruals(s => s.map(r => r.id === id ? { ...r, ...patch } : r));
  const removeAccrual = (id: string) => setAccruals(s => s.filter(r => r.id !== id));
  const addAccrual    = () => setAccruals(s => [...s, newAccrual()]);

  // ── Per-task projection ─────────────────────────────────────────────────
  interface TaskRow { t: Task; collectiveMrem: number; pctOfGoal: number; }
  const taskRows: TaskRow[] = useMemo(() => tasks.map(t => {
    const collective = t.workers * t.stayHr * t.doseRateMremH * t.entries;
    return { t, collectiveMrem: collective, pctOfGoal: goalPersonMrem > 0 ? (collective / goalPersonMrem) * 100 : 0 };
  }), [tasks, goalPersonMrem]);

  const projectedJobDose = taskRows.reduce((s, r) => s + r.collectiveMrem, 0);
  const actualToDate     = accruals.reduce((s, a) => s + a.personMrem, 0);
  const projectedToDate  = projectedJobDose * (percentComplete / 100);
  const variancePct      = projectedToDate > 0 ? ((actualToDate - projectedToDate) / projectedToDate) * 100 : 0;
  const projectedFinal   = percentComplete > 0 ? actualToDate / (percentComplete / 100) : projectedJobDose;
  const pctOfGoal        = goalPersonMrem > 0 ? (actualToDate / goalPersonMrem) * 100 : 0;
  const projectedPctGoal = goalPersonMrem > 0 ? (projectedFinal / goalPersonMrem) * 100 : 0;
  const tier             = actionTier(pctOfGoal);
  const projectedTier    = actionTier(projectedPctGoal);

  // Per-worker average projection check vs 10 CFR 20.1201 (5000 mrem/yr)
  const perWorkerAvgFinal = crewSize > 0 ? projectedFinal / crewSize : 0;

  async function handlePrint(action: "print" | "email" = "print") {
    if (!(goalPersonMrem > 0)) { toast.error("Set an ALARA dose goal before printing."); return; }
    const cfg: NuclearReportConfig = {
      title:    "ALARA Job Dose Budget — Variance Analysis",
      subtitle: jobName || jobId || "Radiological Job",
      standard: "10 CFR 835.1002 · 10 CFR 20.1201 · 10 CFR 20.1101(b) · DOE-STD-1098-2008 §1.5 · NRC RG 8.10",
      date:    new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      purpose: `Job ${jobId || "—"}${startDate && endDate ? `  ·  ${startDate} → ${endDate}` : ""}`,
      inputs: [
        { label: "Job ID",           value: jobId   || "—" },
        { label: "Job Name",         value: jobName || "—" },
        { label: "Start Date",       value: startDate || "—" },
        { label: "End Date",         value: endDate   || "—" },
        { label: "Crew Size",        value: crewSize.toString(), unit: "workers" },
        { label: "ALARA Dose Goal",  value: goalPersonMrem.toFixed(1), unit: "person-mrem" },
        { label: "% Job Complete",   value: percentComplete.toString(), unit: "%" },
        { label: "Planned Tasks",    value: tasks.length.toString() },
        { label: "Accrual Entries",  value: accruals.length.toString() },
      ],
      calcChain: [
        {
          step:    "Planned Job Dose (task-level projection)",
          formula: "Σ (dose rate × workers × expected hours) per task",
          result:  `${projectedJobDose.toFixed(2)} person-mrem`,
        },
        {
          step:    "Actual-to-Date (ED accruals)",
          formula: "Σ individual accrual log entries",
          result:  `${actualToDate.toFixed(2)} person-mrem`,
        },
        {
          step:    "Projected Final at Current Pace",
          formula: `Actual × (100 / % complete) = ${actualToDate.toFixed(2)} × (100 / ${Math.max(1, percentComplete)})`,
          result:  `${projectedFinal.toFixed(2)} person-mrem`,
        },
        {
          step:    "Variance vs. ALARA Goal",
          formula: "(Projected Final − Goal) / Goal × 100",
          result:  `${variancePct.toFixed(1)}% variance · Current tier: ${tier.label} · Projected tier: ${projectedTier.label}`,
        },
        {
          step:    "Per-Worker Average (check vs. 10 CFR 20.1201)",
          formula: `Projected Final / crew size = ${projectedFinal.toFixed(2)} / ${crewSize}`,
          result:  `${perWorkerAvgFinal.toFixed(2)} mrem avg vs. 5,000 mrem/yr individual limit`,
        },
      ],
      results: [
        { label: "ALARA Dose Goal",       value: `${goalPersonMrem.toFixed(1)} person-mrem`, status: "INFO" as const },
        { label: "Planned (task sum)",    value: `${projectedJobDose.toFixed(2)} person-mrem`, status: projectedJobDose > goalPersonMrem * 1.2 ? "WARN" : "INFO" as const },
        { label: "Actual To-Date",        value: `${actualToDate.toFixed(2)} person-mrem`, status: "INFO" as const },
        { label: "Projected Final",       value: `${projectedFinal.toFixed(2)} person-mrem`, status: projectedFinal > goalPersonMrem ? "WARN" : "PASS" as const },
        { label: "Variance",              value: `${variancePct.toFixed(1)}%`, status: Math.abs(variancePct) > 50 ? "WARN" : Math.abs(variancePct) > 20 ? "INFO" : "PASS" as const },
        { label: "Current Dose Tier",     value: tier.label,         status: (tier.label === "ACTION" ? "FAIL" : tier.label === "INVEST" ? "WARN" : "INFO") as "FAIL" | "WARN" | "INFO" },
        { label: "Projected Final Tier",  value: projectedTier.label, status: (projectedTier.label === "ACTION" ? "FAIL" : projectedTier.label === "INVEST" ? "WARN" : "INFO") as "FAIL" | "WARN" | "INFO" },
        { label: "Per-Worker Average",    value: `${perWorkerAvgFinal.toFixed(2)} mrem`, status: perWorkerAvgFinal > 500 ? "WARN" : "PASS" as const, note: "vs. 5,000 mrem/yr limit (10 CFR 20.1201)" },
      ],
      findings: [
        projectedFinal > goalPersonMrem
          ? `OVER BUDGET: Projected ${projectedFinal.toFixed(1)} person-mrem exceeds ALARA goal of ${goalPersonMrem.toFixed(1)} person-mrem by ${variancePct.toFixed(1)}%. Engineering or schedule controls required.`
          : `Within ALARA budget: Projected ${projectedFinal.toFixed(1)} person-mrem vs. goal ${goalPersonMrem.toFixed(1)} (${variancePct.toFixed(1)}% variance).`,
        ...(tier.label === "ACTION" ? ["ACTION TIER: Job dose at or above ALARA action threshold. Engineering controls and RCM notification required before continuing."] : []),
        `Per-worker average: ${perWorkerAvgFinal.toFixed(2)} mrem projected. Verify no individual exceeds 5,000 mrem/yr total effective dose equivalent (10 CFR 20.1201).`,
      ],
      references: [
        "10 CFR 835.1002 — DOE ALARA dose goal requirements for planned exposures",
        "10 CFR 20.1201 — Annual occupational dose limits (5,000 mrem/yr TEDE)",
        "10 CFR 20.1101(b) — ALARA requirement; minimize doses commensurate with purpose",
        "DOE-STD-1098-2008 §1.5 — Radiological job planning, dose projections, and control",
        "DOE G 441.1-1C — Radiation Protection Programs Guide (job dose budget methodology)",
        "NRC RG 8.10 — Operating Philosophy for Maintaining Occupational Exposure ALARA",
      ],
    };
    if (action === "print") openNuclearReport(cfg);
    else await emailCalcSheet(cfg);
  }

  // ── Markdown report ─────────────────────────────────────────────────────
  const buildReport = async (): Promise<string> => {
    const blob = JSON.stringify({ jobId, jobName, goalPersonMrem, crewSize, startDate, endDate, percentComplete, tasks, accruals });
    const enc = new TextEncoder().encode(blob);
    const hash = await crypto.subtle.digest("SHA-256", enc);
    const sha = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
    const ts = new Date().toISOString();
    const L: string[] = [];
    L.push(`# ALARA Job Dose Budget — ${jobId}`);
    L.push(``);
    L.push(`**Job:** ${jobName}  `);
    L.push(`**Window:** ${startDate} → ${endDate} · ${percentComplete}% complete  `);
    L.push(`**Crew size:** ${crewSize} workers  `);
    L.push(`**ALARA goal:** ${goalPersonMrem} person-mrem  `);
    L.push(`**Date:** ${ts}  `);
    L.push(`**Input fingerprint (sha256):** \`${sha}\`  `);
    L.push(`**Generated by:** kojie.works · ALARA Dose Budget · v1.0`);
    L.push(``);
    L.push(`---`);
    L.push(``);
    L.push(`## 1. Task Projection`);
    L.push(``);
    L.push(`| Task | Workers | Stay (hr) | Dose-rate (mrem/h) | Entries | Collective (person-mrem) | % of goal |`);
    L.push(`|:---|---:|---:|---:|---:|---:|---:|`);
    taskRows.forEach(r => {
      L.push(`| ${r.t.name || "—"} | ${r.t.workers} | ${r.t.stayHr} | ${r.t.doseRateMremH} | ${r.t.entries} | ${r.collectiveMrem.toFixed(0)} | ${r.pctOfGoal.toFixed(1)}% |`);
    });
    L.push(`| **Total projected** | | | | | **${projectedJobDose.toFixed(0)}** | **${(projectedJobDose / goalPersonMrem * 100).toFixed(1)}%** |`);
    L.push(``);
    L.push(`## 2. Daily Accruals (electronic dosimeter readouts)`);
    L.push(``);
    L.push(`| Date | Person-mrem | Note |`);
    L.push(`|:---|---:|:---|`);
    accruals.forEach(a => L.push(`| ${a.date} | ${a.personMrem.toFixed(0)} | ${a.note ?? "—"} |`));
    L.push(`| **Actual to date** | **${actualToDate.toFixed(0)}** | |`);
    L.push(``);
    L.push(`## 3. Variance Analysis`);
    L.push(``);
    L.push(`| Metric | Value |`);
    L.push(`|:---|---:|`);
    L.push(`| ALARA goal | ${goalPersonMrem} person-mrem |`);
    L.push(`| Projected total job dose (a priori) | ${projectedJobDose.toFixed(0)} person-mrem |`);
    L.push(`| % complete | ${percentComplete}% |`);
    L.push(`| Projected dose to-date (linear) | ${projectedToDate.toFixed(0)} person-mrem |`);
    L.push(`| Actual dose to-date | ${actualToDate.toFixed(0)} person-mrem |`);
    L.push(`| Variance (actual − projected) / projected | ${variancePct >= 0 ? "+" : ""}${variancePct.toFixed(1)}% |`);
    L.push(`| Projected FINAL job dose (extrapolated) | ${projectedFinal.toFixed(0)} person-mrem |`);
    L.push(`| Projected % of goal at completion | ${projectedPctGoal.toFixed(1)}% |`);
    L.push(``);
    L.push(`## 4. Action Tier`);
    L.push(``);
    L.push(`**Current:** ${tier.label} (at ${pctOfGoal.toFixed(1)}% of goal) — ${tier.trigger}  `);
    L.push(`**Projected at job end:** ${projectedTier.label} (at ${projectedPctGoal.toFixed(1)}% of goal) — ${projectedTier.trigger}`);
    L.push(``);
    L.push(`## 5. Per-Worker Check vs 10 CFR 20.1201`);
    L.push(``);
    L.push(`Average projected per-worker final dose: **${perWorkerAvgFinal.toFixed(0)} mrem** (vs 5000 mrem/yr TEDE limit, vs ALARA admin ~ 500–1500 mrem/yr per RG 8.29).`);
    if (perWorkerAvgFinal > 1500) L.push(`> ⚠ Average projected per-worker dose exceeds 30% of annual limit — re-evaluate crew size and stay-time distribution.`);
    L.push(``);
    L.push(`## 6. Code Basis`);
    L.push(``);
    L.push(`- 10 CFR 20.1101(b) — NRC ALARA program requirement`);
    L.push(`- 10 CFR 20.1201 — annual occupational dose limit (5 rem TEDE)`);
    L.push(`- 10 CFR 835.1002 — DOE ALARA implementation`);
    L.push(`- 10 CFR 835.202 — DOE annual occupational dose limits`);
    L.push(`- NRC RG 8.10 — operating philosophy for ALARA occupational exposure`);
    L.push(`- NRC RG 8.29 — risks from occupational radiation exposure (action-level rationale)`);
    L.push(`- DOE-STD-1098-2008 §1.5 — ALARA process (planning, accruals, variance review)`);
    L.push(`- DOE G 441.1-1C — DOE ALARA implementation guide`);
    L.push(``);
    L.push(`---`);
    L.push(`*Generated by kojie.works · Verified AI Systems · Powered by Guardian Posse · Russellville, AR 72802*`);
    return L.join("\n");
  };
  const downloadReport = async () => {
    const md = await buildReport();
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `ALARA-Budget-${jobId}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div style={{ background: bg, color: fg, minHeight: "100vh", fontFamily: "'Raleway', sans-serif" }}>
      <SiteMeta
        title="ALARA Job Dose Budget Tracker — collective person-mrem vs goal | Kojie.works"
        description="Track collective worker dose against an ALARA goal across the life of a radiological job. NRC RG 8.10 action tiers (50/75/100%), variance vs projection, sha256-receipted Markdown report."
        path="/alara-dose-budget"
      />
      <main style={{ maxWidth: 1400, margin: "0 auto", padding: "44px 32px 80px" }}>
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "6px 14px", border: `1px solid ${border}`, background: cardDeep, borderRadius: 999, marginBottom: 18 }}>
            <Activity style={{ width: 13, height: 13, color: violet }} />
            <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: violet, letterSpacing: "0.18em", textTransform: "uppercase" }}>JOB-LEVEL ALARA · 10 CFR 20.1101(b) + 835.1002 · NRC RG 8.10</span>
          </div>
          <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 44, fontWeight: 600, margin: "0 0 10px", lineHeight: 1.15, letterSpacing: "-0.01em" }}>
            ALARA Job Dose Budget Tracker
          </h1>
          <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.55, margin: 0, maxWidth: 940 }}>
            Per-person annual dose lives at <span style={{ color: primary }}>/alara-calculator</span>. This is the <em style={{ color: gold }}>collective</em> view: a job-level ALARA goal in person-mrem, planned dose by task (workers × stay × dose-rate × entries), daily accruals from electronic dosimetry, variance vs projection, and the NRC RG 8.10 action-tier flag — with a sha256-receipted Markdown deliverable for the project record.
          </p>
        </div>

        {/* Job setup */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 18px" }}>1 · Job Setup</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 14 }}>
            <Field label="Job ID"><input value={jobId} onChange={e => setJobId(e.target.value)} style={inputStyle} data-testid="job-id" /></Field>
            <Field label="Description"><input value={jobName} onChange={e => setJobName(e.target.value)} style={inputStyle} /></Field>
            <Field label="ALARA goal (person-mrem)"><input type="number" value={goalPersonMrem} onChange={e => setGoalPersonMrem(+e.target.value || 0)} style={inputStyle} /></Field>
            <Field label="Crew size (workers)"><input type="number" value={crewSize} onChange={e => setCrewSize(+e.target.value || 0)} style={inputStyle} /></Field>
            <Field label="Start date"><input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} style={inputStyle} /></Field>
            <Field label="End date"><input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} style={inputStyle} /></Field>
            <Field label="% complete">
              <input type="number" min={0} max={100} value={percentComplete} onChange={e => setPercentComplete(Math.max(0, Math.min(100, +e.target.value || 0)))} style={inputStyle} />
            </Field>
          </div>
        </div>

        {/* Task table */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: 0 }}>2 · Planned Tasks (a priori projection)</h3>
            <button onClick={addTask} style={btnSecondary} data-testid="add-task"><Plus style={{ width: 14, height: 14 }} /> Add task</button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <div style={{ minWidth: 980 }}>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 1fr) 80px 80px 110px 80px 130px 80px 40px", gap: 8, padding: "8px 6px", borderBottom: `1px solid ${border}`, fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                <span>Task</span><span>Workers</span><span>Stay hr</span><span>Dose mrem/h</span><span>Entries</span><span>Collective p-mrem</span><span>% goal</span><span></span>
              </div>
              {taskRows.map(r => (
                <div key={r.t.id} style={{ display: "grid", gridTemplateColumns: "minmax(220px, 1fr) 80px 80px 110px 80px 130px 80px 40px", gap: 8, padding: "6px", borderBottom: `1px solid ${border}`, alignItems: "center" }}>
                  <input value={r.t.name} onChange={e => updateTask(r.t.id, { name: e.target.value })} placeholder="Task name" style={cellInput} data-testid={`task-${r.t.id}-name`} />
                  <input type="number" value={r.t.workers}        onChange={e => updateTask(r.t.id, { workers: +e.target.value || 0 })}        style={cellInput} />
                  <input type="number" step="0.1" value={r.t.stayHr}         onChange={e => updateTask(r.t.id, { stayHr: +e.target.value || 0 })}         style={cellInput} />
                  <input type="number" step="0.1" value={r.t.doseRateMremH}  onChange={e => updateTask(r.t.id, { doseRateMremH: +e.target.value || 0 })}  style={cellInput} />
                  <input type="number" value={r.t.entries}        onChange={e => updateTask(r.t.id, { entries: +e.target.value || 0 })}        style={cellInput} />
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: primary, fontWeight: 700 }}>{r.collectiveMrem.toFixed(0)}</span>
                  <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, color: r.pctOfGoal > 50 ? gold : muted }}>{r.pctOfGoal.toFixed(1)}%</span>
                  <button onClick={() => removeTask(r.t.id)} style={{ background: "transparent", border: "none", color: danger, cursor: "pointer", padding: 4 }}><Trash2 style={{ width: 14, height: 14 }} /></button>
                </div>
              ))}
              <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 1fr) 80px 80px 110px 80px 130px 80px 40px", gap: 8, padding: "10px 6px", alignItems: "center", background: cardDeep, marginTop: 6, borderRadius: 6 }}>
                <span style={{ fontSize: 12.5, color: gold, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700, gridColumn: "1 / 6" }}>Σ TOTAL PROJECTED</span>
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: gold, fontWeight: 700 }}>{projectedJobDose.toFixed(0)}</span>
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, color: gold }}>{(projectedJobDose / goalPersonMrem * 100).toFixed(1)}%</span>
              </div>
            </div>
          </div>
          <div style={{ marginTop: 12, padding: "10px 12px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, fontSize: 12.5, color: mutedHi, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.6 }}>
            <span style={{ color: gold }}>collective_dose (person-mrem) = </span>workers × stay_hr × dose_rate_mrem_h × entries
          </div>
        </div>

        {/* Accruals */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: 0 }}>3 · Daily Dose Accruals (electronic dosimetry)</h3>
            <button onClick={addAccrual} style={btnSecondary} data-testid="add-accrual"><Plus style={{ width: 14, height: 14 }} /> Add accrual</button>
          </div>
          <div style={{ overflowX: "auto" }}>
            <div style={{ minWidth: 700 }}>
              <div style={{ display: "grid", gridTemplateColumns: "150px 130px 1fr 40px", gap: 8, padding: "8px 6px", borderBottom: `1px solid ${border}`, fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                <span>Date</span><span>Person-mrem</span><span>Note</span><span></span>
              </div>
              {accruals.map(a => (
                <div key={a.id} style={{ display: "grid", gridTemplateColumns: "150px 130px 1fr 40px", gap: 8, padding: "6px", borderBottom: `1px solid ${border}`, alignItems: "center" }}>
                  <input type="date" value={a.date}     onChange={e => updateAccrual(a.id, { date: e.target.value })}            style={cellInput} />
                  <input type="number" value={a.personMrem} onChange={e => updateAccrual(a.id, { personMrem: +e.target.value || 0 })} style={cellInput} />
                  <input value={a.note ?? ""}            onChange={e => updateAccrual(a.id, { note: e.target.value })}            style={cellInput} />
                  <button onClick={() => removeAccrual(a.id)} style={{ background: "transparent", border: "none", color: danger, cursor: "pointer", padding: 4 }}><Trash2 style={{ width: 14, height: 14 }} /></button>
                </div>
              ))}
              <div style={{ display: "grid", gridTemplateColumns: "150px 130px 1fr 40px", gap: 8, padding: "10px 6px", background: cardDeep, marginTop: 6, borderRadius: 6, alignItems: "center" }}>
                <span style={{ fontSize: 12.5, color: gold, fontFamily: "'JetBrains Mono', monospace", fontWeight: 700 }}>Σ ACTUAL TO DATE</span>
                <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 13, color: gold, fontWeight: 700 }}>{actualToDate.toFixed(0)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Verdict cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 16, marginBottom: 22 }}>
          <VerdictCard label="ACTUAL · % OF GOAL"     big={`${pctOfGoal.toFixed(1)}%`}                                sub={`${actualToDate.toFixed(0)} / ${goalPersonMrem} person-mrem`}                                          tone={tier.color} />
          <VerdictCard label="VARIANCE VS PROJECTED"  big={`${variancePct >= 0 ? "+" : ""}${variancePct.toFixed(1)}%`} sub={`actual ${actualToDate.toFixed(0)} vs projected ${projectedToDate.toFixed(0)} (linear @ ${percentComplete}%)`} tone={Math.abs(variancePct) > 20 ? gold : primary} />
          <VerdictCard label="PROJECTED FINAL"        big={`${projectedFinal.toFixed(0)}`}                            sub={`extrapolated · ${projectedPctGoal.toFixed(1)}% of goal`}                                              tone={projectedTier.color} />
          <VerdictCard label="ACTION TIER"            big={tier.label.split(" ")[0]}                                  sub={tier.trigger.length > 60 ? tier.trigger.slice(0, 58) + "…" : tier.trigger}                            tone={tier.color} />
        </div>

        {/* Action-tier detail */}
        <div style={{ background: cardDeep, border: `1px solid ${tier.color}`, borderRadius: 14, padding: "20px 24px", marginBottom: 22 }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
            <AlertTriangle style={{ width: 22, height: 22, color: tier.color, flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: tier.color, fontWeight: 700, letterSpacing: "0.1em", marginBottom: 6 }}>{tier.label} — at {pctOfGoal.toFixed(1)}% of goal</div>
              <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.55, margin: 0 }}>{tier.trigger}</p>
              <p style={{ fontSize: 13, color: muted, marginTop: 8, fontFamily: "'JetBrains Mono', monospace" }}>Projected at job end: <span style={{ color: projectedTier.color, fontWeight: 700 }}>{projectedTier.label}</span> ({projectedPctGoal.toFixed(1)}% of goal)</p>
            </div>
          </div>
        </div>

        {/* Per-worker check */}
        <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "20px 24px", marginBottom: 22 }}>
          <div style={{ fontSize: 12.5, color: muted, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.1em", marginBottom: 10 }}>PER-WORKER CHECK · 10 CFR 20.1201</div>
          <div style={{ fontSize: 14, color: fg, lineHeight: 1.7 }}>
            Avg projected per-worker dose: <span style={{ color: perWorkerAvgFinal > 1500 ? danger : perWorkerAvgFinal > 500 ? gold : primary, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace" }}>{perWorkerAvgFinal.toFixed(0)} mrem</span>
            &nbsp;· vs annual TEDE limit <span style={{ fontFamily: "'JetBrains Mono', monospace", color: mutedHi }}>5000 mrem</span>
            &nbsp;· vs ALARA admin tier-2 <span style={{ fontFamily: "'JetBrains Mono', monospace", color: mutedHi }}>1500 mrem</span> (RG 8.29 30%)
            &nbsp;· vs ALARA admin tier-1 <span style={{ fontFamily: "'JetBrains Mono', monospace", color: mutedHi }}>500 mrem</span> (RG 8.29 10%)
          </div>
        </div>

        {/* Export */}
        <div style={{ background: cardDeep, border: `1px solid ${gold}`, borderRadius: 14, padding: "22px 26px", marginBottom: 22, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 280 }}>
            <h3 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 600, margin: "0 0 6px", color: gold }}>4 · Export Math-Receipted ALARA Variance Report</h3>
            <p style={{ fontSize: 13, color: mutedHi, margin: 0, lineHeight: 1.55 }}>
              Markdown deliverable: job setup, planned task projection (with per-task collective and % of goal), daily accrual ledger, variance analysis, action tier flag, per-worker check vs 10 CFR 20.1201, code basis — sha256-fingerprinted on inputs.
            </p>
          </div>
          <button onClick={() => handlePrint()} style={{ ...btnPrimary, background: "#0f172a", border: "1px solid #334155" }} data-testid="print-budget"><Printer style={{ width: 16, height: 16 }} /> Print Calc Sheet</button>
          <button onClick={() => handlePrint("email")} style={{ ...btnPrimary, background: "#1d4ed8", border: "1px solid #1e40af", marginLeft: 8 }} data-testid="email-budget">✉ Email</button>
          <button onClick={downloadReport} style={btnPrimary} data-testid="download-budget"><Download style={{ width: 16, height: 16 }} /> Download .md report</button>
        </div>

        {/* Code basis */}
        <div style={{ padding: "20px 24px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 12 }}>
          <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.14em", marginBottom: 12, fontWeight: 700 }}>CODE BASIS · MATH-RECEIPTED</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 10, fontSize: 12.5, color: mutedHi, lineHeight: 1.55 }}>
            <Cite code="10 CFR 20.1101(b)" what="NRC ALARA program requirement" />
            <Cite code="10 CFR 20.1201"    what="Annual occupational dose limit (5 rem TEDE)" />
            <Cite code="10 CFR 835.1002"   what="DOE ALARA implementation" />
            <Cite code="10 CFR 835.202"    what="DOE annual occupational dose limits" />
            <Cite code="NRC RG 8.10"       what="ALARA operating philosophy (action-tier basis)" />
            <Cite code="NRC RG 8.29"       what="Risks from occupational radiation (10/30% admin tiers)" />
            <Cite code="DOE-STD-1098-2008 §1.5" what="ALARA process (planning, accruals, variance review)" />
            <Cite code="DOE G 441.1-1C"    what="DOE ALARA implementation guide" />
          </div>
          <div style={{ marginTop: 14, padding: "10px 12px", background: card, border: `1px solid ${border}`, borderRadius: 8, display: "flex", alignItems: "flex-start", gap: 10 }}>
            <Info style={{ width: 14, height: 14, color: violet, flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.55, margin: 0 }}>
              <span style={{ color: violet, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em" }}>NOTE · </span>
              The 50/75/100% action tiers reflect a typical site-implementation of NRC RG 8.10 ALARA program — confirm thresholds against your facility's RP procedure (some sites use 25/50/75/100, others use task-specific budgets). Linear-completion projection assumes uniform dose accrual rate; for front-loaded or back-loaded campaigns, the projected-final extrapolation will under- or over-shoot until the % complete catches up.
              For per-person annual dose summaries (one worker, multi-location, multi-month), use <span style={{ color: primary }}>/alara-calculator</span>.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: "block", fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}
function VerdictCard({ label, big, sub, tone }: { label: string; big: string; sub: string; tone: string }) {
  return (
    <div style={{ padding: "20px 22px", background: cardDeep, border: `1px solid ${tone}`, borderRadius: 12 }}>
      <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.14em", fontWeight: 700, color: tone, marginBottom: 10 }}>{label}</div>
      <div style={{ fontSize: 28, fontFamily: "'Cormorant Garamond', serif", color: tone, fontWeight: 600, marginBottom: 6 }}>{big}</div>
      <div style={{ fontSize: 12.5, color: mutedHi, fontFamily: "'JetBrains Mono', monospace" }}>{sub}</div>
    </div>
  );
}
function Cite({ code, what }: { code: string; what: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: gold, fontWeight: 600 }}>{code}</span>
      <span style={{ fontSize: 12.5, color: mutedHi }}>{what}</span>
    </div>
  );
}
const inputStyle: React.CSSProperties = { width: "100%", padding: "9px 12px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8, color: fg, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", outline: "none" };
const cellInput: React.CSSProperties = { width: "100%", padding: "5px 7px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 6, color: fg, fontSize: 13, fontFamily: "'JetBrains Mono', monospace", outline: "none" };
const btnPrimary: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 22px", background: gold, color: "#000", border: "none", borderRadius: 10, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", cursor: "pointer" };
const btnSecondary: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", background: cardDeep, color: primary, border: `1px solid ${primary}`, borderRadius: 8, fontFamily: "'JetBrains Mono', monospace", fontSize: 12.5, fontWeight: 700, letterSpacing: "0.08em", cursor: "pointer" };
