import React, { useState, useEffect } from "react";
import {
  useSovereignManifest,
  useSovereignProviders,
  useUpdateProvider,
  useTestProvider,
  useDeleteProvider,
  useGeneratePlan,
  ProviderConfig,
  PlanResponse
} from "@/hooks/use-sovereign-package";
import {
  Loader2, ShieldCheck, Key, Activity,
  Trash2, CheckCircle2, Copy, TerminalSquare, AlertTriangle,
  Cloud, EyeOff, Boxes, Check, RefreshCw
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import DisciplineModelInstaller from "@/components/DisciplineModelInstaller";

export default function SovereignPackageInstall() {
  const { toast } = useToast();
  const { data: manifest, isLoading: isManifestLoading, error: manifestError } = useSovereignManifest();
  const { data: providers, isLoading: isProvidersLoading, error: providersError } = useSovereignProviders();

  const [mode, setMode] = useState<"online" | "offline">("offline");
  const [selectedPlatform, setSelectedPlatform] = useState<string>("");
  const [selectedArch, setSelectedArch] = useState<string>("");
  const [selectedComponents, setSelectedComponents] = useState<string[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<string>("");
  const [selectedRegPacks, setSelectedRegPacks] = useState<string[]>([]);

  // Set defaults once manifest loads
  useEffect(() => {
    if (manifest && !selectedPlatform) {
      const p = manifest.platforms[0];
      if (p) {
        setSelectedPlatform(p.id);
        setSelectedArch(p.architectures[0] || "");
      }
      setSelectedComponents(manifest.components.filter(c => !c.optional).map(c => c.id));
    }
  }, [manifest, selectedPlatform]);

  // Remove incompatible optional components when platform/arch changes
  useEffect(() => {
    if (manifest && selectedPlatform && selectedArch) {
      setSelectedComponents(prev => prev.filter(id => {
        const comp = manifest.components.find(c => c.id === id);
        if (!comp) return false;
        if (!comp.optional) return true; // Keep required components
        
        const platformMatch = !comp.platforms || comp.platforms.length === 0 || comp.platforms.includes(selectedPlatform) || comp.platforms.includes("all");
        const archMatch = !comp.architecture || comp.architecture.length === 0 || comp.architecture.includes(selectedArch) || comp.architecture.includes("all");
        return platformMatch && archMatch;
      }));
    }
  }, [selectedPlatform, selectedArch, manifest]);

  const toggleComponent = (id: string) => {
    setSelectedComponents(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const toggleRegPack = (id: string) => {
    setSelectedRegPacks(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const generatePlan = useGeneratePlan();
  const [plan, setPlan] = useState<PlanResponse | null>(null);

  const handleGenerate = () => {
    if (mode === "online" && !selectedProvider) {
      toast({ title: "Provider Required", description: "Select an AI provider for online mode.", variant: "destructive" });
      return;
    }
    if (mode === "offline" && selectedRegPacks.length === 0) {
      toast({ title: "Regulation Pack Recommended", description: "Offline mode usually requires at least one regulation pack for compliance.", variant: "default" });
    }

    generatePlan.mutate({
      mode,
      selectedComponentIds: selectedComponents,
      target: { platform: selectedPlatform, architecture: selectedArch },
      provider: mode === "online" ? selectedProvider : undefined,
      regulationPacks: mode === "offline" ? selectedRegPacks : undefined
    }, {
      onSuccess: (data) => {
        setPlan(data);
        toast({ title: "Plan Generated", description: "Deployment plan is ready for execution." });
      },
      onError: (err) => {
        toast({ title: "Error", description: err.message, variant: "destructive" });
      }
    });
  };

  const copyCommand = () => {
    if (plan?.installCommand) {
      navigator.clipboard.writeText(plan.installCommand);
      toast({ title: "Copied", description: "Install command copied to clipboard." });
    }
  };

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
            Configure and generate a governed deployment package. Every selection affects the generated cryptographic receipt and compliance posture.
          </p>
        </header>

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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {manifest.components.map(c => {
                  const platformMatch = !c.platforms || c.platforms.length === 0 || c.platforms.includes(selectedPlatform) || c.platforms.includes("all");
                  const archMatch = !c.architecture || c.architecture.length === 0 || c.architecture.includes(selectedArch) || c.architecture.includes("all");
                  const isCompatible = platformMatch && archMatch;

                  const isSelected = selectedComponents.includes(c.id);
                  const depsMet = c.dependencies.every(d => selectedComponents.includes(d));
                  return (
                    <button
                      key={c.id}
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
                        
                        {!isCompatible && (
                          <div className="text-[10px] text-red-400/80 mt-1 flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" /> Incompatible with {selectedPlatform}_{selectedArch}
                          </div>
                        )}
                        {isCompatible && !depsMet && !isSelected && c.dependencies.length > 0 && (
                          <div className="text-[10px] text-amber-500/80 mt-1 flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" /> Requires: {c.dependencies.join(", ")}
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
                <button
                  onClick={handleGenerate}
                  disabled={generatePlan.isPending || (mode === "online" && !selectedProvider)}
                  className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-emerald-950 font-bold py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {generatePlan.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <TerminalSquare className="h-5 w-5" />}
                  Generate Manifest Plan
                </button>
              ) : (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                    <div className="flex items-center gap-2 text-amber-400 text-sm font-medium mb-1">
                      <AlertTriangle className="h-4 w-4" /> Readiness: {plan.readiness?.status || "NOT_READY"}
                    </div>
                    <div className="text-xs text-amber-400/80 mb-2 leading-tight">
                      {plan.readiness?.detail || "Pending live deployment receipt."}
                    </div>
                    <div className="text-[10px] font-mono text-slate-500 truncate">
                      Digest: {plan.planDigest}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-slate-400 mb-2">Installation Command</div>
                    {plan.installCommand ? (
                      <div className="relative">
                        <pre className="p-3 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg text-xs font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap">
                          {plan.installCommand}
                        </pre>
                        <button onClick={copyCommand} className="absolute top-2 right-2 p-1.5 bg-[#161620] border border-[#2a2a3a] rounded text-slate-400 hover:text-white transition-colors">
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      plan.nextAction ? (
                        <div className="p-3 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg text-xs font-mono text-slate-300 whitespace-pre-wrap">
                          {plan.nextAction}
                        </div>
                      ) : (
                        <div className="p-3 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg text-xs font-mono text-slate-500">
                          No automated install command available for this target.
                        </div>
                      )
                    )}
                  </div>

                  {((Array.isArray(plan.requiredSettings) ? plan.requiredSettings.length > 0 : Object.keys(plan.requiredSettings || {}).length > 0) || (plan.secretReferences && plan.secretReferences.length > 0)) && (
                    <div>
                      <div className="text-xs font-medium text-slate-400 mb-1">Configuration & Secrets</div>
                      <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg mb-2 text-[11px] leading-relaxed text-blue-300">
                        Operators must supply references through approved vault/KMS resolution. <strong>Never paste secret values into config or receipts.</strong>
                      </div>
                      <ul className="text-xs text-slate-500 space-y-1 list-disc list-inside">
                        {Array.isArray(plan.requiredSettings) ? plan.requiredSettings.map((s, i) => (
                          <li key={`req-${i}`} className="font-mono text-slate-300">{s}</li>
                        )) : Object.entries(plan.requiredSettings || {}).map(([k, v]) => (
                          <li key={k}>
                            <span className="font-mono text-slate-300">{k}</span> = <span className="font-mono">{v as string}</span>
                          </li>
                        ))}
                        {plan.secretReferences?.map((s, i) => (
                          <li key={`sec-${i}`} className="font-mono text-amber-500/80">{s} (Secret)</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {plan.selectedComponents && plan.selectedComponents.length > 0 && (
                    <div>
                      <div className="text-xs font-medium text-slate-400 mb-1">Component Readiness Probes</div>
                      <div className="space-y-1 mt-2">
                        {plan.selectedComponents.flatMap(sc => {
                          const comp = manifest.components.find(c => c.id === sc.id);
                          if (!comp || !comp.readinessProbes || comp.readinessProbes.length === 0) return [];
                          return comp.readinessProbes.map((probe, idx) => {
                            const label = typeof probe === "string" ? probe : (probe.description || probe.name || probe.id || JSON.stringify(probe));
                            return (
                              <div key={`${sc.id}-${idx}`} className="flex items-start gap-2 bg-[#0a0a0f] border border-[#2a2a3a] p-2 rounded">
                                <div className="text-[9px] font-mono bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 mt-0.5">
                                  PLANNED
                                </div>
                                <div>
                                  <div className="text-xs font-medium text-slate-300">{sc.name}</div>
                                  <div className="text-[11px] text-slate-500 leading-tight">{label as string}</div>
                                </div>
                              </div>
                            );
                          });
                        })}
                      </div>
                    </div>
                  )}

                  {plan.prerequisites.length > 0 && (
                    <div>
                      <div className="text-xs font-medium text-slate-400 mb-1">Prerequisites</div>
                      <ul className="text-xs text-slate-500 space-y-1 list-disc list-inside">
                        {plan.prerequisites.map((p, i) => <li key={i}>{p}</li>)}
                      </ul>
                    </div>
                  )}
                  
                  {plan.postInstallActions.length > 0 && (
                    <div>
                      <div className="text-xs font-medium text-slate-400 mb-1">Post-Install</div>
                      <ul className="text-xs text-slate-500 space-y-1 list-disc list-inside">
                        {plan.postInstallActions.map((p, i) => <li key={i}>{p}</li>)}
                      </ul>
                    </div>
                  )}

                  <button
                    onClick={() => setPlan(null)}
                    className="w-full flex items-center justify-center gap-2 border border-[#2a2a3a] hover:bg-[#2a2a3a]/50 text-slate-300 font-medium py-2 rounded-lg transition-colors text-sm"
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