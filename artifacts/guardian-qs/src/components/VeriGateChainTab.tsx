/**
 * VeriGate Chain Tab — live nuclear audit chain panel for MARSSIM survey pages.
 *
 * Implements Gaps 2 (session boundary seal), 3 (FSS bundle download),
 * 5 (calibration anchor), and 6 (PSDAR cost event chain) in the guardian-qs
 * MARSSIM project workspace.
 *
 * All writes are fire-and-forget with in-UI receipt confirmation.
 * Chain reads poll every 10 s. FSS bundle downloads as a JSON file.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { resolveHubUrl } from "@/lib/hubUrl";
import {
  Shield, Zap, Activity, AlertTriangle, Loader2, Download,
  ExternalLink, ChevronDown, ChevronUp, CheckCircle2,
} from "lucide-react";

const API_BASE = getApiBase();

// ── Types ────────────────────────────────────────────────────────────────────

interface ChainState {
  sessionIdx: number;
  frameIdx: number;
  chainHead: string;
  lastBoundaryFrame: number | null;
  updatedAt: string | null;
}

interface Anchor {
  id: number;
  record_type: string;
  tool: string | null;
  survey_id: number | null;
  survey_unit_id: number | null;
  room: string | null;
  grid: string | null;
  frame_hash: string;
  session_idx: number;
  frame_idx: number;
  verdict: string | null;
  regulation: string | null;
  sealed_by: string | null;
  created_at: string;
}

interface Receipt {
  label: string;
  frameHash: string;
  frameIdx: number;
  sessionIdx: number;
  issuedAt: string;
  extra?: Record<string, unknown>;
}

interface Props {
  projectId: number;
  /** Pass first available surveyId if one is selected in the parent */
  surveyId?: number | null;
}

// ── Colour helpers ────────────────────────────────────────────────────────────

const TYPE_COLORS: Record<string, string> = {
  reading:     "text-cyan-400 border-cyan-500/30 bg-cyan-500/10",
  boundary:    "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
  calibration: "text-yellow-400 border-yellow-500/30 bg-yellow-500/10",
  cost_event:  "text-violet-400 border-violet-500/30 bg-violet-500/10",
};

function typeClass(t: string) {
  return TYPE_COLORS[t] ?? "text-muted-foreground border-border bg-muted/5";
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export function VeriGateChainTab({ projectId: _projectId, surveyId }: Props) {
  // ── State ──────────────────────────────────────────────────────────────────
  const [chain, setChain] = useState<ChainState | null>(null);
  const [anchors, setAnchors] = useState<Anchor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<Receipt | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);

  // Forms
  const [sealForm, setSealForm] = useState({ sealedBy: "", notes: "" });
  const [calForm, setCalForm] = useState({ instrument: "", serial: "", calDate: "", surveyorId: "" });
  const [psdarForm, setPsdarForm] = useState({ phaseLabel: "", plannedCostUsd: "", actualCostUsd: "", notes: "" });

  // UI collapse state
  const [sealOpen,  setSealOpen]  = useState(false);
  const [calOpen,   setCalOpen]   = useState(false);
  const [psdarOpen, setPsdarOpen] = useState(false);
  const [fssOpen,   setFssOpen]   = useState(false);
  const [fssDownloading, setFssDownloading] = useState(false);

  // ── Fetch helpers ──────────────────────────────────────────────────────────
  const fetchChain = useCallback(async () => {
    try {
      const r = await fetch(`${API_BASE}/api/verigate/nuclear/chain`, { headers: apiHeaders() });
      if (!r.ok) throw new Error(`chain ${r.status}`);
      setChain(await r.json());
    } catch (e: any) {
      setError(e.message ?? "chain read failed");
    }
  }, []);

  const fetchAnchors = useCallback(async () => {
    try {
      const qs = surveyId ? `?surveyId=${surveyId}&limit=20` : `?limit=20`;
      const r = await fetch(`${API_BASE}/api/verigate/nuclear/anchors${qs}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error(`anchors ${r.status}`);
      const d = await r.json();
      setAnchors(d.anchors ?? []);
    } catch { /* non-fatal — chain state is more important */ }
  }, [surveyId]);

  useEffect(() => {
    let cancelled = false;
    const go = async () => {
      await Promise.all([fetchChain(), fetchAnchors()]);
      if (!cancelled) setLoading(false);
    };
    go();
    const iv = setInterval(go, 10_000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [fetchChain, fetchAnchors]);

  // ── Anchor helpers ─────────────────────────────────────────────────────────
  async function post<T = Record<string, unknown>>(path: string, body: unknown): Promise<T> {
    const r = await fetch(`${API_BASE}/api${path}`, {
      method: "POST",
      headers: { ...apiHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error ?? `${r.status}`);
    return d as T;
  }

  // ── Seal survey unit (Gap 2) ───────────────────────────────────────────────
  async function handleSeal() {
    if (!sealForm.sealedBy.trim()) return;
    setSubmitting("seal");
    try {
      const d = await post<any>("/verigate/nuclear/boundary", {
        surveyId:    surveyId ?? undefined,
        sealedBy:    sealForm.sealedBy,
        notes:       sealForm.notes || undefined,
      });
      setLastReceipt({
        label: "Survey unit sealed",
        frameHash:  d.frameHash,
        frameIdx:   d.frameIdx,
        sessionIdx: d.closedSessionIdx,
        issuedAt:   d.issuedAt,
        extra: { gapA: d.gapA },
      });
      setSealForm({ sealedBy: "", notes: "" });
      setSealOpen(false);
      await Promise.all([fetchChain(), fetchAnchors()]);
    } catch (e: any) {
      setError(`Seal failed: ${e.message}`);
    } finally {
      setSubmitting(null);
    }
  }

  // ── Log calibration (Gap 5) ───────────────────────────────────────────────
  async function handleCal() {
    if (!calForm.instrument || !calForm.serial || !calForm.calDate) return;
    setSubmitting("cal");
    try {
      const d = await post<any>("/verigate/nuclear/calibration", {
        surveyId:   surveyId ?? undefined,
        instrument: calForm.instrument,
        serial:     calForm.serial,
        calDate:    calForm.calDate,
        surveyorId: calForm.surveyorId || undefined,
      });
      setLastReceipt({
        label: `Calibration anchored — ${calForm.instrument} S/N ${calForm.serial}`,
        frameHash:  d.frameHash,
        frameIdx:   d.frameIdx,
        sessionIdx: d.sessionIdx,
        issuedAt:   d.issuedAt,
        extra: { note: d.note },
      });
      setCalForm({ instrument: "", serial: "", calDate: "", surveyorId: "" });
      setCalOpen(false);
      await Promise.all([fetchChain(), fetchAnchors()]);
    } catch (e: any) {
      setError(`Calibration anchor failed: ${e.message}`);
    } finally {
      setSubmitting(null);
    }
  }

  // ── Log PSDAR cost event (Gap 6) ──────────────────────────────────────────
  async function handlePsdar() {
    if (!psdarForm.phaseLabel || psdarForm.plannedCostUsd === "" || psdarForm.actualCostUsd === "") return;
    setSubmitting("psdar");
    try {
      const d = await post<any>("/verigate/nuclear/psdar-cost", {
        surveyId:        surveyId ?? undefined,
        phaseLabel:      psdarForm.phaseLabel,
        plannedCostUsd:  Number(psdarForm.plannedCostUsd),
        actualCostUsd:   Number(psdarForm.actualCostUsd),
        notes:           psdarForm.notes || undefined,
      });
      setLastReceipt({
        label: `PSDAR cost event — ${psdarForm.phaseLabel}`,
        frameHash:  d.frameHash,
        frameIdx:   d.frameIdx,
        sessionIdx: d.sessionIdx,
        issuedAt:   d.issuedAt,
        extra: {
          deviation:    `$${d.deviationUsd.toLocaleString()}`,
          deviationPct: d.deviationPct !== null ? `${d.deviationPct}%` : "—",
          regulation:   d.regulation,
        },
      });
      setPsdarForm({ phaseLabel: "", plannedCostUsd: "", actualCostUsd: "", notes: "" });
      setPsdarOpen(false);
      await fetchAnchors();
    } catch (e: any) {
      setError(`PSDAR cost anchor failed: ${e.message}`);
    } finally {
      setSubmitting(null);
    }
  }

  // ── FSS bundle download (Gap 3) ───────────────────────────────────────────
  async function handleFssDownload() {
    if (!surveyId) return;
    setFssDownloading(true);
    try {
      const r = await fetch(`${API_BASE}/api/verigate/nuclear/fss-bundle/${surveyId}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error(`${r.status}`);
      const bundle = await r.json();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = `fss-bundle-survey-${surveyId}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(`FSS bundle failed: ${e.message}`);
    } finally {
      setFssDownloading(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────
  if (loading)
    return (
      <div className="flex items-center gap-2 py-10 justify-center text-xs text-muted-foreground/50 font-mono">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading VeriGate chain…
      </div>
    );

  return (
    <div className="space-y-5 max-w-4xl">

      {/* ── Chain state header ─────────────────────────────────────────────── */}
      <div className="rounded-xl border border-primary/25 bg-primary/5 p-5 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Shield className="w-4 h-4 text-primary" />
          <span className="text-xs font-mono font-bold text-primary uppercase tracking-widest">
            VeriGate Nuclear Audit Chain
          </span>
          <span className="text-[9px] font-mono text-muted-foreground/40 ml-auto">
            Polling every 10 s
          </span>
        </div>

        {chain ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-[10px]">
            {[
              { label: "Session Idx",     value: chain.sessionIdx },
              { label: "Frame Idx",       value: chain.frameIdx },
              { label: "Last Boundary",   value: chain.lastBoundaryFrame ?? "—" },
              { label: "Updated",         value: chain.updatedAt ? new Date(chain.updatedAt).toLocaleTimeString() : "—" },
            ].map(s => (
              <div key={s.label} className="bg-muted/10 rounded-lg px-3 py-2">
                <p className="text-muted-foreground/50 text-[9px] uppercase tracking-widest mb-0.5">{s.label}</p>
                <p className="text-foreground font-bold">{String(s.value)}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[10px] text-muted-foreground/40 font-mono">Chain not yet initialised</p>
        )}

        {chain?.chainHead && (
          <div className="bg-black/20 rounded-lg px-3 py-2 font-mono text-[9px]">
            <span className="text-muted-foreground/40 mr-2">chain head:</span>
            <span className="text-primary/80 break-all">{chain.chainHead}</span>
          </div>
        )}
      </div>

      {/* ── Error ─────────────────────────────────────────────────────────── */}
      {error && (
        <div className="flex items-start gap-2 text-[10px] text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2 font-mono">
          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
          {error}
          <button className="ml-auto text-red-300 hover:text-red-200" onClick={() => setError(null)}>✕</button>
        </div>
      )}

      {/* ── Last receipt ──────────────────────────────────────────────────── */}
      {lastReceipt && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2 font-mono text-[10px]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-bold text-emerald-400">{lastReceipt.label}</span>
            <button className="ml-auto text-muted-foreground/40 hover:text-muted-foreground"
              onClick={() => setLastReceipt(null)}>✕</button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[9px]">
            <div><span className="text-muted-foreground/40">frameHash: </span>
              <span className="text-foreground/80 break-all">{lastReceipt.frameHash.slice(0, 24)}…</span>
            </div>
            <div><span className="text-muted-foreground/40">frameIdx: </span>
              <span className="text-foreground/80">{lastReceipt.frameIdx}</span>
            </div>
            {lastReceipt.extra && Object.entries(lastReceipt.extra).map(([k, v]) => (
              <div key={k} className="col-span-2">
                <span className="text-muted-foreground/40">{k}: </span>
                <span className="text-foreground/70 break-words">{String(v)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Action panels ──────────────────────────────────────────────────── */}
      <div className="grid md:grid-cols-2 gap-3">

        {/* Seal survey unit (Gap 2) */}
        <div className="border border-border rounded-xl overflow-hidden">
          <button
            onClick={() => setSealOpen(o => !o)}
            className="w-full flex items-center gap-2 px-4 py-3 text-xs font-mono font-bold text-left bg-muted/5 hover:bg-muted/10 transition-colors"
          >
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            <span>Seal Survey Unit Session</span>
            <span className="ml-auto text-[9px] text-muted-foreground/40">Gap 2 / Gap A</span>
            {sealOpen ? <ChevronUp className="w-3 h-3 text-muted-foreground/30" /> : <ChevronDown className="w-3 h-3 text-muted-foreground/30" />}
          </button>
          {sealOpen && (
            <div className="px-4 py-3 space-y-3 border-t border-border">
              <p className="text-[9px] text-muted-foreground/50 font-mono leading-relaxed">
                Creates a Gap A session boundary anchor. The sessionIdx is bumped — all
                subsequent readings are in a new session. The boundary record is the
                proof of gap-free continuity across the seal event. (NUREG-1757 Vol.2)
              </p>
              <div className="space-y-2">
                <div>
                  <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Sealed by *</Label>
                  <Input className="mt-1 text-xs font-mono h-8" placeholder="HP surveyor name / badge ID"
                    value={sealForm.sealedBy} onChange={e => setSealForm(f => ({ ...f, sealedBy: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Notes</Label>
                  <Textarea className="mt-1 text-xs font-mono text-[10px] resize-none" rows={2}
                    placeholder="Survey unit ID, conditions, anomalies…"
                    value={sealForm.notes} onChange={e => setSealForm(f => ({ ...f, notes: e.target.value }))} />
                </div>
                <Button size="sm" className="w-full text-xs font-mono" disabled={!sealForm.sealedBy || submitting === "seal"}
                  onClick={handleSeal}>
                  {submitting === "seal" ? <Loader2 className="w-3 h-3 animate-spin mr-2" /> : <Shield className="w-3 h-3 mr-2" />}
                  Seal &amp; Create Boundary Anchor
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Log calibration (Gap 5) */}
        <div className="border border-border rounded-xl overflow-hidden">
          <button
            onClick={() => setCalOpen(o => !o)}
            className="w-full flex items-center gap-2 px-4 py-3 text-xs font-mono font-bold text-left bg-muted/5 hover:bg-muted/10 transition-colors"
          >
            <Zap className="w-3.5 h-3.5 text-yellow-400" />
            <span>Log Instrument Calibration</span>
            <span className="ml-auto text-[9px] text-muted-foreground/40">Gap 5</span>
            {calOpen ? <ChevronUp className="w-3 h-3 text-muted-foreground/30" /> : <ChevronDown className="w-3 h-3 text-muted-foreground/30" />}
          </button>
          {calOpen && (
            <div className="px-4 py-3 space-y-3 border-t border-border">
              <p className="text-[9px] text-muted-foreground/50 font-mono leading-relaxed">
                Anchors an instrument calibration record into the chain. Every subsequent
                measurement in this session binds to this anchor, creating an unbroken
                cal-chain provenance. (NUREG-1575 §6.2, ANSI N13.1)
              </p>
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Instrument *</Label>
                    <Input className="mt-1 text-xs font-mono h-8" placeholder="e.g. Ludlum 2241-2"
                      value={calForm.instrument} onChange={e => setCalForm(f => ({ ...f, instrument: e.target.value }))} />
                  </div>
                  <div>
                    <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Serial *</Label>
                    <Input className="mt-1 text-xs font-mono h-8" placeholder="S/N"
                      value={calForm.serial} onChange={e => setCalForm(f => ({ ...f, serial: e.target.value }))} />
                  </div>
                  <div>
                    <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Cal Date *</Label>
                    <Input type="date" className="mt-1 text-xs font-mono h-8"
                      value={calForm.calDate} onChange={e => setCalForm(f => ({ ...f, calDate: e.target.value }))} />
                  </div>
                  <div>
                    <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Surveyor ID</Label>
                    <Input className="mt-1 text-xs font-mono h-8" placeholder="Badge / cert #"
                      value={calForm.surveyorId} onChange={e => setCalForm(f => ({ ...f, surveyorId: e.target.value }))} />
                  </div>
                </div>
                <Button size="sm" className="w-full text-xs font-mono" disabled={!calForm.instrument || !calForm.serial || !calForm.calDate || submitting === "cal"}
                  onClick={handleCal}>
                  {submitting === "cal" ? <Loader2 className="w-3 h-3 animate-spin mr-2" /> : <Zap className="w-3 h-3 mr-2" />}
                  Anchor Calibration Record
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* FSS bundle download (Gap 3) */}
        <div className="border border-border rounded-xl overflow-hidden">
          <button
            onClick={() => setFssOpen(o => !o)}
            className="w-full flex items-center gap-2 px-4 py-3 text-xs font-mono font-bold text-left bg-muted/5 hover:bg-muted/10 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Download FSS Receipt Bundle</span>
            <span className="ml-auto text-[9px] text-muted-foreground/40">Gap 3</span>
            {fssOpen ? <ChevronUp className="w-3 h-3 text-muted-foreground/30" /> : <ChevronDown className="w-3 h-3 text-muted-foreground/30" />}
          </button>
          {fssOpen && (
            <div className="px-4 py-3 space-y-3 border-t border-border">
              <p className="text-[9px] text-muted-foreground/50 font-mono leading-relaxed">
                Exports a tamper-evident JSON bundle: per-unit chain roots, frame ranges,
                boundary seals, calibration anchors, pass/fail counts, and a packageHash
                that commits all unit roots. Submit with NUREG-1757 Vol.2 FSS package.
              </p>
              {surveyId ? (
                <Button size="sm" className="w-full text-xs font-mono" disabled={fssDownloading}
                  onClick={handleFssDownload}>
                  {fssDownloading
                    ? <><Loader2 className="w-3 h-3 animate-spin mr-2" />Generating bundle…</>
                    : <><Download className="w-3 h-3 mr-2" />Download FSS Bundle (Survey {surveyId})</>
                  }
                </Button>
              ) : (
                <p className="text-[9px] text-yellow-400 font-mono">
                  ⚠ No survey selected. Open a specific survey to export its bundle.
                </p>
              )}
            </div>
          )}
        </div>

        {/* PSDAR cost event (Gap 6) */}
        <div className="border border-border rounded-xl overflow-hidden">
          <button
            onClick={() => setPsdarOpen(o => !o)}
            className="w-full flex items-center gap-2 px-4 py-3 text-xs font-mono font-bold text-left bg-muted/5 hover:bg-muted/10 transition-colors"
          >
            <Activity className="w-3.5 h-3.5 text-violet-400" />
            <span>Log PSDAR Cost Event</span>
            <span className="ml-auto text-[9px] text-muted-foreground/40">Gap 6 · 10 CFR 50.82</span>
            {psdarOpen ? <ChevronUp className="w-3 h-3 text-muted-foreground/30" /> : <ChevronDown className="w-3 h-3 text-muted-foreground/30" />}
          </button>
          {psdarOpen && (
            <div className="px-4 py-3 space-y-3 border-t border-border">
              <p className="text-[9px] text-muted-foreground/50 font-mono leading-relaxed">
                Anchors a PSDAR plan-vs-actual cost event into the audit chain. The chain
                binding proves the deviation was recorded at this point in time.
                10 CFR 50.82(a)(8) requires cost deviations &gt;10% to be reported to NRC.
              </p>
              <div className="space-y-2">
                <div>
                  <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Phase Label *</Label>
                  <Input className="mt-1 text-xs font-mono h-8" placeholder="e.g. Phase 2 — Reactor Dismantlement"
                    value={psdarForm.phaseLabel} onChange={e => setPsdarForm(f => ({ ...f, phaseLabel: e.target.value }))} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Planned Cost ($) *</Label>
                    <Input type="number" className="mt-1 text-xs font-mono h-8" placeholder="0.00"
                      value={psdarForm.plannedCostUsd} onChange={e => setPsdarForm(f => ({ ...f, plannedCostUsd: e.target.value }))} />
                  </div>
                  <div>
                    <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Actual Cost ($) *</Label>
                    <Input type="number" className="mt-1 text-xs font-mono h-8" placeholder="0.00"
                      value={psdarForm.actualCostUsd} onChange={e => setPsdarForm(f => ({ ...f, actualCostUsd: e.target.value }))} />
                  </div>
                </div>
                {psdarForm.plannedCostUsd && psdarForm.actualCostUsd && (
                  <div className="text-[9px] font-mono text-muted-foreground/60 bg-muted/10 rounded px-2 py-1">
                    Deviation: $
                    {(Number(psdarForm.actualCostUsd) - Number(psdarForm.plannedCostUsd)).toLocaleString()} ·
                    {Number(psdarForm.plannedCostUsd) !== 0
                      ? ` ${(((Number(psdarForm.actualCostUsd) - Number(psdarForm.plannedCostUsd)) / Number(psdarForm.plannedCostUsd)) * 100).toFixed(1)}%`
                      : " —"}
                  </div>
                )}
                <div>
                  <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase">Notes</Label>
                  <Textarea className="mt-1 text-xs font-mono text-[10px] resize-none" rows={2}
                    placeholder="Justification, scope change, NRC notification status…"
                    value={psdarForm.notes} onChange={e => setPsdarForm(f => ({ ...f, notes: e.target.value }))} />
                </div>
                <Button size="sm" className="w-full text-xs font-mono"
                  disabled={!psdarForm.phaseLabel || psdarForm.plannedCostUsd === "" || psdarForm.actualCostUsd === "" || submitting === "psdar"}
                  onClick={handlePsdar}>
                  {submitting === "psdar" ? <Loader2 className="w-3 h-3 animate-spin mr-2" /> : <Activity className="w-3 h-3 mr-2" />}
                  Anchor Cost Event
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── Recent anchors table ───────────────────────────────────────────── */}
      {anchors.length > 0 && (
        <div className="space-y-2">
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/40">
            Recent anchors ({surveyId ? `survey ${surveyId}` : "all"})
          </p>
          <div className="border border-border rounded-xl overflow-hidden">
            <table className="w-full text-[9px] font-mono">
              <thead>
                <tr className="bg-muted/10 border-b border-border">
                  {["#", "Type", "Tool / Instrument", "Grid", "Verdict", "Frame", "Session", "Time"].map(h => (
                    <th key={h} className="px-2 py-1.5 text-left text-muted-foreground/50 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {anchors.map(a => (
                  <tr key={a.id} className="border-b border-border/50 hover:bg-muted/5 transition-colors">
                    <td className="px-2 py-1.5 text-muted-foreground/30">{a.id}</td>
                    <td className="px-2 py-1.5">
                      <span className={`px-1.5 py-0.5 rounded text-[8px] border font-bold ${typeClass(a.record_type)}`}>
                        {a.record_type}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-foreground/70 max-w-[120px] truncate">
                      {a.tool ?? a.record_type}
                    </td>
                    <td className="px-2 py-1.5 text-muted-foreground/50">{a.grid ?? "—"}</td>
                    <td className="px-2 py-1.5">
                      {a.verdict ? (
                        <span className={`font-bold ${a.verdict === "PASS" ? "text-emerald-400" : a.verdict === "FAIL" ? "text-red-400" : "text-yellow-400"}`}>
                          {a.verdict}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="px-2 py-1.5 text-primary/70">{a.frame_idx}</td>
                    <td className="px-2 py-1.5 text-muted-foreground/50">{a.session_idx}</td>
                    <td className="px-2 py-1.5 text-muted-foreground/40">{new Date(a.created_at).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Honesty posture ───────────────────────────────────────────────── */}
      <div className="text-[9px] font-mono text-muted-foreground/30 border-t border-border/20 pt-3 space-y-0.5">
        <p>Chain model: frameHash = sha256(prevHash ‖ readingHash ‖ sessionIdx ‖ frameIdx)</p>
        <p>Tamper-evident: any altered anchor changes all downstream frameHashes. Not tamper-proof (no HSM). Not FIPS.</p>
        <p>
          <a href={resolveHubUrl("/guardianposse-grid/nuclear-telemetry")}
            className="text-primary/50 hover:text-primary transition-colors inline-flex items-center gap-1">
            Live telemetry feed <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </p>
      </div>
    </div>
  );
}
