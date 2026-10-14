import { useCatalogRuntimeEvidence } from "@/hooks/use-catalog-runtime-evidence";

const Row = ({ id, label, value, note }: { id: string; label: string; value: string; note: string }) => (
  <div className="rounded-md border border-border/60 p-3" data-testid={`evidence-${id}`}>
    <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-muted-foreground">{label}</div>
    <div className="mt-1 font-semibold text-foreground">{value}</div>
    <div className="mt-1 text-muted-foreground leading-relaxed">{note}</div>
  </div>
);

const ago = (iso: string | null) => {
  if (!iso) return "none recorded";
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  const age = s < 90 ? `${s}s` : s < 5400 ? `${Math.round(s / 60)}m` : s < 172800 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`;
  return `${iso} (${age} ago)`;
};

const MESSAGES: Record<string, string> = {
  anonymous: "Sign in as an installation administrator to read live acceptance evidence. No request is made while signed out.",
  loading: "Reading live evidence...",
  forbidden: "Installation administrator access is required. Evidence is not shown.",
  stale: "The last snapshot has expired or is not current. It is not displayed as current evidence.",
  unavailable: "Live evidence is unavailable. Previous results are discarded, not treated as current.",
  invalid: "The response did not match the expected contract or this account. It is not displayed.",
};

export default function LiveRuntimeEvidence({ productId }: { productId?: string }) {
  const { status, data, refresh } = useCatalogRuntimeEvidence();
  return (
    <section aria-label="Live acceptance evidence" data-testid="live-runtime-evidence" data-product={productId}
      className="rounded-lg border border-border bg-background p-4 text-xs space-y-3">
      <h3 className="font-semibold text-foreground">Live acceptance evidence</h3>
      {status !== "ready" || !data ? (
        <p role="status" data-testid={`evidence-state-${status}`} className="text-muted-foreground leading-relaxed">
          {MESSAGES[status]}
          {(status === "unavailable" || status === "stale" || status === "invalid") && (
            <button type="button" onClick={refresh} data-testid="button-evidence-retry" className="ml-2 underline">Retry</button>
          )}
        </p>
      ) : (
        <div className="space-y-2" data-testid="evidence-ready">
          <Row id="baseline" label="Software NC2 baseline" value="Software baseline only"
            note="The software NC2 baseline is separate from installed targets, codebook state and any deployment." />
          <Row id="codebook" label="Codebook current state"
            value={`${data.authorityAvailable ? "Authority available" : "Authority unavailable"} · mode ${data.codebookMode} · acceptance ${data.acceptanceState}`}
            note={data.acceptanceState === "revoked"
              ? "Acceptance is revoked; this codebook is not in production status."
              : "An eligible review is not production approval, custody or promotion."} />
          <Row id="installation" label="Installation receipt history" value={`${data.installedRuntimeState.replace(/_/g, " ")} · ${ago(data.installedObservedAt)}`}
            note="A historical installation record is not current hardware state." />
          <Row id="transport" label="Relay transport" value={`${data.transportConnected ? "Connected" : "Not connected"} · last check-in ${ago(data.lastSuccessfulCheckin)}`}
            note="Connection does not establish acceptance." />
          <Row id="verigate" label="VeriGate acknowledgements"
            value={`${data.verigateEvidenceState.replace(/_/g, " ")} · ${data.receiptBoundAcknowledgements ?? "count unavailable"} receipt-bound`}
            note="Historical acknowledgements are not live delivery or custody." />
          {data.sourceGaps.length > 0 && (
            <div data-testid="evidence-source-gaps" className="rounded-md border border-border/60 p-3">
              <div className="font-semibold text-foreground">Partial evidence: source gaps</div>
              <ul className="mt-1 list-disc pl-4 text-muted-foreground">{data.sourceGaps.map(g => <li key={g}>{g}</li>)}</ul>
            </div>
          )}
          <p className="text-muted-foreground" data-testid="evidence-not-accepted">
            Production accepted: no. Observed {data.observedAt}; shown only until it expires. Read-only; no hardware qualification is run.
          </p>
        </div>
      )}
    </section>
  );
}
