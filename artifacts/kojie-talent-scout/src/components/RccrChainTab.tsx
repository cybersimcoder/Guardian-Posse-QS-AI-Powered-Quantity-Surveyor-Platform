/**
 * PCM-CI · FAM-AC: RCCR Chain Tab — Recruiting Candidate Chain Receipt panel.
 *
 * Seals a candidate pipeline event (outreach, interview, offer, hire/decline)
 * into a CRTA chain, creating a tamper-evident recruiting audit trail.
 *
 * EEOC / FTC: documented audit chain for automated decision processes.
 * GDPR Art. 22 / NY Local Law 144: AI-assisted recruiting audit trail.
 * CMMC: AU.2-3.3.1, AC.3-3.1.2, IA.3-3.5.3.
 */
import { useState, useCallback } from "react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Shield, CheckCircle2, Loader2, ChevronDown, ChevronUp, Users,
} from "lucide-react";

const API_BASE = getApiBase();

type EventType =
  | "outreach_sent" | "reply_received" | "interview_scheduled"
  | "interview_completed" | "offer_extended" | "hired" | "declined";

interface RccrReceiptResult {
  rccrSerial: number;
  rccrRoot: string;
  rccrTag: string | null;
  prevRccrTag: string;
  keyed: boolean;
  issuedAt: string;
}

interface Props {
  candidateId: string;
  sequenceId: string;
  scoutId: string;
  defaultEventType?: EventType;
  eventPayload?: unknown;
}

async function sha256hex(msg: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(msg));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

const EVENT_LABELS: Record<EventType, string> = {
  outreach_sent:        "Outreach Sent",
  reply_received:       "Reply Received",
  interview_scheduled:  "Interview Scheduled",
  interview_completed:  "Interview Completed",
  offer_extended:       "Offer Extended",
  hired:                "Hired",
  declined:             "Declined",
};

export function RccrChainTab({
  candidateId, sequenceId, scoutId,
  defaultEventType = "outreach_sent",
  eventPayload,
}: Props) {
  const [open, setOpen]         = useState(false);
  const [sealing, setSealing]   = useState(false);
  const [receipt, setReceipt]   = useState<RccrReceiptResult | null>(null);
  const [error, setError]       = useState<string | null>(null);
  const [eventType, setEventType] = useState<EventType>(defaultEventType);

  const sealEvent = useCallback(async () => {
    setSealing(true);
    setError(null);
    try {
      const payload   = eventPayload ?? { candidateId, eventType, ts: new Date().toISOString() };
      const eventHash = await sha256hex(JSON.stringify(payload));
      const eventTimestamp = new Date().toISOString();

      const res = await fetch(`${API_BASE}/api/recruiting-chain/rccr`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateId, sequenceId, scoutId, eventType, eventHash, eventTimestamp,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      const { receipt: r } = await res.json() as { receipt: RccrReceiptResult };
      setReceipt(r);
    } catch (e) {
      setError((e as Error).message ?? "seal failed");
    } finally {
      setSealing(false);
    }
  }, [candidateId, sequenceId, scoutId, eventType, eventPayload]);

  return (
    <div className="border border-indigo-500/30 bg-indigo-500/5 rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-indigo-500/8 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <Users className="w-4 h-4 text-indigo-400 shrink-0" />
        <span className="text-sm font-mono font-semibold text-indigo-300">
          PCM-CI · Recruiting Candidate Chain Receipt (RCCR)
        </span>
        <Badge variant="outline" className="ml-auto text-[9px] text-indigo-400 border-indigo-500/40">
          FAM-AC
        </Badge>
        {open
          ? <ChevronUp className="w-3 h-3 text-muted-foreground ml-1" />
          : <ChevronDown className="w-3 h-3 text-muted-foreground ml-1" />}
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4 border-t border-indigo-500/20">
          <div className="flex items-center gap-2 pt-3 flex-wrap">
            <Badge variant="outline" className="text-[9px] text-cyan-400 border-cyan-500/30">
              {candidateId}
            </Badge>
            <Badge variant="outline" className="text-[9px] text-muted-foreground border-border/30">
              seq: {sequenceId}
            </Badge>
            <Badge variant="outline" className="text-[9px] text-muted-foreground border-border/30">
              scout: {scoutId}
            </Badge>
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed">
            Seals each candidate pipeline event — outreach, interview, offer, hire/decline —
            into a HMAC-chained tamper-evident receipt. Any pipeline-stage forgery or
            event-content alteration is detected by rccrRoot divergence. Provides a
            machine-readable audit trail for EEOC, FTC, and NY Local Law 144 compliance.
          </p>

          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">Pipeline event to seal</label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(EVENT_LABELS) as EventType[]).map(et => (
                <button key={et}
                  onClick={() => setEventType(et)}
                  className={`text-[10px] font-mono px-2 py-1 rounded border transition-colors ${
                    eventType === et
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-muted/20 border-border/30 text-muted-foreground hover:border-indigo-500/40"
                  }`}>
                  {EVENT_LABELS[et]}
                </button>
              ))}
            </div>
          </div>

          <Button size="sm"
            className="bg-indigo-700 hover:bg-indigo-600 text-white text-xs"
            onClick={sealEvent} disabled={sealing}>
            {sealing
              ? <><Loader2 className="w-3 h-3 animate-spin mr-1.5" /> Sealing…</>
              : <><Shield className="w-3 h-3 mr-1.5" /> Seal {EVENT_LABELS[eventType]}</>}
          </Button>

          {error && <p className="text-xs text-red-400 font-mono">{error}</p>}

          {receipt && (
            <div className="bg-black/30 rounded border border-indigo-500/20 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 mb-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-xs font-semibold text-emerald-300">
                  RCCR #{receipt.rccrSerial} sealed — {EVENT_LABELS[eventType]}
                </span>
                <Badge variant="outline"
                  className={`ml-auto text-[9px] ${receipt.keyed ? "text-emerald-400 border-emerald-500/40" : "text-yellow-400 border-yellow-500/40"}`}>
                  {receipt.keyed ? "keyed" : "unkeyed"}
                </Badge>
              </div>
              {[
                { label: "rccrRoot",    value: receipt.rccrRoot },
                { label: "rccrTag",     value: receipt.rccrTag ?? "(unkeyed)" },
                { label: "prevRccrTag", value: receipt.prevRccrTag },
                { label: "issuedAt",   value: receipt.issuedAt },
              ].map(({ label, value }) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <span className="text-[9px] text-muted-foreground/60 uppercase tracking-wider">{label}</span>
                  <span className="text-[10px] font-mono text-indigo-300/90 break-all">{value}</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 pt-1">
            {["AU.2-3.3.1", "AC.3-3.1.2", "IA.3-3.5.3"].map(t => (
              <Badge key={t} variant="outline" className="text-[9px] text-cyan-400 border-cyan-500/30 bg-cyan-500/5">
                CMMC {t}
              </Badge>
            ))}
            {["EEOC audit", "FTC Act §5", "NY LL 144"].map(t => (
              <Badge key={t} variant="outline" className="text-[9px] text-amber-400 border-amber-500/30 bg-amber-500/5">
                {t}
              </Badge>
            ))}
          </div>

          {/* Nucleus bridge family downstream callout */}
          <div className="mt-3 border border-violet-500/20 bg-violet-500/5 rounded-md p-3 space-y-2">
            <p className="text-[9px] font-mono uppercase tracking-[0.2em] text-violet-400/80">
              Feeds Nucleus bridge families (GP patent-pending)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { code: "FAM-AG2", receipt: "AGGR-CR", cls: "border-violet-500/40 text-violet-300 bg-violet-500/8", tip: "AI Governance — every RCCR event is an AI inference decision record; AGGR-CR seals the outreach agent's decision chain" },
                { code: "FAM-FC",  receipt: "FCGR-CR", cls: "border-cyan-500/40 text-cyan-300 bg-cyan-500/8",   tip: "Full Chain Audit — RCCR pipeline audit trail is the primary input to FCGR-CR AU.2-3.3.1 evidence" },
                { code: "FAM-IM",  receipt: "IMGR-CR", cls: "border-orange-500/40 text-orange-300 bg-orange-500/8", tip: "Incident Mgmt — bias flag events from LL144 4/5ths-rule breach feed IMGR-CR as a compliance incident record" },
              ].map(f => (
                <Badge key={f.code} variant="outline"
                  className={`text-[9px] font-mono gap-1 ${f.cls}`}
                  title={`${f.tip} (root receipt: ${f.receipt})`}>
                  {f.code} → {f.receipt}
                </Badge>
              ))}
            </div>
            <a href="https://kojie.works/guardianposse-grid/governance-spine"
              className="text-[9px] font-mono text-violet-400/70 hover:text-violet-300 transition-colors">
              View Governance Spine (cross-artifact receipt chain) →
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
