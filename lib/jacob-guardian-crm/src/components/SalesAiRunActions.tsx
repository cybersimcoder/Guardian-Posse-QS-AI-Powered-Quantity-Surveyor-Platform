import { useEffect, useRef, useState } from "react";
import { getCrmSalesAiHandoff, type CrmSalesAiRun } from "@workspace/api-client-react";

const RESOLUTION_DELAY_MS = 2 * 60_000;

export function SalesAiRecovery({ run, now, busy, onResolve }: {
  run: CrmSalesAiRun; now: number; busy: boolean; onResolve: () => void;
}) {
  const [acknowledged, setAcknowledged] = useState(false);
  const started = run.approvedAt ? Date.parse(run.approvedAt) : NaN;
  const eligible = Number.isFinite(started) && now - started >= RESOLUTION_DELAY_MS && run.checksumValid;
  return <div className="space-y-2 text-xs">
    <p data-testid="status-ai-running" className="text-primary">Generation is unresolved. History is re-read every few seconds; it is never re-run from here.</p>
    <p className="text-muted-foreground">After two minutes, you may close this tracking state as interrupted. This cannot recover a missing provider response, cancel remote processing, or prove whether credits were charged. A late result can still be retained.</p>
    <label className="flex items-start gap-2">
      <input type="checkbox" checked={acknowledged} disabled={busy || !eligible}
        onChange={e => setAcknowledged(e.target.checked)} data-testid="checkbox-ai-acknowledge-interruption" />
      <span>I acknowledge the provider outcome and charges are unknown. Close this attempt without generating again.</span>
    </label>
    <button type="button" disabled={busy || !eligible || !acknowledged} onClick={onResolve}
      data-testid="button-ai-resolve" className="border border-border px-3 py-1.5 font-mono text-[11px] uppercase disabled:opacity-40">
      Close interrupted attempt · no retry
    </button>
    {!eligible && <p className="text-muted-foreground">Closure is unavailable until the attempt is two minutes old and its retained checksums match.</p>}
  </div>;
}

/** Mounted with an account/run key: responses after unmount cannot trigger downloads. */
export function SalesAiHandoff({ run, disabled }: { run: CrmSalesAiRun; disabled: boolean }) {
  const alive = useRef(true);
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const eligible = run.status === "completed" && !!run.reviewedAt && !!run.reviewedBy && run.checksumValid;
  async function download() {
    if (disabled || !eligible || inFlight.current) return;
    inFlight.current = true; setPending(true); setMessage("");
    try {
      const packet = await getCrmSalesAiHandoff(run.id);
      if (!alive.current) return;
      const payload = JSON.parse(packet.payloadJson);
      const saved = payload.run;
      if (!/^[a-f0-9]{64}$/.test(packet.sha256) || payload.schema !== "crm-sales-ai-handoff/v1" ||
          saved?.id !== run.id || saved.contactId !== run.contactId || saved.dealId !== run.dealId ||
          saved.requestJson !== run.requestJson || saved.outputJson !== run.outputJson ||
          saved.inputHash !== run.inputHash || saved.outputHash !== run.outputHash ||
          saved.reviewedAt !== run.reviewedAt || saved.reviewedBy !== run.reviewedBy)
        throw new Error("Handoff no longer matches the displayed reviewed record.");
      const url = URL.createObjectURL(new Blob([JSON.stringify(packet, null, 2)], { type: "application/json" }));
      try {
        const link = document.createElement("a");
        link.href = url; link.download = `crm-sales-ai-run-${run.id}-reviewed-handoff.json`;
        document.body.appendChild(link); link.click(); link.remove();
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
      setMessage("Handoff download prepared. No email was sent.");
    } catch {
      if (alive.current) setMessage("Handoff was not prepared. Refresh history and retry the download; no AI generation was requested.");
    } finally {
      inFlight.current = false;
      if (alive.current) setPending(false);
    }
  }
  return <div className="space-y-2 border-t border-border/50 pt-3 text-xs">
    <p className="text-muted-foreground">Handoff contains the exact approved source/request, retained draft, model and review record, plus SHA-256 checksums—not signatures. It contains CRM data; review the recipient before sharing.</p>
    <button type="button" disabled={disabled || !eligible || pending} onClick={() => void download()}
      data-testid="button-ai-handoff" className="border border-primary/50 px-3 py-1.5 font-mono text-[11px] uppercase disabled:opacity-40">
      {pending ? "Preparing handoff" : "Download reviewed handoff"}
    </button>
    {message && <p role="status" data-testid="status-ai-handoff">{message}</p>}
  </div>;
}
