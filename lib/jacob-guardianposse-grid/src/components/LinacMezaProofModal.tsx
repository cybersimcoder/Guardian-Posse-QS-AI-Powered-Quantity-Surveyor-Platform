import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Shield, ShieldCheck, Activity, Lock, AlertTriangle, FileText, X } from "lucide-react";
import { API_BASE } from "@/lib/api";

export type LinacMezaProofResponse = {
  runId: string;
  createdAt: string;
  honesty: string;
  evidence: {
    retrievalPath: string;
  };
  result: {
    mode: "lossless" | "lossy";
    frameCount: number;
    exactFrameRecovery: boolean;
    codebookDigest: string;
    recordHash: string;
    stages: {
      "GP-MEZA-26": {
        decision: "ACCEPTED" | "DEGRADED" | "DEFERRED" | "DENIED" | "UNRESOLVED";
        receipt: { eventHash: string } | null;
        detail: {
          windowCount: number;
          acceptedWindows: number[];
          rejectedWindows: number[];
          reasons: string[];
          exactFrameRecovery: boolean;
        };
      };
      "GP-MEZA-27": {
        decision: "ACCEPTED" | "DEGRADED" | "DEFERRED" | "DENIED" | "UNRESOLVED";
        receipt: { eventHash: string } | null;
        detail: {
          latencyBudgetMs: number;
          observedLatencyMs: number;
          measurementBasis: string;
          gapIndexes: number[];
          selectedKeyframe: number | null;
          dependencyWindow: number[];
          continuityRestored: boolean;
          reason: string | null;
        };
      };
      "GP-MEZA-28": {
        decision: "ACCEPTED" | "DEGRADED" | "DEFERRED" | "DENIED" | "UNRESOLVED";
        receipt: { eventHash: string } | null;
        detail: {
          complete: boolean;
          deferredIndexes: number[];
          degradedIndexes: number[];
          estimatedMemoryBytes: number;
          quality: "BYTE_EXACT" | "NON_EQUIVALENT_LOSSY";
          resourceCeiling: { maxWorkItems: number; maxMemoryBytes: number };
        };
      };
      "GP-MEZA-29": {
        decision: "ACCEPTED" | "DEGRADED" | "DEFERRED" | "DENIED" | "UNRESOLVED";
        receipt: { eventHash: string } | null;
        detail: {
          unresolvedPaths: string[];
          securityLink: {
            observationDigest: string;
            scope: string;
            controlDecision: "OBSERVED" | "BLOCKED" | "DEFERRED";
          } | null;
        };
      };
    };
  };
};

type Meza30ProofResponse = {
  runId: string;
  result: {
    decision: "ACCEPTED" | "UNRESOLVED";
    detail: {
      sourceScope: string;
      paths: Array<{
        pathId: string;
        state: "PATH_COMPLETE" | "PATH_BROKEN" | "INTERMEDIATE_MISSING";
        reasons: string[];
        missingNodeIds: string[];
        missingEdgeIds: string[];
        pathDigest: string;
      }>;
      unresolvedPaths: string[];
    };
  };
};

function DecisionBadge({ decision }: { decision: string }) {
  let colorClass = "text-zinc-400 border-zinc-500/30 bg-zinc-500/10";
  if (decision === "ACCEPTED") colorClass = "text-emerald-400 border-emerald-500/30 bg-emerald-500/10";
  if (decision === "DEGRADED") colorClass = "text-amber-400 border-amber-500/30 bg-amber-500/10";
  if (decision === "DEFERRED") colorClass = "text-cyan-400 border-cyan-500/30 bg-cyan-500/10";
  if (decision === "DENIED") colorClass = "text-red-400 border-red-500/30 bg-red-500/10";
  
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-widest ${colorClass}`}>
      {decision}
    </span>
  );
}

export default function LinacMezaProofModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [apiKey, setApiKey] = useState("");
  const [seed, setSeed] = useState("linac-meza-2629-demo");
  const [mode, setMode] = useState<"lossless" | "lossy">("lossless");
  const [frameCount, setFrameCount] = useState<number>(24);
  const [gapIndexesStr, setGapIndexesStr] = useState("10,11");
  const [maxWorkItems, setMaxWorkItems] = useState<number>(24);

  const [status, setStatus] = useState<"idle" | "loading" | "error" | "success">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [resultData, setResultData] = useState<LinacMezaProofResponse | null>(null);
  const [meza30Status, setMeza30Status] = useState<"idle" | "loading" | "error" | "success">("idle");
  const [meza30Error, setMeza30Error] = useState("");
  const [meza30Data, setMeza30Data] = useState<Meza30ProofResponse | null>(null);

  // Body scroll lock
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  // Escape to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) {
      setErrorMsg("Machine API Key is required.");
      setStatus("error");
      return;
    }

    setStatus("loading");
    setErrorMsg("");
    try {
      const gaps = gapIndexesStr.split(",").map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
      
      const response = await fetch(`${API_BASE}gp-rtos/meza-26-29/proof`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey
        },
        credentials: "include",
        body: JSON.stringify({
          seed,
          mode,
          frameCount,
          gapIndexes: gaps,
          maxWorkItems
        })
      });
      
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Request failed: ${response.status} ${errText}`);
      }
      
      const data = await response.json() as LinacMezaProofResponse;
      setResultData(data);
      setStatus("success");
    } catch (err: unknown) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Unknown error occurred");
    }
  };

  const executeMeza30 = async () => {
    if (!resultData) return;
    setMeza30Status("loading");
    setMeza30Error("");
    try {
      const response = await fetch(`${API_BASE}gp-rtos/meza-30/proof`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        credentials: "include",
        body: JSON.stringify({
          upstreamRunId: resultData.runId,
          confidenceContext: {
            level: resultData.result.exactFrameRecovery ? 1 : 0.5,
            basis: "MEZA-26–29 technical predicate completeness; not a causal conclusion",
          },
        }),
      });
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`MEZA-30 request failed: ${response.status} ${errText}`);
      }
      setMeza30Data(await response.json() as Meza30ProofResponse);
      setMeza30Status("success");
    } catch (err: unknown) {
      setMeza30Status("error");
      setMeza30Error(err instanceof Error ? err.message : "MEZA-30 execution failed");
    }
  };

  const renderForm = () => (
    <form onSubmit={handleSubmit} className="flex flex-col h-full">
      <div className="p-6 md:p-8 flex-1 overflow-y-auto">
        <div className="space-y-2 mb-8">
          <div className="flex items-center gap-2 mb-2">
            <span className="font-mono text-[10px] uppercase tracking-widest text-primary border border-primary/20 bg-primary/5 px-2 py-0.5 rounded">GP-RTOS • MEZA-26–29</span>
          </div>
          <h2 className="text-2xl font-bold font-serif text-foreground leading-tight">Linac Cryptographic Proof Operator</h2>
          <p className="text-sm text-muted-foreground/80 max-w-2xl mt-2">
             Enter machine credentials and bounded frame constraints to run a synthetic host-process proof.
             The result records technical predicates only; it is not hardware-rooted evidence or a legal conclusion.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
          <div className="space-y-2 md:col-span-2">
            <label htmlFor="meza-api-key" className="text-xs font-mono font-bold uppercase text-muted-foreground tracking-widest flex items-center gap-2">
              <Lock className="w-3 h-3 text-primary" /> Machine API Key
            </label>
            <input 
              type="password" 
              id="meza-api-key"
              required 
              value={apiKey} 
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full bg-input border border-border px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary/50 text-primary transition-colors"
              placeholder="gp-rtos-..."
              autoComplete="off"
              autoFocus
            />
            <p className="text-[10px] text-muted-foreground/50 font-mono">
              Credential is kept strictly in React component state. Sent via x-api-key header. Never persisted or echoed.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="meza-seed" className="text-xs font-mono font-bold uppercase text-muted-foreground tracking-widest">Capture Seed</label>
            <input 
              type="text" 
              id="meza-seed"
              required 
              value={seed} 
              onChange={(e) => setSeed(e.target.value)}
              className="w-full bg-input border border-border px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary/50 text-foreground transition-colors"
              placeholder="e.g. run-7A9B"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="meza-mode" className="text-xs font-mono font-bold uppercase text-muted-foreground tracking-widest">Compression Mode</label>
            <select 
              value={mode} 
              id="meza-mode"
              onChange={(e) => setMode(e.target.value as "lossless" | "lossy")}
              className="w-full bg-input border border-border px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary/50 text-foreground appearance-none transition-colors"
            >
              <option value="lossless">Lossless (Exact Recovery)</option>
              <option value="lossy">Lossy (Degraded)</option>
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="meza-frame-count" className="text-xs font-mono font-bold uppercase text-muted-foreground tracking-widest">Frame Count</label>
            <input 
              type="number" 
              id="meza-frame-count"
              required 
              min="4"
              max="64"
              value={frameCount} 
              onChange={(e) => setFrameCount(parseInt(e.target.value))}
              className="w-full bg-input border border-border px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary/50 text-foreground transition-colors"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="meza-gap-indexes" className="text-xs font-mono font-bold uppercase text-muted-foreground tracking-widest">Gap Indexes (CSV)</label>
            <input 
              type="text" 
              id="meza-gap-indexes"
              value={gapIndexesStr} 
              onChange={(e) => setGapIndexesStr(e.target.value)}
              className="w-full bg-input border border-border px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary/50 text-foreground transition-colors"
              placeholder="10, 11"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="meza-max-work" className="text-xs font-mono font-bold uppercase text-muted-foreground tracking-widest">Max Work Items</label>
            <input 
              type="number" 
              id="meza-max-work"
              required 
              min="0"
              max="64"
              value={maxWorkItems} 
              onChange={(e) => setMaxWorkItems(parseInt(e.target.value))}
              className="w-full bg-input border border-border px-4 py-3 text-sm font-mono focus:outline-none focus:border-primary/50 text-foreground transition-colors"
            />
          </div>
        </div>
      </div>

      <div className="p-6 border-t border-border bg-card flex justify-end gap-3 mt-auto shrink-0">
        <button type="button" onClick={onClose} className="px-5 py-2.5 text-xs font-bold border border-border hover:bg-muted text-foreground transition-colors uppercase tracking-widest font-mono">
          Cancel
        </button>
        <button type="submit" className="px-6 py-2.5 text-xs font-bold border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary transition-colors uppercase tracking-widest font-mono flex items-center gap-2">
          <Shield className="w-4 h-4" />
          Execute Verification
        </button>
      </div>
    </form>
  );

  const renderLoading = () => (
    <div className="flex-1 flex flex-col items-center justify-center p-12 text-center min-h-[400px]">
      <div className="relative w-16 h-16 mb-6">
        <div className="absolute inset-0 border-2 border-border rounded-full"></div>
        <div className="absolute inset-0 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
        <Lock className="absolute inset-0 m-auto w-5 h-5 text-primary/70 animate-pulse" />
      </div>
      <h3 className="text-lg font-mono font-bold text-primary tracking-widest uppercase">Executing MEZA Proof</h3>
      <p className="text-sm font-mono text-muted-foreground/70 mt-3 max-w-sm">
         Running bounded synthetic frame, recovery, decode, and outcome predicates on the host process...
      </p>
    </div>
  );

  const renderError = () => (
    <div className="flex-1 flex flex-col items-center justify-center p-12 text-center min-h-[400px]">
      <AlertTriangle className="w-12 h-12 text-destructive mb-4" />
      <h3 className="text-xl font-bold font-serif text-destructive mb-2">Proof Execution Halted</h3>
      <div className="text-sm text-muted-foreground/90 max-w-lg bg-destructive/10 p-4 border border-destructive/20 font-mono break-words rounded-sm text-left">
        {errorMsg}
      </div>
      <button onClick={() => setStatus("idle")} className="mt-8 px-6 py-2.5 text-xs font-bold border border-border hover:bg-muted transition-colors font-mono uppercase tracking-widest">
        Review Constraints & Retry
      </button>
    </div>
  );

  const renderResult = () => {
    if (!resultData) return null;
    const { runId, createdAt, honesty, evidence, result } = resultData;
    const stages = result.stages;
    
    return (
      <div className="flex flex-col h-full">
        {/* Sticky Header */}
        <div className="shrink-0 z-20 bg-card border-b border-border p-5 md:p-6 flex flex-col md:flex-row md:items-start justify-between gap-6 relative">
          <div className="absolute bottom-0 left-0 w-full h-[1px] bg-gradient-to-r from-primary/50 to-transparent"></div>
          <div>
            <div className="flex items-center gap-3 mb-3">
              <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 border border-primary/30 text-primary bg-primary/10">
                 Recorded Host Execution
              </span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground/70">
                {new Date(createdAt).toISOString()}
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-bold font-mono text-foreground mb-4">
              {runId}
            </h2>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono">
              <span className="flex items-center gap-1.5 text-emerald-400 font-bold"><Shield className="w-3.5 h-3.5" /> {honesty}</span>
              <span className="flex items-center gap-1.5 text-muted-foreground"><FileText className="w-3.5 h-3.5" /> MODE: {result.mode.toUpperCase()}</span>
              <span className="flex items-center gap-1.5 text-muted-foreground"><Activity className="w-3.5 h-3.5" /> FRAMES: {result.frameCount}</span>
            </div>
          </div>
          
          <div className="md:text-right text-[11px] font-mono space-y-1.5 md:max-w-xs w-full">
            <div className="text-muted-foreground/50 uppercase tracking-widest mb-2 text-[10px] border-b border-border/50 pb-1">Cryptographic Anchors</div>
            <div className="flex items-center justify-between md:justify-end gap-3">
               <span className="opacity-60 uppercase">Digest</span> 
               <span className="text-primary truncate" title={result.codebookDigest}>{result.codebookDigest.substring(0, 24)}…</span>
            </div>
            <div className="flex items-center justify-between md:justify-end gap-3">
               <span className="opacity-60 uppercase">Record Hash</span> 
               <span className="text-primary truncate" title={result.recordHash}>{result.recordHash.substring(0, 24)}…</span>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 md:p-6 bg-background/50">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 max-w-6xl mx-auto">
            
            {/* MEZA-26 */}
            <div className="border border-border bg-card p-5 flex flex-col relative">
              <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500/30"></div>
              <div className="flex justify-between items-start mb-5">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1.5">GP-MEZA-26</div>
                   <h3 className="font-bold text-sm text-foreground">Frame-Window Integrity</h3>
                </div>
                <DecisionBadge decision={stages["GP-MEZA-26"].decision} />
              </div>
              
              <div className="grid grid-cols-2 gap-px bg-border text-[11px] font-mono mb-5 border border-border">
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Window Count</div>
                   <div className="text-foreground text-sm">{stages["GP-MEZA-26"].detail.windowCount}</div>
                </div>
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Exact Recovery</div>
                   <div className={`text-sm ${stages["GP-MEZA-26"].detail.exactFrameRecovery ? "text-emerald-400" : "text-amber-400"}`}>
                     {stages["GP-MEZA-26"].detail.exactFrameRecovery ? "VERIFIED" : "DEGRADED"}
                   </div>
                </div>
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Accepted Windows</div>
                    <div className="text-foreground text-sm">{stages["GP-MEZA-26"].detail.acceptedWindows.length}</div>
                </div>
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Rejected Windows</div>
                    <div className={`text-sm ${stages["GP-MEZA-26"].detail.rejectedWindows.length > 0 ? "text-red-400" : "text-foreground"}`}>
                      {stages["GP-MEZA-26"].detail.rejectedWindows.length}
                   </div>
                </div>
              </div>

              {stages["GP-MEZA-26"].detail.reasons.length > 0 && (
                <div className="text-[10px] font-mono text-muted-foreground/80 border-l-2 border-border/60 pl-3 space-y-1 mb-5">
                  {stages["GP-MEZA-26"].detail.reasons.map((r, i) => <div key={i}>• {r}</div>)}
                </div>
              )}
              
              <div className="mt-auto pt-3 border-t border-border/50 text-[10px] font-mono flex items-center justify-between">
                <span className="text-muted-foreground/50 uppercase">Event Hash</span>
                 <span className="text-primary/70">{stages["GP-MEZA-26"].receipt?.eventHash.substring(0, 16) ?? "not-issued"}…</span>
              </div>
            </div>

            {/* MEZA-27 */}
            <div className="border border-border bg-card p-5 flex flex-col relative">
              <div className="absolute top-0 left-0 w-1 h-full bg-cyan-500/30"></div>
              <div className="flex justify-between items-start mb-5">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1.5">GP-MEZA-27</div>
                  <h3 className="font-bold text-sm text-foreground">Temporal Latency & Keyframe</h3>
                </div>
                <DecisionBadge decision={stages["GP-MEZA-27"].decision} />
              </div>
              
              <div className="grid grid-cols-2 gap-px bg-border text-[11px] font-mono mb-5 border border-border">
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Latency Budget</div>
                   <div className="text-foreground text-sm">{stages["GP-MEZA-27"].detail.latencyBudgetMs} ms</div>
                </div>
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Observed Latency</div>
                   <div className={`text-sm ${stages["GP-MEZA-27"].detail.observedLatencyMs > stages["GP-MEZA-27"].detail.latencyBudgetMs ? "text-amber-400" : "text-foreground"}`}>
                     {stages["GP-MEZA-27"].detail.observedLatencyMs} ms
                   </div>
                </div>
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Selected Keyframe</div>
                    <div className="text-foreground text-sm">{stages["GP-MEZA-27"].detail.selectedKeyframe ?? "none"}</div>
                </div>
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Continuity Restored</div>
                   <div className={`text-sm ${stages["GP-MEZA-27"].detail.continuityRestored ? "text-emerald-400" : "text-amber-400"}`}>
                     {stages["GP-MEZA-27"].detail.continuityRestored ? "YES" : "NO"}
                   </div>
                </div>
              </div>

              <div className="text-[10px] font-mono text-muted-foreground/80 border-l-2 border-border/60 pl-3 mb-3 flex items-start">
                <span className="w-16 shrink-0 opacity-50 uppercase">Basis:</span>
                <span>{stages["GP-MEZA-27"].detail.measurementBasis}</span>
              </div>
              <div className="text-[10px] font-mono text-muted-foreground/80 border-l-2 border-border/60 pl-3 mb-3">
                Gap [{stages["GP-MEZA-27"].detail.gapIndexes.join(", ")}] · dependency window [{stages["GP-MEZA-27"].detail.dependencyWindow.join(", ")}]
              </div>
              
              {stages["GP-MEZA-27"].detail.reason && (
                <div className="text-[10px] font-mono text-amber-400/90 border-l-2 border-amber-500/30 pl-3 mb-5">
                  {stages["GP-MEZA-27"].detail.reason}
                </div>
              )}
              
              <div className="mt-auto pt-3 border-t border-border/50 text-[10px] font-mono flex items-center justify-between">
                <span className="text-muted-foreground/50 uppercase">Event Hash</span>
                 <span className="text-primary/70">{stages["GP-MEZA-27"].receipt?.eventHash.substring(0, 16) ?? "not-issued"}…</span>
              </div>
            </div>

            {/* MEZA-28 */}
            <div className="border border-border bg-card p-5 flex flex-col relative">
              <div className="absolute top-0 left-0 w-1 h-full bg-amber-500/30"></div>
              <div className="flex justify-between items-start mb-5">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1.5">GP-MEZA-28</div>
                  <h3 className="font-bold text-sm text-foreground">Resource Constraints</h3>
                </div>
                <DecisionBadge decision={stages["GP-MEZA-28"].decision} />
              </div>
              
              <div className="grid grid-cols-2 gap-px bg-border text-[11px] font-mono mb-5 border border-border">
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Status</div>
                   <div className={`text-sm ${stages["GP-MEZA-28"].detail.complete ? "text-emerald-400" : "text-amber-400"}`}>
                     {stages["GP-MEZA-28"].detail.complete ? "COMPLETE" : "PARTIAL"}
                   </div>
                </div>
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Target Quality</div>
                    <div className={stages["GP-MEZA-28"].detail.quality === "BYTE_EXACT" ? "text-emerald-400 text-sm" : "text-amber-400 text-sm"}>
                      {stages["GP-MEZA-28"].detail.quality.replaceAll("_", " ")}
                    </div>
                </div>
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Est. Memory</div>
                    <div className="text-foreground text-sm">{(stages["GP-MEZA-28"].detail.estimatedMemoryBytes / 1024).toFixed(1)} KiB</div>
                </div>
                <div className="bg-card p-3">
                   <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Ceiling</div>
                    <div className="text-foreground text-sm">
                      {stages["GP-MEZA-28"].detail.resourceCeiling.maxWorkItems} work · {(stages["GP-MEZA-28"].detail.resourceCeiling.maxMemoryBytes / 1024).toFixed(0)} KiB
                    </div>
                </div>
              </div>

              {(stages["GP-MEZA-28"].detail.deferredIndexes.length > 0 || stages["GP-MEZA-28"].detail.degradedIndexes.length > 0) && (
                <div className="text-[10px] font-mono text-muted-foreground/80 border-l-2 border-border/60 pl-3 space-y-2 mb-5">
                  {stages["GP-MEZA-28"].detail.deferredIndexes.length > 0 && 
                    <div><span className="opacity-50 uppercase mr-2">Deferred:</span> [{stages["GP-MEZA-28"].detail.deferredIndexes.join(", ")}]</div>}
                  {stages["GP-MEZA-28"].detail.degradedIndexes.length > 0 && 
                    <div><span className="opacity-50 uppercase mr-2">Degraded:</span> [{stages["GP-MEZA-28"].detail.degradedIndexes.join(", ")}]</div>}
                </div>
              )}
              
              <div className="mt-auto pt-3 border-t border-border/50 text-[10px] font-mono flex items-center justify-between">
                <span className="text-muted-foreground/50 uppercase">Event Hash</span>
                 <span className="text-primary/70">{stages["GP-MEZA-28"].receipt?.eventHash.substring(0, 16) ?? "not-issued"}…</span>
              </div>
            </div>

            {/* MEZA-29 */}
            <div className="border border-border bg-card p-5 flex flex-col relative">
              <div className="absolute top-0 left-0 w-1 h-full bg-zinc-500/30"></div>
              <div className="flex justify-between items-start mb-5">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1.5">GP-MEZA-29</div>
                  <h3 className="font-bold text-sm text-foreground">Outcome Graph Compilation</h3>
                </div>
                <DecisionBadge decision={stages["GP-MEZA-29"].decision} />
              </div>
              
              <div className="border border-border/50 bg-background/50 p-3 text-[10px] font-mono mb-4">
                <div className="text-muted-foreground/60 uppercase text-[9px] mb-1">Security Link</div>
                <div className="text-primary break-words">
                  {stages["GP-MEZA-29"].detail.securityLink
                    ? `${stages["GP-MEZA-29"].detail.securityLink.controlDecision} · ${stages["GP-MEZA-29"].detail.securityLink.scope}`
                    : "Not attached — no cybersecurity finding inferred"}
                </div>
              </div>

              {stages["GP-MEZA-29"].detail.unresolvedPaths.length > 0 && (
                <div className="text-[10px] font-mono text-muted-foreground/80 border-l-2 border-border/60 pl-3 space-y-1 mb-4">
                  <div className="text-muted-foreground/50 uppercase text-[9px] mb-1.5">Unresolved Paths</div>
                  {stages["GP-MEZA-29"].detail.unresolvedPaths.map((p, i) => <div key={i} className="truncate" title={p}>• {p}</div>)}
                </div>
              )}

              {/* Explicit Mandatory Note */}
              <div className="mt-auto mb-4 p-3 border border-amber-500/20 bg-amber-500/5 text-[10px] font-mono text-amber-500/90 flex flex-col gap-1.5 rounded-sm">
                <div className="flex items-center gap-1.5 font-bold tracking-widest uppercase">
                  <Lock className="w-3 h-3" /> DISCLAIMER
                </div>
                <div className="opacity-90 leading-relaxed">
                  Execution evaluates data completeness and transmission integrity only.
                  <span className="text-amber-400 font-bold ml-1">SECURITY POSTURE IS NOT INFERRED.</span>
                  Do not use as a standalone cybersecurity finding.
                </div>
              </div>

              <div className="pt-3 border-t border-border/50 text-[10px] font-mono flex items-center justify-between">
                <span className="text-muted-foreground/50 uppercase">Event Hash</span>
                 <span className="text-primary/70">{stages["GP-MEZA-29"].receipt?.eventHash.substring(0, 16) ?? "not-issued"}…</span>
              </div>
            </div>

          </div>

          <div className="mt-6 border border-cyan-500/30 bg-cyan-500/5 p-5 max-w-6xl mx-auto">
            <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-cyan-400 mb-1.5">GP-MEZA-30</div>
                <h3 className="font-bold text-sm text-foreground">Causal Outcome Ledger</h3>
                <p className="text-xs text-muted-foreground/80 mt-2 max-w-2xl leading-relaxed">
                  Compile the accepted MEZA-29 graph into evidence-to-mechanism-to-outcome paths.
                  Confidence is recorded as context only; it cannot promote a broken or unresolved path.
                </p>
              </div>
              <button
                type="button"
                onClick={executeMeza30}
                disabled={meza30Status === "loading"}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold border border-cyan-500/40 bg-cyan-500/10 hover:bg-cyan-500/20 disabled:opacity-50 disabled:cursor-wait text-cyan-300 transition-colors uppercase tracking-widest font-mono"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {meza30Status === "loading" ? "Compiling Ledger…" : "Run MEZA-30"}
              </button>
            </div>

            {meza30Status === "error" && (
              <div className="mt-4 border border-red-500/30 bg-red-500/5 p-3 text-xs font-mono text-red-300 break-words">
                {meza30Error}
              </div>
            )}

            {meza30Status === "success" && meza30Data && (
              <div className="mt-5 border-t border-cyan-500/20 pt-4">
                <div className="flex flex-wrap items-center gap-3 mb-3">
                  <DecisionBadge decision={meza30Data.result.decision} />
                  <span className="text-[10px] font-mono text-muted-foreground/60 uppercase tracking-widest">
                    scope: {meza30Data.result.detail.sourceScope}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground/50">
                    run {meza30Data.runId}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {meza30Data.result.detail.paths.map((path) => {
                    const stateColor =
                      path.state === "PATH_COMPLETE"
                        ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/5"
                        : path.state === "INTERMEDIATE_MISSING"
                          ? "text-amber-400 border-amber-500/30 bg-amber-500/5"
                          : "text-red-400 border-red-500/30 bg-red-500/5";
                    return (
                      <div key={path.pathId} className={`border p-3 ${stateColor}`}>
                        <div className="text-[10px] font-mono uppercase tracking-widest opacity-70 truncate" title={path.pathId}>
                          {path.pathId}
                        </div>
                        <div className="text-xs font-bold font-mono mt-1">{path.state}</div>
                        {(path.missingNodeIds.length > 0 || path.missingEdgeIds.length > 0) && (
                          <div className="text-[10px] font-mono opacity-70 mt-2">
                            missing: {path.missingNodeIds.length} node · {path.missingEdgeIds.length} edge
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] font-mono text-amber-400/80 mt-4">
                  Technical, bounded, process-local synthetic graph evidence only; not proof of real-world causation.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 p-5 md:p-6 border-t border-border bg-card flex flex-col sm:flex-row items-center justify-between gap-4">
           <div className="text-[11px] font-mono text-muted-foreground w-full sm:w-auto">
             <span className="opacity-60 uppercase mr-2 tracking-widest">Evidence Path:</span>
             <span className="text-foreground/90 p-1.5 bg-input border border-border inline-block break-all">{evidence.retrievalPath}</span>
           </div>
           <div className="flex gap-3 w-full sm:w-auto justify-end">
              <button onClick={() => { setStatus("idle"); setResultData(null); setMeza30Status("idle"); setMeza30Data(null); }} className="px-5 py-2.5 text-xs font-bold border border-border hover:bg-muted transition-colors uppercase tracking-widest text-foreground font-mono">
               New Proof
             </button>
             <button onClick={onClose} className="px-6 py-2.5 text-xs font-bold border border-primary/40 bg-primary/10 hover:bg-primary/20 text-primary transition-colors uppercase tracking-widest font-mono">
               Done
             </button>
           </div>
        </div>
      </div>
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-background/80 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-5xl max-h-[90vh] md:max-h-[85vh] h-full flex flex-col bg-card text-card-foreground border border-primary/30 shadow-2xl overflow-hidden pcm-panel-bg shadow-[0_0_80px_-15px_rgba(0,229,255,0.15)]">
        
        {/* Absolute close button */}
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 z-50 p-2 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors rounded-sm"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {status === "idle" && renderForm()}
        {status === "loading" && renderLoading()}
        {status === "error" && renderError()}
        {status === "success" && renderResult()}

      </div>
    </div>,
    document.body
  );
}
