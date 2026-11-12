import { useEffect, useRef, useState } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";

/** Reverification is an explicit server-authorized action, never a timestamp-only repair. */
export function CatalogAuthorityRecovery({ isAdmin, onReverified }: {
  isAdmin: boolean; onReverified: () => Promise<unknown>;
}) {
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef(true);
  const inFlight = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  async function reverify() {
    if (!isAdmin || !approved || inFlight.current) return;
    inFlight.current = true; setBusy(true); setMessage("");
    try {
      const response = await fetch(`${getApiBase()}/api/compliance-foundation/cmmc-l2/reverify`, {
        method: "POST", headers: apiHeaders(), credentials: "include", cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw new Error(response.status === 401 || response.status === 403
        ? "Administrator authorization was denied. No successful reverification is assumed."
        : `Source reverification failed (HTTP ${response.status}). Retained objects may be missing, inaccessible or checksum-mismatched. The assessment remains blocked.`);
      const body = await response.json();
      if (!Number.isSafeInteger(body.frameworkVersionId) || body.frameworkVersionId < 1 ||
          typeof body.reverifiedAt !== "string" || !Number.isFinite(Date.parse(body.reverifiedAt)) ||
          body.requirementsReconciled !== 110 || body.evidence !== false)
        throw new Error("Unexpected source verification response. No recovery is assumed; refresh the dashboard.");
      if (!active.current) return;
      setMessage("Retained official sources reverified. Reloading the assessment; evidence acceptance and certification are unchanged.");
      setApproved(false);
      await onReverified();
    } catch (error) {
      if (active.current) setMessage(error instanceof Error ? error.message : "Source reverification failed. The assessment remains blocked.");
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }
  return <div className="mt-4 space-y-3 text-sm">
    <p className="text-muted-foreground">Reverification reads the two already-retained official NIST objects and checks their stored generations and hashes. It does not re-import a catalog, approve evidence, or change project decisions.</p>
    {!isAdmin ? <p>An authorized administrator must reverify the retained official sources before this assessment can resume.</p> : <>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={approved} disabled={busy} onChange={e => setApproved(e.target.checked)} />
        <span>I authorize verification of the retained official sources and a freshness update only if those checks succeed.</span>
      </label>
      <button type="button" disabled={!approved || busy} onClick={() => void reverify()}
        className="rounded border border-primary/50 px-3 py-2 text-primary disabled:opacity-40">
        {busy ? "Verifying retained sources…" : "Reverify retained official sources"}
      </button>
    </>}
    {message && <p role="status">{message}</p>}
  </div>;
}
