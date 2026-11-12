import { useState } from "react";
import type { LandingTelemetry, LandingTelemetryEvent } from "@workspace/api-client-react";
import {
  downloadPublicFile, offlineSnapshotVerifier, prepareSnapshotExport, snapshotExportFilename,
} from "@/lib/cybersecurity-snapshot-export";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export type SelectedCybersecurityEvent = {
  event: LandingTelemetryEvent;
  snapshot: LandingTelemetry;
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
  const response = selected?.event.response;
  const expired = !!response?.validUntil && Date.parse(response.validUntil) <= Date.now();
  const state = expired && response && !["rejected", "revoked"].includes(response.state) ? "stale" : response?.state;
  const labels = {
    unverified: "Mitigation unverified",
    action_approved: "Action approved; mitigation unverified",
    evidence_pending_review: "Evidence awaits independent review",
    verified_mitigated: "Independently reviewed mitigation evidence",
    verified_not_mitigated: "Independently reviewed: not mitigated",
    rejected: "Evidence rejected; mitigation unverified",
    revoked: "Evidence revoked; mitigation unverified",
    stale: "Evidence stale; current mitigation unverified",
  };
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
            <p className="mt-1 text-sm font-semibold">{state ? labels[state] : "No mitigation evidence recorded"}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {response ? "Review state in the selected snapshot, not a current incident-closure determination. Evidence references record independent human attestation, not public verification of private evidence bytes."
                : "This public event contains no linked remediation record, mitigation timestamp, or independent closure verification."}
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
            <div><dt className="text-xs text-slate-400">Mitigation time</dt><dd className="mt-1">{state === "verified_mitigated" ? response?.mitigationAt : response ? "Not verified" : "Not recorded"}</dd></div>
            {response && <>
              <div><dt className="text-xs text-slate-400">Approved response action</dt><dd className="mt-1">{response.action.replaceAll("_", " ")} · {response.approvedAt ?? "Approval not recorded"}</dd></div>
              <div><dt className="text-xs text-slate-400">Actual action time</dt><dd className="mt-1">{response.actionAt ?? "Not recorded"}</dd></div>
              <div><dt className="text-xs text-slate-400">Verification evidence reference</dt><dd className="mt-1 break-all">{response.evidenceId ?? "Not recorded"}</dd></div>
              <div><dt className="text-xs text-slate-400">Independent review time</dt><dd className="mt-1">{response.reviewedAt ?? "Not recorded"}</dd></div>
              <div><dt className="text-xs text-slate-400">Evidence valid until</dt><dd className="mt-1">{response.validUntil ?? "Not recorded"}</dd></div>
              <div><dt className="text-xs text-slate-400">Response evidence assurance</dt><dd className="mt-1">{response.assurance}</dd></div>
            </>}
            <div>
              <dt className="text-xs text-slate-400">Policy</dt>
              <dd className="mt-1">{selected.event.policy}</dd>
              <dd className="mt-1 text-xs text-slate-400">Response-observation policy, not the endpoint's enforcing rule. An HTTP status alone does not identify the authorization or protection rule that produced it.</dd>
            </div>
            <div><dt className="text-xs text-slate-400">Recorded evidence</dt><dd className="mt-1 break-words">{selected.event.receipt}</dd></div>
            <div><dt className="text-xs text-slate-400">Assurance boundary</dt><dd className="mt-1 text-slate-300">{selected.event.assurance}</dd></div>
            <div><dt className="text-xs text-slate-400">Source environment</dt><dd className="mt-1">{selected.snapshot.environment}</dd></div>
          </dl>
          <SnapshotExportActions key={`${selected.event.id}:${selected.snapshot.projection.digest}`} selected={selected} />
          <details className="border-t border-slate-700 pt-3 text-xs">
            <summary className="cursor-pointer py-1 text-cyan-200">Observation and snapshot provenance</summary>
            <dl className="mt-3 space-y-3">
              <div><dt className="text-slate-400">Observation ID</dt><dd className="mt-1 break-all font-mono">{selected.event.id}</dd></div>
              <div><dt className="text-slate-400">Selected snapshot generated at</dt><dd className="mt-1 break-all font-mono">{selected.snapshot.generatedAt}</dd></div>
              <div><dt className="text-slate-400">Unsigned snapshot checksum</dt><dd className="mt-1 break-all font-mono">{selected.snapshot.projection.digest}</dd></div>
            </dl>
            <p className="mt-3 text-slate-400">A checksum is not a signed incident receipt or verification of mitigation.</p>
          </details>
          <p className="text-xs leading-relaxed text-slate-400">
            Details remain fixed to the selected snapshot as the feed refreshes. Public metadata excludes customer payloads, network addresses and private ledger contents.
          </p>
          <a className="text-xs text-cyan-200 underline" href={`${import.meta.env.BASE_URL}cybersecurity-responses?observationId=${encodeURIComponent(selected.event.id)}`}>
            Manage response evidence in the private workspace
          </a>
        </DialogContent>
      )}
    </Dialog>
  );
}

function SnapshotExportActions({ selected }: { selected: SelectedCybersecurityEvent }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  async function exportSnapshot() {
    setBusy(true); setError(""); setResult("");
    try {
      const file = await prepareSnapshotExport(selected.snapshot, selected.event.id);
      downloadPublicFile(file.json, file.filename, "application/json");
      setResult("Checksum checked; snapshot download requested. Confirm it in your browser downloads.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Snapshot export unavailable");
    } finally { setBusy(false); }
  }
  function exportVerifier() {
    setError("");
    try {
      downloadPublicFile(offlineSnapshotVerifier, "verify-cybersecurity-snapshot.mjs", "text/javascript");
      setResult("Offline verifier download requested.");
    } catch { setError("Offline verifier download unavailable"); }
  }
  return (
    <div className="space-y-3 rounded-lg border border-cyan-400/25 p-3 text-xs">
      <h3 className="font-semibold text-cyan-200">Keep and verify this observation</h3>
      <p className="leading-relaxed text-slate-300">
        Export the complete selected public snapshot and observation ID. Downloads use the fixed snapshot above, not a later refresh.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void exportSnapshot()}
          className="rounded-md border border-cyan-300/40 px-3 py-2 font-semibold text-cyan-100 hover:bg-cyan-300/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:opacity-50">
          {busy ? "Checking snapshot…" : "Download snapshot JSON"}
        </button>
        <button type="button" onClick={exportVerifier}
          className="rounded-md border border-slate-500 px-3 py-2 text-slate-200 hover:bg-slate-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300">
          Download offline verifier
        </button>
      </div>
      {result && <p role="status" className="text-cyan-200">{result}</p>}
      {error && <p role="alert" className="text-red-200">Export blocked: {error}</p>}
      <p className="text-slate-300">With Node.js 20 or newer, place both files together and run:</p>
      <code className="block break-all rounded bg-black/25 p-2 text-slate-200">
        node verify-cybersecurity-snapshot.mjs {snapshotExportFilename(selected.event.id)}
      </code>
      <p className="leading-relaxed text-slate-400">
        Verification runs offline and checks the checksum and event membership only. It does not authenticate the publisher, prove mitigation or establish current security status. Historical snapshots can still verify after the live window expires.
      </p>
    </div>
  );
}
