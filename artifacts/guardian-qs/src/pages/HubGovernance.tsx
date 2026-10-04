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
        <p className="text-sm text-slate-400">Nucleus compression, local LSOA runtime and project-scoped Governor receipts. Read-only operator evidence.</p>
        <NucleusOperatorTelemetry />
        {localAccount ? (
          <section data-testid="local-governor-identity-gap" className="rounded-xl border border-amber-700/50 bg-amber-950/20 p-4 text-sm text-amber-200">
            Project Governor evidence is unavailable through this local-account view.
            A local account does not establish ownership of Clerk-governed projects.
            No project or Governor requests are made using its email or platform token.
            Connecting these evidence scopes requires a separately verified binding.
            Independently authorized Nucleus and local runtime reads remain available above.
          </section>
        ) : <HubGovernanceTelemetry />}
      </div>
    </main>
  );
}

export default function HubGovernance() {
  return isOfflineMode
    ? <LocalHubOperatorSession><OperatorView localAccount /></LocalHubOperatorSession>
    : <OperatorView />;
}
