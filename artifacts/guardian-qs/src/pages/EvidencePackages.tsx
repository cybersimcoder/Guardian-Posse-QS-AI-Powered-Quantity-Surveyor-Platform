/**
 * Compatibility handoff to the canonical authenticated Evidence Packages UI.
 * Guardian QS no longer maintains a second static package catalog or exporter.
 */
export default function EvidencePackages() {
  return (
    <main className="min-h-screen bg-[#0a0e1a] px-6 py-24 text-[#f0f4ff]">
      <section className="mx-auto max-w-3xl rounded-xl border border-white/10 bg-white/[0.03] p-8">
        <p className="mb-3 font-mono text-xs uppercase tracking-[0.2em] text-teal-300">
          Evidence packages
        </p>
        <h1 className="mb-4 text-3xl font-semibold">Owner-scoped evidence snapshots</h1>
        <p className="mb-6 max-w-2xl text-sm leading-6 text-white/65">
          Package generation and verification are handled by the canonical AI Governance Evidence
          service. Its authenticated snapshots expose collected source records, adapter gaps,
          review validity, freshness limitations, and a complete SHA-256 digest. A digest is not a
          signature, assessment, or certification.
        </p>
        <a
          href="/ai-governance-evidence/packages"
          className="inline-flex items-center rounded-md border border-teal-300/40 bg-teal-300/10 px-4 py-2.5 text-sm font-semibold text-teal-200 hover:bg-teal-300/20"
        >
          Open canonical evidence packages
        </a>
        <p className="mt-5 text-xs leading-5 text-amber-200/70">
          This compatibility page does not generate or export legacy static posture reports.
        </p>
      </section>
    </main>
  );
}
