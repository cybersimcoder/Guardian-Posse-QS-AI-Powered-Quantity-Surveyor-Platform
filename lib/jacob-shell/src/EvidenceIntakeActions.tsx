/** Canonical cross-module destinations, independent of the current router base. */
export function EvidenceIntakeActions() {
  return <section aria-label="Add evidence and remediation plans" className="my-5 rounded-xl border border-border bg-card p-4 space-y-3">
    <h2 className="text-base font-semibold">Add evidence or a POA&amp;M</h2>
    <div className="grid gap-3 sm:grid-cols-3">
      <a href="/cyber-doc-upload" className="rounded-md border border-border p-3 hover:bg-secondary">
        <span className="block font-medium">CyberDocs upload</span>
        <span className="text-sm text-muted-foreground">Upload a policy or report, or paste document text for review.</span>
      </a>
      <a href="/ai-governance-evidence/cmmc-l2#manual-evidence" className="rounded-md border border-border p-3 hover:bg-secondary">
        <span className="block font-medium">Manual evidence upload</span>
        <span className="text-sm text-muted-foreground">Attach a file and map it to the applicable CMMC practice.</span>
      </a>
      <a href="/ai-governance-evidence/nuclear-compliance?tab=pilots" className="rounded-md border border-border p-3 hover:bg-secondary">
        <span className="block font-medium">Manual POA&amp;M entry</span>
        <span className="text-sm text-muted-foreground">Select a project and pilot, open a requirement, then choose Add POA&amp;M.</span>
      </a>
    </div>
    <p className="text-xs text-muted-foreground">Submission does not establish compliance or close a finding. Review and acceptance remain separate.</p>
  </section>;
}
