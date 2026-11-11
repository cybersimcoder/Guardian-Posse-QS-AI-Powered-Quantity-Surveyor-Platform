import { Link } from "wouter";

// Source declarations only. Never import proof results from another deployment
// or interpret a declared session as a completed kernel build.
export const SOURCE_SESSIONS = [
  { name: "LegalVerify_Compliance", source: "formal/LegalVerify", scope: "Citation, calibration and compliance properties" },
  { name: "VeriGate_Trust", source: "formal/VeriGate", scope: "GuardianPosse verification and trust-score properties" },
  { name: "GPRTOS_Properties", source: "formal/GPRTOS", scope: "RTOS task, epoch and scheduling properties" },
  { name: "PCM_Compositions", source: "formal/VeriGate", scope: "PCM composition and admission properties" },
] as const;

export default function FormalEvidence() {
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <header>
        <p className="font-mono text-xs uppercase tracking-widest text-cyan-300">GuardianPosse · Nucleus</p>
        <h1 className="mt-2 text-3xl font-bold">Formal evidence</h1>
        <p className="mt-3 text-muted-foreground">
          Local source-session catalogue for the QS proof gate. This page does not contact an
          external verifier, execute a proof, or attest that a session completed.
        </p>
      </header>
      <section role="status" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5">
        <h2 className="font-semibold text-amber-200">Kernel verification unavailable</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          No independently validated kernel-build receipt is loaded into this view.
          Source declarations, source audits, SMT results and browser simulations are not
          interchangeable with an Isabelle/HOL kernel result. Remote proof-build progress is
          not evidence about this checkout or your Mac.
        </p>
      </section>
      <section className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-sm">
          <caption className="p-4 text-left text-muted-foreground">
            Sessions declared in <code>formal/ROOT</code>; these are source references, not download links.
          </caption>
          <thead className="border-y border-border">
            <tr><th className="p-3">Session</th><th className="p-3">Local source</th><th className="p-3">Evidence status</th></tr>
          </thead>
          <tbody>{SOURCE_SESSIONS.map(session => (
            <tr key={session.name} className="border-b border-border last:border-0">
              <td className="p-3"><code>{session.name}</code><p className="mt-1 text-xs text-muted-foreground">{session.scope}</p></td>
              <td className="p-3 font-mono text-xs">{session.source}</td>
              <td className="p-3 text-amber-200">Source declaration only · kernel result not loaded</td>
            </tr>
          ))}</tbody>
        </table>
      </section>
      <section className="space-y-3 rounded-xl border border-border p-5">
        <h2 className="font-semibold">Receipt review stays local</h2>
        <p className="text-sm text-muted-foreground">
          The ledger reads this Hub&apos;s persisted attestation receipts through the local API,
          subject to existing operator permissions. An issuer verdict or relay marker does not
          establish a completed proof or independent GuardianPosse acceptance.
        </p>
        <Link href="/receipts" className="inline-block rounded border border-cyan-500/40 px-4 py-2 text-cyan-300">
          Open local receipt ledger
        </Link>
      </section>
      <p className="text-sm text-muted-foreground">
        Review source identity, receipt/log hashes, completed session output and fresh-build
        provenance against the acceptance packet. Missing, partial, stale or unsigned evidence
        must retain its limitations. This page grants no acceptance or production authority.
      </p>
    </main>
  );
}
