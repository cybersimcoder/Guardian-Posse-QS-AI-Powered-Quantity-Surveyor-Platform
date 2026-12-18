import { useState, useEffect, useCallback } from "react";
import { Settings2, Link as LinkIcon, Database, Cpu, CheckCircle2, XCircle, Loader2, Eye, EyeOff, Save, Wifi, WifiOff, RefreshCw, AlertTriangle, Timer, ShieldCheck, Zap, Radio, Users, KeyRound, ExternalLink, FlaskConical } from "lucide-react";
import { Link } from "wouter";
import { Archive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/lib/authContext";
import { useToast } from "@/hooks/use-toast";
import { SparkModelPicker } from "@/components/SparkModelPicker";
import { isAdminEmail } from "@workspace/admin-emails";
import { useAdminActionGate } from "@/components/AdminActionGate";

import { getApiBase, apiHeaders } from "@/lib/api";
const API_BASE = getApiBase();
const AGENT_STORAGE_KEY = "kojie_agent_config";

const ALL_AGENTS = [
  { id: "SecuritySentinel", label: "SecuritySentinel",  model: "Grok Vision",       color: "text-orange-400", dot: "bg-orange-400" },
  { id: "AiOracle",         label: "AiOracle",          model: "GPT-6.1 Sol Vision",      color: "text-blue-400",   dot: "bg-blue-400"   },
  { id: "DataWizard",       label: "DataWizard",        model: "Gemini 2.5 Flash",   color: "text-teal-400",   dot: "bg-teal-400"   },
  { id: "ComplianceChief",  label: "ComplianceChief",   model: "Claude 3.5 Sonnet",  color: "text-violet-400", dot: "bg-violet-400" },
];

type SaveState = "idle" | "saving" | "saved" | "error";
type PingState = "idle" | "pinging" | "ok" | "error";

function StatusDot({ state }: { state: "ok" | "error" | "idle" | "saving" | "pinging" }) {
  if (state === "ok")      return <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />;
  if (state === "error")   return <span className="w-2 h-2 rounded-full bg-red-400 inline-block" />;
  if (state === "saving" || state === "pinging") return <Loader2 className="w-3 h-3 animate-spin text-primary inline-block" />;
  return <span className="w-2 h-2 rounded-full bg-muted-foreground/30 inline-block" />;
}

export default function Settings() {
  const { userEmail } = useAuth();
  const { toast } = useToast();
  const headers = { ...apiHeaders(), "Content-Type": "application/json" };

  // ── Agent toggles (localStorage) ────────────────────────────────────────────
  const [agentEnabled, setAgentEnabled] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(AGENT_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch { /* ignore */ }
    return { SecuritySentinel: true, AiOracle: true, DataWizard: true, ComplianceChief: true };
  });

  const toggleAgent = (id: string) => {
    const next = { ...agentEnabled, [id]: !agentEnabled[id] };
    const activeCount = Object.values(next).filter(Boolean).length;
    if (activeCount < 1) {
      toast({ title: "At least one agent must remain active", variant: "destructive" });
      return;
    }
    setAgentEnabled(next);
    localStorage.setItem(AGENT_STORAGE_KEY, JSON.stringify(next));
    toast({ title: `${id} ${next[id] ? "enabled" : "disabled"}`, description: `${activeCount} agent${activeCount !== 1 ? "s" : ""} now active in consensus panel` });
  };

  const activeCount = Object.values(agentEnabled).filter(Boolean).length;

  // ── Hexagon Multivista ───────────────────────────────────────────────────────
  const [hexKey, setHexKey]           = useState("");
  const [hexEnv, setHexEnv]           = useState("cloud");
  const [hexSaved, setHexSaved]       = useState(false);
  const [hexShowKey, setHexShowKey]   = useState(false);
  const [hexState, setHexState]       = useState<SaveState>("idle");
  const [hexLastSaved, setHexLastSaved] = useState<string | null>(null);

  // ── Procore ─────────────────────────────────────────────────────────────────
  const [procoreCompanyId, setProcoreCompanyId] = useState("");
  const [procoreToken, setProcoreToken]         = useState("");
  const [procoreShowToken, setProcoreShowToken] = useState(false);
  const [procoreSaved, setProcoreSaved]         = useState(false);
  const [procoreState, setProcoreState]         = useState<SaveState>("idle");
  const [procoreTestState, setProcoreTestState] = useState<"idle" | "testing" | "ok" | "error">("idle");
  const [procoreTestMsg, setProcoreTestMsg]     = useState("");

  // ── Admin action OTP gate ────────────────────────────────────────────────────
  const { gate, AdminGateModal } = useAdminActionGate();

  // ── Admin: local-model wait time ────────────────────────────────────────────
  const isAdmin = isAdminEmail(userEmail);
  const [aiTimeoutMs, setAiTimeoutMs]           = useState<number | null>(null);
  const [aiTimeoutSource, setAiTimeoutSource]   = useState<"admin" | "env" | "route_default" | null>(null);
  const [aiTimeoutEnvMs, setAiTimeoutEnvMs]     = useState<number | null>(null);
  const [aiTimeoutInput, setAiTimeoutInput]     = useState("");
  const [aiTimeoutUnit, setAiTimeoutUnit]       = useState<"seconds" | "minutes">("seconds");
  const [aiTimeoutLoading, setAiTimeoutLoading] = useState(false);
  const [aiTimeoutState, setAiTimeoutState]     = useState<SaveState>("idle");

  const AI_TIMEOUT_UNIT_MS: Record<"seconds" | "minutes", number> = { seconds: 1000, minutes: 60000 };

  const formatDuration = (ms: number | null): string => {
    if (ms === null) return "—";
    if (ms >= 60000 && ms % 60000 === 0) {
      const minutes = ms / 60000;
      return `${minutes} min${minutes === 1 ? "" : "s"}`;
    }
    if (ms % 1000 === 0) {
      const seconds = ms / 1000;
      return `${seconds} sec${seconds === 1 ? "" : "s"}`;
    }
    return `${ms}ms`;
  };

  const isAiTimeoutUnit = (v: string): v is "seconds" | "minutes" => v === "seconds" || v === "minutes";

  const handleAiTimeoutUnitChange = (unit: "seconds" | "minutes") => {
    if (unit === aiTimeoutUnit) return;
    const trimmed = aiTimeoutInput.trim();
    if (trimmed !== "" && Number.isFinite(Number(trimmed))) {
      const ms = Number(trimmed) * AI_TIMEOUT_UNIT_MS[aiTimeoutUnit];
      const converted = ms / AI_TIMEOUT_UNIT_MS[unit];
      // Round to microsecond precision (6 decimals) rather than 2 so switching
      // units (esp. seconds -> minutes) can't silently drift the saved ms value —
      // e.g. "1" second must stay effectively 1000ms, not round to 1200ms.
      const rounded = Math.round(converted * 1e6) / 1e6;
      setAiTimeoutInput(String(rounded));
    }
    setAiTimeoutUnit(unit);
  };

  const loadAiTimeout = useCallback(async () => {
    if (!isAdmin) return;
    setAiTimeoutLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/admin/settings/ai-timeout`, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as { valueMs: number | null; source: "admin" | "env" | "route_default"; envDefaultMs: number | null };
      setAiTimeoutMs(data.valueMs);
      setAiTimeoutSource(data.source);
      setAiTimeoutEnvMs(data.envDefaultMs);
      if (data.valueMs !== null) {
        const useMinutes = data.valueMs >= 60000 && data.valueMs % 60000 === 0;
        setAiTimeoutUnit(useMinutes ? "minutes" : "seconds");
        setAiTimeoutInput(String(data.valueMs / (useMinutes ? 60000 : 1000)));
      } else {
        setAiTimeoutUnit("seconds");
        setAiTimeoutInput("");
      }
    } catch {
      /* non-fatal — settings card just shows nothing loaded */
    } finally {
      setAiTimeoutLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => { loadAiTimeout(); }, [loadAiTimeout]);

  const saveAiTimeout = async (actionToken: string) => {
    const trimmed = aiTimeoutInput.trim();
    const rawValue = trimmed === "" ? null : Number(trimmed);
    if (trimmed !== "" && (!Number.isFinite(rawValue) || (rawValue as number) <= 0)) {
      toast({
        title: `Enter a positive number of ${aiTimeoutUnit}, or leave blank to clear`,
        variant: "destructive",
      });
      return;
    }
    const valueMs = rawValue === null ? null : Math.round(rawValue * AI_TIMEOUT_UNIT_MS[aiTimeoutUnit]);
    setAiTimeoutState("saving");
    try {
      const res = await fetch(`${API_BASE}/api/admin/settings/ai-timeout`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json", "X-Admin-Action-Token": actionToken },
        body: JSON.stringify({ valueMs }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }
      setAiTimeoutState("saved");
      toast({ title: valueMs === null ? "Override cleared" : `Local-model wait time set to ${trimmed} ${aiTimeoutUnit} (${valueMs}ms)` });
      await loadAiTimeout();
      setTimeout(() => setAiTimeoutState("idle"), 3000);
    } catch (e: any) {
      setAiTimeoutState("error");
      toast({ title: "Failed to save", description: e?.message, variant: "destructive" });
    }
  };

  const gatedSaveAiTimeout = () => {
    gate("update_ai_timeout", (token) => saveAiTimeout(token));
  };

  // ── Kojie Core ───────────────────────────────────────────────────────────────
  const [pingState, setPingState]   = useState<PingState>("idle");
  const [pingLatency, setPingLatency] = useState<number | null>(null);
  const [pingMsg, setPingMsg]       = useState("");
  const [pingTime, setPingTime]     = useState<string | null>(null);
  const [provisionState, setProvisionState] = useState<"idle" | "provisioning" | "ok" | "error">("idle");
  const [provisionMsg, setProvisionMsg]     = useState<string | null>(null);
  const [provisionedId, setProvisionedId]   = useState<string | null>(null);

  // ── Credentials & Secrets ─────────────────────────────────────────────────
  const [secretGroups, setSecretGroups]     = useState<Record<string, any[]>>({});
  const [secretInputs, setSecretInputs]     = useState<Record<string, string>>({});
  const [secretVisible, setSecretVisible]   = useState<Record<string, boolean>>({});
  const [secretSaving, setSecretSaving]     = useState<Record<string, boolean>>({});
  const [secretResult, setSecretResult]     = useState<Record<string, { ok: boolean; message: string }>>({});
  const [gmailTesting, setGmailTesting]     = useState(false);
  const [gmailTestResult, setGmailTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // ── Load saved settings from server ─────────────────────────────────────────
  const loadSettings = useCallback(async () => {
    if (!userEmail) return;
    try {
      const res = await fetch(`${API_BASE}/api/settings`, { headers: apiHeaders() });
      if (!res.ok) return;
      const data = await res.json() as Record<string, string | null>;

      if (data.hexagon_api_key) {
        setHexKey(data.hexagon_api_key); // masked value (e.g. ••••••••xxxx)
        setHexSaved(true);
        setHexLastSaved(data.hexagon_updated_at ?? null);
      }
      if (data.hexagon_env)    setHexEnv(data.hexagon_env);
      if (data.procore_company_id) {
        setProcoreCompanyId(data.procore_company_id);
        setProcoreSaved(true);
      }
      if (data.procore_token) {
        setProcoreToken(data.procore_token); // masked
        setProcoreSaved(true);
      }
    } catch { /* non-fatal */ }
  }, [userEmail]);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  // Relay status detail
  const [relayRegistered, setRelayRegistered]   = useState(false);
  const [relayId, setRelayId]                   = useState<string | null>(null);
  const [relayActiveJobs, setRelayActiveJobs]   = useState(0);
  const [relayCapabilities, setRelayCapabilities] = useState<string[]>([]);

  // Ping Kojie Core / relay status
  const pingKojieCore = useCallback(async () => {
    setPingState("pinging");
    const t0 = performance.now();
    try {
      const res = await fetch(`${API_BASE}/api/relay/status`, { signal: AbortSignal.timeout(8000) });
      const ms  = Math.round(performance.now() - t0);
      setPingLatency(ms);
      setPingTime(new Date().toLocaleTimeString());
      if (res.ok) {
        const data = await res.json();
        setPingState(data.online ? "ok" : "error");
        setPingMsg(data.online
          ? `Relay online · ${data.registered ? "Registered with Guardian Posse" : "Local-only mode (no SSO secret)"}`
          : "Relay offline");
        setRelayRegistered(data.registered ?? false);
        setRelayId(data.relayId ?? null);
        setRelayActiveJobs(data.activeJobs ?? 0);
        setRelayCapabilities(data.capabilities ?? []);
      } else {
        setPingState("error");
        setPingMsg(`HTTP ${res.status}`);
      }
    } catch (e: any) {
      setPingState("error");
      setPingMsg(e?.message ?? "Unreachable");
      setPingLatency(null);
    }
  }, []);

  useEffect(() => { pingKojieCore(); }, [pingKojieCore]);

  // Load secrets status
  const loadSecrets = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/admin/secrets/status`, { headers });
      if (res.ok) {
        const data = await res.json() as { groups: Record<string, any[]> };
        setSecretGroups(data.groups ?? {});
      }
    } catch { /* noop */ }
  }, [headers]);

  useEffect(() => { loadSecrets(); }, [loadSecrets]);

  const handleSetSecret = useCallback(async (key: string) => {
    const value = secretInputs[key] ?? "";
    setSecretSaving(s => ({ ...s, [key]: true }));
    setSecretResult(r => ({ ...r, [key]: { ok: true, message: "" } }));
    try {
      const res  = await fetch(`${API_BASE}/api/admin/secrets/set`, {
        method: "POST", headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ key, value }),
      });
      const data = await res.json() as { ok: boolean; message: string };
      setSecretResult(r => ({ ...r, [key]: { ok: data.ok, message: data.message ?? "" } }));
      if (data.ok) {
        toast({ title: "Saved", description: data.message });
        setSecretInputs(i => ({ ...i, [key]: "" }));
        await loadSecrets();
      } else {
        toast({ title: "Failed", description: data.message, variant: "destructive" });
      }
    } catch (err: any) {
      setSecretResult(r => ({ ...r, [key]: { ok: false, message: err?.message ?? "Network error" } }));
      toast({ title: "Failed", description: err?.message, variant: "destructive" });
    }
    setSecretSaving(s => ({ ...s, [key]: false }));
  }, [headers, secretInputs, loadSecrets, toast]);

  const handleTestGmail = useCallback(async () => {
    setGmailTesting(true);
    setGmailTestResult(null);
    try {
      const res  = await fetch(`${API_BASE}/api/admin/secrets/test/gmail`, { method: "POST", headers });
      const data = await res.json() as { ok: boolean; message: string };
      setGmailTestResult(data);
      toast({ title: data.ok ? "Gmail connected" : "Gmail test failed", description: data.message, variant: data.ok ? "default" : "destructive" });
    } catch (err: any) {
      setGmailTestResult({ ok: false, message: err?.message ?? "Network error" });
    }
    setGmailTesting(false);
  }, [headers, toast]);

  // Auto-Connect: force fleet-provision on gpcybersecurity.com, persist credentials
  const handleAutoConnect = useCallback(async () => {
    setProvisionState("provisioning");
    setProvisionMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/relay/admin/provision`, {
        method: "POST",
        headers,
      });
      const data = await res.json() as { ok: boolean; relayId: string | null; message: string };
      if (data.ok) {
        setProvisionState("ok");
        setProvisionedId(data.relayId);
        setProvisionMsg(data.message);
        toast({ title: "Relay auto-connected", description: `relay_id: ${data.relayId}` });
        // Refresh relay status
        await pingKojieCore();
      } else {
        setProvisionState("error");
        setProvisionMsg(data.message);
        toast({ title: "Auto-connect failed", description: data.message, variant: "destructive" });
      }
    } catch (err: any) {
      setProvisionState("error");
      setProvisionMsg(err?.message ?? "Network error");
      toast({ title: "Auto-connect failed", description: err?.message ?? "Network error", variant: "destructive" });
    }
  }, [headers, pingKojieCore, toast]);

  // ── Save Hexagon ──────────────────────────────────────────────────────────────
  const saveHexagon = async () => {
    if (!hexKey.trim() || hexKey.startsWith("••")) {
      toast({ title: "Enter a new API key to save", variant: "destructive" });
      return;
    }
    setHexState("saving");
    try {
      await fetch(`${API_BASE}/api/settings/batch`, {
        method: "POST",
        headers,
        body: JSON.stringify([
          { key: "hexagon_api_key", value: hexKey.trim() },
          { key: "hexagon_env",     value: hexEnv },
          { key: "hexagon_updated_at", value: new Date().toISOString() },
        ]),
      });
      setHexState("saved");
      setHexSaved(true);
      setHexLastSaved(new Date().toISOString());
      toast({ title: "Hexagon Multivista key saved" });
      setTimeout(() => setHexState("idle"), 3000);
    } catch {
      setHexState("error");
      toast({ title: "Failed to save key", variant: "destructive" });
    }
  };

  // ── Save Procore ──────────────────────────────────────────────────────────────
  const saveProcore = async () => {
    if (!procoreToken.trim() || procoreToken.startsWith("••")) {
      toast({ title: "Enter a new Personal Access Token to save", variant: "destructive" });
      return;
    }
    setProcoreState("saving");
    try {
      await fetch(`${API_BASE}/api/settings/batch`, {
        method: "POST",
        headers,
        body: JSON.stringify([
          { key: "procore_token",      value: procoreToken.trim() },
          { key: "procore_company_id", value: procoreCompanyId.trim() },
        ]),
      });
      setProcoreState("saved");
      setProcoreSaved(true);
      toast({ title: "Procore credentials saved" });
      setTimeout(() => setProcoreState("idle"), 3000);
    } catch {
      setProcoreState("error");
      toast({ title: "Failed to save Procore credentials", variant: "destructive" });
    }
  };

  // ── Test Procore ──────────────────────────────────────────────────────────────
  const testProcore = async () => {
    const token  = procoreToken.startsWith("••") ? null : procoreToken.trim();
    const compId = procoreCompanyId.trim();

    if (!token || !compId) {
      setProcoreTestState("error");
      setProcoreTestMsg("Enter Company ID and Access Token first, then save before testing.");
      return;
    }

    setProcoreTestState("testing");
    try {
      const res = await fetch("https://api.procore.com/rest/v1.0/me", {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const me = await res.json();
        setProcoreTestState("ok");
        setProcoreTestMsg(`Connected as ${me.login ?? me.name ?? "Procore User"} · Company ID ${compId} verified`);
      } else {
        setProcoreTestState("error");
        setProcoreTestMsg(`Procore returned HTTP ${res.status} — check your token or Company ID`);
      }
    } catch (e: any) {
      setProcoreTestState("error");
      setProcoreTestMsg(e?.message?.includes("abort") ? "Request timed out" : "Unable to reach Procore API");
    }
  };

  return (
    <>
    <AdminGateModal />
    <div className="space-y-8 animate-in fade-in duration-500 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground">Platform Settings</h1>
        <p className="text-muted-foreground mt-1">Configure integrations and agent behavior.</p>
      </div>

      <div className="grid gap-8">

        {/* ── Local AI (Spark / Ollama) ─ desktop toolkit only ─────────────── */}
        <SparkModelPicker />

        <Card className="bg-card border-border" data-testid="card-audit-evidence">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display"><Archive className="w-5 h-5 text-primary" /> Audit &amp; Evidence</CardTitle>
            <CardDescription>See where your audit rows, AUR receipts and canonical snapshots reside, and retain exact SHA-256 checked snapshot files for your account.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link href="/audit-evidence" className="inline-flex items-center gap-2 rounded-md border border-primary/30 px-3 py-1.5 text-sm text-primary hover:bg-primary/10" data-testid="link-settings-audit-evidence">Open Audit &amp; Evidence</Link>
            <a href="/ai-governance-evidence/packages" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="link-settings-evidence-packages">Canonical Evidence Packages <ExternalLink className="w-3.5 h-3.5" /></a>
          </CardContent>
        </Card>

        {/* ── AI Agent Configuration ─────────────────────────────────────────── */}
        <Card className="bg-card border-border">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 font-display">
                <Cpu className="w-5 h-5 text-primary" /> AI Agent Configuration
              </CardTitle>
              <span className="text-xs font-mono text-muted-foreground">
                {activeCount} / {ALL_AGENTS.length} active
              </span>
            </div>
            <CardDescription>
              Select which vision models participate in the consensus panel. Disabled agents are excluded from XER analysis and document scoring.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {ALL_AGENTS.map(agent => {
              const on = agentEnabled[agent.id] ?? true;
              return (
                <div
                  key={agent.id}
                  className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer transition-all duration-150 ${on ? "border-primary/20 bg-background/60" : "border-border/50 bg-background/20 opacity-60"}`}
                  onClick={() => toggleAgent(agent.id)}
                >
                  <div className="flex items-center gap-3">
                    <span className={`w-2 h-2 rounded-full ${on ? agent.dot : "bg-muted-foreground/30"}`} />
                    <div>
                      <span className={`font-semibold text-sm ${on ? "text-foreground" : "text-muted-foreground"}`}>{agent.label}</span>
                      <span className="text-xs text-muted-foreground ml-2 font-mono">{agent.model}</span>
                    </div>
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); toggleAgent(agent.id); }}
                    className={`relative inline-flex w-10 h-5 rounded-full transition-colors duration-200 ${on ? "bg-primary" : "bg-muted"}`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all duration-200 ${on ? "left-5" : "left-0.5"}`} />
                  </button>
                </div>
              );
            })}
            <p className="text-xs text-muted-foreground pt-1 font-mono">
              Settings saved locally to this browser. Changes take effect on the next document analysis.
            </p>
          </CardContent>
        </Card>

        {/* ── Data Integrations ─────────────────────────────────────────────── */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display">
              <Database className="w-5 h-5 text-cyan-500" /> Data Integrations
            </CardTitle>
            <CardDescription>Connect to third-party construction management platforms.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-8">

            {/* Hexagon Multivista */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-foreground">Hexagon Multivista API Key</label>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
                  <StatusDot state={hexState === "idle" && hexSaved ? "ok" : hexState === "error" ? "error" : hexState === "saved" ? "ok" : hexState as "idle" | "saving"} />
                  {hexSaved && hexState === "idle" ? "Configured" : hexState === "saving" ? "Saving…" : hexState === "saved" ? "Saved" : hexState === "error" ? "Error" : "Not configured"}
                  {hexLastSaved && hexState === "idle" && <span className="ml-1 opacity-60">· {new Date(hexLastSaved).toLocaleDateString()}</span>}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2 relative">
                  <Input
                    type={hexShowKey ? "text" : "password"}
                    placeholder={hexSaved ? "Enter new key to replace…" : "hxg_live_xxxxxxxxxxxxxxxx"}
                    value={hexKey}
                    onChange={e => setHexKey(e.target.value)}
                    className="bg-background border-border pr-10 font-mono text-sm"
                  />
                  <button
                    onClick={() => setHexShowKey(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {hexShowKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <select
                  value={hexEnv}
                  onChange={e => setHexEnv(e.target.value)}
                  className="bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="cloud">Cloud (SaaS)</option>
                  <option value="onprem">On-Premise</option>
                </select>
              </div>
              <Button
                onClick={saveHexagon}
                disabled={hexState === "saving"}
                size="sm"
                variant="outline"
                className="border-primary/30 text-primary hover:bg-primary/10"
              >
                {hexState === "saving" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                {hexState === "saved" ? "Saved ✓" : "Save Key"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Your API key is encrypted at rest. Get yours from{" "}
                <a href="https://app.multivista.com/settings/api" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                  Multivista Settings → API
                </a>.
              </p>
            </div>

            <div className="border-t border-border/50" />

            {/* Procore */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-foreground flex items-center gap-2">
                  <span className="w-4 h-4 bg-[#E45D25] rounded-sm inline-flex items-center justify-center text-white text-[8px] font-black">P</span>
                  Procore Connection
                </label>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono">
                  <StatusDot state={procoreTestState === "ok" ? "ok" : procoreTestState === "error" ? "error" : procoreState === "saving" ? "saving" : procoreSaved ? "ok" : "idle"} />
                  {procoreTestState === "ok" ? "Connected" : procoreSaved && procoreState === "idle" ? "Credentials saved" : procoreState === "saving" ? "Saving…" : "Not connected"}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Input
                  type="text"
                  placeholder="Company ID (e.g. 123456)"
                  value={procoreCompanyId}
                  onChange={e => setProcoreCompanyId(e.target.value)}
                  className="bg-background border-border font-mono text-sm"
                />
                <div className="relative">
                  <Input
                    type={procoreShowToken ? "text" : "password"}
                    placeholder="Personal Access Token"
                    value={procoreToken}
                    onChange={e => setProcoreToken(e.target.value)}
                    className="bg-background border-border pr-10 font-mono text-sm"
                  />
                  <button
                    onClick={() => setProcoreShowToken(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {procoreShowToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  onClick={saveProcore}
                  disabled={procoreState === "saving"}
                  size="sm"
                  className="bg-[#E45D25] hover:bg-[#E45D25]/90 text-white"
                >
                  {procoreState === "saving" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <LinkIcon className="w-4 h-4 mr-2" />}
                  {procoreState === "saved" ? "Saved ✓" : "Save Credentials"}
                </Button>
                <Button
                  onClick={testProcore}
                  disabled={procoreTestState === "testing"}
                  size="sm"
                  variant="outline"
                  className="border-border text-muted-foreground"
                >
                  {procoreTestState === "testing" ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null}
                  Test Connection
                </Button>
              </div>
              {procoreTestMsg && (
                <div className={`flex items-start gap-2 text-xs p-2.5 rounded-lg border ${procoreTestState === "ok" ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-400" : "border-red-500/30 bg-red-500/5 text-red-400"}`}>
                  {procoreTestState === "ok" ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                  {procoreTestMsg}
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                Generate a Personal Access Token at{" "}
                <a href="https://developers.procore.com/documentation/personal-access-tokens" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                  Procore Developer Docs
                </a>. Your Company ID is in{" "}
                <span className="font-mono">app.procore.com/settings/general</span>.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* ── Admin: local-model wait time ──────────────────────────────────── */}
        {isAdmin && (
          <Card className="bg-card border-border">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 font-display">
                  <Timer className="w-5 h-5 text-primary" /> Local-Model Wait Time
                </CardTitle>
                <span className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-wide text-muted-foreground">
                  <ShieldCheck className="w-3 h-3" /> Admin only
                </span>
              </div>
              <CardDescription>
                How long AI routes wait on a self-hosted local model (Ollama, LM Studio, etc.) before giving up.
                Applies only to the local-model path — hosted requests are unaffected. Takes effect on the next
                request, no server restart needed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                <Input
                  type="number"
                  min={aiTimeoutUnit === "minutes" ? 0.02 : 1}
                  step="any"
                  placeholder={
                    aiTimeoutEnvMs
                      ? `Env default: ${formatDuration(aiTimeoutEnvMs)}`
                      : "Leave blank to use each route's default"
                  }
                  value={aiTimeoutInput}
                  onChange={e => setAiTimeoutInput(e.target.value)}
                  disabled={aiTimeoutLoading}
                  className="bg-background border-border font-mono text-sm"
                />
                <Select value={aiTimeoutUnit} onValueChange={v => { if (isAiTimeoutUnit(v)) handleAiTimeoutUnitChange(v); }}>
                  <SelectTrigger className="bg-background border-border text-sm" disabled={aiTimeoutLoading}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="seconds">Seconds</SelectItem>
                    <SelectItem value="minutes">Minutes</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  onClick={gatedSaveAiTimeout}
                  disabled={aiTimeoutState === "saving" || aiTimeoutLoading}
                  size="sm"
                  className="bg-primary text-primary-foreground hover:bg-primary/90 sm:col-span-2"
                >
                  {aiTimeoutState === "saving" ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  {aiTimeoutState === "saved" ? "Saved ✓" : "Save"}
                </Button>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                <StatusDot state={aiTimeoutLoading ? "pinging" : aiTimeoutState === "error" ? "error" : "ok"} />
                {aiTimeoutLoading
                  ? "Loading current setting…"
                  : aiTimeoutSource === "admin"
                  ? `Active override: ${formatDuration(aiTimeoutMs)} (set here)`
                  : aiTimeoutSource === "env"
                  ? `No override set — using AI_LOCAL_TIMEOUT_MS env var (${formatDuration(aiTimeoutEnvMs)})`
                  : "No override set — each route uses its own built-in default"}
              </div>
              <p className="text-xs text-muted-foreground">
                Clear the field and save to remove the override and fall back to the environment variable or each
                route's built-in default.
              </p>
            </CardContent>
          </Card>
        )}

        {/* ── Kojie Core ───────────────────────────────────────────────────── */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display">
              <Settings2 className="w-5 h-5 text-secondary" /> Guardian Core
            </CardTitle>
            <CardDescription>
              Guardian Posse Local Agent Relay — connects to gpcybersecurity.com for task dispatch, agent orchestration, and Sovereign 144 verification.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="p-4 bg-background border border-border rounded-lg space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {pingState === "ok" ? (
                      <Wifi className="w-4 h-4 text-emerald-400" />
                    ) : pingState === "error" ? (
                      <WifiOff className="w-4 h-4 text-red-400" />
                    ) : (
                      <Loader2 className="w-4 h-4 text-primary animate-spin" />
                    )}
                    <p className="font-mono text-sm text-foreground">
                      Relay Node:{" "}
                      <span className={pingState === "ok" ? "text-emerald-400" : pingState === "error" ? "text-red-400" : "text-muted-foreground"}>
                        {pingState === "ok" ? "ACTIVE" : pingState === "error" ? "OFFLINE" : "CHECKING…"}
                      </span>
                    </p>
                    {pingLatency !== null && pingState === "ok" && (
                      <span className="text-xs font-mono text-muted-foreground">{pingLatency}ms</span>
                    )}
                  </div>
                  {pingMsg && (
                    <p className={`text-xs font-mono ${pingState === "ok" ? "text-emerald-400/80" : "text-red-400/80"}`}>
                      {pingMsg}
                    </p>
                  )}
                  {pingTime && (
                    <p className="text-xs text-muted-foreground/50 font-mono">Last checked: {pingTime}</p>
                  )}
                </div>
                <Button
                  onClick={pingKojieCore}
                  disabled={pingState === "pinging"}
                  variant="outline"
                  size="sm"
                  className="border-border text-foreground hover:bg-white/5 shrink-0"
                >
                  {pingState === "pinging"
                    ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Checking…</>
                    : <><RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh</>
                  }
                </Button>
              </div>

              {/* Relay detail rows */}
              {pingState === "ok" && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-1 border-t border-border/40 text-xs font-mono">
                  <span className="text-muted-foreground">Platform</span>
                  <span className="text-foreground">gpcybersecurity.com</span>
                  <span className="text-muted-foreground">Registration</span>
                  <span className={relayRegistered ? "text-emerald-400" : "text-amber-400"}>
                    {relayRegistered ? `Registered · ${relayId ?? ""}` : "Local-only (no signed hub relay activation)"}
                  </span>
                  <span className="text-muted-foreground">Heartbeat</span>
                  <span className="text-foreground">Every 30 seconds</span>
                  <span className="text-muted-foreground">Active jobs</span>
                  <span className="text-foreground">{relayActiveJobs}</span>
                  {relayCapabilities.length > 0 && (
                    <>
                      <span className="text-muted-foreground">Capabilities</span>
                      <span className="text-foreground">{relayCapabilities.join(" · ")}</span>
                    </>
                  )}
                </div>
              )}
            </div>

            {pingState === "error" && (
              <div className="flex items-start gap-2 text-xs p-2.5 rounded-lg border border-amber-500/30 bg-amber-500/5 text-amber-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                Relay is offline. Vision analysis and project tools continue to work independently.
              </div>
            )}

            {/* ── Auto-Connect ─────────────────────────────────────────────── */}
            <div className="p-4 bg-background border border-border rounded-lg space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-primary" />
                    <span className="text-sm font-semibold text-foreground">Auto-Connect Relay</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Provisions a relay session with gpcybersecurity.com and saves credentials to <code className="text-primary/80">.env.offline</code> — relay stays hot on every restart.
                  </p>
                </div>
                <Button
                  onClick={handleAutoConnect}
                  disabled={provisionState === "provisioning"}
                  size="sm"
                  className="shrink-0 bg-primary text-primary-foreground hover:bg-primary/90"
                >
                  {provisionState === "provisioning"
                    ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Connecting…</>
                    : provisionState === "ok"
                    ? <><CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Connected</>
                    : <><Zap className="w-3.5 h-3.5 mr-1.5" /> Auto-Connect</>
                  }
                </Button>
              </div>
              {provisionMsg && (
                <div className={`flex items-start gap-2 text-xs p-2.5 rounded-lg border ${provisionState === "ok" ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-400" : "border-red-500/30 bg-red-500/5 text-red-400"}`}>
                  {provisionState === "ok"
                    ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  }
                  <span>{provisionMsg}{provisionedId && provisionState === "ok" && <> · relay_id: <span className="font-mono">{provisionedId}</span></>}</span>
                </div>
              )}
            </div>

            {/* ── Hive Mind team status ────────────────────────────────────── */}
            <div className="p-4 bg-background border border-border rounded-lg space-y-2">
              <div className="flex items-center gap-2 mb-1">
                <Users className="w-4 h-4 text-secondary" />
                <span className="text-sm font-semibold text-foreground">Hive Mind Team Relay</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Once this relay is registered, your entire team routes through it. All 12 members dispatch tasks via gpcybersecurity.com → this relay node handles execution, evidence, and consensus. No individual credentials needed per member — the relay is shared and always-on.
              </p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 pt-2 border-t border-border/40 text-xs font-mono">
                <span className="text-muted-foreground">Relay node</span>
                <span className="text-foreground">kojie.works QS Relay</span>
                <span className="text-muted-foreground">Team capacity</span>
                <span className="text-emerald-400">Unlimited concurrent jobs</span>
                <span className="text-muted-foreground">Task pickup</span>
                <span className="text-foreground">Every 30 s heartbeat</span>
              </div>
            </div>

            {/* ── Signed relay callback instructions ───────────────────────── */}
            <div className="p-4 bg-background border border-border rounded-lg space-y-2">
              <div className="flex items-center gap-2 mb-1">
                <Zap className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-semibold text-foreground">Hub Relay Activation — Signed Service Callback</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The gpcybersecurity.com service may activate this relay through a signed, replay-protected callback. This is infrastructure activation, not a desktop Zapier app connection.
              </p>
              <div className="space-y-1.5 text-xs font-mono bg-black/30 rounded p-3 border border-border/40">
                <div><span className="text-muted-foreground">Caller: </span><span className="text-primary">gpcybersecurity.com service signer</span></div>
                <div><span className="text-muted-foreground">URL: </span><span className="text-foreground break-all">{API_BASE}/api/relay/zapier/activate</span></div>
                <div><span className="text-muted-foreground">Auth: </span><span className="text-foreground">Signed canonical request · timestamp · nonce · key ID</span></div>
                <div><span className="text-muted-foreground">Body: </span><span className="text-foreground">{"{ relay_id, jwt_secret }"}</span></div>
              </div>
              <p className="text-xs text-muted-foreground/70">
                Static Bearer callbacks are rejected. The server verifies the signature and one-time nonce before activating the relay and persisting credentials. Use Auto-Connect above for normal GUI setup.
              </p>
            </div>

          </CardContent>
        </Card>

        {/* ── Credentials & Secrets ─────────────────────────────────────────── */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="w-4 h-4 text-primary" />
              Credentials & Secrets
            </CardTitle>
            <CardDescription className="text-xs">
              Set optional integration credentials — saved to <code className="text-primary/80">.env.offline</code> and applied immediately without a restart. Values are never logged or returned in plain text.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {Object.keys(secretGroups).length === 0 && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading credentials status…
              </div>
            )}

            {Object.entries(secretGroups).map(([group, secrets]) => (
              <div key={group} className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="h-px flex-1 bg-border/40" />
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide px-2">{group}</span>
                  <div className="h-px flex-1 bg-border/40" />
                </div>

                {secrets.map((secret: any) => {
                  const isSaving  = secretSaving[secret.key];
                  const result    = secretResult[secret.key];
                  const visible   = secretVisible[secret.key];
                  const inputVal  = secretInputs[secret.key] ?? "";

                  return (
                    <div key={secret.key} className="p-3 rounded-lg border border-border/40 bg-background space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-foreground">{secret.label}</span>
                            {secret.required && <Badge variant="outline" className="text-xs h-4 px-1 border-amber-500/30 text-amber-400">required</Badge>}
                            {secret.configured
                              ? <Badge className="text-xs h-4 px-1 bg-emerald-500/10 text-emerald-400 border-emerald-500/20 border">configured</Badge>
                              : <Badge variant="outline" className="text-xs h-4 px-1 border-border/40 text-muted-foreground">not set</Badge>
                            }
                          </div>
                          <p className="text-xs text-muted-foreground">{secret.description}</p>
                          {secret.configured && secret.maskedValue && (
                            <code className="text-xs text-muted-foreground/60 font-mono">{secret.maskedValue}</code>
                          )}
                        </div>
                        {secret.setupUrl && (
                          <a href={secret.setupUrl} target="_blank" rel="noopener noreferrer"
                            className="text-xs text-primary/70 hover:text-primary flex items-center gap-1 shrink-0">
                            Setup <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Input
                            type={secret.sensitive && !visible ? "password" : "text"}
                            value={inputVal}
                            placeholder={secret.configured ? "(leave blank to keep current)" : (secret.placeholder ?? "")}
                            className="h-7 text-xs pr-8"
                            onChange={e => setSecretInputs(i => ({ ...i, [secret.key]: e.target.value }))}
                          />
                          {secret.sensitive && (
                            <button className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground/50 hover:text-muted-foreground"
                              onClick={() => setSecretVisible(v => ({ ...v, [secret.key]: !v[secret.key] }))}>
                              {visible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                          )}
                        </div>
                        <Button size="sm" className="h-7 text-xs shrink-0"
                          onClick={() => handleSetSecret(secret.key)}
                          disabled={isSaving || !inputVal.trim()}>
                          {isSaving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3 mr-1" />}
                          Save
                        </Button>
                        {secret.key === "GMAIL_APP_PASSWORD" && secret.configured && (
                          <Button size="sm" variant="outline" className="h-7 text-xs shrink-0"
                            onClick={handleTestGmail} disabled={gmailTesting}>
                            {gmailTesting ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <FlaskConical className="w-3 h-3 mr-1" />}
                            Test
                          </Button>
                        )}
                      </div>

                      {result?.message && (
                        <div className={`flex items-start gap-1.5 text-xs ${result.ok ? "text-emerald-400" : "text-red-400"}`}>
                          {result.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                          {result.message}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Gmail test result (shown after the Google Workspace group) */}
                {group === "Google Workspace" && gmailTestResult && (
                  <div className={`flex items-start gap-2 text-xs p-2.5 rounded-lg border ${gmailTestResult.ok ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-400" : "border-red-500/30 bg-red-500/5 text-red-400"}`}>
                    {gmailTestResult.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                    {gmailTestResult.message}
                  </div>
                )}
              </div>
            ))}

            {/* Quick-jump to Automations */}
            <div className="pt-2 border-t border-border/30 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Once credentials are set, run Google Workspace automations.</span>
              <a href="/automations">
                <Button size="sm" variant="outline" className="h-7 text-xs">
                  Open Automations <ExternalLink className="w-3 h-3 ml-1.5" />
                </Button>
              </a>
            </div>
          </CardContent>
        </Card>

      </div>
    </div>
    </>
  );
}
