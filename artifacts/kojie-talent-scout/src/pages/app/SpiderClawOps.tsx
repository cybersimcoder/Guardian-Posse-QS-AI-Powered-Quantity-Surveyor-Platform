import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useMutation } from "@tanstack/react-query";
import { AppLayout } from "@/components/layout/AppLayout";
import {
  Wifi, WifiOff, Key, Anchor, ShieldCheck, CheckCircle2,
  AlertTriangle, XCircle, Loader2, Zap, Terminal, Copy, ChevronDown, ChevronUp, RefreshCw,
} from "lucide-react";
import {
  getFieldStatus, runSpiderclawLace, runSpiderclawAnchor,
  getSpiderclawVerify, runSpiderclawWorkflow,
  type FieldStatus, type SpiderclawOpResult, type SpiderclawVerifyResult, type SpiderclawWorkflowResult,
} from "@/lib/api";

// ── Op result card ────────────────────────────────────────────────────────────

function OpResult({ result, onDismiss }: {
  result: SpiderclawOpResult | SpiderclawVerifyResult | SpiderclawWorkflowResult;
  onDismiss: () => void;
}) {
  const ok = (result as any).ok;
  const [open, setOpen] = useState(false);
  const isVerify = "checks" in result;
  const isWorkflow = "output" in result;

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
      className={`rounded-xl border p-4 ${ok
        ? "border-emerald-500/30 bg-emerald-500/5"
        : "border-amber-500/30 bg-amber-500/5"}`}
    >
      <div className="flex items-start gap-3">
        {ok
          ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          : <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {"receipt" in result && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-primary/30 text-primary bg-primary/10">
                {(result as any).receipt}
              </span>
            )}
            <span className="text-sm font-medium">
              {(result as any).message ?? (ok ? "Success" : "Failed")}
            </span>
          </div>

          {/* Verify checks */}
          {isVerify && (
            <div className="mt-2 space-y-1">
              {(result as SpiderclawVerifyResult).checks.map((c) => (
                <div key={c.name} className="flex items-start gap-2">
                  {c.pass
                    ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    : <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />}
                  <div>
                    <span className="text-xs font-mono text-muted-foreground">{c.name}</span>
                    <span className="text-xs text-muted-foreground ml-2">{c.detail}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Workflow output */}
          {isWorkflow && (result as SpiderclawWorkflowResult).output && (
            <div className="mt-3">
              <button
                onClick={() => setOpen(o => !o)}
                className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors"
              >
                <Terminal className="w-3 h-3" />
                Agent Output
                {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
              <AnimatePresence>
                {open && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }} className="overflow-hidden mt-2"
                  >
                    <div className="relative">
                      <pre className="text-xs text-muted-foreground bg-background/60 rounded-lg border border-border p-3
                        leading-relaxed whitespace-pre-wrap overflow-x-auto max-h-64 overflow-y-auto font-mono">
                        {(result as SpiderclawWorkflowResult).output}
                      </pre>
                      <button
                        onClick={() => navigator.clipboard.writeText((result as SpiderclawWorkflowResult).output)}
                        className="absolute top-2 right-2 p-1 rounded hover:bg-muted transition-colors"
                        title="Copy output"
                      >
                        <Copy className="w-3 h-3 text-muted-foreground" />
                      </button>
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 text-[10px] font-mono text-muted-foreground/70">
                      <span>model: {(result as SpiderclawWorkflowResult).model}</span>
                      {(result as SpiderclawWorkflowResult).usage && (
                        <span>{(result as SpiderclawWorkflowResult).usage!.completion_tokens} tokens</span>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Raw fields for lace / anchor */}
          {!isVerify && !isWorkflow && ok && (
            <div className="mt-2 flex flex-wrap gap-3">
              {"topologyHash" in result && (
                <div className="text-[10px] font-mono text-muted-foreground">
                  hash: <span className="text-foreground">{((result as any).topologyHash as string).slice(0, 16)}…</span>
                </div>
              )}
              {"anchorHmac" in result && (
                <div className="text-[10px] font-mono text-muted-foreground">
                  hmac: <span className="text-foreground">{((result as any).anchorHmac as string).slice(0, 16)}…</span>
                </div>
              )}
              {"interfaceCount" in result && (
                <div className="text-[10px] font-mono text-muted-foreground">
                  interfaces: <span className="text-foreground">{(result as any).interfaceCount}</span>
                </div>
              )}
            </div>
          )}
        </div>
        <button onClick={onDismiss} className="text-muted-foreground hover:text-foreground text-xs shrink-0 mt-0.5">✕</button>
      </div>
    </motion.div>
  );
}

// ── Workflow runner ───────────────────────────────────────────────────────────

function WorkflowRunner() {
  const [task, setTask]       = useState("");
  const [context, setContext] = useState("");
  const [result, setResult]   = useState<SpiderclawWorkflowResult | null>(null);

  const mut = useMutation({
    mutationFn: () => runSpiderclawWorkflow(task, context || undefined),
    onSuccess: (r) => setResult(r),
  });

  const canRun = task.trim().length > 3 && !mut.isPending;

  return (
    <div className="glass-panel rounded-xl border border-border p-5 space-y-3">
      <div className="flex items-center gap-2 mb-1">
        <Terminal className="w-4 h-4 text-teal-400" />
        <h3 className="text-sm font-semibold">Agentic Workflow Runner</h3>
        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-teal-500/30 text-teal-400 bg-teal-500/10">
          LOCAL LLM
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Describe a business task. SpiderClaw executes it via the on-device model — no internet required.
      </p>

      <textarea
        value={task}
        onChange={(e) => setTask(e.target.value)}
        rows={3}
        placeholder="e.g. Summarize the key CMMC L2 gaps for this node and suggest remediation steps in priority order…"
        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none
          focus:ring-1 focus:ring-primary/50 resize-none font-mono placeholder:font-sans"
      />

      <input
        value={context}
        onChange={(e) => setContext(e.target.value)}
        placeholder="Additional context (optional) — e.g. customer industry, constraints, output format…"
        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary/50"
      />

      <div className="flex items-center gap-3">
        <button
          onClick={() => { setResult(null); mut.mutate(); }}
          disabled={!canRun}
          className="flex items-center gap-2 px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium
            hover:bg-primary/90 disabled:opacity-40 transition-colors"
        >
          {mut.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
          {mut.isPending ? "Running…" : "Run Task"}
        </button>
        {mut.isPending && (
          <span className="text-xs text-muted-foreground animate-pulse">Local inference — typically 15–60 s…</span>
        )}
      </div>

      {mut.isError && (
        <div className="flex items-center gap-2 text-xs text-destructive">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          {(mut.error as Error).message}
        </div>
      )}

      <AnimatePresence>
        {result && (
          <OpResult result={result} onDismiss={() => setResult(null)} />
        )}
      </AnimatePresence>

      {/* Example tasks */}
      <div className="pt-1">
        <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-1.5">Example tasks</p>
        <div className="flex flex-wrap gap-1.5">
          {[
            "List the top 5 CMMC L2 practices I need to remediate and why",
            "Draft a 1-page cybersecurity posture summary for an executive",
            "Map NIST CSF Protect controls to my current SpiderClaw configuration",
            "Identify gaps between my current posture and SOC II Security criterion",
            "Write a 30-day remediation roadmap for this node's failing practices",
          ].map((ex) => (
            <button
              key={ex}
              onClick={() => setTask(ex)}
              className="text-[11px] px-2 py-1 rounded border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors text-left"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Op button ─────────────────────────────────────────────────────────────────

function OpButton({
  label, description, receipt, icon: Icon, color, onClick, pending,
}: {
  label: string; description: string; receipt: string; icon: React.ElementType;
  color: string; onClick: () => void; pending: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={pending}
      className={`glass-panel rounded-xl border p-4 text-left transition-all hover:border-primary/40 hover:bg-muted/40
        disabled:opacity-50 w-full ${color}`}
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0 mt-0.5">
          {pending ? <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /> : <Icon className="w-4 h-4 text-muted-foreground" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold">{label}</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-border text-muted-foreground">
              {receipt}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        </div>
      </div>
    </button>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

type AnyOpResult = SpiderclawOpResult | SpiderclawVerifyResult | null;

export default function SpiderClawOps() {
  const [results, setResults] = useState<{ lace: AnyOpResult; anchor: AnyOpResult; verify: AnyOpResult }>({
    lace: null, anchor: null, verify: null,
  });

  const { data: status, refetch: refetchStatus, isFetching: fetchingStatus } =
    useQuery<FieldStatus>({
      queryKey: ["sc-field-status-ops"],
      queryFn: getFieldStatus,
      refetchInterval: 10_000,
    });

  const laceMut   = useMutation({ mutationFn: runSpiderclawLace,   onSuccess: (r) => setResults((s) => ({ ...s, lace:   r })) });
  const anchorMut = useMutation({ mutationFn: runSpiderclawAnchor, onSuccess: (r) => setResults((s) => ({ ...s, anchor: r })) });
  const verifyMut = useMutation({ mutationFn: getSpiderclawVerify, onSuccess: (r) => setResults((s) => ({ ...s, verify: r })) });

  const phaseLabel = status?.label ?? "unknown";
  const phaseOk    = status?.ok ?? false;

  const phaseColor =
    phaseOk ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-300" :
    phaseLabel === "launched" ? "border-teal-500/30 bg-teal-500/5 text-teal-300" :
    "border-amber-500/30 bg-amber-500/5 text-amber-300";

  return (
    <AppLayout>
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center shrink-0">
          <Zap className="w-4 h-4 text-violet-400" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-display font-bold">SpiderClaw Ops</h1>
            <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border border-violet-500/30 text-violet-400 bg-violet-500/10">Control Center</span>
          </div>
          <p className="text-sm text-muted-foreground">Site lace · anchor web · integrity verify · agentic workflow runner</p>
        </div>
      </div>

      <div className="space-y-5">

        {/* Node status strip */}
        <div className="glass-panel rounded-xl border border-border p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {phaseOk
                ? <ShieldCheck className="w-5 h-5 text-emerald-400" />
                : <WifiOff className="w-5 h-5 text-amber-400" />}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">
                    {"SpiderClaw Node"}
                  </span>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${phaseColor}`}>
                    {phaseLabel}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {status?.description ?? "Fetching status…"}
                  {status && ` · ${status.hardware.cpus} CPU · ${status.hardware.totalMemMb} MB · uptime ${Math.floor(status.hardware.uptimeSec / 60)} min`}
                </p>
              </div>
            </div>
            <button
              onClick={() => refetchStatus()}
              disabled={fetchingStatus}
              className="p-1.5 rounded-lg border border-border hover:bg-muted transition-colors disabled:opacity-40"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-muted-foreground ${fetchingStatus ? "animate-spin" : ""}`} />
            </button>
          </div>

          {status && (
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className={`rounded-lg px-3 py-2 text-center border text-[11px] font-mono
                ${status.model.ok ? "border-emerald-500/20 text-emerald-400" : "border-border text-muted-foreground"}`}>
                <div className="font-semibold">{status.model.ok ? "✓" : "·"} Model</div>
                <div className="text-[10px] opacity-70">{status.model.name ?? "none"}</div>
              </div>
              <div className={`rounded-lg px-3 py-2 text-center border text-[11px] font-mono
                ${status.keys.provisioned ? "border-emerald-500/20 text-emerald-400" : "border-border text-muted-foreground"}`}>
                <div className="font-semibold">{status.keys.provisioned ? "✓" : "·"} Keys</div>
                <div className="text-[10px] opacity-70">{status.keys.genesisExists ? "genesis ✓" : "no genesis"}</div>
              </div>
              <div className={`rounded-lg px-3 py-2 text-center border text-[11px] font-mono
                ${status.model.latencyMs ? "border-emerald-500/20 text-emerald-400" : "border-border text-muted-foreground"}`}>
                <div className="font-semibold">{status.model.latencyMs ? `${status.model.latencyMs}ms` : "–"}</div>
                <div className="text-[10px] opacity-70">ollama ping</div>
              </div>
            </div>
          )}
        </div>

        {/* Governance ops */}
        <div>
          <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
            FAM-SW Governance Operations
          </h3>
          <div className="grid sm:grid-cols-3 gap-3">
            <OpButton
              label="Site Lace"
              description="SCSL: scan local topology, commit baseline hash"
              receipt="SCSL-CR"
              icon={Wifi}
              color=""
              onClick={() => { setResults((s) => ({ ...s, lace: null })); laceMut.mutate(); }}
              pending={laceMut.isPending}
            />
            <OpButton
              label="Anchor Web"
              description="SCAW: bind lace + key fingerprint → chain receipt"
              receipt="SCAW-CR"
              icon={Anchor}
              color=""
              onClick={() => { setResults((s) => ({ ...s, anchor: null })); anchorMut.mutate(); }}
              pending={anchorMut.isPending}
            />
            <OpButton
              label="Verify Integrity"
              description="SCWV: re-derive and compare all anchor checks"
              receipt="SCWV-CR"
              icon={Key}
              color=""
              onClick={() => { setResults((s) => ({ ...s, verify: null })); verifyMut.mutate(); }}
              pending={verifyMut.isPending}
            />
          </div>
        </div>

        {/* Op results */}
        <AnimatePresence>
          {results.lace && (
            <OpResult key="lace" result={results.lace} onDismiss={() => setResults((s) => ({ ...s, lace: null }))} />
          )}
          {results.anchor && (
            <OpResult key="anchor" result={results.anchor} onDismiss={() => setResults((s) => ({ ...s, anchor: null }))} />
          )}
          {results.verify && (
            <OpResult key="verify" result={results.verify} onDismiss={() => setResults((s) => ({ ...s, verify: null }))} />
          )}
        </AnimatePresence>

        {/* V3 / VPS³ capability map */}
        <div className="glass-panel rounded-xl border border-border p-4">
          <h3 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
            VPS³ — Verification · Proof · Seal (AI Governer V3)
          </h3>
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              {
                code: "VPS-PT",
                label: "Pass-Through",
                site: "otcomply.com",
                desc: "Document intake and OT/ICS evidence ingestion. SpiderClaw bundles posture evidence for otcomply.com document intake.",
                color: "border-amber-500/20 text-amber-400",
              },
              {
                code: "VPS-IN",
                label: "Intake",
                site: "local node",
                desc: "SpiderClaw compresses and seals evidence at the edge — SCSL/SCAW/SCWV receipts form the intake chain.",
                color: "border-teal-500/20 text-teal-400",
              },
              {
                code: "VPS-CO",
                label: "Compliance",
                site: "gpcybersecurity.com",
                desc: "Final compliance portal. SpiderClaw pushes sealed posture bundles to the Guardian Posse relay for CMMC/NIST reporting.",
                color: "border-primary/20 text-primary",
              },
            ].map((s) => (
              <div key={s.code} className={`rounded-lg border p-3 ${s.color}`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] font-mono font-bold">{s.code}</span>
                  <span className="text-xs font-medium">{s.label}</span>
                </div>
                <div className="text-[10px] font-mono text-muted-foreground mb-1">{s.site}</div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Agentic workflow runner */}
        <WorkflowRunner />

      </div>
    </AppLayout>
  );
}
