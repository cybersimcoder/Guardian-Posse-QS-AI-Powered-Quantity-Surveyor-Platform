/**
 * PCM Lifecycle Evidence Spine — live browser demo
 * GP-#322 · PCM-CCIX
 *
 * Browser-native WebCrypto demonstration of the cross-module monotonic
 * evidence spine. Zero server calls — all HMAC/SHA-256 via window.crypto.subtle.
 */
import { useState, useCallback } from "react";
import { useRoute } from "wouter";
import {
  GitMerge, BarChart3, ShieldCheck, DollarSign, AlertTriangle,
  Activity, Hash, Play, Trash2, Download, ChevronDown, ChevronRight,
  CheckCircle2, ExternalLink, Zap, Lock,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// WebCrypto helpers — browser-native, zero server calls
// ─────────────────────────────────────────────────────────────────────────────

async function sha256hex(data: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(n = 8): string {
  const arr = new Uint8Array(n);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(b => b.toString(16).padStart(2, "0")).join("");
}

// ─────────────────────────────────────────────────────────────────────────────
// Event types
// ─────────────────────────────────────────────────────────────────────────────

type EventTypeId = "CALC" | "PERMIT" | "BUDGET" | "FINDING" | "SURVEY";

interface SpineEvent {
  spineSeq: number;
  eventType: EventTypeId;
  payloadHash: string;
  prevSpineHead: string;
  spineHead: string;
  issuedAt: string;
  label: string;
  detail: string;
}

interface SpineSession {
  projectId: string;
  genesisHead: string;
  events: SpineEvent[];
  currentHead: string;
}

const EVENT_META: Record<EventTypeId, {
  label: string; abbr: string; icon: React.ElementType;
  color: string; chipColor: string;
  fields: { key: string; label: string; placeholder: string; multiline?: boolean }[];
}> = {
  CALC: {
    label: "Calculator Provenance Receipt",
    abbr: "CPR · GP-#323",
    icon: BarChart3,
    color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10",
    chipColor: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    fields: [
      { key: "calculator_id", label: "Calculator ID", placeholder: "e.g. dcgl-calculator-v2.1" },
      { key: "regulation", label: "Regulation Citation", placeholder: "e.g. NUREG-1575 §6.3.1" },
      { key: "result_summary", label: "Result Summary", placeholder: "e.g. DCGL_W = 5,000 dpm/100cm²  PASS" },
    ],
  },
  PERMIT: {
    label: "Work Permit Receipt Chain",
    abbr: "WPR · GP-#324",
    icon: ShieldCheck,
    color: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
    chipColor: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    fields: [
      { key: "permit_id", label: "RWP Number", placeholder: "e.g. RWP-2026-0042" },
      { key: "worker_id", label: "Worker Badge", placeholder: "e.g. HP-7788" },
      { key: "zone_id", label: "Radiation Zone", placeholder: "e.g. Zone 3A — High Radiation Area" },
    ],
  },
  BUDGET: {
    label: "PSDAR Budget Chain",
    abbr: "PBC · GP-#325",
    icon: DollarSign,
    color: "text-violet-400 border-violet-500/30 bg-violet-500/10",
    chipColor: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    fields: [
      { key: "document_version", label: "PSDAR Revision", placeholder: "e.g. PSDAR-Rev-4" },
      { key: "cost_category", label: "Cost Category", placeholder: "e.g. Major Decommissioning Activity" },
      { key: "planned_usd", label: "Planned Cost (USD)", placeholder: "e.g. 42,500,000" },
    ],
  },
  FINDING: {
    label: "Compliance Trail Receipt",
    abbr: "CTR · GP-#326",
    icon: AlertTriangle,
    color: "text-amber-400 border-amber-500/30 bg-amber-500/10",
    chipColor: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    fields: [
      { key: "finding_id", label: "Finding ID", placeholder: "e.g. CAR-2026-0017" },
      { key: "severity", label: "Severity", placeholder: "e.g. Major — 10 CFR 50 App. B Criterion XVI" },
      { key: "description", label: "Description", placeholder: "Corrective action description…", multiline: true },
    ],
  },
  SURVEY: {
    label: "MARSSIM Survey Reading",
    abbr: "SRR · Existing VeriGate",
    icon: Activity,
    color: "text-sky-400 border-sky-500/30 bg-sky-500/10",
    chipColor: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    fields: [
      { key: "survey_unit_id", label: "Survey Unit", placeholder: "e.g. SU-07-B Room 304" },
      { key: "instrument_serial", label: "Instrument S/N", placeholder: "e.g. Ludlum 2241-2 S/N 88432" },
      { key: "measurement", label: "Reading", placeholder: "e.g. 240 cpm  ≤ DCGL_W  PASS" },
    ],
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Utility
// ─────────────────────────────────────────────────────────────────────────────

function shortHash(h: string) { return h.slice(0, 10) + "…" + h.slice(-6); }

function now() { return new Date().toISOString(); }

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export default function PcmSpinePage() {
  const [match, params] = useRoute<{ id: string }>("/projects/:id/pcm-spine");
  const projectId = match ? params.id : "demo";

  const [session, setSession] = useState<SpineSession | null>(null);
  const [initialising, setInitialising] = useState(false);

  const [activeType, setActiveType] = useState<EventTypeId>("CALC");
  const [formFields, setFormFields] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);

  // ── Initialise a new spine session ────────────────────────────────────────

  const handleInit = useCallback(async () => {
    setInitialising(true);
    try {
      const created_at = now();
      const genesisHead = await sha256hex(`LES_GENESIS|${projectId}|${created_at}`);
      setSession({ projectId, genesisHead, events: [], currentHead: genesisHead });
    } finally {
      setInitialising(false);
    }
  }, [projectId]);

  // ── Add an event ──────────────────────────────────────────────────────────

  const handleAddEvent = useCallback(async () => {
    if (!session) return;
    setSubmitting(true);
    try {
      const meta = EVENT_META[activeType];
      const payload = meta.fields.reduce<Record<string, string>>((acc, f) => {
        acc[f.key] = formFields[f.key] || "";
        return acc;
      }, {});
      const payloadJson = JSON.stringify({ eventType: activeType, ...payload });
      const payloadHash = await sha256hex(payloadJson);
      const issuedAt = now();
      const spineSeq = session.events.length + 1;
      // Within-type head = hash of type+seq (simulating import of within-type chain)
      const eventTypeHead = await sha256hex(`${activeType}|${spineSeq}|${payloadHash}`);
      const spineInput = `${activeType}|${session.currentHead}|${eventTypeHead}|${payloadHash}|${spineSeq}|${issuedAt}`;
      const spineHead = await sha256hex(spineInput);

      const label = meta.fields[0].key in payload
        ? (payload[meta.fields[0].key] || `${activeType} event #${spineSeq}`)
        : `${activeType} event #${spineSeq}`;

      const detail = meta.fields.map(f => `${f.label}: ${payload[f.key] || "—"}`).join(" · ");

      const event: SpineEvent = {
        spineSeq,
        eventType: activeType,
        payloadHash,
        prevSpineHead: session.currentHead,
        spineHead,
        issuedAt,
        label,
        detail,
      };

      setSession(prev => prev
        ? { ...prev, events: [...prev.events, event], currentHead: spineHead }
        : prev);
      setFormFields({});
    } finally {
      setSubmitting(false);
    }
  }, [session, activeType, formFields]);

  // ── Export bundle ─────────────────────────────────────────────────────────

  const handleExport = useCallback(async () => {
    if (!session) return;
    const counts = Object.fromEntries(
      (["CALC","PERMIT","BUDGET","FINDING","SURVEY"] as EventTypeId[]).map(t => [
        t, session.events.filter(e => e.eventType === t).length,
      ])
    );
    const bundleHash = await sha256hex(JSON.stringify(session.events));
    const bundle = {
      projectId: session.projectId,
      generatedAt: now(),
      genesisHead: session.genesisHead,
      currentSpineHead: session.currentHead,
      spineSeq: session.events.length,
      moduleSummary: counts,
      events: session.events,
      bundleHash,
      note: "GP-#322 LES browser demo — WebCrypto SHA-256, zero server calls",
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `les-spine-bundle-project-${session.projectId}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [session]);

  const handleReset = useCallback(() => {
    setSession(null);
    setFormFields({});
    setExpandedSeq(null);
  }, []);

  const setField = (key: string, val: string) => setFormFields(f => ({ ...f, [key]: val }));

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 max-w-4xl pb-10">

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3">
        <div className="flex items-center gap-3 flex-wrap">
          <GitMerge className="w-4 h-4 text-primary shrink-0" />
          <div>
            <p className="text-xs font-mono font-bold text-primary uppercase tracking-widest">
              PCM Lifecycle Evidence Spine
            </p>
            <p className="text-[9px] font-mono text-muted-foreground/50 mt-0.5">
              GP-#322 · PCM-CCIX · Browser-native WebCrypto demo — zero server calls
            </p>
          </div>
          <a
            href="/guardianposse-grid/lifecycle-evidence-spine"
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 text-[9px] font-mono text-primary/60 hover:text-primary transition-colors border border-primary/20 rounded px-2 py-1"
          >
            <ExternalLink className="w-2.5 h-2.5" />
            Full Invention Spec
          </a>
        </div>
        <p className="text-[10px] text-muted-foreground/70 leading-relaxed font-mono max-w-2xl">
          Five source modules — <span className="text-cyan-400">CALC</span> / <span className="text-emerald-400">PERMIT</span> / <span className="text-violet-400">BUDGET</span> / <span className="text-amber-400">FINDING</span> / <span className="text-sky-400">SURVEY</span> —
          submit events to a single monotonic hash chain. One chain head commits the entire project lifecycle.
          No event can be inserted retroactively without invalidating all subsequent spine heads.
        </p>
      </div>

      {/* ── Not initialised ──────────────────────────────────────────────────── */}
      {!session && (
        <div className="border border-border rounded-xl p-8 flex flex-col items-center gap-4 bg-muted/5 text-center">
          <Lock className="w-8 h-8 text-muted-foreground/30" />
          <div>
            <p className="text-sm font-bold">No spine session active</p>
            <p className="text-[10px] text-muted-foreground/60 font-mono mt-1">
              Initialise a new spine to start committing lifecycle events for project {projectId}.
            </p>
          </div>
          <Button
            size="sm"
            className="font-mono text-xs gap-2"
            disabled={initialising}
            onClick={handleInit}
          >
            <Play className="w-3.5 h-3.5" />
            {initialising ? "Initialising…" : "Initialise LES Spine"}
          </Button>
          <div className="grid grid-cols-5 gap-2 w-full max-w-lg mt-2">
            {(["CALC","PERMIT","BUDGET","FINDING","SURVEY"] as EventTypeId[]).map(t => {
              const m = EVENT_META[t];
              const Icon = m.icon;
              return (
                <div key={t} className={cn("border rounded-lg p-2 flex flex-col items-center gap-1.5", m.color)}>
                  <Icon className="w-4 h-4" />
                  <span className="text-[8px] font-mono font-bold">{t}</span>
                  <span className="text-[7px] font-mono text-muted-foreground/50 text-center leading-tight">{m.abbr.split("·")[0].trim()}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Active spine ──────────────────────────────────────────────────────── */}
      {session && (
        <>
          {/* Chain state */}
          <div className="border border-border rounded-xl bg-muted/5 p-4 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-[10px]">
              {[
                { label: "Project",      value: session.projectId },
                { label: "Events",       value: session.events.length },
                { label: "CALC",         value: session.events.filter(e => e.eventType === "CALC").length },
                { label: "PERMIT",       value: session.events.filter(e => e.eventType === "PERMIT").length },
                { label: "BUDGET",       value: session.events.filter(e => e.eventType === "BUDGET").length },
                { label: "FINDING",      value: session.events.filter(e => e.eventType === "FINDING").length },
                { label: "SURVEY",       value: session.events.filter(e => e.eventType === "SURVEY").length },
                { label: "Updated",      value: session.events.length > 0
                  ? new Date(session.events[session.events.length - 1].issuedAt).toLocaleTimeString()
                  : "—" },
              ].map(s => (
                <div key={s.label} className="bg-muted/10 rounded-lg px-3 py-2">
                  <p className="text-muted-foreground/50 text-[9px] uppercase tracking-widest mb-0.5">{s.label}</p>
                  <p className="text-foreground font-bold">{String(s.value)}</p>
                </div>
              ))}
            </div>
            <div className="bg-black/20 rounded-lg px-3 py-2 font-mono text-[9px]">
              <span className="text-muted-foreground/40 mr-2">current spine head:</span>
              <span className="text-primary/80 break-all">{session.currentHead}</span>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" className="text-xs font-mono gap-1.5 h-7" onClick={handleExport} disabled={session.events.length === 0}>
                <Download className="w-3 h-3" />
                Export Bundle
              </Button>
              <Button size="sm" variant="ghost" className="text-xs font-mono gap-1.5 h-7 text-red-400 hover:text-red-300 hover:bg-red-500/10" onClick={handleReset}>
                <Trash2 className="w-3 h-3" />
                Reset Spine
              </Button>
            </div>
          </div>

          {/* Add event panel */}
          <div className="border border-border rounded-xl overflow-hidden">
            {/* Type selector */}
            <div className="flex border-b border-border bg-muted/5 overflow-x-auto">
              {(["CALC","PERMIT","BUDGET","FINDING","SURVEY"] as EventTypeId[]).map(t => {
                const m = EVENT_META[t];
                const Icon = m.icon;
                const active = activeType === t;
                return (
                  <button
                    key={t}
                    onClick={() => { setActiveType(t); setFormFields({}); }}
                    className={cn(
                      "flex items-center gap-2 px-4 py-3 text-[10px] font-mono font-bold whitespace-nowrap border-r border-border transition-colors",
                      active
                        ? cn("bg-background", m.color)
                        : "text-muted-foreground/50 hover:text-foreground hover:bg-muted/10"
                    )}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {t}
                  </button>
                );
              })}
            </div>

            {/* Form */}
            <div className="px-5 py-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className={cn("text-[8px] font-mono px-1.5 py-0.5 rounded border", EVENT_META[activeType].chipColor)}>
                  {EVENT_META[activeType].abbr}
                </span>
                <span className="text-[10px] text-muted-foreground/60 font-mono">{EVENT_META[activeType].label}</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {EVENT_META[activeType].fields.map(f => (
                  <div key={f.key} className={f.multiline ? "sm:col-span-2" : ""}>
                    <Label className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider">{f.label}</Label>
                    {f.multiline ? (
                      <Textarea
                        className="mt-1 text-xs font-mono text-[10px] resize-none"
                        rows={2}
                        placeholder={f.placeholder}
                        value={formFields[f.key] || ""}
                        onChange={e => setField(f.key, e.target.value)}
                      />
                    ) : (
                      <Input
                        className="mt-1 text-xs font-mono h-8"
                        placeholder={f.placeholder}
                        value={formFields[f.key] || ""}
                        onChange={e => setField(f.key, e.target.value)}
                      />
                    )}
                  </div>
                ))}
              </div>
              <Button
                size="sm"
                className="w-full text-xs font-mono gap-2"
                disabled={submitting || !EVENT_META[activeType].fields.some(f => (formFields[f.key] || "").trim())}
                onClick={handleAddEvent}
              >
                <Zap className="w-3 h-3" />
                {submitting ? "Computing spine head…" : `Commit ${activeType} Event to Spine`}
              </Button>
            </div>
          </div>

          {/* Event log */}
          {session.events.length > 0 && (
            <div className="space-y-2">
              <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 px-1">
                Spine Event Log — {session.events.length} events · ordered by spine_seq
              </p>
              <div className="space-y-1.5">
                {[...session.events].reverse().map((ev) => {
                  const m = EVENT_META[ev.eventType];
                  const Icon = m.icon;
                  const expanded = expandedSeq === ev.spineSeq;
                  return (
                    <div key={ev.spineSeq} className="border border-border rounded-lg overflow-hidden">
                      <button
                        onClick={() => setExpandedSeq(expanded ? null : ev.spineSeq)}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-muted/5 transition-colors"
                      >
                        <span className="font-mono text-[9px] text-muted-foreground/40 w-7 text-right shrink-0">
                          #{ev.spineSeq}
                        </span>
                        <span className={cn("text-[8px] font-mono px-1.5 py-0.5 rounded border shrink-0", m.chipColor)}>
                          {ev.eventType}
                        </span>
                        <Icon className={cn("w-3 h-3 shrink-0", m.color.split(" ")[0])} />
                        <span className="text-[10px] font-mono text-foreground/80 truncate">{ev.label}</span>
                        <span className="ml-auto font-mono text-[9px] text-muted-foreground/40 shrink-0">
                          {new Date(ev.issuedAt).toLocaleTimeString()}
                        </span>
                        {expanded
                          ? <ChevronDown className="w-3 h-3 text-muted-foreground/30 shrink-0" />
                          : <ChevronRight className="w-3 h-3 text-muted-foreground/30 shrink-0" />}
                      </button>
                      {expanded && (
                        <div className="border-t border-border bg-muted/5 px-4 py-3 space-y-2 font-mono text-[9px]">
                          <p className="text-muted-foreground/60">{ev.detail}</p>
                          <div className="grid grid-cols-1 gap-1 mt-2">
                            {[
                              ["prev_spine_head", ev.prevSpineHead],
                              ["payload_hash",    ev.payloadHash],
                              ["spine_head",      ev.spineHead],
                              ["issued_at",       ev.issuedAt],
                            ].map(([k, v]) => (
                              <div key={k} className="flex gap-2">
                                <span className="text-muted-foreground/40 w-28 shrink-0">{k}:</span>
                                <span className="text-foreground/70 break-all">{v}</span>
                              </div>
                            ))}
                          </div>
                          <div className="border border-emerald-500/20 bg-emerald-500/5 rounded px-3 py-2 mt-2 flex items-start gap-2">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
                            <p className="text-emerald-300/70 leading-relaxed">
                              spine_head = SHA-256( {ev.eventType} ∥ prev_head ∥ type_head ∥ payload_hash ∥ {ev.spineSeq} ∥ issued_at ).
                              Changing any field changes this hash — all subsequent spine heads break.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Genesis */}
              <div className="border border-border/40 rounded-lg px-4 py-2.5 flex items-center gap-3 bg-muted/3">
                <span className="font-mono text-[9px] text-muted-foreground/30 w-7 text-right shrink-0">#0</span>
                <Hash className="w-3 h-3 text-muted-foreground/30 shrink-0" />
                <span className="text-[9px] font-mono text-muted-foreground/40">GENESIS</span>
                <span className="ml-auto font-mono text-[9px] text-muted-foreground/30 break-all hidden sm:block">{shortHash(session.genesisHead)}</span>
              </div>
            </div>
          )}

          {session.events.length === 0 && (
            <div className="border border-dashed border-border rounded-xl p-8 text-center space-y-2">
              <GitMerge className="w-6 h-6 text-muted-foreground/20 mx-auto" />
              <p className="text-[10px] text-muted-foreground/40 font-mono">
                Spine initialised. Add your first event above to start building the cross-module evidence chain.
              </p>
            </div>
          )}
        </>
      )}

      {/* ── Concept summary ────────────────────────────────────────────────── */}
      <div className="border border-border/50 rounded-xl p-5 space-y-3 bg-muted/3">
        <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/40">How the Spine Works</p>
        <div className="grid sm:grid-cols-3 gap-3">
          {[
            {
              icon: GitMerge,
              title: "Cross-module binding",
              text: "CALC, PERMIT, BUDGET, FINDING, and SURVEY events all share the same monotonic spine_seq. The relative ordering between event types is cryptographically preserved.",
            },
            {
              icon: Lock,
              title: "Non-insertability",
              text: "Each spine_head is a SHA-256 of the prior head and the new event. Inserting an event retroactively requires recomputing every subsequent head — detectable on verification.",
            },
            {
              icon: CheckCircle2,
              title: "One hash, all modules",
              text: "The current spine_head is the single commitment over the entire project lifecycle. Export the bundle — an NRC inspector re-derives the head from raw events and compares.",
            },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Icon className="w-3.5 h-3.5 text-primary/60 shrink-0" />
                <p className="text-[10px] font-bold">{title}</p>
              </div>
              <p className="text-[9px] text-muted-foreground/60 leading-relaxed">{text}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Badge variant="outline" className="text-[8px] font-mono">GP-#322 · LES</Badge>
          <Badge variant="outline" className="text-[8px] font-mono">GP-#323 · CPR</Badge>
          <Badge variant="outline" className="text-[8px] font-mono">GP-#324 · WPR</Badge>
          <Badge variant="outline" className="text-[8px] font-mono">GP-#325 · PBC</Badge>
          <Badge variant="outline" className="text-[8px] font-mono">GP-#326 · CTR</Badge>
        </div>
      </div>

    </div>
  );
}
