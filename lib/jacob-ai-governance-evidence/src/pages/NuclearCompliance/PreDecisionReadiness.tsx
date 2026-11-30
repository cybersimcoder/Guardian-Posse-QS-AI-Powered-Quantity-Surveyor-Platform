type Framework = { id: number; frameworkName: string; version: string; retiredAt?: string | null };
type Report = {
  selectedFrameworkIds: number[]; evidenceReadiness: string; reasons: string[];
  counts: { catalogRequirements: number; evidenceAccepted: number; notApplicable: number; blocked: number };
  snapshotSha256: string; checkedAt: string;
};

export function PreDecisionReadiness({ frameworks, selected, onSelect, report, error }: {
  frameworks: Framework[]; selected: number[]; onSelect: (ids: number[]) => void;
  report?: Report; error?: string;
}) {
  const current = report?.selectedFrameworkIds.join(',') === [...selected].sort((a, b) => a - b).join(',');
  const download = () => {
    if (!current || !report) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'regulatory-evidence-preflight-unsigned.json'; anchor.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section aria-label="Pre-decision evidence prerequisites" className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
      <h3 className="font-semibold">Pre-decision evidence prerequisites</h3>
      <p className="text-xs text-muted-foreground">
        Select the exact NRC and/or CMMC framework versions for this review (up to eight).
        All catalog requirements count, including those not yet mapped. Selection is a review scope, not an applicability approval.
      </p>
      <div className="max-h-32 overflow-y-auto space-y-2">
        {frameworks.filter(f => !f.retiredAt || selected.includes(f.id)).map(f => (
          <label key={f.id} className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={selected.includes(f.id)}
              disabled={!selected.includes(f.id) && selected.length >= 8}
              onChange={e => onSelect(e.target.checked ? [...selected, f.id].sort((a, b) => a - b) : selected.filter(id => id !== f.id))} />
            <span>{f.frameworkName} — {f.version}{f.retiredAt ? ' (retired)' : ''}</span>
          </label>
        ))}
        {!frameworks.length && <p className="text-xs">No framework catalog is available to select.</p>}
      </div>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : current && report ? (
        <div className="space-y-2 text-xs">
          <p className="font-semibold">{report.evidenceReadiness === 'READY_FOR_INDEPENDENT_DECISION_REVIEW'
            ? 'Evidence prerequisites complete — independent decision review still required'
            : 'Evidence prerequisites blocked'}</p>
          <p>{report.counts.catalogRequirements} catalog requirements; {report.counts.evidenceAccepted} evidence accepted;
            {' '}{report.counts.notApplicable} explicitly not applicable; {report.counts.blocked} unresolved.</p>
          <ul className="list-disc pl-4">{report.reasons.map(reason => <li key={reason}>{reason.replaceAll('_', ' ').toLowerCase()}</li>)}</ul>
          <p className="font-mono break-all">Snapshot checksum (unsigned): {report.snapshotSha256}</p>
          <button type="button" className="underline" onClick={download}>Download unsigned preflight JSON</button>
        </div>
      ) : <p className="text-xs">Current preflight unavailable — do not infer readiness from an older response.</p>}
      <p className="text-xs font-semibold">
        This report does not authorize a decision. Engineering mathematics, current action authority and offline execution
        are not qualified here. Catalog custody records are not a fresh byte-level verification.
      </p>
      <p className="text-xs text-muted-foreground">
        Zo Computer source admission is not established by this report. SpiderClaw/Zo evidence must use separately admitted
        collection paths and independent human review; the producer cannot approve its own evidence. No certification claim.
      </p>
    </section>
  );
}
