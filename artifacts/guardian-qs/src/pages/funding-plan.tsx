/**
 * Decommissioning Funding Plan (DFP) / Trust Fund Status Report
 *
 * Required annually by 10 CFR 50.75(f)(1) — each power reactor licensee must
 * report the status of decommissioning funding at 2-year intervals (or annually
 * for licensees that have begun decommissioning).
 *
 * Also satisfies:
 *   - 10 CFR 50.75(b) — minimum financial assurance amounts
 *   - NUREG-1757 Vol. 3 — Financial Assurance, Recordkeeping, and Timeliness
 *   - NEI 07-07 — Industry Financial Assurance Guidance
 */

import { useState, useMemo, useEffect } from "react";
import { HubAutoFill } from "@/components/HubAutoFill";
import {
  DollarSign, Printer, CheckCircle2, AlertCircle, ChevronDown, ChevronUp,
  TrendingUp, TrendingDown, AlertTriangle, Info, Building2, CalendarDays, ExternalLink, X,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";

interface DFPState {
  // Facility
  facilityName: string; docketNumber: string; licenseNumber: string;
  reactorType: string; shutdownDate: string; reportDate: string;
  reportingPeriod: string; preparedBy: string; contactEmail: string;
  nrcRegion: string; licenseeName: string;
  // Current Funding Status
  trustFundBalance: string; fundType: string; trusteeBank: string;
  internalReserveFund: string; surety: string; govtAssurance: string;
  lastContributionDate: string; lastContributionAmt: string;
  // Cost Estimate
  currentDCETotal: string; dceDate: string; dceRevision: string;
  escalationRate: string; costBasisYear: string;
  // Financial Assurance Calculation
  minimumNRCAmount: string; minimumBasis: string;
  adjustmentFactor: string; adjustmentBasis: string;
  // 10 CFR 50.75(c) Formula Indices
  formulaLaborFactor: string; formulaEnergyFactor: string; formulaBurialFactor: string;
  formulaReactorType: string;
  // Funding Projection
  projectedCompletionYear: string; annualContribution: string;
  projectedFundingAtCompletion: string;
  investmentReturnRate: string;
  // Shortfall / Surplus
  shortfallCorrectionPlan: string;
  // Certification
  certificationStatement: string; signatoryName: string;
  signatoryTitle: string; signatoryDate: string;
}

// 10 CFR 50.75(c)(1) base amounts (1986 dollars, as set by regulation)
const NRC_BASE_PWR = 105_000_000; // PWR (≥ 3400 MWt)
const NRC_BASE_BWR = 130_000_000; // BWR (≥ 1900 MWt)
// NRC-published annual escalation factors (from Federal Register, most recent available)
// Labor: Employment Cost Index, Energy: Producer Price Index, Burial: LLRW composite
const NRC_DEFAULTS = { L: "2.14", E: "1.55", B: "10.28" };

const defaultState: DFPState = {
  facilityName: "", docketNumber: "", licenseNumber: "", reactorType: "",
  shutdownDate: "", reportDate: "", reportingPeriod: "", preparedBy: "",
  contactEmail: "", nrcRegion: "", licenseeName: "",
  trustFundBalance: "", fundType: "external-trust", trusteeBank: "",
  internalReserveFund: "0", surety: "0", govtAssurance: "0",
  lastContributionDate: "", lastContributionAmt: "",
  currentDCETotal: "", dceDate: "", dceRevision: "1", escalationRate: "3.5",
  costBasisYear: new Date().getFullYear().toString(),
  minimumNRCAmount: "", minimumBasis: "10 CFR 50.75(c)(1) formula",
  adjustmentFactor: "", adjustmentBasis: "",
  formulaLaborFactor: NRC_DEFAULTS.L, formulaEnergyFactor: NRC_DEFAULTS.E, formulaBurialFactor: NRC_DEFAULTS.B,
  formulaReactorType: "PWR",
  projectedCompletionYear: "", annualContribution: "", projectedFundingAtCompletion: "",
  investmentReturnRate: "2.0",
  shortfallCorrectionPlan: "",
  certificationStatement: "", signatoryName: "", signatoryTitle: "", signatoryDate: "",
};

const SECTIONS = [
  { id: "facility",  label: "1. Facility & Report Information",         reg: "10 CFR 50.75(f)(1)" },
  { id: "status",    label: "2. Current Decommissioning Fund Status",   reg: "10 CFR 50.75(e)" },
  { id: "estimate",  label: "3. Decommissioning Cost Estimate",         reg: "NUREG-1757 Vol. 3 §4" },
  { id: "assurance", label: "4. Minimum Financial Assurance Amount",    reg: "10 CFR 50.75(b)–(c)" },
  { id: "projection",label: "5. Funding Projection",                    reg: "10 CFR 50.75(f)" },
  { id: "shortfall", label: "6. Shortfall / Surplus Analysis",          reg: "10 CFR 50.75(f)(1)(v)" },
  { id: "certify",   label: "7. Certification",                         reg: "10 CFR 50.75(f)(2)" },
];

function isComplete(val: string) { return val.trim().length > 0; }

function secComplete(id: string, d: DFPState): boolean {
  switch (id) {
    case "facility":   return [d.facilityName, d.docketNumber, d.reportDate, d.licenseeName].every(isComplete);
    case "status":     return [d.trustFundBalance, d.fundType, d.trusteeBank].every(isComplete);
    case "estimate":   return [d.currentDCETotal, d.dceDate, d.escalationRate].every(isComplete);
    case "assurance":  return [d.minimumNRCAmount, d.minimumBasis].every(isComplete);
    case "projection": {
      const yr = parseInt(d.projectedCompletionYear);
      const hasFormula = !isNaN(yr) && yr > new Date().getFullYear();
      return isComplete(d.projectedCompletionYear) && (isComplete(d.projectedFundingAtCompletion) || hasFormula);
    }
    case "shortfall":  return true;
    case "certify":    return [d.signatoryName, d.signatoryTitle, d.signatoryDate].every(isComplete);
    default:           return false;
  }
}

interface DcePrefill {
  facilityName: string; facilityType: string;
  totalDCE: number; escalatedDCE: number;
  escalationRate: number; baseYear: number; updatedAt: string;
}
function readDcePrefill(): DcePrefill | null {
  try { return JSON.parse(localStorage.getItem("gqs-dce-prefill") ?? "null"); } catch { return null; }
}

export default function FundingPlan() {
  const [d, setD] = useState<DFPState>(defaultState);
  const [open, setOpen] = useState<Record<string, boolean>>({ facility: true });
  const [hubApplied, setHubApplied] = useState(0);
  const [dcePrefill, setDcePrefill] = useState<DcePrefill | null>(readDcePrefill);
  const [dcePrefillDismissed, setDcePrefillDismissed] = useState(false);
  const applyHub = (hub: import("@/hooks/useProjectHub").ProjectHub) => {
    const termYear = hub.projectedTerminationDate ? hub.projectedTerminationDate.split("-")[0] : "";
    setD(p => ({
      ...p,
      facilityName:               hub.facilityName       || p.facilityName,
      docketNumber:               hub.docketNumber       || p.docketNumber,
      licenseNumber:              hub.licenseNumber      || p.licenseNumber,
      nrcRegion:                  hub.nrcRegion          || p.nrcRegion,
      licenseeName:               hub.licenseeName || hub.clientOrg || p.licenseeName,
      reactorType:                hub.reactorType        || p.reactorType,
      shutdownDate:               hub.shutdownDate       || p.shutdownDate,
      contactEmail:               hub.contactEmail       || p.contactEmail,
      currentDCETotal:            hub.totalCostEstimate  || p.currentDCETotal,
      trustFundBalance:           hub.trustFundBalance   || p.trustFundBalance,
      projectedCompletionYear:    termYear               || p.projectedCompletionYear,
    }));
    setHubApplied(p => p + 1);
  };

  const set = (k: keyof DFPState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD(prev => ({ ...prev, [k]: e.target.value }));
  const setVal = (k: keyof DFPState, v: string) => setD(prev => ({ ...prev, [k]: v }));
  const toggle = (id: string) => setOpen(prev => ({ ...prev, [id]: !prev[id] }));

  const completedCount = SECTIONS.filter(s => secComplete(s.id, d)).length;
  const pct = Math.round((completedCount / SECTIONS.length) * 100);

  const totalFunding = useMemo(() => {
    const trust = parseFloat(d.trustFundBalance.replace(/[^0-9.-]/g, "")) || 0;
    const reserve = parseFloat(d.internalReserveFund.replace(/[^0-9.-]/g, "")) || 0;
    const surety = parseFloat(d.surety.replace(/[^0-9.-]/g, "")) || 0;
    const govt = parseFloat(d.govtAssurance.replace(/[^0-9.-]/g, "")) || 0;
    return trust + reserve + surety + govt;
  }, [d.trustFundBalance, d.internalReserveFund, d.surety, d.govtAssurance]);

  const dce = parseFloat(d.currentDCETotal.replace(/[^0-9.-]/g, "")) || 0;
  const minAmt = parseFloat(d.minimumNRCAmount.replace(/[^0-9.-]/g, "")) || 0;
  const shortfall = minAmt - totalFunding;
  const isAdequate = totalFunding >= minAmt;

  // 10 CFR 50.75(c)(1) formula calculation
  const formulaResult = useMemo(() => {
    const L  = parseFloat(d.formulaLaborFactor)  || 0;
    const E  = parseFloat(d.formulaEnergyFactor) || 0;
    const B  = parseFloat(d.formulaBurialFactor) || 0;
    if (L <= 0 || E <= 0 || B <= 0) return null;
    const base    = d.formulaReactorType === "BWR" ? NRC_BASE_BWR : NRC_BASE_PWR;
    const reactor = d.formulaReactorType === "BWR" ? "BWR" : "PWR";
    // 10 CFR 50.75(c)(1): Min = Base × [0.65L + 0.13E + 0.22B]
    const minimum = base * (0.65 * L + 0.13 * E + 0.22 * B);
    return { minimum, L, E, B, base, reactor, laborComponent: base * 0.65 * L, energyComponent: base * 0.13 * E, burialComponent: base * 0.22 * B };
  }, [d.formulaLaborFactor, d.formulaEnergyFactor, d.formulaBurialFactor, d.formulaReactorType]);

  const fmt = (n: number) => n > 0 ? "$" + n.toLocaleString(undefined, { maximumFractionDigits: 0 }) : "—";
  const fmtPct = (n: number) => n.toFixed(1) + "%";

  // ── Portfolio Risk EMV — read from Risk Register localStorage bridge ──────
  const portfolioRiskEmv = useMemo(() => {
    try {
      const keys = Object.keys(localStorage).filter(k => k.startsWith("gqs-risk-emv-"));
      return keys.reduce((acc, k) => {
        try {
          const v = JSON.parse(localStorage.getItem(k) ?? "{}");
          return { emv: acc.emv + (v.emv ?? 0), costExposure: acc.costExposure + (v.totalCostExposure ?? 0), open: acc.open + (v.openCount ?? 0), high: acc.high + (v.highCount ?? 0) };
        } catch { return acc; }
      }, { emv: 0, costExposure: 0, open: 0, high: 0 });
    } catch { return null; }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Section 5 — Live Funding Projection Calculator ────────────────────────
  const projectionCalc = useMemo(() => {
    const trust     = parseFloat(d.trustFundBalance.replace(/[^0-9.-]/g, ""))   || 0;
    const reserve   = parseFloat(d.internalReserveFund.replace(/[^0-9.-]/g, "")) || 0;
    const surety    = parseFloat(d.surety.replace(/[^0-9.-]/g, ""))             || 0;
    const govt      = parseFloat(d.govtAssurance.replace(/[^0-9.-]/g, ""))      || 0;
    const totalNow  = trust + reserve + surety + govt;
    const contrib   = parseFloat(d.annualContribution.replace(/[^0-9.-]/g, "")) || 0;
    const r         = (parseFloat(d.investmentReturnRate) || 0) / 100;
    const escRate   = (parseFloat(d.escalationRate) || 0) / 100;
    const dceBase   = parseFloat(d.currentDCETotal.replace(/[^0-9.-]/g, ""))    || 0;
    const completionYear = parseInt(d.projectedCompletionYear) || 0;
    const currentYear    = new Date().getFullYear();
    const n = completionYear - currentYear;
    if (n <= 0 || completionYear === 0) return null;

    // Future value of current total fund balance at investment return rate
    const fvBalance = totalNow * Math.pow(1 + r, n);
    // Future value of annual contributions (ordinary annuity)
    const fvContrib = r > 0
      ? contrib * (Math.pow(1 + r, n) - 1) / r
      : contrib * n;
    const fvTotal       = fvBalance + fvContrib;
    // Capital gains = growth above contributions and principal
    const totalContributions = contrib * n;
    const capitalGains       = fvTotal - totalNow - totalContributions;
    const capitalGainsPct    = totalNow > 0 ? (capitalGains / totalNow) * 100 : 0;
    // Projected DCE at completion (cost escalation)
    const dceAtCompletion = dceBase > 0 ? dceBase * Math.pow(1 + escRate, n) : 0;
    // Coverage ratio (win rate)
    const coverageRatio   = dceAtCompletion > 0 ? fvTotal / dceAtCompletion : null;
    const netAtCompletion = dceAtCompletion > 0 ? fvTotal - dceAtCompletion : null;
    // Real net return (investment return minus cost escalation)
    const realNetReturn   = r - escRate;

    // Year-by-year schedule (up to 15 years or n years)
    const schedule: Array<{ year: number; fund: number; dce: number; gains: number; coverage: number }> = [];
    let bal = totalNow;
    for (let i = 1; i <= Math.min(n, 20); i++) {
      bal = bal * (1 + r) + contrib;
      const dceY = dceBase > 0 ? dceBase * Math.pow(1 + escRate, i) : 0;
      schedule.push({ year: currentYear + i, fund: bal, dce: dceY, gains: bal - totalNow - contrib * i, coverage: dceY > 0 ? bal / dceY : 0 });
    }

    return { n, totalNow, fvBalance, fvContrib, fvTotal, capitalGains, capitalGainsPct, totalContributions, dceAtCompletion, coverageRatio, netAtCompletion, realNetReturn, schedule };
  }, [d.trustFundBalance, d.internalReserveFund, d.surety, d.govtAssurance, d.annualContribution, d.investmentReturnRate, d.escalationRate, d.currentDCETotal, d.projectedCompletionYear]);

  // Persist coverage ratio to localStorage → Program Dashboard reads it
  useEffect(() => {
    if (projectionCalc?.coverageRatio == null) return;
    try {
      localStorage.setItem("gqs-dfp-coverage", JSON.stringify({
        coverageRatio: projectionCalc.coverageRatio,
        coveragePct: projectionCalc.coverageRatio * 100,
        fvTotal: projectionCalc.fvTotal,
        dceAtCompletion: projectionCalc.dceAtCompletion,
        netAtCompletion: projectionCalc.netAtCompletion,
        capitalGains: projectionCalc.capitalGains,
        facilityName: d.facilityName,
        completionYear: d.projectedCompletionYear,
        updatedAt: new Date().toISOString(),
      }));
    } catch { /* localStorage unavailable */ }
  }, [projectionCalc?.coverageRatio, projectionCalc?.fvTotal, projectionCalc?.dceAtCompletion, projectionCalc?.netAtCompletion, projectionCalc?.capitalGains, d.facilityName, d.projectedCompletionYear]);

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6 print:p-0">
      <div className="hidden print:block mb-4">
        <h1 className="text-xl font-bold">DECOMMISSIONING FUNDING PLAN — STATUS REPORT</h1>
        <p className="text-sm">10 CFR 50.75(f)(1) | {d.facilityName} — Docket {d.docketNumber}</p>
        <p className="text-sm">Report Period: {d.reportingPeriod} | Submitted: {d.reportDate}</p>
        <hr className="my-2" />
      </div>

      <div className="print:hidden">
        {/* DCE Prefill Banner — from Kojie Tools DecomCostEstimate */}
        {dcePrefill != null && !dcePrefillDismissed && (
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-4 py-3">
            <ExternalLink className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-emerald-300">Kojie Tools DCE Available</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                A Decommissioning Cost Estimate of{" "}
                <span className="font-mono font-semibold text-foreground">
                  ${(dcePrefill.escalatedDCE / 1_000_000).toFixed(2)}M
                </span>{" "}
                (escalated) was exported from Kojie Tools
                {dcePrefill.facilityName ? ` for ${dcePrefill.facilityName}` : ""}.
                Apply it to the Cost Estimate section below?
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => {
                  setD(p => ({
                    ...p,
                    facilityName:     dcePrefill.facilityName || p.facilityName,
                    currentDCETotal:  String(Math.round(dcePrefill.escalatedDCE)),
                    escalationRate:   String(dcePrefill.escalationRate),
                  }));
                  setDcePrefillDismissed(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-semibold hover:bg-emerald-500/25 transition-colors"
              >
                Apply
              </button>
              <button
                onClick={() => setDcePrefillDismissed(true)}
                className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <DollarSign className="h-6 w-6 text-orange-400" />
              <h1 className="text-2xl font-bold text-white">Decommissioning Funding Plan</h1>
            </div>
            <p className="text-slate-400 text-sm">10 CFR 50.75(f)(1) · NUREG-1757 Vol. 3 — Financial Assurance Status Report</p>
            <div className="flex gap-2 mt-2 flex-wrap">
              <Badge variant="outline" className="text-xs border-orange-400 text-orange-300">10 CFR 50.75</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">NUREG-1757 Vol. 3</Badge>
              <Badge variant="outline" className="text-xs border-slate-500 text-slate-300">Annual Report</Badge>
            </div>
          </div>
          <Button onClick={() => window.print()} variant="outline" className="border-slate-600">
            <Printer className="h-4 w-4 mr-2" /> Print / Export PDF
          </Button>
        </div>

        {/* Funding Status Dashboard */}
        {(d.trustFundBalance || d.minimumNRCAmount) && (
          <div className={`mt-4 grid grid-cols-2 gap-4 ${projectionCalc ? "md:grid-cols-4" : "md:grid-cols-3"}`}>
            <Card className="bg-slate-800/80 border-slate-700">
              <CardContent className="p-4 text-center">
                <p className="text-xs text-slate-400 mb-1">Total Funds Available</p>
                <p className="text-xl font-bold text-white">{fmt(totalFunding)}</p>
                {projectionCalc && <p className="text-[10px] text-slate-500 mt-0.5">Today</p>}
              </CardContent>
            </Card>
            <Card className="bg-slate-800/80 border-slate-700">
              <CardContent className="p-4 text-center">
                <p className="text-xs text-slate-400 mb-1">Min. NRC Required Amount</p>
                <p className="text-xl font-bold text-orange-400">{fmt(minAmt)}</p>
                {projectionCalc && <p className="text-[10px] text-slate-500 mt-0.5">10 CFR 50.75(b)–(c)</p>}
              </CardContent>
            </Card>
            <Card className={`border ${isAdequate ? "bg-green-950/40 border-green-700/50" : "bg-red-950/40 border-red-700/50"}`}>
              <CardContent className="p-4 text-center">
                <p className="text-xs text-slate-400 mb-1">{isAdequate ? "Current Surplus" : "Current Shortfall"}</p>
                <div className="flex items-center justify-center gap-1">
                  {isAdequate
                    ? <TrendingUp className="h-5 w-5 text-green-400" />
                    : <TrendingDown className="h-5 w-5 text-red-400" />}
                  <p className={`text-xl font-bold ${isAdequate ? "text-green-400" : "text-red-400"}`}>
                    {minAmt > 0 ? fmt(Math.abs(shortfall)) : "—"}
                  </p>
                </div>
                {!isAdequate && minAmt > 0 && (
                  <p className="text-xs text-red-300 mt-1">Corrective action required</p>
                )}
              </CardContent>
            </Card>
            {projectionCalc && (
              <Card className={`border ${projectionCalc.coverageRatio == null ? "bg-slate-800/60 border-slate-700" : projectionCalc.coverageRatio >= 1 ? "bg-green-950/40 border-green-700/50" : "bg-red-950/40 border-red-700/50"}`}>
                <CardContent className="p-4 text-center">
                  <p className="text-xs text-slate-400 mb-1">Win Rate (Coverage @ {d.projectedCompletionYear})</p>
                  <p className={`text-xl font-bold font-mono ${projectionCalc.coverageRatio == null ? "text-slate-400" : projectionCalc.coverageRatio >= 1 ? "text-green-400" : "text-red-400"}`}>
                    {projectionCalc.coverageRatio != null ? fmtPct(projectionCalc.coverageRatio * 100) : "—"}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {projectionCalc.coverageRatio != null
                      ? projectionCalc.coverageRatio >= 1 ? "✓ Fully funded at completion" : "⚠ Fund below DCE at completion"
                      : "Enter DCE to compute"}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        <Card className="mt-4 bg-slate-800/50 border-slate-700">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-300">Report Completeness</span>
              <span className="text-sm font-bold text-orange-400">{completedCount} / {SECTIONS.length} sections</span>
            </div>
            <Progress value={pct} className="h-2" />
          </CardContent>
        </Card>
      </div>

      <HubAutoFill
        onApply={applyHub}
        fields={["Facility Name", "Docket No.", "License No.", "NRC Region", "Licensee", "Reactor Type", "Shutdown Date", "DCE Total", "Trust Fund Balance", "Projected Completion Year"]}
        projectId={null}
        appliedCount={hubApplied}
      />

      {SECTIONS.map(sec => {
        const done = secComplete(sec.id, d);
        const isOpen = open[sec.id];
        return (
          <Card key={sec.id} className={`border ${done ? "border-green-700/60" : "border-slate-700"} bg-slate-900/60`}>
            <CardHeader className="p-4 cursor-pointer flex flex-row items-center justify-between" onClick={() => toggle(sec.id)}>
              <div className="flex items-center gap-3">
                <DollarSign className={`h-5 w-5 ${done ? "text-green-400" : "text-orange-400"}`} />
                <div>
                  <p className="font-semibold text-white text-sm">{sec.label}</p>
                  <p className="text-xs text-slate-500">{sec.reg}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {done ? <CheckCircle2 className="h-5 w-5 text-green-400" /> : <AlertCircle className="h-5 w-5 text-slate-500" />}
                {isOpen ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
              </div>
            </CardHeader>
            {isOpen && (
              <CardContent className="px-4 pb-4 pt-0 space-y-4">
                {sec.id === "facility" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Facility Name *</Label><Input value={d.facilityName} onChange={set("facilityName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Docket Number *</Label><Input value={d.docketNumber} onChange={set("docketNumber")} placeholder="50-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>License Number</Label><Input value={d.licenseNumber} onChange={set("licenseNumber")} placeholder="NPF-000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Licensee Legal Name *</Label><Input value={d.licenseeName} onChange={set("licenseeName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Report Date *</Label><Input type="date" value={d.reportDate} onChange={set("reportDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Reporting Period</Label><Input value={d.reportingPeriod} onChange={set("reportingPeriod")} placeholder="Jan 1 – Dec 31, 2025" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Reactor Type</Label>
                        <Select value={d.reactorType} onValueChange={v => setVal("reactorType", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>{["PWR","BWR","Research Reactor","Materials License"].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                      <div><Label>Shutdown Date</Label><Input type="date" value={d.shutdownDate} onChange={set("shutdownDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>NRC Region</Label>
                        <Select value={d.nrcRegion} onValueChange={v => setVal("nrcRegion", v)}>
                          <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                          <SelectContent>{["Region I","Region II","Region III","Region IV"].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Prepared By</Label><Input value={d.preparedBy} onChange={set("preparedBy")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Contact Email</Label><Input value={d.contactEmail} onChange={set("contactEmail")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "status" && (
                  <>
                    <div className="p-3 bg-blue-950/40 border border-blue-800/50 rounded text-blue-300 text-xs mb-2">
                      <Info className="h-3 w-3 inline mr-1" />
                      10 CFR 50.75(e) allows financial assurance through external trust funds, prepayment, surety bonds, letters of credit, government indemnity, or a combination (statement of intent for government licensees).
                    </div>
                    <div><Label>Fund Type *</Label>
                      <Select value={d.fundType} onValueChange={v => setVal("fundType", v)}>
                        <SelectTrigger className="bg-slate-800 border-slate-600 mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="external-trust">External Trust Fund (Qualified / Non-qualified)</SelectItem>
                          <SelectItem value="prepayment">Prepayment (funds held by NRC)</SelectItem>
                          <SelectItem value="surety">Surety Bond / Letter of Credit</SelectItem>
                          <SelectItem value="government">Government Indemnity / Statement of Intent</SelectItem>
                          <SelectItem value="combination">Combination of Methods</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Trust Fund Balance (as of report date) *</Label><Input value={d.trustFundBalance} onChange={set("trustFundBalance")} placeholder="$125,000,000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Trustee / Fund Administrator *</Label><Input value={d.trusteeBank} onChange={set("trusteeBank")} placeholder="First National Bank Decommissioning Trust" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Internal Reserve Fund</Label><Input value={d.internalReserveFund} onChange={set("internalReserveFund")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Surety / Letter of Credit</Label><Input value={d.surety} onChange={set("surety")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Government Assurance</Label><Input value={d.govtAssurance} onChange={set("govtAssurance")} placeholder="0" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Last Contribution Date</Label><Input type="date" value={d.lastContributionDate} onChange={set("lastContributionDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Last Contribution Amount</Label><Input value={d.lastContributionAmt} onChange={set("lastContributionAmt")} placeholder="$8,500,000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    {totalFunding > 0 && (
                      <div className="p-3 bg-slate-800 rounded text-sm">
                        <strong className="text-white">Total Decommissioning Funds Available:</strong>
                        <span className="text-orange-400 ml-2 font-bold">{fmt(totalFunding)}</span>
                      </div>
                    )}
                  </>
                )}

                {sec.id === "estimate" && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Current DCE Total *</Label><Input value={d.currentDCETotal} onChange={set("currentDCETotal")} placeholder="$245,000,000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>DCE Date *</Label><Input type="date" value={d.dceDate} onChange={set("dceDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>DCE Revision</Label><Input value={d.dceRevision} onChange={set("dceRevision")} placeholder="3" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Cost Basis Year</Label><Input value={d.costBasisYear} onChange={set("costBasisYear")} placeholder="2025" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Escalation Rate (%/yr) *</Label><Input value={d.escalationRate} onChange={set("escalationRate")} placeholder="3.5" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    {dce > 0 && (
                      <div className="p-3 bg-slate-800 rounded text-sm grid grid-cols-2 gap-4">
                        <div><span className="text-slate-400">DCE (current dollars):</span> <strong className="text-white ml-1">{fmt(dce)}</strong></div>
                        <div><span className="text-slate-400">Escalation rate:</span> <strong className="text-white ml-1">{d.escalationRate}%/yr</strong></div>
                      </div>
                    )}
                  </>
                )}

                {sec.id === "assurance" && (
                  <>
                    {/* 10 CFR 50.75(c)(1) Formula Calculator */}
                    <div className="border border-orange-700/40 rounded-lg overflow-hidden mb-2">
                      <div className="bg-orange-950/40 px-4 py-2 border-b border-orange-700/30">
                        <p className="text-orange-300 text-xs font-semibold uppercase tracking-wide">10 CFR 50.75(c)(1) — NRC Minimum Financial Assurance Formula Calculator</p>
                        <p className="text-slate-400 text-xs mt-0.5">Min = Base × [0.65 L + 0.13 E + 0.22 B] · NRC publishes Labor, Energy, and Burial indices annually in the Federal Register</p>
                      </div>
                      <div className="p-4 space-y-4 bg-slate-900/60">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <div>
                            <Label className="text-slate-400 text-xs">Reactor Type</Label>
                            <Select value={d.formulaReactorType} onValueChange={v => setVal("formulaReactorType", v)}>
                              <SelectTrigger className="bg-slate-800 border-slate-600 mt-1 text-xs h-8"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="PWR">PWR — Base $105M</SelectItem>
                                <SelectItem value="BWR">BWR — Base $130M</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label className="text-slate-400 text-xs">Labor Factor L <span className="text-slate-500">(NRC ECI index)</span></Label>
                            <Input value={d.formulaLaborFactor} onChange={set("formulaLaborFactor")} placeholder={NRC_DEFAULTS.L} className="bg-slate-800 border-slate-600 mt-1 text-xs h-8" type="number" step="0.01" />
                          </div>
                          <div>
                            <Label className="text-slate-400 text-xs">Energy Factor E <span className="text-slate-500">(NRC PPI index)</span></Label>
                            <Input value={d.formulaEnergyFactor} onChange={set("formulaEnergyFactor")} placeholder={NRC_DEFAULTS.E} className="bg-slate-800 border-slate-600 mt-1 text-xs h-8" type="number" step="0.01" />
                          </div>
                          <div>
                            <Label className="text-slate-400 text-xs">Burial Factor B <span className="text-slate-500">(NRC LLRW index)</span></Label>
                            <Input value={d.formulaBurialFactor} onChange={set("formulaBurialFactor")} placeholder={NRC_DEFAULTS.B} className="bg-slate-800 border-slate-600 mt-1 text-xs h-8" type="number" step="0.01" />
                          </div>
                        </div>
                        {formulaResult && (
                          <div className="bg-slate-800/60 rounded-lg p-3 space-y-2">
                            <div className="grid grid-cols-3 gap-3 text-xs font-mono">
                              <div className="text-center">
                                <p className="text-slate-500 uppercase text-[10px]">Labor (65%)</p>
                                <p className="text-white font-bold">{fmt(formulaResult.laborComponent)}</p>
                                <p className="text-slate-500">{formulaResult.base === NRC_BASE_PWR ? "$105M" : "$130M"} × 0.65 × {formulaResult.L}</p>
                              </div>
                              <div className="text-center">
                                <p className="text-slate-500 uppercase text-[10px]">Energy (13%)</p>
                                <p className="text-white font-bold">{fmt(formulaResult.energyComponent)}</p>
                                <p className="text-slate-500">{formulaResult.base === NRC_BASE_PWR ? "$105M" : "$130M"} × 0.13 × {formulaResult.E}</p>
                              </div>
                              <div className="text-center">
                                <p className="text-slate-500 uppercase text-[10px]">Burial (22%)</p>
                                <p className="text-white font-bold">{fmt(formulaResult.burialComponent)}</p>
                                <p className="text-slate-500">{formulaResult.base === NRC_BASE_PWR ? "$105M" : "$130M"} × 0.22 × {formulaResult.B}</p>
                              </div>
                            </div>
                            <div className="border-t border-slate-700 pt-2 flex items-center justify-between">
                              <div>
                                <p className="text-slate-400 text-xs uppercase">10 CFR 50.75(c)(1) Minimum Required ({formulaResult.reactor})</p>
                                <p className="text-orange-400 text-xl font-bold font-mono">{fmt(formulaResult.minimum)}</p>
                                <p className="text-slate-500 text-xs">Note: Use the higher of this formula amount or the site-specific DCE per 10 CFR 50.75(b)(1)</p>
                              </div>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setVal("minimumNRCAmount", Math.round(formulaResult.minimum).toString());
                                  setVal("minimumBasis", `10 CFR 50.75(c)(1) formula — ${formulaResult.reactor} base $${formulaResult.base === NRC_BASE_PWR ? "105M" : "130M"} × [0.65×${formulaResult.L} + 0.13×${formulaResult.E} + 0.22×${formulaResult.B}] = ${fmt(formulaResult.minimum)}`);
                                }}
                                className="border-orange-600 text-orange-300 hover:bg-orange-900/30 text-xs shrink-0"
                              >
                                Apply to Form ↓
                              </Button>
                            </div>
                          </div>
                        )}
                        <p className="text-slate-500 text-xs">NRC publishes updated L, E, B factors annually in the Federal Register (typically Feb–April each year). Verify against the most recent notice before submitting. Base amounts set by 10 CFR 50.75(c)(1) table (1986 dollars, unchanged since promulgation).</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Minimum NRC Required Amount *</Label><Input value={d.minimumNRCAmount} onChange={set("minimumNRCAmount")} placeholder="$105,000,000" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Calculation Basis</Label><Input value={d.minimumBasis} onChange={set("minimumBasis")} placeholder="10 CFR 50.75(c)(1) formula — NRC Table 2026 indices" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div><Label>Site-Specific Adjustment Factor</Label><Input value={d.adjustmentFactor} onChange={set("adjustmentFactor")} placeholder="1.15" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Adjustment Basis</Label><Input value={d.adjustmentBasis} onChange={set("adjustmentBasis")} placeholder="Site-specific DCE exceeds minimum formula amount; higher amount applies per 10 CFR 50.75(b)(1)" className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                  </>
                )}

                {sec.id === "projection" && (
                  <>
                    {/* ── Input Row ── */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <Label>Projected Completion Year *</Label>
                        <Input value={d.projectedCompletionYear} onChange={set("projectedCompletionYear")} placeholder={String(new Date().getFullYear() + 7)} className="bg-slate-800 border-slate-600 mt-1" />
                      </div>
                      <div>
                        <Label>Annual Investment Return Rate (%/yr)</Label>
                        <Input value={d.investmentReturnRate} onChange={set("investmentReturnRate")} placeholder="2.0" type="number" step="0.1" min="0" max="20" className="bg-slate-800 border-slate-600 mt-1" />
                        <p className="text-[10px] text-slate-500 mt-0.5">NUREG-1757 conservative: 2.0%</p>
                      </div>
                      <div>
                        <Label>Planned Annual Contribution ($)</Label>
                        <Input value={d.annualContribution} onChange={set("annualContribution")} placeholder="$12,000,000" className="bg-slate-800 border-slate-600 mt-1" />
                      </div>
                      <div>
                        <Label>Override — Fund Balance at Completion *</Label>
                        <Input value={d.projectedFundingAtCompletion} onChange={set("projectedFundingAtCompletion")} placeholder="Auto-calculated below" className="bg-slate-800 border-slate-600 mt-1" />
                        <p className="text-[10px] text-slate-500 mt-0.5">Leave blank to use the formula result</p>
                      </div>
                    </div>

                    {/* ── Live Projection Calculator ── */}
                    {projectionCalc ? (
                      <div className="border border-orange-700/30 rounded-xl overflow-hidden">
                        <div className="bg-orange-950/30 px-4 py-2 border-b border-orange-700/20">
                          <p className="text-orange-300 text-xs font-semibold uppercase tracking-wide">Live Funding Projection — 10 CFR 50.75 · NUREG-1757 Vol. 3</p>
                          <p className="text-slate-400 text-xs mt-0.5">
                            FV = PV×(1+r)ⁿ + PMT×[(1+r)ⁿ−1]/r · r = {d.investmentReturnRate || "0"}%/yr investment return · Cost escalation {d.escalationRate || "3.5"}%/yr · n = {projectionCalc.n} years
                          </p>
                        </div>

                        {/* KPI row */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-0 divide-x divide-slate-700/50 bg-slate-900/60">
                          {[
                            { label: "Projected Fund at Completion", value: fmt(projectionCalc.fvTotal), sub: `in ${projectionCalc.n} yrs`, cls: "text-orange-400" },
                            { label: "Capital Gains Earned", value: fmt(projectionCalc.capitalGains), sub: `${fmtPct(projectionCalc.capitalGainsPct)} of starting balance`, cls: "text-cyan-400" },
                            { label: "Projected DCE at Completion", value: projectionCalc.dceAtCompletion > 0 ? fmt(projectionCalc.dceAtCompletion) : "Enter DCE above", sub: `${d.escalationRate || "3.5"}%/yr escalation`, cls: "text-slate-300" },
                            { label: "Coverage Ratio (Win Rate)", value: projectionCalc.coverageRatio != null ? fmtPct(projectionCalc.coverageRatio * 100) : "—", sub: projectionCalc.coverageRatio != null ? (projectionCalc.coverageRatio >= 1 ? "✓ Fully funded" : "⚠ Under-funded") : "Enter DCE", cls: projectionCalc.coverageRatio == null ? "text-slate-400" : projectionCalc.coverageRatio >= 1 ? "text-green-400" : "text-red-400" },
                          ].map(k => (
                            <div key={k.label} className="p-4 text-center">
                              <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-1">{k.label}</p>
                              <p className={`text-lg font-bold font-mono ${k.cls}`}>{k.value}</p>
                              <p className="text-[10px] text-slate-500 mt-0.5">{k.sub}</p>
                            </div>
                          ))}
                        </div>

                        {/* Fund composition breakdown */}
                        <div className="px-4 py-3 bg-slate-900/40 border-t border-slate-700/40 grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                          {[
                            { label: "Starting Balance (all sources)", value: fmt(projectionCalc.totalNow), cls: "text-slate-300" },
                            { label: "Future Value of Balance", value: fmt(projectionCalc.fvBalance), cls: "text-blue-400" },
                            { label: "FV of Annual Contributions", value: fmt(projectionCalc.fvContrib), cls: "text-violet-400" },
                            { label: "Real Net Return (r − esc)", value: fmtPct(projectionCalc.realNetReturn * 100), cls: projectionCalc.realNetReturn >= 0 ? "text-green-400" : "text-red-400" },
                          ].map(k => (
                            <div key={k.label}>
                              <p className="text-[10px] text-slate-500 uppercase tracking-wider">{k.label}</p>
                              <p className={`font-mono font-bold ${k.cls}`}>{k.value}</p>
                            </div>
                          ))}
                        </div>

                        {/* Net at completion banner */}
                        {projectionCalc.netAtCompletion != null && (
                          <div className={`px-4 py-2.5 border-t text-xs font-semibold flex items-center justify-between ${projectionCalc.netAtCompletion >= 0 ? "border-green-700/30 bg-green-950/30 text-green-300" : "border-red-700/30 bg-red-950/30 text-red-300"}`}>
                            <span>{projectionCalc.netAtCompletion >= 0 ? "✓ Projected surplus at completion:" : "⚠ Projected shortfall at completion:"}</span>
                            <span className="font-mono text-sm">{fmt(Math.abs(projectionCalc.netAtCompletion))}</span>
                          </div>
                        )}

                        {/* Year-by-year table */}
                        <div className="px-4 pb-4 pt-3 border-t border-slate-700/40">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-[10px] font-mono text-slate-400 uppercase tracking-wider">Year-by-Year Fund Growth vs DCE Escalation</p>
                            <button
                              onClick={() => setVal("projectedFundingAtCompletion", Math.round(projectionCalc.fvTotal).toString())}
                              className="text-[10px] px-3 py-1 rounded border border-orange-600/40 text-orange-300 hover:bg-orange-900/30 transition-colors font-mono"
                            >
                              Apply {fmt(projectionCalc.fvTotal)} to form →
                            </button>
                          </div>
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b border-slate-700 text-[10px] font-mono text-slate-400 uppercase">
                                  <th className="text-left py-1.5 pr-3">Year</th>
                                  <th className="text-right pr-3">Projected Fund</th>
                                  <th className="text-right pr-3">Capital Gains (cum.)</th>
                                  {projectionCalc.schedule[0]?.dce > 0 && <th className="text-right pr-3">Escalated DCE</th>}
                                  {projectionCalc.schedule[0]?.dce > 0 && <th className="text-right">Coverage %</th>}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800/60">
                                {projectionCalc.schedule.map(row => (
                                  <tr key={row.year} className={`hover:bg-slate-800/30 ${row.year === parseInt(d.projectedCompletionYear) ? "bg-orange-950/20 font-semibold" : ""}`}>
                                    <td className="py-1.5 pr-3 font-mono text-slate-300">{row.year}{row.year === parseInt(d.projectedCompletionYear) ? " ←" : ""}</td>
                                    <td className="text-right pr-3 font-mono text-orange-300">{fmt(row.fund)}</td>
                                    <td className={`text-right pr-3 font-mono ${row.gains >= 0 ? "text-cyan-400/80" : "text-slate-500"}`}>{row.gains > 0 ? "+" : ""}{fmt(row.gains)}</td>
                                    {row.dce > 0 && <td className="text-right pr-3 font-mono text-slate-400">{fmt(row.dce)}</td>}
                                    {row.dce > 0 && (
                                      <td className={`text-right font-mono font-bold ${row.coverage >= 1 ? "text-green-400" : row.coverage >= 0.85 ? "text-yellow-400" : "text-red-400"}`}>
                                        {fmtPct(row.coverage * 100)}
                                      </td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-lg border border-slate-700/40 bg-slate-800/30 text-sm text-slate-400 text-center">
                        Enter a Projected Completion Year, Current Fund Balance (Section 2), and DCE Total (Section 3) to activate the live projection calculator.
                      </div>
                    )}
                  </>
                )}

                {sec.id === "shortfall" && (
                  <>
                    {/* ── Today's Status ── */}
                    {minAmt > 0 && totalFunding > 0 ? (
                      <div className={`p-4 rounded border ${isAdequate ? "bg-green-950/40 border-green-700/50" : "bg-red-950/40 border-red-700/50"}`}>
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-2 font-mono">Current Status (As of Today)</p>
                        <div className="flex items-center gap-2 mb-2">
                          {isAdequate
                            ? <><CheckCircle2 className="h-5 w-5 text-green-400" /><span className="text-green-300 font-semibold">Funding Adequate</span></>
                            : <><AlertTriangle className="h-5 w-5 text-red-400" /><span className="text-red-300 font-semibold">Funding Shortfall — Corrective Action Required</span></>
                          }
                        </div>
                        <div className="grid grid-cols-3 gap-4 text-sm">
                          <div><span className="text-slate-400">Available:</span> <strong className="text-white">{fmt(totalFunding)}</strong></div>
                          <div><span className="text-slate-400">Required (NRC Min):</span> <strong className="text-orange-400">{fmt(minAmt)}</strong></div>
                          <div><span className="text-slate-400">{isAdequate ? "Surplus" : "Shortfall"}:</span> <strong className={isAdequate ? "text-green-400" : "text-red-400"}>{fmt(Math.abs(shortfall))}</strong></div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-500 text-sm">Complete Sections 2 and 4 to see the shortfall/surplus analysis.</p>
                    )}

                    {/* ── Risk Contingency Reserve — bridged from Risk Register ── */}
                    {portfolioRiskEmv && portfolioRiskEmv.emv > 0 && (
                      <div className={`p-4 rounded border ${(portfolioRiskEmv.emv > Math.abs(shortfall) || portfolioRiskEmv.emv > totalFunding * 0.05) ? "bg-yellow-950/30 border-yellow-700/40" : "bg-slate-800/60 border-slate-700/40"}`}>
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-2 font-mono">Risk Register — Portfolio Contingency Reserve Check</p>
                        <div className="flex items-center gap-2 mb-2">
                          <AlertTriangle className={`h-4 w-4 ${portfolioRiskEmv.emv > Math.abs(shortfall) ? "text-yellow-400" : "text-slate-400"}`} />
                          <span className="text-slate-300 font-semibold text-sm">
                            {portfolioRiskEmv.open} open risk{portfolioRiskEmv.open !== 1 ? "s" : ""} ({portfolioRiskEmv.high} high-score) from linked Risk Register{portfolioRiskEmv.open > 1 ? "s" : ""}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                          <div>
                            <span className="text-slate-400">Expected Monetary Value (EMV):</span>
                            <strong className="text-yellow-400 font-mono block">{fmt(Math.round(portfolioRiskEmv.emv))}</strong>
                            <span className="text-[10px] text-slate-500">Σ(probability × cost impact) per open risk</span>
                          </div>
                          <div>
                            <span className="text-slate-400">Max Cost Exposure:</span>
                            <strong className="text-orange-400 font-mono block">{fmt(portfolioRiskEmv.costExposure)}</strong>
                            <span className="text-[10px] text-slate-500">Sum of all open risk cost impacts</span>
                          </div>
                          <div>
                            <span className="text-slate-400">Contingency Gap:</span>
                            {minAmt > 0 ? (
                              <>
                                <strong className={`font-mono block ${isAdequate && portfolioRiskEmv.emv <= Math.abs(shortfall) ? "text-green-400" : "text-red-400"}`}>
                                  {fmt(Math.max(0, portfolioRiskEmv.emv - Math.abs(isAdequate ? shortfall * -1 : shortfall)))}
                                </strong>
                                <span className="text-[10px] text-slate-500">EMV not covered by surplus / reserve</span>
                              </>
                            ) : (
                              <strong className="text-slate-500 block">Enter NRC minimum to compute</strong>
                            )}
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-2">
                          Risk data auto-synced from the Risk Register. Open a project → Risk Register to update. EMV methodology: P(occurrence) × cost impact.
                        </p>
                      </div>
                    )}

                    {/* ── Projected at Completion ── */}
                    {projectionCalc && projectionCalc.netAtCompletion != null && (
                      <div className={`p-4 rounded border ${projectionCalc.netAtCompletion >= 0 ? "bg-green-950/30 border-green-700/40" : "bg-red-950/30 border-red-700/40"}`}>
                        <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-2 font-mono">Projected Status at Completion ({d.projectedCompletionYear})</p>
                        <div className="flex items-center gap-2 mb-3">
                          {projectionCalc.netAtCompletion >= 0
                            ? <><TrendingUp className="h-5 w-5 text-green-400" /><span className="text-green-300 font-semibold">Projected Fully Funded — {projectionCalc.coverageRatio != null ? fmtPct(projectionCalc.coverageRatio * 100) : "—"} Coverage</span></>
                            : <><TrendingDown className="h-5 w-5 text-red-400" /><span className="text-red-300 font-semibold">Projected Shortfall at Completion — Corrective Action Required</span></>
                          }
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div><span className="text-slate-400">Projected Fund:</span> <strong className="text-orange-300 font-mono">{fmt(projectionCalc.fvTotal)}</strong></div>
                          <div><span className="text-slate-400">Capital Gains:</span> <strong className="text-cyan-400 font-mono">+{fmt(projectionCalc.capitalGains)}</strong></div>
                          <div><span className="text-slate-400">Escalated DCE:</span> <strong className="text-slate-300 font-mono">{fmt(projectionCalc.dceAtCompletion)}</strong></div>
                          <div><span className="text-slate-400">{projectionCalc.netAtCompletion >= 0 ? "Surplus" : "Shortfall"}:</span> <strong className={projectionCalc.netAtCompletion >= 0 ? "text-green-400 font-mono" : "text-red-400 font-mono"}>{fmt(Math.abs(projectionCalc.netAtCompletion))}</strong></div>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-2">
                          Return rate {d.investmentReturnRate || "2.0"}%/yr · Escalation {d.escalationRate || "3.5"}%/yr · Real net return {fmtPct(projectionCalc.realNetReturn * 100)} · {projectionCalc.n} years · NUREG-1757 Vol. 3 §4 methodology
                        </p>
                      </div>
                    )}
                    {!isAdequate && minAmt > 0 && (
                      <div>
                        <Label>Corrective Action Plan for Shortfall *</Label>
                        <Textarea value={d.shortfallCorrectionPlan} onChange={set("shortfallCorrectionPlan")} rows={4} placeholder="Describe the plan to achieve full financial assurance: additional contributions scheduled, amendment to license, alternative funding mechanism, revised schedule. Cite 10 CFR 50.75(f)(1)(v) requirement..." className="bg-slate-800 border-slate-600 mt-1" />
                      </div>
                    )}
                    {isAdequate && minAmt > 0 && (
                      <p className="text-xs text-green-400">No corrective action required. Decommissioning funding is adequate per 10 CFR 50.75(f)(1).</p>
                    )}
                  </>
                )}

                {sec.id === "certify" && (
                  <>
                    <div className="p-3 bg-slate-800 rounded text-sm text-slate-300 leading-relaxed">
                      I certify that the information provided in this Decommissioning Funding Plan Status Report is accurate and complete to the best of my knowledge and belief, and that the financial assurance maintained by {d.licenseeName || "[Licensee Name]"} for the decommissioning of {d.facilityName || "[Facility Name]"}, Docket No. {d.docketNumber || "[Docket]"}, meets the requirements of 10 CFR 50.75 as of the date of this report.
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div><Label>Signatory Name *</Label><Input value={d.signatoryName} onChange={set("signatoryName")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Signatory Title *</Label><Input value={d.signatoryTitle} onChange={set("signatoryTitle")} placeholder="Vice President, Decommissioning" className="bg-slate-800 border-slate-600 mt-1" /></div>
                      <div><Label>Signature Date *</Label><Input type="date" value={d.signatoryDate} onChange={set("signatoryDate")} className="bg-slate-800 border-slate-600 mt-1" /></div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                      <div>
                        <p className="text-xs text-slate-500 mb-1">Authorized Representative Signature</p>
                        <div className="border-b border-slate-600 h-10 mt-4 print:border-black" />
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 mb-1">Date</p>
                        <div className="border-b border-slate-600 h-10 mt-4 print:border-black" />
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            )}
          </Card>
        );
      })}
    </div>
  );
}
