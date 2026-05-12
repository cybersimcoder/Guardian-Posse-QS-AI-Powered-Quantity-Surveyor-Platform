import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  FileText, Download, ShieldAlert, Loader2, CheckCircle2,
  Calendar, BarChart3, AlertTriangle, Database, FileJson, FileSpreadsheet,
  Zap, Eye, Shield, TrendingUp, Radiation, Atom, FlaskConical, ClipboardList,
  ChevronDown, ChevronUp, Info, BookOpen, BrainCircuit, FolderOpen, Activity
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  exportWeeklyPDF,
  exportMonthlyPDF,
  exportMonthlyCSV,
  exportDeficiencyPDF,
  exportRawCSV,
  exportRawJSON,
  exportMarsSimStatusPDF,
} from "@/lib/export-reports";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

type ReportState = "idle" | "loading" | "done" | "error";
type RawFormat = "csv" | "json";
type MonthlyFormat = "pdf" | "csv";

const AGENTS = [
  { name: "SecuritySentinel", icon: TrendingUp, color: "text-orange-400" },
  { name: "AiOracle", icon: Eye, color: "text-blue-400" },
  { name: "DataWizard", icon: Database, color: "text-teal-400" },
  { name: "ComplianceChief", icon: Shield, color: "text-violet-400" },
];

function AgentLoadingRow() {
  return (
    <div className="flex items-center gap-3 mt-3 overflow-hidden">
      {AGENTS.map(a => (
        <div key={a.name} className="flex items-center gap-1.5 animate-pulse">
          <a.icon className={`w-3 h-3 ${a.color}`} />
          <span className={`text-[10px] font-mono ${a.color}`}>{a.name}</span>
        </div>
      ))}
      <Loader2 className="w-3 h-3 text-primary animate-spin ml-auto" />
    </div>
  );
}

function FormatPicker<T extends string>({
  options, value, onChange, disabled,
}: {
  options: { value: T; label: string; icon: React.ElementType }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex gap-2 mb-3">
      {options.map(o => (
        <button
          key={o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-all duration-200 ${
            value === o.value
              ? "bg-primary/10 text-primary border-primary/40"
              : "bg-background/40 text-muted-foreground border-border hover:border-primary/20 hover:text-foreground"
          } disabled:opacity-40`}
        >
          <o.icon className="w-3 h-3" />
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ReportCard({
  icon: Icon, iconBg, title, desc, badge, badgeColor, borderAccent, state, onGenerate, children, includes, highlight,
}: {
  icon: React.ElementType; iconBg: string; title: string; desc: string;
  badge: string; badgeColor: string; borderAccent?: string; state: ReportState;
  onGenerate: () => void; children?: React.ReactNode;
  includes?: string[]; highlight?: boolean;
}) {
  const [showIncludes, setShowIncludes] = useState(false);

  return (
    <Card className={`glass-panel transition-all duration-300 ${borderAccent ? `border-l-4 ${borderAccent}` : "border-border/50"} ${highlight ? "ring-1 ring-primary/20" : ""} hover:border-primary/30`}>
      <CardContent className="p-6 flex flex-col h-full">
        <div className="flex justify-between items-start mb-4">
          <div className={`p-3 rounded-xl ${iconBg}`}>
            <Icon className="w-5 h-5" />
          </div>
          <Badge className={`text-[10px] font-mono font-bold border ${badgeColor}`}>{badge}</Badge>
        </div>

        <h3 className="text-lg font-bold text-foreground mb-1.5">{title}</h3>
        <p className="text-sm text-muted-foreground mb-3 flex-1 leading-relaxed">{desc}</p>

        {includes && includes.length > 0 && (
          <div className="mb-3">
            <button
              onClick={() => setShowIncludes(o => !o)}
              className="flex items-center gap-1.5 text-[10px] font-mono text-primary hover:text-primary/80 transition-colors mb-1.5"
            >
              <Info className="w-3 h-3" />
              What's included
              {showIncludes ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
            {showIncludes && (
              <div className="space-y-1">
                {includes.map((item, i) => (
                  <div key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground">
                    <div className="w-1 h-1 rounded-full bg-primary shrink-0 mt-1.5" />
                    {item}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {children}

        {state === "loading" && <AgentLoadingRow />}
        {state === "done" && (
          <div className="flex items-center gap-2 mt-2 text-primary text-xs">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="font-mono">File downloaded successfully</span>
          </div>
        )}
        {state === "error" && (
          <div className="flex items-center gap-2 mt-2 text-destructive text-xs">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Generation failed — try again</span>
          </div>
        )}

        <Button
          onClick={onGenerate}
          disabled={state === "loading"}
          className="w-full mt-4 bg-background border border-border text-foreground hover:border-primary hover:text-primary transition-colors disabled:opacity-60"
        >
          {state === "loading" ? (
            <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Generating…</>
          ) : state === "done" ? (
            <><CheckCircle2 className="w-4 h-4 mr-2 text-primary" />Downloaded</>
          ) : (
            <><Download className="w-4 h-4 mr-2" />Generate</>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}

interface DataSourcesPayload {
  sibSaved: boolean;
  sibUpdatedAt: string | null;
  totalProjects: number;
  measurements: { total: number; verified: number; flagged: number };
  photos: { uploaded: number; analysed: number };
  documentIntelligence: {
    total: number; completed: number; pending: number; failed: number;
    categories: string[]; recentTopics: string[]; available: boolean;
  };
}

function DataSourcesPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ["/api/reports/weekly"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/reports/weekly`, { headers: apiHeaders() });
      if (!res.ok) throw new Error();
      return res.json() as Promise<DataSourcesPayload>;
    },
    staleTime: 120000,
  });

  const sources = [
    {
      icon: BookOpen,
      label: "Site Intelligence Brief",
      status: isLoading ? "…" : data?.sibSaved ? "Saved" : "Not saved",
      detail: isLoading ? "" : data?.sibSaved && data.sibUpdatedAt
        ? `Updated ${new Date(data.sibUpdatedAt).toLocaleDateString()}`
        : "Use Site Intelligence to fill in facility details",
      ok: !!data?.sibSaved,
      color: "text-primary",
    },
    {
      icon: FolderOpen,
      label: "Projects",
      status: isLoading ? "…" : `${data?.totalProjects ?? 0} project${data?.totalProjects !== 1 ? "s" : ""}`,
      detail: isLoading ? "" : `${data?.measurements?.total ?? 0} measurements · ${data?.photos?.uploaded ?? 0} photos`,
      ok: (data?.totalProjects ?? 0) > 0,
      color: "text-secondary",
    },
    {
      icon: BrainCircuit,
      label: "Document Intelligence",
      status: isLoading ? "…" : data?.documentIntelligence?.available
        ? `${data.documentIntelligence.completed} analyses`
        : "No analyses yet",
      detail: isLoading ? "" : data?.documentIntelligence?.available
        ? `${data.documentIntelligence.categories.join(", ") || "Various"} · ${data.documentIntelligence.pending} pending`
        : "Upload photos and run AI analysis to populate",
      ok: !!data?.documentIntelligence?.available,
      color: "text-yellow-400",
    },
    {
      icon: Activity,
      label: "Measurements",
      status: isLoading ? "…" : `${data?.measurements?.total ?? 0} readings`,
      detail: isLoading ? "" : `${data?.measurements?.verified ?? 0} verified · ${data?.measurements?.flagged ?? 0} flagged`,
      ok: (data?.measurements?.total ?? 0) > 0,
      color: "text-orange-400",
    },
  ];

  return (
    <div className="p-4 rounded-xl border border-border/60 bg-card/50 space-y-3">
      <div className="flex items-center gap-2">
        <Database className="w-4 h-4 text-primary" />
        <p className="text-xs font-bold text-foreground font-mono uppercase tracking-wider">Live Data Sources Feeding These Reports</p>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {sources.map(src => (
          <div key={src.label} className="space-y-1">
            <div className="flex items-center gap-1.5">
              <src.icon className={`w-3 h-3 ${src.ok ? src.color : "text-muted-foreground/40"}`} />
              <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wide truncate">{src.label}</p>
            </div>
            <p className={`text-xs font-bold ${src.ok ? "text-foreground" : "text-muted-foreground/50"}`}>{src.status}</p>
            <p className="text-[10px] text-muted-foreground/60 leading-tight">{src.detail}</p>
            <div className={`h-0.5 rounded-full ${src.ok ? "bg-primary/40" : "bg-border"}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Reports() {
  const [weeklyState, setWeeklyState] = useState<ReportState>("idle");
  const [monthlyState, setMonthlyState] = useState<ReportState>("idle");
  const [monthlyFmt, setMonthlyFmt] = useState<MonthlyFormat>("pdf");
  const [deficiencyState, setDeficiencyState] = useState<ReportState>("idle");
  const [rawState, setRawState] = useState<ReportState>("idle");
  const [rawFmt, setRawFmt] = useState<RawFormat>("csv");
  const [marssimState, setMarssimState] = useState<ReportState>("idle");

  async function runReport(endpoint: string, setState: (s: ReportState) => void, onData: (data: any) => void) {
    setState("loading");
    try {
      const res = await fetch(`${API_BASE}/api/${endpoint}`, { headers: apiHeaders() });
      if (!res.ok) throw new Error();
      const data = await res.json();
      onData(data);
      setState("done");
      setTimeout(() => setState("idle"), 4500);
    } catch {
      setState("error");
      setTimeout(() => setState("idle"), 4000);
    }
  }

  const generateWeekly = () => runReport("reports/weekly", setWeeklyState, exportWeeklyPDF);
  const generateMonthly = () => runReport("reports/monthly", setMonthlyState, data => {
    if (monthlyFmt === "pdf") exportMonthlyPDF(data);
    else exportMonthlyCSV(data);
  });
  const generateDeficiency = () => runReport("reports/deficiency", setDeficiencyState, exportDeficiencyPDF);
  const generateRaw = () => runReport("reports/raw", setRawState, data => {
    if (rawFmt === "csv") exportRawCSV(data);
    else exportRawJSON(data);
  });
  const generateMarssim = () => runReport("reports/marssim-status", setMarssimState, exportMarsSimStatusPDF);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-5xl mx-auto">

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">System Reports</h1>
          <p className="text-muted-foreground mt-1">
            MARSSIM-compliant reports for Elk Creek Generating Station · WCOC · Guardian Posse Federal — all stamped with Sovereign 144 verification.
          </p>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary/5 border border-primary/20">
          <Zap className="w-4 h-4 text-primary" />
          <span className="text-xs font-mono text-primary">4-Agent Consensus Active</span>
        </div>
      </div>

      {/* Live data sources */}
      <DataSourcesPanel />

      {/* Nuclear context banner */}
      <div className="p-4 rounded-xl bg-orange-500/5 border border-orange-500/20 flex items-start gap-3">
        <Radiation className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground leading-relaxed">
          <span className="text-orange-400 font-bold">Elk Creek Generating Station — MARSSIM Survey Reports.</span>{" "}
          All reports tailored to PWR decommissioning: <span className="text-foreground font-medium">C-14 (DCGL_W 18,000 dpm/100cm²)</span>,{" "}
          <span className="text-foreground font-medium">H-3 (DCGL_W 350,000 dpm/100cm² · LSC only)</span>, Co-60, Cs-137 · NUREG-1575 · NUREG-1757 Vol. 2 · 10 CFR 50.82 · 84 survey units across 5 buildings · $487.5M BAC.
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* MARSSIM Survey Status — headline report */}
        <ReportCard
          icon={Atom}
          iconBg="bg-orange-500/10 text-orange-400"
          title="MARSSIM Survey Status Report"
          desc="Full radiological survey status for Elk Creek Generating Station: survey unit progress by class, isotope DCGL compliance, phase completion, and 4-agent assessment."
          badge="PDF"
          badgeColor="bg-orange-500/10 text-orange-400 border-orange-500/20"
          borderAccent="border-l-orange-500/60"
          highlight
          state={marssimState}
          onGenerate={generateMarssim}
          includes={[
            "Survey unit status — Class 1 (Rm 3017 & 2007), Class 2 (corridors), Class 3 (general)",
            "Isotope DCGL compliance: C-14 ≤18,000 · H-3 ≤350,000 · Co-60 ≤8,200 · Cs-137 ≤28,000 dpm/100cm²",
            "H-3 LSC sample log — collection, dispatch, and laboratory results",
            "MARSSIM 7-phase progress tracker with milestone dates",
            "Payment tranche status: $487.5M lump-sum contract — 5 milestones",
            "4-agent consensus: SecuritySentinel / AiOracle / DataWizard / ComplianceChief",
            "KDHE K.A.R. 28-35 · NUREG-1575 compliance status",
            "Sovereign 144 SHA-256 verification hash",
          ]}
        />

        {/* Weekly Progress */}
        <ReportCard
          icon={Calendar}
          iconBg="bg-primary/10 text-primary"
          title="Weekly Progress Report"
          desc="7-day survey activity summary: scan coverage deltas, radiation measurements taken, LSC samples dispatched, and DCGL variance against baseline."
          badge="PDF"
          badgeColor="bg-primary/10 text-primary border-primary/20"
          state={weeklyState}
          onGenerate={generateWeekly}
          includes={[
            "Survey units scanned this week vs total — scan coverage %",
            "C-14 and H-3 readings taken — count, range, DCGL comparison",
            "LSC samples collected and pending laboratory return",
            "Areas cleared vs areas with exceedances requiring re-survey",
            "Photo documentation count — site, smear, equipment",
            "BOQ progress — items completed vs planned this week",
            "MARSSIM phase currently active and % complete",
          ]}
        />

        {/* Monthly QS Report */}
        <ReportCard
          icon={BarChart3}
          iconBg="bg-yellow-500/10 text-yellow-400"
          title="Monthly QS Report"
          desc="Executive-ready comprehensive summary for WCOC client distribution: full MARSSIM phase progress, payment tranche status, and regulatory compliance overview."
          badge="PDF / CSV"
          badgeColor="bg-yellow-500/10 text-yellow-400 border-yellow-500/20"
          state={monthlyState}
          onGenerate={generateMonthly}
          includes={[
            "Full MARSSIM 7-phase completion matrix — weeks 1–8",
            "Survey unit status table: Class 1 / 2 / 3 with clearance status",
            "Payment tranche ledger — claimed, approved, remaining of $487.5M",
            "Isotope parameter reference table (C-14 & H-3 DCGL_W)",
            "Regulatory framework: NUREG-1575 · NUREG-1757 Vol.2 · KDHE K.A.R. 28-35",
            "Per-project measurement summary with verification rates",
            "Executive narrative — suitable for WCOC board distribution",
          ]}
        >
          <FormatPicker
            value={monthlyFmt}
            onChange={(v: string) => setMonthlyFmt(v as typeof monthlyFmt)}
            disabled={monthlyState === "loading"}
            options={[
              { value: "pdf", label: "PDF", icon: FileText },
              { value: "csv", label: "CSV", icon: FileSpreadsheet },
            ]}
          />
        </ReportCard>

        {/* Deficiency Report */}
        <ReportCard
          icon={ShieldAlert}
          iconBg="bg-red-500/10 text-red-400"
          title="DCGL Deficiency & Exceedance Report"
          desc="All survey units with readings above DCGL_W thresholds — severity classified by isotope, survey class, and 4-agent consensus. Includes mandatory KDHE notification assessment."
          badge="PDF"
          badgeColor="bg-red-500/10 text-red-400 border-red-500/20"
          borderAccent="border-l-red-500/50"
          state={deficiencyState}
          onGenerate={generateDeficiency}
          includes={[
            "DCGL exceedance table: C-14 >18,000 dpm/100cm² or H-3 >350,000 dpm/100cm²",
            "Survey unit and location for each exceedance (room, floor, class)",
            "Exceedance factor — measured ÷ DCGL_W with severity rating",
            "H-3 scan-gap flags — LSC-only isotope missed by scan survey",
            "Action required per item: re-survey, confirmatory measurement, KDHE notification",
            "KDHE K.A.R. 28-35 notification obligation assessment (24-hour rule)",
            "ComplianceChief contractual exposure analysis",
          ]}
        />

        {/* Raw Data Export */}
        <ReportCard
          icon={Database}
          iconBg="bg-cyan-500/10 text-cyan-400"
          title="Raw Data Export"
          desc="Complete database export: all radiation measurements, BOQ items, survey photos, and progress claims with Sovereign 144 integrity hashes — suitable for audit submission."
          badge="CSV / JSON"
          badgeColor="bg-cyan-500/10 text-cyan-400 border-cyan-500/20"
          state={rawState}
          onGenerate={generateRaw}
          includes={[
            "All radiation measurements: value, unit, isotope, consensus confidence",
            "Sovereign 144 SHA-256 hash per measurement record",
            "BOQ items: description, trade, planned vs measured quantity",
            "Progress claims: claimed value, status, approval date",
            "Site photos: filename, analysis status, upload timestamp",
            "Project metadata: name, client, address, type",
          ]}
        >
          <FormatPicker
            value={rawFmt}
            onChange={(v: string) => setRawFmt(v as typeof rawFmt)}
            disabled={rawState === "loading"}
            options={[
              { value: "csv", label: "CSV", icon: FileSpreadsheet },
              { value: "json", label: "JSON", icon: FileJson },
            ]}
          />
        </ReportCard>

      </div>

      {/* DCGL quick reference */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[
          { isotope: "C-14 (Carbon-14)", dcgl: "18,000 dpm/100cm²", method: "Gas proportional scanning + LSC", class1: "All surfaces Rm 3017 & 2007", note: "Scannable — direct survey applicable", color: "text-primary", bg: "bg-primary/5 border-primary/20" },
          { isotope: "H-3 (Tritium)", dcgl: "350,000 dpm/100cm²", method: "LSC ONLY — not scannable", class1: "Smear samples required — no scan", note: "⚠ Scan instruments CANNOT detect H-3", color: "text-orange-400", bg: "bg-orange-500/5 border-orange-500/20" },
        ].map(iso => (
          <div key={iso.isotope} className={`p-4 rounded-xl border ${iso.bg}`}>
            <div className="flex items-center gap-2 mb-2">
              <FlaskConical className={`w-4 h-4 ${iso.color}`} />
              <p className={`text-xs font-bold ${iso.color}`}>{iso.isotope}</p>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">DCGL_W</span>
                <span className={`font-mono font-bold ${iso.color}`}>{iso.dcgl}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">Method</span>
                <span className="text-foreground text-right ml-2">{iso.method}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground">Class 1 approach</span>
                <span className="text-foreground text-right ml-2">{iso.class1}</span>
              </div>
            </div>
            <p className={`text-[10px] mt-2 font-mono ${iso.color} opacity-80`}>{iso.note}</p>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="p-4 rounded-xl bg-card border border-border/50 flex items-start gap-3">
        <Shield className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          All reports carry a <span className="text-primary font-mono">Sovereign 144</span> SHA-256 hash generated at time of export.
          Reports comply with <span className="text-foreground font-medium">NUREG-1575 (MARSSIM)</span>, <span className="text-foreground font-medium">NUREG-1757 Vol.2</span>, and <span className="text-foreground font-medium">KDHE K.A.R. 28-35</span>.
          Radiation measurements are 4-agent AI consensus — always confirm against physical instrument readings before KDHE submission.
          Licensee: <span className="text-foreground font-medium">WCOC</span> · Prime Consultant: <span className="text-foreground font-medium">Guardian Posse Federal</span> · Contract: <span className="text-foreground font-medium">$487.5M (lump sum, 5-tranche)</span>.
        </p>
      </div>
    </div>
  );
}
