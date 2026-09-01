import { useEffect } from "react";
import { ExternalLink, ShieldCheck } from "lucide-react";

const CMMC_EVIDENCE_URL = "/ai-governance-evidence/cmmc-l2";

/**
 * CMMC Level 2 evidence is owned by the AI Governance Evidence artifact.
 * Keep this legacy route as a visible handoff so old bookmarks remain useful.
 */
export default function CmmcEvidence() {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.location.assign(CMMC_EVIDENCE_URL);
    }, 900);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="min-h-[70vh] bg-[#0a0e1a] px-6 py-24 text-[#f0f4ff]">
      <section className="mx-auto max-w-2xl rounded-2xl border border-teal-400/25 bg-[#0f1629] p-8 shadow-2xl shadow-black/30">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-teal-400/30 bg-teal-400/10">
          <ShieldCheck className="h-6 w-6 text-teal-300" aria-hidden="true" />
        </div>
        <p className="mb-2 font-mono text-xs uppercase tracking-[0.22em] text-teal-300">
          Evidence workspace consolidated
        </p>
        <h1 className="text-2xl font-semibold">CMMC Level 2 evidence has moved</h1>
        <p className="mt-3 leading-7 text-white/65">
          AI Governance Evidence is now the system of record for CMMC Level 2
          collection, review, control linkage, receipt verification, and
          binder-ready evidence packages.
        </p>
        <a
          href={CMMC_EVIDENCE_URL}
          className="mt-7 inline-flex items-center gap-2 rounded-lg border border-teal-300/40 bg-teal-300/10 px-4 py-2.5 text-sm font-semibold text-teal-200 transition hover:bg-teal-300/20"
        >
          Open the CMMC L2 Evidence Workspace
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
        <p className="mt-4 text-xs text-white/40">
          Redirecting automatically. Existing Guardian QS bookmarks remain valid.
        </p>
      </section>
    </main>
  );
}