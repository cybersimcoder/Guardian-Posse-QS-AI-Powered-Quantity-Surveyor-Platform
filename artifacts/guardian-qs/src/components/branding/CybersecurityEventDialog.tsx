import type { LandingTelemetryEvent } from "@workspace/api-client-react";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export type SelectedCybersecurityEvent = {
  event: LandingTelemetryEvent;
  environment: string;
  generatedAt: string;
  digest: string;
};

function recordedResponse(decision: string): string {
  if (/^HTTP (401|403|429)$/.test(decision))
    return "The API boundary rejected this request. This records a request-level response, not confirmation that a security incident was mitigated.";
  if (/^HTTP 5\d{2}$/.test(decision))
    return "The API returned a server error. No corrective action or recovery is established by this observation.";
  if (/^HTTP \d{3}$/.test(decision))
    return "The API returned the recorded HTTP status. A response alone does not establish an attack, remediation, or incident closure.";
  return "Only the decision supplied by the telemetry feed is recorded. No additional response or remediation is inferred.";
}

export function CybersecurityEventDialog({
  selected, onClose, feedCurrent, onReturnFocus,
}: {
  selected: SelectedCybersecurityEvent | null;
  onClose: () => void;
  feedCurrent: boolean;
  onReturnFocus: () => void;
}) {
  return (
    <Dialog open={selected !== null} onOpenChange={open => { if (!open) onClose(); }}>
      {selected && (
        <DialogContent
          onCloseAutoFocus={event => { event.preventDefault(); onReturnFocus(); }}
          className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl border-cyan-400/30 bg-[#06121f] text-slate-100">
          <DialogHeader className="pr-6 text-left">
            <DialogTitle>Cybersecurity observation</DialogTitle>
            <DialogDescription className="text-slate-300">
              Recorded response and evidence scope—not an incident-resolution certificate.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-amber-400/30 bg-amber-400/5 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-200">Mitigation status</p>
            <p className="mt-1 text-sm font-semibold">No mitigation evidence recorded</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              This public event contains no linked remediation record, mitigation timestamp, or independent closure verification.
            </p>
          </div>
          {!feedCurrent && (
            <p role="status" className="text-xs text-amber-200">
              The feed is aging or unavailable. These are retained details, not a current security status.
            </p>
          )}
          <dl className="grid gap-3 text-sm">
            <div><dt className="text-xs text-slate-400">What was observed</dt><dd className="mt-1 font-semibold">{selected.event.label}</dd></div>
            <div>
              <dt className="text-xs text-slate-400">Recorded response</dt>
              <dd className="mt-1">
                <span className="font-mono text-cyan-200">{selected.event.decision}</span>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{recordedResponse(selected.event.decision)}</p>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Response observed at</dt>
              <dd className="mt-1 break-all font-mono text-xs"><time dateTime={selected.event.occurredAt}>{selected.event.occurredAt}</time></dd>
              <dd className="mt-1 text-xs text-slate-400">Observation timestamp, not a separate mitigation time.</dd>
            </div>
            <div><dt className="text-xs text-slate-400">Mitigation time</dt><dd className="mt-1">Not recorded</dd></div>
            <div><dt className="text-xs text-slate-400">Policy</dt><dd className="mt-1">{selected.event.policy}</dd></div>
            <div><dt className="text-xs text-slate-400">Recorded evidence</dt><dd className="mt-1 break-words">{selected.event.receipt}</dd></div>
            <div><dt className="text-xs text-slate-400">Assurance boundary</dt><dd className="mt-1 text-slate-300">{selected.event.assurance}</dd></div>
            <div><dt className="text-xs text-slate-400">Source environment</dt><dd className="mt-1">{selected.environment}</dd></div>
          </dl>
          <details className="border-t border-slate-700 pt-3 text-xs">
            <summary className="cursor-pointer py-1 text-cyan-200">Observation and snapshot provenance</summary>
            <dl className="mt-3 space-y-3">
              <div><dt className="text-slate-400">Observation ID</dt><dd className="mt-1 break-all font-mono">{selected.event.id}</dd></div>
              <div><dt className="text-slate-400">Selected snapshot generated at</dt><dd className="mt-1 break-all font-mono">{selected.generatedAt}</dd></div>
              <div><dt className="text-slate-400">Unsigned snapshot checksum</dt><dd className="mt-1 break-all font-mono">{selected.digest}</dd></div>
            </dl>
            <p className="mt-3 text-slate-400">A checksum is not a signed incident receipt or verification of mitigation.</p>
          </details>
          <p className="text-xs leading-relaxed text-slate-400">
            Details remain fixed to the selected snapshot as the feed refreshes. Public metadata excludes customer payloads, network addresses and private ledger contents.
          </p>
        </DialogContent>
      )}
    </Dialog>
  );
}
