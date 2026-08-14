/**
 * FAM-HNC — Hub Network Control Panel
 * GP-#2140–#2149 · Patent GP-NP-125 (preparing)
 *
 * Seals the network sovereignty layer. The Hub controls the network
 * each Pi operates on: policy, isolation, DNS, firewall, anomaly detection,
 * health monitoring, and CRTA-anchored compliance export.
 *
 * Tabs: Policies · DNS · Firewall · Anomalies · Health · Audit
 */

import { useState, useEffect, useCallback } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type NodeTier = "standard" | "arcs-certifier" | "pq-sentinel" | "c2-edge";
type IsolationMode = "normal" | "isolated" | "auto-isolated";

interface NetworkPolicy {
  node_id: string;
  tier: NodeTier;
  vlan: number;
  subnet_cidr: string;
  dns_mode: string;
  firewall_profile: string;
  isolation_mode: IsolationMode;
  anomaly_threshold_pps: number;
  updated_at: string;
  created_by: string;
  crta_tag: string;
}

interface DnsRecord {
  name: string;
  record_type: string;
  value: string;
  node_id: string | null;
  ttl_seconds: number;
  created_at: string;
  crta_tag: string;
}

interface Anomaly {
  id: number;
  node_id: string;
  detected_at: string;
  anomaly_type: string;
  severity: "low" | "medium" | "high" | "critical";
  auto_isolated: boolean;
  resolved_at: string | null;
  crta_tag: string;
}

interface HealthReport {
  node_id: string;
  reported_at: string;
  latency_ms: number | null;
  packet_loss_pct: number | null;
  route_hops: number | null;
  pps_in: number | null;
  pps_out: number | null;
  status: "healthy" | "degraded" | "critical";
  crta_tag: string;
}

interface AuditEntry {
  ts: string;
  event: string;
  node_id: string | null;
  actor: string;
  detail: Record<string, unknown>;
  crta_tag: string;
}

type TabId = "policies" | "dns" | "firewall" | "anomalies" | "health" | "audit";

// ── Helpers ───────────────────────────────────────────────────────────────────

function relTime(ts: string | null): string {
  if (!ts) return "never";
  const d = Date.now() - new Date(ts).getTime();
  if (d < 60_000) return "just now";
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return `${Math.floor(d / 86_400_000)}d ago`;
}

const TIER_COLORS: Record<NodeTier, string> = {
  "standard":       "border-slate-500/30 bg-slate-500/10 text-slate-400",
  "arcs-certifier": "border-blue-500/30  bg-blue-500/10  text-blue-400",
  "pq-sentinel":    "border-violet-500/30 bg-violet-500/10 text-violet-400",
  "c2-edge":        "border-red-500/30   bg-red-500/10   text-red-400",
};

const ISO_COLORS: Record<IsolationMode, string> = {
  "normal":       "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  "isolated":     "border-amber-500/30  bg-amber-500/10  text-amber-400",
  "auto-isolated":"border-red-500/30    bg-red-500/10    text-red-400",
};

const SEV_COLORS: Record<string, string> = {
  low:      "border-slate-500/30  bg-slate-500/10  text-slate-400",
  medium:   "border-amber-500/30  bg-amber-500/10  text-amber-400",
  high:     "border-orange-500/30 bg-orange-500/10 text-orange-400",
  critical: "border-red-500/30    bg-red-500/10    text-red-400",
};

function badge(cls: string, label: string) {
  return (
    <span className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${cls}`}>
      {label}
    </span>
  );
}

// ── Panel ─────────────────────────────────────────────────────────────────────

export default function HubNetworkControlPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;

  const [tab, setTab]             = useState<TabId>("policies");
  const [policies, setPolicies]   = useState<NetworkPolicy[]>([]);
  const [dns, setDns]             = useState<DnsRecord[]>([]);
  const [anomalies, setAnomalies] = useState<Anomaly[]>([]);
  const [health, setHealth]       = useState<HealthReport[]>([]);
  const [audit, setAudit]         = useState<AuditEntry[]>([]);
  const [fwProfiles, setFwProfiles] = useState<Array<{ id: string; description: string; rules: string[] }>>([]);
  const [busy, setBusy]           = useState(false);
  const [evidenceStatus, setEvidenceStatus] = useState<string | null>(null);

  // ── Policy form ───────────────────────────────────────────────────────────
  const [polNode, setPolNode]     = useState("");
  const [polTier, setPolTier]     = useState<NodeTier>("standard");
  const [polResult, setPolResult] = useState<string | null>(null);
  const [polError, setPolError]   = useState<string | null>(null);

  // ── DNS form ──────────────────────────────────────────────────────────────
  const [dnsName, setDnsName]     = useState("");
  const [dnsType, setDnsType]     = useState("A");
  const [dnsValue, setDnsValue]   = useState("");
  const [dnsResult, setDnsResult] = useState<string | null>(null);
  const [dnsError, setDnsError]   = useState<string | null>(null);

  // ── Firewall form ─────────────────────────────────────────────────────────
  const [fwNode, setFwNode]       = useState("");
  const [fwProfile, setFwProfile] = useState("standard");
  const [fwResult, setFwResult]   = useState<string | null>(null);
  const [fwError, setFwError]     = useState<string | null>(null);

  // ── Anomaly form ──────────────────────────────────────────────────────────
  const [anomNode, setAnomNode]   = useState("");
  const [anomType, setAnomType]   = useState("traffic-spike");
  const [anomSev, setAnomSev]     = useState<"low"|"medium"|"high"|"critical">("medium");
  const [anomAutoIso, setAnomAutoIso] = useState(false);
  const [anomResult, setAnomResult]   = useState<string | null>(null);

  // ── Health form ───────────────────────────────────────────────────────────
  const [hlNode, setHlNode]       = useState("");
  const [hlLatency, setHlLatency] = useState("");
  const [hlLoss, setHlLoss]       = useState("");
  const [hlResult, setHlResult]   = useState<string | null>(null);

  const doFetch = useCallback(
    (url: string, opts?: RequestInit) => hubFetch(url, opts ?? {}, clerkUserId),
    [clerkUserId],
  );

  const loadAll = useCallback(async () => {
    const [p, d, a, h, au, fw] = await Promise.all([
      doFetch(`${API}api/hnc/policies`),
      doFetch(`${API}api/hnc/dns`),
      doFetch(`${API}api/hnc/anomalies?open=true`),
      doFetch(`${API}api/hnc/health`),
      doFetch(`${API}api/hnc/audit?limit=60`),
      doFetch(`${API}api/hnc/firewall/profiles`),
    ]);
    if (p.ok)  setPolicies((await p.json()).policies ?? []);
    if (d.ok)  setDns((await d.json()).records ?? []);
    if (a.ok)  setAnomalies((await a.json()).anomalies ?? []);
    if (h.ok)  setHealth((await h.json()).fleet ?? []);
    if (au.ok) setAudit((await au.json()).log ?? []);
    if (fw.ok) setFwProfiles((await fw.json()).profiles ?? []);
  }, [doFetch]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // ── Actions ───────────────────────────────────────────────────────────────

  async function setPolicy() {
    if (!polNode.trim()) { setPolError("Node ID required"); return; }
    setPolError(null); setPolResult(null); setBusy(true);
    const r = await doFetch(`${API}api/hnc/policy`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: polNode.trim(), tier: polTier }),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      setPolResult(`✓ Policy set · VLAN ${d["vlan"]} · ${d["subnetCidr"]} · CRTA ${(d["crta"] as string).slice(0, 8)}…`);
      await loadAll();
    } else setPolError((d["error"] as string) ?? "Failed");
    setBusy(false);
  }

  async function isolate(nodeId: string) {
    if (!confirm(`Isolate ${nodeId}? It will lose network access.`)) return;
    setBusy(true);
    await doFetch(`${API}api/hnc/isolate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId }),
    });
    await loadAll(); setBusy(false);
  }

  async function restore(nodeId: string) {
    setBusy(true);
    await doFetch(`${API}api/hnc/restore`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId }),
    });
    await loadAll(); setBusy(false);
  }

  async function addDns() {
    if (!dnsName.trim() || !dnsValue.trim()) { setDnsError("Name and value required"); return; }
    setDnsError(null); setDnsResult(null); setBusy(true);
    const r = await doFetch(`${API}api/hnc/dns`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: dnsName.trim(), recordType: dnsType, value: dnsValue.trim() }),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) { setDnsResult(`✓ ${dnsType} ${dnsName} → ${dnsValue}`); await loadAll(); }
    else setDnsError((d["error"] as string) ?? "Failed");
    setBusy(false);
  }

  async function pushFw() {
    if (!fwNode.trim()) { setFwError("Node ID required"); return; }
    setFwError(null); setFwResult(null); setBusy(true);
    const r = await doFetch(`${API}api/hnc/firewall/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: fwNode.trim(), profile: fwProfile }),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) setFwResult(`✓ ${fwProfile} pushed · ${(d["crta"] as string).slice(0, 8)}…`);
    else setFwError((d["error"] as string) ?? "Failed");
    setBusy(false);
  }

  async function reportAnomaly() {
    if (!anomNode.trim()) return;
    setBusy(true);
    const r = await doFetch(`${API}api/hnc/anomaly`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: anomNode.trim(), anomalyType: anomType, severity: anomSev, autoIsolate: anomAutoIso }),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) { setAnomResult(`✓ Anomaly recorded · CRTA ${(d["crta"] as string).slice(0, 8)}…`); await loadAll(); }
    setBusy(false);
  }

  async function resolveAnomaly(id: number) {
    setBusy(true);
    await doFetch(`${API}api/hnc/anomaly/${id}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    await loadAll(); setBusy(false);
  }

  async function reportHealth() {
    if (!hlNode.trim()) return;
    setBusy(true);
    const r = await doFetch(`${API}api/hnc/health`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId: hlNode.trim(),
        latencyMs: hlLatency ? Number(hlLatency) : undefined,
        packetLossPct: hlLoss ? Number(hlLoss) : undefined,
      }),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      setHlResult(`✓ ${d["status"]} · ${d["anomalyFlagged"] ? "⚠ anomaly flagged" : "no anomaly"}`);
      await loadAll();
    }
    setBusy(false);
  }

  async function doEvidence() {
    setBusy(true); setEvidenceStatus(null);
    const r = await doFetch(`${API}api/hnc/compliance-evidence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const d = await r.json() as Record<string, unknown>;
    if (r.ok) {
      const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `hnc-evidence-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setEvidenceStatus(`✓ Exported · PQ seal ${((d["pqSeal"] as string) ?? "").slice(0, 16)}…`);
    } else setEvidenceStatus(`✗ ${(d["error"] as string) ?? "Failed"}`);
    setBusy(false);
  }

  const INVENTIONS = [
    ["GP-#2140","HNCA","Hub Network Anchor"],
    ["GP-#2141","HNCB","Pi Isolation Controller"],
    ["GP-#2142","HNCC","Hub DNS Authority"],
    ["GP-#2143","HNCD","Network Policy Engine"],
    ["GP-#2144","HNCE","Firewall Rule Distributor"],
    ["GP-#2145","HNCF","Network Anomaly Detector"],
    ["GP-#2146","HNCG","Pi Network Health Monitor"],
    ["GP-#2147","HNCH","Network Audit Chain"],
    ["GP-#2148","HNCI","Network Evidence Package"],
    ["GP-#2149","HNCQ","PQ Network Seal"],
  ];

  const TIERS: NodeTier[] = ["standard","arcs-certifier","pq-sentinel","c2-edge"];
  const openAnomalies = anomalies.filter(a => !a.resolved_at).length;
  const criticalNodes = health.filter(h => h.status === "critical").length;
  const isolatedNodes = policies.filter(p => p.isolation_mode !== "normal").length;

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Hub Network Control"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Hub Network Control Summary", rows: [
            { label: "Network Policies", value: (policies ?? []).length },
            { label: "DNS Records", value: (dns ?? []).length },
            { label: "Anomalies", value: (anomalies ?? []).length },
            { label: "Firewall Profiles", value: (fwProfiles ?? []).length },
            { label: "Audit Entries", value: (audit ?? []).length },
            { label: "Evidence Status", value: evidenceStatus ?? "—" },
            { label: "Active Tab", value: tab },
          ]},
          { title: "Last Actions", rows: [
            { label: "Policy Result", value: polResult ?? "not run" },
            { label: "DNS Result", value: dnsResult ?? "not run" },
            { label: "FW Result", value: fwResult ?? "not run" },
            { label: "Anomaly Result", value: anomResult ?? "not run" },
          ]},
        ]}
      />

      {/* Mac strip */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161620] border border-[#2a2a3a] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse Hub — Network Control — MacBook Pro (Hub)
          <span className="ml-3 text-slate-600 text-[10px]">IEC 62443 · NERC CIP-005 · EO 14028 §3</span>
        </span>
        <span className="text-slate-400">FAM-HNC · GP-NP-125</span>
      </div>

      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-1">
          <div className="h-2 w-2 rounded-full bg-teal-400 animate-pulse" />
          <span className="text-xs font-mono text-teal-500 tracking-widest uppercase">
            FAM-HNC · GP-#2140–#2149 · GP-NP-125 (preparing)
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">Hub Network Control</h1>
        <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
          The Hub controls the network each Pi operates on. Per-Pi VLAN/subnet assignment,
          DNS authority, firewall rule distribution, traffic anomaly detection, and
          live health monitoring — all CRTA-anchored and compliance-exportable.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {["NIST SC-7","NIST SC-20/21","NIST AC-4","NIST SI-4","CMMC SC.L2-3.13.1/6","IEC 62443 SR5.1/5.2","NERC CIP-005","EO 14028 §3"].map(b => (
            <span key={b} className="px-2 py-0.5 rounded text-[10px] font-mono bg-teal-500/10 text-teal-400/80 border border-teal-500/20">{b}</span>
          ))}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Nodes with Policy", value: String(policies.length),  color: "text-white" },
          { label: "Isolated",          value: String(isolatedNodes),    color: isolatedNodes > 0 ? "text-amber-400" : "text-slate-500" },
          { label: "Open Anomalies",    value: String(openAnomalies),    color: openAnomalies > 0 ? "text-red-400" : "text-slate-500" },
          { label: "Critical Health",   value: String(criticalNodes),    color: criticalNodes > 0 ? "text-red-400" : "text-slate-500" },
        ].map(s => (
          <div key={s.label} className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-4">
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-slate-500 mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-3 mb-4">
        <button onClick={doEvidence} disabled={busy}
          className="px-4 py-2 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 text-xs font-mono hover:bg-teal-500/25 disabled:opacity-50 transition-colors">
          ↓ Export Compliance Evidence (HNCI)
        </button>
        <button onClick={loadAll} disabled={busy}
          className="px-4 py-2 rounded-lg bg-slate-700/40 border border-slate-600/30 text-slate-300 text-xs font-mono hover:bg-slate-700/60 disabled:opacity-50 transition-colors">
          ↺ Refresh
        </button>
      </div>
      {evidenceStatus && (
        <div className={`mb-4 px-4 py-2 rounded-lg text-xs font-mono border ${evidenceStatus.startsWith("✓") ? "bg-teal-500/10 border-teal-500/20 text-teal-400" : "bg-red-500/10 border-red-500/20 text-red-400"}`}>
          {evidenceStatus}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 mb-4 border-b border-[#2a2a3a]">
        {([
          ["policies",  "Policies"],
          ["dns",       "DNS"],
          ["firewall",  "Firewall"],
          ["anomalies", "Anomalies"],
          ["health",    "Health"],
          ["audit",     "Audit Log"],
        ] as [TabId, string][]).map(([t, label]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-xs font-mono rounded-t-lg transition-colors ${tab === t ? "bg-teal-500/15 text-teal-400 border-b-2 border-teal-500" : "text-slate-500 hover:text-slate-300"}`}>
            {label}
            {t === "anomalies" && openAnomalies > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-red-500/20 text-red-400 text-[9px]">{openAnomalies}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── Policies tab ── */}
      {tab === "policies" && (
        <div className="space-y-4">
          {/* Add form */}
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
              Set Network Policy · HNCD (GP-#2143)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Node ID</label>
                <input value={polNode} onChange={e => setPolNode(e.target.value)} placeholder="pi-node-001"
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-teal-500/50" />
              </div>
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Tier</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {TIERS.map(t => (
                    <button key={t} onClick={() => setPolTier(t)}
                      className={`px-2 py-1.5 rounded-lg text-[11px] font-mono border transition-colors ${polTier === t ? `${TIER_COLORS[t]} opacity-100` : "bg-[#0e0e18] border-[#2a2a3a] text-slate-600 hover:text-slate-400"}`}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {polError && <div className="mb-2 text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{polError}</div>}
            {polResult && <div className="mb-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{polResult}</div>}
            <button onClick={setPolicy} disabled={busy}
              className="px-4 py-2 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 text-xs font-mono hover:bg-teal-500/25 disabled:opacity-50 transition-colors">
              Set Policy → HNCD
            </button>
          </div>

          {/* Policy list */}
          {policies.length === 0 ? (
            <div className="text-center py-10 text-slate-600 text-sm font-mono">No policies yet — add one above.</div>
          ) : policies.map(p => (
            <div key={p.node_id} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="font-mono text-sm text-white">{p.node_id}</span>
                {badge(TIER_COLORS[p.tier], p.tier)}
                {badge(ISO_COLORS[p.isolation_mode], p.isolation_mode)}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono text-slate-500 mb-2">
                <span>VLAN <span className="text-slate-300">{p.vlan}</span></span>
                <span>Subnet <span className="text-slate-300">{p.subnet_cidr}</span></span>
                <span>FW <span className="text-slate-300">{p.firewall_profile}</span></span>
                <span>PPS limit <span className="text-slate-300">{p.anomaly_threshold_pps}</span></span>
              </div>
              <div className="flex gap-2 flex-wrap">
                {p.isolation_mode === "normal" ? (
                  <button onClick={() => isolate(p.node_id)} disabled={busy}
                    className="text-[11px] font-mono px-2 py-0.5 rounded border border-amber-500/20 text-amber-400/70 hover:text-amber-400 hover:border-amber-500/40 transition-colors disabled:opacity-50">
                    Isolate
                  </button>
                ) : (
                  <button onClick={() => restore(p.node_id)} disabled={busy}
                    className="text-[11px] font-mono px-2 py-0.5 rounded border border-emerald-500/20 text-emerald-400/70 hover:text-emerald-400 hover:border-emerald-500/40 transition-colors disabled:opacity-50">
                    Restore
                  </button>
                )}
                <span className="text-[9px] font-mono text-slate-400 self-center">
                  updated {relTime(p.updated_at)} · CRTA {p.crta_tag.slice(0, 8)}…
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── DNS tab ── */}
      {tab === "dns" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
              Hub DNS Authority · HNCC (GP-#2142)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Name</label>
                <input value={dnsName} onChange={e => setDnsName(e.target.value)} placeholder="pi-node-001.hub.local"
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-teal-500/50" />
              </div>
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Type</label>
                <select value={dnsType} onChange={e => setDnsType(e.target.value)}
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-teal-500/50">
                  {["A","AAAA","CNAME","TXT","PTR","SRV"].map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Value</label>
                <input value={dnsValue} onChange={e => setDnsValue(e.target.value)} placeholder="10.10.0.42"
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-teal-500/50" />
              </div>
            </div>
            {dnsError && <div className="mb-2 text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{dnsError}</div>}
            {dnsResult && <div className="mb-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{dnsResult}</div>}
            <button onClick={addDns} disabled={busy}
              className="px-4 py-2 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 text-xs font-mono hover:bg-teal-500/25 disabled:opacity-50 transition-colors">
              Add DNS Record → HNCC
            </button>
          </div>

          <div className="space-y-1.5">
            {dns.length === 0 ? (
              <div className="text-center py-10 text-slate-600 text-sm font-mono">No DNS records yet.</div>
            ) : dns.map((r, i) => (
              <div key={i} className="bg-[#161620] border border-[#2a2a3a] rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs font-mono">
                <span className="text-teal-400 font-semibold w-8 shrink-0">{r.record_type}</span>
                <span className="text-slate-300 flex-1 min-w-0">{r.name}</span>
                <span className="text-slate-400">→</span>
                <span className="text-slate-300 flex-1 min-w-0">{r.value}</span>
                <span className="text-slate-600 shrink-0">TTL {r.ttl_seconds}s</span>
                <span className="text-[9px] text-slate-400 shrink-0">{r.crta_tag.slice(0, 8)}…</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Firewall tab ── */}
      {tab === "firewall" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
              Push Firewall Rules to Pi · HNCE (GP-#2144)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Node ID</label>
                <input value={fwNode} onChange={e => setFwNode(e.target.value)} placeholder="pi-node-001"
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-teal-500/50" />
              </div>
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Profile</label>
                <select value={fwProfile} onChange={e => setFwProfile(e.target.value)}
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-teal-500/50">
                  {fwProfiles.map(p => <option key={p.id} value={p.id}>{p.id}</option>)}
                </select>
              </div>
            </div>
            {fwProfiles.find(p => p.id === fwProfile) && (
              <div className="mb-3 bg-[#0a0a0f] border border-[#2a2a3a] rounded-lg p-3">
                <div className="text-[10px] font-mono text-slate-600 mb-1">
                  {fwProfiles.find(p => p.id === fwProfile)?.description}
                </div>
                {fwProfiles.find(p => p.id === fwProfile)?.rules.map((r, i) => (
                  <div key={i} className="text-[10px] font-mono text-teal-400/70">→ {r}</div>
                ))}
              </div>
            )}
            {fwError && <div className="mb-2 text-xs font-mono text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{fwError}</div>}
            {fwResult && <div className="mb-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{fwResult}</div>}
            <button onClick={pushFw} disabled={busy}
              className="px-4 py-2 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 text-xs font-mono hover:bg-teal-500/25 disabled:opacity-50 transition-colors">
              Push Rules → HNCE (via FAM-FCC channel)
            </button>
          </div>
        </div>
      )}

      {/* ── Anomalies tab ── */}
      {tab === "anomalies" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
              Report Network Anomaly · HNCF (GP-#2145)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Node ID</label>
                <input value={anomNode} onChange={e => setAnomNode(e.target.value)} placeholder="pi-node-001"
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-teal-500/50" />
              </div>
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Type</label>
                <select value={anomType} onChange={e => setAnomType(e.target.value)}
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-teal-500/50">
                  {["traffic-spike","port-scan","dns-exfiltration","arp-spoof","lateral-movement","beaconing","data-exfil"].map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-mono text-slate-400 block mb-1">Severity</label>
                <select value={anomSev} onChange={e => setAnomSev(e.target.value as typeof anomSev)}
                  className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:border-teal-500/50">
                  {(["low","medium","high","critical"] as const).map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-mono text-slate-400 mb-3 cursor-pointer">
              <input type="checkbox" checked={anomAutoIso} onChange={e => setAnomAutoIso(e.target.checked)}
                className="accent-red-500" />
              Auto-isolate node immediately (HNCB)
            </label>
            {anomResult && <div className="mb-2 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-3 py-2">{anomResult}</div>}
            <button onClick={reportAnomaly} disabled={busy}
              className="px-4 py-2 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 text-xs font-mono hover:bg-teal-500/25 disabled:opacity-50 transition-colors">
              Report Anomaly → HNCF
            </button>
          </div>

          <div className="space-y-2">
            {anomalies.length === 0 ? (
              <div className="text-center py-10 text-slate-600 text-sm font-mono">No open anomalies.</div>
            ) : anomalies.map(a => (
              <div key={a.id} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3 flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-mono text-sm text-white">{a.node_id}</span>
                    {badge(SEV_COLORS[a.severity], a.severity)}
                    {a.auto_isolated && badge("border-amber-500/30 bg-amber-500/10 text-amber-400", "auto-isolated")}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">{a.anomaly_type} · {relTime(a.detected_at)}</div>
                </div>
                {!a.resolved_at && (
                  <button onClick={() => resolveAnomaly(a.id)} disabled={busy}
                    className="text-[11px] font-mono px-2 py-0.5 rounded border border-emerald-500/20 text-emerald-400/70 hover:text-emerald-400 hover:border-emerald-500/40 transition-colors disabled:opacity-50">
                    Resolve ✓
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Health tab ── */}
      {tab === "health" && (
        <div className="space-y-4">
          <div className="bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
            <div className="text-slate-500 text-xs font-mono uppercase tracking-widest mb-4">
              Submit Health Report · HNCG (GP-#2146)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
              {[
                ["Node ID",      hlNode,    setHlNode,    "pi-node-001"],
                ["Latency (ms)", hlLatency, setHlLatency, "12"],
                ["Packet Loss %",hlLoss,    setHlLoss,    "0.5"],
              ].map(([label, val, setter, ph]) => (
                <div key={label as string}>
                  <label className="text-xs font-mono text-slate-400 block mb-1">{label as string}</label>
                  <input value={val as string} onChange={e => (setter as (v: string) => void)(e.target.value)}
                    placeholder={ph as string}
                    className="w-full bg-[#0e0e18] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm font-mono text-slate-100 placeholder-slate-700 focus:outline-none focus:border-teal-500/50" />
                </div>
              ))}
            </div>
            {hlResult && <div className="mb-2 text-xs font-mono text-teal-400 bg-teal-500/10 border border-teal-500/20 rounded-lg px-3 py-2">{hlResult}</div>}
            <button onClick={reportHealth} disabled={busy}
              className="px-4 py-2 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 text-xs font-mono hover:bg-teal-500/25 disabled:opacity-50 transition-colors">
              Submit → HNCG
            </button>
          </div>

          <div className="space-y-2">
            {health.length === 0 ? (
              <div className="text-center py-10 text-slate-600 text-sm font-mono">No health reports yet.</div>
            ) : health.map(h => {
              const statusClr = h.status === "healthy" ? "text-emerald-400" : h.status === "degraded" ? "text-amber-400" : "text-red-400";
              return (
                <div key={h.node_id} className="bg-[#161620] border border-[#2a2a3a] rounded-xl px-4 py-3">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="font-mono text-sm text-white">{h.node_id}</span>
                    <span className={`text-xs font-mono font-semibold ${statusClr}`}>{h.status}</span>
                    <span className="text-[10px] text-slate-600 font-mono">{relTime(h.reported_at)}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[10px] font-mono">
                    {[
                      ["Latency",     h.latency_ms != null ? `${h.latency_ms}ms` : "—"],
                      ["Pkt Loss",    h.packet_loss_pct != null ? `${h.packet_loss_pct}%` : "—"],
                      ["Hops",        h.route_hops ?? "—"],
                      ["PPS in",      h.pps_in ?? "—"],
                      ["PPS out",     h.pps_out ?? "—"],
                    ].map(([k, v]) => (
                      <div key={k as string}>
                        <div className="text-slate-600">{k as string}</div>
                        <div className="text-slate-300 font-semibold">{String(v)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Audit Log tab ── */}
      {tab === "audit" && (
        <div className="space-y-1.5">
          {audit.length === 0 ? (
            <div className="text-center py-16 text-slate-600 text-sm font-mono">No audit events yet.</div>
          ) : audit.map((e, i) => (
            <div key={i} className="bg-[#161620] border border-[#2a2a3a] rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="text-slate-600 shrink-0">{new Date(e.ts).toLocaleTimeString()}</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] border border-teal-500/20 bg-teal-500/10 text-teal-400">{e.event}</span>
              {e.node_id && <span className="text-slate-400">{e.node_id}</span>}
              <span className="text-slate-600 text-[10px] shrink-0">by {e.actor}</span>
              <span className="flex-1" />
              <span className="text-[9px] text-slate-400 shrink-0">{e.crta_tag.slice(0, 8)}…</span>
            </div>
          ))}
        </div>
      )}

      {/* Inventions */}
      <div className="mt-8 border-t border-[#2a2a3a] pt-6">
        <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">
          FAM-HNC Inventions — GP-#2140–#2149 · GP-NP-125 (preparing)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {INVENTIONS.map(([gp, id, name]) => (
            <div key={id} className="bg-[#161620] border border-[#2a2a3a] rounded-lg p-2.5">
              <div className="text-[9px] font-mono text-slate-600">{gp}</div>
              <div className="text-xs font-mono text-teal-400 font-semibold">{id}</div>
              <div className="text-[10px] text-slate-500 leading-snug mt-0.5">{name}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Full chain */}
      <div className="mt-6 bg-[#161620] border border-[#2a2a3a] rounded-xl p-5">
        <div className="text-xs font-mono text-slate-600 uppercase tracking-widest mb-3">Hub → Pi Full Sovereignty Chain</div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-[11px] font-mono">
          {[
            { f: "FAM-PIA", l: "Identity",  d: "Hardware fingerprint + boot hash + challenge-response (PIAA/PIAB/PIAC)", c: "border-violet-500/20 bg-violet-500/5 text-violet-400" },
            { f: "FAM-HTA", l: "Auth",       d: "Hub issues scoped JWT · health score A–D · revocation + rotation", c: "border-blue-500/20 bg-blue-500/5 text-blue-400" },
            { f: "FAM-FCC", l: "Command",    d: "AES-256-GCM + HKDF session key · Hub-signed · replay-guard · forward secrecy", c: "border-cyan-500/20 bg-cyan-500/5 text-cyan-400" },
            { f: "FAM-HNC", l: "Network",    d: "VLAN/subnet policy · DNS authority · firewall distribution · anomaly detection", c: "border-teal-500/20 bg-teal-500/5 text-teal-400" },
          ].map(c => (
            <div key={c.f} className={`rounded-lg border p-3 ${c.c}`}>
              <div className="font-semibold mb-1">{c.f} — {c.l}</div>
              <div className="text-slate-500 leading-relaxed">{c.d}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
