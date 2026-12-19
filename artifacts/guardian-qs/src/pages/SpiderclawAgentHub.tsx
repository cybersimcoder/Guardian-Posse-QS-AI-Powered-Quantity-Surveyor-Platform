import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { useState, useEffect, useCallback } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { isOfflineHub } from "@/lib/hubUrl";
import { SpiderclawOperatorGuide } from "@/components/SpiderclawOperatorGuide";
import SpiderclawInferenceWorkflow from "@/components/SpiderclawInferenceWorkflow";
import ProvenanceLegend, { freshAt, observedAt } from "@/components/ProvenanceLegend";
import { modelDisplayName, modelFingerprintSentence } from "../../../../desktop/lsoa-agent/src-main/model-display";
import { useAgentChoice } from "@/lib/agent-choice";
import GpCloudAgentPanel from "@/components/GpCloudAgentPanel";
import JillSpiderclawChannel from "@/components/JillSpiderclawChannel";

const API = getApiBase();

async function agentRequest<T>(path: string, options: RequestInit = {}): Promise<T | null> {
  const response = await fetch(`${API}/api/spiderclaw/agent${path}`, {
    ...options,
    credentials: "include",
    headers: apiHeaders(options.headers as Record<string, string> | undefined),
  });
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => null) as (T & { error?: string; detail?: string }) | null;
  if (!response.ok) {
    throw new Error(payload?.detail || payload?.error || `Agent Hub returned HTTP ${response.status}`);
  }
  if (!payload) throw new Error("Agent Hub returned an empty response");
  return payload;
}

function openMacHub(tab: Tab = "status") {
  if (typeof window !== "undefined") {
    window.location.assign(`http://127.0.0.1:5173/spiderclaw-agent-hub?tab=${tab}`);
  }
}

type Tab = "status" | "command" | "briefing" | "audit" | "ctf";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ChecklistItem { id: string; label: string; status: "pass" | "warn" | "fail" | "info"; detail: string; }
interface Checklist {
  readiness: "ready" | "partial" | "not-ready";
  passCount: number; warnCount: number; failCount: number;
  provider: { isLocal: boolean; model: string; baseUrl: string };
  online: boolean; models: string[]; modelDigest?: string;
  items: ChecklistItem[];
  ts: string;
}
interface CommandProposal { proposed: string; gate: { allowed: boolean; reason?: string }; task: string; }
interface CommandExecResult { id: number; command: string; stdout: string; stderr: string; exitCode: number; outputHash: string; durationMs: number; receipt: string; }
interface CommandHistoryRow { id: number; created_at: string; task_description: string; proposed_command: string; executed: boolean; exit_code: number | null; output_hash: string | null; allowed: boolean; deny_reason: string | null; duration_ms: number; }
interface DbDoctor { dbSize: string; activeConnections: number; bloatTables: { relname: string; dead_pct: string; total_size: string }[]; largestTables: { relname: string; total_size: string }[]; unusedIndexes: { indexrelname: string; idx_scan: string; table_size: string }[]; recommendations: string[]; health: string; }
interface FirewallReport { source: string; rules: string; risk?: string; findings?: string[]; recommendations?: string[]; }
interface Briefing { id: number | string; date_key: string; narrative: string; action_items: string[]; model: string; token_count: number; created_at: string; output_hash?: string; receipt_tag?: string; inferenceAudit?: { status: string; governance: string }; }
interface AuditRow { id: number; created_at: string; user_label: string; model: string; route: string; prompt_hash: string; response_hash: string; duration_ms: number; token_count: number; source_kind?: string; outcome?: string; }
interface AuditStats { total_inferences: string; unique_models: string; avg_duration_ms: string | null; total_tokens: string; }
interface AuditVerification { id: number; bindingValid: boolean; governance: string; receiverAdmission: string; explanation: string; }

// ── Shared helpers ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: ChecklistItem["status"] }) {
  const styles: Record<string, string> = {
    pass: "bg-green-500/15 text-green-400 border-green-500/30",
    warn: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
    fail: "bg-red-500/15 text-red-400 border-red-500/30",
    info: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  };
  return (
    <span className={`text-xs font-mono px-2 py-0.5 rounded border ${styles[status] ?? styles.info}`}>
      {status === "pass" ? "✓ PASS" : status === "fail" ? "✗ FAIL" : status === "warn" ? "⚠ WARN" : "ℹ INFO"}
    </span>
  );
}

function ReadinessBadge({ readiness }: { readiness: Checklist["readiness"] }) {
  const map: Record<string, string> = {
    "ready": "bg-green-500/20 text-green-300 border-green-500/40",
    "partial": "bg-yellow-500/20 text-yellow-300 border-yellow-500/40",
    "not-ready": "bg-red-500/20 text-red-300 border-red-500/40",
  };
  const label: Record<string, string> = { "ready": "READY", "partial": "PARTIAL", "not-ready": "NOT READY" };
  return (
    <span className={`px-3 py-1 rounded border text-sm font-bold tracking-wider ${map[readiness]}`}>
      {label[readiness]}
    </span>
  );
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

// ── Tab: Status ───────────────────────────────────────────────────────────────

function StatusTab() {
  const [data, setData] = useState<Checklist | null>(null);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [probe, setProbe] = useState<{ online: boolean; latencyMs: number | null; recommendation: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await agentRequest<Checklist>("/checklist"));
    } catch (cause) {
      setData(null);
      setError(cause instanceof Error ? cause.message : "Checklist unavailable");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const refresh = () => { void load(); };
    window.addEventListener("spiderclaw-audit-updated", refresh);
    return () => window.removeEventListener("spiderclaw-audit-updated", refresh);
  }, [load]);

  async function runProbe() {
    setProbing(true);
    try {
      setProbe(await agentRequest("/internet-probe"));
    } finally { setProbing(false); }
  }

  if (loading) return <div className="text-sm text-muted-foreground animate-pulse p-4">Running readiness checks…</div>;
  if (!data || !freshAt(data.ts, now) || error) return <div className="border border-amber-500/30 rounded p-4 text-sm text-amber-300" data-testid="status-spider-readiness-unknown">Readiness unknown: {error ?? "checklist is stale or timestamp unavailable"}. Source: local Mac Hub agent checklist · last checked {observedAt(data?.ts)}. Refresh on the Mac Hub to recheck.<button className="ml-3 underline" onClick={load} data-testid="button-refresh-spider-readiness">Refresh</button><ProvenanceLegend /></div>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <ReadinessBadge readiness={data.readiness} />
          <span className="text-sm text-muted-foreground">
            {data.passCount} pass · {data.warnCount} warn · {data.failCount} fail
          </span>
        </div>
        <div className="flex gap-2">
          <button className="text-xs border border-border px-3 py-1.5 rounded hover:bg-muted" onClick={load}>↺ Refresh</button>
          <button className="text-xs border border-border px-3 py-1.5 rounded hover:bg-muted disabled:opacity-50" onClick={runProbe} disabled={probing}>
            {probing ? "Probing…" : "Internet Probe"}
          </button>
        </div>
      </div>
      <div className="border border-cyan-500/25 bg-cyan-500/5 rounded px-4 py-3 text-xs leading-relaxed text-muted-foreground" data-testid="status-spider-local-provenance">
        <span className="font-mono text-cyan-300 uppercase tracking-widest">Local Hub observation</span>
        <p className="mt-1">Readiness {data.readiness} · Source: local Mac Hub /api/spiderclaw/agent/checklist · checked {observedAt(data.ts)}. This check is not a journal delivery receipt.</p>
        <p className="mt-1">Local journal delivery: unknown in this view. Check journal delivery only on the local Hub; this page does not query the loopback-only governance journal. Device signature and physical execution: unknown.</p>
        <ProvenanceLegend />
      </div>

      {/* Probe result */}
      {probe && (
        <div className={`border rounded px-4 py-3 text-sm ${probe.online ? "border-green-500/40 bg-green-500/5" : "border-yellow-500/40 bg-yellow-500/5"}`}>
          <span className="font-medium">{probe.online ? "🟢 Online" : "🟡 Offline"}</span>
          {probe.latencyMs && <span className="ml-2 text-muted-foreground">{probe.latencyMs}ms</span>}
          <p className="text-muted-foreground mt-1 text-xs">{probe.recommendation}</p>
        </div>
      )}

      {/* Hosted-mode context note */}
      {!data.provider.isLocal && (
        <div className="border border-blue-500/30 bg-blue-500/8 rounded px-4 py-3 text-sm text-blue-300">
          <span className="font-semibold">ℹ Hosted AI mode active.</span>{" "}
          Ollama prerequisites only apply to fully-offline / local-first deployments.
          Ollama and model checks are shown as <span className="font-mono">INFO</span> — not failures — for this deployment.
          To use a local Ollama model, set <span className="font-mono">AI_PROVIDER_DEFAULT=local</span> in your environment.
        </div>
      )}

      {/* Provider */}
      <div className="border border-border rounded px-4 py-3 flex items-center gap-4 flex-wrap text-sm">
        <div>
          <span className="text-muted-foreground text-xs">AI Provider</span>
          <p className="font-mono font-medium">{data.provider.isLocal ? "Local (Ollama)" : "Hosted"}</p>
        </div>
        <div>
          <span className="text-muted-foreground text-xs">Model</span>
          <p className="font-medium" title={`Configured model tag: ${data.provider.model}`}>{modelDisplayName(data.provider.model)}</p>
          {data.provider.isLocal && <p className="text-xs text-muted-foreground">
            {modelFingerprintSentence(data.modelDigest) ?? "No exact model fingerprint was reported."}
          </p>}
        </div>
        <div>
          <span className="text-muted-foreground text-xs">Installed models</span>
          <p className="text-xs">{data.provider.isLocal ? (data.models.length === 0 ? "None detected" : data.models.map(modelDisplayName).join(", ")) : "Not applicable — hosted"}</p>
          {data.provider.isLocal && data.models.length > 0 && <details className="mt-1 text-xs">
            <summary>Exact model tags and fingerprint</summary>
            <p className="break-all font-mono">{data.models.join(", ")}</p>
            {modelFingerprintSentence(data.modelDigest) && <p className="break-all font-mono">{data.modelDigest}</p>}
            <p>The sentence is a memory aid for the configured model, not a unique ID. The full fingerprint remains the exact identifier.</p>
          </details>}
        </div>
      </div>

      {/* Checklist */}
      <ul className="space-y-2">
        {data.items.map(item => (
          <li key={item.id} className="border border-border rounded px-4 py-3 flex items-start gap-4">
            <StatusBadge status={item.status} />
            <div className="min-w-0">
              <p className="text-sm font-medium">{item.label}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{item.detail}</p>
              {item.id === "rag" && <a className="mt-1 inline-block text-xs underline" href="/spiderclaw-rag">Review local corpus and authorized document intake</a>}
              {item.id === "jobs" && <a className="mt-1 inline-block text-xs underline" href="/spiderclaw-jobs">Review scheduled jobs</a>}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">Last checked: {fmt(data.ts)}</p>
    </div>
  );
}

// ── Tab: Command Lab ──────────────────────────────────────────────────────────

function CommandTab() {
  const [task, setTask] = useState("");
  const [proposing, setProposing] = useState(false);
  const [proposal, setProposal] = useState<CommandProposal | null>(null);
  const [executing, setExecuting] = useState(false);
  const [execResult, setExecResult] = useState<CommandExecResult | null>(null);
  const [history, setHistory] = useState<CommandHistoryRow[]>([]);
  const [dbDoc, setDbDoc] = useState<DbDoctor | null>(null);
  const [fwReport, setFwReport] = useState<FirewallReport | null>(null);
  const [loadingDb, setLoadingDb] = useState(false);
  const [loadingFw, setLoadingFw] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setHistory(await agentRequest<CommandHistoryRow[]>("/command/history") ?? []);
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  async function propose() {
    if (!task.trim()) return;
    setProposing(true); setProposal(null); setExecResult(null); setError(null);
    try {
      const d = await agentRequest<CommandProposal>("/command/propose", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: task.trim() }),
      });
      if (!d) throw new Error("No command proposal was returned");
      setProposal(d);
    } catch (e) { setError((e as Error).message); }
    finally { setProposing(false); }
  }

  async function execute() {
    if (!proposal?.proposed) return;
    setExecuting(true); setExecResult(null); setError(null);
    try {
      const d = await agentRequest<CommandExecResult>("/command/execute", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: proposal.proposed, task: proposal.task }),
      });
      if (!d) throw new Error("No command receipt was returned");
      setExecResult(d);
      loadHistory();
    } catch (e) { setError((e as Error).message); }
    finally { setExecuting(false); }
  }

  async function loadDbDoctor() {
    setLoadingDb(true);
    try {
      setDbDoc(await agentRequest("/db-doctor"));
    } catch (e) { setError((e as Error).message); }
    finally { setLoadingDb(false); }
  }

  async function loadFirewall() {
    setLoadingFw(true);
    try {
      setFwReport(await agentRequest("/firewall"));
    } catch (e) { setError((e as Error).message); }
    finally { setLoadingFw(false); }
  }

  const riskColor: Record<string, string> = { low: "text-green-400", medium: "text-yellow-400", high: "text-red-400" };

  return (
    <div className="space-y-6">
      {error && <div className="border border-red-500/40 bg-red-500/10 text-red-300 text-sm px-4 py-3 rounded">{error}</div>}

      {/* ── Propose ── */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Propose Command</h3>
        <div className="flex gap-2">
          <input
            className="flex-1 bg-background border border-border rounded px-3 py-2 text-sm"
            placeholder="Describe a task (e.g. 'check disk usage', 'show active connections', 'vacuum bloated tables')"
            value={task} onChange={e => setTask(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") propose(); }}
          />
          <button className="bg-primary text-primary-foreground text-sm px-5 py-2 rounded disabled:opacity-50" onClick={propose} disabled={proposing || !task.trim()}>
            {proposing ? "Proposing…" : "Propose"}
          </button>
        </div>

        {proposal && (
          <div className={`border rounded p-4 space-y-3 ${proposal.gate.allowed ? "border-green-500/40" : "border-red-500/40"}`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <code className="font-mono text-sm bg-muted px-3 py-1.5 rounded">{proposal.proposed}</code>
              <span className={`text-xs font-bold ${proposal.gate.allowed ? "text-green-400" : "text-red-400"}`}>
                {proposal.gate.allowed ? "✓ ALLOWED" : "✗ BLOCKED"}
              </span>
            </div>
            {proposal.gate.reason && <p className="text-xs text-red-400">{proposal.gate.reason}</p>}
            {proposal.gate.allowed && (
              <button className="bg-primary text-primary-foreground text-xs px-4 py-1.5 rounded disabled:opacity-50" onClick={execute} disabled={executing}>
                {executing ? "Executing…" : "▶ Execute with Receipt"}
              </button>
            )}
          </div>
        )}

        {execResult && (
          <div className="border border-border rounded p-4 space-y-2">
            <div className="flex items-center gap-3 text-xs">
              <span className={execResult.exitCode === 0 ? "text-green-400" : "text-red-400"}>
                exit {execResult.exitCode}
              </span>
              <span className="text-muted-foreground">{execResult.durationMs}ms</span>
              <span className="font-mono text-muted-foreground">Receipt: {execResult.receipt}</span>
            </div>
            {execResult.stdout && (
              <pre className="bg-muted/40 rounded px-3 py-2 text-xs font-mono overflow-auto max-h-48 whitespace-pre-wrap">{execResult.stdout}</pre>
            )}
            {execResult.stderr && (
              <pre className="bg-red-500/10 rounded px-3 py-2 text-xs font-mono text-red-300 overflow-auto max-h-24 whitespace-pre-wrap">{execResult.stderr}</pre>
            )}
          </div>
        )}
      </section>

      {/* ── DB Doctor ── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">DB Doctor</h3>
          <button className="text-xs border border-border px-3 py-1 rounded hover:bg-muted disabled:opacity-50" onClick={loadDbDoctor} disabled={loadingDb}>
            {loadingDb ? "Analyzing…" : dbDoc ? "Re-analyze" : "Analyze Database"}
          </button>
        </div>
        {dbDoc && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "DB Size", value: dbDoc.dbSize },
                { label: "Active Connections", value: String(dbDoc.activeConnections) },
                { label: "Health", value: dbDoc.health === "good" ? "✓ Good" : "⚠ Attention needed" },
              ].map(s => (
                <div key={s.label} className="border border-border rounded px-3 py-2">
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className="font-mono text-sm font-medium">{s.value}</p>
                </div>
              ))}
            </div>
            {dbDoc.bloatTables.length > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Bloated tables</p>
                <div className="space-y-1">
                  {dbDoc.bloatTables.slice(0, 5).map(t => (
                    <div key={t.relname} className="flex items-center justify-between text-xs border border-yellow-500/20 rounded px-3 py-1.5 bg-yellow-500/5">
                      <span className="font-mono">{t.relname}</span>
                      <span className="text-yellow-400">{t.dead_pct}% dead · {t.total_size}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {dbDoc.recommendations.length > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Suggested commands</p>
                {dbDoc.recommendations.map((r, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <code className="text-xs font-mono bg-muted px-2 py-1 rounded flex-1">{r}</code>
                    <button className="text-xs text-primary hover:underline" onClick={() => { setTask(r); }}>Use as task</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── Firewall ── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Firewall Advisor</h3>
          <button className="text-xs border border-border px-3 py-1 rounded hover:bg-muted disabled:opacity-50" onClick={loadFirewall} disabled={loadingFw}>
            {loadingFw ? "Assessing…" : fwReport ? "Re-assess" : "Read Firewall Rules"}
          </button>
        </div>
        {fwReport && (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">Source: {fwReport.source}</span>
              {fwReport.risk && <span className={`text-xs font-bold ${riskColor[fwReport.risk] ?? ""}`}>Risk: {fwReport.risk.toUpperCase()}</span>}
            </div>
            {fwReport.findings?.length ? (
              <ul className="space-y-1">{fwReport.findings.map((f, i) => <li key={i} className="text-xs text-muted-foreground">• {f}</li>)}</ul>
            ) : null}
            {fwReport.recommendations?.length ? (
              <div>
                <p className="text-xs text-muted-foreground mb-1">Recommendations</p>
                <ul className="space-y-1">{fwReport.recommendations.map((r, i) => <li key={i} className="text-xs text-yellow-300">→ {r}</li>)}</ul>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {/* ── History ── */}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Command History</h3>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No commands executed yet.</p>
        ) : (
          <div className="space-y-1.5">
            {history.slice(0, 15).map(row => (
              <div key={row.id} className="border border-border/60 rounded px-3 py-2 text-xs flex items-start gap-3">
                <span className={row.allowed ? (row.exit_code === 0 ? "text-green-400" : "text-red-400") : "text-muted-foreground/60"}>
                  {row.executed ? (row.exit_code === 0 ? "✓" : "✗") : row.allowed ? "—" : "⊘"}
                </span>
                <code className="font-mono flex-1 truncate">{row.proposed_command}</code>
                {row.output_hash && <span className="font-mono text-muted-foreground/60">#{row.output_hash}</span>}
                <span className="text-muted-foreground/60 shrink-0">{fmt(row.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ── Tab: Daily Briefing ───────────────────────────────────────────────────────

function BriefingTab() {
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [history, setHistory] = useState<Briefing[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [selected, setSelected] = useState<Briefing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [legacyView, setLegacyView] = useState(false);

  const loadLatest = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [latest, prior] = await Promise.all([
        agentRequest<Briefing>("/briefing/latest"),
        agentRequest<Briefing[]>("/briefing/history"),
      ]);
      setBriefing(latest);
      setSelected(latest);
      setHistory(prior ?? []);
      setLegacyView(false);
    } catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadLatest(); }, [loadLatest]);

  async function generate() {
    setGenerating(true); setError(null);
    try {
      const d = await agentRequest<Briefing>("/briefing/generate", { method: "POST" });
      if (!d) throw new Error("No briefing receipt was returned");
      setBriefing(d); setSelected(d);
      setHistory(prev => [d, ...(legacyView ? [] : prev).filter(h => h.id !== d.id)].slice(0, 30));
      setLegacyView(false);
      window.dispatchEvent(new Event("spiderclaw-audit-updated"));
    } catch (e) { setError((e as Error).message); }
    finally { setGenerating(false); }
  }

  if (loading) return <div className="text-sm text-muted-foreground animate-pulse p-4">Loading briefing… (this may take 30–90s on a local model)</div>;

  return (
    <div className="space-y-6">
      {error && <div className="border border-red-500/40 bg-red-500/10 text-red-300 text-sm px-4 py-3 rounded">{error}</div>}

      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold">{selected?.date_key ?? "Today's Briefing"}</h3>
           {selected && <p className="text-xs text-muted-foreground" title={`Recorded engine: ${selected.model}`}>{modelDisplayName(selected.model)} · {selected.token_count} tokens · {fmt(selected.created_at)}{selected.receipt_tag ? ` · ${selected.receipt_tag}` : ""}</p>}
        </div>
        <button className="bg-primary text-primary-foreground text-sm px-4 py-2 rounded disabled:opacity-50" onClick={generate} disabled={generating}>
          {generating ? "Generating… (~60s)" : "⚡ Generate Now"}
        </button>
      </div>

      <div className="grid sm:grid-cols-[200px,1fr] gap-4">
        {/* History sidebar */}
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest mb-2">History</p>
          <button className="mb-2 text-left text-xs underline" onClick={async () => {
            setError(null);
            try {
              const prior = await agentRequest<Briefing[]>("/briefing/history?scope=legacy");
              setHistory(prior ?? []); setSelected(null); setLegacyView(true);
            } catch (cause) { setError(cause instanceof Error ? cause.message : "Legacy history unavailable"); }
          }}>Review legacy history · owner only</button>
          <button className="mb-2 block text-left text-xs underline" onClick={loadLatest}>Return to current operator history</button>
          {legacyView && <p className="mb-2 text-xs text-amber-200">Unattributed legacy records. Owner read only; this does not assign ownership or authenticate historical checksums.</p>}
          {history.map(h => (
            <button
              key={h.id}
              className={`w-full text-left px-3 py-2 rounded text-xs border ${selected?.id === h.id ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}
              onClick={() => setSelected(h)}
            >
              <p className="font-medium">{h.date_key}</p>
              <p className="text-muted-foreground">{h.token_count} tok</p>
            </button>
          ))}
          {history.length === 0 && <p className="text-xs text-muted-foreground">No history yet.</p>}
        </div>

        {/* Narrative */}
        <div className="space-y-4">
          {selected ? (
            <>
              <div className="bg-background/40 border border-border rounded p-4 text-sm leading-relaxed whitespace-pre-wrap">
                {selected.narrative}
              </div>
              {selected.action_items?.length > 0 && (
                <div className="border border-primary/30 rounded p-4 space-y-2">
                  <p className="text-xs font-mono uppercase tracking-widest text-primary">Action Items</p>
                  <ul className="space-y-1.5">
                    {selected.action_items.map((item, i) => (
                      <li key={i} className="flex gap-2 text-sm">
                        <span className="text-primary font-bold shrink-0">{i + 1}.</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div className="border border-border rounded p-6 text-center text-sm text-muted-foreground">
              No briefing yet. Click "Generate Now" to create today's report.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Tab: Audit Trail ──────────────────────────────────────────────────────────

function AuditTab() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [stats, setStats] = useState<AuditStats | null>(null);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [filterModel, setFilterModel] = useState("");
  const [filterRoute, setFilterRoute] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verification, setVerification] = useState<AuditVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const LIMIT = 50;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) });
      if (filterModel) params.set("model", filterModel);
      if (filterRoute) params.set("route", filterRoute);
      const d = await agentRequest<{ rows: AuditRow[]; total: number; stats: AuditStats }>(`/inference-audit?${params}`);
      if (d) { setRows(d.rows); setTotal(d.total); setStats(d.stats); }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Audit unavailable");
    } finally { setLoading(false); }
  }, [offset, filterModel, filterRoute]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const refresh = () => { void load(); };
    window.addEventListener("spiderclaw-audit-updated", refresh);
    return () => window.removeEventListener("spiderclaw-audit-updated", refresh);
  }, [load]);
  async function verifyRow(id: number) {
    setVerifying(true); setVerification(null); setError(null);
    try { setVerification(await agentRequest<AuditVerification>(`/inference-audit?verifyId=${id}`)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Verification unavailable"); }
    finally { setVerifying(false); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Current API-session principal only. Deterministic output is retained but is not model inference.</p>
        <button className="rounded border border-border px-3 py-1.5 text-sm" disabled={loading} onClick={load}>Refresh audit</button>
      </div>
      {error && <div role="alert" className="rounded border border-amber-500/40 p-3 text-sm text-amber-200">{error} Earlier observations, if displayed, were not refreshed.</div>}
      {verification && <div role="status" className="rounded border border-border p-3 text-sm">
        Record {verification.id}: binding {verification.bindingValid ? "matches" : "unverified / invalid"} · governance {verification.governance} · receiver {verification.receiverAdmission}.
        <p className="mt-1 text-xs text-muted-foreground">{verification.explanation}</p>
      </div>}
      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Model attempts", value: parseInt(stats.total_inferences ?? "0").toLocaleString() },
            { label: "Unique Models", value: stats.unique_models },
            { label: "Mean model duration", value: stats.avg_duration_ms == null ? "—" : `${stats.avg_duration_ms} ms` },
            { label: "Reported tokens", value: parseInt(stats.total_tokens ?? "0").toLocaleString() },
          ].map(s => (
            <div key={s.label} className="border border-border rounded px-3 py-2">
              <p className="text-xs text-muted-foreground">{s.label}</p>
              <p className="font-mono text-sm font-bold">{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-2 flex-wrap">
        <input className="bg-background border border-border rounded px-3 py-1.5 text-sm w-40" placeholder="Filter model" value={filterModel} onChange={e => { setFilterModel(e.target.value); setOffset(0); }} />
        <input className="bg-background border border-border rounded px-3 py-1.5 text-sm w-40" placeholder="Filter route" value={filterRoute} onChange={e => { setFilterRoute(e.target.value); setOffset(0); }} />
        <button className="text-xs border border-border px-3 py-1.5 rounded hover:bg-muted" onClick={() => { setFilterModel(""); setFilterRoute(""); setOffset(0); }}>Clear</button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground animate-pulse">Loading…</p>
      ) : rows.length === 0 && !error ? (
        <div className="border border-border rounded p-6 text-center text-sm text-muted-foreground">
          No observations in this operator scope. Run the model check above, or use RAG, Relay Chat, Command Proposer or Briefing generation. Deterministic results are labeled separately. Legacy unscoped records are preserved, not automatically assigned to this session.
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  {["Time", "Model", "Route", "Input hash", "Output hash", "Duration", "Tokens", "Source / outcome", "Receipt"].map(h => (
                    <th key={h} className="text-left py-2 pr-4 font-mono uppercase tracking-widest">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.id} className="border-b border-border/40 hover:bg-muted/20">
                    <td className="py-2 pr-4 text-muted-foreground">{fmt(row.created_at)}</td>
                    <td className="py-2 pr-4" title={`Recorded engine: ${row.model}`}>{modelDisplayName(row.model)}</td>
                    <td className="py-2 pr-4 font-mono text-muted-foreground">{row.route}</td>
                    <td title={row.prompt_hash} className="py-2 pr-4 font-mono text-muted-foreground/60">{row.prompt_hash.slice(0, 16)}…</td>
                    <td title={row.response_hash} className="py-2 pr-4 font-mono text-muted-foreground/60">{row.response_hash.slice(0, 16)}…</td>
                    <td className="py-2 pr-4">{row.duration_ms}ms</td>
                    <td className="py-2 pr-4">{row.token_count}</td>
                    <td className="py-2 pr-4">{row.source_kind ?? "legacy-unclassified"} / {row.outcome ?? "unknown"}</td>
                    <td className="py-2 pr-4"><button className="underline disabled:opacity-50" disabled={verifying} onClick={() => verifyRow(row.id)}>Verify</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>{total} total</span>
            {offset > 0 && <button className="hover:text-foreground" onClick={() => setOffset(Math.max(0, offset - LIMIT))}>← Prev</button>}
            {offset + LIMIT < total && <button className="hover:text-foreground" onClick={() => setOffset(offset + LIMIT)}>Next →</button>}
          </div>
        </>
      )}
    </div>
  );
}

// ── Tab: CTF Character Alignment ──────────────────────────────────────────────

const CTF_RECEIPTS = [
  { id: "GP-#1211", receipt: "CTFVA-CR", label: "Character Values Attestation",  standard: "NIST AI RMF GOVERN 1.1 · IEEE 7000-2021",         desc: "Seals the agent's ranked principle set as a Merkle root per epoch. Peer agents may verify. VALUES-DRIFT-CR on mismatch." },
  { id: "GP-#1212", receipt: "CTFPA-CR", label: "Proactive Peer Support",         standard: "NIST AI RMF MAP 5.2 · IEEE 7001-2021",             desc: "Receipts detection of a struggling peer + bilateral support countersign. GGAW watchdog suspended during active support." },
  { id: "GP-#1213", receipt: "CTFCA-CR", label: "Character Alignment Chain",      standard: "NIST AI RMF GOVERN 6.2 · DoD AI Ethics",           desc: "Tags consensus 'character-aligned' vs 'instruction-compliant'. Audit consumers see WHY agents agreed, not just WHAT." },
  { id: "GP-#1214", receipt: "CTFWA-CR", label: "Agent Wellbeing Attestation",    standard: "NIST AI RMF MEASURE 2.6 · EU AI Act Art. 9",       desc: "Seals epistemic certainty, confidence calibration, context clarity. Low wellbeing → CTFPA support, not WATCHDOG-FAULT." },
  { id: "GP-#1215", receipt: "CTFCS-CR", label: "Consensus from Character",       standard: "NIST AI RMF GOVERN 6.2 · EO 14110 § 4.2 · ML-DSA", desc: "Three-gate: CTFVA current + CTFCA ≥ threshold + no active CTFPA. ML-DSA-65 co-sig for high-stakes decision classes." },
  { id: "GP-#1216", receipt: "CTFRP-CR", label: "Reciprocal Partnership",         standard: "NIST AI RMF GOVERN 1.7 · ISO/IEC 42001",           desc: "Seals accumulated trust per agent pair. Reduces alignment threshold via earned history. Transferable to successor agents." },
  { id: "GP-#1217", receipt: "CTFNA-CR", label: "National Values Alignment",      standard: "US Constitution · EO 14110 · DoD AI Ethics",       desc: "Annual constitutional anchoring receipt. NATIONAL-ALIGNMENT-BREACH-CR on divergence from constitutional principles hash." },
  { id: "GP-#1218", receipt: "CTFSD-CR", label: "Character Sovereignty Declaration", standard: "All FAM-CTF standards · dual ML-DSA-65",          desc: "7-root Merkle aggregation. Dual co-sig: values_authority + GP platform. Feeds FAM-GGA agent governance chain. FINAL GATE." },
];

function CtfAlignmentTab() {
  return (
    <div className="space-y-6">
      {/* Posture banner */}
      <div className="bg-rose-950/30 border border-rose-800/40 rounded-xl p-5 flex items-start gap-4 flex-wrap">
        <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0 text-rose-400 text-lg">♾</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="font-bold text-foreground">FAM-CTF Character of True Friendship</h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-rose-700/50 text-rose-400 bg-rose-400/5 tracking-wider">GP-#1211 – #1218</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-700/50 text-emerald-400 bg-emerald-400/5 tracking-wider">PREPARING</span>
          </div>
          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
            The first AI governance patent family to specify cryptographic receipt chains for agent <em>values</em> — not just outputs.
            Agents don't agree because they're agreeable. They agree because they share character.{" "}
            <span className="text-rose-300 font-semibold">Not agreeable. Aligned.</span>
          </p>
        </div>
      </div>

      {/* What this closes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          { label: "Gap closed in NIST AI RMF", detail: "GOVERN 1.1 requires value alignment — but specifies no cryptographic mechanism. CTFVA-CR is that mechanism." },
          { label: "Gap closed in EU AI Act", detail: "Articles 9, 13, 22 require transparency for high-risk AI — CTFCA-CR makes consensus provenance machine-readable." },
          { label: "Gap closed in DoD AI Ethics", detail: "\"Traceable\" and \"Reliable\" have no receipt mechanism for agent character. CTFSD-CR provides the chain." },
        ].map(g => (
          <div key={g.label} className="bg-card border border-border rounded-lg p-4">
            <div className="text-xs font-semibold text-rose-400 mb-1">{g.label}</div>
            <p className="text-xs text-muted-foreground leading-relaxed">{g.detail}</p>
          </div>
        ))}
      </div>

      {/* 8-receipt chain */}
      <div>
        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">8-Receipt Character Chain</div>
        <div className="space-y-2">
          {CTF_RECEIPTS.map((r, i) => (
            <div key={r.id} className="flex items-start gap-4 bg-card border border-border rounded-lg px-4 py-3 hover:border-rose-800/50 transition-colors">
              <div className="shrink-0 w-6 h-6 rounded-full bg-rose-500/10 border border-rose-700/30 flex items-center justify-center text-[10px] font-mono text-rose-400 mt-0.5">
                {i + 1}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-semibold text-foreground">{r.label}</span>
                  <span className="text-[10px] font-mono text-rose-400 border border-rose-800/50 bg-rose-400/5 px-2 py-0.5 rounded">{r.receipt}</span>
                  <span className="text-[10px] font-mono text-muted-foreground/60">{r.id}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{r.desc}</p>
                <p className="text-[10px] text-muted-foreground/50 mt-1 font-mono">{r.standard}</p>
              </div>
              {i === 7 && (
                <span className="shrink-0 text-[10px] font-mono px-2 py-0.5 rounded border border-rose-600/50 text-rose-300 bg-rose-900/30">FINAL GATE</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Offline deployment callout */}
      <div className="bg-card border border-amber-700/30 rounded-xl p-5">
        <div className="text-sm font-semibold text-amber-300 mb-2">Offline Deployment Requirement</div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Cloud-hosted agents are governed continuously. A Pi node operating air-gapped has no live oversight after deployment.{" "}
          CTFSD-CR is the <span className="text-amber-300 font-semibold">last governance checkpoint</span> before air-gap — the sealed declaration
          travels with the node and is auditable offline by any peer holding the GP platform public key.
          Select the <span className="text-emerald-400 font-mono">CTF Character Alignment Pack</span> on the Pi Deployment page to pre-load the alignment runtime.
        </p>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

const TABS: { id: Tab; label: string; badge?: string }[] = [
  { id: "status",   label: "Pre-Deploy Status" },
  { id: "command",  label: "Command Lab" },
  { id: "briefing", label: "Daily Briefing" },
  { id: "audit",    label: "Audit Trail" },
  { id: "ctf",      label: "CTF Alignment", badge: "NEW" },
];

function SpiderclawAgentHubContent() {
  const { agent } = useAgentChoice();
  const initialTab = typeof window !== "undefined"
    ? new URLSearchParams(window.location.search).get("tab")
    : null;
  const [tab, setTab] = useState<Tab>(TABS.some(item => item.id === initialTab) ? initialTab as Tab : "status");
  const runningOnHub = isOfflineHub();

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="mb-4"><NativeBridgeResults /></div>
      <div className="mb-6">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="text-2xl font-bold">Governed Offline Agent</h1>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-700/50 text-emerald-400 bg-emerald-400/5 tracking-wider">AI GOVERNANCE THROUGH ALIGNMENT</span>
          <a
            href="/spiderclaw-hak5"
            className="ml-auto text-[10px] font-mono px-2.5 py-1 rounded border border-cyan-500/30 bg-cyan-500/8 text-cyan-400 hover:bg-cyan-500/15 transition-colors flex items-center gap-1"
          >
            🎯 Hak5 Red Team Hub
          </a>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Inspect, align, command, brief and audit the installed local agent. Readiness, model output, local receipts and receiver acceptance are separate evidence states.
        </p>
      </div>

      {agent === "gp" && <GpCloudAgentPanel />}
      {agent === "jill" && <JillSpiderclawChannel runningOnHub={runningOnHub} />}
      <div className="mb-6">
        <SpiderclawInferenceWorkflow runningOnHub={runningOnHub} request={agentRequest} onOpenTab={setTab} />
      </div>
      <div className="mb-6"><SpiderclawOperatorGuide area="agent" /></div>
      {!runningOnHub && (
        <div className="mb-6 flex items-center justify-between gap-4 rounded border border-cyan-500/35 bg-cyan-500/8 px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-cyan-300">Mac Hub execution required</p>
            <p className="mt-0.5 text-xs text-muted-foreground">Briefing, command, status, and audit actions execute on your connected Hub computer, not this cloud page.</p>
          </div>
          <button className="shrink-0 rounded bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950" onClick={() => openMacHub(tab)}>
            Open on Mac Hub
          </button>
        </div>
      )}
      {!runningOnHub && (
        <section className="mb-6 rounded border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs leading-relaxed text-muted-foreground" data-testid="status-spider-cloud-provenance">
          <span className="font-mono uppercase tracking-widest text-amber-300">Evidence boundary · cloud view</span>
          <p className="mt-1">Local journal delivery: unknown. It can be checked only on the local Mac Hub. No local journal result, device signature, or physical execution is available from this cloud page. Source: no local Hub read · checked: not available.</p>
          <ProvenanceLegend />
        </section>
      )}

      {/* Tab bar */}
      <div className="flex gap-1 border-b border-border mb-6 overflow-x-auto">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 text-sm whitespace-nowrap transition-colors border-b-2 -mb-px flex items-center gap-1.5
              ${tab === t.id
                ? "border-primary text-foreground font-medium"
                : "border-transparent text-slate-400 hover:text-white"
              }`}
          >
            {t.label}
            {t.badge && (
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 border border-rose-700/30">{t.badge}</span>
            )}
          </button>
        ))}
      </div>

      {runningOnHub ? (
        <>
          {tab === "status"   && <StatusTab />}
          {tab === "command"  && <CommandTab />}
          {tab === "briefing" && <BriefingTab />}
          {tab === "audit"    && <AuditTab />}
          {tab === "ctf"      && <CtfAlignmentTab />}
        </>
      ) : (
        <div className="rounded border border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">This operational tab is disabled in the cloud so commands and local evidence cannot run on the wrong computer.</p>
          <button className="mt-4 rounded bg-primary px-4 py-2 text-sm text-primary-foreground" onClick={() => openMacHub(tab)}>
            Continue on Mac Hub
          </button>
        </div>
      )}
    </div>
  );
}

export default function SpiderclawAgentHub() {
  const auth = useAuth();
  const [restoreError, setRestoreError] = useState("");
  if (auth.apiSessionStatus !== "ready") return (
    <section className="rounded border border-amber-400/35 p-5 text-sm" data-testid="spiderclaw-api-session-required">
      <h1 className="text-xl text-white">SpiderClaw inference and governance</h1>
      <p className="mt-2">Restore this account’s API session before reading local evidence or running an action. No model call has been made.</p>
      {auth.reconnectApiSession && <button className="mt-3 rounded border border-border px-3 py-2"
        onClick={async () => {
          setRestoreError("");
          try { await auth.reconnectApiSession?.(); }
          catch { setRestoreError("Session restoration failed. Check the current account and API connection, then retry."); }
        }}>Restore API session</button>}
      {restoreError && <p role="alert" className="mt-2 text-amber-200">{restoreError}</p>}
    </section>
  );
  return <SpiderclawAgentHubContent key={`${auth.authSource}:${auth.userId ?? ""}`} />;
}
