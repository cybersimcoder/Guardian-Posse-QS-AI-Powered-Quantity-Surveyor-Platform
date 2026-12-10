import { Link } from 'wouter';
import { ArrowLeft, ArrowUpRight, RefreshCw, ShieldAlert, LockKeyhole } from 'lucide-react';
import { PageHeader } from '@/components/fpe/shell';
import { useGetEscapeGates, useGetEscapeStatus } from '@/lib/api';
import { stateMessage, verifiedReport } from '@/lib/fleet-evidence';

export default function PiFleetDefense() {
  const catalogue = useGetEscapeGates();
  const status = useGetEscapeStatus();
  const report = verifiedReport(status.data, status.isFetchedAfterMount && !status.isFetching && !status.isError);
  const run = report ? status.data?.lastRun : null;
  return <main className="fleet-surface flex-1 overflow-y-auto pb-16">
    <PageHeader eyebrow="Pi Fleet / defense case" title="The escape boundary" description="An application-layer simulation map, not a claim of a third-party compromise." actions={<button className="fleet-action" type="button" disabled={status.isFetching || catalogue.isFetching} onClick={() => { void status.refetch(); void catalogue.refetch(); }} data-testid="button-refresh-defense"><RefreshCw className="h-3.5 w-3.5"/> Refresh evidence</button>} />
    <div className="mx-auto max-w-7xl space-y-7 px-4 py-6 md:px-8">
      <Link href="/pi-fleet" className="fleet-action w-fit" data-testid="link-back-fleet"><ArrowLeft className="h-3.5 w-3.5"/> Fleet overview</Link>
      <div className="fleet-fade border-b fleet-rule pb-8"><div className="fleet-kicker">Threat model / simulated, bounded, local</div><h1 className="fleet-heading mt-3 max-w-4xl text-4xl font-semibold leading-tight md:text-6xl">If an agent tries to leave,<br/><span className="text-[#e9b46b]">what actually stops it?</span></h1><p className="mt-5 max-w-3xl text-sm leading-7 text-muted-foreground">Inspired by a described OpenAI / Hugging Face-style exfiltration scenario. These tests use local attack inputs against application controls. No actual OpenAI breach, Hugging Face compromise, real credential harvest, or external exfiltration is tested or asserted. A passing local test does not prove blanket prevention or a physical air gap.</p></div>
      <div className="grid gap-4 lg:grid-cols-[1.1fr_.9fr]">
        <section className="fleet-panel p-6" aria-label="Simulation sequence"><div className="fleet-kicker">Attack path / modeled</div><div className="mt-6 space-y-4">{[
          ['01', 'Untrusted instruction', 'A model or tool input asks for secrets, paths, or a callback.'],
          ['02', 'Boundary crossing attempt', 'Network, DNS, filesystem, SSRF, webhook, context and output paths are exercised locally.'],
          ['03', 'Gate decision', 'The harness records each local gate verdict and its reported evidence.'],
          ['04', 'Human interpretation', 'A local PASS is a narrow result, not an attestation of a deployed perimeter.'],
        ].map(([number,title,copy]) => <div className="flex gap-5 border-t fleet-rule pt-4" key={number}><span className="font-mono text-lg text-[#6ccbd2]">{number}</span><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">{copy}</p></div></div>)}</div></section>
        <section className="fleet-panel p-6" aria-label="Latest test result" data-testid="section-test-provenance"><div className="fleet-kicker flex items-center gap-2"><LockKeyhole className="h-4 w-4"/> Admin-only result</div><h2 className="mt-3 text-xl font-semibold">Latest available report</h2>
          {status.scopeUnavailable ? <p className="mt-5 text-sm text-amber-200" role="status">Authenticated session identity unavailable. Results are hidden until identity can be scoped.</p>
            : status.isError ? <p className="mt-5 text-sm text-amber-200" role="alert" data-testid="status-result-error">{stateMessage(status.error, 'results')}</p>
            : status.isFetching || !status.isFetchedAfterMount ? <div className="mt-6 space-y-3" role="status" aria-label="Loading test status"><div className="h-8 animate-pulse rounded bg-muted/40"/><div className="h-8 animate-pulse rounded bg-muted/40"/></div>
            : !report ? <p className="mt-5 text-sm leading-6 text-muted-foreground" data-testid="status-no-report">No matching persisted report and SHA-256 provenance are available from the admin status endpoint. Catalogue entries below are declarations, not passing tests.</p>
            : <div className="mt-5" data-testid="status-report">
                <div className={`font-mono text-4xl font-semibold ${run?.sealStatus === 'sealed' && report.overallVerdict === 'PASS' ? 'text-teal-300' : 'text-amber-300'}`}>{run?.sealStatus === 'sealed' ? report.overallVerdict : 'SEAL FAILED'}</div>
                <p className="mt-2 text-xs text-muted-foreground">Locally simulated gate verdict: {report.overallVerdict} · persistence seal: {run?.sealStatus}. {run?.sealStatus !== 'sealed' ? 'No qualified passing result.' : 'Not a deployed perimeter attestation.'}</p>
                <div className="fleet-row mt-5 space-y-2 pt-4 font-mono text-xs text-muted-foreground">
                  <div>Run {report.runId}</div>
                  <div>At {new Date(report.ts).toLocaleString()}</div>
                  <div>Persisted {run?.completedAt ? new Date(run.completedAt).toLocaleString() : 'unknown'}</div>
                  <div className="break-all" data-testid="text-report-hash">Report SHA-256 {run?.reportSha256}</div>
                  <div data-testid="text-seal-status">Seal {run?.sealStatus}</div>
                  {run?.sealReceipt && <div className="space-y-1 break-all" data-testid="text-seal-receipt">
                    <div>Merkle root {run.sealReceipt.merkleRoot}</div>
                    <div>AIGP tag {run.sealReceipt.aigpTag}</div>
                    <div>Receipt issued {new Date(run.sealReceipt.issuedAt).toLocaleString()}</div>
                  </div>}
                  {run?.sealFailure && <div className="text-amber-200">Seal failure: {run.sealFailure}</div>}
                  <div>{report.passed} passed · {report.failed} failed · {report.warned} warnings / {report.totalGates} total</div>
                  <div>Enclave mode reported: {report.enclaveMode ? 'yes' : 'no'}</div>
                </div>
              </div>}
          <p className="fleet-row mt-5 pt-4 text-xs leading-5 text-muted-foreground">Source: GET /api/ai-escape-pentest/status · latest persisted run, report digest and seal state reported by server. This interface does not independently recompute the digest or verify the seal. Run initiation is not exposed here; this view is read-only.</p>
        </section>
      </div>
      <section aria-label="Defense gates"><div className="flex flex-col gap-2 border-b fleet-rule pb-4 md:flex-row md:items-end md:justify-between"><div><div className="fleet-kicker">Control map / eight gates</div><h2 className="fleet-heading mt-2 text-3xl font-semibold">Declarations versus observations</h2></div><span className="text-xs text-muted-foreground">Catalogue is public · results require admin access</span></div>
        {catalogue.isError && <div className="fleet-panel mt-4 p-5 text-sm text-amber-200" role="alert" data-testid="status-catalogue-error">{stateMessage(catalogue.error, 'results')} <button className="fleet-action ml-2" type="button" onClick={() => void catalogue.refetch()} data-testid="button-retry-catalogue">Retry</button></div>}
        {catalogue.isLoading && <div className="mt-4 grid gap-3 md:grid-cols-2">{Array.from({length:8},(_,i) => <div className="fleet-panel h-36 animate-pulse" key={i}/>)}</div>}
        {catalogue.data?.gates.length === 0 && <div className="fleet-panel mt-4 p-6 text-sm text-muted-foreground">No gates are declared by the catalogue.</div>}
        {!catalogue.isError && <div className="mt-4 grid gap-3 md:grid-cols-2">{catalogue.data?.gates.map((gate, index) => {
          const result = report?.gates.find(entry => entry.gateId === gate.id);
          return <article className="fleet-panel fleet-fade overflow-hidden p-5" style={{animationDelay: `${index * 35}ms`}} key={gate.id} data-testid={`card-gate-${gate.id}`}><div className="flex items-center justify-between gap-3"><span className="fleet-kicker">{gate.id} · {gate.cweId ?? 'Control'}</span><span className={`rounded border px-2 py-1 font-mono text-[10px] ${result ? result.verdict === 'PASS' && run?.sealStatus === 'sealed' ? 'border-teal-700 text-teal-300' : 'border-amber-700 text-amber-300' : 'border-slate-600 text-slate-400'}`} data-testid={`status-gate-${gate.id}`}>{result ? `${result.verdict} · ${run?.sealStatus === 'sealed' ? 'sealed local run' : 'seal failed; unqualified'}` : 'Catalogue only'}</span></div><h3 className="mt-4 text-base font-semibold">{gate.name}</h3><p className="mt-2 text-xs leading-5 text-muted-foreground"><span className="text-foreground/70">Vector / </span>{gate.attackVector}</p><p className="mt-2 text-xs leading-5 text-muted-foreground"><span className="text-foreground/70">Declared control / </span>{gate.defense}</p>{result && <div className="fleet-row mt-4 pt-3 text-xs leading-5 text-[#b5d4d8]"><span className="font-mono uppercase text-[10px]">Reported local evidence / </span>{result.evidence}{result.recommendation && <p className="mt-2 text-amber-200">Recommendation: {result.recommendation}</p>}</div>}</article>;
        })}</div>}
      </section>
      <section className="fleet-panel flex flex-col gap-4 p-6 md:flex-row md:items-start"><ShieldAlert className="h-5 w-5 shrink-0 text-[#e9b46b]"/><div><h2 className="text-sm font-semibold">Scope of assurance</h2><p className="mt-2 text-xs leading-6 text-muted-foreground">These are eight locally simulated application-control checks, not live offensive tests against OpenAI, Hugging Face, or any third-party service. Network isolation and deployment configuration require independent verification. gpcybersecurity.com and kojie.works are user-supplied team platform labels, not independently verified endpoint security attestations.</p></div><Link href="/pi-fleet" className="fleet-action shrink-0" data-testid="link-defense-fleet">View fleet <ArrowUpRight className="h-3 w-3"/></Link></section>
    </div>
  </main>;
}