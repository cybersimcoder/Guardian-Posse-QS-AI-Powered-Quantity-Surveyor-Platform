import { useState } from "react";
import {
  FileText, Download, ShieldAlert, Loader2, CheckCircle2,
  Calendar, BarChart3, AlertTriangle, Database, FileJson, FileSpreadsheet,
  Zap, Eye, Shield, TrendingUp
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
} from "@/lib/export-reports";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ── Types ────────────────────────────────────────────────────────────────────
type ReportState = "idle" | "loading" | "done" | "error";
type RawFormat = "csv" | "json";
type MonthlyFormat = "pdf" | "csv";

// ── Agent ticker ─────────────────────────────────────────────────────────────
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

// ── Individual report card ────────────────────────────────────────────────────
function ReportCard({
  icon: Icon,
  iconBg,
  title,
  desc,
  badge,
  badgeColor,
  borderAccent,
  state,
  onGenerate,
  children,
}: {
  icon: React.ElementType;
  iconBg: string;
  title: string;
  desc: string;
  badge: string;
  badgeColor: string;
  borderAccent?: boolean;
  state: ReportState;
  onGenerate: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Card className={`glass-panel border-border/50 hover:border-primary/30 transition-all duration-300 ${borderAccent ? "border-l-orange-500/60 border-l-4" : ""}`}>
      <CardContent className="p-6 flex flex-col h-full">
        {/* Top row */}
        <div className="flex justify-between items-start mb-4">
          <div className={`p-3 rounded-xl ${iconBg}`}>
            <Icon className="w-5 h-5" />
          </div>
          <Badge className={`text-[10px] font-mono font-bold border ${badgeColor}`}>{badge}</Badge>
        </div>

        <h3 className="text-lg font-bold text-foreground mb-1.5">{title}</h3>
        <p className="text-sm text-muted-foreground mb-4 flex-1">{desc}</p>

        {/* Format selector or extra controls */}
        {children}

        {/* Loading pulse */}
        {state === "loading" && <AgentLoadingRow />}

        {/* Success flash */}
        {state === "done" && (
          <div className="flex items-center gap-2 mt-3 text-primary text-xs">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="font-mono">File downloaded successfully</span>
          </div>
        )}

        {/* Error */}
        {state === "error" && (
          <div className="flex items-center gap-2 mt-3 text-destructive text-xs">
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

// ── Format pill selector ─────────────────────────────────────────────────────
function FormatPicker<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string; icon: React.ElementType }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex gap-2 mb-1">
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

// ── Main page ────────────────────────────────────────────────────────────────
export default function Reports() {
  const [weeklyState, setWeeklyState] = useState<ReportState>("idle");
  const [monthlyState, setMonthlyState] = useState<ReportState>("idle");
  const [monthlyFmt, setMonthlyFmt] = useState<MonthlyFormat>("pdf");
  const [deficiencyState, setDeficiencyState] = useState<ReportState>("idle");
  const [rawState, setRawState] = useState<ReportState>("idle");
  const [rawFmt, setRawFmt] = useState<RawFormat>("csv");

  async function runReport(
    endpoint: string,
    setState: (s: ReportState) => void,
    onData: (data: any) => void
  ) {
    setState("loading");
    try {
      const res = await fetch(`${BASE_URL}/api/${endpoint}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      onData(data);
      setState("done");
      setTimeout(() => setState("idle"), 4000);
    } catch {
      setState("error");
      setTimeout(() => setState("idle"), 4000);
    }
  }

  const generateWeekly = () =>
    runReport("reports/weekly", setWeeklyState, exportWeeklyPDF);

  const generateMonthly = () =>
    runReport("reports/monthly", setMonthlyState, data => {
      if (monthlyFmt === "pdf") exportMonthlyPDF(data);
      else exportMonthlyCSV(data);
    });

  const generateDeficiency = () =>
    runReport("reports/deficiency", setDeficiencyState, exportDeficiencyPDF);

  const generateRaw = () =>
    runReport("reports/raw", setRawState, data => {
      if (rawFmt === "csv") exportRawCSV(data);
      else exportRawJSON(data);
    });

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-5xl mx-auto">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-foreground">System Reports</h1>
          <p className="text-muted-foreground mt-1">Generate verified documentation backed by the Sovereign 144 Truth Engine.</p>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-primary/5 border border-primary/20">
          <Zap className="w-4 h-4 text-primary" />
          <span className="text-xs font-mono text-primary">4-Agent Consensus Active</span>
        </div>
      </div>

      {/* Cards grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Weekly Progress Report */}
        <ReportCard
          icon={Calendar}
          iconBg="bg-primary/10 text-primary"
          title="Weekly Progress Report"
          desc="Aggregated measurements, photo deltas, and BOQ variance for the trailing 7 days."
          badge="PDF"
          badgeColor="bg-primary/10 text-primary border-primary/20"
          state={weeklyState}
          onGenerate={generateWeekly}
        />

        {/* Monthly QS Report */}
        <ReportCard
          icon={BarChart3}
          iconBg="bg-yellow-500/10 text-yellow-400"
          title="Monthly QS Report"
          desc="Comprehensive per-project summary for executive review and client distribution."
          badge="PDF / CSV"
          badgeColor="bg-yellow-500/10 text-yellow-400 border-yellow-500/20"
          state={monthlyState}
          onGenerate={generateMonthly}
        >
          <FormatPicker
            value={monthlyFmt}
            onChange={setMonthlyFmt}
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
          iconBg="bg-orange-500/10 text-orange-400"
          title="Deficiency Report"
          desc="All anomalous installations flagged by ThreatHunter and IncidentCommander agents — severity classified by consensus confidence."
          badge="PDF"
          badgeColor="bg-orange-500/10 text-orange-400 border-orange-500/20"
          borderAccent
          state={deficiencyState}
          onGenerate={generateDeficiency}
        />

        {/* Raw Data Export */}
        <ReportCard
          icon={Database}
          iconBg="bg-cyan-500/10 text-cyan-400"
          title="Raw Data Export"
          desc="Full database dump of all measurements, BOQ items, and progress claims with Sovereign 144 hashes."
          badge="CSV / JSON"
          badgeColor="bg-cyan-500/10 text-cyan-400 border-cyan-500/20"
          state={rawState}
          onGenerate={generateRaw}
        >
          <FormatPicker
            value={rawFmt}
            onChange={setRawFmt}
            disabled={rawState === "loading"}
            options={[
              { value: "csv", label: "CSV", icon: FileSpreadsheet },
              { value: "json", label: "JSON", icon: FileJson },
            ]}
          />
        </ReportCard>

      </div>

      {/* Info footer */}
      <div className="p-4 rounded-xl bg-card border border-border/50 flex items-start gap-3">
        <Shield className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          All generated reports are stamped with a <span className="text-primary font-mono">Sovereign 144</span> SHA-256 verification hash at time of generation. Reports reflect live data from the Guardian Posse database and are suitable for progress claim, audit, and regulatory submission purposes. AI measurements are advisory — always verify quantities before formal submission.
        </p>
      </div>
    </div>
  );
}
