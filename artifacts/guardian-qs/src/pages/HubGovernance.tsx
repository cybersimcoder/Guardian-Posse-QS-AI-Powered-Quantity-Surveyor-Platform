import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { Link } from "wouter";
import { HubGovernanceTelemetry } from "@/components/HubGovernanceTelemetry";
import { NucleusOperatorTelemetry } from "@/components/NucleusOperatorTelemetry";
import { LocalHubOperatorSession } from "@/components/LocalHubOperatorSession";
import { MacHubEvidencePanel } from "@/components/MacHubEvidencePanel";
import { MacHubNetworkControl } from "@/components/MacHubNetworkControl";
import { LocalHubFleetView } from "@/components/LocalHubFleetView";
import { LocalPiGovernanceTelemetry } from "@/components/LocalPiGovernanceTelemetry";
import { isOfflineMode } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { GpRelayTelemetry } from "@/components/GpRelayTelemetry";

function OperatorView({ localAccount = false }: { localAccount?: boolean }) {
  return (
    <main className="min-h-[100dvh] bg-[#06101c] p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-5xl space-y-4">
        <Link href="/kojie" className="text-xs text-slate-400 hover:text-slate-200">Back to Kojie Hub</Link>
        <h1 className="text-2xl font-bold">Mac Hub Operator View</h1>
        <nav aria-label="Hub telemetry and governance destinations" className="flex flex-wrap gap-3 text-xs">
          <Link href="/crta-certificates" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">
            CRTA Certificates
          </Link>
          <a href="#gp-relay-telemetry" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">
            GP Relay Telemetry
          </a>
          <Link href="/pcm4-stack" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">
            PCM &amp; Codebooks
          </Link>
          <Link href="/fleet-live" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">
            Fleet Telemetry
          </Link>
          <Link href="/governance-chains" data-testid="link-governance-chains" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">
            Governance Chains
          </Link>
          <Link href="/verigate-admission" data-testid="link-verigate-admission" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">
            VeriGate Admission Prep
          </Link>
        </nav>
        <p className="rounded border border-amber-800/50 bg-amber-950/20 p-3 text-xs text-amber-100" data-testid="hub-governance-source">
          Reading API at {typeof window === "undefined" ? getApiBase() : `${window.location.origin}${getApiBase()}`}/api.
          {" "}{localAccount
            ? "Native Hub build: only the locally installed Hub API and an authorized local account can supply Mac operational evidence."
            : "Hosted/Clerk build: these reads describe the configured API server, not your physical Mac. To view Mac-local activity, open the installed Guardian QS on the Mac and sign in with its local account."}
        </p>
        <p className="text-sm text-slate-400">Nucleus compression, local LSOA runtime and project-scoped Governor receipts. Local project registration is metadata-only; no execution controls.</p>
        <GpRelayTelemetry />
        {localAccount && <MacHubEvidencePanel />}
        <MacHubNetworkControl localAccount={localAccount} />
        {localAccount && <LocalHubFleetView title="Hub-received Pi fleet" embedded />}
        {localAccount && <LocalPiGovernanceTelemetry />}
        <NativeBridgeResults />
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
