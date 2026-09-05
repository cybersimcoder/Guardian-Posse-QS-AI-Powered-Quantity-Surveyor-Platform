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
      <div className="flex h-[100dvh] items-center justify-center bg-background text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
      </div>
    );
  }

  if (manifestError || providersError) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-background text-muted-foreground gap-4">
        <AlertTriangle className="h-10 w-10 text-destructive" />
        <h2 className="text-xl font-bold text-foreground">Initialization Error</h2>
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
    <div className="min-h-[100dvh] bg-background text-foreground font-sans pb-20 relative overflow-hidden">
      {/* Background texture & gradient */}
      <div className="absolute inset-0 pointer-events-none stage-radial opacity-60 mix-blend-screen" />
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan-500/20 to-transparent" />

      <div className="max-w-6xl mx-auto px-6 py-10 relative z-10">

        <header className="mb-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" style={{ boxShadow: '0 0 10px rgba(52,211,153,0.5)' }} />
            <span className="text-xs font-sans font-semibold italic text-emerald-400 tracking-widest uppercase">
              GP-NP-124 · Sovereign Hub
            </span>
          </div>
          <h1 className="text-3xl font-display font-bold text-foreground mb-2 drop-shadow-sm">Sovereign Installer</h1>
          <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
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
            <section className="bg-card border border-border rounded-xl p-6 shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                <Cloud className="w-32 h-32" />
              </div>
              <h2 className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-widest mb-4 relative z-10">Deployment Mode</h2>
              <div className="grid grid-cols-2 gap-4 relative z-10">
                <button
                  onClick={() => { setMode("offline"); setPlan(null); }}
                  className={cn(
                    "relative flex flex-col items-start p-4 rounded-lg border text-left transition-all hover-lift motion-reduce:transition-none motion-reduce:hover:transform-none motion-reduce:hover:box-shadow-none",
                    mode === "offline"
                      ? "border-emerald-500/50 bg-emerald-500/10 shadow-[0_0_15px_rgba(52,211,153,0.1)]"
                      : "border-border bg-background hover:border-emerald-500/30"
                  )}
                >
                  <EyeOff className={cn("h-5 w-5 mb-3", mode === "offline" ? "text-emerald-400" : "text-muted-foreground")} />
                  <span className={cn("font-medium text-sm mb-1", mode === "offline" ? "text-emerald-300" : "text-foreground")}>Offline / Air-Gapped</span>
                  <span className="text-xs text-muted-foreground">Modelfile/context is default and true LoRA only on approved supported hardware/data.</span>
                  {mode === "offline" && <CheckCircle2 className="absolute top-4 right-4 h-4 w-4 text-emerald-400" />}
                </button>
                <button
                  onClick={() => { setMode("online"); setPlan(null); }}
                  className={cn(
                    "relative flex flex-col items-start p-4 rounded-lg border text-left transition-all hover-lift motion-reduce:transition-none motion-reduce:hover:transform-none motion-reduce:hover:box-shadow-none",
                    mode === "online"
                      ? "border-primary/50 bg-primary/10 shadow-[0_0_15px_rgba(0,229,255,0.1)]"
                      : "border-border bg-background hover:border-primary/30"
                  )}
                >
                  <Cloud className={cn("h-5 w-5 mb-3", mode === "online" ? "text-primary" : "text-muted-foreground")} />
                  <span className={cn("font-medium text-sm mb-1", mode === "online" ? "text-primary" : "text-foreground")}>Online / Connected</span>
                  <span className="text-xs text-muted-foreground">Connect to external AI providers with telemetry and continuous updates.</span>
                  {mode === "online" && <CheckCircle2 className="absolute top-4 right-4 h-4 w-4 text-primary" />}
                </button>
              </div>
            </section>

            {/* Target Environment */}
            <section className="bg-card border border-border rounded-xl p-6 shadow-sm">
              <h2 className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-widest mb-4">Target Environment</h2>
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-[13px] font-sans font-medium text-muted-foreground mb-2">Platform</label>
                  <div className="flex flex-wrap gap-2">
                    {manifest.platforms.map(p => (
                      <button
                        key={p.id}
                        onClick={() => { setSelectedPlatform(p.id); setSelectedArch(p.architectures[0] || ""); setPlan(null); }}
                        className={cn(
                          "px-4 py-2 rounded-lg border text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                          selectedPlatform === p.id ? "bg-muted border-foreground/30 text-foreground" : "bg-background border-border text-muted-foreground hover:border-foreground/30"
                        )}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[13px] font-sans font-medium text-muted-foreground mb-2">Architecture</label>
                  <div className="flex flex-wrap gap-2">
                    {manifest.platforms.find(p => p.id === selectedPlatform)?.architectures.map(a => (
                      <button
                        key={a}
                        onClick={() => { setSelectedArch(a); setPlan(null); }}
                        className={cn(
                          "px-4 py-2 rounded-lg border text-sm font-medium transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                          selectedArch === a ? "bg-muted border-foreground/30 text-foreground" : "bg-background border-border text-muted-foreground hover:border-foreground/30"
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
            <section className="bg-card border border-border rounded-xl p-6 shadow-sm">
              <h2 className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-widest mb-2">Governed Networking</h2>
              <p className="text-xs text-muted-foreground mb-4">Networking is separately governed. Package installation does not establish pairing or service readiness.</p>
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
                      "relative flex flex-col items-start p-3 rounded-lg border text-left transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      networkingMode === option.id ? "border-primary/50 bg-primary/10" : "border-border bg-background hover:border-border/80",
                    )}
                  >
                    <span className={cn("text-sm font-medium mb-1", networkingMode === option.id ? "text-primary" : "text-foreground")}>{option.title}</span>
                    <span className="text-[11px] text-muted-foreground leading-relaxed">{option.detail}</span>
                    {networkingMode === option.id && <CheckCircle2 className="absolute top-3 right-3 h-4 w-4 text-primary" />}
                  </button>
                ))}
              </div>
              {networkingMode === "configure" && (
                <div className="mt-4 space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4">
                  <div>
                    <label htmlFor="networking-target" className="block text-[13px] font-medium text-amber-500/80 mb-1.5">Specific configuration target</label>
                    <input
                      id="networking-target"
                      data-testid="input-networking-target"
                      value={networkingTarget}
                      onChange={event => setNetworkingTarget(event.target.value)}
                      placeholder="e.g. edge-gateway-07 / 10.40.8.12"
                      className="w-full bg-background border border-amber-500/30 rounded-lg px-3 py-2 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-amber-500/60"
                    />
                  </div>
                  <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
                    <input data-testid="input-operator-approved" type="checkbox" checked={operatorApproved} onChange={event => setOperatorApproved(event.target.checked)} className="mt-0.5 accent-amber-500" />
                    <span className="text-foreground">I am the authorized operator and approve this specific network configuration target.</span>
                  </label>
                  <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
                    <input data-testid="input-rollback-acknowledged" type="checkbox" checked={rollbackAcknowledged} onChange={event => setRollbackAcknowledged(event.target.checked)} className="mt-0.5 accent-amber-500" />
                    <span className="text-foreground">I acknowledge the rollback procedure and accept responsibility for restoring the prior configuration.</span>
                  </label>
                </div>
              )}
            </section>

            {/* Dynamic Section based on Mode */}
            {mode === "online" ? (
              <section className="bg-card border border-border rounded-xl p-6 shadow-sm">
                <h2 className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-2">
                  <Key className="h-4 w-4" /> Provider Configuration
                </h2>
                <div className="space-y-4">
                  {mergedProviders.map(p => (
                    <ProviderConfigCard key={p.id} provider={p} manifestProviders={manifest.providers} isSelected={selectedProvider === p.id} onSelect={() => { setSelectedProvider(p.id); setPlan(null); }} />
                  ))}
                </div>
              </section>
            ) : (
              <section className="bg-card border border-border rounded-xl p-6 shadow-sm">
                <h2 className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" /> Regulation Packs
                </h2>
                <p className="text-xs text-muted-foreground mb-4">Select the compliance baselines to enforce on the offline deployment. The generated Modelfile will embed these constraints.</p>
                <div className="space-y-2">
                  {manifest.regulationPacks.map(rp => (
                    <button
                      key={rp.id}
                      onClick={() => { toggleRegPack(rp.id); setPlan(null); }}
                      className={cn(
                        "w-full flex items-center gap-3 p-3 rounded-lg border text-left transition-colors hover-lift motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        selectedRegPacks.includes(rp.id) ? "bg-amber-500/10 border-amber-500/40" : "bg-background border-border hover:border-border/80"
                      )}
                    >
                      <div className={cn("h-4 w-4 rounded flex items-center justify-center border transition-colors motion-reduce:transition-none", selectedRegPacks.includes(rp.id) ? "bg-amber-500 border-amber-500 text-background" : "border-border text-transparent")}>
                        <Check className="h-3 w-3" />
                      </div>
                      <div>
                        <div className={cn("text-sm font-medium transition-colors motion-reduce:transition-none", selectedRegPacks.includes(rp.id) ? "text-amber-400" : "text-foreground")}>{rp.name}</div>
                        <div className="text-xs text-muted-foreground">{rp.description}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Components Selection */}
            <section className="bg-card border border-border rounded-xl p-6 shadow-sm">
              <h2 className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-widest mb-4 flex items-center gap-2">
                <Boxes className="h-4 w-4" /> Subsystem Components
              </h2>
              <p className="mb-4 text-xs leading-relaxed text-muted-foreground">
                Selecting a component automatically includes its complete required package chain. Auto-selected dependencies remain checked while another selected component requires them.
              </p>
              {matrixEntry && (
                <div className="mb-4 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-[11px] leading-relaxed text-primary/80">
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
                        "flex items-start gap-3 p-3 rounded-lg border text-left transition-colors hover-lift motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                        !isCompatible ? "opacity-50 cursor-not-allowed bg-muted border-border/50" :
                        isSelected ? "bg-muted border-foreground/30 shadow-[0_2px_10px_rgba(0,0,0,0.2)]" : "bg-background border-border hover:border-foreground/20"
                      )}
                    >
                      <div className={cn("mt-0.5 h-4 w-4 rounded flex shrink-0 items-center justify-center border transition-colors motion-reduce:transition-none",
                        !isCompatible ? "border-border/50" :
                        isSelected ? "bg-foreground text-background border-foreground" : "border-border text-transparent")}>
                        <Check className="h-3 w-3" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <span className={cn("text-sm font-medium truncate", !isCompatible ? "text-muted-foreground" : isSelected ? "text-foreground" : "text-foreground/90")}>{c.name}</span>
                          <span className="text-[10px] font-mono text-muted-foreground shrink-0">v{c.version}</span>
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-2">{c.description}</p>
                        <div className={cn(
                          "mt-1 text-[10px] font-mono uppercase tracking-wide",
                          support.mode === "shared-runtime" ? "text-emerald-400"
                            : support.mode === "native-service" ? "text-primary"
                            : support.mode === "native-package" ? "text-violet-400"
                            : support.mode === "separate-desktop" ? "text-blue-400"
                              : support.mode === "staged" ? "text-amber-400"
                                : "text-destructive",
                        )}>
                          {support.mode === "shared-runtime" ? "Shared runtime"
                            : support.mode === "native-service" ? "Native service package"
                            : support.mode === "native-package" ? "Native package"
                            : support.mode === "separate-desktop" ? "Desktop package"
                              : support.mode === "staged" ? "Stage only"
                                : "Unavailable"}
                        </div>

                        {!isCompatible && (
                          <div className="text-[10px] text-destructive mt-1 flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" /> {support.detail}
                          </div>
                        )}
                        {isCompatible && !depsMet && !isSelected && c.dependencies.length > 0 && (
                          <div className="text-[10px] text-amber-500 mt-1 flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" /> Requires: {c.dependencies.join(", ")}
                          </div>
                        )}
                        {isCompatible && isSelected && requiredBy.length > 0 && !isRequested && (
                          <div className="text-[10px] text-primary mt-1 flex items-center gap-1" data-testid={`required-by-${c.id}`}>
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
            <div className="bg-card border border-border rounded-xl p-6 sticky top-6 shadow-md">
              <h2 className="text-xs font-sans font-semibold text-muted-foreground uppercase tracking-widest mb-4">Deployment Summary</h2>

              <div className="space-y-4 text-sm mb-6">
                <div className="flex justify-between border-b border-border/50 pb-2">
                  <span className="text-muted-foreground">Mode</span>
                  <span className={cn("font-medium", mode === "offline" ? "text-emerald-400" : "text-primary")}>
                    {mode === "offline" ? "Offline" : "Online"}
                  </span>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-2">
                  <span className="text-muted-foreground">Target</span>
                  <span className="text-foreground font-mono">{selectedPlatform}_{selectedArch}</span>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-2">
                  <span className="text-muted-foreground">Components</span>
                  <span className="text-foreground">{selectedComponents.length} selected</span>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-2 gap-3">
                  <span className="text-muted-foreground">Networking</span>
                  <span data-testid="text-networking-summary" className="text-primary text-right font-medium">
                    {networkingMode === "none" ? "None / default" : networkingMode === "discovery" ? "Read-only discovery" : "Approved configuration"}
                  </span>
                </div>

                {plan && plan.secretReferences.length > 0 && (
                  <div className="border-b border-border/50 pb-4">
                    <span className="block text-muted-foreground mb-2">Required References</span>
                    <div className="space-y-2">
                      {plan.secretReferences.map(reference => (
                        <div key={reference}>
                          <label className="block text-[11px] font-mono text-muted-foreground mb-1">{reference}</label>
                          <input
                            type="password"
                            value={secretReferenceValues[reference] || ""}
                            onChange={(e) => setSecretReferenceValues(prev => ({ ...prev, [reference]: e.target.value }))}
                            className="w-full bg-background border border-border rounded px-2 py-1 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/50"
                            placeholder="Vault / KMS path or value"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {!plan ? (
                <button
                  onClick={handleGenerate}
                  disabled={generatePlan.isPending || selectedComponents.length === 0}
                  className="w-full py-3 rounded-lg bg-foreground hover:bg-foreground/90 text-background font-bold text-sm transition-colors motion-reduce:transition-none flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {generatePlan.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCheck2 className="h-4 w-4" />}
                  Generate Validation Plan
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-xs text-emerald-400 flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold mb-0.5">Plan Validated</div>
                      <div className="font-mono text-[10px] break-all opacity-80">{plan.planDigest}</div>
                    </div>
                  </div>

                  {run?.state === "running" ? (
                    <button
                      onClick={() => activeRunId && cancelExecution.mutate(activeRunId)}
                      disabled={cancelExecution.isPending}
                      className="w-full py-3 rounded-lg bg-destructive hover:bg-destructive/90 text-destructive-foreground font-bold text-sm transition-colors motion-reduce:transition-none flex items-center justify-center gap-2"
                    >
                      {cancelExecution.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4 fill-current" />}
                      Cancel Execution
                    </button>
                  ) : run?.state === "completed" ? (
                    <button
                      disabled
                      className="w-full py-3 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 font-bold text-sm flex items-center justify-center gap-2 cursor-default"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Executed Successfully
                    </button>
                  ) : (
                    <button
                      onClick={handleExecute}
                      disabled={createExecution.isPending || (plan.secretReferences.length > 0 && plan.secretReferences.some(ref => !secretReferenceValues[ref]?.trim()))}
                      className="w-full py-3 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-sm transition-colors motion-reduce:transition-none flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(0,229,255,0.3)] disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
                    >
                      {createExecution.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />}
                      Execute Plan
                    </button>
                  )}

                  {run?.state === "failed" && (
                    <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-lg text-xs text-destructive flex items-start gap-2 mt-3">
                      <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold mb-0.5">Execution Failed</div>
                        <div>{run.error || "An unknown error occurred during execution."}</div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Status Information */}
            <div className="bg-card border border-border rounded-xl p-5 shadow-sm">
               <h3 className="text-[11px] font-sans font-semibold text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-2">
                 <ShieldCheck className="h-3.5 w-3.5" /> Operational Status
               </h3>
               <div className="space-y-2 text-xs">
                 <div className="flex justify-between items-center py-1">
                   <span className="text-muted-foreground">Network Enclave</span>
                   <span className="text-emerald-400 flex items-center gap-1"><CircleDot className="h-3 w-3" /> Secured</span>
                 </div>
                 <div className="flex justify-between items-center py-1">
                   <span className="text-muted-foreground">Hub Identity</span>
                   <span className="text-emerald-400 flex items-center gap-1"><CircleDot className="h-3 w-3" /> Authenticated</span>
                 </div>
                 <div className="flex justify-between items-center py-1">
                   <span className="text-muted-foreground">Policy Engine</span>
                   <span className="text-emerald-400 flex items-center gap-1"><CircleDot className="h-3 w-3" /> Enforcing</span>
                 </div>
                 <div className="mt-4 pt-3 border-t border-border/50 text-[10px] text-muted-foreground leading-relaxed">
                   Changes to network mode or provider selection require a new plan generation to ensure compliance.
                 </div>
               </div>
            </div>
          </div>
        </div>
      </div>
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
  manifestProviders: { id: string, name: string, description?: string }[];
  isSelected: boolean;
  onSelect: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(provider.baseUrl || "");
  const [model, setModel] = useState(provider.model || "");
  const { toast } = useToast();

  const update = useUpdateProvider();
  const test = useTestProvider();
  const remove = useDeleteProvider();

  const manifestData = manifestProviders.find(p => p.id === provider.id) || { name: provider.id, description: "" };

  const handleSave = () => {
    if (!apiKey && !provider.isConfigured) {
      toast({ title: "API Key required", variant: "destructive" });
      return;
    }
    update.mutate({ provider: provider.id, data: {
        apiKey: apiKey || undefined,
        baseUrl: baseUrl || undefined,
        model: model
      }
    }, {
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
        "rounded-lg border transition-all motion-reduce:transition-none overflow-hidden",
        isSelected ? "border-primary/50 bg-primary/10 shadow-[0_0_10px_rgba(0,229,255,0.1)]" : "border-border bg-background",
        !isEditing && "cursor-pointer hover:border-primary/30"
      )}
      onClick={() => !isEditing && onSelect()}
    >
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={cn("w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors motion-reduce:transition-none", isSelected ? "border-primary bg-primary" : "border-muted-foreground")}>
            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-background" />}
          </div>
          <div>
            <div className={cn("text-sm font-medium transition-colors motion-reduce:transition-none", isSelected ? "text-primary" : "text-foreground")}>{manifestData.name}</div>
            <div className="text-xs text-muted-foreground flex items-center gap-2">
              {provider.isConfigured ? (
                <>
                  <span className="flex items-center gap-1 text-emerald-400"><CheckCircle2 className="h-3 w-3" /> Configured</span>
                  {provider.status === "ok" && <span className="text-emerald-400/70">· Tested</span>}
                  {provider.status === "error" && <span className="text-destructive/80">· Test Failed</span>}
                </>
              ) : (
                <span className="text-amber-500/80">Needs configuration</span>
              )}
            </div>
          </div>
        </div>

        {!isEditing && (
          <div className="flex items-center gap-2">
            {provider.isConfigured && (
              <>
                <button onClick={handleTest} disabled={test.isPending} className="p-1.5 text-muted-foreground hover:text-primary transition-colors motion-reduce:transition-none" title="Test Connection">
                  {test.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}
                </button>
                <button onClick={(e) => { e.stopPropagation(); setIsEditing(true); }} className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 border border-transparent hover:border-border rounded transition-colors motion-reduce:transition-none">
                  Edit
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {isEditing && (
        <div className="p-4 border-t border-border bg-muted/30 space-y-4">
          <div>
            <label className="block text-[13px] font-sans font-medium text-muted-foreground mb-1.5">API Key</label>
            <input
              type="password"
              value={apiKey}
              onChange={e => setApiKey(e.target.value)}
              placeholder={provider.isConfigured ? "•••••••••••••••• (Leave blank to keep existing)" : "sk-..."}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/50"
            />
          </div>
          <div>
            <label className="block text-[13px] font-sans font-medium text-muted-foreground mb-1.5">Model</label>
            <input
              type="text"
              value={model}
              onChange={e => setModel(e.target.value)}
              placeholder="e.g. gpt-4-turbo"
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/50"
            />
          </div>
          <div>
            <label className="block text-[13px] font-sans font-medium text-muted-foreground mb-1.5">Base URL (Optional)</label>
            <input
              type="text"
              value={baseUrl}
              onChange={e => setBaseUrl(e.target.value)}
              placeholder="https://..."
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder-muted-foreground focus:outline-none focus:border-primary/50"
            />
          </div>
          <div className="flex justify-between pt-2">
            {provider.isConfigured ? (
              <button onClick={handleRemove} className="text-xs text-destructive hover:text-destructive/80 flex items-center gap-1 px-2 py-1 transition-colors motion-reduce:transition-none">
                <Trash2 className="h-3 w-3" /> Remove
              </button>
            ) : <div />}
            <div className="flex gap-2">
              <button onClick={() => setIsEditing(false)} className="px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors motion-reduce:transition-none">Cancel</button>
              <button onClick={handleSave} disabled={update.isPending} className="px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-medium rounded transition-colors motion-reduce:transition-none flex items-center gap-2 shadow-[0_0_10px_rgba(0,229,255,0.2)]">
                {update.isPending && <Loader2 className="h-3 w-3 animate-spin" />} Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}