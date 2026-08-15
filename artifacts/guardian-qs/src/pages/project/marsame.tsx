/**
 * MARSAME Survey Page — full parity with MARSSIM
 * NUREG-1575 Supplement 1 — Equipment & Materials Release Surveys
 */
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRoute, useSearch } from "wouter";
import {
  ClipboardList, Shield, AlertTriangle, CheckCircle, BookOpen,
  Plus, Bot, Activity, FileText, Layers, ChevronRight, X,
  Download, History, Eye, Trash2, Microscope, FileCheck,
  ShieldAlert, Loader2, Printer, Scale, Mountain, Wrench,
  Package, Truck, Info, RefreshCw, BarChart2, Database,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import MarsameEquipmentPlanner from "@/components/marsame/MarsameEquipmentPlanner";
import LandSoilSurveyPlanner from "@/components/marsame/LandSoilSurveyPlanner";
import { openPrintReport } from "@/lib/print-report";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type MarsameSurvey = {
  id: number; projectId: number; surveyName: string; surveyType: string;
  siteDescription: string | null; regulatoryFramework: string; releaseScenario: string;
  status: string; totalItems: number; passingItems: number; failingItems: number;
  pendingItems: number; notes: string | null; createdAt: string; updatedAt: string;
};

type MarsameItem = {
  id: number; surveyId: number; itemName: string; itemCategory: string;
  material: string | null; areaCm2: number | null; inaccessibleFraction: number;
  volumetricConcern: boolean; categorization: string; contaminationType: string;
  fixedLimitAvg: number | null; fixedLimitMax: number | null;
  removableLimitAvg: number | null; removableLimitMax: number | null;
  releaseStatus: string; minScans: number; minSmears: number;
  actualScans: number; actualSmears: number; tagId: string | null;
  location: string | null; notes: string | null; createdAt: string;
};

type MarsameMeasurement = {
  id: number; itemId: number; surveyId: number; measurementType: string;
  scanOrSmear: string; value: number; unit: string; backgroundValue: number | null;
  netValue: number; contaminationType: string; instrumentType: string | null;
  locationRef: string | null; exceededFixed: boolean; exceededRemovable: boolean;
  measuredAt: string; measuredBy: string | null; notes: string | null;
};

type MarsameNcr = {
  id: number; surveyId: number; itemId: number; breachType: string;
  measuredValue: number; limitValue: number; exceedanceFactor: number;
  itemName: string; surveyName: string; status: string;
  acknowledgedBy: string | null; resolutionNotes: string | null; createdAt: string;
};

type ReleaseDecision = {
  itemId: number; itemName: string; releaseStatus: string; passed: boolean;
  scanCount: number; smearCount: number;
  fixedContamination: { average: number; maximum: number; limitAvg: number; limitMax: number; avgPass: boolean; maxPass: boolean; fractionOfLimitAvg: number | null };
  removableContamination: { average: number; maximum: number; limitAvg: number; limitMax: number; avgPass: boolean; maxPass: boolean; fractionOfLimitAvg: number | null; note?: string };
  decisionBasis: string; recommendation: string; regulatoryReference: string;
};

// ── Constants ─────────────────────────────────────────────────────────────────

const FRAMEWORKS = [
  { id: "nrc_rg186",   name: "NRC Regulatory Guide 1.86" },
  { id: "doe_std5400", name: "DOE-STD-5400.5" },
  { id: "epa_marsame", name: "EPA MARSAME / NUREG-1575 Supp.1" },
  { id: "nrc_10cfr20", name: "NRC 10 CFR 20 Subpart E" },
];

const CATEGORIES = [
  { id: "non_impacted",    label: "Non-Impacted",              color: "text-green-400",  bg: "bg-green-500/10 border-green-500/30" },
  { id: "impacted_class1", label: "Impacted — Class 1",        color: "text-red-400",    bg: "bg-red-500/10 border-red-500/30" },
  { id: "impacted_class2", label: "Impacted — Class 2",        color: "text-orange-400", bg: "bg-orange-500/10 border-orange-500/30" },
  { id: "impacted_class3", label: "Impacted — Class 3",        color: "text-cyan-400",   bg: "bg-cyan-500/10 border-cyan-500/30" },
];

const CONTAM_TYPES = [
  { id: "beta_gamma",  label: "Beta / Gamma" },
  { id: "alpha",       label: "Alpha (natural U, Th, Ra)" },
  { id: "transuranic", label: "Transuranics (Pu, Am, U-233)" },
];

const ITEM_CATEGORIES = [
  "bulldozer","excavator","forklift","pickup_truck","tire",
  "hand_tool","table_4x6","drum_55gal","duct_segment","scrap_metal","custom"
];

const STATUS_META: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  pass:        { label: "Released",    color: "text-green-400",  icon: <CheckCircle className="w-3.5 h-3.5" /> },
  fail:        { label: "Fail",        color: "text-red-400",    icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  pending:     { label: "Pending",     color: "text-yellow-400", icon: <Loader2 className="w-3.5 h-3.5" /> },
  conditional: { label: "Conditional", color: "text-orange-400", icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  not_surveyed:{ label: "Not Surveyed",color: "text-slate-400",  icon: <Eye className="w-3.5 h-3.5" /> },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function catMeta(cat: string) {
  return CATEGORIES.find(c => c.id === cat) ?? CATEGORIES[0];
}

function pct(n: number, d: number) {
  return d > 0 ? Math.round((n / d) * 100) : 0;
}

function fmtDpm(v: number) {
  return v.toLocaleString(undefined, { maximumFractionDigits: 0 }) + " dpm/100cm²";
}

// ── API helpers ───────────────────────────────────────────────────────────────

async function apiFetch(url: string, opts?: RequestInit) {
  const res = await fetch(`${API_BASE}${url}`, { headers: apiHeaders(), ...opts });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

// ═══════════════════════════════════════════════════════════════════════════
// PAGE
// ═══════════════════════════════════════════════════════════════════════════

export default function MarsamePage() {
  const [, params]   = useRoute("/projects/:id/marsame");
  const search       = useSearch();
  const projectId    = params?.id ? Number(params.id) : null;
  const qc           = useQueryClient();

  const initTab = new URLSearchParams(search).get("tab") ?? "overview";
  const [activeTab, setActiveTab] = useState(initTab);

  // Survey selection
  const [selectedSurveyId, setSelectedSurveyId] = useState<number | null>(null);
  const [showNewSurvey, setShowNewSurvey] = useState(false);

  // Item selection
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [showNewItem, setShowNewItem] = useState(false);
  const [showMeasurementForm, setShowMeasurementForm] = useState(false);

  // Release decision
  const [releaseDecision, setReleaseDecision] = useState<ReleaseDecision | null>(null);
  const [runningDecision, setRunningDecision] = useState<number | null>(null);

  // AI chat
  const [chatHistory, setChatHistory] = useState<{ role: string; content: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  // New survey form
  const [ns, setNs] = useState({ name: "", type: "equipment_release", desc: "", framework: "nrc_rg186", scenario: "unrestricted", notes: "" });

  // New item form
  const [ni, setNi] = useState({ name: "", category: "custom", material: "", areaCm2: "", inaccessible: "0.15", volumetric: false, categorization: "impacted_class1", contamType: "beta_gamma", tagId: "", location: "", notes: "" });

  // New measurement form
  const [nm, setNm] = useState({ type: "direct_scan", scanOrSmear: "scan", value: "", bgValue: "", contamType: "beta_gamma", instrument: "", locationRef: "", measuredBy: "", notes: "" });

  // ── Queries ──────────────────────────────────────────────────────────────

  const surveysQ = useQuery({
    queryKey: ["marsame-surveys", projectId],
    queryFn: () => apiFetch(`/api/projects/${projectId}/marsame/surveys`),
    enabled: !!projectId,
  });

  const surveys: MarsameSurvey[] = surveysQ.data ?? [];
  const survey = surveys.find(s => s.id === selectedSurveyId) ?? surveys[0] ?? null;
  useEffect(() => { if (!selectedSurveyId && surveys.length > 0) setSelectedSurveyId(surveys[0].id); }, [surveys]);

  const itemsQ = useQuery({
    queryKey: ["marsame-items", survey?.id],
    queryFn: () => apiFetch(`/api/marsame/surveys/${survey!.id}/items`),
    enabled: !!survey?.id,
  });
  const items: MarsameItem[] = itemsQ.data ?? [];
  const selectedItem = items.find(i => i.id === selectedItemId) ?? null;

  const measurementsQ = useQuery({
    queryKey: ["marsame-measurements", selectedItemId],
    queryFn: () => apiFetch(`/api/marsame/items/${selectedItemId}/measurements`),
    enabled: !!selectedItemId,
  });
  const measurements: MarsameMeasurement[] = measurementsQ.data ?? [];

  const ncrsQ = useQuery({
    queryKey: ["marsame-ncrs", projectId],
    queryFn: () => apiFetch(`/api/projects/${projectId}/marsame/ncr-events`),
    enabled: !!projectId,
  });
  const ncrs: MarsameNcr[] = ncrsQ.data ?? [];

  const regsQ = useQuery({
    queryKey: ["marsame-regulations"],
    queryFn: () => apiFetch("/api/marsame/regulations"),
  });
  const regs = regsQ.data;

  // ── Mutations ─────────────────────────────────────────────────────────────

  const createSurveyMut = useMutation({
    mutationFn: () => apiFetch(`/api/projects/${projectId}/marsame/surveys`, {
      method: "POST",
      body: JSON.stringify({ surveyName: ns.name, surveyType: ns.type, siteDescription: ns.desc, regulatoryFramework: ns.framework, releaseScenario: ns.scenario, notes: ns.notes }),
    }),
    onSuccess: (s: MarsameSurvey) => {
      qc.invalidateQueries({ queryKey: ["marsame-surveys", projectId] });
      setSelectedSurveyId(s.id);
      setShowNewSurvey(false);
      setNs({ name: "", type: "equipment_release", desc: "", framework: "nrc_rg186", scenario: "unrestricted", notes: "" });
    },
  });

  const createItemMut = useMutation({
    mutationFn: () => apiFetch(`/api/marsame/surveys/${survey!.id}/items`, {
      method: "POST",
      body: JSON.stringify({
        itemName: ni.name, itemCategory: ni.category, material: ni.material,
        areaCm2: ni.areaCm2 ? Number(ni.areaCm2) : undefined,
        inaccessibleFraction: Number(ni.inaccessible),
        volumetricConcern: ni.volumetric,
        categorization: ni.categorization, contaminationType: ni.contamType,
        tagId: ni.tagId, location: ni.location, notes: ni.notes,
      }),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["marsame-items", survey?.id] });
      qc.invalidateQueries({ queryKey: ["marsame-surveys", projectId] });
      setShowNewItem(false);
      setNi({ name: "", category: "custom", material: "", areaCm2: "", inaccessible: "0.15", volumetric: false, categorization: "impacted_class1", contamType: "beta_gamma", tagId: "", location: "", notes: "" });
    },
  });

  const createMeasurementMut = useMutation({
    mutationFn: () => apiFetch(`/api/marsame/items/${selectedItemId}/measurements`, {
      method: "POST",
      body: JSON.stringify({
        measurementType: nm.type, scanOrSmear: nm.scanOrSmear,
        value: Number(nm.value),
        backgroundValue: nm.bgValue ? Number(nm.bgValue) : undefined,
        contaminationType: nm.contamType,
        instrumentType: nm.instrument || undefined,
        locationRef: nm.locationRef || undefined,
        measuredBy: nm.measuredBy || undefined,
        notes: nm.notes || undefined,
      }),
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["marsame-measurements", selectedItemId] });
      qc.invalidateQueries({ queryKey: ["marsame-items", survey?.id] });
      qc.invalidateQueries({ queryKey: ["marsame-ncrs", projectId] });
      setShowMeasurementForm(false);
      setNm({ type: "direct_scan", scanOrSmear: "scan", value: "", bgValue: "", contamType: "beta_gamma", instrument: "", locationRef: "", measuredBy: "", notes: "" });
    },
  });

  const ncrPatchMut = useMutation({
    mutationFn: ({ id, status, acknowledgedBy, resolutionNotes }: { id: number; status: string; acknowledgedBy?: string; resolutionNotes?: string }) =>
      apiFetch(`/api/marsame/ncr-events/${id}`, { method: "PATCH", body: JSON.stringify({ status, acknowledgedBy, resolutionNotes }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["marsame-ncrs", projectId] }),
  });

  // ── Release decision ───────────────────────────────────────────────────────

  async function runReleaseDecision(itemId: number) {
    setRunningDecision(itemId);
    try {
      const result = await apiFetch(`/api/marsame/items/${itemId}/release-decision`, { method: "POST" });
      setReleaseDecision(result);
      qc.invalidateQueries({ queryKey: ["marsame-items", survey?.id] });
      qc.invalidateQueries({ queryKey: ["marsame-surveys", projectId] });
    } catch (err: any) {
      console.error("Release decision failed:", err.message);
    } finally {
      setRunningDecision(null);
    }
  }

  // ── AI chat ────────────────────────────────────────────────────────────────

  async function sendChat() {
    if (!chatInput.trim()) return;
    const question = chatInput.trim();
    setChatInput("");
    setChatHistory(h => [...h, { role: "user", content: question }]);
    setChatLoading(true);
    try {
      const res = await apiFetch("/api/marsame/ask", { method: "POST", body: JSON.stringify({ question, context: { survey: survey?.surveyName, framework: survey?.regulatoryFramework, totalItems: survey?.totalItems } }) });
      setChatHistory(h => [...h, { role: "assistant", content: res.answer }]);
    } catch {
      setChatHistory(h => [...h, { role: "assistant", content: "AI assistant unavailable. Please consult NRC RG 1.86 and NUREG-1575 Supplement 1 directly." }]);
    } finally {
      setChatLoading(false);
    }
  }

  // ── Print report ───────────────────────────────────────────────────────────

  function handlePrint() {
    if (!survey) return;
    const rows = items.map(i => `
      <tr>
        <td>${i.itemName}</td>
        <td>${i.itemCategory}</td>
        <td>${catMeta(i.categorization).label}</td>
        <td>${CONTAM_TYPES.find(c => c.id === i.contaminationType)?.label ?? i.contaminationType}</td>
        <td style="text-align:right">${i.actualScans}/${i.minScans}</td>
        <td style="text-align:right">${i.actualSmears}/${i.minSmears}</td>
        <td style="font-weight:bold;color:${i.releaseStatus === "pass" ? "#16a34a" : i.releaseStatus === "fail" ? "#dc2626" : "#b45309"}">${(STATUS_META[i.releaseStatus]?.label ?? i.releaseStatus).toUpperCase()}</td>
        <td>${i.tagId ?? ""}</td>
      </tr>`).join("");
    openPrintReport({
      title: `MARSAME Release Survey — ${survey.surveyName}`,
      subtitle: `${FRAMEWORKS.find(f => f.id === survey.regulatoryFramework)?.name} · ${survey.releaseScenario === "unrestricted" ? "Unrestricted Release" : "Restricted Industrial Release"}`,
      content: `
        <h3>Survey Summary</h3>
        <p>Total Items: ${survey.totalItems} | Released: ${survey.passingItems} | Fail: ${survey.failingItems} | Pending: ${survey.pendingItems}</p>
        <h3>Item Release Status</h3>
        <table>
          <thead><tr><th>Item</th><th>Category</th><th>Class</th><th>Contam. Type</th><th>Scans</th><th>Smears</th><th>Status</th><th>Tag ID</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <p style="margin-top:16px;font-size:10px;color:#666">Generated ${new Date().toLocaleString()} · MARSAME (NUREG-1575 Supplement 1) · ${FRAMEWORKS.find(f => f.id === survey.regulatoryFramework)?.name}</p>
      `,
    });
  }

  // ═════════════════════════════════════════════════════════════════════════
  // RENDER
  // ═════════════════════════════════════════════════════════════════════════

  if (!projectId) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        <ClipboardList className="w-12 h-12 mx-auto mb-4 opacity-30" />
        <p className="text-lg font-semibold">No project selected</p>
        <p className="text-sm mt-1">Open or create a project from the dashboard to start a MARSAME survey.</p>
      </div>
    );
  }

  const openNcrs = ncrs.filter(n => n.status === "open").length;

  return (
    <div className="flex flex-col h-full">
      {/* ── Page header ─────────────────────────────────────────────────────── */}
      <div className="border-b border-border bg-card px-6 py-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ClipboardList className="w-5 h-5 text-primary" />
              <h1 className="text-xl font-bold tracking-tight">MARSAME — Equipment & Materials Release Survey</h1>
            </div>
            <p className="text-xs text-muted-foreground">
              NUREG-1575 Supplement 1 · NRC Regulatory Guide 1.86 · DOE-STD-5400.5 ·{" "}
              {survey ? FRAMEWORKS.find(f => f.id === survey.regulatoryFramework)?.name : "Select a survey"}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {openNcrs > 0 && (
              <Badge className="bg-red-500/15 text-red-400 border-red-500/30 text-xs">
                {openNcrs} open NCR{openNcrs > 1 ? "s" : ""}
              </Badge>
            )}
            <Button variant="outline" size="sm" onClick={handlePrint} disabled={!survey}>
              <Printer className="w-3.5 h-3.5 mr-1.5" /> Print
            </Button>
            <Button size="sm" onClick={() => setShowNewSurvey(true)}>
              <Plus className="w-3.5 h-3.5 mr-1.5" /> New Survey
            </Button>
          </div>
        </div>

        {/* Survey selector */}
        {surveys.length > 0 && (
          <div className="flex items-center gap-2 mt-3">
            <span className="text-xs text-muted-foreground shrink-0">Survey:</span>
            <div className="flex gap-1.5 flex-wrap">
              {surveys.map(s => (
                <button
                  key={s.id}
                  onClick={() => { setSelectedSurveyId(s.id); setSelectedItemId(null); }}
                  className={`text-xs px-2.5 py-1 rounded-full border transition-all ${s.id === (survey?.id ?? 0) ? "bg-primary/20 border-primary/50 text-white" : "border-border text-muted-foreground hover:border-primary/30 hover:text-white"}`}
                >
                  {s.surveyName}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Survey status bar ────────────────────────────────────────────────── */}
      {survey && (
        <div className="border-b border-border bg-card/50 px-6 py-3">
          <div className="flex flex-wrap gap-6 items-center">
            {[
              { label: "Total Items", value: survey.totalItems, color: "text-white" },
              { label: "Released", value: survey.passingItems, color: "text-green-400" },
              { label: "Fail",     value: survey.failingItems, color: "text-red-400" },
              { label: "Pending",  value: survey.pendingItems, color: "text-yellow-400" },
            ].map(s => (
              <div key={s.label} className="flex items-center gap-1.5">
                <span className={`text-lg font-black font-mono ${s.color}`}>{s.value}</span>
                <span className="text-xs text-muted-foreground">{s.label}</span>
              </div>
            ))}
            {survey.totalItems > 0 && (
              <div className="flex-1 min-w-32">
                <Progress value={pct(survey.passingItems, survey.totalItems)} className="h-1.5" />
                <p className="text-[10px] text-muted-foreground mt-0.5">{pct(survey.passingItems, survey.totalItems)}% released</p>
              </div>
            )}
            <Badge className={`text-xs ${survey.status === "complete" ? "bg-green-500/15 text-green-400 border-green-500/30" : "bg-yellow-500/15 text-yellow-400 border-yellow-500/30"}`}>
              {survey.status.replace(/_/g, " ")}
            </Badge>
          </div>
        </div>
      )}

      {/* ── Main tabs ─────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-hidden">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col h-full">
          <div className="border-b border-border bg-card px-6 pt-2">
            <TabsList className="bg-transparent gap-0 h-auto p-0 flex-wrap">
              {[
                { value: "overview",    label: "Overview",             icon: BarChart2 },
                { value: "items",       label: "Items",                icon: Package },
                { value: "measurements",label: "Measurements",         icon: Microscope },
                { value: "decisions",   label: "Release Decisions",    icon: FileCheck },
                { value: "ncr",         label: `NCRs${openNcrs > 0 ? ` (${openNcrs})` : ""}`, icon: AlertTriangle },
                { value: "landsoil",    label: "Land / Soil Survey",   icon: Mountain },
                { value: "planner",     label: "Equipment Planner",    icon: ClipboardList },
                { value: "regulations", label: "Regulations",          icon: BookOpen },
                { value: "ai",          label: "AI Advisor",           icon: Bot },
              ].map(t => (
                <button
                  key={t.value}
                  onClick={() => setActiveTab(t.value)}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-all whitespace-nowrap ${
                    activeTab === t.value
                      ? "border-primary text-white"
                      : "border-transparent text-muted-foreground hover:text-white"
                  }`}
                >
                  <t.icon className="w-3 h-3" />
                  {t.label}
                </button>
              ))}
            </TabsList>
          </div>

          <ScrollArea className="flex-1">
            <div className="p-6">

              {/* ═══════════════════════════════ OVERVIEW ═══════════════════ */}
              <TabsContent value="overview" className="mt-0 space-y-4">
                {!survey ? (
                  <div className="text-center py-16 text-muted-foreground">
                    <ClipboardList className="w-10 h-10 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No surveys yet</p>
                    <p className="text-sm mt-1">Click "New Survey" to create your first MARSAME equipment release survey.</p>
                  </div>
                ) : (
                  <>
                    {/* Info banner */}
                    <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 flex items-start gap-2">
                      <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                      <div className="text-xs text-muted-foreground leading-relaxed">
                        <span className="text-primary font-bold">MARSAME (NUREG-1575 Supplement 1)</span> governs the release of equipment, materials, tools, and metal scrap from radiological control areas.
                        Release decisions are based on direct scan (fixed contamination) and smear/wipe (removable contamination) readings compared to{" "}
                        <span className="text-white font-semibold">{FRAMEWORKS.find(f => f.id === survey.regulatoryFramework)?.name}</span> limits.
                        This is the companion document to MARSSIM (NUREG-1575), which covers structures and land.
                      </div>
                    </div>

                    {/* Status grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {[
                        { label: "Total Items", value: survey.totalItems, color: "text-white", sub: "in this survey" },
                        { label: "Released ✓",  value: survey.passingItems, color: "text-green-400", sub: "passed all criteria" },
                        { label: "Failed ✗",    value: survey.failingItems, color: "text-red-400", sub: "exceedance detected" },
                        { label: "Open NCRs",   value: openNcrs, color: openNcrs > 0 ? "text-red-400" : "text-slate-400", sub: "require action" },
                      ].map(s => (
                        <div key={s.label} className="bg-card border border-border rounded-xl p-4 text-center">
                          <p className={`text-3xl font-black font-mono ${s.color}`}>{s.value}</p>
                          <p className="text-xs font-bold text-foreground mt-1">{s.label}</p>
                          <p className="text-[10px] text-muted-foreground">{s.sub}</p>
                        </div>
                      ))}
                    </div>

                    {/* Quick release-limits reference */}
                    <div className="bg-card border border-border rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-3">
                        <Scale className="w-4 h-4 text-primary" />
                        <p className="text-sm font-bold">Release Limits — {FRAMEWORKS.find(f => f.id === survey.regulatoryFramework)?.name}</p>
                        <Badge className="text-[9px] bg-primary/10 text-primary border-primary/20">dpm/100cm²</Badge>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-[10px] font-mono">
                          <thead>
                            <tr className="border-b border-border">
                              <th className="text-left py-1.5 text-muted-foreground font-medium">Contamination Type</th>
                              <th className="text-right py-1.5 text-muted-foreground font-medium">Fixed Avg</th>
                              <th className="text-right py-1.5 text-muted-foreground font-medium">Fixed Max</th>
                              <th className="text-right py-1.5 text-muted-foreground font-medium">Removable Avg</th>
                              <th className="text-right py-1.5 text-muted-foreground font-medium">Removable Max</th>
                            </tr>
                          </thead>
                          <tbody>
                            {[
                              { type: "Beta / Gamma",              fa: 5000,  fm: 15000, ra: 1000, rm: 3000,  ex: "C-14, Co-60, Cs-137, Sr-90, H-3 (LSC only)" },
                              { type: "Alpha (natural U, Th, Ra)", fa: 1000,  fm: 3000,  ra: 200,  rm: 600,   ex: "U-nat, U-238, Th-232, Ra-226 + daughters" },
                              { type: "Transuranics",              fa: 200,   fm: 600,   ra: 20,   rm: 60,    ex: "Pu-239, Am-241, U-233, Po-210, Ra-228" },
                            ].map(row => (
                              <tr key={row.type} className="border-b border-border/30">
                                <td className="py-2 text-foreground font-bold">{row.type}</td>
                                <td className="py-2 text-right text-primary">{row.fa.toLocaleString()}</td>
                                <td className="py-2 text-right text-yellow-400">{row.fm.toLocaleString()}</td>
                                <td className="py-2 text-right text-primary">{row.ra.toLocaleString()}</td>
                                <td className="py-2 text-right text-yellow-400">{row.rm.toLocaleString()}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <p className="text-[9px] text-muted-foreground mt-2">Source: NRC Regulatory Guide 1.86 Table 1 / DOE-STD-5400.5 Table II-1. H-3 fixed limit not applicable (field scanner cannot detect 18.6 keV beta) — LSC of smears only.</p>
                    </div>

                    {/* Recent items */}
                    {items.length > 0 && (
                      <div className="bg-card border border-border rounded-xl p-4">
                        <div className="flex items-center justify-between mb-3">
                          <p className="text-sm font-bold">Items — Quick Status</p>
                          <button className="text-xs text-primary hover:underline" onClick={() => setActiveTab("items")}>View all →</button>
                        </div>
                        <div className="space-y-1.5">
                          {items.slice(0, 8).map(item => {
                            const sm = STATUS_META[item.releaseStatus] ?? STATUS_META.pending;
                            const cm = catMeta(item.categorization);
                            return (
                              <div key={item.id} className="flex items-center gap-2 rounded-lg px-3 py-2 bg-background/50 border border-border/40">
                                <span className={sm.color}>{sm.icon}</span>
                                <span className="flex-1 text-xs text-foreground font-medium truncate">{item.itemName}</span>
                                <Badge className={`text-[9px] ${cm.bg} ${cm.color} border`}>{cm.label}</Badge>
                                <span className={`text-[10px] font-mono font-bold ${sm.color}`}>{sm.label}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </TabsContent>

              {/* ═══════════════════════════════ ITEMS ══════════════════════ */}
              <TabsContent value="items" className="mt-0 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold">Equipment & Materials Inventory</h2>
                    <p className="text-xs text-muted-foreground">Each item requires direct scan (fixed) and smear (removable) measurements before a release decision can be made.</p>
                  </div>
                  <Button size="sm" onClick={() => setShowNewItem(true)} disabled={!survey}>
                    <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Item
                  </Button>
                </div>

                {!survey ? (
                  <p className="text-center text-muted-foreground py-8 text-sm">Create a survey first.</p>
                ) : itemsQ.isLoading ? (
                  <div className="flex items-center justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
                ) : items.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground border border-dashed border-border rounded-xl">
                    <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="text-sm font-medium">No items added yet</p>
                    <p className="text-xs mt-1">Add equipment or materials to survey for release.</p>
                    <Button size="sm" className="mt-3" onClick={() => setShowNewItem(true)}>
                      <Plus className="w-3.5 h-3.5 mr-1.5" /> Add First Item
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {items.map(item => {
                      const sm = STATUS_META[item.releaseStatus] ?? STATUS_META.pending;
                      const cm = catMeta(item.categorization);
                      const scanPct = pct(item.actualScans, item.minScans);
                      const smearPct = pct(item.actualSmears, item.minSmears);
                      const selected = item.id === selectedItemId;
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-4 cursor-pointer transition-all ${selected ? "border-primary/50 bg-primary/5" : "border-border hover:border-primary/30 bg-card"}`}
                          onClick={() => setSelectedItemId(selected ? null : item.id)}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-sm">{item.itemName}</span>
                                {item.tagId && <span className="text-[10px] font-mono text-muted-foreground">#{item.tagId}</span>}
                                <Badge className={`text-[9px] ${cm.bg} ${cm.color} border`}>{cm.label}</Badge>
                                {item.volumetricConcern && <Badge className="text-[9px] bg-orange-500/10 text-orange-400 border-orange-500/20">Volumetric ⚠</Badge>}
                              </div>
                              <p className="text-[11px] text-muted-foreground mt-1">
                                {CONTAM_TYPES.find(c => c.id === item.contaminationType)?.label} ·{" "}
                                {item.material ?? item.itemCategory} ·{" "}
                                {item.location ?? "Location not specified"}
                              </p>
                              {item.categorization !== "non_impacted" && (
                                <div className="mt-2 flex gap-4">
                                  <div className="flex-1">
                                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                                      <span className="text-muted-foreground">Direct Scans</span>
                                      <span className={item.actualScans >= item.minScans ? "text-green-400" : "text-yellow-400"}>{item.actualScans}/{item.minScans}</span>
                                    </div>
                                    <Progress value={Math.min(scanPct, 100)} className="h-1" />
                                  </div>
                                  <div className="flex-1">
                                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                                      <span className="text-muted-foreground">Smears</span>
                                      <span className={item.actualSmears >= item.minSmears ? "text-green-400" : "text-yellow-400"}>{item.actualSmears}/{item.minSmears}</span>
                                    </div>
                                    <Progress value={Math.min(smearPct, 100)} className="h-1" />
                                  </div>
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`flex items-center gap-1 text-xs font-bold ${sm.color}`}>
                                {sm.icon}{sm.label}
                              </span>
                              <ChevronRight className={`w-3.5 h-3.5 text-muted-foreground transition-transform ${selected ? "rotate-90" : ""}`} />
                            </div>
                          </div>

                          {/* Expanded item actions */}
                          {selected && (
                            <div className="mt-3 pt-3 border-t border-border/50 flex flex-wrap gap-2">
                              <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); setActiveTab("measurements"); setShowMeasurementForm(true); }}>
                                <Plus className="w-3 h-3 mr-1" /> Add Measurement
                              </Button>
                              <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); setActiveTab("measurements"); }}>
                                <Eye className="w-3 h-3 mr-1" /> View Measurements
                              </Button>
                              <Button
                                size="sm"
                                onClick={e => { e.stopPropagation(); runReleaseDecision(item.id); }}
                                disabled={runningDecision === item.id}
                              >
                                {runningDecision === item.id ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <FileCheck className="w-3 h-3 mr-1" />}
                                Run Release Decision
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </TabsContent>

              {/* ═══════════════════════════════ MEASUREMENTS ═══════════════ */}
              <TabsContent value="measurements" className="mt-0 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold">Measurements</h2>
                    <p className="text-xs text-muted-foreground">
                      {selectedItem ? `Recording for: ${selectedItem.itemName}` : "Select an item from the Items tab first"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {selectedItem && (
                      <Button size="sm" onClick={() => setShowMeasurementForm(true)}>
                        <Plus className="w-3.5 h-3.5 mr-1.5" /> Add Reading
                      </Button>
                    )}
                  </div>
                </div>

                {/* Item picker */}
                {items.length > 0 && (
                  <div className="bg-card border border-border rounded-xl p-3">
                    <p className="text-xs text-muted-foreground mb-2">Select item to view/add measurements:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map(i => (
                        <button
                          key={i.id}
                          onClick={() => setSelectedItemId(i.id)}
                          className={`text-xs px-2.5 py-1 rounded-full border transition-all ${i.id === selectedItemId ? "bg-primary/20 border-primary/50 text-white" : "border-border text-muted-foreground hover:border-primary/30"}`}
                        >
                          {i.itemName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Measurement table */}
                {selectedItem && (
                  <div className="bg-card border border-border rounded-xl overflow-hidden">
                    <div className="px-4 py-2 border-b border-border bg-background/30 flex items-center justify-between">
                      <p className="text-xs font-bold">{selectedItem.itemName} — Readings</p>
                      <div className="flex gap-3 text-[10px] font-mono text-muted-foreground">
                        <span>Fixed limit avg: <span className="text-primary font-bold">{(selectedItem.fixedLimitAvg ?? 5000).toLocaleString()}</span></span>
                        <span>Fixed max: <span className="text-yellow-400 font-bold">{(selectedItem.fixedLimitMax ?? 15000).toLocaleString()}</span></span>
                        <span>Removable avg: <span className="text-primary font-bold">{(selectedItem.removableLimitAvg ?? 1000).toLocaleString()}</span></span>
                      </div>
                    </div>
                    {measurementsQ.isLoading ? (
                      <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                    ) : measurements.length === 0 ? (
                      <div className="py-8 text-center text-muted-foreground text-sm">No measurements recorded for this item.</div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-[10px] font-mono">
                          <thead>
                            <tr className="border-b border-border bg-background/20">
                              <th className="text-left px-3 py-2 text-muted-foreground font-medium">Type</th>
                              <th className="text-left px-3 py-2 text-muted-foreground font-medium">Scan/Smear</th>
                              <th className="text-right px-3 py-2 text-muted-foreground font-medium">Value (dpm/100cm²)</th>
                              <th className="text-right px-3 py-2 text-muted-foreground font-medium">Net</th>
                              <th className="text-left px-3 py-2 text-muted-foreground font-medium">Contam Type</th>
                              <th className="text-left px-3 py-2 text-muted-foreground font-medium">Location</th>
                              <th className="text-left px-3 py-2 text-muted-foreground font-medium">Status</th>
                              <th className="text-left px-3 py-2 text-muted-foreground font-medium">Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {measurements.map(m => {
                              const exceeded = m.exceededFixed || m.exceededRemovable;
                              return (
                                <tr key={m.id} className={`border-b border-border/30 ${exceeded ? "bg-red-500/5" : ""}`}>
                                  <td className="px-3 py-2 text-foreground">{m.measurementType.replace(/_/g, " ")}</td>
                                  <td className="px-3 py-2">
                                    <Badge className={`text-[9px] ${m.scanOrSmear === "scan" ? "bg-blue-500/10 text-blue-400 border-blue-500/20" : "bg-purple-500/10 text-purple-400 border-purple-500/20"}`}>
                                      {m.scanOrSmear}
                                    </Badge>
                                  </td>
                                  <td className="px-3 py-2 text-right text-foreground">{m.value.toLocaleString()}</td>
                                  <td className={`px-3 py-2 text-right font-bold ${exceeded ? "text-red-400" : "text-green-400"}`}>{m.netValue.toLocaleString()}</td>
                                  <td className="px-3 py-2 text-muted-foreground">{CONTAM_TYPES.find(c => c.id === m.contaminationType)?.label ?? m.contaminationType}</td>
                                  <td className="px-3 py-2 text-muted-foreground">{m.locationRef ?? "—"}</td>
                                  <td className="px-3 py-2">
                                    {exceeded ? (
                                      <span className="text-red-400 font-bold">EXCEEDED</span>
                                    ) : (
                                      <span className="text-green-400">OK</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2 text-muted-foreground">{new Date(m.measuredAt).toLocaleDateString()}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </TabsContent>

              {/* ═══════════════════════════════ RELEASE DECISIONS ══════════ */}
              <TabsContent value="decisions" className="mt-0 space-y-4">
                <div>
                  <h2 className="text-sm font-bold">Release Decisions</h2>
                  <p className="text-xs text-muted-foreground">Per-item release determination per NUREG-1575 Supp.1 — averages and maxima compared against applicable limits.</p>
                </div>

                {/* Decision result panel */}
                {releaseDecision && (
                  <div className={`rounded-xl border p-4 ${releaseDecision.passed ? "border-green-500/30 bg-green-500/5" : "border-red-500/30 bg-red-500/5"}`}>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        {releaseDecision.passed
                          ? <CheckCircle className="w-5 h-5 text-green-400" />
                          : <AlertTriangle className="w-5 h-5 text-red-400" />}
                        <h3 className={`font-bold text-sm ${releaseDecision.passed ? "text-green-400" : "text-red-400"}`}>
                          {releaseDecision.passed ? "RELEASE APPROVED" : "RELEASE DENIED"} — {releaseDecision.itemName}
                        </h3>
                      </div>
                      <button onClick={() => setReleaseDecision(null)}><X className="w-4 h-4 text-muted-foreground" /></button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                      <div className="bg-background/50 rounded-lg p-3">
                        <p className="text-[10px] text-muted-foreground font-mono mb-1.5">Fixed Contamination (Direct Scan)</p>
                        {[
                          { label: "Average", val: releaseDecision.fixedContamination.average, limit: releaseDecision.fixedContamination.limitAvg, pass: releaseDecision.fixedContamination.avgPass },
                          { label: "Maximum", val: releaseDecision.fixedContamination.maximum, limit: releaseDecision.fixedContamination.limitMax, pass: releaseDecision.fixedContamination.maxPass },
                        ].map(r => (
                          <div key={r.label} className="flex items-center justify-between text-[10px] font-mono py-0.5">
                            <span className="text-muted-foreground">{r.label}:</span>
                            <span className={r.pass ? "text-green-400" : "text-red-400 font-bold"}>
                              {r.val.toLocaleString()} / {r.limit.toLocaleString()} dpm/100cm² {r.pass ? "✓" : "✗"}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="bg-background/50 rounded-lg p-3">
                        <p className="text-[10px] text-muted-foreground font-mono mb-1.5">Removable Contamination (Smear)</p>
                        {releaseDecision.removableContamination.note ? (
                          <p className="text-[10px] text-orange-400">{releaseDecision.removableContamination.note}</p>
                        ) : (
                          [
                            { label: "Average", val: releaseDecision.removableContamination.average, limit: releaseDecision.removableContamination.limitAvg, pass: releaseDecision.removableContamination.avgPass },
                            { label: "Maximum", val: releaseDecision.removableContamination.maximum, limit: releaseDecision.removableContamination.limitMax, pass: releaseDecision.removableContamination.maxPass },
                          ].map(r => (
                            <div key={r.label} className="flex items-center justify-between text-[10px] font-mono py-0.5">
                              <span className="text-muted-foreground">{r.label}:</span>
                              <span className={r.pass ? "text-green-400" : "text-red-400 font-bold"}>
                                {r.val.toLocaleString()} / {r.limit.toLocaleString()} dpm/100cm² {r.pass ? "✓" : "✗"}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                    <div className="bg-background/50 rounded-lg p-3 space-y-2">
                      <p className="text-[10px] text-muted-foreground font-mono">Decision basis:</p>
                      <p className="text-xs text-foreground">{releaseDecision.decisionBasis}</p>
                      <p className="text-[10px] text-muted-foreground font-mono mt-1">Recommendation:</p>
                      <p className="text-xs text-foreground">{releaseDecision.recommendation}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">Ref: {releaseDecision.regulatoryReference}</p>
                    </div>
                  </div>
                )}

                {/* Items with decision buttons */}
                <div className="space-y-2">
                  {items.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8 text-sm">Add items and measurements first.</p>
                  ) : (
                    items.map(item => {
                      const sm = STATUS_META[item.releaseStatus] ?? STATUS_META.pending;
                      const cm = catMeta(item.categorization);
                      const ready = item.categorization === "non_impacted" || (item.actualScans >= item.minScans);
                      return (
                        <div key={item.id} className="bg-card border border-border rounded-xl p-4 flex items-center gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-sm">{item.itemName}</span>
                              <Badge className={`text-[9px] ${cm.bg} ${cm.color} border`}>{cm.label}</Badge>
                            </div>
                            <div className="flex gap-3 mt-1 text-[10px] text-muted-foreground font-mono">
                              <span>Scans: {item.actualScans}/{item.minScans}</span>
                              <span>Smears: {item.actualSmears}/{item.minSmears}</span>
                              {!ready && <span className="text-orange-400">⚠ Insufficient scans for decision</span>}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`flex items-center gap-1 text-xs font-bold ${sm.color}`}>{sm.icon}{sm.label}</span>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => { setSelectedItemId(item.id); runReleaseDecision(item.id); }}
                              disabled={runningDecision === item.id}
                            >
                              {runningDecision === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                              <span className="ml-1">Decide</span>
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </TabsContent>

              {/* ═══════════════════════════════ NCRs ═══════════════════════ */}
              <TabsContent value="ncr" className="mt-0 space-y-4">
                <div>
                  <h2 className="text-sm font-bold">Non-Conformance Reports (NCRs)</h2>
                  <p className="text-xs text-muted-foreground">Auto-triggered whenever a measurement exceeds fixed or removable release limits. All NCRs must be acknowledged and resolved before final release.</p>
                </div>
                {ncrsQ.isLoading ? (
                  <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : ncrs.length === 0 ? (
                  <div className="text-center py-12 border border-dashed border-border rounded-xl text-muted-foreground">
                    <CheckCircle className="w-8 h-8 mx-auto mb-2 text-green-400 opacity-60" />
                    <p className="text-sm font-medium">No NCRs</p>
                    <p className="text-xs mt-1">All measurements are within release limits.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {ncrs.map(ncr => (
                      <div key={ncr.id} className={`rounded-xl border p-4 ${ncr.status === "open" ? "border-red-500/30 bg-red-500/5" : "border-border bg-card"}`}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <AlertTriangle className={`w-3.5 h-3.5 ${ncr.status === "open" ? "text-red-400" : "text-muted-foreground"}`} />
                              <span className="font-semibold text-sm">{ncr.itemName}</span>
                              <Badge className={`text-[9px] ${
                                ncr.breachType === "fixed" ? "bg-red-500/10 text-red-400 border-red-500/20"
                                : ncr.breachType === "removable" ? "bg-orange-500/10 text-orange-400 border-orange-500/20"
                                : "bg-red-500/15 text-red-300 border-red-500/30"
                              }`}>{ncr.breachType.toUpperCase()} breach</Badge>
                              <Badge className={`text-[9px] ${ncr.status === "open" ? "bg-red-500/10 text-red-400 border-red-500/20" : "bg-green-500/10 text-green-400 border-green-500/20"}`}>
                                {ncr.status}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1 font-mono">
                              Measured: <span className="text-red-400 font-bold">{fmtDpm(ncr.measuredValue)}</span>
                              {" "}· Limit: {fmtDpm(ncr.limitValue)}
                              {" "}· ×{ncr.exceedanceFactor.toFixed(2)} exceedance
                            </p>
                            <p className="text-[10px] text-muted-foreground">{new Date(ncr.createdAt).toLocaleString()}</p>
                          </div>
                          {ncr.status === "open" && (
                            <div className="flex gap-1.5 shrink-0">
                              <Button size="sm" variant="outline" className="h-7 text-xs"
                                onClick={() => ncrPatchMut.mutate({ id: ncr.id, status: "acknowledged", acknowledgedBy: "QS User" })}>
                                Acknowledge
                              </Button>
                              <Button size="sm" className="h-7 text-xs bg-green-600 hover:bg-green-700"
                                onClick={() => ncrPatchMut.mutate({ id: ncr.id, status: "resolved", resolutionNotes: "Decontaminated and re-surveyed" })}>
                                Resolve
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* ═══════════════════════════════ LAND/SOIL ══════════════════ */}
              <TabsContent value="landsoil" className="mt-0">
                <div className="mb-4">
                  <h2 className="text-sm font-bold">Land & Soil Survey Planner</h2>
                  <p className="text-xs text-muted-foreground">NUREG-1575 Supp.1 / DOE-STD-5400.5 — volumetric soil contamination assessment and sampling plan.</p>
                </div>
                <LandSoilSurveyPlanner />
              </TabsContent>

              {/* ═══════════════════════════════ EQUIPMENT PLANNER ══════════ */}
              <TabsContent value="planner" className="mt-0">
                <div className="mb-4">
                  <h2 className="text-sm font-bold">Equipment Survey Planner</h2>
                  <p className="text-xs text-muted-foreground">Plan scan and smear counts per item before adding to the DB-tracked survey above. Use AI photo extraction to populate the inventory from site photographs.</p>
                </div>
                <MarsameEquipmentPlanner projectId={projectId ?? undefined} />
              </TabsContent>

              {/* ═══════════════════════════════ REGULATIONS ════════════════ */}
              <TabsContent value="regulations" className="mt-0 space-y-4">
                <div>
                  <h2 className="text-sm font-bold">MARSAME Regulatory Reference</h2>
                  <p className="text-xs text-muted-foreground">NUREG-1575 Supplement 1 · NRC RG 1.86 · DOE-STD-5400.5 · 10 CFR 20 Subpart E</p>
                </div>
                {regsQ.isLoading ? (
                  <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
                ) : regs ? (
                  <div className="space-y-4">
                    {/* Overview */}
                    <div className="bg-card border border-primary/20 rounded-xl p-4">
                      <div className="flex items-start gap-2 mb-2">
                        <BookOpen className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                        <h3 className="text-sm font-bold">{regs.overview?.title}</h3>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{regs.overview?.purpose}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {regs.overview?.agencies.split(" · ").map((a: string) => (
                          <Badge key={a} className="text-[9px] bg-primary/10 text-primary border-primary/20">{a}</Badge>
                        ))}
                      </div>
                    </div>

                    {/* Release limits table */}
                    {regs.releaseLimits && (
                      <div className="bg-card border border-border rounded-xl p-4">
                        <h3 className="text-sm font-bold mb-1">Release Limits Table</h3>
                        <p className="text-[10px] text-muted-foreground mb-3">{regs.releaseLimits.note}</p>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[10px] font-mono">
                            <thead>
                              <tr className="border-b border-border bg-background/30">
                                <th className="text-left px-2 py-1.5 text-muted-foreground">Category</th>
                                <th className="text-right px-2 py-1.5 text-muted-foreground">Fixed Avg</th>
                                <th className="text-right px-2 py-1.5 text-muted-foreground">Fixed Max</th>
                                <th className="text-right px-2 py-1.5 text-muted-foreground">Removable Avg</th>
                                <th className="text-right px-2 py-1.5 text-muted-foreground">Removable Max</th>
                                <th className="text-left px-2 py-1.5 text-muted-foreground">Examples</th>
                              </tr>
                            </thead>
                            <tbody>
                              {regs.releaseLimits.table?.map((row: any) => (
                                <tr key={row.category} className="border-b border-border/30">
                                  <td className="px-2 py-2 text-foreground font-bold">{row.category}</td>
                                  <td className="px-2 py-2 text-right text-primary">{row.fixedAvg.toLocaleString()}</td>
                                  <td className="px-2 py-2 text-right text-yellow-400">{row.fixedMax.toLocaleString()}</td>
                                  <td className="px-2 py-2 text-right text-cyan-400">{row.removableAvg.toLocaleString()}</td>
                                  <td className="px-2 py-2 text-right text-orange-400">{row.removableMax.toLocaleString()}</td>
                                  <td className="px-2 py-2 text-muted-foreground">{row.examples}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Frameworks */}
                    {regs.frameworks?.map((fw: any) => (
                      <div key={fw.id} className="bg-card border border-border rounded-xl p-4">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <h3 className="text-sm font-bold">{fw.name}</h3>
                            <p className="text-[10px] text-muted-foreground">{fw.fullName}</p>
                          </div>
                          <Badge className="text-[9px] bg-primary/10 text-primary border-primary/20 shrink-0">{fw.agency}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed mb-2">{fw.description}</p>
                        <div className="bg-background/50 rounded-lg p-2 border border-border/50">
                          <p className="text-[10px] text-muted-foreground font-mono mb-0.5">Release limit:</p>
                          <p className="text-xs text-foreground">{fw.releaseLimit}</p>
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-2">Ref: {fw.reference}</p>
                      </div>
                    ))}

                    {/* Instrument guidance */}
                    {regs.instrumentGuidance && (
                      <div className="bg-card border border-border rounded-xl p-4">
                        <h3 className="text-sm font-bold mb-3">Instrument Guidance</h3>
                        <div className="space-y-3">
                          {regs.instrumentGuidance.map((g: any) => (
                            <div key={g.instrument} className="border border-border/50 rounded-lg p-3">
                              <div className="flex items-center gap-2 mb-1">
                                <Microscope className="w-3 h-3 text-primary shrink-0" />
                                <span className="text-xs font-bold">{g.instrument}</span>
                                <Badge className="text-[9px] bg-primary/10 text-primary border-primary/20">{g.type}</Badge>
                              </div>
                              <p className="text-[10px] text-muted-foreground mb-1">{g.useCase}</p>
                              <p className="text-[10px] text-orange-400">⚠ {g.limitations}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Volumetric concern */}
                    {regs.volumetricGuidance && (
                      <div className="bg-orange-500/5 border border-orange-500/20 rounded-xl p-4">
                        <div className="flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-orange-400 mt-0.5 shrink-0" />
                          <div>
                            <h3 className="text-sm font-bold text-orange-400 mb-1">Volumetric Contamination Concern</h3>
                            <p className="text-xs text-muted-foreground leading-relaxed">{regs.volumetricGuidance.concern}</p>
                            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{regs.volumetricGuidance.approach}</p>
                            <p className="text-[10px] text-orange-400 mt-1">Ref: {regs.volumetricGuidance.reference}</p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Documentation requirements */}
                    {regs.documentation && (
                      <div className="bg-card border border-border rounded-xl p-4">
                        <h3 className="text-sm font-bold mb-2">Documentation Requirements</h3>
                        <ul className="space-y-1">
                          {regs.documentation.map((d: string) => (
                            <li key={d} className="flex items-start gap-2 text-[11px] text-muted-foreground">
                              <CheckCircle className="w-3 h-3 text-primary mt-0.5 shrink-0" />
                              {d}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-center text-muted-foreground text-sm py-8">Unable to load regulations reference.</p>
                )}
              </TabsContent>

              {/* ═══════════════════════════════ AI ADVISOR ══════════════════ */}
              <TabsContent value="ai" className="mt-0 space-y-4">
                <div>
                  <h2 className="text-sm font-bold">MARSAME AI Advisor</h2>
                  <p className="text-xs text-muted-foreground">Ask questions about NUREG-1575 Supplement 1, NRC RG 1.86, DOE-STD-5400.5, equipment categorization, release limits, instrument selection, and survey methodology.</p>
                </div>
                <div className="bg-card border border-border rounded-xl overflow-hidden flex flex-col" style={{ minHeight: "400px" }}>
                  <ScrollArea className="flex-1 p-4">
                    {chatHistory.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground">
                        <Bot className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        <p className="text-sm">Ask about MARSAME regulations, release limits, instrument selection, or survey methodology.</p>
                        <div className="flex flex-wrap gap-1.5 justify-center mt-3">
                          {[
                            "What are the beta-gamma release limits?",
                            "How do I classify equipment as Class 1?",
                            "Can field instruments detect H-3?",
                            "What is volumetric contamination concern?",
                            "How many smears are required for Class 2?",
                            "What regulations govern DOE facility equipment release?",
                          ].map(q => (
                            <button key={q} onClick={() => { setChatInput(q); }} className="text-[10px] px-2 py-1 rounded-full border border-primary/30 text-primary hover:bg-primary/10 transition-colors">
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="space-y-3">
                      {chatHistory.map((msg, i) => (
                        <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                          <div className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                            msg.role === "user"
                              ? "bg-primary/20 text-white border border-primary/30"
                              : "bg-background/60 text-foreground border border-border"
                          }`}>
                            {msg.content}
                          </div>
                        </div>
                      ))}
                      {chatLoading && (
                        <div className="flex justify-start">
                          <div className="bg-background/60 border border-border rounded-xl px-3 py-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                          </div>
                        </div>
                      )}
                    </div>
                  </ScrollArea>
                  <div className="border-t border-border p-3 flex gap-2">
                    <Input
                      value={chatInput}
                      onChange={e => setChatInput(e.target.value)}
                      onKeyDown={e => e.key === "Enter" && !e.shiftKey && sendChat()}
                      placeholder="Ask about MARSAME regulations, release limits, instruments…"
                      className="flex-1 text-xs h-8 bg-background/50"
                    />
                    <Button size="sm" onClick={sendChat} disabled={chatLoading || !chatInput.trim()} className="h-8">
                      {chatLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
                    </Button>
                  </div>
                </div>
              </TabsContent>

            </div>
          </ScrollArea>
        </Tabs>
      </div>

      {/* ═══════════════════════════════════ DIALOGS ═══════════════════════════ */}

      {/* New Survey Dialog */}
      <Dialog open={showNewSurvey} onOpenChange={setShowNewSurvey}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-primary" /> New MARSAME Survey
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <div>
              <Label className="text-xs text-muted-foreground">Survey Name *</Label>
              <Input value={ns.name} onChange={e => setNs(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Building 3 Equipment Release — Q3 2026" className="mt-1 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Survey Type</Label>
                <Select value={ns.type} onValueChange={v => setNs(p => ({ ...p, type: v }))}>
                  <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="equipment_release">Equipment Release</SelectItem>
                    <SelectItem value="material_release">Material Release</SelectItem>
                    <SelectItem value="combined">Combined (Equipment + Material)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Release Scenario</Label>
                <Select value={ns.scenario} onValueChange={v => setNs(p => ({ ...p, scenario: v }))}>
                  <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unrestricted">Unrestricted</SelectItem>
                    <SelectItem value="restricted_industrial">Restricted Industrial</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Regulatory Framework *</Label>
              <Select value={ns.framework} onValueChange={v => setNs(p => ({ ...p, framework: v }))}>
                <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {FRAMEWORKS.map(f => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Site Description</Label>
              <Textarea value={ns.desc} onChange={e => setNs(p => ({ ...p, desc: e.target.value }))} placeholder="Describe the site, facility, or area being surveyed" className="mt-1 text-sm" rows={2} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Notes</Label>
              <Textarea value={ns.notes} onChange={e => setNs(p => ({ ...p, notes: e.target.value }))} placeholder="Additional notes, scope, or RP contacts" className="mt-1 text-sm" rows={2} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowNewSurvey(false)}>Cancel</Button>
              <Button onClick={() => createSurveyMut.mutate()} disabled={!ns.name || createSurveyMut.isPending}>
                {createSurveyMut.isPending ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
                Create Survey
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* New Item Dialog */}
      <Dialog open={showNewItem} onOpenChange={setShowNewItem}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="w-4 h-4 text-primary" /> Add Equipment / Material Item
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Item Name *</Label>
                <Input value={ni.name} onChange={e => setNi(p => ({ ...p, name: e.target.value }))} placeholder="e.g. D6 Bulldozer #4" className="mt-1 text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Tag / Serial ID</Label>
                <Input value={ni.tagId} onChange={e => setNi(p => ({ ...p, tagId: e.target.value }))} placeholder="Equipment tag" className="mt-1 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Item Category</Label>
                <Select value={ni.category} onValueChange={v => setNi(p => ({ ...p, category: v }))}>
                  <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ITEM_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c.replace(/_/g, " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Categorization *</Label>
                <Select value={ni.categorization} onValueChange={v => setNi(p => ({ ...p, categorization: v }))}>
                  <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map(c => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Contamination Type</Label>
                <Select value={ni.contamType} onValueChange={v => setNi(p => ({ ...p, contamType: v }))}>
                  <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CONTAM_TYPES.map(c => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Surface Area (cm²)</Label>
                <Input type="number" value={ni.areaCm2} onChange={e => setNi(p => ({ ...p, areaCm2: e.target.value }))} placeholder="e.g. 4200000 (bulldozer)" className="mt-1 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Material</Label>
                <Input value={ni.material} onChange={e => setNi(p => ({ ...p, material: e.target.value }))} placeholder="Steel, rubber, concrete…" className="mt-1 text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Location</Label>
                <Input value={ni.location} onChange={e => setNi(p => ({ ...p, location: e.target.value }))} placeholder="Staging area, Building 3…" className="mt-1 text-sm" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="volumetric" checked={ni.volumetric} onChange={e => setNi(p => ({ ...p, volumetric: e.target.checked }))} className="rounded" />
              <Label htmlFor="volumetric" className="text-xs text-muted-foreground cursor-pointer">
                Volumetric contamination concern (porous material — rubber, elastomers, concrete) — NUREG-1575 Supp.1 App. B
              </Label>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Notes</Label>
              <Textarea value={ni.notes} onChange={e => setNi(p => ({ ...p, notes: e.target.value }))} placeholder="HP notes, access restrictions, known contamination history" className="mt-1 text-sm" rows={2} />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowNewItem(false)}>Cancel</Button>
              <Button onClick={() => createItemMut.mutate()} disabled={!ni.name || createItemMut.isPending}>
                {createItemMut.isPending ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
                Add Item
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* New Measurement Dialog */}
      <Dialog open={showMeasurementForm} onOpenChange={setShowMeasurementForm}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Microscope className="w-4 h-4 text-primary" /> Add Measurement
              {selectedItem && <span className="text-muted-foreground text-sm font-normal">— {selectedItem.itemName}</span>}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-1">
            {!selectedItem && (
              <div className="bg-orange-500/10 border border-orange-500/20 rounded-lg px-3 py-2 text-xs text-orange-400">
                Select an item from the Items tab first.
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Measurement Type</Label>
                <Select value={nm.type} onValueChange={v => setNm(p => ({ ...p, type: v }))}>
                  <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="direct_scan">Direct Scan</SelectItem>
                    <SelectItem value="smear">Smear / Wipe</SelectItem>
                    <SelectItem value="lab_sample">Lab Sample</SelectItem>
                    <SelectItem value="in_situ_gamma">In-Situ Gamma</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Fixed or Removable</Label>
                <Select value={nm.scanOrSmear} onValueChange={v => setNm(p => ({ ...p, scanOrSmear: v }))}>
                  <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="scan">Scan (Fixed contamination)</SelectItem>
                    <SelectItem value="smear">Smear (Removable contamination)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Reading (dpm/100cm²) *</Label>
                <Input type="number" min={0} value={nm.value} onChange={e => setNm(p => ({ ...p, value: e.target.value }))} className="mt-1 text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Background (dpm/100cm²)</Label>
                <Input type="number" min={0} value={nm.bgValue} onChange={e => setNm(p => ({ ...p, bgValue: e.target.value }))} className="mt-1 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Contamination Type</Label>
                <Select value={nm.contamType} onValueChange={v => setNm(p => ({ ...p, contamType: v }))}>
                  <SelectTrigger className="mt-1 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CONTAM_TYPES.map(c => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Instrument</Label>
                <Input value={nm.instrument} onChange={e => setNm(p => ({ ...p, instrument: e.target.value }))} placeholder="Ludlum 44-9, ZnS probe…" className="mt-1 text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Location on Item</Label>
                <Input value={nm.locationRef} onChange={e => setNm(p => ({ ...p, locationRef: e.target.value }))} placeholder="Undercarriage, bucket teeth…" className="mt-1 text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Measured By</Label>
                <Input value={nm.measuredBy} onChange={e => setNm(p => ({ ...p, measuredBy: e.target.value }))} placeholder="HP / surveyor name" className="mt-1 text-sm" />
              </div>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Notes</Label>
              <Textarea value={nm.notes} onChange={e => setNm(p => ({ ...p, notes: e.target.value }))} placeholder="Surface condition, scan speed, anomalies…" className="mt-1 text-sm" rows={2} />
            </div>
            {nm.value && selectedItem && (
              <div className={`rounded-lg px-3 py-2 border text-[11px] font-mono ${
                Number(nm.value) - (Number(nm.bgValue) || 0) > (nm.scanOrSmear === "scan" ? (selectedItem.fixedLimitMax ?? 15000) : (selectedItem.removableLimitMax ?? 3000))
                  ? "bg-red-500/10 border-red-500/20 text-red-400"
                  : "bg-green-500/10 border-green-500/20 text-green-400"
              }`}>
                Net = {(Number(nm.value) - (Number(nm.bgValue) || 0)).toLocaleString()} dpm/100cm² ·{" "}
                Limit ({nm.scanOrSmear === "scan" ? "fixed" : "removable"} max):{" "}
                {nm.scanOrSmear === "scan"
                  ? (selectedItem.fixedLimitMax ?? 15000).toLocaleString()
                  : (selectedItem.removableLimitMax ?? 3000).toLocaleString()} dpm/100cm²
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setShowMeasurementForm(false)}>Cancel</Button>
              <Button onClick={() => createMeasurementMut.mutate()} disabled={!nm.value || !selectedItem || createMeasurementMut.isPending}>
                {createMeasurementMut.isPending ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
                Record Measurement
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
