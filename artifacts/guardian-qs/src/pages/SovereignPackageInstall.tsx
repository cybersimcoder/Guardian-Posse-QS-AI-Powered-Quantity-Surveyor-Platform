import React, { useState, useEffect, useMemo } from "react";
import {
  useSovereignManifest,
  useSovereignProviders,
  useUpdateProvider,
  useTestProvider,
  useDeleteProvider,
  useGeneratePlan,
  useCreateExecution,
  useCancelExecution,
  useExecutionRun,
  useExecutionRuns,
  ProviderConfig,
  PlanResponse,
   ExecutionRun,
   NetworkingPlan
} from "@/hooks/use-sovereign-package";
import { getComponentSupport, resolveComponentDependencyClosure } from "@/hooks/use-sovereign-package";
import {
  Loader2, ShieldCheck, Key, Activity,
  Trash2, CheckCircle2, TerminalSquare, AlertTriangle,
  Cloud, EyeOff, Boxes, Check, RefreshCw, Play, Square,
  FileCheck2, Clock3, XCircle, CircleDot
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import DisciplineModelInstaller from "@/components/DisciplineModelInstaller";
import SovereignInstallationOverlook from "@/components/SovereignInstallationOverlook";

export default function SovereignPackageInstall() {
  const { toast } = useToast();
  const { data: manifest, isLoading: isManifestLoading, error: manifestError } = useSovereignManifest();
  const { data: providers, isLoading: isProvidersLoading, error: providersError } = useSovereignProviders();

  const [mode, setMode] = useState<"online" | "offline">("offline");
  const [selectedPlatform, setSelectedPlatform] = useState<string>("");
  const [selectedArch, setSelectedArch] = useState<string>("");
  const [requestedComponents, setRequestedComponents] = useState<string[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<string>("");
  const [selectedRegPacks, setSelectedRegPacks] = useState<string[]>([]);
  const [networkingMode, setNetworkingMode] = useState<"none" | "discovery" | "configure">("none");
  const [networkingTarget, setNetworkingTarget] = useState("");
  const [operatorApproved, setOperatorApproved] = useState(false);
  const [rollbackAcknowledged, setRollbackAcknowledged] = useState(false);
  const [secretReferenceValues, setSecretReferenceValues] = useState<Record<string, string>>({});
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const matrixEntry = manifest?.supportMatrix?.[`${selectedPlatform}/${selectedArch}`];
  const componentSupport = (component: NonNullable<typeof manifest>["components"][number]) =>
    manifest
      ? getComponentSupport(manifest, component, selectedPlatform, selectedArch)
      : { supported: false, mode: "unsupported" as const, detail: "Manifest unavailable" };
  const selectedComponents = useMemo(
    () => manifest ? resolveComponentDependencyClosure(manifest, requestedComponents) : [],
    [manifest, requestedComponents],
  );

  // Set defaults once manifest loads
  useEffect(() => {
    if (manifest && !selectedPlatform) {
      const p = manifest.platforms[0];
      if (p) {
        setSelectedPlatform(p.id);
        setSelectedArch(p.architectures[0] || "");
      }
      setRequestedComponents(manifest.components.filter(c => !c.optional).map(c => c.id));
    }
  }, [manifest, selectedPlatform]);

  // Keep required selections aligned with the exact target contract and remove
  // every incompatible selection, including required components.
  useEffect(() => {
    if (manifest && selectedPlatform && selectedArch) {
      setRequestedComponents(prev => {
        const supported = prev.filter(id => {
          const comp = manifest.components.find(c => c.id === id);
          return Boolean(comp && componentSupport(comp).supported);
        });
        for (const comp of manifest.components) {
          if (!comp.optional && componentSupport(comp).supported && !supported.includes(comp.id)) supported.push(comp.id);
        }
        return supported;
      });
    }
  }, [selectedPlatform, selectedArch, manifest]);

  const toggleComponent = (id: string) => {
    setRequestedComponents(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const toggleRegPack = (id: string) => {
    setSelectedRegPacks(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const generatePlan = useGeneratePlan();
  const createExecution = useCreateExecution();
  const cancelExecution = useCancelExecution();
  const executionRuns = useExecutionRuns();
  const activeExecution = useExecutionRun(activeRunId);
  const [plan, setPlan] = useState<PlanResponse | null>(null);

  // A reviewed scope is valid only for the exact governed inputs that produced it.
  useEffect(() => {
    setPlan(null);
  }, [
    mode, selectedPlatform, selectedArch, selectedComponents, selectedProvider,
    selectedRegPacks, networkingMode, networkingTarget, operatorApproved, rollbackAcknowledged,
  ]);

  useEffect(() => {
    if (!activeRunId && executionRuns.data?.[0]?.runId) {
      setActiveRunId(executionRuns.data[0].runId);
    }
  }, [activeRunId, executionRuns.data]);

  const handleGenerate = () => {
    if (mode === "online" && !selectedProvider) {
      toast({ title: "Provider Required", description: "Select an AI provider for online mode.", variant: "destructive" });
      return;
    }
    if (mode === "offline" && selectedRegPacks.length === 0) {
      toast({ title: "Regulation Pack Recommended", description: "Offline mode usually requires at least one regulation pack for compliance.", variant: "default" });
    }
    if (networkingMode === "configure" && (!networkingTarget.trim() || !operatorApproved || !rollbackAcknowledged)) {
      toast({
        title: "Network configuration approval required",
        description: "Approved configuration requires a specific target and both operator and rollback acknowledgements.",
        variant: "destructive",
      });
      return;
    }

    generatePlan.mutate({
      mode,
      selectedComponentIds: selectedComponents,
      target: { platform: selectedPlatform, architecture: selectedArch },
      provider: mode === "online" ? selectedProvider : undefined,
      regulationPacks: mode === "offline" ? selectedRegPacks : undefined,
      networking: {
        mode: networkingMode,
        ...(networkingMode === "configure" ? {
          target: networkingTarget.trim(),
          operatorAcknowledged: operatorApproved,
          rollbackAcknowledged,
        } : {}),
      },
    }, {
      onSuccess: (data) => {
        setPlan(data);
        setSecretReferenceValues(Object.fromEntries(data.secretReferences.map(reference => [reference, ""])));
        toast({ title: "Execution scope validated", description: "Review the exact selected scope before starting the governed installer." });
      },
      onError: (err) => {
        toast({ title: "Error", description: err.message, variant: "destructive" });
      }
    });
  };

  const handleExecute = () => {
    if (!plan) return;
    const missingReference = plan.secretReferences.find(reference => !secretReferenceValues[reference]?.trim());
    if (missingReference) {
      toast({
        title: "Reference required",
        description: `Supply an approved vault/KMS/environment reference for ${missingReference}.`,
        variant: "destructive",
      });
      return;
    }
    createExecution.mutate({
      mode,
      selectedComponentIds: selectedComponents,
      target: { platform: selectedPlatform, architecture: selectedArch },
      provider: mode === "online" ? selectedProvider : undefined,
      regulationPacks: mode === "offline" ? selectedRegPacks : undefined,
      networking: {
        mode: networkingMode,
        ...(networkingMode === "configure" ? {
          target: networkingTarget.trim(),
          operatorAcknowledged: operatorApproved,
          rollbackAcknowledged,
        } : {}),
      },
      secretReferences: secretReferenceValues,
      planDigest: plan.planDigest,
    }, {
      onSuccess: run => {
        setActiveRunId(run.runId);
        toast({ title: "Installation started", description: "The authenticated hub is executing the exact approved scope." });
      },
      onError: error => toast({ title: "Execution rejected", description: error.message, variant: "destructive" }),
    });
  };

  const run = activeExecution.data ?? executionRuns.data?.find(item => item.runId === activeRunId) ?? null;

  if (isManifestLoading || isProvidersLoading) {
    return (
      <div className="flex h-[100dvh] items-center justify-center bg-[#0a0a0f] text-slate-400">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (manifestError || providersError) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-[#0a0a0f] text-slate-400 gap-4">
        <AlertTriangle className="h-10 w-10 text-red-500" />
        <h2 className="text-xl font-bold text-white">Initialization Error</h2>
        <p className="text-sm max-w-md text-center">{manifestError?.message || providersError?.message}</p>
      </div>
    );
  }

  if (!manifest) return null;

  // Merge manifest providers with config status
  const mergedProviders = manifest.providers.map(mp => {
    const configured = providers?.find(p => p.id === mp.id);
    return configured || { id: mp.id, isConfigured: false, model: mp.defaultModel, status: "untested" as const };
  });

  return (
    <div className="min-h-[100dvh] bg-[#0a0a0f] text-slate-100 font-sans pb-20">
      <div className="max-w-6xl mx-auto px-6 py-10">
        
        <header className="mb-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-sans font-semibold italic text-emerald-500 tracking-widest uppercase">
              GP-NP-124 · Sovereign Hub
            </span>
          </div>
          <h1 className="text-3xl font-display font-bold text-white mb-2">Sovereign Installer</h1>
          <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
            Select, review, and execute a governed deployment package on this authenticated hub. Every executed component is bound to the durable receipt.
          </p>
        </header>
        <SovereignInstallationOverlook
          manifest={manifest}
          plan={plan}
          run={run}
          selectedComponentIds={selectedComponents}
          target={{ platform: selectedPlatform, architecture: selectedArch }}
          networking={{ mode: networkingMode, target: networkingTarget || undefined }}
          secretReferences={secretReferenceValues}
        />

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column - Configuration */}
          <div className="lg:col-span-2 space-y-8">
            
            {/* Mode Selection */}
            <section className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
              <h2 className="text-xs font-sans font-semibold text-slate-500 uppercase tracking-widest mb-4">Deployment Mode</h2>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => { setMode("offline"); setPlan(null); }}
                  className={cn(
                    "relative flex flex-col items-start p-4 rounded-lg border text-left transition-all",
                    mode === "offline" 
                      ? "border-emerald-500/50 bg-emerald-500/10 hover-lift" 
                      : "border-[#2a2a3a] bg-[#0a0a0f] hover:border-slate-600/50"
                  )}
                >
                  <EyeOff className={cn("h-5 w-5 mb-3", mode === "offline" ? "text-emerald-400" : "text-slate-500")} />
                  <span className={cn("font-medium text-sm mb-1", mode === "offline" ? "text-emerald-300" : "text-slate-300")}>Offline / Air-Gapped</span>
                  <span className="text-xs text-slate-500">Modelfile/context is default and true LoRA only on approved supported hardware/data.</span>
                  {mode === "offline" && <CheckCircle2 className="absolute top-4 right-4 h-4 w-4 text-emerald-500" />}
                </button>
                <button
                  onClick={() => { setMode("online"); setPlan(null); }}
                  className={cn(
                    "relative flex flex-col items-start p-4 rounded-lg border text-left transition-all",
                    mode === "online" 
                      ? "border-blue-500/50 bg-blue-500/10 hover-lift" 
                      : "border-[#2a2a3a] bg-[#0a0a0f] hover:border-slate-600/50"
                  )}
                >
                  <Cloud className={cn("h-5 w-5 mb-3", mode === "online" ? "text-blue-400" : "text-slate-500")} />
                  <span className={cn("font-medium text-sm mb-1", mode === "online" ? "text-blue-300" : "text-slate-300")}>Online / Connected</span>
                  <span className="text-xs text-slate-500">Connect to external AI providers with telemetry and continuous updates.</span>
                  {mode === "online" && <CheckCircle2 className="absolute top-4 right-4 h-4 w-4 text-blue-500" />}
                </button>
              </div>
            </section>

            {/* Target Environment */}
            <section className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
              <h2 className="text-xs font-sans font-semibold text-slate-500 uppercase tracking-widest mb-4">Target Environment</h2>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-[13px] font-sans font-medium text-slate-400 mb-2">Platform</label>
                  <div className="flex gap-2">
                    {manifest.platforms.map(p => (
                      <button
                        key={p.id}
                        onClick={() => { setSelectedPlatform(p.id); setSelectedArch(p.architectures[0] || ""); setPlan(null); }}
                        className={cn(
                          "px-4 py-2 rounded-lg border text-sm font-medium transition-colors",
                          selectedPlatform === p.id ? "bg-slate-800 border-slate-600 text-white" : "bg-[#0a0a0f] border-[#2a2a3a] text-slate-400 hover:border-slate-600"
                        )}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[13px] font-sans font-medium text-slate-400 mb-2">Architecture</label>
                  <div className="flex gap-2">
                    {manifest.platforms.find(p => p.id === selectedPlatform)?.architectures.map(a => (
                      <button
                        key={a}
                        onClick={() => { setSelectedArch(a); setPlan(null); }}
                        className={cn(
                          "px-4 py-2 rounded-lg border text-sm font-medium transition-colors",
                          selectedArch === a ? "bg-slate-800 border-slate-600 text-white" : "bg-[#0a0a0f] border-[#2a2a3a] text-slate-400 hover:border-slate-600"
                        )}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Governed Networking */}
            <section className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
              <h2 className="text-xs font-sans font-semibold text-slate-500 uppercase tracking-widest mb-2">Governed Networking</h2>
              <p className="text-xs text-slate-500 mb-4">Networking is separately governed. Package installation does not establish pairing or service readiness.</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  { id: "none" as const, title: "None / Default", detail: "No network discovery or configuration is requested." },
                  { id: "discovery" as const, title: "Read-only discovery", detail: "Inspect approved-visible network state only; no changes." },
                  { id: "configure" as const, title: "Approved configuration", detail: "Apply a bounded change only after target and acknowledgements." },
                ].map(option => (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`button-networking-${option.id}`}
                    aria-pressed={networkingMode === option.id}
                    onClick={() => setNetworkingMode(option.id)}
                    className={cn(
                      "relative flex flex-col items-start p-3 rounded-lg border text-left transition-colors",
                      networkingMode === option.id ? "border-cyan-500/50 bg-cyan-500/10" : "border-[#2a2a3a] bg-[#0a0a0f] hover:border-slate-600/50",
                    )}
                  >
                    <span className={cn("text-sm font-medium mb-1", networkingMode === option.id ? "text-cyan-200" : "text-slate-300")}>{option.title}</span>
                    <span className="text-[11px] text-slate-500 leading-relaxed">{option.detail}</span>
                    {networkingMode === option.id && <CheckCircle2 className="absolute top-3 right-3 h-4 w-4 text-cyan-400" />}
                  </button>
                ))}
              </div>
              {networkingMode === "configure" && (
                <div className="mt-4 space-y-3 rounded-lg border border-amber-500/25 bg-amber-500/5 p-4">
                  <div>
                    <label htmlFor="networking-target" className="block text-[13px] font-medium text-slate-300 mb-1.5">Specific configuration target</label>
                    <input
                      id="networking-target"
                      data-testid="input-networking-target"
                      value={networkingTarget}
                      onChange={event => setNetworkingTarget(event.target.value)}
                      placeholder="e.g. edge-gateway-07 / 10.40.8.12"
                      className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                  <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                    <input data-testid="input-operator-approved" type="checkbox" checked={operatorApproved} onChange={event => setOperatorApproved(event.target.checked)} className="mt-0.5 accent-cyan-400" />
                    <span>I am the authorized operator and approve this specific network configuration target.</span>
                  </label>
                  <label className="flex items-start gap-2 text-xs text-slate-300 cursor-pointer">
                    <input data-testid="input-rollback-acknowledged" type="checkbox" checked={rollbackAcknowledged} onChange={event => setRollbackAcknowledged(event.target.checked)} className="mt-0.5 accent-cyan-400" />
                    <span>I acknowledge the rollback procedure and accept responsibility for restoring the prior configuration.</span>
                  </label>
                </div>
              )}
            </section>

            {/* Dynamic Section based on Mode */}
            {mode === "online" ? (
              <section className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
                <h2 className="text-xs font-sans font-semibold text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <Key className="h-4 w-4" /> Provider Configuration
                </h2>
                <div className="space-y-4">
                  {mergedProviders.map(p => (
                    <ProviderConfigCard key={p.id} provider={p} manifestProviders={manifest.providers} isSelected={selectedProvider === p.id} onSelect={() => { setSelectedProvider(p.id); setPlan(null); }} />
                  ))}
                </div>
              </section>
            ) : (
              <section className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
                <h2 className="text-xs font-sans font-semibold text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" /> Regulation Packs
                </h2>
                <p className="text-xs text-slate-500 mb-4">Select the compliance baselines to enforce on the offline deployment. The generated Modelfile will embed these constraints.</p>
                <div className="space-y-2">
                  {manifest.regulationPacks.map(rp => (
                    <button
                      key={rp.id}
                      onClick={() => { toggleRegPack(rp.id); setPlan(null); }}
                      className={cn(
                        "w-full flex items-center gap-3 p-3 rounded-lg border text-left transition-colors",
                        selectedRegPacks.includes(rp.id) ? "bg-emerald-500/10 border-emerald-500/30" : "bg-[#0a0a0f] border-[#2a2a3a] hover:border-slate-600/50"
                      )}
                    >
                      <div className={cn("h-4 w-4 rounded flex items-center justify-center border", selectedRegPacks.includes(rp.id) ? "bg-emerald-500 border-emerald-500" : "border-slate-600")}>
                        {selectedRegPacks.includes(rp.id) && <Check className="h-3 w-3 text-[#0a0a0f]" />}
                      </div>
                      <div>
                        <div className={cn("text-sm font-medium", selectedRegPacks.includes(rp.id) ? "text-emerald-400" : "text-slate-300")}>{rp.name}</div>
                        <div className="text-xs text-slate-500">{rp.description}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Components Selection */}
            <section className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6">
              <h2 className="text-xs font-sans font-semibold text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Boxes className="h-4 w-4" /> Subsystem Components
              </h2>
              <p className="mb-4 text-xs leading-relaxed text-slate-500">
                Selecting a component automatically includes its complete required package chain. Auto-selected dependencies remain checked while another selected component requires them.
              </p>
              {matrixEntry && (
                <div className="mb-4 rounded-lg border border-blue-500/20 bg-blue-500/5 px-3 py-2 text-[11px] leading-relaxed text-blue-200/80">
                  {matrixEntry.detail}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {manifest.components.map(c => {
                  const support = componentSupport(c);
                  const isCompatible = support.supported;

                  const isSelected = selectedComponents.includes(c.id);
                  const isRequested = requestedComponents.includes(c.id);
                  const requiredBy = manifest.components.filter(parent =>
                    requestedComponents.includes(parent.id) &&
                    parent.id !== c.id &&
                    resolveComponentDependencyClosure(manifest, [parent.id]).includes(c.id)
                  );
                  const depsMet = c.dependencies.every(d => selectedComponents.includes(d));
                  return (
                    <button
                      key={c.id}
                      data-testid={`component-${c.id}`}
                      aria-label={`${isSelected ? "Deselect" : "Select"} ${c.name}`}
                      disabled={!isCompatible}
                      onClick={() => { toggleComponent(c.id); setPlan(null); }}
                      className={cn(
                        "flex items-start gap-3 p-3 rounded-lg border text-left transition-colors",
                        !isCompatible ? "opacity-50 cursor-not-allowed bg-[#050508] border-[#1a1a25]" :
                        isSelected ? "bg-slate-800/50 border-slate-600" : "bg-[#0a0a0f] border-[#2a2a3a] hover:border-slate-600/50"
                      )}
                    >
                      <div className={cn("mt-0.5 h-4 w-4 rounded flex shrink-0 items-center justify-center border", 
                        !isCompatible ? "border-slate-800" :
                        isSelected ? "bg-slate-400 border-slate-400" : "border-slate-600")}>
                        {isSelected && <Check className={cn("h-3 w-3", !isCompatible ? "text-slate-500" : "text-[#0a0a0f]")} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <span className={cn("text-sm font-medium truncate", !isCompatible ? "text-slate-500" : isSelected ? "text-white" : "text-slate-300")}>{c.name}</span>
                          <span className="text-[10px] font-mono text-slate-500 shrink-0">v{c.version}</span>
                        </div>
                        <p className="text-xs text-slate-500 line-clamp-2">{c.description}</p>
                        <div className={cn(
                          "mt-1 text-[10px] font-mono uppercase tracking-wide",
                          support.mode === "shared-runtime" ? "text-emerald-400/80"
                            : support.mode === "native-service" ? "text-cyan-300/80"
                            : support.mode === "native-package" ? "text-violet-300/80"
                            : support.mode === "separate-desktop" ? "text-blue-300/80"
                              : support.mode === "staged" ? "text-amber-400/80"
                                : "text-red-400/80",
                        )}>
                          {support.mode === "shared-runtime" ? "Shared runtime"
                            : support.mode === "native-service" ? "Native service package"
                            : support.mode === "native-package" ? "Native package"
                            : support.mode === "separate-desktop" ? "Desktop package"
                              : support.mode === "staged" ? "Stage only"
                                : "Unavailable"}
                        </div>
                        
                        {!isCompatible && (
                          <div className="text-[10px] text-red-400/80 mt-1 flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" /> {support.detail}
                          </div>
                        )}
                        {isCompatible && !depsMet && !isSelected && c.dependencies.length > 0 && (
                          <div className="text-[10px] text-amber-500/80 mt-1 flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" /> Requires: {c.dependencies.join(", ")}
                          </div>
                        )}
                        {isCompatible && isSelected && requiredBy.length > 0 && !isRequested && (
                          <div className="text-[10px] text-cyan-300/80 mt-1 flex items-center gap-1" data-testid={`required-by-${c.id}`}>
                            <CheckCircle2 className="h-3 w-3" /> Auto-selected · required by {requiredBy.map(parent => parent.name).join(", ")}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Column - Summary & Action */}
          <div className="space-y-6">
            <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-6 sticky top-6">
              <h2 className="text-xs font-sans font-semibold text-slate-500 uppercase tracking-widest mb-4">Deployment Summary</h2>
              
              <div className="space-y-4 text-sm mb-6">
                <div className="flex justify-between border-b border-[#2a2a3a] pb-2">
                  <span className="text-slate-500">Mode</span>
                  <span className={cn("font-medium", mode === "offline" ? "text-emerald-400" : "text-blue-400")}>
                    {mode === "offline" ? "Offline" : "Online"}
                  </span>
                </div>
                <div className="flex justify-between border-b border-[#2a2a3a] pb-2">
                  <span className="text-slate-500">Target</span>
                  <span className="text-slate-300 font-mono">{selectedPlatform}_{selectedArch}</span>
                </div>
                <div className="flex justify-between border-b border-[#2a2a3a] pb-2">
                  <span className="text-slate-500">Components</span>
                  <span className="text-slate-300">{selectedComponents.length} selected</span>
                </div>
                <div className="flex justify-between border-b border-[#2a2a3a] pb-2 gap-3">
                  <span className="text-slate-500">Networking</span>
                  <span data-testid="text-networking-summary" className="text-cyan-200 text-right">
                    {networkingMode === "none" ? "None / default" : networkingMode === "discovery" ? "Read-only discovery" : "Approved configuration"}
                  </span>
                </div>
                {networkingMode === "configure" && (
                  <div className="flex justify-between border-b border-[#2a2a3a] pb-2 gap-3">
                    <span className="text-slate-500">Network target</span>
                    <span className="text-slate-300 font-mono text-right break-all">{networkingTarget || "Required"}</span>
                  </div>
                )}
                {mode === "online" && (
                  <div className="flex justify-between border-b border-[#2a2a3a] pb-2">
                    <span className="text-slate-500">Provider</span>
                    <span className="text-slate-300">{selectedProvider || "None"}</span>
                  </div>
                )}
                {mode === "offline" && (
                  <div className="flex justify-between border-b border-[#2a2a3a] pb-2">
                    <span className="text-slate-500">Regulation Packs</span>
                    <span className="text-slate-300">{selectedRegPacks.length} active</span>
                  </div>
                )}
              </div>

              {!plan ? (
                <div className="space-y-4">
                  <button
                    onClick={handleGenerate}
                    data-testid="button-review-execution-scope"
                    disabled={generatePlan.isPending || (mode === "online" && !selectedProvider) || (networkingMode === "configure" && (!networkingTarget.trim() || !operatorApproved || !rollbackAcknowledged))}
                    className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-emerald-950 font-bold py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {generatePlan.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileCheck2 className="h-5 w-5" />}
                    Review Execution Scope
                  </button>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    This validates selection and dependencies only. Nothing is installed until you review the exact scope and start execution.
                  </p>
                  {run && (
                    <ExecutionRunPanel
                      run={run}
                      isRefreshing={activeExecution.isFetching}
                      isCancelling={cancelExecution.isPending}
                      onCancel={() => cancelExecution.mutate(run.runId, {
                        onSuccess: updated => {
                          setActiveRunId(updated.runId);
                          toast({ title: "Cancellation requested", description: "The hub will stop at the process boundary and preserve a receipt." });
                        },
                        onError: error => toast({ title: "Cancellation failed", description: error.message, variant: "destructive" }),
                      })}
                    />
                  )}
                </div>
              ) : (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
                  <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                    <div className="flex items-center gap-2 text-blue-300 text-sm font-medium mb-1">
                      <FileCheck2 className="h-4 w-4" /> Scope validated — not installed
                    </div>
                    <div className="text-xs text-blue-300/80 mb-2 leading-tight">
                      The server recomputed this dependency closure from manifest {plan.manifestVersion}. Starting the run will revalidate it again.
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 truncate">
                      Scope digest: {plan.planDigest}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-400 mb-2">Exact Execution Scope</div>
                    <div className="space-y-1.5">
                      {plan.selectedComponents.map(component => {
                        const dependency = !selectedComponents.includes(component.id);
                        const manifestComponent = manifest.components.find(item => item.id === component.id);
                        const support = manifestComponent ? componentSupport(manifestComponent) : null;
                        const stagedRequired = support?.mode === "staged" || support?.mode === "separate-desktop";
                        return (
                          <div key={component.id} className="p-2.5 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-slate-200">{component.name}</span>
                              <span className={cn(
                                "text-[9px] font-mono px-1.5 py-0.5 rounded uppercase",
                                support?.mode === "native-service" ? "bg-cyan-500/15 text-cyan-300" : stagedRequired ? "bg-amber-500/15 text-amber-400" : dependency ? "bg-blue-500/15 text-blue-300" : "bg-emerald-500/15 text-emerald-400",
                              )}>
                                 {support?.mode === "native-service" ? "native-service" : stagedRequired ? "staged-required" : dependency ? "dependency" : "selected"}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono mt-1">{component.id}</div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-2 text-[11px] text-slate-500">
                      Optional components not listed above will not be installed or staged.
                    </div>
                  </div>

                  <NetworkingDetails networking={plan.networking ?? {
                    mode: networkingMode,
                    ...(networkingMode === "configure" ? { target: networkingTarget, operatorAcknowledged: operatorApproved, rollbackAcknowledged } : {}),
                  }} />
                  <div data-testid="text-plan-readiness" className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-[11px] leading-relaxed text-amber-200">
                    <span className="font-medium">Package readiness: {plan.readiness.status}</span> — {plan.readiness.detail}. Installation is not evidence of service readiness.
                  </div>

                  <section
                    data-testid="gp-meza-critical-evidence"
                    aria-labelledby="gp-meza-evidence-heading"
                    className="rounded-xl border border-cyan-500/25 bg-cyan-500/[0.06] p-3"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <h3 id="gp-meza-evidence-heading" className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                          GP‑MEZA critical demonstration
                        </h3>
                        <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                          Deterministic local-build evidence only. It does not establish target readiness, certification, compliance, or filing status.
                        </p>
                      </div>
                      <span className={cn(
                        "shrink-0 rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-wide",
                        plan.criticalDemonstration.passed
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-red-500/15 text-red-300",
                      )}>
                        {plan.criticalDemonstration.passed ? "4 / 4 pass" : "not ready"}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {plan.criticalDemonstration.receipts.map(receipt => (
                        <div key={receipt.candidateId} className="rounded-lg border border-white/[0.07] bg-[#090b10] p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold text-slate-200">{receipt.candidateId}</span>
                            <span className="text-[9px] font-mono text-emerald-300">{receipt.decision}</span>
                          </div>
                          <div className="mt-1 truncate font-mono text-[8px] text-slate-600" title={receipt.receiptHash}>
                            {receipt.receiptHash}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-2 text-[9px] text-slate-500">
                      <span>{plan.criticalDemonstration.evidenceClass}</span>
                      <span className="truncate font-mono" title={plan.criticalDemonstration.reportHash}>
                        receipt {plan.criticalDemonstration.reportHash.slice(0, 12)}…
                      </span>
                    </div>
                  </section>

                  {plan.secretReferences.length > 0 && (
                    <div>
                      <div className="text-xs font-medium text-slate-400 mb-2">Approved Secret References</div>
                      <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg mb-2 text-[11px] leading-relaxed text-blue-300">
                        Supply vault/KMS/environment references only. Raw secret values are rejected and are never stored in logs or receipts.
                      </div>
                      <div className="space-y-2">
                        {plan.secretReferences.map(reference => (
                          <label key={reference} className="block">
                            <span className="block text-[10px] font-mono text-amber-400/80 mb-1">{reference}</span>
                            <input
                              value={secretReferenceValues[reference] ?? ""}
                              onChange={event => setSecretReferenceValues(current => ({ ...current, [reference]: event.target.value }))}
                              placeholder={`vault://customer/${reference.toLowerCase()}`}
                              className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-xs font-mono text-white placeholder-slate-700 focus:outline-none focus:border-blue-500"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {mode === "online" ? (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-300 leading-relaxed">
                      Online mode remains plan-only because no safe managed hub executor is mapped. Switch to Offline / Air-Gapped to execute the governed local runner.
                    </div>
                  ) : (
                    <button
                      onClick={handleExecute}
                      disabled={createExecution.isPending || run?.state === "queued" || run?.state === "running"}
                      className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-emerald-950 font-bold py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {createExecution.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5" />}
                      Execute Selected Package
                    </button>
                  )}

                  {run && (
                    <ExecutionRunPanel
                      run={run}
                      isRefreshing={activeExecution.isFetching}
                      isCancelling={cancelExecution.isPending}
                      onCancel={() => cancelExecution.mutate(run.runId, {
                        onSuccess: updated => {
                          setActiveRunId(updated.runId);
                          toast({ title: "Cancellation requested", description: "The hub will stop at the process boundary and preserve a receipt." });
                        },
                        onError: error => toast({ title: "Cancellation failed", description: error.message, variant: "destructive" }),
                      })}
                    />
                  )}

                  {((Array.isArray(plan.requiredSettings) ? plan.requiredSettings.length > 0 : Object.keys(plan.requiredSettings || {}).length > 0)) && (
                    <div>
                      <div className="text-xs font-medium text-slate-400 mb-1">Runtime Settings</div>
                      <ul className="text-xs text-slate-500 space-y-1 list-disc list-inside">
                        {Array.isArray(plan.requiredSettings) ? plan.requiredSettings.map((setting, index) => (
                          <li key={`req-${index}`} className="font-mono text-slate-300">{setting}</li>
                        )) : Object.entries(plan.requiredSettings || {}).map(([key, value]) => (
                          <li key={key}>
                            <span className="font-mono text-slate-300">{key}</span> = <span className="font-mono">{value as string}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {plan.prerequisites.length > 0 && (
                    <details className="group">
                      <summary className="text-xs font-medium text-slate-400 cursor-pointer">Prerequisites</summary>
                      <ul className="text-xs text-slate-500 space-y-1 list-disc list-inside mt-2">
                        {plan.prerequisites.map((prerequisite, index) => <li key={index}>{prerequisite}</li>)}
                      </ul>
                    </details>
                  )}

                  <button
                    onClick={() => setPlan(null)}
                    disabled={run?.state === "queued" || run?.state === "running"}
                    className="w-full flex items-center justify-center gap-2 border border-[#2a2a3a] hover:bg-[#2a2a3a]/50 text-slate-300 font-medium py-2 rounded-lg transition-colors text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Modify Configuration
                  </button>
                </div>
              )}
            </div>
          </div>

        </div>

        <div className="mt-10">
          <DisciplineModelInstaller
            manifest={manifest}
            packageMode={mode}
            target={{ platform: selectedPlatform, architecture: selectedArch }}
          />
        </div>
      </div>
    </div>
  );
}

function ExecutionRunPanel({
  run,
  isRefreshing,
  isCancelling,
  onCancel,
}: {
  run: ExecutionRun;
  isRefreshing: boolean;
  isCancelling: boolean;
  onCancel: () => void;
}) {
  const active = run.state === "queued" || run.state === "running";
  const stateTone = run.state === "completed"
    ? "text-emerald-300 bg-emerald-500/15 border-emerald-500/30"
    : run.state === "failed"
      ? "text-red-300 bg-red-500/15 border-red-500/30"
      : run.state === "cancelled"
        ? "text-slate-300 bg-slate-500/15 border-slate-500/30"
        : "text-blue-300 bg-blue-500/15 border-blue-500/30";
  const installerReceipt = run.receipt?.installerReceipt as Record<string, any> | null | undefined;
  const probes = Array.isArray(installerReceipt?.readinessProbes) ? installerReceipt.readinessProbes : [];
  const receiptNetworking = (run.networking ?? installerReceipt?.networking ?? run.receipt?.networking ?? { mode: "none" }) as NetworkingPlan;
  const receiptReadiness = (installerReceipt?.readiness ?? run.receipt?.readiness) as { status?: string; detail?: string } | undefined;

  return (
    <div className="border border-[#2a2a3a] rounded-xl overflow-hidden bg-[#0a0a0f]">
      <div className="p-3 border-b border-[#2a2a3a] flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className={cn("h-4 w-4", active ? "text-blue-400 animate-pulse" : "text-slate-400")} />
            <span className="text-sm font-medium text-white">Installation Run</span>
            {isRefreshing && <RefreshCw className="h-3 w-3 text-slate-500 animate-spin" />}
          </div>
          <div className="text-[10px] text-slate-600 font-mono mt-1 break-all">{run.runId}</div>
        </div>
        <span className={cn("text-[9px] font-mono px-2 py-1 rounded border uppercase", stateTone)}>{run.state}</span>
      </div>

      <div className="p-3 space-y-3">
        <NetworkingDetails networking={receiptNetworking} receipt />
        {receiptReadiness && (
          <div data-testid="text-receipt-readiness" className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-[11px] text-amber-200">
            Receipt readiness: {receiptReadiness.status ?? "not established"}{receiptReadiness.detail ? ` — ${receiptReadiness.detail}` : ""}
          </div>
        )}
        <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-[11px] text-amber-200 leading-relaxed">
          Installation status is not service readiness. Pairing and readiness are reported independently when the governed target supplies evidence.
        </div>
        <div className="space-y-1.5">
          {run.components.map(component => {
            const statusTone = component.status === "installed"
              ? "text-emerald-400 bg-emerald-500/15"
              : component.status === "failed"
                ? "text-red-400 bg-red-500/15"
                : component.status === "running"
                  ? "text-blue-300 bg-blue-500/15"
                  : component.status === "staged"
                    ? "text-amber-400 bg-amber-500/15"
                    : "text-slate-400 bg-slate-500/10";
            return (
              <div key={component.id} className="border border-[#20202c] rounded-lg p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {component.status === "installed" ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                      : component.status === "failed" ? <XCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                        : component.status === "running" ? <Loader2 className="h-3.5 w-3.5 text-blue-400 animate-spin shrink-0" />
                          : component.status === "queued" ? <Clock3 className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                            : <CircleDot className="h-3.5 w-3.5 text-amber-400 shrink-0" />}
                    <span className="text-xs font-medium text-slate-200 truncate">{component.name}</span>
                  </div>
                  <span className={cn("text-[9px] font-mono uppercase px-1.5 py-0.5 rounded shrink-0", statusTone)}>
                    {component.status}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500 mt-1 leading-relaxed">{component.detail}</div>
              </div>
            );
          })}
        </div>

        {probes.length > 0 && (
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-500 mb-1.5">Readiness Probes</div>
            <div className="space-y-1">
              {probes.map((probe: any, index: number) => (
                <div key={`${probe.componentId ?? "probe"}-${index}`} className="flex items-start gap-2 text-[10px] border border-[#20202c] rounded p-2">
                  {probe.ready ? <CheckCircle2 className="h-3 w-3 text-emerald-400 mt-0.5 shrink-0" /> : <AlertTriangle className="h-3 w-3 text-amber-400 mt-0.5 shrink-0" />}
                  <div>
                    <span className="font-mono text-slate-300">{probe.componentId}</span>
                    <div className="text-slate-500">{probe.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-slate-500 mb-1.5">
            <TerminalSquare className="h-3 w-3" /> Bounded Installer Log
          </div>
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words bg-[#050508] border border-[#20202c] rounded-lg p-2.5 text-[10px] leading-relaxed font-mono text-slate-400">
            {run.logs || (active ? "Waiting for governed installer output…" : "No installer output was recorded.")}
          </pre>
        </div>

        {run.error && (
          <div className="p-2.5 bg-red-500/10 border border-red-500/30 rounded-lg text-[11px] text-red-300 whitespace-pre-wrap">
            {run.error}
          </div>
        )}

        {run.receipt && (
          <details className="border border-emerald-500/20 bg-emerald-500/5 rounded-lg">
            <summary className="cursor-pointer p-2.5 text-xs text-emerald-300 flex items-center gap-2">
              <FileCheck2 className="h-3.5 w-3.5" /> Inspect durable execution receipt
            </summary>
            <div className="px-2.5 pb-2.5">
              <div className="text-[10px] text-slate-500 font-mono mb-2 break-all">Scope: {run.scopeDigest}</div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words bg-[#050508] border border-[#20202c] rounded p-2 text-[9px] leading-relaxed font-mono text-slate-400">
                {JSON.stringify(run.receipt, null, 2)}
              </pre>
            </div>
          </details>
        )}

        {active && (
          <button
            onClick={onCancel}
            disabled={isCancelling || run.cancelRequested}
            className="w-full flex items-center justify-center gap-2 border border-red-500/30 hover:bg-red-500/10 text-red-300 font-medium py-2 rounded-lg transition-colors text-xs disabled:opacity-50"
          >
            {isCancelling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Square className="h-3.5 w-3.5" />}
            {run.cancelRequested ? "Cancellation Requested" : "Cancel Safely"}
          </button>
        )}
      </div>
    </div>
  );
}

function NetworkingDetails({ networking, receipt = false }: { networking: NetworkingPlan; receipt?: boolean }) {
  const modeLabel = networking.mode === "none"
    ? "None / default"
    : networking.mode === "discovery"
      ? "Read-only discovery"
      : "Approved configuration";
  return (
    <div data-testid={receipt ? "panel-receipt-networking" : "panel-plan-networking"} className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-3 space-y-1.5">
      <div className="text-[10px] uppercase tracking-wider text-cyan-300">{receipt ? "Receipt Networking & Pairing" : "Planned Networking & Pairing"}</div>
      <div className="text-xs text-slate-200">Mode: <span className="font-medium text-cyan-200">{modeLabel}</span></div>
      {networking.target && <div className="text-[11px] text-slate-400">Target: <span className="font-mono text-slate-200 break-all">{networking.target}</span></div>}
      {networking.mode === "configure" && (
        <div className="text-[11px] text-slate-400">Operator approval: {networking.operatorAcknowledged ? "acknowledged" : "not recorded"} · Rollback: {networking.rollbackAcknowledged ? "acknowledged" : "not recorded"}</div>
      )}
      {networking.detail && <div className="text-[11px] text-slate-400">{networking.detail}</div>}
      <div className="text-[11px] text-slate-400">Pairing: <span className="text-slate-200">{networking.pairing?.status ?? "not established"}</span>{networking.pairing?.detail ? ` — ${networking.pairing.detail}` : ""}</div>
      <div className="text-[11px] text-slate-400">Readiness: <span className="text-amber-200">{networking.readiness?.status ?? "not established"}</span>{networking.readiness?.detail ? ` — ${networking.readiness.detail}` : ""}</div>
    </div>
  );
}

function ProviderConfigCard({ 
  provider, 
  manifestProviders,
  isSelected,
  onSelect
}: { 
  provider: ProviderConfig; 
  manifestProviders: { id: string; name: string; defaultModel: string }[];
  isSelected: boolean;
  onSelect: () => void;
}) {
  const [isEditing, setIsEditing] = useState(!provider.isConfigured);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(provider.model || manifestProviders.find(p => p.id === provider.id)?.defaultModel || "");
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl || "");
  
  const update = useUpdateProvider();
  const test = useTestProvider();
  const remove = useDeleteProvider();
  const { toast } = useToast();

  const manifestData = manifestProviders.find(p => p.id === provider.id);
  if (!manifestData) return null;

  const handleSave = () => {
    if (!apiKey && !provider.isConfigured) {
      toast({ title: "API Key required", variant: "destructive" });
      return;
    }
    update.mutate({ provider: provider.id, data: { apiKey: apiKey || undefined, model, baseUrl } }, {
      onSuccess: () => {
        setIsEditing(false);
        setApiKey(""); // clear raw key immediately
        toast({ title: "Provider configured" });
      },
      onError: (err) => toast({ title: "Configuration failed", description: err.message, variant: "destructive" })
    });
  };

  const handleTest = (e: React.MouseEvent) => {
    e.stopPropagation();
    test.mutate(provider.id, {
      onSuccess: () => toast({ title: "Test passed", description: "Connection to provider verified." }),
      onError: (err) => toast({ title: "Test failed", description: err.message, variant: "destructive" })
    });
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    remove.mutate(provider.id, {
      onSuccess: () => toast({ title: "Provider cleared" })
    });
  };

  return (
    <div 
      className={cn(
        "rounded-lg border transition-all overflow-hidden",
        isSelected ? "border-blue-500/50 bg-blue-500/5" : "border-[#2a2a3a] bg-[#0a0a0f]",
        !isEditing && "cursor-pointer hover:border-slate-600/50"
      )}
      onClick={() => !isEditing && onSelect()}
    >
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={cn("w-4 h-4 rounded-full border flex items-center justify-center shrink-0", isSelected ? "border-blue-500 bg-blue-500" : "border-slate-600")}>
            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-[#0a0a0f]" />}
          </div>
          <div>
            <div className={cn("text-sm font-medium", isSelected ? "text-blue-300" : "text-slate-300")}>{manifestData.name}</div>
            <div className="text-xs text-slate-500 flex items-center gap-2">
              {provider.isConfigured ? (
                <>
                  <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3 text-emerald-500" /> Configured</span>
                  {provider.status === "ok" && <span className="text-emerald-500/70">· Tested</span>}
                  {provider.status === "error" && <span className="text-red-500/70">· Test Failed</span>}
                </>
              ) : (
                <span className="text-amber-500/70">Needs configuration</span>
              )}
            </div>
          </div>
        </div>
        
        {!isEditing && (
          <div className="flex items-center gap-2">
            {provider.isConfigured && (
              <>
                <button onClick={handleTest} disabled={test.isPending} className="p-1.5 text-slate-400 hover:text-blue-400 transition-colors" title="Test Connection">
                  {test.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}
                </button>
                <button onClick={(e) => { e.stopPropagation(); setIsEditing(true); }} className="text-xs text-slate-400 hover:text-white px-2 py-1 border border-transparent hover:border-[#2a2a3a] rounded transition-colors">
                  Edit
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {isEditing && (
        <div className="p-4 border-t border-[#2a2a3a] bg-[#161620] space-y-4">
          <div>
            <label className="block text-[13px] font-sans font-medium text-slate-400 mb-1.5">API Key</label>
            <input 
              type="password" 
              value={apiKey} 
              onChange={e => setApiKey(e.target.value)} 
              placeholder={provider.isConfigured ? "•••••••••••••••• (Leave blank to keep existing)" : "sk-..."}
              className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[13px] font-sans font-medium text-slate-400 mb-1.5">Model</label>
            <input 
              type="text" 
              value={model} 
              onChange={e => setModel(e.target.value)} 
              placeholder="e.g. gpt-4-turbo"
              className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-[13px] font-sans font-medium text-slate-400 mb-1.5">Base URL (Optional)</label>
            <input 
              type="text" 
              value={baseUrl} 
              onChange={e => setBaseUrl(e.target.value)} 
              placeholder="https://..."
              className="w-full bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex justify-between pt-2">
            {provider.isConfigured ? (
              <button onClick={handleRemove} className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 px-2 py-1">
                <Trash2 className="h-3 w-3" /> Remove
              </button>
            ) : <div />}
            <div className="flex gap-2">
              <button onClick={() => setIsEditing(false)} className="px-3 py-1.5 text-xs text-slate-400 hover:text-white transition-colors">Cancel</button>
              <button onClick={handleSave} disabled={update.isPending} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium rounded transition-colors flex items-center gap-2">
                {update.isPending && <Loader2 className="h-3 w-3 animate-spin" />} Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}