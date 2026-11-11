/**
 * Decommissioning Cost Estimate (DCE)
 *
 * Structured cost estimate for nuclear facility decommissioning.
 * Based on NRC NUREG/CR-6174 and 10 CFR 50.75 guidance.
 *
 * Cost categories follow NUREG-1757 Vol. 3 and industry WBS standards.
 *
 * Regulatory basis:
 *   • 10 CFR 50.75 — Assurance of decommissioning funding
 *   • 10 CFR 50.82(a)(4)(iii) — PSDAR cost estimate requirement
 *   • NUREG/CR-6174 — Revised analyses of decommissioning reference plants
 *   • NUREG-1757 Vol. 3 — Financial assurance and cost estimating
 */

import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  DollarSign, Plus, Trash2, Printer, Info, BarChart3,
  ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, ExternalLink, Send,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";

// ─── WBS Categories (per NUREG-1757 / DECON industry practice) ───────────────

interface WBSCategory {
  id: string; label: string; description: string; color: string;
  nrcReference: string;
  benchmarkPct: { bwr: number; pwr: number; research: number };
}

const WBS_CATEGORIES: WBSCategory[] = [
  { id: "planning",    label: "Planning & Licensing",       color: "#60a5fa", nrcReference: "NUREG-1757 §3.2",
    description: "PSDAR preparation, license termination plan, NRC reviews, regulatory fees",
    benchmarkPct: { bwr: 3, pwr: 3, research: 5 } },
  { id: "deact",      label: "Deactivation",                color: "#34d399", nrcReference: "NUREG/CR-6174 §4",
    description: "Isolation of non-essential systems, defueling, draining, lay-up",
    benchmarkPct: { bwr: 8, pwr: 7, research: 10 } },
  { id: "decon",      label: "Decontamination",             color: "#a78bfa", nrcReference: "NUREG/CR-6174 §5",
    description: "Primary/secondary system decontamination, surface decon, ALARA optimization",
    benchmarkPct: { bwr: 15, pwr: 14, research: 20 } },
  { id: "dismant",    label: "Dismantlement",                color: "#f59e0b", nrcReference: "NUREG/CR-6174 §6",
    description: "Reactor vessel/internals, large components, structural demolition",
    benchmarkPct: { bwr: 25, pwr: 22, research: 15 } },
  { id: "waste",      label: "Waste Management & Disposal",  color: "#f87171", nrcReference: "10 CFR 61",
    description: "LLRW classification, packaging, transportation, disposal at licensed facility",
    benchmarkPct: { bwr: 20, pwr: 18, research: 18 } },
  { id: "site",       label: "Site Restoration",             color: "#fb923c", nrcReference: "MARSSIM / NUREG-1575",
    description: "Final Status Surveys, soil remediation, building demolition, site revegetation",
    benchmarkPct: { bwr: 10, pwr: 12, research: 12 } },
  { id: "engineering", label: "Engineering & Project Mgmt", color: "#38bdf8", nrcReference: "NUREG-1757 §3.4",
    description: "Health physics, safety, QA/QC, project controls, records management",
    benchmarkPct: { bwr: 12, pwr: 13, research: 12 } },
  { id: "contingency", label: "Contingency Reserve",        color: "#94a3b8", nrcReference: "NUREG/CR-6174 §3.3",
    description: "Typically 25% of direct costs per NRC guidance to cover scope uncertainty",
    benchmarkPct: { bwr: 7, pwr: 11, research: 8 } },
];

interface LineItem {
  id: string; categoryId: string; description: string;
  quantity: number; unit: string; unitRate: number; total: number;
  year: number; notes: string;
}

const UNITS = ["LS (lump sum)", "hr", "day", "week", "month",
  "ton", "drum (55-gal)", "m³", "ft²", "m²", "each", "trip"];

function newItem(catId: string): LineItem {
  return {
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    categoryId: catId,
    description: "",
    quantity: 1,
    unit: "LS (lump sum)",
    unitRate: 0,
    total: 0,
    year: new Date().getFullYear(),
    notes: "",
  };
}

// ─── Benchmark Generator ──────────────────────────────────────────────────────

function generateBenchmarkItems(facilityType: string, totalCost: number): LineItem[] {
  const key = facilityType as "bwr" | "pwr" | "research";
  return WBS_CATEGORIES.flatMap(cat => {
    const pct = cat.benchmarkPct[key] ?? 10;
    const catTotal = (pct / 100) * totalCost;
    const item = newItem(cat.id);
    return [{
      ...item,
      description: cat.label + " (benchmark estimate)",
      quantity: 1,
      unit: "LS (lump sum)",
      unitRate: catTotal,
      total: catTotal,
      year: new Date().getFullYear() + 2,
    }];
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt$(n: number, abbreviated = false) {
  if (abbreviated && n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (abbreviated && n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (abbreviated && n >= 1e3) return `$${(n / 1e3).toFixed(0)}K`;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

const PIE_COLORS = WBS_CATEGORIES.map(c => c.color);

// ─── Main Component ───────────────────────────────────────────────────────────

export default function DecomCostEstimate() {
  const [facilityName, setFacilityName] = useState("");
  const [facilityType, setFacilityType] = useState<"pwr" | "bwr" | "research">("pwr");
  const [benchmarkTotal, setBenchmarkTotal] = useState("");
  const [items, setItems] = useState<LineItem[]>([]);
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});
  const [showBenchmark, setShowBenchmark] = useState(false);
  const [escalationRate, setEscalationRate] = useState(3.5);
  const [baseYear, setBaseYear] = useState(new Date().getFullYear());
  // Funding sensitivity inputs
  const [sensTrust, setSensTrust]   = useState("");
  const [sensContrib, setSensContrib] = useState("");
  const [sensYears, setSensYears]   = useState("");

  const toggleCat = (id: string) => setExpandedCats(prev => ({ ...prev, [id]: !prev[id] }));

  function addItem(catId: string) {
    setItems(prev => [...prev, newItem(catId)]);
    setExpandedCats(prev => ({ ...prev, [catId]: true }));
  }

  function updateItem(id: string, field: keyof LineItem, value: any) {
    setItems(prev => prev.map(item => {
      if (item.id !== id) return item;
      const updated = { ...item, [field]: value };
      if (field === "quantity" || field === "unitRate") {
        updated.total = Number(updated.quantity) * Number(updated.unitRate);
      }
      return updated;
    }));
  }

  function removeItem(id: string) {
    setItems(prev => prev.filter(item => item.id !== id));
  }

  function applyBenchmark() {
    const total = Number(benchmarkTotal.replace(/[^0-9.]/g, ""));
    if (!total) return;
    setItems(generateBenchmarkItems(facilityType, total));
    setExpandedCats(Object.fromEntries(WBS_CATEGORIES.map(c => [c.id, false])));
    setShowBenchmark(false);
  }

  const catTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const cat of WBS_CATEGORIES) {
      map[cat.id] = items.filter(i => i.categoryId === cat.id).reduce((s, i) => s + i.total, 0);
    }
    return map;
  }, [items]);

  const grandTotal = useMemo(() => Object.values(catTotals).reduce((s, v) => s + v, 0), [catTotals]);

  const escalatedTotal = useMemo(() => {
    if (!items.length) return grandTotal;
    const weightedYears = items.reduce((s, i) => s + (i.total > 0 ? i.total * (i.year - baseYear) : 0), 0);
    const avgYears = grandTotal > 0 ? weightedYears / grandTotal : 5;
    return grandTotal * Math.pow(1 + escalationRate / 100, avgYears);
  }, [items, grandTotal, escalationRate, baseYear]);

  const pieData = WBS_CATEGORIES.filter(c => catTotals[c.id] > 0).map(c => ({
    name: c.label, value: catTotals[c.id], color: c.color,
  }));

  // ── Funding Adequacy Sensitivity ──────────────────────────────────────────
  const SENS_RATES = [1, 2, 3, 4, 5, 6, 7, 8];
  const sensitivityRows = useMemo(() => {
    const trust  = parseFloat(sensTrust.replace(/[^0-9.-]/g, ""))   || 0;
    const contrib = parseFloat(sensContrib.replace(/[^0-9.-]/g, "")) || 0;
    const n      = parseFloat(sensYears) || 0;
    const dce    = escalatedTotal > 0 ? escalatedTotal : grandTotal;
    if (trust === 0 && contrib === 0) return null;
    if (n <= 0) return null;
    return SENS_RATES.map(pct => {
      const r = pct / 100;
      const fvBal    = trust * Math.pow(1 + r, n);
      const fvContrib = r > 0 ? contrib * (Math.pow(1 + r, n) - 1) / r : contrib * n;
      const fvTotal  = fvBal + fvContrib;
      const coverage = dce > 0 ? fvTotal / dce : null;
      const net      = dce > 0 ? fvTotal - dce : null;
      return { pct, fvTotal, fvBal, fvContrib, coverage, net };
    });
  }, [sensTrust, sensContrib, sensYears, escalatedTotal, grandTotal]);

  // Break-even rate (first rate where coverage >= 1.0)
  const breakEvenRate = sensitivityRows
    ? sensitivityRows.find(r => r.coverage != null && r.coverage >= 1)?.pct ?? null
    : null;

  function handlePrint() { window.print(); }

  return (
    <>
      <SiteMeta
        title="Decommissioning Cost Estimate (DCE) — 10 CFR 50.75 · Kojie Tools"
        description="Licensed nuclear decommissioning cost estimate (DCE) calculator. Generates a NUREG-1307 / 10 CFR 50.75 financial assurance cost estimate for nuclear power reactors and research reactors covering DECON, SAFSTOR, and ENTOMB strategies."
        keywords="decommissioning cost estimate, DCE calculator, 10 CFR 50.75, NUREG-1307, financial assurance, DECON SAFSTOR ENTOMB, nuclear decommissioning cost"
        path="/decom-cost-estimate"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Nuclear Decommissioning Cost Estimate (DCE)",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web",
          "isAccessibleForFree": true,
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <DollarSign className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Decommissioning Cost Estimate</h1>
            <p className="text-sm text-muted-foreground mt-1">10 CFR 50.75 · NUREG/CR-6174 · NUREG-1757 Vol. 3</p>
            <div className="flex gap-2 mt-2">
              <Badge variant="outline" className="text-[13px]">10 CFR 50.75</Badge>
              <Badge variant="outline" className="text-[13px]">PSDAR Cost Section</Badge>
              <Badge variant="outline" className="text-[13px]">NUREG-1757</Badge>
            </div>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={handlePrint} className="gap-2 shrink-0">
          <Printer className="w-3.5 h-3.5" /> Print
        </Button>
      </div>

      {/* Project Setup */}
      <Card className="border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Project Parameters</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="col-span-2">
            <Label className="text-xs">Facility / Project Name</Label>
            <Input value={facilityName} onChange={e => setFacilityName(e.target.value)} placeholder="e.g. ABC Nuclear Station Unit 1" className="mt-1 text-xs" />
          </div>
          <div>
            <Label className="text-xs">Facility Type</Label>
            <Select value={facilityType} onValueChange={v => setFacilityType(v as any)}>
              <SelectTrigger className="mt-1 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pwr" className="text-xs">PWR (Pressurized Water)</SelectItem>
                <SelectItem value="bwr" className="text-xs">BWR (Boiling Water)</SelectItem>
                <SelectItem value="research" className="text-xs">Research / Test Reactor</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Escalation Rate (%/yr)</Label>
            <Input type="number" value={escalationRate} onChange={e => setEscalationRate(Number(e.target.value))} step="0.1" className="mt-1 text-xs" />
          </div>
          <div>
            <Label className="text-xs">Cost Basis Year</Label>
            <Input type="number" value={baseYear} onChange={e => setBaseYear(Number(e.target.value))} className="mt-1 text-xs" />
          </div>
        </CardContent>
      </Card>

      {/* Benchmark Quick-Start */}
      <div className="bg-muted/20 border border-border/40 rounded-xl p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-orange-400" />
            <div>
              <p className="text-sm font-semibold">Quick-Start: Benchmark Estimate</p>
              <p className="text-xs text-muted-foreground">Pre-populate all WBS categories using NUREG/CR-6174 industry benchmarks</p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={() => setShowBenchmark(x => !x)} className="text-xs">
            {showBenchmark ? "Hide" : "Use Benchmark"}
          </Button>
        </div>
        {showBenchmark && (
          <div className="mt-3 flex gap-3">
            <div className="flex-1">
              <Label className="text-xs">Total Estimated Cost ($)</Label>
              <Input value={benchmarkTotal} onChange={e => setBenchmarkTotal(e.target.value)} placeholder="e.g. 500000000" className="mt-1 text-xs" />
            </div>
            <div className="flex items-end">
              <Button size="sm" onClick={applyBenchmark} className="bg-orange-500 hover:bg-orange-600 text-white text-xs">
                Apply Benchmarks
              </Button>
            </div>
          </div>
        )}
        <div className="mt-3 grid grid-cols-4 gap-2 text-[13px] text-muted-foreground">
          {WBS_CATEGORIES.map(cat => (
            <div key={cat.id} className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: cat.color }} />
              {cat.label}: {cat.benchmarkPct[facilityType]}%
            </div>
          ))}
        </div>
      </div>

      {/* WBS Line Items */}
      <div className="space-y-3">
        {WBS_CATEGORIES.map(cat => {
          const catItems = items.filter(i => i.categoryId === cat.id);
          const catTotal = catTotals[cat.id];
          const pct = grandTotal > 0 ? (catTotal / grandTotal * 100) : 0;
          const isOpen = expandedCats[cat.id];

          return (
            <div key={cat.id} className="border border-border/60 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between p-4 cursor-pointer bg-card" onClick={() => toggleCat(cat.id)}>
                <div className="flex items-center gap-3">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ background: cat.color }} />
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm">{cat.label}</p>
                      <Badge variant="outline" className="text-[13px] font-mono">{catItems.length} items</Badge>
                    </div>
                    <p className="text-[13px] text-muted-foreground">{cat.nrcReference}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="font-mono font-bold text-sm">{fmt$(catTotal, true)}</p>
                    <p className="text-[13px] text-muted-foreground">{pct.toFixed(1)}% of total</p>
                  </div>
                  {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                </div>
              </div>

              {isOpen && (
                <div className="border-t border-border/40 bg-muted/5">
                  <p className="text-xs text-muted-foreground px-4 py-2">{cat.description}</p>
                  {catItems.length > 0 && (
                    <div className="px-4 pb-2 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-border/40">
                            {["Description", "Qty", "Unit", "Unit Rate ($)", "Year", "Total ($)", ""].map(h => (
                              <th key={h} className="text-left py-2 px-1 text-[13px] font-mono text-muted-foreground uppercase">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {catItems.map(item => (
                            <tr key={item.id} className="border-b border-border/20">
                              <td className="py-1.5 px-1">
                                <Input value={item.description} onChange={e => updateItem(item.id, "description", e.target.value)} placeholder="Line item description" className="h-7 text-xs" />
                              </td>
                              <td className="py-1.5 px-1 w-20">
                                <Input type="number" value={item.quantity} onChange={e => updateItem(item.id, "quantity", Number(e.target.value))} className="h-7 text-xs w-16" />
                              </td>
                              <td className="py-1.5 px-1 w-32">
                                <Select value={item.unit} onValueChange={v => updateItem(item.id, "unit", v)}>
                                  <SelectTrigger className="h-7 text-xs"><SelectValue /></SelectTrigger>
                                  <SelectContent>{UNITS.map(u => <SelectItem key={u} value={u} className="text-xs">{u}</SelectItem>)}</SelectContent>
                                </Select>
                              </td>
                              <td className="py-1.5 px-1 w-32">
                                <Input type="number" value={item.unitRate} onChange={e => updateItem(item.id, "unitRate", Number(e.target.value))} className="h-7 text-xs" />
                              </td>
                              <td className="py-1.5 px-1 w-20">
                                <Input type="number" value={item.year} onChange={e => updateItem(item.id, "year", Number(e.target.value))} className="h-7 text-xs" />
                              </td>
                              <td className="py-1.5 px-1 w-28 font-mono font-semibold">
                                {fmt$(item.total, true)}
                              </td>
                              <td className="py-1.5 px-1 w-8">
                                <button onClick={() => removeItem(item.id)} className="text-muted-foreground hover:text-orange-400 transition-colors">
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="px-4 pb-3">
                    <Button size="sm" variant="ghost" onClick={() => addItem(cat.id)} className="gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                      <Plus className="w-3 h-3" /> Add Line Item
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Summary */}
      {grandTotal > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Cost Summary Card */}
          <Card className="border-emerald-500/20">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2"><DollarSign className="w-4 h-4 text-emerald-400" /> Cost Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                {WBS_CATEGORIES.filter(c => catTotals[c.id] > 0).map(cat => (
                  <div key={cat.id} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full" style={{ background: cat.color }} />
                      {cat.label}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-muted-foreground">{(catTotals[cat.id] / grandTotal * 100).toFixed(1)}%</span>
                      <span className="font-mono font-semibold w-24 text-right">{fmt$(catTotals[cat.id], true)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-border pt-2 space-y-1.5">
                <div className="flex items-center justify-between text-sm font-bold">
                  <span>Total (Base Year {baseYear})</span>
                  <span className="font-mono text-emerald-400">{fmt$(grandTotal)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Escalated Total ({escalationRate}%/yr)</span>
                  <span className="font-mono font-semibold">{fmt$(escalatedTotal)}</span>
                </div>
              </div>
              <div className="bg-muted/20 border border-border/40 rounded-lg p-2 text-[13px] text-muted-foreground">
                Per 10 CFR 50.75, the licensee's decommissioning trust fund must be at least equal to the
                NRC minimum formula amount (Table 1) or a site-specific estimate, whichever is greater.
              </div>
            </CardContent>
          </Card>

          {/* Pie Chart */}
          {pieData.length > 0 && (
            <Card className="border-border/60">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2"><BarChart3 className="w-4 h-4 text-orange-400" /> Cost Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={pieData} dataKey="value" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }: any) => `${(percent * 100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                      {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip formatter={(val: any) => fmt$(val)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="grid grid-cols-2 gap-1 mt-2">
                  {pieData.map((entry, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: entry.color }} />
                      {entry.name}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Empty state */}
      {items.length === 0 && (
        <div className="text-center py-12 text-muted-foreground">
          <DollarSign className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No line items yet.</p>
          <p className="text-xs mt-1">Use the <strong>Benchmark Quick-Start</strong> above or add items to each WBS category.</p>
        </div>
      )}

      {/* Funding Adequacy Sensitivity Analysis */}
      <Card className="border-emerald-500/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-orange-400" />
            Funding Adequacy Sensitivity — Investment Return Rate Analysis
          </CardTitle>
          <p className="text-[13px] text-muted-foreground">
            Enter your trust fund parameters to see how different investment return rates affect funding adequacy at completion.
            Formula: FV = PV×(1+r)ⁿ + PMT×[(1+r)ⁿ−1]/r compared to escalated DCE target above.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs">Trust Fund Balance ($)</Label>
              <input
                type="text" value={sensTrust} onChange={e => setSensTrust(e.target.value)}
                placeholder="e.g. 150,000,000" className="mt-1 w-full text-xs h-8 rounded-md border border-border bg-muted/20 px-3 text-foreground"
              />
            </div>
            <div>
              <Label className="text-xs">Annual Contribution ($)</Label>
              <input
                type="text" value={sensContrib} onChange={e => setSensContrib(e.target.value)}
                placeholder="e.g. 12,000,000" className="mt-1 w-full text-xs h-8 rounded-md border border-border bg-muted/20 px-3 text-foreground"
              />
            </div>
            <div>
              <Label className="text-xs">Years to Completion</Label>
              <input
                type="number" value={sensYears} onChange={e => setSensYears(e.target.value)}
                placeholder="e.g. 7" min="1" max="30" className="mt-1 w-full text-xs h-8 rounded-md border border-border bg-muted/20 px-3 text-foreground"
              />
            </div>
          </div>

          {sensitivityRows ? (
            <div>
              {breakEvenRate != null ? (
                <div className="mb-2 flex items-center gap-2 text-xs">
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0" />
                  <span className="text-green-400 font-semibold">Break-even return rate: {breakEvenRate}%/yr</span>
                  <span className="text-muted-foreground">— minimum investment return needed to fully fund the DCE</span>
                </div>
              ) : (
                <div className="mb-2 flex items-center gap-2 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span className="text-red-400 font-semibold">No break-even found within 1–8% — additional contributions or timeline changes required</span>
                </div>
              )}
              <div className="overflow-x-auto rounded-lg border border-border/40">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/40 bg-muted/10 text-[13px] font-mono text-muted-foreground uppercase">
                      <th className="text-left px-3 py-2">Return Rate</th>
                      <th className="text-right px-3 py-2">FV of Balance</th>
                      <th className="text-right px-3 py-2">FV of Contributions</th>
                      <th className="text-right px-3 py-2">Total Projected Fund</th>
                      <th className="text-right px-3 py-2">DCE Target</th>
                      <th className="text-right px-3 py-2">Coverage %</th>
                      <th className="text-right px-3 py-2">Surplus / (Shortfall)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {sensitivityRows.map(row => {
                      const isBreakEven = row.pct === breakEvenRate;
                      const dceTarget = escalatedTotal > 0 ? escalatedTotal : grandTotal;
                      const coverageOk = row.coverage != null && row.coverage >= 1;
                      return (
                        <tr key={row.pct} className={isBreakEven ? "bg-green-950/30" : "hover:bg-muted/5"}>
                          <td className={`px-3 py-2 font-mono font-bold ${isBreakEven ? "text-green-400" : ""}`}>
                            {row.pct}%{isBreakEven ? " ← break-even" : ""}
                          </td>
                          <td className="text-right px-3 py-2 font-mono text-blue-400/80">{fmt$(row.fvBal)}</td>
                          <td className="text-right px-3 py-2 font-mono text-violet-400/80">{fmt$(row.fvContrib)}</td>
                          <td className="text-right px-3 py-2 font-mono font-semibold text-emerald-400">{fmt$(row.fvTotal)}</td>
                          <td className="text-right px-3 py-2 font-mono text-muted-foreground">{dceTarget > 0 ? fmt$(dceTarget) : "—"}</td>
                          <td className={`text-right px-3 py-2 font-mono font-bold ${coverageOk ? "text-green-400" : "text-red-400"}`}>
                            {row.coverage != null ? (row.coverage * 100).toFixed(1) + "%" : "—"}
                          </td>
                          <td className={`text-right px-3 py-2 font-mono font-bold ${row.net == null ? "text-muted-foreground" : row.net >= 0 ? "text-green-400" : "text-red-400"}`}>
                            {row.net == null ? "—" : (row.net >= 0 ? "+" : "") + fmt$(row.net)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="text-[13px] text-muted-foreground mt-1.5">
                DCE target uses escalated total ({escalationRate}%/yr) from the line items above.
                NUREG-1757 Vol. 3 recommends a conservative 2%/yr net real return assumption for trust fund adequacy reporting.
              </p>
            </div>
          ) : (
            <div className="py-4 text-center text-sm text-muted-foreground border border-dashed border-border/40 rounded-lg">
              Enter trust fund balance and years to completion above to see the return rate sensitivity table.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Send to Guardian QS Funding Plan */}
      {grandTotal > 0 && (
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="py-4">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
              <div className="flex items-start gap-3 flex-1">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
                  <Send className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">Send to Guardian QS Funding Plan</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Export this DCE ({escalatedTotal > 0 ? `$${(escalatedTotal / 1_000_000).toFixed(2)}M escalated` : `$${(grandTotal / 1_000_000).toFixed(2)}M base`}) to the Guardian QS Decommissioning Funding Plan for 10 CFR 50.75 trust fund adequacy analysis.
                  </p>
                  {facilityName && (
                    <p className="text-[13px] font-mono text-muted-foreground mt-0.5">Facility: {facilityName} · Type: {facilityType.toUpperCase()} · Escalation: {escalationRate}%/yr</p>
                  )}
                </div>
              </div>
              <button
                onClick={() => {
                  try {
                    localStorage.setItem("gqs-dce-prefill", JSON.stringify({
                      facilityName,
                      facilityType,
                      totalDCE: grandTotal,
                      escalatedDCE: escalatedTotal > 0 ? escalatedTotal : grandTotal,
                      escalationRate,
                      baseYear,
                      updatedAt: new Date().toISOString(),
                    }));
                  } catch { /* localStorage unavailable */ }
                  window.open("/guardian-qs/funding-plan", "_blank");
                }}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-sm font-semibold hover:bg-emerald-500/25 transition-colors shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open Guardian QS Funding Plan
              </button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Regulatory info */}
      <div className="bg-muted/20 border border-border/40 rounded-lg p-3 text-xs text-muted-foreground">
        <p className="font-mono text-orange-400 mb-1 text-[13px] uppercase tracking-widest">10 CFR 50.75 Minimum Amount Formula (2023 NRC Table)</p>
        <p>PWR: ~$672M · BWR: ~$476M (in 2023 dollars, for a ~1,175 MWe unit). Site-specific estimates must be submitted if costs are expected to exceed these minimums. The decommissioning trust fund must be maintained and annually reported.</p>
      </div>
    </div>
    </>
  );
}
