import { useEffect, useState } from "react";
import { searchVault, retainVaultApplicationResume, removeVaultApplicationResume, type VaultResult } from "@/lib/api";

export function ApplicationResumeLink({
  applicationId, retained, onChanged,
}: { applicationId: number | string; retained: boolean; onChanged: () => void }) {
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<VaultResult[]>([]);
  const [selected, setSelected] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (retained) return;
    let live = true;
    setLoading(true);
    setSelected("");
    setConsent(false);
    const timer = window.setTimeout(() => {
      searchVault(query).then(result => {
        if (live) setCandidates(result.results.filter(candidate => candidate.source !== "application"));
      }).catch(() => { if (live) setError("Could not search your Resume Vault."); })
        .finally(() => { if (live) setLoading(false); });
    }, 250);
    return () => { live = false; window.clearTimeout(timer); };
  }, [query, retained, applicationId]);

  async function save(remove = false) {
    setSaving(true);
    setError("");
    try {
      if (remove) {
        await removeVaultApplicationResume(applicationId);
      } else {
        const candidate = candidates.find(row => row.key === selected);
        if (!candidate || candidate.source === "application" || !consent) return;
        await retainVaultApplicationResume(applicationId, candidate.source, candidate.id);
      }
      onChanged();
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "";
      setError(message === "candidate_identity_mismatch"
        ? "This document does not match the application's candidate email or name. Choose the correct candidate's résumé."
        : message === "resume_not_parsed" ? "This document has no parsed résumé data." : message || "Could not update the retained résumé.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-border p-3 mt-3 space-y-3">
      {retained ? (
        <>
          <p className="text-xs text-muted-foreground">
            Matching uses the retained candidate copy, not later changes to your primary résumé.
            Removing this copy leaves the application and original Vault document intact.
          </p>
          <button className="text-xs text-red-400 hover:underline" disabled={saving}
            onClick={() => {
              if (window.confirm("Remove the retained parsed résumé copy and stop matching this application? The original Vault document is not deleted.")) void save(true);
            }}>
            {saving ? "Removing…" : "Remove retained copy"}
          </button>
        </>
      ) : (
        <>
          <label className="block text-xs font-medium">
            Find this candidate's document in your Resume Vault
            <input className="block mt-1 w-full rounded border border-border bg-background px-2 py-2 text-sm"
              value={query} onChange={event => { setQuery(event.target.value); setError(""); }}
              placeholder="Search candidate name, email or filename" />
          </label>
          <label className="block text-xs">
            Candidate résumé
            <select className="block mt-1 w-full rounded border border-border bg-background px-2 py-2 text-sm"
              value={selected} disabled={loading || saving} onChange={event => { setSelected(event.target.value); setConsent(false); }}>
              <option value="">{loading ? "Searching…" : "Select a document"}</option>
              {candidates.map(row => <option key={row.key} value={row.key}>
                {row.candidateName || row.filename} — {row.filename}{row.email ? ` — ${row.email}` : ""}
              </option>)}
            </select>
          </label>
          <label className="flex gap-2 text-xs text-muted-foreground items-start">
            <input type="checkbox" checked={consent} disabled={!selected || saving}
              onChange={event => setConsent(event.target.checked)} />
            I confirm this is the applicant's résumé and have permission to retain a parsed-text copy with this application for job matching.
          </label>
          <button disabled={!selected || !consent || saving || loading} onClick={() => void save()}
            className="rounded bg-teal-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-40">
            {saving ? "Retaining…" : "Retain candidate copy and show matches"}
          </button>
        </>
      )}
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
    </div>
  );
}