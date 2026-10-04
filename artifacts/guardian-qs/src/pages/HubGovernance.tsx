import { Link } from "wouter";
import { HubGovernanceTelemetry } from "@/components/HubGovernanceTelemetry";
import { NucleusOperatorTelemetry } from "@/components/NucleusOperatorTelemetry";
import { LocalHubOperatorSession } from "@/components/LocalHubOperatorSession";
import { isOfflineMode } from "@/lib/authContext";

function OperatorView({ localAccount = false }: { localAccount?: boolean }) {
  return (
    <main className="min-h-[100dvh] bg-[#06101c] p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-5xl space-y-4">
        <Link href="/kojie" className="text-xs text-slate-400 hover:text-slate-200">Back to Kojie Hub</Link>
        <h1 className="text-2xl font-bold">Mac Hub Operator View</h1>
        <p className="text-sm text-slate-400">Nucleus compression, local LSOA runtime and project-scoped Governor receipts. Local project registration is metadata-only; no execution controls.</p>
        <NucleusOperatorTelemetry />
        {localAccount && <p className="text-xs text-slate-400" data-testid="local-governor-identity-gap">
          Separate local-project ownership; no Clerk/email binding is inferred. Existing QS projects remain separate.
        </p>}
        <HubGovernanceTelemetry />
      </div>
    </main>
  );
}

export default function HubGovernance() {
  return isOfflineMode
    ? <LocalHubOperatorSession><OperatorView localAccount /></LocalHubOperatorSession>
    : <OperatorView />;
}
