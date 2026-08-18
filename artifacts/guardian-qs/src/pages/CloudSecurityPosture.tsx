/**
 * FAM-CLD — Cloud Security Posture Dashboard
 * GP-#2675–#2684 · GP-NP-174
 *
 * Multi-cloud asset inventory, 25 CIS benchmark findings,
 * IAM overprivilege scanner, storage exposure detector,
 * 5-framework compliance mapper, CSPM score, drift monitor,
 * remediation workflow, multi-account posture dashboard.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Stats { total_assets: number; cspm_score: number; grade: string; open_findings: number; critical_findings: number; critical_iam: number; storage_exposures: number; misconfig_catalog: number; }
interface AssetRow { asset_id: string; cloud_provider: string; service: string; resource_name: string; resource_type: string; posture_score: number; open_findings: number; last_scanned: string; }
interface FindingRow { finding_id: string; asset_id: string; misconfig_name: string; cloud: string; category: string; severity: string; status: string; cis_ref: string; detected_at: string; }
interface MisconfigRow { id: string; name: string; cloud: string; category: string; severity: string; cis_ref: string; description: string; }
interface IamRow { iam_id: string; cloud_provider: string; principal: string; principal_type: string; finding_type: string; risk_level: string; detected_at: string; }
interface StorageRow { exposure_id: string; cloud_provider: string; resource_name: string; exposure_type: string; data_class: string; detected_at: string; }
interface TicketRow { ticket_id: string; finding_id: string; title: string; status: string; priority: string; assigned_to: string | null; due_date: string | null; }
interface FrameworkScore { total: number; failing: number; score: number; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); } catch { return iso; }
}
const SEV_STYLE: Record<string, string> = {
  Critical: "text-red-400 border-red-500/35", High: "text-orange-400 border-orange-500/30",
  Medium: "text-amber-400 border-amber-500/20", Low: "text-sky-400 border-sky-500/15",
};
const CLOUD_COLOR: Record<string, string> = {
  AWS: "text-orange-400", Azure: "text-sky-400", GCP: "text-emerald-400", OCI: "text-red-400",
};
const RISK_STYLE: Record<string, string> = {
  critical: "text-red-400 border-red-500/30", high: "text-orange-400 border-orange-500/25",
  medium: "text-amber-400 border-amber-500/20", low: "text-sky-400 border-sky-500/15",
};

function ScoreRing({ score, grade }: { score: number; grade: string }) {
  const color = score >= 90 ? "#34d399" : score >= 75 ? "#60a5fa" : score >= 60 ? "#fbbf24" : score >= 45 ? "#fb923c" : "#f87171";
  const r = 44, circ = 2 * Math.PI * r, dash = (score / 100) * circ;
  return (
    <div className="flex flex-col items-center justify-center">
      <svg width="120" height="120" className="-rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#ffffff10" strokeWidth="8" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`} style={{ transition: "stroke-dasharray 0.5s ease" }} />
      </svg>
      <div className="-mt-[80px] flex flex-col items-center">
        <span className="text-2xl font-bold font-mono" style={{ color }}>{score}</span>
        <span className="text-[10px] font-mono text-white/20">Grade {grade}</span>
      </div>
      <div className="mt-[46px]" />
    </div>
  );
}

const CLOUDS = ["AWS","Azure","GCP","OCI"] as const;
const SERVICES_BY_CLOUD: Record<string, string[]> = {
  AWS: ["ec2","s3","iam","rds","lambda","eks","cloudtrail","vpc","kms"],
  Azure: ["vm","storage","iam","sql","aks","monitor","keyvault","vnet"],
  GCP: ["compute","gcs","iam","sql","gke","logging","kms","vpc"],
  OCI: ["compute","object-storage","iam","database","oke"],
};

export default function CloudSecurityPosture() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [findings, setFindings] = useState<FindingRow[]>([]);
  const [catalog, setCatalog] = useState<MisconfigRow[]>([]);
  const [iam, setIam] = useState<IamRow[]>([]);
  const [storage, setStorage] = useState<StorageRow[]>([]);
  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [frameworks, setFrameworks] = useState<Record<string, FrameworkScore>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"assets"|"findings"|"catalog"|"iam"|"storage"|"remediation">("assets");

  // Asset form
  const [assetCloud, setAssetCloud] = useState<"AWS"|"Azure"|"GCP"|"OCI">("AWS");
  const [assetForm, setAssetForm] = useState({ account_id: "", region: "", service: "", resource_name: "", resource_type: "" });
  const [assetResult, setAssetResult] = useState<string | null>(null);

  // Finding form
  const [findForm, setFindForm] = useState({ asset_id: "", misconfig_id: "" });
  const [findResult, setFindResult] = useState<{ severity?: string; cis_ref?: string } | null>(null);

  // IAM form
  const [iamForm, setIamForm] = useState({ cloud_provider: "AWS", principal: "", principal_type: "user", finding_type: "wildcard_action", risk_level: "high" });
  const [iamResult, setIamResult] = useState<string | null>(null);

  // Storage form
  const [stgForm, setStgForm] = useState({ cloud_provider: "AWS", resource_name: "", exposure_type: "public_read", data_class: "confidential" });
  const [stgResult, setStgResult] = useState<string | null>(null);

  // Remediation form
  const [remForm, setRemForm] = useState({ finding_id: "", title: "", priority: "high", assigned_to: "" });
  const [remResult, setRemResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, ad, fd, cd, id, std, td, fw] = await Promise.all([
        fetch(`${BASE}/cld/stats`).then(r => r.json()),
        fetch(`${BASE}/cld/assets?limit=15`).then(r => r.json()),
        fetch(`${BASE}/cld/findings?limit=20`).then(r => r.json()),
        fetch(`${BASE}/cld/misconfiguration-catalog`).then(r => r.json()),
        fetch(`${BASE}/cld/iam`).then(r => r.json()),
        fetch(`${BASE}/cld/storage`).then(r => r.json()),
        fetch(`${BASE}/cld/remediation`).then(r => r.json()),
        fetch(`${BASE}/cld/compliance`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setAssets((ad.assets ?? []) as AssetRow[]);
      setFindings((fd.findings ?? []) as FindingRow[]);
      setCatalog((cd.findings ?? []) as MisconfigRow[]);
      setIam((id.iam_findings ?? []) as IamRow[]);
      setStorage((std.exposures ?? []) as StorageRow[]);
      setTickets((td.tickets ?? []) as TicketRow[]);
      setFrameworks((fw.frameworks ?? {}) as Record<string, FrameworkScore>);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addAsset() {
    if (!assetForm.resource_name || !assetForm.service) return;
    const r = await fetch(`${BASE}/cld/assets`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...assetForm, cloud_provider: assetCloud }),
    }).then(d => d.json()) as { asset_id?: string };
    setAssetResult(`Asset: ${r.asset_id}`);
    await load();
  }

  async function addFinding() {
    if (!findForm.asset_id || !findForm.misconfig_id) return;
    const r = await fetch(`${BASE}/cld/findings`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(findForm),
    }).then(d => d.json());
    setFindResult(r as { severity?: string; cis_ref?: string });
    await load();
  }

  async function addIam() {
    if (!iamForm.principal) return;
    const r = await fetch(`${BASE}/cld/iam`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(iamForm),
    }).then(d => d.json()) as { iam_id?: string };
    setIamResult(`IAM: ${r.iam_id}`);
    await load();
  }

  async function addStorage() {
    if (!stgForm.resource_name) return;
    const r = await fetch(`${BASE}/cld/storage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(stgForm),
    }).then(d => d.json()) as { exposure_id?: string };
    setStgResult(`Exposure: ${r.exposure_id}`);
    await load();
  }

  async function createTicket() {
    if (!remForm.finding_id || !remForm.title) return;
    const r = await fetch(`${BASE}/cld/remediation`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(remForm),
    }).then(d => d.json()) as { ticket_id?: string };
    setRemResult(`Ticket: ${r.ticket_id}`);
    await load();
  }

  const TABS = ["assets","findings","catalog","iam","storage","remediation"] as const;
  const IAM_TYPES = ["wildcard_action","wildcard_resource","unused_permission","cross_account","external_entity"] as const;
  const EXP_TYPES = ["public_read","public_write","authenticated_read","no_encryption","no_versioning"] as const;
  const PRIOS = ["low","medium","high","critical"] as const;
  const DATA_CLASSES = ["public","internal","confidential","restricted"] as const;
  const scoreColor = stats ? (stats.cspm_score >= 90 ? "text-emerald-400" : stats.cspm_score >= 75 ? "text-sky-400" : stats.cspm_score >= 60 ? "text-amber-400" : "text-red-400") : "text-white/20";

  return (
    <>
      <SiteMeta title="Cloud Security Posture · GP" description="FAM-CLD — CSPM: 25 CIS benchmark misconfigs, IAM overprivilege scanner, storage exposure, 5-framework compliance, CSPM score. CIS AWS/Azure/GCP, NIST SC-7, FedRAMP." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-CLD · GP-#2675–#2684 · GP-NP-174</p>
          <h1 className="text-2xl font-bold">Cloud Security Posture</h1>
          <p className="text-white/40 text-sm mt-1">25 CIS benchmark findings · Multi-cloud asset inventory · IAM overprivilege · Storage exposure · 5-framework mapper · CSPM score 0–100 · Drift monitor · Remediation workflow · CIS AWS/Azure/GCP · FedRAMP Rev 5 · DISA Cloud SRG IL4</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-sky-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading cloud posture…</p>
          </div>
        ) : (
          <>
            {/* CSPM score + stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
              <div className="border border-white/8 bg-white/2 rounded-xl p-4 flex flex-col items-center justify-center">
                {stats && <ScoreRing score={stats.cspm_score} grade={stats.grade} />}
                <p className="text-[9px] font-mono text-white/20 mt-1 uppercase tracking-widest">CSPM Score (CLDF)</p>
              </div>
              <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {stats && [
                  { label: "Total Assets",     value: stats.total_assets,       color: "text-white/40" },
                  { label: "Open Findings",    value: stats.open_findings,      color: stats.open_findings > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Critical Finds",   value: stats.critical_findings,  color: stats.critical_findings > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Critical IAM",     value: stats.critical_iam,       color: stats.critical_iam > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Storage Exposed",  value: stats.storage_exposures,  color: stats.storage_exposures > 0 ? "text-red-400" : "text-emerald-400" },
                  { label: "Misconfig Catalog",value: stats.misconfig_catalog,  color: "text-white/20" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-3 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono leading-tight">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Framework scores */}
            {Object.keys(frameworks).length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-6">
                {Object.entries(frameworks).map(([fw, data]) => (
                  <div key={fw} className={`border rounded-xl p-3 text-center ${data.score < 80 ? "border-red-500/20" : "border-white/8"}`}>
                    <div className={`text-lg font-bold font-mono mb-0.5 ${data.score >= 90 ? "text-emerald-400" : data.score >= 75 ? "text-sky-400" : data.score >= 60 ? "text-amber-400" : "text-red-400"}`}>{data.score}%</div>
                    <div className="text-[8px] text-white/20 font-mono leading-tight">{fw.split(" ")[0]} {fw.split(" ")[1]}</div>
                    {data.failing > 0 && <div className="text-[8px] text-red-400/50 mt-0.5">{data.failing} failing</div>}
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-sky-400 text-sky-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Assets */}
            {tab === "assets" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CLDA · Cloud Asset Inventory — {assets.length} assets</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Register Asset (CLDA)</p>
                  <div className="flex gap-2 mb-2">
                    {CLOUDS.map(c => (
                      <button key={c} onClick={() => setAssetCloud(c)}
                        className={`px-3 py-1.5 text-xs font-mono rounded-lg border transition-all ${assetCloud === c ? `${CLOUD_COLOR[c]} border-current bg-white/5` : "text-white/20 border-white/8 hover:text-white/40"}`}>
                        {c}
                      </button>
                    ))}
                  </div>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <select value={assetForm.service} onChange={e => setAssetForm(p => ({ ...p, service: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select service…</option>
                      {(SERVICES_BY_CLOUD[assetCloud] ?? []).map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <input type="text" value={assetForm.resource_name} onChange={e => setAssetForm(p => ({ ...p, resource_name: e.target.value }))}
                      placeholder="Resource name (my-prod-bucket…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <input type="text" value={assetForm.resource_type} onChange={e => setAssetForm(p => ({ ...p, resource_type: e.target.value }))}
                      placeholder="Type (S3Bucket, VM, IAMRole…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={assetForm.account_id} onChange={e => setAssetForm(p => ({ ...p, account_id: e.target.value }))}
                      placeholder="Account/Subscription ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={assetForm.region} onChange={e => setAssetForm(p => ({ ...p, region: e.target.value }))}
                      placeholder="Region (us-east-1, eastus…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={addAsset} disabled={!assetForm.resource_name || !assetForm.service}
                      className="py-2 px-5 bg-sky-500/15 border border-sky-500/30 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/25 transition-all disabled:opacity-50">
                      Register Asset (CLDA)
                    </button>
                    {assetResult && <p className="text-xs text-emerald-400 font-mono">{assetResult}</p>}
                  </div>
                </div>
                <div className="space-y-2">
                  {assets.map(a => (
                    <div key={a.asset_id} className={`border rounded-xl p-4 ${a.posture_score < 50 ? "border-red-500/20" : a.posture_score < 75 ? "border-amber-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono font-bold ${CLOUD_COLOR[a.cloud_provider] ?? "text-white/20"}`}>{a.cloud_provider}</span>
                        <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{a.service}</span>
                        {Number(a.open_findings) > 0 && <span className="text-[9px] font-mono text-red-400/60">{a.open_findings} findings</span>}
                        <span className={`text-[9px] font-mono ml-auto font-bold ${a.posture_score >= 90 ? "text-emerald-400" : a.posture_score >= 75 ? "text-sky-400" : a.posture_score >= 60 ? "text-amber-400" : "text-red-400"}`}>{a.posture_score}/100</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{a.resource_name}</p>
                      <p className="text-[9px] text-white/15 font-mono">{a.resource_type} · {a.asset_id}</p>
                    </div>
                  ))}
                  {assets.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No assets registered. Register your first cloud asset above.</div>}
                </div>
              </div>
            )}

            {/* Findings */}
            {tab === "findings" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CLDB · Misconfig Findings — {findings.length} open</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Detect Finding (CLDB)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={findForm.asset_id} onChange={e => setFindForm(p => ({ ...p, asset_id: e.target.value }))}
                      placeholder="Asset ID (ASSET-…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <select value={findForm.misconfig_id} onChange={e => setFindForm(p => ({ ...p, misconfig_id: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Select misconfig…</option>
                      {catalog.map(m => <option key={m.id} value={m.id}>{m.id} — [{m.cloud}] {m.name}</option>)}
                    </select>
                  </div>
                  <button onClick={addFinding} disabled={!findForm.asset_id || !findForm.misconfig_id}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/20 transition-all disabled:opacity-50">
                    Detect Finding (CLDB) — CIS Benchmarks v8
                  </button>
                  {findResult?.severity && (
                    <div className={`border rounded-lg p-2 flex items-center gap-3 ${SEV_STYLE[findResult.severity ?? ""] ?? "border-white/8"}`}>
                      <span className={`text-[9px] font-mono font-bold ${SEV_STYLE[findResult.severity]?.split(" ")[0] ?? ""}`}>{findResult.severity}</span>
                      <span className="text-[9px] font-mono text-white/20">{findResult.cis_ref}</span>
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  {findings.map(f => (
                    <div key={f.finding_id} className={`border rounded-xl p-4 ${f.severity === "Critical" ? "border-red-500/25" : f.severity === "High" ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[f.severity] ?? ""}`}>{f.severity}</span>
                        <span className={`text-[9px] font-mono font-bold ${CLOUD_COLOR[f.cloud] ?? "text-white/20"}`}>{f.cloud}</span>
                        <span className="text-[9px] font-mono text-white/20">{f.category}</span>
                        <span className="text-[9px] text-white/15 font-mono ml-auto">{f.cis_ref}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{f.misconfig_name}</p>
                      <p className="text-[9px] text-white/15 font-mono">{f.asset_id}</p>
                    </div>
                  ))}
                  {findings.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No open findings. Cloud posture is clean.</div>}
                </div>
              </div>
            )}

            {/* Catalog */}
            {tab === "catalog" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CLDB · Misconfig Catalog — {catalog.length} CIS benchmark checks</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {catalog.map(m => (
                    <div key={m.id} className={`border rounded-xl p-3 ${m.severity === "Critical" ? "border-red-500/20" : m.severity === "High" ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-white/15 border border-white/8 px-1 py-0.5 rounded">{m.id}</span>
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${SEV_STYLE[m.severity] ?? ""}`}>{m.severity}</span>
                        <span className={`text-[9px] font-mono font-bold ${CLOUD_COLOR[m.cloud] ?? "text-white/20"}`}>{m.cloud}</span>
                        <span className="text-[8px] text-white/15 ml-auto font-mono">{m.cis_ref}</span>
                      </div>
                      <p className="text-[10px] font-semibold text-white/50">{m.name}</p>
                      <p className="text-[8px] text-white/20 mt-0.5">{m.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* IAM */}
            {tab === "iam" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CLDC · IAM Overprivilege Scanner — {iam.length} findings</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Report IAM Finding (CLDC)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={iamForm.principal} onChange={e => setIamForm(p => ({ ...p, principal: e.target.value }))}
                      placeholder="Principal (arn:aws:iam::…, user@domain…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <select value={iamForm.finding_type} onChange={e => setIamForm(p => ({ ...p, finding_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {IAM_TYPES.map(t => <option key={t} value={t}>{t.replace("_"," ")}</option>)}
                    </select>
                    <select value={iamForm.risk_level} onChange={e => setIamForm(p => ({ ...p, risk_level: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["low","medium","high","critical"].map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <select value={iamForm.principal_type} onChange={e => setIamForm(p => ({ ...p, principal_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["user","role","service_account","group"].map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <button onClick={addIam} disabled={!iamForm.principal}
                    className="py-2 px-5 bg-sky-500/10 border border-sky-500/25 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/20 transition-all disabled:opacity-50">
                    Report IAM Finding (CLDC) — NIST AC-3/AC-6 Least Privilege
                  </button>
                  {iamResult && <p className="text-xs text-emerald-400 font-mono">{iamResult}</p>}
                </div>
                <div className="space-y-2">
                  {iam.map(i => (
                    <div key={i.iam_id} className={`border rounded-xl p-4 ${RISK_STYLE[i.risk_level]?.includes("red") ? "border-red-500/25" : RISK_STYLE[i.risk_level]?.includes("orange") ? "border-orange-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${RISK_STYLE[i.risk_level] ?? "border-white/8"}`}>{i.risk_level}</span>
                        <span className={`text-[9px] font-mono font-bold ${CLOUD_COLOR[i.cloud_provider] ?? "text-white/20"}`}>{i.cloud_provider}</span>
                        <span className="text-[9px] font-mono text-white/20">{i.finding_type.replace(/_/g," ")}</span>
                        <span className="text-[9px] text-white/10 ml-auto font-mono">{i.principal_type}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/50 font-mono">{i.principal}</p>
                    </div>
                  ))}
                  {iam.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No IAM overprivilege findings.</div>}
                </div>
              </div>
            )}

            {/* Storage */}
            {tab === "storage" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CLDD · Storage Exposure Detector — {storage.length} exposures</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Report Storage Exposure (CLDD)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={stgForm.resource_name} onChange={e => setStgForm(p => ({ ...p, resource_name: e.target.value }))}
                      placeholder="Bucket/Blob/GCS name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <select value={stgForm.exposure_type} onChange={e => setStgForm(p => ({ ...p, exposure_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {EXP_TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g," ")}</option>)}
                    </select>
                    <select value={stgForm.cloud_provider} onChange={e => setStgForm(p => ({ ...p, cloud_provider: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {CLOUDS.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select value={stgForm.data_class} onChange={e => setStgForm(p => ({ ...p, data_class: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {DATA_CLASSES.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <button onClick={addStorage} disabled={!stgForm.resource_name}
                    className="py-2 px-5 bg-red-500/10 border border-red-500/25 text-red-400 text-xs font-mono rounded-lg hover:bg-red-500/20 transition-all disabled:opacity-50">
                    Report Exposure (CLDD) — CIS AWS 2.1.5 / Azure 3.7 / GCP 5.1
                  </button>
                  {stgResult && <p className="text-xs text-emerald-400 font-mono">{stgResult}</p>}
                </div>
                <div className="space-y-2">
                  {storage.map(s => (
                    <div key={s.exposure_id} className={`border rounded-xl p-4 ${["public_read","public_write"].includes(s.exposure_type) ? "border-red-500/25" : "border-orange-500/15"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono font-bold ${CLOUD_COLOR[s.cloud_provider] ?? "text-white/20"}`}>{s.cloud_provider}</span>
                        <span className="text-[9px] font-mono text-red-400 border border-red-500/20 px-1.5 py-0.5 rounded">{s.exposure_type.replace(/_/g," ")}</span>
                        <span className="text-[9px] font-mono text-white/20">{s.data_class}</span>
                        <span className="text-[9px] text-white/10 ml-auto font-mono">{fmt(s.detected_at)}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60">{s.resource_name}</p>
                    </div>
                  ))}
                  {storage.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No storage exposures detected.</div>}
                </div>
              </div>
            )}

            {/* Remediation */}
            {tab === "remediation" && (
              <div>
                <p className="text-sm text-white/40 mb-4">CLDH · Remediation Workflow Tracker — {tickets.length} tickets</p>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3 mb-5">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Create Remediation Ticket (CLDH)</p>
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input type="text" value={remForm.finding_id} onChange={e => setRemForm(p => ({ ...p, finding_id: e.target.value }))}
                      placeholder="Finding ID (FND-…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-sky-400" />
                    <select value={remForm.priority} onChange={e => setRemForm(p => ({ ...p, priority: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {PRIOS.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                    <input type="text" value={remForm.title} onChange={e => setRemForm(p => ({ ...p, title: e.target.value }))}
                      placeholder="Remediation title" className="col-span-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <input type="text" value={remForm.assigned_to} onChange={e => setRemForm(p => ({ ...p, assigned_to: e.target.value }))}
                      placeholder="Assigned to (CloudSec Team…)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <button onClick={createTicket} disabled={!remForm.finding_id || !remForm.title}
                    className="py-2 px-5 bg-sky-500/10 border border-sky-500/25 text-sky-400 text-xs font-mono rounded-lg hover:bg-sky-500/20 transition-all disabled:opacity-50">
                    Create Ticket (CLDH)
                  </button>
                  {remResult && <p className="text-xs text-emerald-400 font-mono">{remResult}</p>}
                </div>
                <div className="space-y-2">
                  {tickets.map(t => (
                    <div key={t.ticket_id} className={`border rounded-xl p-4 ${t.status === "open" && t.priority === "critical" ? "border-red-500/25" : t.status === "open" ? "border-amber-500/15" : "border-white/8"}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono border border-white/8 text-white/20 px-1.5 py-0.5 rounded">{t.status}</span>
                        <span className={`text-[9px] font-mono ${t.priority === "critical" ? "text-red-400" : t.priority === "high" ? "text-orange-400" : t.priority === "medium" ? "text-amber-400" : "text-white/20"}`}>{t.priority}</span>
                        {t.assigned_to && <span className="text-[9px] text-white/15 font-mono">{t.assigned_to}</span>}
                        <span className="text-[9px] text-white/10 ml-auto font-mono">{t.finding_id}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/50">{t.title}</p>
                    </div>
                  ))}
                  {tickets.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No remediation tickets. Create your first above.</div>}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-CLD Invention Manifest · GP-NP-174</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["CLDA","GP-#2675","Cloud Asset Inventory — multi-cloud (AWS/Azure/GCP/OCI) resource registry"],
                  ["CLDB","GP-#2676","Misconfig Detector — 25 CIS benchmark findings (Identity/Network/Storage/Logging/Compute)"],
                  ["CLDC","GP-#2677","IAM Overprivilege Scanner — wildcard/unused/cross-account finding detector NIST AC-6"],
                  ["CLDD","GP-#2678","Storage Exposure Detector — public bucket/blob/GCS finder + data classification"],
                  ["CLDE","GP-#2679","Cloud Compliance Mapper — 5-framework overlay (FedRAMP/NIST/CMMC/CSA/DISA)"],
                  ["CLDF","GP-#2680","CSPM Composite Score — 0–100 posture score + A–F grade per fleet"],
                  ["CLDG","GP-#2681","Cloud Drift Monitor — baseline deviation tracker (config/permission/resource change)"],
                  ["CLDH","GP-#2682","Remediation Workflow Tracker — ticket→in-progress→verify→close + finding link"],
                  ["CLDI","GP-#2683","Multi-Account Posture Dashboard — cross-account aggregate by cloud + category"],
                  ["CLDJ","GP-#2684","Cloud Evidence Bundle — CRTA-sealed full CSPM compliance pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-sky-400/60 w-10 shrink-0">{id}</span>
                    <span className="text-white/20 font-mono w-16 shrink-0">{gp}</span>
                    <span className="text-white/40">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
