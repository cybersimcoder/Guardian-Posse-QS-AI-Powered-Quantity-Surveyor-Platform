import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiHeaders, getApiBase } from "@/lib/api";

/** Explicit, project-bound collection. Never runs just because selection changed. */
export function ProjectHostEvidenceCollector({ projectId, onCollected }: { projectId: number; onCollected: () => void }) {
  const qc = useQueryClient();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function collect() {
    if (!confirmed || busy) return;
    setBusy(true); setMessage(""); setError("");
    try {
      const response = await fetch(`${getApiBase()}/api/cmmc-hub/evidence/collect-host`, {
        method: "POST", headers: apiHeaders(), credentials: "include", body: JSON.stringify({ projectId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(response.status === 403
        ? "Administrator approval is required to collect API-host evidence."
        : result.error ?? "Collection failed; retained evidence was not confirmed.");
      if (!Array.isArray(result.artifacts) || typeof result.runId !== "string" || !result.runId)
        throw new Error("The collector did not confirm retained evidence.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["cybersecurity-sources"] }),
        qc.invalidateQueries({ queryKey: ["evidence-artifacts"] }),
        qc.invalidateQueries({ queryKey: ["otcomply-posture"] }),
      ]);
      onCollected();
      setMessage(`${result.artifacts.length} API-host observations retained for project #${projectId}; review is still required.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Collection unavailable.");
    } finally { setBusy(false); }
  }
  return <section className="rounded-lg border border-border p-4 space-y-3 text-sm" aria-label="Project host evidence collection">
    <h3 className="font-semibold">Collect actual API-host observations</h3>
    <p className="text-muted-foreground text-xs">Administrator-only, bounded read-only checks of the API server host. Retains suggested evidence and control references, not accepted controls. This does not inspect your Mac Hub, Pi devices, or the whole project network.</p>
    <label className="flex items-start gap-2 text-xs">
      <input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />
      I confirm this API host is within the approved evidence boundary for project #{projectId}.
    </label>
    <button type="button" disabled={!confirmed || busy} onClick={() => void collect()} className="rounded border border-primary/40 px-3 py-2 text-xs text-primary disabled:opacity-50">
      {busy ? "Collecting API-host evidence…" : "Collect for selected project"}
    </button>
    {message && <p role="status" className="text-xs text-emerald-400">{message}</p>}
    {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
  </section>;
}
