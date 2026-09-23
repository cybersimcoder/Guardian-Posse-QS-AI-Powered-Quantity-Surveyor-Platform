import { useEffect, useMemo, useState } from "react";
import {
  Manifest,
  ModelPreparation,
  useActivatePreparation,
  useCreateModelPreparation,
  useExecutePreparation,
  useImportPreparationReceipt,
  useModelPreparations,
  useModelTargets,
  usePreparationPreflight,
  useRollbackPreparation,
} from "@/hooks/use-sovereign-package";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Cpu,
  Database,
  Download,
  FileCheck2,
  FlaskConical,
  History,
  Loader2,
  Network,
  Play,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

type Props = {
  manifest: Manifest;
  packageMode: "online" | "offline";
  target: { platform: string; architecture: string };
};

const terminalStates = new Set<ModelPreparation["status"]>(["CUSTOMIZED", "TRAINED", "ACTIVE", "ROLLED_BACK", "FAILED"]);

export default function DisciplineModelInstaller({ manifest, packageMode, target }: Props) {
  const { toast } = useToast();
  const disciplines = manifest.disciplines ?? [];
  const models = manifest.models ?? [];
  const { data: preparations = [] } = useModelPreparations();
  const { data: approvedTargets = [] } = useModelTargets();
  const create = useCreateModelPreparation();
  const preflight = usePreparationPreflight();
  const execute = useExecutePreparation();
  const importReceipt = useImportPreparationReceipt();
  const activate = useActivatePreparation();
  const rollback = useRollbackPreparation();

  const [disciplineId, setDisciplineId] = useState("");
  const [modelId, setModelId] = useState("");
  const [trainingMode, setTrainingMode] = useState<"context" | "lora">("context");
  const [selectedPacks, setSelectedPacks] = useState<string[]>([]);
  const [modelSha256, setModelSha256] = useState("");
  const [approvalId, setApprovalId] = useState("");
  const [corpusSha256, setCorpusSha256] = useState("");
  const [corpusMetadataSha256, setCorpusMetadataSha256] = useState("");
  const [evaluationId, setEvaluationId] = useState("");
  const [evaluationScore, setEvaluationScore] = useState("100");
  const [evaluationMetadataSha256, setEvaluationMetadataSha256] = useState("");
  const [activeId, setActiveId] = useState("");
  const [command, setCommand] = useState("");
  const [receiptText, setReceiptText] = useState("");
  const [targetId, setTargetId] = useState("");
  const [gates, setGates] = useState({ hardware: false, storage: false, runtime: false, networkMode: false });

  const discipline = disciplines.find(item => item.id === disciplineId);
  const model = models.find(item => item.id === modelId);
  const active = preparations.find(item => item.id === activeId) ?? preparations[0];

  const downloadLocalTrainingPlan = () => {
    if (!active || active.status !== "READY_TO_EXECUTE" || active.mode !== "offline" || active.trainingMode !== "lora") return;
    // The signed plan ticket is needed by the Mac runner. Do not include a
    // shell command or a private signing key in the exported JSON.
    const { command: _command, ...request } = active.request;
    const plan = { preparation: { ...active, request, command: null } };
    const url = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `lsoa-training-plan-${active.id}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  useEffect(() => {
    if (!disciplineId && disciplines[0]) setDisciplineId(disciplines[0].id);
  }, [disciplineId, disciplines]);

  useEffect(() => {
    if (!discipline) return;
    setSelectedPacks(discipline.regulationPackIds);
    setModelId(current => models.some(item => item.id === current) ? current : discipline.recommendedModelId);
  }, [discipline, models]);

  useEffect(() => {
    if (active?.command) setCommand(active.command);
  }, [active?.command]);

  useEffect(() => {
    if (!targetId && approvedTargets[0]) setTargetId(approvedTargets[0].id);
  }, [approvedTargets, targetId]);

  const selectedPackDetails = useMemo(
    () => manifest.regulationPacks.filter(pack => selectedPacks.includes(pack.id)),
    [manifest.regulationPacks, selectedPacks],
  );

  const busy = create.isPending || preflight.isPending || execute.isPending || importReceipt.isPending || activate.isPending || rollback.isPending;
  const notifyError = (error: unknown) => toast({ title: "Preparation blocked", description: error instanceof Error ? error.message : "The request failed", variant: "destructive" });

  const createPreparation = () => {
    if (!discipline || !model) return;
    create.mutate({
      disciplineId: discipline.id,
      modelId: model.id,
      mode: packageMode,
      trainingMode,
      regulationPackIds: selectedPacks,
      guidanceIds: discipline.guidance.map(item => item.id),
      target,
      targetId,
      ...(packageMode === "offline" && modelSha256 ? { modelSha256 } : {}),
      ...(trainingMode === "lora" ? {
        corpusApproval: { approved: true, approvalId, corpusSha256, metadataSha256: corpusMetadataSha256 },
        evaluation: { passed: true, reportId: evaluationId, score: Number(evaluationScore), metadataSha256: evaluationMetadataSha256 },
      } : {}),
    }, {
      onSuccess: data => {
        setActiveId(data.preparation.id);
        setCommand(data.command);
        toast({ title: "Preparation recorded", description: "Run the preflight gates before acquiring or preparing the model." });
      },
      onError: notifyError,
    });
  };

  const runPreflight = () => {
    if (!active) return;
    preflight.mutate({ id: active.id, ...gates }, {
      onSuccess: data => toast({
        title: data.status === "READY_TO_EXECUTE" ? "Preflight passed" : "Preflight failed",
        description: data.status === "READY_TO_EXECUTE" ? "The target is ready for the approved acquisition path." : "Every hardware, storage, runtime, and network-mode gate must pass.",
        variant: data.status === "READY_TO_EXECUTE" ? "default" : "destructive",
      }),
      onError: notifyError,
    });
  };

  const importLocalReceipt = () => {
    if (!active) return;
    try {
      const receipt = JSON.parse(receiptText);
      importReceipt.mutate({ id: active.id, receipt }, {
        onSuccess: () => toast({ title: "Receipt verified", description: "The durable preparation record now reflects the target-side result." }),
        onError: notifyError,
      });
    } catch {
      toast({ title: "Invalid receipt JSON", description: "Paste the complete JSON receipt produced by the preparation script.", variant: "destructive" });
    }
  };

  if (!disciplines.length || !models.length) {
    return (
      <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-6 text-sm text-amber-200">
        Discipline and approved-model catalogs are not present in this manifest version.
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-cyan-500/25 bg-[#12121b]">
      <header className="border-b border-[#2a2a3a] bg-gradient-to-r from-cyan-500/10 via-transparent to-emerald-500/5 p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">
              <Database className="h-4 w-4" /> Discipline-grounded local model
            </div>
            <h2 className="text-2xl font-semibold text-white">Acquire, prepare, verify, then activate</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-400">
              Select a bounded source scope and an approved base model. Context mode creates a Modelfile-derived model and does not train weights.
              MLX LoRA is a separate, gated workflow that produces trained adapter weights.
            </p>
          </div>
          <div className="rounded-lg border border-cyan-500/20 bg-black/25 px-4 py-3 text-xs text-slate-400">
            <div className="font-semibold text-cyan-300">{packageMode === "offline" ? "AIR-GAPPED IMPORT" : "ALLOWLISTED ONLINE PULL"}</div>
            <div className="mt-1">{target.platform || "target"}/{target.architecture || "architecture"}</div>
          </div>
        </div>
      </header>

      <div className="grid gap-6 p-6 xl:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-6">
          <div>
            <StepTitle number="1" icon={ShieldCheck} title="Discipline and bounded source scope" />
            <div className="grid gap-3 sm:grid-cols-2">
              {disciplines.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setDisciplineId(item.id)}
                  className={cn(
                    "rounded-lg border p-4 text-left transition-colors",
                    item.id === disciplineId ? "border-cyan-400/50 bg-cyan-500/10" : "border-[#2a2a3a] bg-[#0a0a0f] hover:border-slate-600",
                  )}
                >
                  <div className="font-medium text-white">{item.name}</div>
                  <div className="mt-1 text-xs leading-5 text-slate-500">{item.description}</div>
                </button>
              ))}
            </div>
            {discipline && (
              <div className="mt-3 rounded-lg border border-[#2a2a3a] bg-black/20 p-4">
                <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Included source packs</div>
                <div className="space-y-2">
                  {discipline.regulationPackIds.map(id => {
                    const pack = manifest.regulationPacks.find(item => item.id === id);
                    return (
                      <label key={id} className="flex cursor-pointer gap-3 rounded-md border border-[#252532] p-3">
                        <input
                          type="checkbox"
                          checked={selectedPacks.includes(id)}
                          onChange={() => setSelectedPacks(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])}
                          className="mt-0.5 accent-cyan-400"
                        />
                        <span>
                          <span className="block text-sm text-slate-200">{pack?.name ?? id}</span>
                          <span className="block text-xs text-slate-500">v{pack?.version ?? "unversioned"} · {pack?.status ?? "curated-reference"} · {pack?.source ?? "local manifest"}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                <div className="mt-4 space-y-1 border-t border-[#252532] pt-3 text-xs text-amber-200/80">
                  {discipline.exclusions.map(item => <div key={item}>Not included: {item}</div>)}
                </div>
              </div>
            )}
          </div>

          <div>
            <StepTitle number="2" icon={Download} title="Approved base model and acquisition" />
            <div className="grid gap-3 sm:grid-cols-2">
              {models.map(item => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setModelId(item.id)}
                  className={cn("rounded-lg border p-4 text-left", item.id === modelId ? "border-emerald-400/50 bg-emerald-500/10" : "border-[#2a2a3a] bg-[#0a0a0f]")}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-medium text-white">{item.name}</span>
                    <span className="text-[10px] text-emerald-300">{item.expectedSizeGb} GB</span>
                  </div>
                  <div className="mt-2 text-xs text-slate-500">{item.modelRef} · {item.architecture} · {item.runtime}</div>
                  <div className="mt-1 text-[11px] leading-4 text-slate-600">{item.license}</div>
                </button>
              ))}
            </div>
            {packageMode === "offline" && (
              <label className="mt-3 block">
                <span className="text-xs font-medium text-slate-400">Expected air-gapped model file SHA-256</span>
                <input
                  value={modelSha256}
                  onChange={event => setModelSha256(event.target.value.trim())}
                  placeholder="64 hexadecimal characters"
                  className="mt-2 w-full rounded-lg border border-[#2a2a3a] bg-[#09090d] px-3 py-2 font-mono text-xs text-slate-200 outline-none focus:border-cyan-500/50"
                />
              </label>
            )}
            <p className="mt-2 text-xs leading-5 text-slate-500">
              {packageMode === "offline"
                ? "The target hashes the exact supplied file before any model creation. No model or package download is permitted."
                : "The server passes only the catalog model reference to Ollama. Arbitrary URLs are not accepted; the receipt binds a local runtime-manifest digest."}
            </p>
          </div>

          <div>
            <StepTitle number="3" icon={FlaskConical} title="Preparation mode" />
            <div className="grid gap-3 sm:grid-cols-2">
              <ModeCard
                selected={trainingMode === "context"}
                onClick={() => setTrainingMode("context")}
                title="Context / Modelfile"
                badge="NOT TRAINED WEIGHTS"
                description="Builds gp-governer from the approved base model with bounded system context and parameters."
              />
              <ModeCard
                selected={trainingMode === "lora"}
                onClick={() => setTrainingMode("lora")}
                title="MLX LoRA"
                badge="ACTUAL ADAPTER TRAINING"
                description="Changes adapter weights. Apple Silicon, approved corpus metadata, and a passing evaluation are mandatory."
              />
            </div>
            {trainingMode === "lora" && (
              <div className="mt-3 grid gap-3 rounded-lg border border-violet-500/25 bg-violet-500/5 p-4 sm:grid-cols-2">
                <TextField label="Corpus approval ID" value={approvalId} onChange={setApprovalId} placeholder="approval record ID" />
                <TextField label="Approved corpus SHA-256" value={corpusSha256} onChange={setCorpusSha256} placeholder="64 hexadecimal characters" mono />
                <TextField label="Corpus metadata file SHA-256" value={corpusMetadataSha256} onChange={setCorpusMetadataSha256} placeholder="64 hexadecimal characters" mono />
                <TextField label="Evaluation report ID" value={evaluationId} onChange={setEvaluationId} placeholder="evaluation record ID" />
                <TextField label="Passing evaluation score" value={evaluationScore} onChange={setEvaluationScore} placeholder="100" />
                <TextField label="Evaluation metadata file SHA-256" value={evaluationMetadataSha256} onChange={setEvaluationMetadataSha256} placeholder="64 hexadecimal characters" mono />
              </div>
            )}
          </div>

          <div>
            <StepTitle number="4" icon={ClipboardCheck} title="Record and run preflight" />
            <label className="mb-3 block">
              <span className="text-xs font-medium text-slate-400">Administrator-enrolled execution target</span>
              <select
                value={targetId}
                onChange={event => setTargetId(event.target.value)}
                className="mt-2 w-full rounded-lg border border-[#2a2a3a] bg-[#09090d] px-3 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500/50"
              >
                <option value="">Select an approved target</option>
                {approvedTargets.map(item => (
                  <option key={item.id} value={item.id}>{item.name} · {item.keyFingerprint.slice(0, 22)}…</option>
                ))}
              </select>
              <span className="mt-1 block text-[11px] leading-4 text-slate-500">Targets are enrolled separately by an administrator. The matching Ed25519 private key remains on that target and signs completed receipts.</span>
            </label>
            <button
              type="button"
              disabled={busy || !selectedPacks.length || !targetId}
              onClick={createPreparation}
              className="w-full rounded-lg bg-cyan-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {create.isPending ? <Loader2 className="mx-auto h-4 w-4 animate-spin" /> : "Create durable preparation record"}
            </button>
            {active && (
              <div className="mt-4 rounded-lg border border-[#2a2a3a] bg-[#0a0a0f] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs text-slate-500">{active.id}</div>
                    <div className="mt-1 text-sm text-white">{active.disciplineId} · {active.modelId}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {active.status === "READY_TO_EXECUTE" && active.mode === "offline" && active.trainingMode === "lora" && (
                      <button type="button" onClick={downloadLocalTrainingPlan} className="flex items-center gap-1 rounded border border-cyan-500/30 px-2 py-1 text-[11px] text-cyan-300" title="Contains a signed plan ticket. Keep this file private.">
                        <Download className="h-3.5 w-3.5" /> Download Mac training plan
                      </button>
                    )}
                    <StatusBadge status={active.status} />
                  </div>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <Gate checked={gates.hardware} onChange={value => setGates(current => ({ ...current, hardware: value }))} icon={Cpu} label="Hardware / architecture verified" />
                  <Gate checked={gates.storage} onChange={value => setGates(current => ({ ...current, storage: value }))} icon={Database} label={`At least ${model?.expectedSizeGb ?? 5} GB plus working space`} />
                  <Gate checked={gates.runtime} onChange={value => setGates(current => ({ ...current, runtime: value }))} icon={Play} label={trainingMode === "lora" ? "Ollama, Python, and MLX ready" : "Ollama runtime ready"} />
                  <Gate checked={gates.networkMode} onChange={value => setGates(current => ({ ...current, networkMode: value }))} icon={Network} label={packageMode === "offline" ? "Network blocked / assets local" : "Approved registry reachable"} />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={runPreflight}
                  className="mt-3 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 disabled:opacity-40"
                >
                  Run preflight gates
                </button>
              </div>
            )}
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-lg border border-[#2a2a3a] bg-[#0a0a0f] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Play className="h-4 w-4" /> Execute on the correct target
            </div>
            {command ? (
              <>
                <div className="relative mt-3 rounded-md border border-[#252532] bg-black p-3 pr-10 font-mono text-[11px] leading-5 text-emerald-300">
                  {command}
                  <button type="button" onClick={() => navigator.clipboard.writeText(command)} className="absolute right-2 top-2 p-1 text-slate-500 hover:text-white" aria-label="Copy model preparation command"><Copy className="h-4 w-4" /></button>
                </div>
                {packageMode === "online" && trainingMode === "context" && active?.status === "READY_TO_EXECUTE" && (
                  <button
                    type="button"
                    onClick={() => execute.mutate({ id: active.id }, { onSuccess: () => toast({ title: "Preparation started", description: "Progress is persisted; this page will poll for completion." }), onError: notifyError })}
                    disabled={busy}
                    className="mt-3 w-full rounded-md bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-40"
                  >
                    Pull and customize on this host
                  </button>
                )}
                <p className="mt-3 text-xs leading-5 text-slate-500">
                  {trainingMode === "lora"
                    ? "Run this on the approved Apple Silicon MLX host and add the LoRA data and metadata file arguments shown in the runbook."
                    : packageMode === "offline"
                      ? "Run this inside the air-gapped repository root after placing the verified model file on the target."
                      : "Online execution pulls only the catalog model reference, creates the context-derived model, and writes a receipt."}
                </p>
              </>
            ) : <p className="mt-3 text-xs text-slate-600">Create a preparation record to generate the target command.</p>}
          </div>

          <div className="rounded-lg border border-[#2a2a3a] bg-[#0a0a0f] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <FileCheck2 className="h-4 w-4" /> Target receipt
            </div>
            <textarea
              value={receiptText}
              onChange={event => setReceiptText(event.target.value)}
              rows={8}
              placeholder="Paste preparation-receipt.json here"
              className="mt-3 w-full resize-y rounded-md border border-[#252532] bg-black p-3 font-mono text-[11px] text-slate-300 outline-none focus:border-cyan-500/50"
            />
            <button type="button" onClick={importLocalReceipt} disabled={!active || !receiptText.trim() || busy} className="mt-2 w-full rounded-md border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-300 disabled:opacity-40">
              Verify and import receipt
            </button>
            <p className="mt-2 text-[11px] leading-4 text-slate-600">Identity, preparation state, integrity scope, and the model digest must match before the record advances.</p>
          </div>

          {active?.receipt && (
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300"><CheckCircle2 className="h-4 w-4" /> Receipt integrity recorded</div>
              <dl className="mt-3 space-y-2 text-xs">
                <ReceiptRow label="State" value={String(active.receipt.state ?? active.status)} />
                <ReceiptRow label="Integrity" value={String(active.receipt.integrity?.scope ?? "pending")} />
                <ReceiptRow label="Training truth" value={active.trainingMode === "lora" ? "MLX LoRA adapter weights" : "Context / Modelfile; no trained weights"} />
                <ReceiptRow label="Receipt digest" value={String(active.receipt.receiptDigest ?? "pending")} />
              </dl>
              {["CUSTOMIZED", "TRAINED"].includes(active.status) && (
                <button type="button" onClick={() => activate.mutate({ id: active.id }, { onError: notifyError })} disabled={busy} className="mt-3 w-full rounded-md bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 disabled:opacity-40">Activate verified preparation</button>
              )}
              {active.status === "ACTIVE" && (
                <button type="button" onClick={() => rollback.mutate({ id: active.id }, { onError: notifyError })} disabled={busy} className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" /> Record rollback</button>
              )}
            </div>
          )}

          <div className="rounded-lg border border-[#2a2a3a] bg-[#0a0a0f] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500"><History className="h-4 w-4" /> Durable history</div>
            <div className="mt-3 space-y-2">
              {preparations.length ? preparations.slice(0, 8).map(item => (
                <button key={item.id} type="button" onClick={() => setActiveId(item.id)} className={cn("flex w-full items-center justify-between gap-3 rounded-md border p-2 text-left", active?.id === item.id ? "border-cyan-500/30 bg-cyan-500/5" : "border-[#252532]")}>
                  <span className="min-w-0">
                    <span className="block truncate text-xs text-slate-300">{item.disciplineId}</span>
                    <span className="block truncate font-mono text-[10px] text-slate-600">{item.id}</span>
                  </span>
                  <StatusBadge status={item.status} />
                </button>
              )) : <p className="text-xs text-slate-600">No preparation records yet.</p>}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

function StepTitle({ number, icon: Icon, title }: { number: string; icon: typeof ShieldCheck; title: string }) {
  return <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500"><span className="flex h-6 w-6 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">{number}</span><Icon className="h-4 w-4" />{title}</div>;
}

function ModeCard({ selected, onClick, title, badge, description }: { selected: boolean; onClick: () => void; title: string; badge: string; description: string }) {
  return (
    <button type="button" onClick={onClick} className={cn("rounded-lg border p-4 text-left", selected ? "border-violet-400/50 bg-violet-500/10" : "border-[#2a2a3a] bg-[#0a0a0f]")}>
      <div className="font-medium text-white">{title}</div>
      <div className="mt-1 text-[10px] font-semibold tracking-wider text-violet-300">{badge}</div>
      <div className="mt-2 text-xs leading-5 text-slate-500">{description}</div>
    </button>
  );
}

function TextField({ label, value, onChange, placeholder, mono = false }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; mono?: boolean }) {
  return <label><span className="text-xs text-slate-400">{label}</span><input value={value} onChange={event => onChange(event.target.value.trim())} placeholder={placeholder} className={cn("mt-1 w-full rounded-md border border-[#2a2a3a] bg-black px-3 py-2 text-xs text-slate-200 outline-none focus:border-violet-500/50", mono && "font-mono")} /></label>;
}

function Gate({ checked, onChange, icon: Icon, label }: { checked: boolean; onChange: (value: boolean) => void; icon: typeof Cpu; label: string }) {
  return <label className={cn("flex cursor-pointer items-center gap-2 rounded-md border p-3 text-xs", checked ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-200" : "border-[#252532] text-slate-500")}><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} className="sr-only" /><span className={cn("flex h-4 w-4 items-center justify-center rounded border", checked ? "border-emerald-400 bg-emerald-400 text-black" : "border-slate-700")}>{checked && <Check className="h-3 w-3" />}</span><Icon className="h-3.5 w-3.5" />{label}</label>;
}

function StatusBadge({ status }: { status: ModelPreparation["status"] }) {
  const good = ["READY_TO_EXECUTE", "CUSTOMIZED", "TRAINED", "ACTIVE"].includes(status);
  const bad = ["FAILED", "PREFLIGHT_FAILED"].includes(status);
  return <span className={cn("whitespace-nowrap rounded-full border px-2 py-1 text-[9px] font-semibold tracking-wide", good ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : bad ? "border-red-500/30 bg-red-500/10 text-red-300" : "border-slate-700 bg-slate-800/50 text-slate-400")}>{status.replaceAll("_", " ")}</span>;
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return <div className="grid grid-cols-[90px_1fr] gap-2"><dt className="text-slate-600">{label}</dt><dd className="break-all font-mono text-[10px] text-slate-300">{value}</dd></div>;
}