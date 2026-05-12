/**
 * ALARA / Worker Dose Tracking Dashboard
 *
 * NRC 10 CFR 20.1201 — Annual occupational limit: 5,000 mrem whole body
 * ALARA principle: As Low As Reasonably Achievable
 * Internal warning threshold: 500 mrem cumulative (triggers ALARA review)
 */

import { useState, useMemo, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Shield, UserCheck, Activity, AlertTriangle, CheckCircle2,
  Plus, Trash2, ChevronDown, ChevronUp, Clock, Zap, Info, Loader2,
  BarChart2, Users, ArrowRight, TrendingUp, Link2, X, Flame, Wind,
} from "lucide-react";
import AIInsightPanel from "@/components/AIInsightPanel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Cell,
  Tooltip as RechartsTooltip, ReferenceLine,
} from "recharts";

import { getApiBase, apiHeaders as buildApiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

// ─── Types ────────────────────────────────────────────────────────────────────

interface DoseRecord {
  id: number; projectId: number; surveyId: number | null; surveyUnitId: number | null;
  workerName: string; workerId: string | null; activityType: string;
  doseRate: number; doseUnit: string; timeInAreaMinutes: number;
  calculatedDoseMrem: number; ppeFactor: number; effectiveDoseMrem: number;
  entryDatetime: string; exitDatetime: string | null;
  loggedBy: string; notes: string | null; createdAt: string;
}

interface WorkerSummary {
  workerName: string; workerId: string | null;
  totalEffectiveDoseMrem: number; recordCount: number; lastEntry: string;
  activities: string; avgDoseRateMremHr: number; totalTimeMinutes: number;
  pctOfAnnualLimit: number; alaraStatus: "ok" | "warning" | "critical";
  annualLimitMrem: number;
}

interface DoseSummary {
  workers: WorkerSummary[]; projectId: number;
  collectiveDoseMrem: number; workerCount: number;
  annualLimitMrem: number; alaraWarningMrem: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ACTIVITY_TYPES = ["scanning", "sampling", "decon", "supervision", "inspection", "setup", "other"];
const ACTIVITY_COLORS: Record<string, string> = {
  scanning: "#00ffc8", sampling: "#d4a843", decon: "#FF6B00",
  supervision: "#60a5fa", inspection: "#a78bfa", setup: "#34d399", other: "#9ca3af",
};

function statusColor(s: WorkerSummary["alaraStatus"]) {
  return s === "critical" ? "text-orange-400" : s === "warning" ? "text-yellow-400" : "text-primary";
}
function statusBg(s: WorkerSummary["alaraStatus"]) {
  return s === "critical" ? "bg-orange-400/10 border-orange-400/30 text-orange-400"
    : s === "warning" ? "bg-yellow-400/10 border-yellow-400/30 text-yellow-400"
    : "bg-primary/10 border-primary/30 text-primary";
}
function fmt1(n: number) { return n.toFixed(1); }
function fmtDate(iso: string) { return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }); }

// ─── Add Dose Record Modal ────────────────────────────────────────────────────

interface DoseFormPrefill {
  doseRate?: string;
  timeInAreaMinutes?: string;
  notes?: string;
  activityType?: string;
}

function AddDoseModal({ projectId, onClose, onSaved, prefill }: { projectId: number; onClose: () => void; onSaved: () => void; prefill?: DoseFormPrefill }) {
  const [form, setForm] = useState({
    workerName: "", workerId: "",
    activityType: prefill?.activityType ?? "scanning",
    doseRate: prefill?.doseRate ?? "",
    timeInAreaMinutes: prefill?.timeInAreaMinutes ?? "",
    ppeFactor: "1.0",
    entryDatetime: new Date().toISOString().slice(0, 16),
    loggedBy: "", notes: prefill?.notes ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const calcDose = form.doseRate && form.timeInAreaMinutes && form.ppeFactor
    ? ((Number(form.doseRate) * Number(form.timeInAreaMinutes)) / 60) * Number(form.ppeFactor)
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/dose-records`, {
        method: "POST",
        headers: { ...buildApiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          doseRate: Number(form.doseRate),
          timeInAreaMinutes: Number(form.timeInAreaMinutes),
          ppeFactor: Number(form.ppeFactor),
          workerId: form.workerId || undefined,
          notes: form.notes || undefined,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? "Save failed");
      }
      onSaved();
    } catch (err: any) {
      setError(err.message ?? "Unknown error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#0d1117] border border-border rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-lg font-display font-bold">Log Dose Event</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Per NRC 10 CFR 20.1201 ALARA record</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors text-sm">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase mb-1 block">Worker Name *</label>
              <input value={form.workerName} onChange={e => setForm(f => ({ ...f, workerName: e.target.value }))} required
                className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                placeholder="J. Smith" />
            </div>
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase mb-1 block">Badge / ID</label>
              <input value={form.workerId} onChange={e => setForm(f => ({ ...f, workerId: e.target.value }))}
                className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                placeholder="WK-001" />
            </div>
          </div>

          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase mb-1 block">Activity Type *</label>
            <select value={form.activityType} onChange={e => setForm(f => ({ ...f, activityType: e.target.value }))}
              className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none">
              {ACTIVITY_TYPES.map(a => <option key={a} value={a}>{a.charAt(0).toUpperCase() + a.slice(1)}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase mb-1 block">Dose Rate (mrem/hr) *</label>
              <input type="number" step="0.01" min="0" value={form.doseRate} onChange={e => setForm(f => ({ ...f, doseRate: e.target.value }))} required
                className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                placeholder="2.5" />
            </div>
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase mb-1 block">Time in Area (min) *</label>
              <input type="number" step="1" min="0" value={form.timeInAreaMinutes} onChange={e => setForm(f => ({ ...f, timeInAreaMinutes: e.target.value }))} required
                className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                placeholder="45" />
            </div>
            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase mb-1 block">PPE Factor (0–1)</label>
              <input type="number" step="0.01" min="0" max="1" value={form.ppeFactor} onChange={e => setForm(f => ({ ...f, ppeFactor: e.target.value }))}
                className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                placeholder="1.0" />
            </div>
          </div>

          {calcDose !== null && (
            <div className={`p-3 rounded-xl border ${calcDose > 100 ? "bg-orange-500/5 border-orange-500/30" : calcDose > 20 ? "bg-yellow-500/5 border-yellow-500/30" : "bg-primary/5 border-primary/20"}`}>
              <div className="flex items-center gap-2">
                <Zap className={`w-4 h-4 ${calcDose > 100 ? "text-orange-400" : calcDose > 20 ? "text-yellow-400" : "text-primary"}`} />
                <span className="text-sm font-mono">
                  Effective dose: <span className={`font-black text-lg ${calcDose > 100 ? "text-orange-400" : calcDose > 20 ? "text-yellow-400" : "text-primary"}`}>{calcDose.toFixed(2)}</span> mrem
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5 ml-6">
                {fmt1(Number(form.doseRate))} mrem/hr × {form.timeInAreaMinutes} min / 60 × PPE {form.ppeFactor}
              </p>
              <div className="mt-2 ml-6 flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-mono">
                <span className={calcDose / 500 * 100 > 20 ? "text-yellow-400" : "text-muted-foreground"}>
                  {(calcDose / 500 * 100).toFixed(1)}% of 500 mrem ALARA review threshold
                </span>
                <span className={calcDose / 5000 * 100 > 5 ? "text-orange-400" : "text-muted-foreground"}>
                  {(calcDose / 5000 * 100).toFixed(2)}% of 5,000 mrem annual limit
                </span>
              </div>
              {calcDose > 100 && (
                <p className="text-[11px] text-orange-300 mt-2 ml-6 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" /> High single-event dose — verify dose rate reading and time before logging. Consider ALARA review before continuing work in this area.
                </p>
              )}
              {calcDose > 20 && calcDose <= 100 && (
                <p className="text-[11px] text-yellow-300 mt-2 ml-6 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 shrink-0" /> Elevated dose — confirm PPE factor is correct and that shielding options have been evaluated per 10 CFR 20.1101.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase mb-1 block">Entry Date/Time *</label>
            <input type="datetime-local" value={form.entryDatetime} onChange={e => setForm(f => ({ ...f, entryDatetime: e.target.value }))} required
              className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none" />
          </div>

          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase mb-1 block">Logged by (RP / QS) *</label>
            <input value={form.loggedBy} onChange={e => setForm(f => ({ ...f, loggedBy: e.target.value }))} required
              className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
              placeholder="Robert Collins" />
          </div>

          <div>
            <label className="text-xs font-mono text-muted-foreground uppercase mb-1 block">Notes</label>
            <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2}
              className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none resize-none"
              placeholder="e.g. Area D/B junction, wore half-face respirator…" />
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button type="submit" disabled={saving}
            className="w-full py-3 rounded-xl bg-primary text-background font-bold text-sm hover:bg-primary/80 disabled:opacity-50 transition-all flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {saving ? "Saving…" : "Log Dose Event"}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Kojie Dose Rate / Stay Time bridge (B6 cross-app) ───────────────────────
// Reads kojie_bridge_dose_rate written by Kojie's Dose Rate / Stay Time tool.
// Surfaces the latest survey reading so the planner can log it as a dose event
// without re-typing dose rate / stay time values.

interface KojieDoseRateBridge {
  locationName: string;
  doseRateMremHr: number;
  stayTimeMin: number;
  doseMrem: number;
  _ts: number;
}

const KOJIE_DOSE_RATE_KEY = "kojie_bridge_dose_rate";

function loadKojieDoseRateBridge(): KojieDoseRateBridge | null {
  try {
    const raw = localStorage.getItem(KOJIE_DOSE_RATE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<KojieDoseRateBridge> & Record<string, unknown>;
    if (!d || typeof d !== "object"
        || typeof d._ts !== "number" || !Number.isFinite(d._ts)
        || typeof d.doseRateMremHr !== "number" || !Number.isFinite(d.doseRateMremHr)
        || typeof d.stayTimeMin !== "number" || !Number.isFinite(d.stayTimeMin)
        || typeof d.doseMrem !== "number" || !Number.isFinite(d.doseMrem)
        || typeof d.locationName !== "string") {
      try { localStorage.removeItem(KOJIE_DOSE_RATE_KEY); } catch {}
      return null;
    }
    if (Date.now() - d._ts > 24 * 60 * 60 * 1000) {
      try { localStorage.removeItem(KOJIE_DOSE_RATE_KEY); } catch {}
      return null;
    }
    // Only show if the calc produced an actionable, finite, positive reading.
    if (d.doseRateMremHr <= 0 || !Number.isFinite(d.stayTimeMin) || d.stayTimeMin <= 0) return null;
    return d as KojieDoseRateBridge;
  } catch {
    try { localStorage.removeItem(KOJIE_DOSE_RATE_KEY); } catch {}
    return null;
  }
}

// ─── Kojie Hotspot Evaluator bridge (B11 cross-app, work-control context) ────
interface KojieHotspotBridge {
  surveyUnitName: string;
  status: string;
  dcglW: number;
  dcglEmc: number;
  unitLabel: string;
  surveyUnitArea_ft2: number;
  totalMeasurements: number;
  hotspotMeasurements: number;
  emcExceedances: number;
  weightedAvg: number;
  fracOfDcglW: number;
  _ts: number;
}
const KOJIE_HOTSPOT_KEY = "kojie_bridge_hotspot";
function loadKojieHotspotBridge(): KojieHotspotBridge | null {
  const clear = () => { try { localStorage.removeItem(KOJIE_HOTSPOT_KEY); } catch {} };
  try {
    const raw = localStorage.getItem(KOJIE_HOTSPOT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<KojieHotspotBridge> & Record<string, unknown>;
    if (!d || typeof d !== "object"
        || typeof d._ts !== "number" || !Number.isFinite(d._ts)
        || typeof d.dcglW !== "number" || !Number.isFinite(d.dcglW)
        || typeof d.dcglEmc !== "number" || !Number.isFinite(d.dcglEmc)
        || typeof d.surveyUnitArea_ft2 !== "number" || !Number.isFinite(d.surveyUnitArea_ft2)
        || typeof d.totalMeasurements !== "number" || !Number.isFinite(d.totalMeasurements)
        || typeof d.hotspotMeasurements !== "number" || !Number.isFinite(d.hotspotMeasurements)
        || typeof d.emcExceedances !== "number" || !Number.isFinite(d.emcExceedances)
        || typeof d.weightedAvg !== "number" || !Number.isFinite(d.weightedAvg)
        || typeof d.fracOfDcglW !== "number" || !Number.isFinite(d.fracOfDcglW)
        || typeof d.surveyUnitName !== "string"
        || typeof d.status !== "string"
        || typeof d.unitLabel !== "string") {
      clear(); return null;
    }
    if (Date.now() - d._ts > 24 * 60 * 60 * 1000) { clear(); return null; }
    // Only surface in ALARA when there is a true exceedance the planner must
    // act on: EMC (Elevated Measurement Comparison) failures, a FAIL status
    // from the evaluator, or weighted average ≥ DCGL_W. Raw "hotspot rows"
    // alone are not enough — a unit can have flagged hotspots that still pass
    // both DCGL_W and EMC tests, so they don't warrant a work-control banner.
    const trueExceedance =
      d.emcExceedances > 0
      || d.status.startsWith("FAIL")
      || d.fracOfDcglW >= 1;
    if (!trueExceedance) return null;
    return d as KojieHotspotBridge;
  } catch { clear(); return null; }
}

// ─── Kojie Air Sample bridge (B12 cross-app, internal CEDE context) ──────────
interface KojieAirSampleBridge {
  sampleId: string;
  building: string;
  location: string;
  workActivity: string;
  totalDacHrs: number;
  dacHrsWithPF: number;
  sampleHours: number;
  cedeEstimate_mrem: number;
  alphaAirConc_uCi_mL: number;
  betaAirConc_uCi_mL: number;
  pf: number;
  _ts: number;
}
const KOJIE_AIR_SAMPLE_KEY = "kojie_bridge_air_sample";
function loadKojieAirSampleBridge(): KojieAirSampleBridge | null {
  const clear = () => { try { localStorage.removeItem(KOJIE_AIR_SAMPLE_KEY); } catch {} };
  try {
    const raw = localStorage.getItem(KOJIE_AIR_SAMPLE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<KojieAirSampleBridge> & Record<string, unknown>;
    if (!d || typeof d !== "object"
        || typeof d._ts !== "number" || !Number.isFinite(d._ts)
        || typeof d.totalDacHrs !== "number" || !Number.isFinite(d.totalDacHrs)
        || typeof d.dacHrsWithPF !== "number" || !Number.isFinite(d.dacHrsWithPF)
        || typeof d.sampleHours !== "number" || !Number.isFinite(d.sampleHours)
        || typeof d.cedeEstimate_mrem !== "number" || !Number.isFinite(d.cedeEstimate_mrem)
        || typeof d.alphaAirConc_uCi_mL !== "number" || !Number.isFinite(d.alphaAirConc_uCi_mL)
        || typeof d.betaAirConc_uCi_mL !== "number" || !Number.isFinite(d.betaAirConc_uCi_mL)
        || typeof d.pf !== "number" || !Number.isFinite(d.pf)
        || typeof d.sampleId !== "string"
        || typeof d.building !== "string"
        || typeof d.location !== "string"
        || typeof d.workActivity !== "string") {
      clear(); return null;
    }
    if (Date.now() - d._ts > 24 * 60 * 60 * 1000) { clear(); return null; }
    // Only surface when there is a real CEDE or DAC-hr result to report.
    if (d.totalDacHrs <= 0 && d.cedeEstimate_mrem <= 0) return null;
    return d as KojieAirSampleBridge;
  } catch { clear(); return null; }
}

// ─── Kojie ALARA Calculator bridge (P2 cross-app data flow) ──────────────────
// Reads kojie_bridge_alara from shared origin localStorage. Same Replit dev
// domain → localStorage is shared between kojie-tools and guardian-qs paths.

interface KojieAlaraBridge {
  totalMremYr: number;
  personType: string;
  pctOfLimit: number;
  locationCount: number;
  topLocationName: string;
  topLocationMremYr: number;
  _ts: number;
}

const KOJIE_ALARA_KEY = "kojie_bridge_alara";
const KOJIE_ALARA_DISMISS_KEY = "guardian_dismiss_kojie_alara_bridge";

function loadKojieAlaraBridge(): KojieAlaraBridge | null {
  try {
    const raw = localStorage.getItem(KOJIE_ALARA_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<KojieAlaraBridge> & Record<string, unknown>;
    // Strict shape validation — malformed/legacy payloads must not crash the
    // ALARA dashboard. Require all numeric fields to be finite and strings present.
    if (!d || typeof d !== "object"
        || typeof d._ts !== "number" || !Number.isFinite(d._ts)
        || typeof d.totalMremYr !== "number" || !Number.isFinite(d.totalMremYr)
        || typeof d.pctOfLimit !== "number" || !Number.isFinite(d.pctOfLimit)
        || typeof d.locationCount !== "number" || !Number.isFinite(d.locationCount)
        || typeof d.topLocationMremYr !== "number" || !Number.isFinite(d.topLocationMremYr)
        || typeof d.personType !== "string"
        || typeof d.topLocationName !== "string") {
      try { localStorage.removeItem(KOJIE_ALARA_KEY); } catch {}
      return null;
    }
    if (Date.now() - d._ts > 24 * 60 * 60 * 1000) return null;
    return d as KojieAlaraBridge;
  } catch {
    try { localStorage.removeItem(KOJIE_ALARA_KEY); } catch {}
    return null;
  }
}

// Annual TEDE limit per personType (mrem/yr) — must mirror Kojie ALARA Calc LIMITS.
// 10 CFR 20.1201 (worker), 10 CFR 20.1301 (public), 10 CFR 20.1208 (embryo/fetus
// gestation limit). Unknown personType falls back to worker for safe display.
const ANNUAL_LIMIT_MREM: Record<string, number> = {
  worker: 5000,
  public: 100,
  embryo: 500,
};
function annualLimitFor(personType: string): number {
  return ANNUAL_LIMIT_MREM[personType] ?? 5000;
}

function KojieAlaraBridgeCard({
  collectiveDoseMrem,
  workerCount,
}: { collectiveDoseMrem: number; workerCount: number }) {
  const [bridge, setBridge] = useState<KojieAlaraBridge | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(KOJIE_ALARA_DISMISS_KEY)) { setDismissed(true); return; }
    } catch {}
    setBridge(loadKojieAlaraBridge());
  }, []);

  if (!bridge || dismissed) return null;

  const projectedYr = bridge.totalMremYr;
  // Per-worker average so we compare apples-to-apples with the calculator's
  // per-person projection. (Calculator projects 1 worker; live tracker logs many.)
  const liveAvgPerWorker = workerCount > 0 ? collectiveDoseMrem / workerCount : 0;
  const delta = liveAvgPerWorker - projectedYr;
  const onTrack = workerCount === 0 ? null : Math.abs(delta) <= projectedYr * 0.20;

  function dismiss() {
    try { sessionStorage.setItem(KOJIE_ALARA_DISMISS_KEY, "1"); } catch {}
    setDismissed(true);
  }

  return (
    <div className="rounded-2xl border bg-card p-5"
      style={{ borderColor: "rgba(212, 168, 67, 0.30)", background: "linear-gradient(135deg, rgba(212,168,67,0.05), rgba(167,139,250,0.05))" }}>
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl" style={{ background: "rgba(212,168,67,0.12)" }}>
          <Link2 className="w-4 h-4" style={{ color: "#d4a843" }} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <p className="text-xs font-mono uppercase tracking-wider" style={{ color: "#d4a843" }}>
                Cross-tool data — Kojie ALARA Calculator
              </p>
              <p className="text-sm font-bold text-foreground mt-0.5">
                Annual dose projection available for comparison
              </p>
            </div>
            <button onClick={dismiss} className="text-muted-foreground hover:text-foreground transition-colors shrink-0" aria-label="Dismiss">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
            <div className="rounded-lg border border-border bg-background/40 p-3">
              <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Projected (calc)</p>
              <p className="text-xl font-mono font-bold text-foreground">{projectedYr.toFixed(0)}</p>
              <p className="text-[10px] text-muted-foreground">mrem/yr · {bridge.personType}</p>
            </div>
            <div className="rounded-lg border border-border bg-background/40 p-3">
              <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">% of annual limit</p>
              <p className="text-xl font-mono font-bold" style={{ color: bridge.pctOfLimit > 50 ? "#ef6b6b" : bridge.pctOfLimit > 10 ? "#d4a843" : "#00c8a0" }}>
                {bridge.pctOfLimit.toFixed(1)}%
              </p>
              <p className="text-[10px] text-muted-foreground">of {annualLimitFor(bridge.personType).toLocaleString()} mrem</p>
            </div>
            <div className="rounded-lg border border-border bg-background/40 p-3">
              <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Live avg / worker</p>
              <p className="text-xl font-mono font-bold text-foreground">{liveAvgPerWorker.toFixed(1)}</p>
              <p className="text-[10px] text-muted-foreground">{workerCount} worker{workerCount === 1 ? "" : "s"} tracked</p>
            </div>
            <div className="rounded-lg border border-border bg-background/40 p-3">
              <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Variance vs calc</p>
              <p className="text-xl font-mono font-bold" style={{ color: onTrack === null ? "#9ca3af" : onTrack ? "#00c8a0" : "#d4a843" }}>
                {workerCount === 0 ? "—" : `${delta > 0 ? "+" : ""}${delta.toFixed(1)}`}
              </p>
              <p className="text-[10px] text-muted-foreground">
                {onTrack === null ? "no live data yet" : onTrack ? "within ±20% — ALARA on-track" : "review work plan"}
              </p>
            </div>
          </div>

          {bridge.topLocationName && (
            <p className="text-xs text-muted-foreground mt-3">
              <strong className="text-foreground/80">Top exposure location (from calc):</strong>{" "}
              <span className="font-mono">{bridge.topLocationName}</span> — {bridge.topLocationMremYr.toFixed(1)} mrem/yr ·{" "}
              {bridge.locationCount} location{bridge.locationCount === 1 ? "" : "s"} modeled.
            </p>
          )}
          <p className="text-[10px] text-muted-foreground/70 mt-2 font-mono">
            Last updated {new Date(bridge._ts).toLocaleString()} · Source: kojie.works /alara-calculator
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ALARADashboard() {
  const [match, params] = useRoute("/projects/:id/alara");
  const projectId = Number(params?.id ?? 0);
  const qc = useQueryClient();

  const { t } = useTranslation();
  const [showAddModal, setShowAddModal] = useState(false);
  const [doseRateBridge, setDoseRateBridge] = useState<KojieDoseRateBridge | null>(() => loadKojieDoseRateBridge());
  const [hotspotBridge, setHotspotBridge] = useState<KojieHotspotBridge | null>(() => loadKojieHotspotBridge());
  const [airSampleBridge, setAirSampleBridge] = useState<KojieAirSampleBridge | null>(() => loadKojieAirSampleBridge());
  const [pendingPrefill, setPendingPrefill] = useState<DoseFormPrefill | undefined>(undefined);
  const [expandedWorker, setExpandedWorker] = useState<string | null>(null);

  const openLogFromDoseRate = () => {
    if (!doseRateBridge) return;
    const minutes = Math.max(1, Math.round(doseRateBridge.stayTimeMin));
    setPendingPrefill({
      doseRate: doseRateBridge.doseRateMremHr.toFixed(2),
      timeInAreaMinutes: String(minutes),
      activityType: "scanning",
      notes: t("bridges.doseRate.prefillNote", { name: doseRateBridge.locationName || "Survey Location" }),
    });
    setShowAddModal(true);
  };
  const dismissDoseRateBridge = () => {
    try { localStorage.removeItem(KOJIE_DOSE_RATE_KEY); } catch {}
    setDoseRateBridge(null);
  };
  const dismissHotspotBridge = () => {
    try { localStorage.removeItem(KOJIE_HOTSPOT_KEY); } catch {}
    setHotspotBridge(null);
  };
  const dismissAirSampleBridge = () => {
    try { localStorage.removeItem(KOJIE_AIR_SAMPLE_KEY); } catch {}
    setAirSampleBridge(null);
  };

  const { data: summary, isLoading: summaryLoading } = useQuery<DoseSummary>({
    queryKey: [`${API_BASE}/api/projects/${projectId}/dose-summary`],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/dose-summary`, { headers: buildApiHeaders() }).then(r => r.json()),
    staleTime: 15000,
    enabled: projectId > 0,
  });

  const { data: records = [], isLoading: recordsLoading } = useQuery<DoseRecord[]>({
    queryKey: [`${API_BASE}/api/projects/${projectId}/dose-records`],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/dose-records`, { headers: buildApiHeaders() }).then(r => r.json()),
    staleTime: 15000,
    enabled: projectId > 0,
  });

  const { mutate: deleteRecord } = useMutation({
    mutationFn: (id: number) => fetch(`${API_BASE}/api/dose-records/${id}`, { method: "DELETE", headers: buildApiHeaders() }).then(r => r.json()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [`${API_BASE}/api/projects/${projectId}/dose-records`] });
      qc.invalidateQueries({ queryKey: [`${API_BASE}/api/projects/${projectId}/dose-summary`] });
    },
  });

  const handleSaved = () => {
    setShowAddModal(false);
    setPendingPrefill(undefined);
    qc.invalidateQueries({ queryKey: [`${API_BASE}/api/projects/${projectId}/dose-records`] });
    qc.invalidateQueries({ queryKey: [`${API_BASE}/api/projects/${projectId}/dose-summary`] });
  };

  const handleClose = () => {
    setShowAddModal(false);
    setPendingPrefill(undefined);
  };

  // Dose rate chart data from records (last 30)
  const chartData = useMemo(() => {
    return [...records].reverse().slice(0, 30).map(r => ({
      date: new Date(r.entryDatetime).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      dose: r.effectiveDoseMrem,
      activity: r.activityType,
      worker: r.workerName,
    }));
  }, [records]);

  const isLoading = summaryLoading || recordsLoading;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Shield className="w-6 h-6 text-primary" />
            <h1 className="text-3xl font-display font-bold text-foreground">ALARA Dose Tracking</h1>
          </div>
          <p className="text-muted-foreground text-sm">
            Worker radiation exposure — NRC 10 CFR 20.1201 · Annual limit: 5,000 mrem · ALARA principle applies
          </p>
        </div>
        <button onClick={() => setShowAddModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary text-background rounded-xl font-bold text-sm hover:bg-primary/80 transition-all shrink-0">
          <Plus className="w-4 h-4" /> Log Dose Event
        </button>
      </div>

      {/* Regulatory Context Banner */}
      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div className="space-y-2.5 min-w-0">
          <p className="text-sm text-foreground/90 leading-relaxed">
            <strong className="text-foreground font-medium">ALARA (As Low As Reasonably Achievable) — 10 CFR 20.1101</strong> is not a goal, it is a regulatory requirement. Every dose event logged here is a legally defensible record that the licensee (KUMC / Collins Federal Services) kept worker exposures as low as practicable. The annual whole-body occupational limit is <span className="font-mono text-primary">5,000 mrem</span> (50 mSv) per <strong className="text-foreground font-medium">10 CFR 20.1201</strong>. The internal ALARA review threshold for this project is <span className="font-mono text-yellow-300">500 mrem</span> cumulative — a worker reaching this level triggers a formal ALARA investigation to determine whether work methods, shielding, or task sequencing can further reduce exposure.
          </p>
          <p className="text-sm text-foreground/90 leading-relaxed">
            <strong className="text-foreground font-medium">Dose calculation:</strong> Effective Dose = Dose Rate (mrem/hr) × Time in Area (min) ÷ 60 × PPE Factor. The PPE factor applies attenuation credit for lead aprons, respirators, or remote tooling — a factor of 1.0 means no attenuation; 0.5 means the PPE halves the effective dose. KUMC Smith-East Lab radionuclides are <strong className="text-foreground font-medium">C-14</strong> and <strong className="text-foreground font-medium">H-3</strong> (tritium), both low-energy beta emitters — external dose rate from these is negligible; the primary ALARA concern is internal uptake during decon activities, which makes respirator use and the PPE factor critical inputs.
          </p>
          <p className="text-sm text-foreground/90 leading-relaxed">
            <strong className="text-foreground font-medium">Connection to site data:</strong> Dose rates logged here should correspond to the area dose rates in the MARSSIM Survey Units. Class 1 survey areas (highest contamination potential) carry higher dose rates and require the shortest stay times before ALARA review. The MARSSIM survey completion status directly informs which areas workers are still entering — completing Class 1 surveys eliminates the highest-exposure tasks.
          </p>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 py-6 text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading dose records…</span>
        </div>
      )}

      {!isLoading && summary && (
        <>
          {/* B11 Hotspot bridge — Kojie Hotspot Evaluator (work-control context) */}
          {hotspotBridge && (
            <div
              className="rounded-2xl border bg-card p-5"
              style={{ borderColor: "rgba(239, 107, 107, 0.30)", background: "linear-gradient(135deg, rgba(239,107,107,0.06), rgba(212,168,67,0.04))" }}
            >
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl" style={{ background: "rgba(239,107,107,0.12)" }}>
                  <Flame className="w-4 h-4" style={{ color: "#ef6b6b" }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-sm font-bold text-foreground">{t("bridges.hotspot.title")}</p>
                    <button onClick={dismissHotspotBridge} className="text-muted-foreground hover:text-foreground transition-colors shrink-0" aria-label={t("common.dismiss")}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">{t("bridges.hotspot.body")}</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.hotspot.surveyUnit")}</p>
                      <p className="text-sm font-mono font-bold text-foreground truncate" title={hotspotBridge.surveyUnitName}>{hotspotBridge.surveyUnitName || "—"}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.hotspot.status")}</p>
                      <p className="text-sm font-mono font-bold" style={{ color: hotspotBridge.status.startsWith("FAIL") ? "#ef6b6b" : hotspotBridge.status.startsWith("HOTSPOT") ? "#d4a843" : "#00c8a0" }}>{hotspotBridge.status}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.hotspot.hotspotsLabel")}</p>
                      <p className="text-sm font-mono font-bold text-foreground">{hotspotBridge.hotspotMeasurements} <span className="text-[10px] text-muted-foreground">/</span> {hotspotBridge.emcExceedances}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.hotspot.fracDcgl")}</p>
                      <p className="text-sm font-mono font-bold text-foreground">{(hotspotBridge.fracOfDcglW * 100).toFixed(0)}<span className="text-[10px] text-muted-foreground">%</span></p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-3 flex-wrap">
                    <a href={`${window.location.origin}/kojie-tools/hotspot-evaluator`} target="_blank" rel="noopener noreferrer"
                       className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/30 text-red-300 text-xs font-bold hover:bg-red-500/10 transition-colors">
                      <ArrowRight className="w-3 h-3" /> {t("bridges.hotspot.openHotspot")}
                    </a>
                    <p className="text-[10px] text-muted-foreground/70 font-mono ml-auto">
                      {t("bridges.hotspot.bridgedFrom", { minutes: Math.max(0, Math.round((Date.now() - hotspotBridge._ts) / 60000)) })}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* B12 Air Sample bridge — Kojie Air Sample Calculator (CEDE context) */}
          {airSampleBridge && (
            <div
              className="rounded-2xl border bg-card p-5"
              style={{ borderColor: "rgba(167, 139, 250, 0.30)", background: "linear-gradient(135deg, rgba(167,139,250,0.06), rgba(0,200,160,0.04))" }}
            >
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl" style={{ background: "rgba(167,139,250,0.12)" }}>
                  <Wind className="w-4 h-4" style={{ color: "#a78bfa" }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-sm font-bold text-foreground">{t("bridges.airSample.title")}</p>
                    <button onClick={dismissAirSampleBridge} className="text-muted-foreground hover:text-foreground transition-colors shrink-0" aria-label={t("common.dismiss")}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">{t("bridges.airSample.body")}</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.airSample.sample")}</p>
                      <p className="text-sm font-mono font-bold text-foreground truncate" title={`${airSampleBridge.sampleId} · ${airSampleBridge.location}`}>
                        {airSampleBridge.sampleId || "—"}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">{airSampleBridge.building} · {airSampleBridge.location}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.airSample.activity")}</p>
                      <p className="text-sm font-mono font-bold text-foreground truncate" title={airSampleBridge.workActivity}>{airSampleBridge.workActivity || "—"}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.airSample.dacHrs")}</p>
                      <p className="text-sm font-mono font-bold text-foreground">{airSampleBridge.dacHrsWithPF.toFixed(2)} <span className="text-[10px] text-muted-foreground">DAC-hr</span></p>
                      <p className="text-[10px] text-muted-foreground">{t("bridges.airSample.pf")}: ×{airSampleBridge.pf.toFixed(0)}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.airSample.cede")}</p>
                      <p className="text-sm font-mono font-bold" style={{ color: airSampleBridge.cedeEstimate_mrem > 100 ? "#ef6b6b" : airSampleBridge.cedeEstimate_mrem > 20 ? "#d4a843" : "#00c8a0" }}>
                        {airSampleBridge.cedeEstimate_mrem.toFixed(2)} <span className="text-[10px] text-muted-foreground">mrem</span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-3 flex-wrap">
                    <a href={`${window.location.origin}/kojie-tools/air-sample-calculator`} target="_blank" rel="noopener noreferrer"
                       className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-500/30 text-purple-300 text-xs font-bold hover:bg-purple-500/10 transition-colors">
                      <ArrowRight className="w-3 h-3" /> {t("bridges.airSample.openAirSample")}
                    </a>
                    <p className="text-[10px] text-muted-foreground/70 font-mono ml-auto">
                      {t("bridges.airSample.bridgedFrom", { minutes: Math.max(0, Math.round((Date.now() - airSampleBridge._ts) / 60000)) })}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* B6 Dose Rate bridge — Kojie Dose Rate / Stay Time Calculator */}
          {doseRateBridge && (
            <div
              className="rounded-2xl border bg-card p-5"
              style={{ borderColor: "rgba(0, 200, 160, 0.30)", background: "linear-gradient(135deg, rgba(0,200,160,0.05), rgba(167,139,250,0.05))" }}
            >
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-xl" style={{ background: "rgba(0,200,160,0.12)" }}>
                  <Zap className="w-4 h-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="text-sm font-bold text-foreground">{t("bridges.doseRate.title")}</p>
                    <button onClick={dismissDoseRateBridge} className="text-muted-foreground hover:text-foreground transition-colors shrink-0" aria-label={t("common.dismiss")}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed mb-3">{t("bridges.doseRate.body")}</p>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.doseRate.location")}</p>
                      <p className="text-sm font-mono font-bold text-foreground truncate" title={doseRateBridge.locationName}>
                        {doseRateBridge.locationName || "—"}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.doseRate.doseRate")}</p>
                      <p className="text-sm font-mono font-bold text-foreground">{doseRateBridge.doseRateMremHr.toFixed(2)} <span className="text-[10px] text-muted-foreground">mrem/hr</span></p>
                    </div>
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.doseRate.stayTime")}</p>
                      <p className="text-sm font-mono font-bold text-foreground">{doseRateBridge.stayTimeMin.toFixed(0)} <span className="text-[10px] text-muted-foreground">min</span></p>
                    </div>
                    <div className="rounded-lg border border-border bg-background/40 p-3">
                      <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">{t("bridges.doseRate.plannedDose")}</p>
                      <p className="text-sm font-mono font-bold text-foreground">{doseRateBridge.doseMrem.toFixed(2)} <span className="text-[10px] text-muted-foreground">mrem</span></p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-3 flex-wrap">
                    <button
                      onClick={openLogFromDoseRate}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-background text-xs font-bold hover:bg-primary/80 transition-colors"
                    >
                      <Plus className="w-3 h-3" /> {t("bridges.doseRate.logAsEvent")}
                    </button>
                    <a
                      href={`${window.location.origin}/kojie-tools/dose-rate-stay-time`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/20 text-primary text-xs font-bold hover:bg-primary/10 transition-colors"
                    >
                      <ArrowRight className="w-3 h-3" /> {t("bridges.doseRate.openDoseRate")}
                    </a>
                    <p className="text-[10px] text-muted-foreground/70 font-mono ml-auto">
                      {t("bridges.doseRate.bridgedFrom", { minutes: Math.max(0, Math.round((Date.now() - doseRateBridge._ts) / 60000)) })}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Cross-tool data — Kojie ALARA Calculator (P2 bridge) */}
          <KojieAlaraBridgeCard
            collectiveDoseMrem={summary.collectiveDoseMrem}
            workerCount={summary.workerCount}
          />

          {/* Summary Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: "Workers Tracked", value: summary.workerCount, icon: Users, color: "text-primary" },
              { label: "Collective Dose", value: `${summary.collectiveDoseMrem.toFixed(1)} mrem`, icon: Activity, color: "text-yellow-400" },
              { label: "Total Events", value: records.length, icon: Clock, color: "text-blue-400" },
              {
                label: "ALARA Alerts",
                value: summary.workers.filter(w => w.alaraStatus !== "ok").length,
                icon: AlertTriangle,
                color: summary.workers.some(w => w.alaraStatus === "critical") ? "text-orange-400" : "text-yellow-400",
              },
            ].map(s => (
              <Card key={s.label} className="glass-panel border-border/50">
                <CardContent className="p-5">
                  <div className="flex items-center gap-3 mb-2">
                    <div className={`p-2 rounded-lg bg-card ${s.color}`}><s.icon className="w-4 h-4" /></div>
                    <p className="text-xs text-muted-foreground font-mono uppercase tracking-wider">{s.label}</p>
                  </div>
                  <p className={`text-2xl font-mono font-bold ${s.color}`}>{s.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Per-worker breakdown */}
          <div className="space-y-4">
            <h2 className="text-xl font-display font-bold">Worker Dose Status</h2>
            {!summary.workers.length && (
              <div className="text-center py-8">
                <Shield className="w-10 h-10 text-muted-foreground/20 mx-auto mb-2" />
                <p className="text-muted-foreground">No dose records yet — log the first event above.</p>
              </div>
            )}
            {summary.workers.map(w => {
              const expanded = expandedWorker === w.workerName;
              const workerRecords = records.filter(r => r.workerName === w.workerName);
              return (
                <div key={w.workerName} className="rounded-2xl border border-border bg-card">
                  <button
                    className="w-full p-5 flex items-center gap-4 text-left hover:bg-white/5 transition-colors rounded-2xl"
                    onClick={() => setExpandedWorker(expanded ? null : w.workerName)}
                  >
                    <div className="p-2.5 rounded-xl bg-primary/10"><UserCheck className="w-5 h-5 text-primary" /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-foreground">{w.workerName}</p>
                        {w.workerId && <span className="text-[10px] font-mono text-muted-foreground/60">#{w.workerId}</span>}
                        <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${statusBg(w.alaraStatus)}`}>
                          {w.alaraStatus.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground flex-wrap">
                        <span>{w.recordCount} events · {fmt1(w.totalTimeMinutes)} min</span>
                        <span className="font-mono">{w.activities}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className={`text-2xl font-mono font-black ${statusColor(w.alaraStatus)}`}>
                        {w.totalEffectiveDoseMrem.toFixed(1)}
                      </p>
                      <p className="text-[10px] text-muted-foreground">mrem ({w.pctOfAnnualLimit}% of limit)</p>
                    </div>
                    {expanded ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                  </button>

                  {/* Expanded detail */}
                  {expanded && (
                    <div className="border-t border-border p-5 space-y-4">
                      {/* Progress bar */}
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-muted-foreground">Annual limit progress</span>
                          <span className={`font-mono font-bold ${statusColor(w.alaraStatus)}`}>
                            {w.totalEffectiveDoseMrem.toFixed(1)} / {w.annualLimitMrem.toLocaleString()} mrem
                          </span>
                        </div>
                        <div className="h-3 rounded-full bg-border overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${w.alaraStatus === "critical" ? "bg-orange-400" : w.alaraStatus === "warning" ? "bg-yellow-400" : "bg-primary"}`}
                            style={{ width: `${Math.min(w.pctOfAnnualLimit, 100)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[10px] text-muted-foreground/50 mt-0.5">
                          <span>0 mrem</span>
                          <span className="text-yellow-400/60">Warning: 500 mrem</span>
                          <span className="text-orange-400/60">Limit: 5,000 mrem</span>
                        </div>
                      </div>

                      {/* Stats grid */}
                      <div className="grid grid-cols-3 gap-3 text-center">
                        {[
                          { label: "Avg Dose Rate", value: `${w.avgDoseRateMremHr.toFixed(2)} mrem/hr` },
                          { label: "Total Time", value: `${fmt1(w.totalTimeMinutes)} min` },
                          { label: "Last Event", value: w.lastEntry ? new Date(w.lastEntry).toLocaleDateString() : "—" },
                        ].map(s => (
                          <div key={s.label} className="bg-background/40 rounded-xl p-3">
                            <p className="text-sm font-mono font-bold text-foreground">{s.value}</p>
                            <p className="text-[10px] text-muted-foreground">{s.label}</p>
                          </div>
                        ))}
                      </div>

                      {/* Individual records */}
                      <div>
                        <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2">Events</p>
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                          {workerRecords.map(r => (
                            <div key={r.id} className="flex items-center gap-3 p-3 rounded-xl bg-background/40 text-xs">
                              <div className="w-2 h-2 rounded-full shrink-0"
                                style={{ background: ACTIVITY_COLORS[r.activityType] ?? "#9ca3af" }} />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono capitalize">{r.activityType}</span>
                                  <span className="text-muted-foreground">·</span>
                                  <span className="font-mono font-bold">{r.effectiveDoseMrem.toFixed(2)} mrem</span>
                                  <span className="text-muted-foreground/50">({r.doseRate} mrem/hr × {r.timeInAreaMinutes} min)</span>
                                </div>
                                <p className="text-muted-foreground/60 mt-0.5">{fmtDate(r.entryDatetime)}{r.notes ? ` — ${r.notes}` : ""}</p>
                              </div>
                              <button onClick={() => deleteRecord(r.id)}
                                className="p-1 text-muted-foreground/30 hover:text-red-400 transition-colors shrink-0">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Dose events chart */}
          {chartData.length > 0 && (
            <div className="rounded-2xl border border-border bg-card p-5">
              <h2 className="text-base font-display font-bold mb-4 flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-primary" /> Dose Events (last {chartData.length})
              </h2>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#666" }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: "#666" }} tickLine={false} axisLine={false} width={50}
                    label={{ value: "mrem", angle: -90, position: "insideLeft", fill: "#666", fontSize: 10 }} />
                  <RechartsTooltip contentStyle={{ background: "#0d1117", border: "1px solid #333", borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number, _n: string, entry: any) => [`${v.toFixed(2)} mrem`, `${entry.payload.worker} (${entry.payload.activity})`]} />
                  <ReferenceLine y={100} stroke="#FF6B00" strokeDasharray="3 2" label={{ value: "100 mrem", fill: "#FF6B00", fontSize: 9 }} strokeOpacity={0.5} />
                  <Bar dataKey="dose" radius={[3, 3, 0, 0]}>
                    {chartData.map((d, i) => (
                      <Cell key={i} fill={ACTIVITY_COLORS[d.activity] ?? "#9ca3af"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              {/* Activity legend */}
              <div className="flex flex-wrap gap-3 mt-3 text-[10px] font-mono">
                {Object.entries(ACTIVITY_COLORS).map(([act, col]) => (
                  <div key={act} className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: col }} />
                    {act}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {showAddModal && (
        <AddDoseModal projectId={projectId} onClose={handleClose} onSaved={handleSaved} prefill={pendingPrefill} />
      )}

      {/* Kojie Tools cross-link */}
      <div className="rounded-xl border border-secondary/20 bg-secondary/5 p-4 flex items-center gap-4 mt-2">
        <div className="w-8 h-8 rounded-lg bg-secondary/10 flex items-center justify-center shrink-0">
          <ArrowRight className="w-4 h-4 text-secondary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold text-foreground">Need to estimate a dose for a new task?</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">Use the free ALARA Dose Estimator on Kojie Tools — calculate stay time, dose rate at distance, and 10 CFR 835 area posting before a worker enters.</p>
        </div>
        <a
          href={`${window.location.origin}/kojie-tools/alara-calculator`}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary/10 border border-secondary/20 text-secondary text-xs font-bold hover:bg-secondary/20 transition-colors whitespace-nowrap"
        >
          ALARA Calculator →
        </a>
      </div>

      <AIInsightPanel projectId={projectId} page="alara" />
    </div>
  );
}
