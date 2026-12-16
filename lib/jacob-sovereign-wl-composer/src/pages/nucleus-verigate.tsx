import React from 'react';
import { Link } from 'wouter';
import { ArrowUpRight, Fingerprint } from 'lucide-react';

export default function NucleusVeriGatePage() {
  return <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-7 md:px-9 md:py-10">
    <header>
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-accent"><Fingerprint size={18} aria-hidden="true" /> Data integrity · Evaluation</p>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Nucleus + VeriGate</h1>
      <p className="mt-3 max-w-3xl text-base text-foreground/85">Nucleus compresses approved test data and restores it at the receiver. VeriGate checks the signed evidence that the receiver used the approved codebook and restored the original bytes.</p>
    </header>
    <section className="rounded-xl border bg-card p-5 sm:p-6" aria-labelledby="codebook-boundary">
      <h2 id="codebook-boundary" className="text-xl font-semibold">Run only in an approved evaluation environment</h2>
      <p className="mt-2 text-foreground/85">Do not submit CUI. This console does not upload data, run the codec, promote a codebook, or verify an installed Pi or Mac. Secure Comms sends messages separately; it does not run this evaluation.</p>
      <ol className="mt-4 list-decimal space-y-3 pl-5">
        <li><strong>Approve the input and codebook.</strong> The operator pins the exact data hash, codebook, workload and source and receiver identities.</li>
        <li><strong>Run the exchange on the enrolled evaluation systems.</strong> The receiver checks restored bytes against the approved input and retains a signed receipt.</li>
        <li><strong>Verify the retained bundle.</strong> Use independent local trust and the VeriGate <code>codebook-path</code> verifier. It verifies the receiver’s signed record, not the raw data again.</li>
      </ol>
    </section>
    <section className="rounded-xl border bg-card p-5 sm:p-6" aria-labelledby="codebook-verifier">
      <h2 id="codebook-verifier" className="text-xl font-semibold">Operator verification</h2>
      <p className="mt-2 text-foreground/85">On a machine with the repository and approved trust files, run:</p>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-secondary p-4 text-sm"><code>pnpm --filter @workspace/verigate-edge exec tsx src/cli.ts codebook-path /absolute/path/evidence.json /absolute/path/trust.json</code></pre>
      <p className="mt-3 text-sm text-foreground/85">Read all three checks: approved codebook, exact restored bytes and verified receiver receipt. The operator runbook is <code className="break-all">lib/nucleus-sdk/CODEBOOK-VERIGATE.md</code>. Existing NC2 operation is unchanged.</p>
    </section>
    <nav aria-label="Related tools" className="flex flex-wrap gap-3">
      <Link href="/launch" className="rounded-md border bg-card px-4 py-2 font-semibold">Open authorized compression workspace</Link>
      <a href="/nucleus" className="rounded-md border bg-card px-4 py-2 font-semibold">Nucleus modes and custody</a>
      <Link href="/communications" className="rounded-md border bg-card px-4 py-2 font-semibold">Secure Comms</Link>
      <a href="/network-nucleus" className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 font-semibold">Network Nucleus <ArrowUpRight size={16} aria-hidden="true" /></a>
    </nav>
  </div>;
}
