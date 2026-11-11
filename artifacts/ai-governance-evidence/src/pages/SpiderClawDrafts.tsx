import { useState } from "react";
import { isLocalOperatorAccessEnabled } from "@workspace/api-client-react";
import CmmcZoDocumentation from "./CmmcZoDocumentation";
import { apiHeaders, getApiBase } from "@/lib/api";

type Kind = "governance-audit" | "cmmc-l2";

/** Local Hub only: draft creation never grants a compliance determination. */
export default function SpiderClawDrafts({ onCreated }: { onCreated: (id: string) => Promise<void> }) {
  const [kind, setKind] = useState<Kind>("governance-audit");
  const [organization, setOrganization] = useState("");
  const [system, setSystem] = useState("");
  const [boundary, setBoundary] = useState("");
  const [classification, setClassification] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError(""); setConfirmation("");
    try {
      const response = await fetch(`${getApiBase()}/api/governance-report-workspaces/spiderclaw-drafts`, {
        method: "POST", headers: apiHeaders(),
        body: JSON.stringify({ kind, organization, system, boundary, classification }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Save failed (${response.status}).`);
      if (typeof result.id !== "string" || result.status !== "DRAFT" || typeof result.htmlSha256 !== "string")
        throw new Error("The Hub returned an invalid draft acknowledgement.");
      await onCreated(result.id);
      setConfirmation(`Saved ${result.documents?.length ?? 1} document draft(s) with ${result.receiptCount} Hub receipt references and ${result.gapCount} unassessed CMMC practices. Review required. Selected export SHA-256: ${result.htmlSha256}`);
    } catch (e) { setError(e instanceof Error ? e.message : "Draft save was not confirmed."); }
    finally { setBusy(false); }
  };

  if (!isLocalOperatorAccessEnabled()) return <CmmcZoDocumentation onCreated={onCreated} />;
  return <><CmmcZoDocumentation onCreated={onCreated} /><form onSubmit={create} className="mb-6 rounded-xl border border-primary/30 bg-card p-5 space-y-3" data-testid="spiderclaw-drafts">
    <h2 className="text-lg font-bold">SpiderClaw · retained compliance drafts</h2>
    <p className="text-sm text-muted-foreground">
      Compile a draft from this Hub's received SpiderClaw receipt metadata and save an immutable report revision.
      Receipt metadata is not implementation evidence or a PCM action receipt. CMMC Level 2 starts with all 110 practices unassessed.
      No external model or cloud transfer is used; nothing is approved automatically. Do not enter CUI here.
    </p>
    <label className="block text-sm">Package
      <select className="mt-1 w-full border rounded bg-background p-2" value={kind} onChange={e => setKind(e.target.value as Kind)}>
        <option value="governance-audit">General governance / audit report (SAR draft)</option>
        <option value="cmmc-l2">CMMC Level 2 / NIST SP 800-171 Rev. 2 (SSP + POA&amp;M drafts)</option>
      </select>
    </label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">Organization (operator-supplied)<input required maxLength={160} className="mt-1 w-full border rounded bg-background p-2" value={organization} onChange={e => setOrganization(e.target.value)} /></label>
      <label className="text-sm">System name<input required maxLength={160} className="mt-1 w-full border rounded bg-background p-2" value={system} onChange={e => setSystem(e.target.value)} /></label>
      <label className="text-sm">Handling classification (operator-supplied)<input required maxLength={120} className="mt-1 w-full border rounded bg-background p-2" value={classification} onChange={e => setClassification(e.target.value)} /></label>
      <label className="text-sm">System boundary (operator-supplied)<input required maxLength={500} className="mt-1 w-full border rounded bg-background p-2" value={boundary} onChange={e => setBoundary(e.target.value)} /></label>
    </div>
    <button disabled={busy} type="submit" className="rounded border border-primary px-4 py-2 text-sm font-semibold disabled:opacity-50">{busy ? "Saving…" : "Create and save draft"}</button>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    {confirmation && <p role="status" className="text-sm break-words">{confirmation}</p>}
  </form></>;
}
