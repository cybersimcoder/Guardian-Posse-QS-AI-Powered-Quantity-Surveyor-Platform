import { useRoute } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer, ArrowLeft, FileText, CheckCircle2, XCircle, BarChart2, Zap, ShieldAlert, Activity, TrendingUp, Trash2, Info } from "lucide-react";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

interface Project { id: number; name: string; description?: string; location?: string; status?: string; }
interface CalcSession {
  id: number; tool: string; toolLabel: string | null; sessionLabel: string | null;
  inputs: Record<string, any>; outputs: Record<string, any>;
  createdAt: string; userEmail: string | null;
}

const SECTION_MAP: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  "dcgl-calculator":         { label: "DCGL — Derived Concentration Guideline",     icon: Activity,   color: "#00ffc8" },
  "wrs-calculator":          { label: "WRS — Wilcoxon Rank-Sum Test",               icon: BarChart2,  color: "#00ffc8" },
  "sign-test-calculator":    { label: "Sign Test — Statistical Survey",             icon: BarChart2,  color: "#00ffc8" },
  "evm-calculator":          { label: "EVM — Earned Value Management",              icon: TrendingUp, color: "#60a5fa" },
  "s-curve-generator":       { label: "S-Curve — Schedule Performance",             icon: TrendingUp, color: "#60a5fa" },
  "alara-calculator":        { label: "ALARA — Dose Optimization",                  icon: ShieldAlert,color: "#a78bfa" },
  "arc-flash-calculator":    { label: "Arc Flash — Incident Energy Analysis",       icon: Zap,        color: "#fb923c" },
  "fault-current-calculator":{ label: "Fault Current — Short-Circuit Analysis",    icon: Zap,        color: "#fb923c" },
};

const SECTION_GROUPS = [
  { key: "marssim",    title: "MARSSIM Final Status Survey",           tools: ["dcgl-calculator", "wrs-calculator", "sign-test-calculator"],      cite: "NUREG-1575 Rev. 1 / NUREG-1757 Vol. 2" },
  { key: "controls",  title: "Project Controls — EVM & Schedule",      tools: ["evm-calculator", "s-curve-generator"],                            cite: "ANSI/PMI 99-001-2021 / EIA-748" },
  { key: "alara",     title: "Radiological Dose Control (ALARA)",      tools: ["alara-calculator"],                                               cite: "10 CFR 20.1101 / NRC Reg. Guide 8.8" },
  { key: "electrical",title: "Electrical Safety",                      tools: ["arc-flash-calculator", "fault-current-calculator"],               cite: "NFPA 70E 2024 / IEEE 1584-2018" },
];

function fmt(v: any): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return isNaN(v) ? "—" : v.toLocaleString();
  return String(v);
}

function PassBadge({ pass }: { pass: boolean | undefined }) {
  if (pass === undefined) return null;
  return pass
    ? <span className="report-pass"><CheckCircle2 className="rp-icon" /> PASS</span>
    : <span className="report-fail"><XCircle className="rp-icon" /> FAIL</span>;
}

function SessionCard({ s, onDelete }: { s: CalcSession; onDelete: (id: number) => void }) {
  const meta = SECTION_MAP[s.tool];
  const pass = s.outputs.pass as boolean | undefined;
  const note = s.outputs.engineeringNote as string | undefined;
  const date = new Date(s.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

  const inputPairs  = Object.entries(s.inputs).filter(([, v]) => v !== null && v !== undefined && !Array.isArray(v) && typeof v !== "object");
  const outputPairs = Object.entries(s.outputs).filter(([k, v]) => k !== "pass" && k !== "engineeringNote" && v !== null && v !== undefined && !Array.isArray(v) && typeof v !== "object");

  return (
    <div className="session-card">
      <div className="session-card-header">
        <div style={{ flex: 1 }}>
          <div className="session-tool">{s.toolLabel ?? meta?.label ?? s.tool}</div>
          {s.sessionLabel && <div className="session-label">{s.sessionLabel}</div>}
          <div className="session-meta">{date}{s.userEmail ? ` · ${s.userEmail}` : ""}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          {pass !== undefined && <PassBadge pass={pass} />}
          <button
            onClick={() => onDelete(s.id)}
            title="Remove from report"
            className="no-print"
            style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted-foreground)", padding: "0.2rem", borderRadius: "0.25rem", lineHeight: 1, opacity: 0.5 }}
            onMouseEnter={e => (e.currentTarget.style.opacity = "1")}
            onMouseLeave={e => (e.currentTarget.style.opacity = "0.5")}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
          </button>
        </div>
      </div>

      {note && (
        <div style={{ margin: "0.5rem 0 0.75rem", padding: "0.6rem 0.75rem", borderRadius: "0.5rem", background: "rgba(0,255,200,0.04)", borderLeft: "2px solid rgba(0,255,200,0.35)", fontSize: "0.68rem", lineHeight: 1.6, color: "var(--muted-foreground)" }}>
          <span style={{ fontWeight: 700, color: "#00ffc8", fontSize: "0.6rem", textTransform: "uppercase", letterSpacing: "0.1em", display: "block", marginBottom: "0.25rem" }}>Engineering Interpretation</span>
          {note}
        </div>
      )}

      <div className="session-tables">
        {inputPairs.length > 0 && (
          <table className="data-table">
            <thead><tr><th colSpan={2}>Inputs</th></tr></thead>
            <tbody>
              {inputPairs.map(([k, v]) => (
                <tr key={k}><td className="key">{k}</td><td>{fmt(v)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        {outputPairs.length > 0 && (
          <table className="data-table">
            <thead><tr><th colSpan={2}>Results</th></tr></thead>
            <tbody>
              {outputPairs.map(([k, v]) => (
                <tr key={k}><td className="key">{k}</td><td className={k.toLowerCase().includes("cpi") || k.toLowerCase().includes("spi") ? "mono" : ""}>{fmt(v)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default function ProjectReport() {
  const [, params] = useRoute("/projects/:id/report");
  const id = params?.id ?? "";
  const qc = useQueryClient();

  const { data: project } = useQuery<Project>({
    queryKey: [`project-${id}`],
    queryFn: () => fetch(`${API_BASE}/api/projects/${id}`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!id,
  });

  const { data: sessions = [], isLoading } = useQuery<CalcSession[]>({
    queryKey: [`report-sessions-${id}`],
    queryFn: () => fetch(`${API_BASE}/api/calc-sessions?projectId=${id}`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!id,
  });

  async function handleDelete(sessionId: number) {
    if (!confirm("Remove this entry from the report?")) return;
    await fetch(`${API_BASE}/api/calc-sessions/${sessionId}?projectId=${id}`, { method: "DELETE", headers: apiHeaders() });
    qc.invalidateQueries({ queryKey: [`report-sessions-${id}`] });
  }

  const grouped = Object.fromEntries(
    sessions.reduce((acc, s) => {
      const group = SECTION_GROUPS.find(g => g.tools.includes(s.tool));
      if (!group) return acc;
      const arr = acc.get(group.key) ?? [];
      arr.push(s);
      acc.set(group.key, arr);
      return acc;
    }, new Map<string, CalcSession[]>())
  );

  const reportDate = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: #fff !important; color: #000 !important; }
          .report-page { padding: 0 !important; background: #fff !important; }
          .report-section { page-break-inside: avoid; }
          .session-card { page-break-inside: avoid; border: 1px solid #ccc !important; }
        }

        .report-page { font-family: 'Inter', system-ui, sans-serif; background: var(--background); color: var(--foreground); min-height: 100vh; padding: 2rem 1.5rem; max-width: 900px; margin: 0 auto; }
        .report-header { border-bottom: 2px solid var(--border); padding-bottom: 1.5rem; margin-bottom: 2rem; }
        .report-logo { font-size: 0.65rem; letter-spacing: 0.15em; color: var(--muted-foreground); text-transform: uppercase; margin-bottom: 0.5rem; }
        .report-title { font-size: 1.5rem; font-weight: 800; color: var(--foreground); margin-bottom: 0.25rem; }
        .report-meta { font-size: 0.75rem; color: var(--muted-foreground); display: flex; gap: 1.5rem; flex-wrap: wrap; margin-top: 0.5rem; }
        .report-meta span { display: flex; align-items: center; gap: 0.3rem; }

        .section-group { margin-bottom: 2.5rem; }
        .section-title { font-size: 0.75rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #00ffc8; border-bottom: 1px solid var(--border); padding-bottom: 0.5rem; margin-bottom: 1rem; display: flex; justify-content: space-between; align-items: baseline; }
        .section-cite { font-size: 0.6rem; letter-spacing: 0; text-transform: none; color: var(--muted-foreground); font-weight: 400; }

        .session-card { background: var(--card); border: 1px solid var(--border); border-radius: 0.75rem; padding: 1rem 1.25rem; margin-bottom: 0.75rem; }
        .session-card-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.75rem; }
        .session-tool { font-size: 0.8rem; font-weight: 700; color: var(--foreground); }
        .session-label { font-size: 0.75rem; color: var(--muted-foreground); margin-top: 0.1rem; }
        .session-meta { font-size: 0.65rem; color: var(--muted-foreground); margin-top: 0.25rem; }

        .report-pass { display: flex; align-items: center; gap: 0.35rem; font-size: 0.75rem; font-weight: 700; color: #00ffc8; white-space: nowrap; }
        .report-fail { display: flex; align-items: center; gap: 0.35rem; font-size: 0.75rem; font-weight: 700; color: #f87171; white-space: nowrap; }
        .rp-icon { width: 0.9rem; height: 0.9rem; flex-shrink: 0; }

        .session-tables { display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem; }
        @media (max-width: 600px) { .session-tables { grid-template-columns: 1fr; } }

        .data-table { width: 100%; border-collapse: collapse; font-size: 0.7rem; }
        .data-table th { text-align: left; font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted-foreground); padding: 0.25rem 0.5rem; border-bottom: 1px solid var(--border); }
        .data-table td { padding: 0.25rem 0.5rem; border-bottom: 1px solid var(--border)/30; vertical-align: top; }
        .data-table td.key { color: var(--muted-foreground); width: 45%; }
        .data-table td.mono { font-family: monospace; }
        .data-table tr:last-child td { border-bottom: none; }

        .empty-section { font-size: 0.75rem; color: var(--muted-foreground); padding: 0.75rem 0; font-style: italic; }
        .no-sessions { text-align: center; padding: 3rem 1rem; color: var(--muted-foreground); }

        .actions-bar { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 2rem; }
        .btn-back { display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; color: var(--muted-foreground); text-decoration: none; padding: 0.4rem 0.75rem; border-radius: 0.5rem; border: 1px solid var(--border); transition: color 0.15s; }
        .btn-back:hover { color: var(--foreground); }
        .btn-print { display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; font-weight: 600; color: #000; background: #00ffc8; padding: 0.4rem 1rem; border-radius: 0.5rem; border: none; cursor: pointer; margin-left: auto; transition: opacity 0.15s; }
        .btn-print:hover { opacity: 0.85; }

        .report-footer { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid var(--border); font-size: 0.65rem; color: var(--muted-foreground); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem; }

        .summary-table-wrap { margin-bottom: 2.5rem; }
        .summary-table { width: 100%; border-collapse: collapse; font-size: 0.72rem; }
        .summary-table th { text-align: left; font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted-foreground); padding: 0.4rem 0.75rem; border-bottom: 2px solid var(--border); background: var(--card); }
        .summary-table td { padding: 0.4rem 0.75rem; border-bottom: 1px solid var(--border); vertical-align: middle; }
        .summary-table tr:last-child td { border-bottom: none; }
        .summary-table tr:nth-child(even) td { background: rgba(255,255,255,0.02); }
        .s-pass { color: #00ffc8; font-weight: 700; }
        .s-fail { color: #f87171; font-weight: 700; }
        .s-na   { color: var(--muted-foreground); }

        .cert-block { margin-top: 3rem; border: 1px solid var(--border); border-radius: 0.75rem; padding: 1.25rem; background: var(--card); page-break-inside: avoid; }
        .cert-title { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted-foreground); margin-bottom: 1rem; }
        .cert-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; }
        .cert-field { border-top: 1px solid var(--border); padding-top: 0.4rem; font-size: 0.7rem; color: var(--muted-foreground); }
        .cert-field-label { font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 0.75rem; }
      `}</style>

      <div className="report-page">
        {/* Action bar — hidden on print */}
        <div className="actions-bar no-print">
          <a href={`${(import.meta.env.BASE_URL ?? "").replace(/\/$/, "")}/projects/${id}`} className="btn-back">
            <ArrowLeft style={{ width: "0.9rem", height: "0.9rem" }} />
            Back to Project
          </a>
          <button className="btn-print" onClick={() => window.print()}>
            <Printer style={{ width: "0.9rem", height: "0.9rem" }} />
            Print / Export PDF
          </button>
        </div>

        {/* Report Header */}
        <div className="report-header">
          <div className="report-logo">Guardian Posse Federal · Guardian Posse, LLC · Russellville, AR 72801</div>
          <div className="report-title">
            <FileText style={{ display: "inline", width: "1.1rem", height: "1.1rem", marginRight: "0.4rem", verticalAlign: "middle" }} />
            {project?.name ?? `Project #${id}`} — Calculation Summary Report
          </div>
          <div className="report-meta">
            <span>Report Date: {reportDate}</span>
            {project?.location && <span>Location: {project.location}</span>}
            {project?.status && <span>Status: {project.status}</span>}
            <span>Sessions: {sessions.length}</span>
          </div>
        </div>

        {isLoading && <div className="no-sessions">Loading saved calculations…</div>}

        {!isLoading && sessions.length === 0 && (
          <div className="no-sessions">
            <FileText style={{ width: "2rem", height: "2rem", margin: "0 auto 0.75rem", opacity: 0.3 }} />
            <p>No saved calculations for this project yet.</p>
            <p style={{ fontSize: "0.75rem", marginTop: "0.5rem" }}>Save results from Kojie Tools calculators to generate a report.</p>
          </div>
        )}

        {/* ── Summary Table ─────────────────────────────────────────────────── */}
        {!isLoading && sessions.length > 0 && (
          <div className="summary-table-wrap report-section">
            <div className="section-title">
              Calculation Summary
              <span className="section-cite">{sessions.length} session{sessions.length !== 1 ? "s" : ""} saved</span>
            </div>
            <table className="summary-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Tool</th>
                  <th>Session Label</th>
                  <th>Date</th>
                  <th>Analyst</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s, i) => {
                  const pass = s.outputs.pass as boolean | undefined;
                  const meta = SECTION_MAP[s.tool];
                  return (
                    <tr key={s.id}>
                      <td style={{ color: "var(--muted-foreground)" }}>{i + 1}</td>
                      <td>{s.toolLabel ?? meta?.label ?? s.tool}</td>
                      <td style={{ color: "var(--muted-foreground)" }}>{s.sessionLabel ?? "—"}</td>
                      <td style={{ fontFamily: "monospace", fontSize: "0.65rem" }}>{new Date(s.createdAt).toLocaleDateString()}</td>
                      <td style={{ color: "var(--muted-foreground)" }}>{s.userEmail ?? "—"}</td>
                      <td>
                        {pass === true  && <span className="s-pass">PASS</span>}
                        {pass === false && <span className="s-fail">FAIL</span>}
                        {pass === undefined && <span className="s-na">N/A</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!isLoading && sessions.length > 0 && SECTION_GROUPS.map(group => {
          const groupSessions = grouped[group.key] ?? [];
          if (groupSessions.length === 0) return null;
          return (
            <div key={group.key} className="section-group report-section">
              <div className="section-title">
                {group.title}
                <span className="section-cite">{group.cite}</span>
              </div>
              {groupSessions.map(s => <SessionCard key={s.id} s={s} onDelete={handleDelete} />)}
            </div>
          );
        })}

        {/* Uncategorized sessions */}
        {!isLoading && (() => {
          const categorized = SECTION_GROUPS.flatMap(g => g.tools);
          const others = sessions.filter(s => !categorized.includes(s.tool));
          if (others.length === 0) return null;
          return (
            <div className="section-group report-section">
              <div className="section-title">Other Calculations</div>
              {others.map(s => <SessionCard key={s.id} s={s} onDelete={handleDelete} />)}
            </div>
          );
        })()}

        {/* ── Certification Block ────────────────────────────────────────────── */}
        {sessions.length > 0 && (
          <div className="cert-block report-section">
            <div className="cert-title">Report Certification &amp; Review Sign-Off</div>
            <p style={{ fontSize: "0.7rem", color: "var(--muted-foreground)", marginBottom: "1.25rem", lineHeight: 1.6 }}>
              I certify that the calculations presented in this report were performed in accordance with the referenced regulatory guidance,
              that all inputs are representative of actual field conditions, and that the results have been independently reviewed for correctness.
            </p>
            <div className="cert-grid">
              <div>
                <div className="cert-field-label">Prepared by (print)</div>
                <div className="cert-field">&nbsp;</div>
              </div>
              <div>
                <div className="cert-field-label">Signature</div>
                <div className="cert-field">&nbsp;</div>
              </div>
              <div>
                <div className="cert-field-label">Title / Qualification</div>
                <div className="cert-field">&nbsp;</div>
              </div>
              <div>
                <div className="cert-field-label">Date</div>
                <div className="cert-field">&nbsp;</div>
              </div>
              <div>
                <div className="cert-field-label">Reviewed by (print)</div>
                <div className="cert-field">&nbsp;</div>
              </div>
              <div>
                <div className="cert-field-label">Reviewer Signature</div>
                <div className="cert-field">&nbsp;</div>
              </div>
            </div>
          </div>
        )}

        <div className="report-footer">
          <span>Kojie.works powered by Guardian Posse · Guardian Posse Federal · Guardian Posse, LLC</span>
          <span>Prepared by: Robert A. Collins, PE-in-Training · Russellville, AR 72801 · kojie@guardianposse.com</span>
        </div>
      </div>
    </>
  );
}
