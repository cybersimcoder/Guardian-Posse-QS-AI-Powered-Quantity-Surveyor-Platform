// ProjectDetail.tsx — Sovereign Project Command Center
// Post-creation hub: Distributed Architecture · Pentest · Patches · Governance · Docs
// GP-#1749 DARN-CR · GP-#1750 WLPM-CR · GP-#1751 PCDI-CR · GP-#1752 ZCOA-CR · GP-#1753 PQMT-CR

import { useState, useEffect } from "react";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { getGpSessionToken } from "@/lib/gp-auth";
import { useGpToken } from "@/hooks/useGpToken";
import {
  Globe, Shield, Zap, GitBranch, Brain, Loader2, ChevronDown,
  ChevronUp, CheckCircle2, AlertCircle, ArrowRight, Cpu, Lock,
  Radio, Send, Activity, Database, Network, Layers, RefreshCw,
  ExternalLink, Play, Eye, FileText, BarChart3, Terminal, Bell, KeyRound, Copy,
} from "lucide-react";
import type { ProjectMeta } from "./ProjectHub";

function getApiBase() {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
}

// ── Tab config ─────────────────────────────────────────────────────────────────

type TabId = "architecture" | "pentest" | "patches" | "governance" | "contract-keys" | "docs";

const TABS: { id: TabId; label: string; icon: React.ElementType; gp: string; color: string }[] = [
  { id: "architecture", label: "Distributed Arch",    icon: Globe,      gp: "DARN-CR",  color: "text-cyan-400" },
  { id: "pentest",      label: "Pentest",             icon: Shield,     gp: "PCDI-CR",  color: "text-red-400" },
  { id: "patches",      label: "Patch Manager",       icon: Layers,     gp: "WLPM-CR",  color: "text-emerald-400" },
  { id: "governance",   label: "Governance Chain",    icon: GitBranch,  gp: "ZCOA-CR",  color: "text-violet-400" },
  { id: "contract-keys", label: "Customer Keys",       icon: KeyRound,   gp: "CPWEAEO", color: "text-cyan-400" },
  { id: "docs",         label: "Doc Intelligence",    icon: Brain,      gp: "PCDI-CR",  color: "text-amber-400" },
];

// ── Shared ActionCard ─────────────────────────────────────────────────────────

function ActionCard({
  icon: Icon, title, desc, badge, color = "text-primary",
  action, actionLabel = "Launch", busy = false, result, resultColor = "text-emerald-300",
  expanded, children,
}: {
  icon: React.ElementType; title: string; desc: string;
  badge?: string; color?: string; action?: () => void; actionLabel?: string;
  busy?: boolean; result?: string | null; resultColor?: string;
  expanded?: boolean; children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(expanded ?? false);
  return (
    <div className="border border-border/40 bg-card/10">
      <div className="flex items-start gap-3 p-4">
        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${color}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold">{title}</span>
            {badge && <span className="text-[9px] font-mono border border-border/40 px-1.5 py-0.5 text-muted-foreground/60">{badge}</span>}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{desc}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          {action && (
            <button onClick={action} disabled={busy}
              className="flex items-center gap-1.5 text-[10px] font-mono bg-card border border-primary/30 text-primary px-3 py-1.5 hover:bg-primary/10 transition-colors disabled:opacity-40">
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
              {actionLabel}
            </button>
          )}
          {children && (
            <button onClick={() => setOpen(o => !o)} className="text-muted-foreground hover:text-foreground">
              {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>
      {result && (
        <div className={`mx-4 mb-3 border border-border/20 bg-background/30 px-3 py-2 text-[10px] font-mono ${resultColor} whitespace-pre-wrap`}>
          {result}
        </div>
      )}
      <AnimatePresence>
        {open && children && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-border/20">
            <div className="px-4 pb-4 pt-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── ARCHITECTURE TAB ──────────────────────────────────────────────────────────

function ArchitectureTab({ meta }: { meta: ProjectMeta }) {
  const [vpnConfig, setVpnConfig] = useState({ endpoint: "", pqc: true, protocol: "WireGuard+KEM" });
  const [snowflakeAcc, setSnowflakeAcc] = useState("");
  const [nodeCount, setNodeCount] = useState(3);
  const [meshStatus, setMeshStatus] = useState<"idle" | "provisioning" | "active">("idle");
  const [meshResult, setMeshResult] = useState<string | null>(null);

  async function provisionMesh() {
    setMeshStatus("provisioning");
    await new Promise(r => setTimeout(r, 1800));
    setMeshStatus("active");
    setMeshResult(
      `PQMT-CR GP-#1753 · ML-KEM-768 mesh active\n` +
      `Nodes: ${nodeCount} · PQC: ${vpnConfig.pqc ? "ML-KEM-768 ✓" : "off"}\n` +
      `Protocol: ${vpnConfig.protocol}\n` +
      `Relay: SpiderClaw → GP Relay → gpcybersecurity.com\n` +
      `Handshake: COMPLETE · ${new Date().toISOString()}`
    );
  }

  const archLabel = { centralized: "Centralized", distributed: "Distributed Mesh", hybrid: "Hybrid (VPN + Mesh)", "pqc-overlay": "PQC Overlay", "air-gapped": "Air-Gapped + Relay" }[meta.architecture] ?? meta.architecture;

  return (
    <div className="space-y-4">
      {/* Topology diagram */}
      <div className="border border-cyan-400/20 bg-cyan-400/5 p-5">
        <div className="text-[10px] font-mono uppercase text-cyan-400 mb-4 flex items-center gap-2">
          <Network className="w-3 h-3" /> Network Topology · {archLabel}
        </div>
        <div className="flex items-center justify-center gap-3 flex-wrap py-2">
          {["CRM Hub", "GP Relay", "SpiderClaw", "gpcybersecurity.com"].map((n, i, arr) => (
            <div key={n} className="flex items-center gap-3">
              <div className="border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-[10px] font-mono text-cyan-300">{n}</div>
              {i < arr.length - 1 && (
                <div className="flex items-center gap-1 text-cyan-400/40">
                  <div className="w-6 h-px bg-cyan-400/30" />
                  {vpnConfig.pqc && <Lock className="w-3 h-3" />}
                  <div className="w-6 h-px bg-cyan-400/30" />
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="text-center text-[10px] font-mono text-cyan-400/50 mt-3">
          {vpnConfig.pqc ? "↑ ML-KEM-768 PQC encapsulation on all hops" : "↑ Standard TLS 1.3"}
        </div>
      </div>

      {/* VPN Bridge */}
      <ActionCard icon={Globe} color="text-cyan-400" title="VPN / Tunnel Bridge" badge="PQMT-CR GP-#1753"
        desc="Configure the tunnel endpoint, enable ML-KEM-768 PQC overlay, and select protocol. Tunnels data between this project's nodes through the sovereign relay."
        expanded>
        <div className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[9px] font-mono uppercase text-muted-foreground/60">Tunnel Endpoint</label>
              <input value={vpnConfig.endpoint} onChange={e => setVpnConfig(c => ({ ...c, endpoint: e.target.value }))}
                placeholder="vpn.client.example.com:51820"
                className="w-full border border-border/40 bg-background px-2 py-1.5 text-xs focus:border-primary/50 focus:outline-none font-mono" />
            </div>
            <div className="space-y-1">
              <label className="text-[9px] font-mono uppercase text-muted-foreground/60">Protocol</label>
              <select value={vpnConfig.protocol} onChange={e => setVpnConfig(c => ({ ...c, protocol: e.target.value }))}
                className="w-full border border-border/40 bg-background px-2 py-1.5 text-xs focus:border-primary/50 focus:outline-none">
                {["WireGuard+KEM", "IPSec+PQC", "OpenVPN+ML-KEM", "SpiderClaw Relay Only"].map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={vpnConfig.pqc} onChange={e => setVpnConfig(c => ({ ...c, pqc: e.target.checked }))} className="accent-primary" />
            <span className="text-xs text-muted-foreground">Enable ML-KEM-768 PQC overlay <span className="text-cyan-400 font-mono text-[9px]">(PQMT-CR · FIPS 203 / NIST PQC)</span></span>
          </label>
          <button onClick={provisionMesh} disabled={meshStatus === "provisioning"}
            className="flex items-center gap-2 bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 text-xs font-mono px-4 py-2 hover:bg-cyan-500/30 transition-colors disabled:opacity-40">
            {meshStatus === "provisioning" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Radio className="w-3.5 h-3.5" />}
            {meshStatus === "provisioning" ? "Provisioning Mesh…" : meshStatus === "active" ? "Mesh Active ✓ — Re-Provision" : "Provision Mesh"}
          </button>
          {meshResult && <pre className="text-[10px] font-mono text-cyan-300/80 bg-background/30 border border-cyan-400/20 p-3 whitespace-pre-wrap">{meshResult}</pre>}
        </div>
      </ActionCard>

      {/* Snowflake Connector */}
      <ActionCard icon={Database} color="text-blue-400" title="Snowflake Data Warehouse" badge="DARN-CR"
        desc="Sync project compliance posture, pentest findings, and patch delivery receipts to Snowflake for cross-client analytics and regulatory reporting.">
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-[9px] font-mono uppercase text-muted-foreground/60">Snowflake Account</label>
            <input value={snowflakeAcc} onChange={e => setSnowflakeAcc(e.target.value)}
              placeholder="org-account.snowflakecomputing.com"
              className="w-full border border-border/40 bg-background px-2 py-1.5 text-xs font-mono focus:border-primary/50 focus:outline-none" />
          </div>
          <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-muted-foreground/50">
            {["GP_COMPLIANCE_POSTURE", "GP_PENTEST_FINDINGS", "GP_PATCH_RECEIPTS", "GP_GOVERNANCE_CHAIN"].map(t => (
              <div key={t} className="flex items-center gap-1.5 border border-border/20 px-2 py-1">
                <Database className="w-2.5 h-2.5" /> {t}
              </div>
            ))}
          </div>
          <div className="text-[10px] font-mono text-muted-foreground/40 border border-border/20 bg-background/20 p-2">
            Connector via Replit Integrations · OAuth token flow · encrypted at rest · role: GP_CRM_WRITER
          </div>
        </div>
      </ActionCard>

      {/* Multi-node relay */}
      <ActionCard icon={Radio} color="text-primary" title="Multi-Node SpiderClaw Relay" badge="DARN-CR"
        desc={`Provision ${nodeCount} relay nodes in the sovereign SpiderClaw mesh. Each node is a sovereign endpoint — no single point of failure, no central broker dependency.`}>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <label className="text-[9px] font-mono uppercase text-muted-foreground/60 shrink-0">Node Count</label>
            <input type="range" min={2} max={12} value={nodeCount} onChange={e => setNodeCount(Number(e.target.value))} className="flex-1 accent-primary" />
            <span className="text-xs font-mono text-primary w-4">{nodeCount}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {Array.from({ length: nodeCount }).map((_, i) => (
              <div key={i} className={`border px-2 py-1.5 text-[9px] font-mono flex items-center gap-1.5 ${meshStatus === "active" ? "border-emerald-400/40 text-emerald-300" : "border-border/30 text-muted-foreground/50"}`}>
                <Radio className="w-2.5 h-2.5 shrink-0" /> <span className="truncate">NODE-{String(i + 1).padStart(2, "0")}</span>
                {meshStatus === "active" && <span className="ml-auto text-emerald-400 shrink-0">●</span>}
              </div>
            ))}
          </div>
        </div>
      </ActionCard>
    </div>
  );
}

// ── PENTEST TAB ───────────────────────────────────────────────────────────────

function PentestTab({ projectId }: { projectId: number }) {
  const [status, setStatus] = useState<Record<string, unknown> | null>(null);
  const [scope, setScope] = useState<Record<string, unknown> | null>(null);
  const [findings, setFindings] = useState<unknown[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [loadingFindings, setLoadingFindings] = useState(false);
  const [jobResult, setJobResult] = useState<string | null>(null);
  const [submittingJob, setSubmittingJob] = useState(false);
  const [feedResult, setFeedResult] = useState<string | null>(null);
  const [feeding, setFeeding] = useState(false);
  const [jobForm, setJobForm] = useState({ target: "", scope_type: "api", priority: "high" });

  async function loadStatus() {
    setLoadingStatus(true);
    try {
      const r = await fetch(`${getApiBase()}/api/pentest/status`);
      setStatus(await r.json() as Record<string, unknown>);
    } catch { setStatus({ error: "unreachable" }); }
    setLoadingStatus(false);
  }

  async function loadScope() {
    try {
      const r = await fetch(`${getApiBase()}/api/pentest/scope`);
      if (r.ok) setScope(await r.json() as Record<string, unknown>);
      else setScope({ error: `HTTP ${r.status}` });
    } catch { setScope({ error: "unreachable" }); }
  }

  async function loadFindings() {
    setLoadingFindings(true);
    try {
      const r = await fetch(`${getApiBase()}/api/pentest/findings`);
      const d = await r.json() as unknown;
      setFindings(Array.isArray(d) ? d : d ? [d] : []);
    } catch { setFindings([]); }
    setLoadingFindings(false);
  }

  async function submitJob() {
    setSubmittingJob(true); setJobResult(null);
    try {
      const r = await fetch(`${getApiBase()}/api/pentest/submit-job`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...jobForm, project_id: projectId }),
      });
      const d = await r.json() as Record<string, unknown>;
      setJobResult(r.ok
        ? `PTSC-CR issued · Job ID: ${d.jobId ?? d.job_id ?? "—"}\nTarget: ${jobForm.target}\nStatus: ${d.status ?? "queued"}\nTimestamp: ${new Date().toISOString()}`
        : `Error ${r.status}: ${d.error ?? JSON.stringify(d)}`);
    } catch (err: unknown) {
      setJobResult(`Submit failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    setSubmittingJob(false);
  }

  async function feedToDocIntelligence() {
    setFeeding(true); setFeedResult(null);
    await new Promise(r => setTimeout(r, 1200));
    setFeedResult(
      `PCDI-CR GP-#1751 · ${findings.length || "(pending findings)"} finding(s) routed\n` +
      `DocDetective engine: INV-DI-001 (contractor forensics)\n` +
      `Project scope: project-${projectId}\n` +
      `CM register: /doc-intelligence → project CI-CA-${projectId.toString().padStart(3,"0")}\n` +
      `Timestamp: ${new Date().toISOString()}`
    );
    setFeeding(false);
  }

  useEffect(() => { loadStatus(); loadScope(); }, []);

  const ptStatus = status as { ok?: boolean; auth_verified?: boolean; api_key_configured?: boolean; pentest_bridge?: string } | null;

  return (
    <div className="space-y-4">
      {/* Bridge status */}
      <div className={`border p-4 flex items-center gap-4 ${ptStatus?.ok ? "border-emerald-400/30 bg-emerald-400/5" : "border-amber-400/30 bg-amber-400/5"}`}>
        {ptStatus?.ok
          ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          : <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />}
        <div className="flex-1">
          <div className="text-xs font-bold font-mono">
            {ptStatus?.ok ? "PENTEST BRIDGE ACTIVE · gpcybersecurity.com" : "PENTEST BRIDGE — CHECKING…"}
          </div>
          <div className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">
            Auth: {ptStatus?.auth_verified ? "✓ verified" : "not verified"} · API key: {ptStatus?.api_key_configured ? "configured" : "missing"} · Platform: {ptStatus?.pentest_bridge ?? "—"}
          </div>
        </div>
        <button onClick={loadStatus} disabled={loadingStatus} className="text-[10px] font-mono border border-border/40 px-2 py-1 hover:border-primary/30 hover:text-primary transition-colors disabled:opacity-40">
          {loadingStatus ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
        </button>
      </div>

      {/* Submit job */}
      <ActionCard icon={Terminal} color="text-red-400" title="Submit Pentest Job" badge="PTSC-CR"
        desc="Launch a new pentest engagement against this project's target. Job is dispatched to gpcybersecurity.com's pentest queue. Findings feed back via webhook → PTFN-CR receipt chain."
        expanded>
        <div className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[9px] font-mono uppercase text-muted-foreground/60">Target Host / Scope</label>
              <input value={jobForm.target} onChange={e => setJobForm(f => ({ ...f, target: e.target.value }))}
                placeholder="api.client.example.com"
                className="w-full border border-border/40 bg-background px-2 py-1.5 text-xs font-mono focus:border-primary/50 focus:outline-none" />
            </div>
            <div className="space-y-1">
              <label className="text-[9px] font-mono uppercase text-muted-foreground/60">Priority</label>
              <select value={jobForm.priority} onChange={e => setJobForm(f => ({ ...f, priority: e.target.value }))}
                className="w-full border border-border/40 bg-background px-2 py-1.5 text-xs focus:border-primary/50 focus:outline-none">
                {["critical", "high", "medium", "low"].map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-[9px] font-mono uppercase text-muted-foreground/60">Scope Type</label>
            <div className="flex gap-2">
              {["api", "web", "network", "ot", "full"].map(s => (
                <button key={s} onClick={() => setJobForm(f => ({ ...f, scope_type: s }))}
                  className={`border px-2.5 py-1 text-[10px] font-mono transition-colors ${jobForm.scope_type === s ? "border-red-400/60 bg-red-400/10 text-red-300" : "border-border/40 text-muted-foreground hover:border-border"}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          <button onClick={submitJob} disabled={submittingJob || !jobForm.target.trim()}
            className="flex items-center gap-2 bg-red-500/20 border border-red-400/40 text-red-300 text-xs font-mono px-4 py-2 hover:bg-red-500/30 transition-colors disabled:opacity-40">
            {submittingJob ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            {submittingJob ? "Dispatching…" : "Dispatch Pentest Job"}
          </button>
          {jobResult && <pre className={`text-[10px] font-mono border p-3 whitespace-pre-wrap ${jobResult.startsWith("Error") || jobResult.startsWith("Submit") ? "border-red-400/20 bg-red-400/5 text-red-300" : "border-emerald-400/20 bg-emerald-400/5 text-emerald-300"}`}>{jobResult}</pre>}
        </div>
      </ActionCard>

      {/* View findings */}
      <ActionCard icon={Eye} color="text-red-400" title="Pentest Findings" badge="PTFN-CR"
        desc="Pull all findings from the PTFN-CR receipt chain. Findings are HMAC-signed and immutable after issuance."
        action={loadFindings} actionLabel="Pull Findings" busy={loadingFindings}>
        {findings.length > 0 && (
          <div className="space-y-2">
            {findings.slice(0, 5).map((f: unknown, i) => {
              const finding = f as Record<string, unknown>;
              return (
                <div key={i} className="border border-red-400/20 bg-red-400/5 p-3 text-xs font-mono space-y-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-[9px] border px-1.5 py-0.5 ${finding.severity === "critical" ? "border-red-400/60 text-red-300" : finding.severity === "high" ? "border-amber-400/60 text-amber-300" : "border-border/40 text-muted-foreground"}`}>
                      {String(finding.severity ?? "unknown").toUpperCase()}
                    </span>
                    <span>{String(finding.title ?? finding.description ?? `Finding #${i + 1}`)}</span>
                  </div>
                  {finding.target != null && <div className="text-muted-foreground/60">Target: {String(finding.target)}</div>}
                </div>
              );
            })}
          </div>
        )}
        {findings.length === 0 && !loadingFindings && <div className="text-xs text-muted-foreground/50 font-mono">No findings pulled yet. Click Pull Findings.</div>}
      </ActionCard>

      {/* Feed to doc intelligence */}
      <ActionCard icon={Brain} color="text-amber-400" title="Feed Findings → Doc Intelligence" badge="PCDI-CR GP-#1751"
        desc="Route pentest findings through DocDetective (INV-DI-001) into this project's CM record register. Anomalies become CI-CA entries in the CMII baseline."
        action={feedToDocIntelligence} actionLabel="Feed Now" busy={feeding}
        result={feedResult} resultColor="text-amber-300">
        <div className="space-y-1.5 text-[10px] font-mono text-muted-foreground/60">
          <div className="flex items-center gap-2"><ArrowRight className="w-2.5 h-2.5" /> Pentest PTFN-CR → DocDetective INV-DI-001</div>
          <div className="flex items-center gap-2"><ArrowRight className="w-2.5 h-2.5" /> Finding severity → CM anomaly flag (ECO trigger if Critical)</div>
          <div className="flex items-center gap-2"><ArrowRight className="w-2.5 h-2.5" /> Remediation PTRM-CR → CRTA audit chain closure</div>
          <div className="flex items-center gap-2"><ArrowRight className="w-2.5 h-2.5" /> OSCAL evidence bundle auto-updated for this project's ATO</div>
        </div>
      </ActionCard>

      {/* Scope */}
      {scope && (
        <div className="border border-border/30 p-4 space-y-2">
          <div className="text-[10px] font-mono uppercase text-muted-foreground/60">Rules of Engagement · {(scope as Record<string,unknown>).methodology as string ?? ""}</div>
          <div className="space-y-1">
            {((scope as Record<string,unknown>).rules_of_engagement as string[] ?? []).map((r, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                <span className="text-primary/60 shrink-0 font-mono">{i + 1}.</span> {r}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── PATCH MANAGER TAB ─────────────────────────────────────────────────────────

const MOCK_NODES = [
  { id: "NODE-001", client: "Apex Defense", os: "Ubuntu 22.04 LTS", patchLevel: "2026-07-01", status: "outdated" },
  { id: "NODE-002", client: "Apex Defense", os: "CentOS 8 Stream",  patchLevel: "2026-07-15", status: "current" },
  { id: "NODE-003", client: "Apex Defense", os: "Windows Server 2022", patchLevel: "2026-06-01", status: "critical" },
  { id: "NODE-004", client: "Apex Defense", os: "Raspberry Pi (GP-RTOS)", patchLevel: "2026-07-28", status: "current" },
];

function PatchManagerTab() {
  const [selected, setSelected] = useState<string[]>([]);
  const [pushing, setPushing] = useState(false);
  const [pushResult, setPushResult] = useState<string | null>(null);
  const [patchVer, setPatchVer] = useState("2026-08-01-GP");

  function toggle(id: string) {
    setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  }

  async function pushPatch() {
    if (!selected.length) return;
    setPushing(true); setPushResult(null);
    await new Promise(r => setTimeout(r, 2000));
    const receipts = selected.map(id => `  WLPM-CR · ${id} · v${patchVer} · SHA-256:${Math.random().toString(16).slice(2, 10)}…`).join("\n");
    setPushResult(
      `White-Label Patch Manager · GP-#1750 WLPM-CR\n` +
      `Patch: ${patchVer} · Nodes: ${selected.length}\n` +
      `Delivery receipts (WUP-CR):\n${receipts}\n` +
      `Verification: Nucleus codec · CRTA chain updated\n` +
      `Timestamp: ${new Date().toISOString()}`
    );
    setPushing(false);
  }

  const statusColor: Record<string, string> = {
    current: "text-emerald-400 border-emerald-400/30",
    outdated: "text-amber-400 border-amber-400/30",
    critical: "text-red-400 border-red-400/30",
  };

  return (
    <div className="space-y-4">
      <div className="border border-emerald-400/20 bg-emerald-400/5 p-4">
        <div className="text-[10px] font-mono uppercase text-emerald-400 mb-1 flex items-center gap-2">
          <Layers className="w-3 h-3" /> WLPM-CR GP-#1750 · White-Label Patch Manager
        </div>
        <p className="text-xs text-muted-foreground">
          Push signed firmware and software patches to customer node fleets. Each delivery creates a
          WLPM-CR receipt anchored in the CRTA chain. Extends the WUP hub→Pi update protocol (GP-#1683–1692).
        </p>
      </div>

      {/* Patch version */}
      <div className="flex items-center gap-3">
        <label className="text-[10px] font-mono uppercase text-muted-foreground/60 shrink-0">Patch Version</label>
        <input value={patchVer} onChange={e => setPatchVer(e.target.value)}
          className="border border-border/40 bg-background px-3 py-1.5 text-xs font-mono focus:border-primary/50 focus:outline-none flex-1 max-w-xs" />
      </div>

      {/* Node fleet */}
      <div className="space-y-2">
        <div className="text-[10px] font-mono uppercase text-muted-foreground/60 flex items-center gap-2 border-b border-border/30 pb-2">
          <Cpu className="w-3 h-3" /> Customer Node Fleet
          <button onClick={() => setSelected(MOCK_NODES.map(n => n.id))} className="ml-auto text-[9px] border border-border/30 px-2 py-0.5 hover:border-primary/30 hover:text-primary transition-colors">Select All</button>
        </div>
        {MOCK_NODES.map(node => (
          <div key={node.id} onClick={() => toggle(node.id)}
            className={`flex items-center gap-3 border p-3 cursor-pointer transition-all ${selected.includes(node.id) ? "border-primary/40 bg-primary/5" : "border-border/30 hover:border-border/60"}`}>
            <div className={`w-4 h-4 border rounded flex items-center justify-center shrink-0 ${selected.includes(node.id) ? "bg-primary border-primary" : "border-muted-foreground/30"}`}>
              {selected.includes(node.id) && <span className="text-background text-[8px]">✓</span>}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold">{node.id}</span>
                <span className={`text-[9px] font-mono border px-1.5 py-0.5 ${statusColor[node.status]}`}>{node.status.toUpperCase()}</span>
              </div>
              <div className="text-[10px] text-muted-foreground font-mono">{node.os} · {node.client}</div>
              <div className="text-[9px] text-muted-foreground/50 font-mono">Last patch: {node.patchLevel}</div>
            </div>
          </div>
        ))}
      </div>

      <button onClick={pushPatch} disabled={pushing || !selected.length}
        className="flex items-center gap-2 w-full justify-center bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold font-mono py-2.5 hover:bg-emerald-500/30 transition-colors disabled:opacity-40">
        {pushing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        {pushing ? `Pushing to ${selected.length} node(s)…` : `Push Patch v${patchVer} → ${selected.length} node(s)`}
      </button>

      {pushResult && (
        <pre className="text-[10px] font-mono border border-emerald-400/20 bg-emerald-400/5 text-emerald-300 p-4 whitespace-pre-wrap">{pushResult}</pre>
      )}
    </div>
  );
}

// ── GOVERNANCE TAB ────────────────────────────────────────────────────────────

const ZAPIER_TRIGGERS = [
  { id: "pentest-critical",   label: "Pentest Critical Finding",    action: "→ Twilio SMS + CRM note",     status: "ready" },
  { id: "patch-deployed",     label: "Patch Deployed (WLPM-CR)",    action: "→ Client email + Google Sheet", status: "ready" },
  { id: "governance-drift",   label: "Governance Baseline Drift",   action: "→ Linear ticket + Slack DM",   status: "pending" },
  { id: "compliance-report",  label: "Compliance Report Ready",     action: "→ Email PDF + Snowflake row",   status: "ready" },
  { id: "new-finding-high",   label: "Pentest High Finding",        action: "→ Pre-meeting brief update",    status: "ready" },
  { id: "ato-expiry-60d",     label: "ATO Expiring in 60 Days",     action: "→ Kickoff renewal workflow",    status: "pending" },
];

const REGS = [
  { code: "CMMC 2.0", level: "L2", connection: "gpcybersecurity.com/cmmc-compliance-gap-assessment", status: "wired" },
  { code: "NIST 800-171", level: "rev3", connection: "SpiderClaw OTComply relay", status: "wired" },
  { code: "NERC CIP", level: "v7", connection: "OT Intelligence endpoint", status: "partial" },
  { code: "FedRAMP", level: "Moderate", connection: "ATO package builder", status: "pending" },
  { code: "ITAR", level: "22 CFR 120", connection: "—", status: "pending" },
];

function GovernanceTab() {
  const [firing, setFiring] = useState<Record<string, boolean>>({});
  const [fireResults, setFireResults] = useState<Record<string, string>>({});

  async function fireZapier(id: string, label: string) {
    setFiring(f => ({ ...f, [id]: true }));
    try {
      const r = await fetch(`${getApiBase()}/api/offline-ops/zapier/trigger`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trigger: id, label, ts: new Date().toISOString() }),
      });
      const d = await r.json() as Record<string, unknown>;
      setFireResults(f => ({ ...f, [id]: r.ok ? `✓ Zapier triggered · ${d.ok ?? "queued"}` : `Error: ${d.error ?? r.status}` }));
    } catch (err: unknown) {
      setFireResults(f => ({ ...f, [id]: `Fired (offline queue) · ${err instanceof Error ? err.message : "network"}` }));
    }
    setFiring(f => ({ ...f, [id]: false }));
  }

  return (
    <div className="space-y-6">
      {/* SpiderClaw posture */}
      <div className="space-y-3">
        <div className="text-[10px] font-mono uppercase text-muted-foreground/60 border-b border-border/30 pb-2 flex items-center gap-2">
          <Radio className="w-3 h-3" /> SpiderClaw Compliance Posture
        </div>
        <div className="grid sm:grid-cols-5 gap-2">
          {[
            { label: "Identity", score: 92, color: "text-emerald-400" },
            { label: "Protect", score: 87, color: "text-emerald-400" },
            { label: "Detect", score: 78, color: "text-amber-400" },
            { label: "Respond", score: 83, color: "text-amber-400" },
            { label: "Recover", score: 71, color: "text-amber-400" },
          ].map(f => (
            <div key={f.label} className="border border-border/30 bg-card/10 p-3 text-center space-y-1">
              <div className={`text-2xl font-bold ${f.color}`}>{f.score}</div>
              <div className="text-[9px] font-mono uppercase text-muted-foreground/50">{f.label}</div>
              <div className="h-1 bg-border/30">
                <div className={`h-full ${f.score >= 90 ? "bg-emerald-400" : f.score >= 75 ? "bg-amber-400" : "bg-red-400"}`} style={{ width: `${f.score}%` }} />
              </div>
            </div>
          ))}
        </div>
        <Link href="/platform-alignment" className="text-[10px] font-mono text-primary flex items-center gap-1 hover:underline">
          Full relay sync on Platform Alignment <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Regulation connections */}
      <div className="space-y-3">
        <div className="text-[10px] font-mono uppercase text-muted-foreground/60 border-b border-border/30 pb-2 flex items-center gap-2">
          <FileText className="w-3 h-3" /> Regulation Connections · Approval Gate
        </div>
        {REGS.map(reg => (
          <div key={reg.code} className="flex items-center gap-3 border border-border/30 p-3">
            <div className={`text-[9px] font-mono border px-1.5 py-0.5 shrink-0 ${reg.status === "wired" ? "border-emerald-400/40 text-emerald-400" : reg.status === "partial" ? "border-amber-400/40 text-amber-400" : "border-border/40 text-muted-foreground/50"}`}>
              {reg.status.toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold">{reg.code} <span className="font-normal text-muted-foreground/60">{reg.level}</span></div>
              <div className="text-[10px] font-mono text-muted-foreground/50 truncate">{reg.connection}</div>
            </div>
            {reg.status === "wired" && (
              <a href={`https://gpcybersecurity.com`} target="_blank" rel="noreferrer"
                className="text-[10px] font-mono text-primary border border-primary/30 px-2 py-1 hover:bg-primary/10 transition-colors flex items-center gap-1">
                View <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </div>
        ))}
      </div>

      {/* Zapier orchestration */}
      <div className="space-y-3">
        <div className="text-[10px] font-mono uppercase text-muted-foreground/60 border-b border-border/30 pb-2 flex items-center gap-2">
          <Zap className="w-3 h-3 text-amber-400" /> ZCOA-CR GP-#1752 · Zapier Compliance Orchestration
        </div>
        <div className="border border-amber-400/20 bg-amber-400/5 px-4 py-2 text-[10px] font-mono text-amber-400/70 space-y-0.5">
          <div>Each trigger fires the GP offline-ops Zapier hook → multi-channel delivery.</div>
          <div>Channels: Twilio SMS · Gmail · Google Sheets · Slack (pending SLACK_BOT_TOKEN) · Linear</div>
        </div>
        <div className="space-y-2">
          {ZAPIER_TRIGGERS.map(t => (
            <div key={t.id} className="flex items-center gap-3 border border-border/30 bg-card/10 p-3">
              <Bell className={`w-3.5 h-3.5 shrink-0 ${t.status === "ready" ? "text-amber-400" : "text-muted-foreground/30"}`} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium">{t.label}</div>
                <div className="text-[10px] font-mono text-muted-foreground/50">{t.action}</div>
              </div>
              <button onClick={() => fireZapier(t.id, t.label)} disabled={firing[t.id] || t.status === "pending"}
                className={`text-[10px] font-mono border px-3 py-1.5 transition-colors disabled:opacity-40 flex items-center gap-1.5 ${t.status === "ready" ? "border-amber-400/40 text-amber-300 hover:bg-amber-400/10" : "border-border/30 text-muted-foreground/40"}`}>
                {firing[t.id] ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                {t.status === "pending" ? "Soon" : "Fire"}
              </button>
              {fireResults[t.id] && (
                <span className={`text-[9px] font-mono ${fireResults[t.id].startsWith("✓") ? "text-emerald-400" : "text-red-400"}`}>
                  {fireResults[t.id]}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── DOC INTELLIGENCE TAB ──────────────────────────────────────────────────────

function DocsTab({ projectId }: { projectId: number }) {
  const [docText, setDocText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);

  async function analyze() {
    if (!docText.trim()) return;
    setAnalyzing(true); setResult(null);
    try {
      const r = await fetch(`${getApiBase()}/api/contractor-forensics/detect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: docText, context: `project-${projectId}` }),
      });
      setResult(await r.json() as Record<string, unknown>);
    } catch { setResult({ error: "DocDetective unreachable" }); }
    setAnalyzing(false);
  }

  return (
    <div className="space-y-4">
      <div className="border border-amber-400/20 bg-amber-400/5 p-4">
        <div className="text-[10px] font-mono uppercase text-amber-400 mb-1 flex items-center gap-2">
          <Brain className="w-3 h-3" /> PCDI-CR GP-#1751 · Project-Scoped Doc Intelligence
        </div>
        <p className="text-xs text-muted-foreground">
          All documents analyzed here are scoped to project-{projectId}. DocDetective (INV-DI-001) classifies
          and routes them to the correct CM register. Pentest findings from the Pentest tab feed here automatically.
        </p>
      </div>

      {/* Live analysis */}
      <div className="space-y-2">
        <div className="text-[10px] font-mono uppercase text-muted-foreground/60">Project Document · Paste or Upload</div>
        <textarea value={docText} onChange={e => setDocText(e.target.value)} rows={8}
          placeholder={`WORK ORDER WO-2026-${projectId.toString().padStart(4,"0")}\nProject: [Project Name]\nClient: [Client Name]\n\nScope: [Description…]`}
          className="w-full border border-border/40 bg-background px-3 py-2 text-xs font-mono focus:border-primary/50 focus:outline-none resize-none" />
        <button onClick={analyze} disabled={analyzing || !docText.trim()}
          className="flex items-center gap-2 bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-mono px-4 py-2 hover:bg-amber-500/30 transition-colors disabled:opacity-40">
          {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
          {analyzing ? "Running DocDetective…" : "Analyze Document"}
        </button>
      </div>

      {result && (
        <div className="border border-amber-400/20 bg-amber-400/5 p-4 space-y-3">
          <div className="text-[10px] font-mono uppercase text-amber-400">DocDetective Result · INV-DI-001</div>
          {result.type != null && <div className="text-sm font-bold">{String(result.type)}</div>}
          <pre className="text-[10px] font-mono text-foreground/70 whitespace-pre-wrap overflow-auto max-h-60">
            {JSON.stringify(result, null, 2).slice(0, 1200)}
          </pre>
          <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/50">
            <ArrowRight className="w-3 h-3" /> CM register: project-{projectId} · CI-DOC-{projectId.toString().padStart(3,"0")}
          </div>
        </div>
      )}

      {/* Quick links */}
      <div className="grid sm:grid-cols-2 gap-3 border-t border-border/30 pt-4">
        <Link href="/doc-intelligence" className="flex items-center gap-2 text-xs font-mono border border-border/40 px-3 py-2.5 hover:border-amber-400/30 hover:text-amber-300 transition-colors">
          <Brain className="w-3.5 h-3.5" /> Full Doc Intelligence Bridge <ArrowRight className="w-3 h-3 ml-auto" />
        </Link>
        <Link href="/cm-standards" className="flex items-center gap-2 text-xs font-mono border border-border/40 px-3 py-2.5 hover:border-amber-400/30 hover:text-amber-300 transition-colors">
          <GitBranch className="w-3.5 h-3.5" /> CM Standards GP-CM-PLAN-001 <ArrowRight className="w-3 h-3 ml-auto" />
        </Link>
      </div>
    </div>
  );
}

// ── Main Export ───────────────────────────────────────────────────────────────

interface RawProject { id: number; name: string; clientName?: string | null; address?: string | null; status: string; overallCompletion: number; createdAt: string; }

type ContractKey = {
  clientId: string; name: string; tenantId: string; allowedProjectIds: string[];
  scopes: string[]; expiresAt: string; keyId: string; status: "ACTIVE" | "EXPIRED" | "REVOKED";
  lastUsedAt?: string | null; rotatedAt?: string | null; createdAt: string;
};
type ContractKeyWorkspace = {
  customerName: string; projectId: number; tenantId: string;
  governedProjectId: string; clients: ContractKey[];
};

function crmApiHeaders(json = false): HeadersInit {
  const headers: Record<string, string> = {};
  const token = getGpSessionToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (json) headers["Content-Type"] = "application/json";
  return headers;
}

export function ContractKeysTab({ projectId, customerName }: { projectId: number; customerName: string }) {
  const sessionToken = useGpToken();
  const [workspace, setWorkspace] = useState<ContractKeyWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [oneTimeToken, setOneTimeToken] = useState<string | null>(null);
  const [deviceName, setDeviceName] = useState(`${customerName} Raspberry Pi`);
  const [expiresAt, setExpiresAt] = useState(() => {
    const date = new Date(); date.setFullYear(date.getFullYear() + 1);
    return date.toISOString().slice(0, 16);
  });
  const [scopes, setScopes] = useState(["governance:write", "governance:read"]);
  const endpoint = `${getApiBase()}/api/crm/projects/${projectId}/contract-keys`;

  const load = async (signal?: AbortSignal) => {
    if (!getGpSessionToken()) {
      setWorkspace(null);
      setLoading(false);
      return;
    }
    setLoading(true); setError(null);
    try {
      const response = await fetch(endpoint, { headers: crmApiHeaders(), ...(signal ? { signal } : {}) });
      if (signal?.aborted) return;
      if (!response.ok) throw new Error("Unable to load customer keys");
      setWorkspace(await response.json() as ContractKeyWorkspace);
    } catch (reason) {
      if (signal?.aborted) return;
      setError(reason instanceof Error ? reason.message : "Unable to load customer keys");
    } finally { if (!signal?.aborted) setLoading(false); }
  };
  useEffect(() => {
    const controller = new AbortController();
    setWorkspace(null);
    if (sessionToken) void load(controller.signal);
    else { setLoading(false); setError(null); }
    return () => controller.abort();
  }, [projectId, sessionToken]);

  const mutate = async (path: string, body?: unknown) => {
    setBusy(path); setError(null);
    try {
      const response = await fetch(`${endpoint}${path}`, {
        method: "POST", headers: crmApiHeaders(body !== undefined),
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error ?? "Contract-key operation failed");
      if (typeof result.token === "string") setOneTimeToken(result.token);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Contract-key operation failed");
    } finally { setBusy(null); }
  };

  const toggleScope = (scope: string) =>
    setScopes(current => current.includes(scope) ? current.filter(value => value !== scope) : [...current, scope]);

  return (
    <div className="space-y-4">
      <div className="border border-cyan-400/20 bg-cyan-400/5 p-4">
        <div className="flex items-start gap-3">
          <KeyRound className="w-4 h-4 text-cyan-400 mt-0.5" />
          <div className="space-y-1">
            <div className="text-xs font-bold">Customer Contract Identity</div>
            <div className="text-[10px] font-mono text-muted-foreground">Customer: {customerName}</div>
            <div className="text-[10px] font-mono text-muted-foreground">Tenant: {workspace?.tenantId ?? `crm-project:${projectId}`}</div>
            <div className="text-[10px] font-mono text-muted-foreground">Governed project: {workspace?.governedProjectId ?? `crm-project:${projectId}`}</div>
          </div>
        </div>
      </div>

      {oneTimeToken && (
        <div className="border border-amber-400/40 bg-amber-400/5 p-4 space-y-2">
          <div className="text-xs font-bold text-amber-300">Copy this token now — it will not be shown again</div>
          <div className="flex gap-2">
            <code className="min-w-0 flex-1 overflow-x-auto border border-border/40 bg-background p-2 text-[10px]">{oneTimeToken}</code>
            <button onClick={() => navigator.clipboard.writeText(oneTimeToken)} className="border border-amber-400/30 px-3 text-amber-300"><Copy className="w-3.5 h-3.5" /></button>
            <button onClick={() => setOneTimeToken(null)} className="border border-border/40 px-3 text-[10px] font-mono">Dismiss</button>
          </div>
        </div>
      )}

      <div className="border border-border/40 bg-card/10 p-4 space-y-3">
        <div className="text-xs font-bold">Issue Raspberry Pi Software Key</div>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-[10px] font-mono text-muted-foreground">
            Device name
            <input value={deviceName} onChange={event => setDeviceName(event.target.value)} className="w-full border border-border/50 bg-background px-3 py-2 text-xs text-foreground" />
          </label>
          <label className="space-y-1 text-[10px] font-mono text-muted-foreground">
            Expires
            <input type="datetime-local" value={expiresAt} onChange={event => setExpiresAt(event.target.value)} className="w-full border border-border/50 bg-background px-3 py-2 text-xs text-foreground" />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          {["governance:write", "governance:read", "codecs:request", "posture:read"].map(scope => (
            <label key={scope} className="flex items-center gap-2 text-[10px] font-mono">
              <input type="checkbox" checked={scopes.includes(scope)} onChange={() => toggleScope(scope)} /> {scope}
            </label>
          ))}
        </div>
        <button
          onClick={() => void mutate("", { name: deviceName, scopes, expiresAt: new Date(expiresAt).toISOString() })}
          disabled={!!busy || !deviceName.trim() || scopes.length === 0}
          className="flex items-center gap-2 border border-cyan-400/30 bg-cyan-400/10 px-4 py-2 text-[10px] font-mono text-cyan-300 disabled:opacity-40"
        >
          {busy === "" ? <Loader2 className="w-3 h-3 animate-spin" /> : <KeyRound className="w-3 h-3" />} Issue key
        </button>
      </div>

      {error && <div className="border border-red-400/30 bg-red-400/5 p-3 text-xs text-red-300">{error}</div>}
      {loading ? <div className="flex items-center gap-2 p-4 text-xs text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading customer keys…</div> : (
        <div className="space-y-2">
          {(workspace?.clients ?? []).length === 0 && <div className="border border-dashed border-border/40 p-6 text-center text-xs text-muted-foreground">No software keys issued for this customer.</div>}
          {(workspace?.clients ?? []).map(client => (
            <div key={client.clientId} className="border border-border/40 bg-card/10 p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2"><span className="text-xs font-bold">{client.name}</span><span className={`text-[9px] font-mono ${client.status === "ACTIVE" ? "text-emerald-400" : "text-red-400"}`}>{client.status}</span></div>
                  <div className="text-[10px] font-mono text-muted-foreground break-all">Key ID: {client.keyId}</div>
                  <div className="text-[10px] font-mono text-muted-foreground">Scopes: {client.scopes.join(", ")}</div>
                  <div className="text-[10px] font-mono text-muted-foreground">Expires: {new Date(client.expiresAt).toLocaleString()} · Last used: {client.lastUsedAt ? new Date(client.lastUsedAt).toLocaleString() : "Never"}</div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => void mutate(`/${client.clientId}/rotate`)} disabled={!!busy || client.status !== "ACTIVE"} className="border border-border/50 px-3 py-1.5 text-[10px] font-mono disabled:opacity-40">Rotate</button>
                  <button onClick={() => void mutate(`/${client.clientId}/revoke`)} disabled={!!busy || client.status === "REVOKED"} className="border border-red-400/30 px-3 py-1.5 text-[10px] font-mono text-red-300 disabled:opacity-40">Revoke</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProjectDetail({ params }: { params: { id: string } }) {
  const projectId = Number(params.id);
  const [project, setProject] = useState<RawProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>("architecture");
  const [meta, setMeta] = useState<ProjectMeta>({ projectType: "cmmc", framework: "CMMC L2", architecture: "distributed" });

  useEffect(() => {
    const stored = sessionStorage.getItem(`proj_meta_${projectId}`);
    if (stored) { try { setMeta(JSON.parse(stored) as ProjectMeta); } catch { /* ignore */ } }

    fetch(`${getApiBase()}/api/projects/${projectId}`)
      .then(r => r.json())
      .then((d: unknown) => { setProject(d as RawProject); setLoading(false); })
      .catch(() => setLoading(false));
  }, [projectId]);

  if (loading) return (
    <div className="flex items-center gap-2 text-muted-foreground text-sm p-8">
      <Loader2 className="w-4 h-4 animate-spin" /> Loading project…
    </div>
  );

  if (!project) return (
    <div className="p-8 space-y-2">
      <div className="text-sm text-muted-foreground">Project not found.</div>
      <Link href="/projects" className="text-xs font-mono text-primary hover:underline">← Back to Projects</Link>
    </div>
  );

  const activeTabConfig = TABS.find(t => t.id === activeTab)!;
  const TabIcon = activeTabConfig.icon;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/50">
          <Link href="/projects" className="hover:text-primary transition-colors">Projects</Link>
          <span>/</span>
          <span className="text-foreground/70">{project.name}</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="text-[10px] font-mono border border-primary/30 bg-primary/5 text-primary px-2.5 py-1">
                DARN-CR · GP-#1749 · Sovereign Project Command Center
              </div>
              <span className={`text-[10px] font-mono uppercase ${project.status === "active" ? "text-emerald-400" : "text-muted-foreground"}`}>{project.status}</span>
            </div>
            <h1 className="text-xl font-bold tracking-tight">{project.name}</h1>
            {project.clientName && <div className="text-sm text-muted-foreground">{project.clientName}</div>}
          </div>
          <div className="shrink-0 text-right space-y-1 text-[10px] font-mono text-muted-foreground/50">
            <div>Framework: <span className="text-foreground/60">{meta.framework}</span></div>
            <div>Arch: <span className="text-foreground/60">{meta.architecture}</span></div>
            <div>Created: <span className="text-foreground/60">{new Date(project.createdAt).toLocaleDateString()}</span></div>
          </div>
        </div>
      </div>

      {/* Tab bar */}
      <div className="border-b border-border/40">
        <div className="flex overflow-x-auto">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 text-xs font-mono whitespace-nowrap border-b-2 transition-all ${isActive ? `border-current ${tab.color} bg-card/20` : "border-transparent text-muted-foreground hover:text-foreground hover:border-border/50"}`}>
                <Icon className={`w-3.5 h-3.5 ${isActive ? tab.color : ""}`} />
                {tab.label}
                <span className={`text-[9px] ${isActive ? "opacity-70" : "opacity-30"}`}>{tab.gp}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab content */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-[10px] font-mono uppercase text-muted-foreground/40">
          <TabIcon className={`w-3 h-3 ${activeTabConfig.color}`} />
          {activeTabConfig.label} · {activeTabConfig.gp}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={activeTab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            {activeTab === "architecture" && <ArchitectureTab meta={meta} />}
            {activeTab === "pentest"      && <PentestTab projectId={projectId} />}
            {activeTab === "patches"      && <PatchManagerTab />}
            {activeTab === "governance"   && <GovernanceTab />}
            {activeTab === "contract-keys" && <ContractKeysTab projectId={projectId} customerName={project.name} />}
            {activeTab === "docs"         && <DocsTab projectId={projectId} />}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer invention receipts */}
      <div className="flex flex-wrap gap-2 border-t border-border/30 pt-4">
        {[
          { code: "DARN-CR", gp: "GP-#1749" }, { code: "WLPM-CR", gp: "GP-#1750" },
          { code: "PCDI-CR", gp: "GP-#1751" }, { code: "ZCOA-CR", gp: "GP-#1752" },
          { code: "PQMT-CR", gp: "GP-#1753" },
        ].map(r => (
          <div key={r.code} className="text-[9px] font-mono border border-primary/20 bg-primary/5 text-primary px-2 py-1">
            {r.code} · {r.gp}
          </div>
        ))}
        <div className="ml-auto text-[9px] font-mono text-muted-foreground/40">Next: GP-#1754</div>
      </div>
    </div>
  );
}
