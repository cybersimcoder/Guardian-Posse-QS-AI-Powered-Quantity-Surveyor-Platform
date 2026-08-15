/**
 * TaxIntelligence.tsx — Financial Intelligence & Tax Reduction Engine
 *
 * Bridges financial documents (P&L, balance sheets, etc.) with federal IRC
 * codes and Arkansas state tax regulations to produce a structured tax-
 * reduction brief for S-Corp + LLC holding company structures.
 *
 * Routes to: POST /api/legal-verify/tax-intelligence
 */

import { useState, useCallback, useEffect } from "react";
import { Link } from "wouter";
import {
  Upload, FileText, Loader2, ShieldCheck, ArrowLeft, Download,
  DollarSign, TrendingDown, Building2, Scale, BookOpen, Zap,
  ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, Star,
  BarChart2, Landmark, Calculator, Clock, RefreshCw, Info,
  Package, Home, Car, Briefcase, PiggyBank, Receipt, History,
} from "lucide-react";
import Header from "@/components/Header";
import { API_BASE } from "@/lib/api";

// ── US States ─────────────────────────────────────────────────────────────────

const US_STATES = [
  "Alabama","Alaska","Arizona","Arkansas","California","Colorado","Connecticut",
  "Delaware","Florida","Georgia","Hawaii","Idaho","Illinois","Indiana","Iowa",
  "Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan",
  "Minnesota","Mississippi","Missouri","Montana","Nebraska","Nevada",
  "New Hampshire","New Jersey","New Mexico","New York","North Carolina",
  "North Dakota","Ohio","Oklahoma","Oregon","Pennsylvania","Rhode Island",
  "South Carolina","South Dakota","Tennessee","Texas","Utah","Vermont",
  "Virginia","Washington","West Virginia","Wisconsin","Wyoming",
  "District of Columbia",
];

// ── History run (list view) ───────────────────────────────────────────────────

interface HistoryRun {
  id: number;
  filename: string | null;
  entity_type: string | null;
  state: string | null;
  gross_revenue: string | null;
  net_income: string | null;
  potential_savings: string | null;
  effective_rate: string | null;
  analysis_model: string | null;
  created_at: string;
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface TaxStrategy {
  title: string;
  description: string;
  estimatedSavings: string;
  difficulty: "EASY" | "MODERATE" | "COMPLEX";
  urgency: "IMMEDIATE" | "QUARTERLY" | "ANNUAL";
  irsCode?: string;
  arCode?: string;
}

interface AssetCategory {
  category: string;
  icon: string;
  description: string;
  taxBenefit: string;
  relevantCode: string;
  estimatedDeduction: string;
  notes: string;
}

interface EntityRecommendation {
  finding: string;
  action: string;
  impact: string;
  priority: "HIGH" | "MEDIUM" | "LOW";
}

interface TaxBrief {
  executiveSummary: string;
  taxableIncomeEstimate: string;
  potentialAnnualSavings: string;
  effectiveRateEstimate: string;
  entityAnalysis: {
    sCorpAssessment: string;
    llcHoldingAssessment: string;
    intercompanyOpportunities: string[];
    recommendations: EntityRecommendation[];
  };
  federalStrategies: TaxStrategy[];
  arkansasStrategies: TaxStrategy[];
  assetBreakdown: AssetCategory[];
  taxBreakPurchases: {
    item: string;
    estimatedCost: string;
    deductionType: string;
    taxSavingsEstimate: string;
    irsCode: string;
    deadline: string;
  }[];
  retirementStrategies: {
    plan: string;
    maxContribution: string;
    taxSavingsEstimate: string;
    notes: string;
  }[];
  immediateActions: { action: string; deadline: string; impact: string }[];
  regulatoryBasis: { code: string; title: string; relevance: string }[];
  disclaimer: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve((reader.result as string).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function difficultyMeta(d: string) {
  if (d === "EASY")     return { label: "Easy",     cls: "text-emerald-400 border-emerald-500/30 bg-emerald-500/08" };
  if (d === "MODERATE") return { label: "Moderate", cls: "text-amber-400 border-amber-500/30 bg-amber-500/08" };
  return                       { label: "Complex",  cls: "text-orange-400 border-orange-500/30 bg-orange-500/08" };
}

function urgencyMeta(u: string) {
  if (u === "IMMEDIATE") return { label: "Act Now",    cls: "text-red-400 border-red-500/30 bg-red-500/08" };
  if (u === "QUARTERLY") return { label: "Quarterly",  cls: "text-sky-400 border-sky-500/30 bg-sky-500/08" };
  return                        { label: "Annual",     cls: "text-violet-400 border-violet-500/30 bg-violet-500/08" };
}

function priorityMeta(p: string) {
  if (p === "HIGH")   return { cls: "text-red-400",    dot: "bg-red-400" };
  if (p === "MEDIUM") return { cls: "text-amber-400",  dot: "bg-amber-400" };
  return                     { cls: "text-sky-400",    dot: "bg-sky-400" };
}

function downloadBrief(brief: TaxBrief, filename: string | null) {
  const ts = new Date().toLocaleString();

  const strategyRows = (strategies: TaxStrategy[]) =>
    strategies.map(s => `
      <tr>
        <td><strong>${s.title}</strong><br/><small>${s.description.slice(0, 120)}…</small></td>
        <td>${s.estimatedSavings}</td>
        <td>${s.urgency}</td>
        <td>${s.difficulty}</td>
        <td style="font-size:9px">${[s.irsCode, s.arCode].filter(Boolean).join(", ")}</td>
      </tr>`).join("");

  const html = `
    <html><head><title>Tax Intelligence Brief</title>
    <style>
      body{font-family:Arial,sans-serif;margin:24px;font-size:11px;color:#1a1a1a}
      h1{font-size:18px;margin:0 0 4px}
      h2{font-size:12px;margin:20px 0 6px;padding-bottom:3px;border-bottom:2px solid #0a7a3d;color:#0a7a3d}
      h3{font-size:11px;margin:12px 0 4px}
      .meta{font-size:9px;color:#888;margin-bottom:14px}
      .summary-box{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;padding:10px 14px;margin-bottom:14px}
      .savings{font-size:26px;font-weight:bold;color:#0a7a3d}
      table{width:100%;border-collapse:collapse;margin-bottom:10px}
      th,td{border:1px solid #ddd;padding:4px 6px;text-align:left;font-size:10px;vertical-align:top}
      th{background:#f5f5f5;font-weight:bold}
      .code{font-size:9px;background:#f5f5f5;padding:1px 4px;border-radius:3px;font-family:monospace}
      .disclaimer{margin-top:20px;font-size:8px;color:#aaa;border-top:1px solid #ddd;padding-top:8px}
      @media print{body{margin:12mm}}
    </style></head><body>

    <h1>Tax Intelligence Brief · Guardian Posse™ Verified Legal AI</h1>
    <div class="meta">
      ${filename ? `Source file: ${filename} · ` : ""}
      Entity: S-Corp + LLC Holding · State: Arkansas · Generated: ${ts}
    </div>

    <div class="summary-box">
      <div style="margin-bottom:6px">${brief.executiveSummary}</div>
      <div>Potential Annual Savings: <span class="savings">${brief.potentialAnnualSavings}</span></div>
      <div style="font-size:10px;color:#555">Estimated taxable income base: ${brief.taxableIncomeEstimate} · Effective rate estimate: ${brief.effectiveRateEstimate}</div>
    </div>

    <h2>Entity Structure Analysis</h2>
    <p><strong>S-Corp:</strong> ${brief.entityAnalysis.sCorpAssessment}</p>
    <p><strong>LLC Holding:</strong> ${brief.entityAnalysis.llcHoldingAssessment}</p>
    ${brief.entityAnalysis.intercompanyOpportunities.length ? `
      <h3>Intercompany Opportunities</h3>
      <ul>${brief.entityAnalysis.intercompanyOpportunities.map(o => `<li>${o}</li>`).join("")}</ul>
    ` : ""}
    ${brief.entityAnalysis.recommendations.length ? `
      <table><tr><th>Finding</th><th>Action</th><th>Impact</th><th>Priority</th></tr>
      ${brief.entityAnalysis.recommendations.map(r => `
        <tr><td>${r.finding}</td><td>${r.action}</td><td>${r.impact}</td><td>${r.priority}</td></tr>`).join("")}
      </table>
    ` : ""}

    <h2>Federal Tax Strategies</h2>
    <table><tr><th>Strategy</th><th>Est. Savings</th><th>Urgency</th><th>Difficulty</th><th>Code</th></tr>
    ${strategyRows(brief.federalStrategies)}</table>

    <h2>Arkansas State Tax Strategies</h2>
    <table><tr><th>Strategy</th><th>Est. Savings</th><th>Urgency</th><th>Difficulty</th><th>Code</th></tr>
    ${strategyRows(brief.arkansasStrategies)}</table>

    ${brief.taxBreakPurchases.length ? `
    <h2>Tax Break Purchase Plan</h2>
    <table><tr><th>Purchase</th><th>Est. Cost</th><th>Deduction Type</th><th>Tax Savings Est.</th><th>Code</th><th>Deadline</th></tr>
    ${brief.taxBreakPurchases.map(p => `
      <tr><td>${p.item}</td><td>${p.estimatedCost}</td><td>${p.deductionType}</td><td>${p.taxSavingsEstimate}</td><td class="code">${p.irsCode}</td><td>${p.deadline}</td></tr>`).join("")}
    </table>` : ""}

    ${brief.retirementStrategies.length ? `
    <h2>Retirement Plan Strategies</h2>
    <table><tr><th>Plan</th><th>Max Contribution</th><th>Tax Savings Est.</th><th>Notes</th></tr>
    ${brief.retirementStrategies.map(r => `
      <tr><td>${r.plan}</td><td>${r.maxContribution}</td><td>${r.taxSavingsEstimate}</td><td>${r.notes}</td></tr>`).join("")}
    </table>` : ""}

    ${brief.immediateActions.length ? `
    <h2>Immediate Actions (Before Year-End)</h2>
    <table><tr><th>Action</th><th>Deadline</th><th>Impact</th></tr>
    ${brief.immediateActions.map(a => `<tr><td>${a.action}</td><td>${a.deadline}</td><td>${a.impact}</td></tr>`).join("")}
    </table>` : ""}

    ${brief.regulatoryBasis.length ? `
    <h2>Regulatory Basis</h2>
    <table><tr><th>Code</th><th>Title</th><th>Relevance</th></tr>
    ${brief.regulatoryBasis.map(r => `<tr><td class="code">${r.code}</td><td>${r.title}</td><td>${r.relevance}</td></tr>`).join("")}
    </table>` : ""}

    <div class="disclaimer">${brief.disclaimer}</div>
    </body></html>`;

  const w = window.open("", "_blank", "width=1000,height=850");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}

// ── Collapsible section ───────────────────────────────────────────────────────

function Section({ title, icon, children, accent, defaultOpen = true }: {
  title: string; icon: React.ReactNode; children: React.ReactNode;
  accent: string; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`border rounded-xl overflow-hidden ${accent}`}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-white/[0.03] transition-colors"
      >
        <div className="flex items-center gap-2.5 font-semibold text-sm">{icon}{title}</div>
        {open ? <ChevronUp className="w-4 h-4 opacity-40" /> : <ChevronDown className="w-4 h-4 opacity-40" />}
      </button>
      {open && <div className="border-t border-white/06 px-5 py-4 space-y-3">{children}</div>}
    </div>
  );
}

// ── Strategy card ─────────────────────────────────────────────────────────────

function StrategyCard({ s }: { s: TaxStrategy }) {
  const diff = difficultyMeta(s.difficulty);
  const urg  = urgencyMeta(s.urgency);
  return (
    <div className="rounded-lg border border-white/08 bg-white/[0.025] p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <h4 className="font-semibold text-sm text-white leading-snug">{s.title}</h4>
        <span className="shrink-0 text-emerald-400 font-mono font-bold text-sm">{s.estimatedSavings}</span>
      </div>
      <p className="text-xs text-white/55 leading-relaxed">{s.description}</p>
      <div className="flex flex-wrap gap-2">
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold ${urg.cls}`}>{urg.label}</span>
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold ${diff.cls}`}>{diff.label}</span>
        {s.irsCode && <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-sky-500/25 bg-sky-500/08 text-sky-400 text-[10px] font-mono">IRC {s.irsCode}</span>}
        {s.arCode  && <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-violet-500/25 bg-violet-500/08 text-violet-400 text-[10px] font-mono">AR {s.arCode}</span>}
      </div>
    </div>
  );
}

// ── Asset icon lookup ─────────────────────────────────────────────────────────

function AssetIcon({ icon }: { icon: string }) {
  const map: Record<string, React.ReactNode> = {
    equipment: <Package className="w-5 h-5 text-amber-400" />,
    vehicle:   <Car      className="w-5 h-5 text-sky-400" />,
    home:      <Home     className="w-5 h-5 text-violet-400" />,
    tech:      <Zap      className="w-5 h-5 text-cyan-400" />,
    real_estate:<Building2 className="w-5 h-5 text-emerald-400" />,
    retirement:<PiggyBank className="w-5 h-5 text-rose-400" />,
    insurance: <ShieldCheck className="w-5 h-5 text-green-400" />,
    software:  <Briefcase className="w-5 h-5 text-indigo-400" />,
  };
  return (map[icon] ?? <DollarSign className="w-5 h-5 text-white/40" />) as React.ReactElement;
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function TaxIntelligence() {
  const [file, setFile]       = useState<File | null>(null);
  const [pastedText, setPasted] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [brief, setBrief]     = useState<TaxBrief | null>(null);
  const [meta, setMeta]       = useState<{ timestamp: string; model: string } | null>(null);

  // Context fields — pre-filled to the user's situation
  const [grossRevenue,    setGrossRevenue]    = useState("");
  const [netIncome,       setNetIncome]       = useState("");
  const [ownerSalary,     setOwnerSalary]     = useState("");
  const [selectedState,   setSelectedState]   = useState("Arkansas");
  const [additionalContext, setAdditionalCtx] = useState(
    "S-Corp is the operating company. I have just opened a new LLC for a holding company. Goal: reduce IRS and state tax liability for the current tax year.",
  );

  // ── History ───────────────────────────────────────────────────────────────
  const [history,        setHistory]        = useState<HistoryRun[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await fetch(`${API_BASE}legal-verify/tax-intelligence-runs`, {
        credentials: "include",
      });
      if (res.ok) {
        const data = await res.json();
        setHistory(data.runs ?? []);
      }
    } catch { /* silent */ } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const reloadRun = useCallback(async (id: number) => {
    try {
      const res = await fetch(`${API_BASE}legal-verify/tax-intelligence-runs/${id}`, {
        credentials: "include",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.run?.brief) {
        setBrief(data.run.brief as TaxBrief);
        setMeta({ timestamp: data.run.createdAt, model: data.run.analysisModel ?? "gpt-4o" });
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch { /* silent */ }
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) setFile(f);
  }, []);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setFile(f);
  };

  const handleAnalyze = async () => {
    setLoading(true);
    setError(null);
    setBrief(null);

    try {
      const body: Record<string, unknown> = {
        entityType:         "S-Corp + LLC Holding",
        state:              selectedState,
        grossRevenue,
        netIncome,
        ownerSalary,
        additionalContext,
      };

      if (file) {
        body.filename  = file.name;
        body.mimeType  = file.type || "application/octet-stream";
        body.content   = await toBase64(file);
      } else if (pastedText.trim()) {
        body.text = pastedText;
      }

      const res = await fetch(`${API_BASE}legal-verify/tax-intelligence`, {
        method:      "POST",
        headers:     { "Content-Type": "application/json" },
        credentials: "include",
        body:        JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed." }));
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const data = await res.json();
      setBrief(data.brief);
      setMeta({ timestamp: data.meta.timestamp, model: data.meta.analysisModel });
      // refresh history list in background
      loadHistory();
    } catch (e: any) {
      setError(e?.message ?? "Analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  const canAnalyze = !loading && (!!file || pastedText.trim().length > 30 || grossRevenue.trim() || netIncome.trim());

  return (
    <div className="min-h-screen flex flex-col w-full">
      <Header />

      <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-10 space-y-8">

        {/* ── Back + Title ──────────────────────────────────────────────── */}
        <div className="flex items-center gap-3 mb-2">
          <Link href="/demo">
            <button className="flex items-center gap-1.5 text-xs text-white/40 hover:text-white/70 transition-colors font-mono">
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          </Link>
        </div>

        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: "rgba(0,229,255,0.1)", border: "1px solid rgba(0,229,255,0.25)" }}>
              <Calculator className="w-4 h-4 text-cyan-400" />
            </div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-cyan-400">
              Tax Intelligence Engine · Federal + {selectedState}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-serif font-medium text-white leading-snug mb-2">
            S-Corp + LLC Holding Tax Reduction Brief
          </h1>
          <p className="text-sm text-white/50 max-w-2xl leading-relaxed">
            Upload your P&L, balance sheet, or financial summary. Our AI engine analyzes your two-entity
            structure against current IRC codes and {selectedState} state tax statutes to surface every
            legitimate deduction, purchase strategy, and year-end action available to you.
          </p>
          <div className="flex flex-wrap gap-2 mt-3">
            {["S-Corp Optimization", "LLC Holding Strategies", "IRC § 179", "QBI Deduction", `${selectedState} Tax Code`, "Asset Planning", "Retirement Plans"].map(t => (
              <span key={t} className="text-[9px] font-mono font-bold uppercase tracking-widest px-2 py-1 rounded-full border border-white/10 text-white/35">
                {t}
              </span>
            ))}
          </div>
        </div>

        {/* ── Context Inputs ────────────────────────────────────────────── */}
        <div className="rounded-xl border border-white/10 bg-white/[0.025] p-5 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Landmark className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-cyan-400">Business Context</span>
          </div>
          <p className="text-[11px] text-white/40">
            Pre-filled for your situation. Add numbers if you haven't uploaded a financial document.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono text-white/40 uppercase tracking-wider mb-1">State</label>
              <select
                value={selectedState}
                onChange={e => setSelectedState(e.target.value)}
                className="w-full bg-white/05 border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500/50 appearance-none"
                style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='rgba(255,255,255,0.3)' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center" }}
              >
                {US_STATES.map(s => <option key={s} value={s} style={{ background: "#0d1e33" }}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-mono text-white/40 uppercase tracking-wider mb-1">Gross Revenue (est.)</label>
              <input
                type="text"
                value={grossRevenue}
                onChange={e => setGrossRevenue(e.target.value)}
                placeholder="e.g. $350,000"
                className="w-full bg-white/05 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-white/40 uppercase tracking-wider mb-1">Net Income / Profit (est.)</label>
              <input
                type="text"
                value={netIncome}
                onChange={e => setNetIncome(e.target.value)}
                placeholder="e.g. $120,000"
                className="w-full bg-white/05 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono text-white/40 uppercase tracking-wider mb-1">Owner W-2 Salary (S-Corp)</label>
              <input
                type="text"
                value={ownerSalary}
                onChange={e => setOwnerSalary(e.target.value)}
                placeholder="e.g. $60,000"
                className="w-full bg-white/05 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono text-white/40 uppercase tracking-wider mb-1">Additional Context</label>
            <textarea
              value={additionalContext}
              onChange={e => setAdditionalCtx(e.target.value)}
              rows={3}
              className="w-full bg-white/05 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-cyan-500/50 resize-none"
            />
          </div>
        </div>

        {/* ── File Upload ───────────────────────────────────────────────── */}
        <div className="rounded-xl border border-white/10 bg-white/[0.025] p-5 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Upload className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-mono font-bold uppercase tracking-widest text-cyan-400">Upload Financial Documents</span>
            <span className="text-[10px] font-mono text-white/30 ml-1">(optional but recommended)</span>
          </div>

          {/* Drop zone */}
          <div
            onDrop={onDrop}
            onDragOver={e => e.preventDefault()}
            onClick={() => document.getElementById("tax-file-input")?.click()}
            className={`
              relative cursor-pointer rounded-lg border-2 border-dashed transition-all p-8 text-center
              ${file ? "border-emerald-500/40 bg-emerald-500/05" : "border-white/10 hover:border-cyan-500/30 hover:bg-white/[0.015]"}
            `}
          >
            <input
              id="tax-file-input"
              type="file"
              accept=".pdf,.txt,.csv,.xlsx,.xls,.docx,.doc,.png,.jpg,.jpeg,.heic,.webp,.tiff,.bmp,.json,.md,.rtf,.eml"
              onChange={onFileChange}
              className="sr-only"
            />
            {file ? (
              <div className="flex items-center justify-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <div className="text-left">
                  <p className="text-sm font-medium text-white">{file.name}</p>
                  <p className="text-xs text-white/40">{(file.size / 1024).toFixed(1)} KB · click to change</p>
                </div>
              </div>
            ) : (
              <>
                <Upload className="w-8 h-8 text-white/20 mx-auto mb-3" />
                <p className="text-sm text-white/50 font-medium">Drop your P&L, balance sheet, financial export, or receipt photo here</p>
                <p className="text-xs text-white/30 mt-1">PDF · DOCX · XLSX · CSV · TXT · JSON · PNG · JPG · HEIC — or click to browse</p>
              </>
            )}
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/08" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-[hsl(211_60%_14%)] px-3 text-[10px] text-white/30 font-mono uppercase tracking-widest">
                or paste financial data
              </span>
            </div>
          </div>

          <textarea
            value={pastedText}
            onChange={e => setPasted(e.target.value)}
            rows={5}
            placeholder="Paste your P&L, income statement, or any financial summary here — revenue figures, expense categories, asset lists, etc."
            className="w-full bg-white/05 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/20 focus:outline-none focus:border-cyan-500/50 resize-none font-mono text-xs"
          />
        </div>

        {/* ── Analyze button ─────────────────────────────────────────────── */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <p className="text-xs text-white/35 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5" />
            Provide at least one income figure or upload a document for meaningful analysis.
          </p>
          <button
            onClick={handleAnalyze}
            disabled={!canAnalyze}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl font-mono font-bold text-sm transition-all hover:-translate-y-0.5 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0"
            style={{
              background:  "rgba(0,229,255,0.12)",
              border:      "1px solid rgba(0,229,255,0.35)",
              color:       "#67e8f9",
              boxShadow:   "0 0 28px rgba(0,229,255,0.12)",
            }}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <BarChart2 className="w-4 h-4" />}
            {loading ? "Analyzing…" : "Run Tax Intelligence →"}
          </button>
        </div>

        {/* ── Error ─────────────────────────────────────────────────────── */}
        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/08 p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-300">Analysis failed</p>
              <p className="text-xs text-red-300/70 mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* ── Past Runs History ─────────────────────────────────────────── */}
        {!brief && history.length > 0 && (
          <div className="rounded-xl border border-white/10 bg-white/[0.018] overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/08">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-white/40" />
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-white/40">
                  Past Analyses
                </span>
              </div>
              {historyLoading && <Loader2 className="w-3.5 h-3.5 text-white/25 animate-spin" />}
            </div>
            <div className="divide-y divide-white/05">
              {history.map(run => (
                <div key={run.id} className="flex items-center gap-4 px-5 py-3 hover:bg-white/[0.02] transition-colors group">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-white/70 truncate">
                        {run.filename ?? (run.entity_type ?? "Tax Brief")}
                      </span>
                      {run.state && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-violet-500/25 bg-violet-500/08 text-violet-400">
                          {run.state}
                        </span>
                      )}
                      {run.potential_savings && (
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-emerald-500/25 bg-emerald-500/08 text-emerald-400 font-bold">
                          {run.potential_savings}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-white/30 font-mono mt-0.5">
                      {new Date(run.created_at).toLocaleString()}
                      {run.gross_revenue ? ` · Revenue ${run.gross_revenue}` : ""}
                      {run.net_income    ? ` · Net ${run.net_income}`        : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => reloadRun(run.id)}
                    className="shrink-0 text-[10px] font-mono text-white/30 hover:text-cyan-400 group-hover:text-white/50 transition-colors px-3 py-1.5 rounded border border-white/08 hover:border-cyan-500/30"
                  >
                    Reload →
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Results ───────────────────────────────────────────────────── */}
        {brief && (
          <div className="space-y-5">

            {/* Header bar */}
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-mono text-white/50">
                  Analysis complete · {meta ? new Date(meta.timestamp).toLocaleString() : ""} · {meta?.model}
                </span>
              </div>
              <button
                onClick={() => downloadBrief(brief, file?.name ?? null)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 bg-white/05 text-white/70 text-xs font-mono hover:border-white/30 hover:text-white transition-all"
              >
                <Download className="w-3.5 h-3.5" /> Export PDF Brief
              </button>
            </div>

            {/* ── Executive Summary ─────────────────────────────────────── */}
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/06 p-6">
              <div className="flex items-start justify-between gap-6 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-3">
                    <TrendingDown className="w-4 h-4 text-emerald-400" />
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-emerald-400">
                      Executive Summary
                    </span>
                  </div>
                  <p className="text-sm text-white/75 leading-relaxed">{brief.executiveSummary}</p>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[10px] font-mono text-white/35 uppercase tracking-widest mb-1">Potential Annual Savings</div>
                  <div className="text-3xl font-mono font-black text-emerald-400">{brief.potentialAnnualSavings}</div>
                  <div className="text-[10px] font-mono text-white/35 mt-2">Income base: {brief.taxableIncomeEstimate}</div>
                  <div className="text-[10px] font-mono text-white/35">Eff. rate est.: {brief.effectiveRateEstimate}</div>
                </div>
              </div>
            </div>

            {/* ── Entity Analysis ───────────────────────────────────────── */}
            <Section
              title="Entity Structure Analysis — S-Corp + LLC Holding"
              icon={<Building2 className="w-4 h-4 text-sky-400" />}
              accent="border-sky-500/20 bg-sky-500/04"
            >
              <div className="space-y-3">
                <div className="rounded-lg border border-white/08 bg-white/[0.025] p-4">
                  <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400 mb-1">S-Corp Assessment</p>
                  <p className="text-sm text-white/65 leading-relaxed">{brief.entityAnalysis.sCorpAssessment}</p>
                </div>
                <div className="rounded-lg border border-white/08 bg-white/[0.025] p-4">
                  <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-violet-400 mb-1">LLC Holding Company</p>
                  <p className="text-sm text-white/65 leading-relaxed">{brief.entityAnalysis.llcHoldingAssessment}</p>
                </div>

                {brief.entityAnalysis.intercompanyOpportunities.length > 0 && (
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/05 p-4">
                    <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400 mb-2">
                      Intercompany Opportunities
                    </p>
                    <ul className="space-y-1.5">
                      {brief.entityAnalysis.intercompanyOpportunities.map((o, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-white/65">
                          <Star className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          {o}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {brief.entityAnalysis.recommendations.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-white/40">Action Items</p>
                    {brief.entityAnalysis.recommendations.map((r, i) => {
                      const pm = priorityMeta(r.priority);
                      return (
                        <div key={i} className="rounded-lg border border-white/08 bg-white/[0.02] p-3 flex items-start gap-3">
                          <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${pm.dot}`} />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-white/75">{r.finding}</p>
                            <p className="text-xs text-white/50 mt-0.5">{r.action}</p>
                            <p className={`text-xs font-mono mt-1 ${pm.cls}`}>{r.impact}</p>
                          </div>
                          <span className={`shrink-0 text-[9px] font-mono font-bold uppercase ${pm.cls}`}>{r.priority}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Section>

            {/* ── Federal Strategies ─────────────────────────────────────── */}
            <Section
              title="Federal Tax Strategies (IRC)"
              icon={<Landmark className="w-4 h-4 text-amber-400" />}
              accent="border-amber-500/20 bg-amber-500/03"
            >
              <div className="grid grid-cols-1 gap-3">
                {brief.federalStrategies.map((s, i) => <StrategyCard key={i} s={s} />)}
              </div>
            </Section>

            {/* ── Arkansas Strategies ────────────────────────────────────── */}
            <Section
              title="Arkansas State Tax Strategies (AR Code)"
              icon={<Scale className="w-4 h-4 text-violet-400" />}
              accent="border-violet-500/20 bg-violet-500/03"
            >
              <div className="grid grid-cols-1 gap-3">
                {brief.arkansasStrategies.map((s, i) => <StrategyCard key={i} s={s} />)}
              </div>
            </Section>

            {/* ── Asset Investment Breakdown ─────────────────────────────── */}
            {brief.assetBreakdown.length > 0 && (
              <Section
                title="Asset Investment Breakdown — What to Buy to Lower Your Bill"
                icon={<Package className="w-4 h-4 text-cyan-400" />}
                accent="border-cyan-500/20 bg-cyan-500/03"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {brief.assetBreakdown.map((a, i) => (
                    <div key={i} className="rounded-lg border border-white/08 bg-white/[0.025] p-4 space-y-2">
                      <div className="flex items-center gap-2.5">
                        <AssetIcon icon={a.icon} />
                        <h4 className="font-semibold text-sm text-white">{a.category}</h4>
                      </div>
                      <p className="text-xs text-white/55 leading-relaxed">{a.description}</p>
                      <div className="pt-1 space-y-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-white/35 font-mono">Tax benefit</span>
                          <span className="text-emerald-400 font-mono font-bold">{a.taxBenefit}</span>
                        </div>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-white/35 font-mono">Est. deduction</span>
                          <span className="text-white/60 font-mono">{a.estimatedDeduction}</span>
                        </div>
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-white/35 font-mono">Code</span>
                          <span className="text-sky-400 font-mono">{a.relevantCode}</span>
                        </div>
                      </div>
                      {a.notes && <p className="text-[10px] text-white/35 italic border-t border-white/06 pt-2">{a.notes}</p>}
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* ── Tax Break Purchases ────────────────────────────────────── */}
            {brief.taxBreakPurchases.length > 0 && (
              <Section
                title="Tax Break Purchase Plan — Specific Items to Buy Before Year-End"
                icon={<Receipt className="w-4 h-4 text-rose-400" />}
                accent="border-rose-500/20 bg-rose-500/03"
              >
                <div className="overflow-x-auto rounded-lg border border-white/08">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/08 bg-white/[0.025]">
                        <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-wider text-white/40">Purchase</th>
                        <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-wider text-white/40">Est. Cost</th>
                        <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-wider text-white/40">Deduction Type</th>
                        <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-wider text-white/40 text-nowrap">Tax Savings Est.</th>
                        <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-wider text-white/40">Code</th>
                        <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-wider text-white/40">Deadline</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/05">
                      {brief.taxBreakPurchases.map((p, i) => (
                        <tr key={i} className="hover:bg-white/[0.015] transition-colors">
                          <td className="px-4 py-3 font-medium text-white/80">{p.item}</td>
                          <td className="px-4 py-3 text-white/55 font-mono">{p.estimatedCost}</td>
                          <td className="px-4 py-3 text-white/55">{p.deductionType}</td>
                          <td className="px-4 py-3 font-mono font-bold text-emerald-400">{p.taxSavingsEstimate}</td>
                          <td className="px-4 py-3">
                            <span className="text-sky-400 font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-500/08 border border-sky-500/20">
                              {p.irsCode}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-white/45 font-mono">{p.deadline}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}

            {/* ── Retirement Plans ──────────────────────────────────────── */}
            {brief.retirementStrategies.length > 0 && (
              <Section
                title="Retirement Plan Strategies — Pre-Tax Savings"
                icon={<PiggyBank className="w-4 h-4 text-rose-400" />}
                accent="border-rose-500/20 bg-rose-500/03"
                defaultOpen={true}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {brief.retirementStrategies.map((r, i) => (
                    <div key={i} className="rounded-lg border border-white/08 bg-white/[0.025] p-4 space-y-2">
                      <h4 className="font-semibold text-sm text-white">{r.plan}</h4>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-white/35 font-mono">Max contribution</span>
                        <span className="text-white/70 font-mono font-bold">{r.maxContribution}</span>
                      </div>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-white/35 font-mono">Tax savings est.</span>
                        <span className="text-emerald-400 font-mono font-bold">{r.taxSavingsEstimate}</span>
                      </div>
                      <p className="text-xs text-white/45 border-t border-white/06 pt-2 leading-relaxed">{r.notes}</p>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* ── Immediate Actions ─────────────────────────────────────── */}
            {brief.immediateActions.length > 0 && (
              <Section
                title="Year-End Action Plan — Do These Now"
                icon={<Clock className="w-4 h-4 text-red-400" />}
                accent="border-red-500/20 bg-red-500/03"
              >
                <div className="space-y-2">
                  {brief.immediateActions.map((a, i) => (
                    <div key={i} className="flex items-start gap-3 rounded-lg border border-white/08 bg-white/[0.02] px-4 py-3">
                      <div className="w-6 h-6 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0 mt-0.5">
                        <span className="text-[10px] font-mono font-bold text-red-400">{i + 1}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white/80">{a.action}</p>
                        <p className="text-xs text-emerald-400 mt-0.5">{a.impact}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="text-[10px] font-mono text-white/35">{a.deadline}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* ── Regulatory Basis ─────────────────────────────────────── */}
            {brief.regulatoryBasis.length > 0 && (
              <Section
                title="Regulatory Basis — IRC + AR Codes Cited"
                icon={<BookOpen className="w-4 h-4 text-white/40" />}
                accent="border-white/10 bg-white/[0.015]"
                defaultOpen={false}
              >
                <div className="overflow-x-auto rounded-lg border border-white/08">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/08 bg-white/[0.02]">
                        <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-wider text-white/40">Code</th>
                        <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-wider text-white/40">Title</th>
                        <th className="px-4 py-3 text-left text-[10px] font-mono font-bold uppercase tracking-wider text-white/40">Relevance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/05">
                      {brief.regulatoryBasis.map((r, i) => (
                        <tr key={i} className="hover:bg-white/[0.01] transition-colors">
                          <td className="px-4 py-3">
                            <span className="font-mono text-sky-400 text-[11px] px-2 py-0.5 rounded bg-sky-500/08 border border-sky-500/20">
                              {r.code}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium text-white/70">{r.title}</td>
                          <td className="px-4 py-3 text-white/45 leading-relaxed">{r.relevance}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}

            {/* ── Disclaimer ────────────────────────────────────────────── */}
            <div className="rounded-xl border border-white/08 bg-white/[0.015] p-4 flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-white/25 shrink-0 mt-0.5" />
              <p className="text-[11px] text-white/35 leading-relaxed">{brief.disclaimer}</p>
            </div>

            {/* Reset */}
            <div className="flex justify-center pt-2">
              <button
                onClick={() => { setBrief(null); setError(null); setFile(null); setPasted(""); }}
                className="inline-flex items-center gap-2 text-xs text-white/30 hover:text-white/60 font-mono transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Run new analysis
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
