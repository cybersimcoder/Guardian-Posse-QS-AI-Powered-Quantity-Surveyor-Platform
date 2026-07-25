import { useState, useCallback, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import {
  Plus, Trash2, Play, Save, ChevronDown, ChevronUp, Loader2,
  CheckCircle2, AlertTriangle, GripVertical, ArrowRight, RefreshCw,
  Workflow, Clock, X, Eye, EyeOff,
} from "lucide-react";

const API_BASE = getApiBase();

type StepType = {
  type: string; label: string; icon: string; group: string; description: string;
};

type ChainStep = {
  type: string; name: string; config: Record<string, any>; _key: string;
};

type Chain = {
  id: string; name: string; description: string; steps: ChainStep[];
  trigger_type: string; created_at: string; updated_at: string;
};

type RunResult = {
  ok: boolean; runId: string; status: string; output: any;
  stepsOutput: any[]; error: string | null; chainName: string;
};

function StepCard({ step, index, total, onUpdate, onRemove, onMove }: {
  step: ChainStep; index: number; total: number;
  onUpdate: (s: ChainStep) => void; onRemove: () => void;
  onMove: (dir: "up" | "down") => void;
}) {
  const [open, setOpen] = useState(index === 0);
  return (
    <div className="border border-border rounded-lg bg-background overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 bg-muted/20 cursor-pointer" onClick={() => setOpen(o => !o)}>
        <GripVertical className="w-4 h-4 text-muted-foreground/40 shrink-0" />
        <span className="text-xs font-mono text-muted-foreground w-5">{index + 1}</span>
        <Badge variant="outline" className="text-xs border-border/50 font-mono">{step.type}</Badge>
        <span className="text-sm font-medium text-foreground flex-1">{step.name || step.type}</span>
        <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
          <Button variant="ghost" size="icon" className="h-6 w-6" disabled={index === 0} onClick={() => onMove("up")}>
            <ChevronUp className="w-3 h-3" />
          </Button>
          <Button variant="ghost" size="icon" className="h-6 w-6" disabled={index === total - 1} onClick={() => onMove("down")}>
            <ChevronDown className="w-3 h-3" />
          </Button>
          <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive" onClick={onRemove}>
            <Trash2 className="w-3 h-3" />
          </Button>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
      </div>

      {open && (
        <div className="px-4 py-3 space-y-3 border-t border-border/30">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-muted-foreground">Step name</Label>
              <Input
                value={step.name} placeholder={step.type}
                className="h-7 text-sm mt-1"
                onChange={e => onUpdate({ ...step, name: e.target.value })}
              />
            </div>
          </div>

          {/* Type-specific config */}
          {(step.type === "ai-classify" || step.type === "ai-draft" || step.type === "ai-enrich" ||
            step.type === "ai-extract" || step.type === "ai-summarize" || step.type === "ai-score" || step.type === "ai-transform") && (
            <div>
              <Label className="text-xs text-muted-foreground">
                Custom prompt <span className="text-muted-foreground/50">(use {"{{input}}"} for the previous step's output)</span>
              </Label>
              <Textarea
                value={step.config.prompt ?? ""}
                placeholder={`Leave blank to use the default ${step.type} prompt`}
                className="text-xs font-mono h-20 resize-none mt-1"
                onChange={e => onUpdate({ ...step, config: { ...step.config, prompt: e.target.value } })}
              />
            </div>
          )}

          {step.type === "ai-classify" && (
            <div>
              <Label className="text-xs text-muted-foreground">Categories (comma-separated)</Label>
              <Input
                value={(step.config.categories ?? []).join(", ")}
                placeholder="urgent, routine, ignore"
                className="h-7 text-sm mt-1"
                onChange={e => onUpdate({ ...step, config: { ...step.config, categories: e.target.value.split(",").map(s => s.trim()).filter(Boolean) } })}
              />
            </div>
          )}

          {step.type === "ai-enrich" && (
            <div>
              <Label className="text-xs text-muted-foreground">Fields to extract (comma-separated)</Label>
              <Input
                value={(step.config.fields ?? []).join(", ")}
                placeholder="summary, sentiment, key_topics, action_items"
                className="h-7 text-sm mt-1"
                onChange={e => onUpdate({ ...step, config: { ...step.config, fields: e.target.value.split(",").map(s => s.trim()).filter(Boolean) } })}
              />
            </div>
          )}

          {step.type === "ai-summarize" && (
            <div>
              <Label className="text-xs text-muted-foreground">Max words</Label>
              <Input
                type="number" value={step.config.maxWords ?? 100} min={20} max={500}
                className="h-7 text-sm mt-1 w-24"
                onChange={e => onUpdate({ ...step, config: { ...step.config, maxWords: Number(e.target.value) } })}
              />
            </div>
          )}

          {step.type === "filter" && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label className="text-xs text-muted-foreground">Field</Label>
                <Input value={step.config.field ?? ""} placeholder="classification" className="h-7 text-sm mt-1"
                  onChange={e => onUpdate({ ...step, config: { ...step.config, field: e.target.value } })} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Allowed values</Label>
                <Input value={(step.config.values ?? []).join(", ")} placeholder="urgent, routine" className="h-7 text-sm mt-1"
                  onChange={e => onUpdate({ ...step, config: { ...step.config, values: e.target.value.split(",").map(s => s.trim()).filter(Boolean) } })} />
              </div>
            </div>
          )}

          {step.type === "condition" && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <Label className="text-xs text-muted-foreground">Field</Label>
                <Input value={step.config.field ?? ""} placeholder="score" className="h-7 text-sm mt-1"
                  onChange={e => onUpdate({ ...step, config: { ...step.config, field: e.target.value } })} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Operator</Label>
                <select value={step.config.operator ?? "equals"} className="h-7 text-sm mt-1 w-full rounded-md border border-input bg-background px-2 text-foreground"
                  onChange={e => onUpdate({ ...step, config: { ...step.config, operator: e.target.value } })}>
                  <option value="equals">equals</option>
                  <option value="contains">contains</option>
                  <option value="gt">greater than</option>
                  <option value="lt">less than</option>
                </select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Value</Label>
                <Input value={step.config.value ?? ""} placeholder="urgent" className="h-7 text-sm mt-1"
                  onChange={e => onUpdate({ ...step, config: { ...step.config, value: e.target.value } })} />
              </div>
            </div>
          )}

          {step.type === "map" && (
            <div>
              <Label className="text-xs text-muted-foreground">Fields to keep (comma-separated, blank = all)</Label>
              <Input value={(step.config.fields ?? []).join(", ")} placeholder="from, subject, classification, draft"
                className="h-7 text-sm mt-1"
                onChange={e => onUpdate({ ...step, config: { ...step.config, fields: e.target.value.split(",").map(s => s.trim()).filter(Boolean) } })} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ChainBuilder() {
  const { headers } = useAuth();
  const { toast } = useToast();

  const [stepTypes, setStepTypes] = useState<StepType[]>([]);
  const [chains, setChains] = useState<Chain[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editSteps, setEditSteps] = useState<ChainStep[]>([]);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [showRunInput, setShowRunInput] = useState(false);
  const [runInput, setRunInput] = useState("");
  const [showAddStep, setShowAddStep] = useState(false);
  const [runHistories, setRunHistories] = useState<Record<string, any[]>>({});
  const [loadingHistory, setLoadingHistory] = useState(false);

  const load = useCallback(async () => {
    try {
      const [chainsRes, typesRes] = await Promise.all([
        fetch(`${API_BASE}/api/chains`, { headers }),
        fetch(`${API_BASE}/api/chains/step-types`, { headers }),
      ]);
      const chainsData = await chainsRes.json();
      const typesData  = await typesRes.json();
      setChains(chainsData.chains ?? []);
      setStepTypes(typesData.stepTypes ?? []);
    } catch { /* noop */ }
  }, [headers]);

  useEffect(() => { load(); }, [load]);

  const selectChain = useCallback((chain: Chain) => {
    setSelectedId(chain.id);
    setEditName(chain.name);
    setEditDesc(chain.description ?? "");
    setEditSteps((chain.steps ?? []).map((s, i) => ({ ...s, _key: `${i}-${s.type}` })));
    setRunResult(null);
  }, []);

  const newChain = () => {
    setSelectedId(null);
    setEditName("My Chain");
    setEditDesc("");
    setEditSteps([]);
    setRunResult(null);
  };

  const addStep = (type: string) => {
    const meta = stepTypes.find(t => t.type === type);
    setEditSteps(s => [...s, { type, name: meta?.label ?? type, config: {}, _key: `${Date.now()}-${type}` }]);
    setShowAddStep(false);
  };

  const updateStep = (i: number, s: ChainStep) => setEditSteps(steps => steps.map((x, j) => j === i ? s : x));
  const removeStep = (i: number) => setEditSteps(steps => steps.filter((_, j) => j !== i));
  const moveStep   = (i: number, dir: "up" | "down") => {
    setEditSteps(steps => {
      const arr = [...steps];
      const j   = dir === "up" ? i - 1 : i + 1;
      if (j < 0 || j >= arr.length) return arr;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return arr;
    });
  };

  const save = async () => {
    if (!editName.trim()) { toast({ title: "Name required", variant: "destructive" }); return; }
    setSaving(true);
    const body = { name: editName.trim(), description: editDesc, steps: editSteps.map(({ _key, ...s }) => s) };
    try {
      const url    = selectedId ? `${API_BASE}/api/chains/${selectedId}` : `${API_BASE}/api/chains`;
      const method = selectedId ? "PUT" : "POST";
      const res    = await fetch(url, { method, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data   = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed");
      toast({ title: "Chain saved" });
      await load();
      if (!selectedId && data.chain) selectChain(data.chain);
    } catch (err: any) {
      toast({ title: "Save failed", description: err?.message, variant: "destructive" });
    }
    setSaving(false);
  };

  const runChain = async () => {
    if (!selectedId) { toast({ title: "Save the chain first", variant: "destructive" }); return; }
    setRunning(true);
    setRunResult(null);
    try {
      let inputData = {};
      if (runInput.trim()) {
        try { inputData = JSON.parse(runInput); }
        catch { inputData = { text: runInput }; }
      }
      const res  = await fetch(`${API_BASE}/api/chains/${selectedId}/run`, {
        method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ input: inputData }),
      });
      const data = await res.json() as RunResult;
      setRunResult(data);
      if (data.ok) toast({ title: "Chain complete", description: `${data.stepsOutput.length} steps executed` });
      else toast({ title: "Chain failed", description: data.error ?? "Unknown error", variant: "destructive" });
    } catch (err: any) {
      toast({ title: "Run failed", description: err?.message, variant: "destructive" });
    }
    setRunning(false);
  };

  const loadHistory = async (id: string) => {
    setLoadingHistory(true);
    try {
      const res  = await fetch(`${API_BASE}/api/chains/${id}/runs`, { headers });
      const data = await res.json();
      setRunHistories(h => ({ ...h, [id]: data.runs ?? [] }));
    } catch { /* noop */ }
    setLoadingHistory(false);
  };

  const deleteChain = async (id: string) => {
    if (!confirm("Delete this chain?")) return;
    await fetch(`${API_BASE}/api/chains/${id}`, { method: "DELETE", headers });
    if (selectedId === id) newChain();
    await load();
  };

  const stepGroups = stepTypes.reduce<Record<string, StepType[]>>((acc, t) => {
    (acc[t.group] = acc[t.group] ?? []).push(t); return acc;
  }, {});

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Chain Builder</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Visual multi-step AI workflow editor — compose steps, save chains, run them manually or via automation.
          </p>
        </div>
        <Button size="sm" onClick={newChain} variant="outline">
          <Plus className="w-3.5 h-3.5 mr-1.5" /> New chain
        </Button>
      </div>

      <div className="grid grid-cols-[260px_1fr] gap-6">
        {/* ── Sidebar: chain list ─────────────────────────────────────────── */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide px-1 mb-2">Saved chains</div>
          {chains.length === 0 && (
            <div className="text-xs text-muted-foreground/60 px-1">No chains yet — create one →</div>
          )}
          {chains.map(chain => (
            <div key={chain.id}
              className={`rounded-lg border p-3 cursor-pointer transition-colors space-y-1 ${selectedId === chain.id ? "border-primary/40 bg-primary/5" : "border-border/40 hover:border-border/70 bg-background"}`}
              onClick={() => selectChain(chain)}>
              <div className="flex items-start justify-between gap-1">
                <span className="text-sm font-medium text-foreground truncate">{chain.name}</span>
                <Button variant="ghost" size="icon" className="h-5 w-5 shrink-0 text-muted-foreground/40 hover:text-destructive"
                  onClick={e => { e.stopPropagation(); deleteChain(chain.id); }}>
                  <X className="w-3 h-3" />
                </Button>
              </div>
              {chain.description && <div className="text-xs text-muted-foreground truncate">{chain.description}</div>}
              <div className="flex items-center gap-1">
                <Badge variant="outline" className="text-xs border-border/30 h-4 px-1">
                  {Array.isArray(chain.steps) ? chain.steps.length : 0} steps
                </Badge>
                <Badge variant="outline" className="text-xs border-border/30 h-4 px-1">
                  <Clock className="w-2.5 h-2.5 mr-0.5" />{chain.trigger_type}
                </Badge>
              </div>
            </div>
          ))}
        </div>

        {/* ── Editor ─────────────────────────────────────────────────────── */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <div>
                  <Input value={editName} onChange={e => setEditName(e.target.value)}
                    placeholder="Chain name" className="text-lg font-semibold h-9 border-0 border-b rounded-none px-0 focus-visible:ring-0 text-foreground bg-transparent" />
                  <Input value={editDesc} onChange={e => setEditDesc(e.target.value)}
                    placeholder="Description (optional)" className="text-xs h-7 border-0 px-0 focus-visible:ring-0 text-muted-foreground bg-transparent" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Steps */}
              {editSteps.length === 0 && (
                <div className="flex flex-col items-center justify-center border border-dashed border-border/40 rounded-lg py-10 text-center space-y-2">
                  <Workflow className="w-8 h-8 text-muted-foreground/30" />
                  <div className="text-sm text-muted-foreground">No steps yet</div>
                  <div className="text-xs text-muted-foreground/60">Click "Add step" to build your chain</div>
                </div>
              )}
              {editSteps.map((step, i) => (
                <div key={step._key} className="flex gap-2">
                  <div className="flex-1">
                    <StepCard step={step} index={i} total={editSteps.length}
                      onUpdate={s => updateStep(i, s)}
                      onRemove={() => removeStep(i)}
                      onMove={dir => moveStep(i, dir)} />
                  </div>
                </div>
              ))}

              {/* Add step */}
              {showAddStep ? (
                <div className="border border-border rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Choose a step type</span>
                    <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => setShowAddStep(false)}>
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                  {Object.entries(stepGroups).map(([group, types]) => (
                    <div key={group}>
                      <div className="text-xs font-medium text-muted-foreground/60 uppercase tracking-wide mb-1">{group}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {types.map(t => (
                          <Button key={t.type} variant="outline" size="sm" className="h-7 text-xs"
                            onClick={() => addStep(t.type)} title={t.description}>
                            {t.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setShowAddStep(true)} className="w-full border-dashed">
                  <Plus className="w-3.5 h-3.5 mr-1.5" /> Add step
                </Button>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2 pt-1 border-t border-border/30">
                <Button size="sm" onClick={save} disabled={saving}>
                  {saving ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Save className="w-3.5 h-3.5 mr-1.5" />}
                  Save
                </Button>
                {selectedId && (
                  <>
                    <Button variant="outline" size="sm" onClick={() => setShowRunInput(v => !v)}>
                      {showRunInput ? <EyeOff className="w-3.5 h-3.5 mr-1.5" /> : <Eye className="w-3.5 h-3.5 mr-1.5" />}
                      {showRunInput ? "Hide input" : "Set input"}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={runChain} disabled={running}>
                      {running ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Play className="w-3.5 h-3.5 mr-1.5" />}
                      Run
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => loadHistory(selectedId)} disabled={loadingHistory}>
                      <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loadingHistory ? "animate-spin" : ""}`} />
                      History
                    </Button>
                  </>
                )}
              </div>

              {showRunInput && (
                <div>
                  <Label className="text-xs text-muted-foreground">
                    Input data (JSON or plain text — passed to step 1)
                  </Label>
                  <Textarea value={runInput} onChange={e => setRunInput(e.target.value)}
                    placeholder='{"text": "Classify this content..."}'
                    className="text-xs font-mono h-20 resize-none mt-1" />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Run result */}
          {runResult && (
            <Card className={`border ${runResult.ok ? "border-emerald-500/20 bg-emerald-500/5" : "border-red-500/20 bg-red-500/5"}`}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  {runResult.ok
                    ? <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    : <AlertTriangle className="w-4 h-4 text-red-400" />
                  }
                  Run {runResult.status} · {runResult.stepsOutput.length} steps
                  {runResult.error && <span className="text-red-400 font-normal text-xs ml-2">{runResult.error}</span>}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {/* Per-step timeline */}
                {runResult.stepsOutput.map((s: any, i: number) => (
                  <div key={i} className="flex items-start gap-2">
                    <div className={`mt-0.5 w-1.5 h-1.5 rounded-full shrink-0 ${s.status === "ok" ? "bg-emerald-400" : "bg-red-400"}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-muted-foreground">{i + 1}</span>
                        <Badge variant="outline" className="text-xs border-border/30">{s.stepType}</Badge>
                        <span className="text-xs text-foreground">{s.stepName}</span>
                        <span className="text-xs text-muted-foreground/60 ml-auto">{s.durationMs}ms</span>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5 ml-6">{s.log}</div>
                    </div>
                  </div>
                ))}

                {/* Final output */}
                {runResult.output != null && (
                  <div className="mt-2 pt-2 border-t border-border/20">
                    <div className="text-xs text-muted-foreground mb-1 font-medium">Final output:</div>
                    <pre className="text-xs font-mono text-foreground/80 bg-muted/20 rounded p-2 overflow-auto max-h-48">
                      {JSON.stringify(runResult.output, null, 2)}
                    </pre>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Run history */}
          {selectedId && runHistories[selectedId] && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Run History</CardTitle>
              </CardHeader>
              <CardContent>
                {runHistories[selectedId].length === 0 && (
                  <div className="text-xs text-muted-foreground">No runs yet.</div>
                )}
                <div className="space-y-1">
                  {runHistories[selectedId].map((run: any) => (
                    <div key={run.id} className="flex items-center gap-2 text-xs py-1 border-b border-border/10 last:border-0">
                      <div className={`w-1.5 h-1.5 rounded-full ${run.status === "completed" ? "bg-emerald-400" : run.status === "failed" ? "bg-red-400" : "bg-amber-400"}`} />
                      <span className="text-muted-foreground font-mono">{run.id.slice(0, 8)}</span>
                      <Badge variant="outline" className="text-xs border-border/30 h-4 px-1">{run.status}</Badge>
                      <span className="text-muted-foreground/60">{new Date(run.started_at).toLocaleString()}</span>
                      {run.error && <span className="text-red-400 truncate max-w-[200px]">{run.error}</span>}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
