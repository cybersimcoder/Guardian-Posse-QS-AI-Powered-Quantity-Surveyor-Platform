import { useState } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";

interface AnchorResult {
  status: string;
  reason?: string;
  current?: { count: number };
  freshness?: {
    status: string;
    checkedAt: string;
    anchoredAt: string | null;
    satisfiesPolicy: boolean;
    reason: string;
  };
}

/** Read-only, administrator-gated observation check; never creates an anchor. */
export function PqcEvidenceFreshness() {
  const [hours, setHours] = useState("24");
  const [result, setResult] = useState<AnchorResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const validHours = Number.isInteger(Number(hours)) && Number(hours) > 0 && Number(hours) <= 8760;

  async function check() {
    if (busy || !validHours) return;
    setBusy(true);
    setResult(null);
    setError(null);
    try {
      const response = await fetch(
        `${getApiBase()}/api/pqc-compliance-bundle/chain/anchor?maxAnchorAgeSeconds=${Number(hours) * 3600}`,
        { headers: apiHeaders() },
      );
      if (!response.ok) throw new Error(response.status === 403
        ? "Administrator access is required to read PQCB evidence."
        : "Evidence check unavailable. No freshness conclusion was established.");
      const data = await response.json();
      if (!data || typeof data.status !== "string") throw new Error("Invalid evidence response; freshness is not verified.");
      if (data.freshness && (
        typeof data.freshness.status !== "string"
        || typeof data.freshness.checkedAt !== "string"
        || typeof data.freshness.reason !== "string"
        || (data.freshness.anchoredAt !== null && typeof data.freshness.anchoredAt !== "string")
      )) throw new Error("Invalid freshness assessment; no current-evidence conclusion was established.");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evidence check unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="PQCB external anchor freshness" className="rounded-lg border border-border/40 bg-card/50 p-4 space-y-3">
      <h2 className="font-semibold">PQCB external anchor observation</h2>
      <p className="text-sm text-muted-foreground">
        Global administrator evidence view, separate from this project&apos;s metadata seal.
        Select an observation-age window, then check. This does not create receipts or anchors.
        Signer authority, deployment binding and immutable storage require separate verification.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Maximum observation age in hours
          <input aria-label="Maximum observation age in hours" type="number" min="1" max="8760" step="1"
            value={hours} disabled={busy} className="block rounded border border-border bg-background p-2"
            onChange={event => { setHours(event.target.value); setResult(null); setError(null); }} />
        </label>
        <button type="button" disabled={busy || !validHours} onClick={check}
          className="rounded border border-border px-3 py-2 text-sm disabled:opacity-50">
          {busy ? "Checking evidence…" : "Check evidence freshness"}
        </button>
      </div>
      {!validHours && <p role="alert">Select a whole number from 1 to 8760 hours.</p>}
      {error && <p role="alert" className="text-amber-300">{error}</p>}
      {!result && !error && <p className="text-sm">Freshness: NOT CHECKED</p>}
      {result && <div className="space-y-1 text-sm" aria-live="polite">
        <p>History integrity: {result.status}</p>
        <p>Anchor freshness: {result.freshness?.status.toUpperCase() ?? "UNAVAILABLE"}</p>
        {!result.freshness && <p>Server supplied no freshness assessment; an intact history is not current evidence.</p>}
        {result.current?.count === 0 && <p>No PQCB receipts were found in the checked store. Operational evidence is missing.</p>}
        <p>{result.reason}</p>
        {result.freshness && <>
          <p>Anchor observation: {result.freshness.anchoredAt ?? "None"}</p>
          <p>Checked at: {result.freshness.checkedAt}</p>
          <p>{result.freshness.reason}</p>
        </>}
        <p>Not an operational readiness or compliance approval.</p>
      </div>}
    </section>
  );
}
