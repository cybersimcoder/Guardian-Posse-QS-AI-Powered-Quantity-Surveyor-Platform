import { Link } from "wouter";
import { CheckCircle2, CircleDot, ExternalLink, FileSearch, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { ExecutionRun, Manifest, PlanResponse } from "@/hooks/use-sovereign-package";

type Props = {
  manifest: Manifest;
  plan: PlanResponse | null;
  run: ExecutionRun | null;
  selectedComponentIds: string[];
  target: { platform: string; architecture: string };
  networking: { mode: string; target?: string };
  secretReferences: Record<string, string>;
};

type ReceiptProbe = { componentId?: string; type?: string; ready?: boolean; live?: boolean; detail?: string };
type ReceiptStage = { componentId?: string; id?: string; status?: string; state?: string; detail?: string };
type ReceiptRecord = Record<string, unknown>;

/**
 * Current execution receipts are envelopes: installer evidence is nested under
 * installerReceipt. A legacy direct installer receipt is accepted only when it
 * has an installer terminal state and evidence fields, never merely because an
 * outer execution envelope is completed.
 */
export function resolveInstallerReceipt(executionReceipt: unknown): ReceiptRecord {
  if (!executionReceipt || typeof executionReceipt !== "object" || Array.isArray(executionReceipt)) return {};
  const envelope = executionReceipt as ReceiptRecord;
  if (Object.prototype.hasOwnProperty.call(envelope, "installerReceipt")) {
    const nested = envelope.installerReceipt;
    return nested && typeof nested === "object" && !Array.isArray(nested) ? nested as ReceiptRecord : {};
  }
  const directState = envelope.state === "READY" || envelope.state === "NOT_READY";
  const hasInstallerEvidence = Array.isArray(envelope.readinessProbes)
    || Array.isArray(envelope.stages)
    || (envelope.integrity !== null && typeof envelope.integrity === "object");
  return directState && hasInstallerEvidence ? envelope : {};
}

/**
 * Fail closed: a package is ready only when its receipt is READY and each exact
 * selected component has its own successful local-probe record. Extra probes,
 * a shared runtime probe, and a plan's intended probe list cannot substitute.
 */
export function evaluateInstallationReadiness(
  receiptState: unknown,
  selectedComponentIds: readonly string[],
  probes: readonly ReceiptProbe[],
): boolean {
  return receiptState === "READY"
    && selectedComponentIds.length > 0
    && selectedComponentIds.every(componentId =>
      probes.some(probe => probe.componentId === componentId && probe.ready === true && probe.live === true));
}

const evidenceLinks = [
  { label: "CMMC observations", href: "/cmmc-evidence", id: "CMMC-EVIDENCE" },
  { label: "AI Governor", href: "/govrnd-council", id: "GOVRND-COUNCIL" },
  { label: "Pi / enclave posture", href: "/kojie-tools/pi-enclave", id: "PI-ENCLAVE", external: true },
  { label: "OTComply bridge", href: "https://otcomply.com", id: "OTCOMPLY-BRIDGE", external: true },
  { label: "Offline verification", href: "/scripts-directory", id: "OFFLINE-VERIFY" },
];

function Badge({ ready, children }: { ready: boolean; children: ReactNode }) {
  return (
    <span
      data-testid={`status-install-overlook-${ready ? "ready" : "not-ready"}`}
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-mono font-bold tracking-wider ${
        ready ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-amber-500/40 bg-amber-500/10 text-amber-300"
      }`}
    >
      {ready ? <CheckCircle2 className="h-3 w-3" /> : <CircleDot className="h-3 w-3" />}
      {children}
    </span>
  );
}

export default function SovereignInstallationOverlook({
  manifest, plan, run, selectedComponentIds, target, networking, secretReferences,
}: Props) {
  const executionReceipt = run?.receipt ?? {};
  const receipt = resolveInstallerReceipt(executionReceipt);
  const probes = Array.isArray(receipt.readinessProbes) ? receipt.readinessProbes as ReceiptProbe[] : [];
  const stages = Array.isArray(receipt.stages) ? receipt.stages as ReceiptStage[] : [];
  const envelopeScope = Array.isArray(executionReceipt.includedComponentIds)
    ? executionReceipt.includedComponentIds.filter((id): id is string => typeof id === "string")
    : null;
  const scope = run ? (envelopeScope ?? run.includedComponentIds) : plan?.selectedComponents.map(component => component.id) ?? selectedComponentIds;
  const selected = scope.filter((id, index) => scope.indexOf(id) === index);
  const componentProbe = (id: string) => probes.find(probe => probe.componentId === id);
  // A completed installer receipt alone is deliberately insufficient. READY is
  // reserved for a real READY receipt plus a distinct successful local probe per
  // selected component.
  const ready = run?.state === "completed" && evaluateInstallationReadiness(receipt.state, selected, probes);
  const artifacts = Array.isArray((receipt.integrity as { artifacts?: unknown[] } | undefined)?.artifacts)
    ? (receipt.integrity as { artifacts: Array<{ componentId?: string; path?: string; expectedSha256?: string; actualSha256?: string; status?: string }> }).artifacts
    : [];
  const prerequisites = plan?.prerequisites ?? [
    `Minimum disk: ${manifest.minimumDiskGb} GiB`,
    ...manifest.requiredTools.map(tool => `Required local tool: ${tool}`),
  ];

  return (
    <section data-testid="sovereign-installation-overlook" className="mb-8 rounded-xl border border-cyan-500/30 bg-cyan-500/[0.035] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-cyan-500/20 pb-4">
        <div>
          <div className="mb-1 text-[10px] font-mono uppercase tracking-[0.2em] text-cyan-300">Customer security overlook · evidence-led</div>
          <h2 className="text-lg font-semibold text-white">Know what will change, what changed, and what is actually live.</h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-400">
            This review never converts a plan, staged package, or dashboard link into proof. Default, setup, and simulation states remain NOT_READY.
          </p>
        </div>
        <Badge ready={ready}>{ready ? "READY — LIVE EVIDENCE COMPLETE" : "NOT_READY — LIVE EVIDENCE REQUIRED"}</Badge>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <article className="rounded-lg border border-slate-700 bg-[#0a0a0f]/80 p-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-cyan-200">1 · Pre-install</h3>
          <dl className="mt-3 space-y-2 text-[11px]">
            <div><dt className="text-slate-500">Package / scope digest</dt><dd className="break-all font-mono text-slate-200">{String(executionReceipt.scopeDigest ?? run?.scopeDigest ?? plan?.planDigest ?? "Not generated — exact scope not yet reviewed")}</dd></div>
            <div><dt className="text-slate-500">Exact artifact bytes / SHA-256</dt><dd className="text-amber-300">{artifacts.length ? `${artifacts.length} receipt artifact record(s) available below` : "Not observed until the installer writes an integrity receipt"}</dd></div>
            <div><dt className="text-slate-500">Selected scope</dt><dd className="font-mono text-slate-300">{selected.length ? selected.join(", ") : "No components selected"}</dd></div>
            <div><dt className="text-slate-500">Execution scope / requested package platform</dt><dd className="text-slate-300">Authenticated local execution host only · {run?.target ? `${run.target.platform}/${run.target.architecture}` : `${target.platform}/${target.architecture}`} (not a verified remote host)</dd></div>
            <div><dt className="text-slate-500">Prerequisites</dt><dd className="text-slate-400">{prerequisites.join(" · ")}</dd></div>
          </dl>
        </article>

        <article className="rounded-lg border border-slate-700 bg-[#0a0a0f]/80 p-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-cyan-200">2 · Install-time</h3>
          <div className="mt-3 space-y-2 text-[11px]">
            <p><span className="text-slate-500">Execution state: </span><span className="text-slate-300">{run?.state ?? "Not started (plan only)"}</span></p>
            <p><span className="text-slate-500">Enclave / egress: </span><span className="text-slate-300">{networking.mode === "none" ? "No discovery or network-device configuration requested" : `${networking.mode}${networking.target ? ` · ${networking.target}` : ""}`}</span></p>
            <p><span className="text-slate-500">Key / configuration: </span><span className="text-slate-300">{plan?.secretReferences.length ? `${plan.secretReferences.every(ref => Boolean(secretReferences[ref]?.trim())) ? "references supplied (values not displayed)" : "required references incomplete"}` : "No manifest references required"}</span></p>
            <p><span className="text-slate-500">Service activation: </span><span className="text-amber-300">{String((receipt.activation as { state?: string } | undefined)?.state ?? "Not observed")}</span></p>
            <div className="border-t border-slate-800 pt-2">
              <div className="mb-1 text-slate-500">Persisted run component progress (receipt stages are post-install evidence)</div>
              {selected.map(id => {
                const component = run?.components?.find(item => item.id === id);
                return <div key={id} className="flex justify-between gap-2 font-mono"><span className="truncate text-slate-300">{id}</span><span className="text-amber-300">{component ? `${component.status} · ${component.detail || "No step recorded"}` : "NOT_OBSERVED"}</span></div>;
              })}
            </div>
            {stages.length > 0 && <div className="border-t border-slate-800 pt-2">
              <div className="mb-1 text-slate-500">Installer receipt stages · post-install record</div>
              {stages.map((stage, index) => <div key={`${stage.componentId ?? stage.id ?? "stage"}-${index}`} className="flex justify-between gap-2 font-mono text-slate-300"><span>{stage.componentId ?? stage.id ?? "stage"}</span><span>{stage.status ?? stage.state ?? "NOT_OBSERVED"}</span></div>)}
            </div>}
          </div>
        </article>

        <article className="rounded-lg border border-slate-700 bg-[#0a0a0f]/80 p-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-cyan-200">3 · Post-install</h3>
          <div className="mt-3 space-y-2 text-[11px]">
            <p className="text-slate-400">Distinct local probes are required for every selected component; a shared runtime check does not fan out as proof.</p>
            {selected.map(id => {
              const probe = componentProbe(id);
              const probeReady = probe?.ready === true && probe.live === true;
              return <div key={id} className="rounded border border-slate-800 px-2 py-1.5"><div className="flex justify-between gap-2 font-mono"><span className="text-slate-300">{id}</span><Badge ready={probeReady}>{probeReady ? "LIVE" : "NOT_READY"}</Badge></div><div className="mt-1 text-slate-500">{probe ? `${probe.type ?? "local probe"} · ${probe.detail ?? "No detail"}` : "No component-specific live evidence observed"}</div></div>;
            })}
          </div>
        </article>
      </div>

      {artifacts.length > 0 && <div className="mt-4 rounded-lg border border-slate-700 bg-[#0a0a0f]/60 p-3 text-[10px]"><div className="mb-2 flex items-center gap-2 font-mono uppercase tracking-wider text-slate-400"><FileSearch className="h-3.5 w-3.5" /> Delivered artifact receipt identifiers</div>{artifacts.map((artifact, index) => <div key={`${artifact.path}-${index}`} className="break-all font-mono text-slate-400">{artifact.componentId ?? "component"} · {artifact.status ?? "unknown"} · {artifact.path ?? "path unavailable"} · expected {artifact.expectedSha256 ?? "not recorded"} · observed {artifact.actualSha256 ?? "not recorded"}</div>)}</div>}

      <div className="mt-4 flex flex-wrap gap-2">
        {evidenceLinks.map(item => item.external ? <a key={item.id} href={item.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] font-mono text-cyan-200 hover:border-cyan-400" data-testid={`link-install-evidence-${item.id}`}><ExternalLink className="h-3 w-3" />{item.label} · {item.id}</a> : <Link key={item.id} href={item.href} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] font-mono text-cyan-200 hover:border-cyan-400" data-testid={`link-install-evidence-${item.id}`}><ExternalLink className="h-3 w-3" />{item.label} · {item.id}</Link>)}
      </div>
      <div className="mt-4 flex gap-2 text-[10px] leading-relaxed text-amber-200"><ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /><p>CMMC observations and linked surfaces are evidence navigation, not a certification or assessment result. Integrity receipts are not signed attestations unless a real signature is supplied and verified. Guardian Posse IP and package materials remain subject to their applicable license and rights notices; operational evidence may or may not require updates / revision as operational data arrives.</p></div>
    </section>
  );
}