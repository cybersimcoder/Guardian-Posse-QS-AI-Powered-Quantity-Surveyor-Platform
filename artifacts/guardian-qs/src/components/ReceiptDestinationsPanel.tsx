import { Link } from "wouter";

export const RECEIPT_DESTINATIONS = [
  { id: "governance", title: "Governance receipt directory", path: "/governance-chains", boundary: "Source references only; not verified chain instances." },
  { id: "hub", title: "Installed Hub receipt readback", path: "/hub-governance", boundary: "Native receipts need the installed Hub and local account; cloud and local ownership are not joined." },
  { id: "pcm", title: "PCM and Nucleus evidence", path: "/pcm4-stack", boundary: "Compression, signed native results and receiver admission are separate evidence." },
  { id: "verigate", title: "VeriGate receipt bridge", path: "/verigate-sovereign-bridge", boundary: "A verified result is a candidate until the receiver retains a bound acknowledgement." },
  { id: "admission", title: "VeriGate admission preparation", path: "/verigate-admission", boundary: "Read-only; NOT_READY until every gate is evidenced." },
] as const;

export const MODEL_QUALIFICATION_COPY = {
  status: "UNQUALIFIED",
  advisory: "Existing advisory configuration (prompts, context, model names) is not training and does not qualify any installed model.",
  requirement: "Qualification needs an independent post-training task evaluation binding the exact model, adapter and corpus, plus operator approval. This page does not certify, train or change installed models.",
} as const;

export function ReceiptDestinationsPanel({ scope }: { scope: string }) {
  return (
    <section aria-label="Receipt destinations" className="rounded-xl border border-slate-700 p-4 my-8" data-testid="receipt-destinations">
      <h2 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-2">PCM / VeriGate receipt destinations (read-only)</h2>
      <p className="text-xs text-slate-400 mb-3" data-testid="receipt-boundary">{scope} Links only navigate to the source pages. Nothing here fetches ledger data, counts chains, or records acceptance. Native receipts appear only in the installed GUI signed in locally; hosted sessions show them as unavailable.</p>
      <ul className="grid gap-2 md:grid-cols-2">
        {RECEIPT_DESTINATIONS.map(d => (
          <li key={d.id} className="rounded-lg border border-slate-800 p-3 text-xs">
            <Link href={d.path} className="font-semibold text-cyan-300 underline" data-testid={`link-receipt-${d.id}`}>{d.title}</Link>
            <p className="mt-1 text-slate-400">{d.boundary}</p>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-lg border border-amber-700/50 p-3 text-xs text-amber-200" data-testid="model-qualification">
        <p className="font-semibold">Model status: {MODEL_QUALIFICATION_COPY.status}</p>
        <p>{MODEL_QUALIFICATION_COPY.advisory}</p>
        <p>{MODEL_QUALIFICATION_COPY.requirement}</p>
      </div>
    </section>
  );
}
