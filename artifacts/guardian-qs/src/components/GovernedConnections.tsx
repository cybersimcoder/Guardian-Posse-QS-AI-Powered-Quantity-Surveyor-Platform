import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";
import { readHubOperatorJSON } from "@/lib/hub-operator-read";
import { useNucleusOperatorTelemetry } from "@/hooks/use-nucleus-operator-telemetry";
import { useHubGovernanceTelemetry } from "@/hooks/use-hub-governance-telemetry";
import { useVerigateOperationalEvidence } from "@/hooks/use-verigate-operational-evidence";
import { CONNECTION_REQUIREMENTS, codebookCheckinSchema, councilBridgesSchema, currentConnectionRead } from "@/lib/governed-connections";

export function GovernedConnections() {
  const auth = useAuth();
  const apiBase = getApiBase();
  const [projectId, setProjectId] = useState<number | undefined>();
  const [, setTick] = useState(0);
  const now = Date.now();
  const nucleus = useNucleusOperatorTelemetry();
  const governor = useHubGovernanceTelemetry(projectId);
  const verigate = useVerigateOperationalEvidence();
  const source = operatorAuthSource(auth);
  const enabled = auth.isLoaded && auth.isSignedIn && !!auth.userId && auth.apiSessionStatus === "ready";
  const identity = [source, auth.userId ?? "", enabled];
  useEffect(() => {
    setProjectId(undefined);
  }, [source, auth.userId]);
  useEffect(() => {
    const timer = setInterval(() => setTick(tick => tick + 1), 5000);
    return () => clearInterval(timer);
  }, []);
  const read = (path: string, signal: AbortSignal) =>
    readHubOperatorJSON(apiBase, path, auth.getApiToken, signal, false, source === "platform" ? "omit" : "include");
  const options = { enabled, retry: false as const, staleTime: 5000, refetchInterval: 30000 };
  const codebooks = useQuery({
    ...options, queryKey: ["governed-connections", apiBase, ...identity, "codebooks"],
    queryFn: async ({ signal }) => codebookCheckinSchema.parse(await read("/nucleus/codebooks/status", signal)),
  });
  const council = useQuery({
    ...options, queryKey: ["governed-connections", apiBase, ...identity, "council"],
    queryFn: async ({ signal }) => councilBridgesSchema.parse(await read("/gpcr/bridge-status", signal)),
  });
  if (!enabled) return <p role="status" className="rounded border border-amber-800 p-4 text-sm text-amber-200">
    A verified session is required. No tool check-ins or cached values are displayed.
  </p>;

  const runtime = nucleus.nucleus;
  const runtimeCurrent = nucleus.runtimeScope === "native-hub" &&
    currentConnectionRead(nucleus.health, now) &&
    currentConnectionRead(runtime, now, runtime.data?.ts);
  const bookCurrent = currentConnectionRead(codebooks, now);
  const councilCurrent = currentConnectionRead(council, now);
  const governorCurrent = currentConnectionRead(governor.governance, now);
  const rows = [
    runtimeCurrent ? `Encoder reports ${runtime.data?.encoder.up ? "up" : "down"}; no payload binding verified here.`
      : nucleus.runtimeScope === "api-host" ? "Native encoder not observed by this API-host view." : "Current native encoder read unavailable.",
    bookCurrent ? codebooks.data?.activeCodebook
      ? `${codebooks.data.activeCodebook.codebookId}: ${codebooks.data.activeCodebook.state}; trusted key ${codebooks.data.trust.trustedPublicKeyConfigured ? "configured" : "not configured"}. Activation is not independently verified here.`
      : `No active codebook reported; mode ${codebooks.data?.readiness.codebookMode}. NC2 operation does not prove codebook activation.`
      : "Current codebook read unavailable or not authorized.",
    runtimeCurrent ? `Decoder reports ${runtime.data?.decoder.up ? "up" : "down"}; exact restoration is not established by health.`
      : "Current native decoder read unavailable; no exact-byte result inferred.",
    verigate.status === "ready" ? "Fresh admin-only legacy-ledger sample available; not linked to the selected project or payload."
      : `VeriGate sample: ${verigate.status}. No verification inferred.`,
    projectId === undefined ? "Select an owned project to read its Governor evidence."
      : governorCurrent ? `Project ${projectId}: ${governor.governance.data?.evidence.receipts.length ?? 0} recorded receipts; no codec-operation binding verified here.`
      : "Selected project evidence unavailable, stale or not authorized.",
    councilCurrent ? council.data!.bridges.map(row => `${row.family}: ${row.status} (${row.count} records)`).join(" · ")
      : "Current council database check-in unavailable or not authorized.",
  ];
  return (
    <section className="space-y-4" aria-labelledby="governed-connections-title">
      <div className="rounded-xl border border-cyan-800 bg-cyan-950/20 p-4">
        <h2 id="governed-connections-title" className="text-lg font-semibold text-cyan-200">Governed tool connections</h2>
        <p className="mt-2 text-sm text-slate-300">Select the required codebook before encoding; decode against the same bound artifact and verify exact restoration.
          AI Governor authorization belongs before a governed action. VeriGate verification and AI Gov^rnd review require their own retained evidence.
          These are separate source readbacks, not proof that a single operation passed through every tool.</p>
        <p role="status" className="mt-3 text-sm font-semibold text-amber-200">End-to-end operation binding: NOT VERIFIED</p>
        <p className="mt-1 text-xs text-slate-400">Missing here: a shared exact-payload binding, independently verified signatures, project-specific requirement acceptance and receiver acknowledgement. Nothing in this view approves, dispatches or executes an action.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs">Governor project scope
          <select aria-label="Governor project scope" value={projectId ?? ""}
            onChange={event => setProjectId(event.target.value ? Number(event.target.value) : undefined)}
            className="mt-1 block max-w-full rounded border border-slate-700 bg-slate-950 p-2 text-sm">
            <option value="">Select an owned project</option>
            {!governor.projects.isError && governor.projects.data?.map(project =>
              <option key={project.id} value={project.id}>{project.name} (#{project.id})</option>)}
          </select>
        </label>
        <button type="button" onClick={() => {
          nucleus.refresh(); governor.refresh(); verigate.refresh();
          void codebooks.refetch(); void council.refetch();
        }} className="rounded border border-cyan-800 px-3 py-2 text-xs text-cyan-200">Refresh tool check-ins</button>
        {(governor.projects.isError || governor.projects.fetchStatus === "paused") &&
          <p className="text-xs text-amber-200">Owned-project list unavailable. No ownership is inferred.</p>}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {CONNECTION_REQUIREMENTS.map((item, index) =>
          <article key={item.tool} className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/40 p-4">
            <h3 className="font-semibold text-cyan-200">{item.tool}</h3>
            <p className="mt-2 text-sm text-slate-300" data-testid={`connection-read-${index}`}>{rows[index]}</p>
            {index === 1 && bookCurrent && codebooks.data?.activeCodebook &&
              <p className="mt-2 break-all font-mono text-[11px] text-slate-400">Artifact SHA-256: {codebooks.data.activeCodebook.artifactDigest}</p>}
            <p className="mt-3 text-xs text-slate-400">Candidate NIST SP 800-53 Rev. 5 checkpoint: {item.controls}. {item.checkpoint}</p>
            <Link href={item.route} className="mt-3 inline-block text-xs text-cyan-300 underline">Open {item.tool}</Link>
          </article>)}
      </div>
      <p className="text-xs text-slate-400">
        Engineering crosswalk only. The selected project scopes the Governor read, not the installation-wide codebook, legacy VeriGate or council sources.
        Applicability, framework revision, deployment boundary and accepted evidence must be established by the project&apos;s approved requirement baseline and reviewer.
        These source checks do not establish CMMC, nuclear, AI Act or other regulatory compliance.{" "}
        <a href="https://csrc.nist.gov/pubs/sp/800/53/r5/upd1/final" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">NIST SP 800-53 source</a>
      </p>
    </section>
  );
}
