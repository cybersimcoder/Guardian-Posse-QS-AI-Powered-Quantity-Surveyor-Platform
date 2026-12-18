import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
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
import { GovernedConnections } from "@/components/GovernedConnections";
import { VerigateOperationalEvidencePanel } from "@/components/VerigateOperationalEvidencePanel";
import { NucleusPipelineSwitch, type PipelineMode } from "@/components/NucleusPipelineSwitch";
import { SensorOscilloscopePanel } from "@/components/SensorOscilloscopePanel";

function OperatorView({ localAccount = false }: { localAccount?: boolean }) {
  const [workspace, setWorkspace] = useState("telemetry");
  const [pipelineMode, setPipelineMode] = useState<PipelineMode>("on");
  useEffect(() => {
    document.title = "Guardian Posse — Mac Hub Operator View";
  }, []);
  return (
    <main className="min-h-[100dvh] bg-[#06101c] p-4 text-slate-100 md:p-8">
      <div className="mx-auto max-w-5xl space-y-4">
        <header className="rounded-xl border border-cyan-800/60 bg-cyan-950/20 p-4 md:p-6">
          <Link href="/kojie" className="text-xs text-cyan-300 hover:underline">Back to Guardian Posse Hub</Link>
          <div className="mt-4 flex items-start gap-4">
            <img src="/guardian-posse-logo.png" alt="Guardian Posse" className="h-12 w-12 shrink-0 object-contain" />
            <div>
              <p className="text-xs font-mono uppercase tracking-widest text-cyan-300">Guardian Posse · AI Governance &amp; AI Cybersecurity</p>
              <h1 className="mt-2 text-2xl font-bold">Mac Hub Operator View</h1>
              <p className="mt-2 text-sm text-slate-300">Review source-bound observations, prepare network drafts and inspect project governance evidence. Device identity, approval and execution remain separate checks.</p>
              <p className="mt-2 text-xs text-slate-400">Commercially licensed tools · No deployment or testing starts automatically.</p>
            </div>
          </div>
        </header>
        <nav aria-label="Hub telemetry and governance destinations" className="flex flex-wrap gap-3 text-xs">
          <Link href="/pi-crossover-provision" className="rounded border border-cyan-600 bg-cyan-950/40 px-3 py-2 text-cyan-200 hover:bg-cyan-900/40">
            Add a Pi
          </Link>
          <Link href="/full-hub-install" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">
            Full Hub installation
          </Link>
          <Link href="/crta-certificates" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">
            CRTA Certificates
          </Link>
          <a href="#gp-relay-telemetry" onClick={() => setWorkspace("telemetry")} className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">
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
          <Link href="/trust" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">Trust</Link>
          <Link href="/nucleus-codec-attestation" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">Nucleus</Link>
          <Link href="/about" className="rounded border border-cyan-800 px-3 py-2 text-cyan-300 hover:bg-cyan-950/40">About</Link>
        </nav>
        <p className="rounded border border-amber-800/50 bg-amber-950/20 p-3 text-xs text-amber-100" data-testid="hub-governance-source">
          Reading API at {typeof window === "undefined" ? getApiBase() : `${window.location.origin}${getApiBase()}`}/api.
          {" "}{localAccount
            ? "Native Hub build: only the locally installed Hub API and an authorized local account can supply Mac operational evidence."
            : "Hosted/Clerk build: these reads describe the configured API server, not your physical Mac. To view Mac-local activity, open the installed Guardian QS on the Mac and sign in with its local account."}
        </p>
        <Tabs value={workspace} onValueChange={setWorkspace}>
          <TabsList aria-label="Mac Hub operator workspaces" className="grid h-auto w-full grid-cols-2 gap-1 bg-slate-900 sm:grid-cols-4">
            <TabsTrigger value="connections" className="whitespace-normal data-[state=active]:bg-cyan-800 data-[state=active]:text-white">Connections</TabsTrigger>
            <TabsTrigger value="telemetry" className="whitespace-normal data-[state=active]:bg-cyan-800 data-[state=active]:text-white">Telemetry</TabsTrigger>
            <TabsTrigger value="network" className="whitespace-normal data-[state=active]:bg-cyan-800 data-[state=active]:text-white">Pi &amp; Network</TabsTrigger>
            <TabsTrigger value="governance" className="whitespace-normal data-[state=active]:bg-cyan-800 data-[state=active]:text-white">Governance</TabsTrigger>
          </TabsList>
          <TabsContent value="connections" forceMount hidden={workspace !== "connections"} className="space-y-4">
            <GovernedConnections />
          </TabsContent>
          <TabsContent value="telemetry" forceMount hidden={workspace !== "telemetry"} className="space-y-4">
            <h2 className="text-lg font-semibold text-cyan-200">Telemetry &amp; retained observations</h2>
            <p className="text-sm text-slate-400">Nucleus compression, VeriGate operational evidence, local LSOA runtime and PCM relay readbacks. Connection state alone does not verify a complete governance chain.</p>
            <NucleusPipelineSwitch onModeChange={setPipelineMode} />
            <SensorOscilloscopePanel pipelineMode={pipelineMode} />
            <GpRelayTelemetry />
            <VerigateOperationalEvidencePanel />
            {localAccount && <MacHubEvidencePanel />}
            <NativeBridgeResults />
            <NucleusOperatorTelemetry />
          </TabsContent>
          <TabsContent value="network" forceMount hidden={workspace !== "network"} className="space-y-4">
            <h2 className="text-lg font-semibold text-cyan-200">Pi fleet &amp; network preparation</h2>
            <p className="text-sm text-slate-400">Review local observations and prepare unsigned network drafts. Draft preparation is not approval or containment authority.</p>
            <MacHubNetworkControl localAccount={localAccount} />
            {localAccount && <LocalHubFleetView title="Hub-received Pi fleet" embedded />}
            {localAccount && <LocalPiGovernanceTelemetry />}
          </TabsContent>
          <TabsContent value="governance" forceMount hidden={workspace !== "governance"} className="space-y-4">
            <h2 className="text-lg font-semibold text-cyan-200">Project governance evidence</h2>
            {localAccount && <p className="text-xs text-slate-400" data-testid="local-governor-identity-gap">
              Separate local-project ownership; no Clerk/email binding is inferred. Existing QS projects remain separate.
            </p>}
            <HubGovernanceTelemetry />
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}

export default function HubGovernance() {
  return isOfflineMode
    ? <LocalHubOperatorSession><OperatorView localAccount /></LocalHubOperatorSession>
    : <OperatorView />;
}
