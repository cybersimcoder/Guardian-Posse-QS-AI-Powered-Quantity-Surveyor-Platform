/**
 * NCRAlertPanel — Live Non-Conformance Report alerts
 *
 * Auto-created by the server whenever a measurement exceeds DCGL_W or DCGL_EMC.
 * Shows open NCRs with one-click acknowledge/resolve flow.
 *
 * Props:
 *  projectId — the KUMC project ID
 *  compact   — reduced height for embedding in tabs
 */

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, CheckCircle2, Clock, ChevronDown, ChevronUp,
  ShieldAlert, Loader2, X,
} from "lucide-react";

import { getApiBase, apiHeaders as buildApiHeaders } from "@/lib/api";
const API_BASE = getApiBase();

interface NcrEvent {
  id: number; projectId: number; surveyId: number; surveyUnitId: number; measurementId: number;
  breachType: string;           // "dcgl_w" | "dcgl_emc" | "both"
  measuredValue: number; limitValue: number; exceedanceFactor: number;
  unitName: string; surveyName: string;
  status: string;               // "open" | "acknowledged" | "resolved" | "waived"
  acknowledgedBy: string | null; acknowledgedAt: string | null;
  resolutionNotes: string | null; resolvedAt: string | null;
  createdAt: string;
}

function breachLabel(t: string) {
  return t === "both" ? "DCGL_W + DCGL_EMC" : t === "dcgl_emc" ? "DCGL_EMC" : "DCGL_W";
}
function statusChip(s: string) {
  const cls = s === "open" ? "bg-orange-400/15 text-orange-400 border-orange-400/30"
    : s === "acknowledged" ? "bg-yellow-400/15 text-yellow-400 border-yellow-400/30"
    : "bg-primary/15 text-primary border-primary/30";
  return <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase ${cls}`}>{s}</span>;
}

interface Props {
  projectId: number;
  compact?: boolean;
}

export default function NCRAlertPanel({ projectId, compact = false }: Props) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState<number | null>(null);
  const [ackBy, setAckBy] = useState("");
  const [resolutionNote, setResolutionNote] = useState("");

  const { data: ncrs = [], isLoading } = useQuery<NcrEvent[]>({
    queryKey: [`${API_BASE}/api/projects/${projectId}/ncr-events`],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/ncr-events`, { headers: buildApiHeaders() }).then(r => r.json()),
    staleTime: 15000,
    enabled: projectId > 0,
    refetchInterval: 30000,  // Poll every 30 s for new auto-triggered NCRs
  });

  const { mutate: updateStatus, isPending } = useMutation({
    mutationFn: ({ id, status, acknowledgedBy, resolutionNotes }: { id: number; status: string; acknowledgedBy?: string; resolutionNotes?: string }) =>
      fetch(`${API_BASE}/api/ncr-events/${id}`, {
        method: "PATCH",
        headers: { ...buildApiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ status, acknowledgedBy, resolutionNotes }),
      }).then(r => r.json()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [`${API_BASE}/api/projects/${projectId}/ncr-events`] });
      setExpanded(null);
      setAckBy("");
      setResolutionNote("");
    },
  });

  const openNcrs = ncrs.filter(n => n.status === "open");
  const ackNcrs  = ncrs.filter(n => n.status === "acknowledged");
  const doneNcrs = ncrs.filter(n => n.status === "resolved" || n.status === "waived");

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-3 text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span className="text-xs">Checking NCR log…</span>
      </div>
    );
  }

  if (!ncrs.length) {
    return (
      <div className={`flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/20 ${compact ? "text-xs" : "text-sm"}`}>
        <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
        <span className="text-primary font-medium">No active NCRs — all readings within DCGL limits.</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Summary bar */}
      <div className="flex items-center gap-3 flex-wrap">
        {openNcrs.length > 0 && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-400/10 border border-orange-400/30">
            <ShieldAlert className="w-3.5 h-3.5 text-orange-400" />
            <span className="text-xs font-mono font-bold text-orange-400">{openNcrs.length} Open NCR{openNcrs.length > 1 ? "s" : ""}</span>
          </div>
        )}
        {ackNcrs.length > 0 && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-yellow-400/10 border border-yellow-400/30">
            <Clock className="w-3.5 h-3.5 text-yellow-400" />
            <span className="text-xs font-mono font-bold text-yellow-400">{ackNcrs.length} Acknowledged</span>
          </div>
        )}
        {doneNcrs.length > 0 && (
          <span className="text-[10px] font-mono text-muted-foreground/60">{doneNcrs.length} resolved</span>
        )}
      </div>

      {/* Open + acknowledged NCRs */}
      {[...openNcrs, ...ackNcrs].map(ncr => {
        const isOpen = expanded === ncr.id;
        const breach = breachLabel(ncr.breachType);
        return (
          <div key={ncr.id}
            className={`rounded-xl border overflow-hidden transition-colors ${ncr.status === "open" ? "border-orange-400/30 bg-orange-400/5" : "border-yellow-400/20 bg-yellow-400/5"}`}>
            <button
              className="w-full flex items-start gap-3 p-3 text-left"
              onClick={() => setExpanded(isOpen ? null : ncr.id)}>
              <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${ncr.status === "open" ? "text-orange-400" : "text-yellow-400"}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-foreground">{ncr.unitName}</span>
                  {statusChip(ncr.status)}
                  <span className={`text-[10px] font-mono ${ncr.status === "open" ? "text-orange-400" : "text-yellow-400"}`}>{breach}</span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {ncr.measuredValue.toFixed(1)} / {ncr.limitValue.toFixed(1)} — ×{ncr.exceedanceFactor.toFixed(2)} limit · {ncr.surveyName}
                </p>
              </div>
              {isOpen ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
            </button>

            {isOpen && (
              <div className="border-t border-border/30 p-3 space-y-3">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-muted-foreground text-[10px] font-mono uppercase">Measured</p>
                    <p className="font-mono font-bold text-orange-400">{ncr.measuredValue.toFixed(2)} dpm/100cm²</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-[10px] font-mono uppercase">DCGL Limit</p>
                    <p className="font-mono font-bold">{ncr.limitValue.toFixed(2)} dpm/100cm²</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-[10px] font-mono uppercase">Exceedance</p>
                    <p className="font-mono font-bold text-orange-400">×{ncr.exceedanceFactor.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-[10px] font-mono uppercase">Auto-triggered</p>
                    <p className="font-mono">{new Date(ncr.createdAt).toLocaleString()}</p>
                  </div>
                </div>

                {ncr.status === "open" && (
                  <div className="space-y-2">
                    <input value={ackBy} onChange={e => setAckBy(e.target.value)}
                      placeholder="Acknowledged by (name)…"
                      className="w-full bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none" />
                    <div className="flex gap-2">
                      <button disabled={!ackBy || isPending}
                        onClick={() => updateStatus({ id: ncr.id, status: "acknowledged", acknowledgedBy: ackBy })}
                        className="flex-1 py-1.5 rounded-lg bg-yellow-400/15 text-yellow-400 border border-yellow-400/30 text-[11px] font-bold hover:bg-yellow-400/25 disabled:opacity-40 transition-colors">
                        {isPending ? "Saving…" : "Acknowledge"}
                      </button>
                      <button disabled={!ackBy || isPending}
                        onClick={() => updateStatus({ id: ncr.id, status: "waived", acknowledgedBy: ackBy, resolutionNotes: resolutionNote || "Waived by RP" })}
                        className="px-3 py-1.5 rounded-lg bg-muted/20 text-muted-foreground border border-border text-[11px] font-bold hover:bg-muted/30 disabled:opacity-40 transition-colors">
                        Waive
                      </button>
                    </div>
                  </div>
                )}

                {ncr.status === "acknowledged" && (
                  <div className="space-y-2">
                    <p className="text-[10px] text-muted-foreground">Acknowledged by: <span className="text-foreground">{ncr.acknowledgedBy}</span></p>
                    <textarea value={resolutionNote} onChange={e => setResolutionNote(e.target.value)}
                      placeholder="Resolution / remediation notes…" rows={2}
                      className="w-full bg-background border border-border rounded-lg px-3 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none resize-none" />
                    <button disabled={!resolutionNote || isPending}
                      onClick={() => updateStatus({ id: ncr.id, status: "resolved", resolutionNotes: resolutionNote })}
                      className="w-full py-1.5 rounded-lg bg-primary/15 text-primary border border-primary/30 text-[11px] font-bold hover:bg-primary/25 disabled:opacity-40 transition-colors">
                      {isPending ? "Saving…" : "Mark Resolved"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Resolved NCRs (collapsed) */}
      {doneNcrs.length > 0 && (
        <details className="text-[10px] text-muted-foreground/50">
          <summary className="cursor-pointer hover:text-muted-foreground transition-colors">{doneNcrs.length} resolved NCR{doneNcrs.length > 1 ? "s" : ""}</summary>
          <div className="mt-2 space-y-1">
            {doneNcrs.map(ncr => (
              <div key={ncr.id} className="flex items-center gap-2 p-2 rounded-lg bg-primary/5">
                <CheckCircle2 className="w-3 h-3 text-primary/50" />
                <span className="flex-1 truncate">{ncr.unitName} — {breachLabel(ncr.breachType)}</span>
                <span className="font-mono">{ncr.status}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
