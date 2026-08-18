/**
 * FAM-DGV — Data Governance & Classification Dashboard
 * GP-#2615–#2624 · GP-NP-168
 *
 * Asset catalog, 5-tier auto-classifier, ownership registry,
 * 6-dimension quality scorecard, MDM, lineage mapper,
 * metadata manager, access audit, 15 policy library.
 */
import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import SiteMeta from "@/components/SiteMeta";

const BASE = getApiBase();

interface Asset { asset_id: string; name: string; asset_type: string; classification: string; quality_score: number | null; owner_id: string | null; created_at: string; }
interface Policy { id: string; name: string; category: string; requirement: string; }
interface Stats { total_assets: number; avg_quality_score: number; low_quality_assets: number; unowned_assets: number; unauthorized_access_7d: number; }
interface LineageEdge { lineage_id: string; source_asset: string; destination_asset: string; transformation_type: string; }
interface ClassifyResult { classification: string; rules_applied: number; }
interface QualityRow { score_id: string; asset_id: string; overall_score: number; completeness: number; accuracy: number; consistency: number; timeliness: number; uniqueness: number; validity: number; }

function fmt(iso: string | null) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }); }
  catch { return iso; }
}
const TIER_STYLE: Record<string, string> = {
  "Top Secret":   "text-red-400 border-red-500/40 bg-red-500/5",
  "Confidential": "text-orange-400 border-orange-500/30",
  "Restricted":   "text-amber-400 border-amber-500/25",
  "Internal":     "text-sky-400 border-sky-500/20",
  "Public":       "text-emerald-400 border-emerald-500/15",
};

export default function DataGovernance() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [lineage, setLineage] = useState<LineageEdge[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"assets"|"quality"|"lineage"|"policies"|"tools">("assets");

  // Asset form
  const [assetForm, setAssetForm] = useState({ name: "", description: "", asset_type: "dataset", system_of_record: "", classification: "" });
  const [assetResult, setAssetResult] = useState<string | null>(null);

  // Classifier
  const [classifyText, setClassifyText] = useState("");
  const [classifyResult, setClassifyResult] = useState<ClassifyResult | null>(null);

  // Quality form
  const [qForm, setQForm] = useState({ asset_id: "", completeness: 80, accuracy: 80, consistency: 80, timeliness: 80, uniqueness: 80, validity: 80 });
  const [qResult, setQResult] = useState<QualityRow | null>(null);

  // Lineage form
  const [linForm, setLinForm] = useState({ source_asset: "", destination_asset: "", transformation_type: "copy", transform: "" });
  const [linResult, setLinResult] = useState<string | null>(null);

  // Ownership form
  const [ownForm, setOwnForm] = useState({ asset_id: "", owner_name: "", owner_role: "data_owner", email: "" });
  const [ownResult, setOwnResult] = useState<string | null>(null);

  // Access form
  const [accForm, setAccForm] = useState({ asset_id: "", accessor: "", access_type: "read", is_authorized: true });
  const [accResult, setAccResult] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sd, ad, pd, ld] = await Promise.all([
        fetch(`${BASE}/dgv/stats`).then(r => r.json()),
        fetch(`${BASE}/dgv/assets?limit=25`).then(r => r.json()),
        fetch(`${BASE}/dgv/policies`).then(r => r.json()),
        fetch(`${BASE}/dgv/lineage`).then(r => r.json()),
      ]);
      setStats(sd as Stats);
      setAssets((ad.assets ?? []) as Asset[]);
      setPolicies((pd.policies ?? []) as Policy[]);
      setLineage((ld.lineage ?? []) as LineageEdge[]);
    } catch { /* non-fatal */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function addAsset() {
    if (!assetForm.name) return;
    const r = await fetch(`${BASE}/dgv/assets`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(assetForm),
    }).then(d => d.json()) as { asset_id?: string; classification?: string };
    setAssetResult(`Asset: ${r.asset_id} · Class: ${r.classification}`);
    await load();
  }

  async function classify() {
    if (!classifyText) return;
    const r = await fetch(`${BASE}/dgv/classify`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: classifyText }),
    }).then(d => d.json());
    setClassifyResult(r as ClassifyResult);
  }

  async function scoreQuality() {
    if (!qForm.asset_id) return;
    const r = await fetch(`${BASE}/dgv/quality`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(qForm),
    }).then(d => d.json());
    setQResult(r as QualityRow);
    await load();
  }

  async function addLineage() {
    if (!linForm.source_asset || !linForm.destination_asset) return;
    const r = await fetch(`${BASE}/dgv/lineage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(linForm),
    }).then(d => d.json()) as { lineage_id?: string };
    setLinResult(`Lineage: ${r.lineage_id}`);
    await load();
  }

  async function addOwner() {
    if (!ownForm.asset_id || !ownForm.owner_name) return;
    const r = await fetch(`${BASE}/dgv/ownership`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ownForm),
    }).then(d => d.json()) as { ownership_id?: string };
    setOwnResult(`Owner: ${r.ownership_id}`);
    await load();
  }

  async function logAccess() {
    if (!accForm.asset_id || !accForm.accessor) return;
    const r = await fetch(`${BASE}/dgv/access`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(accForm),
    }).then(d => d.json()) as { event_id?: string };
    setAccResult(`Event: ${r.event_id}`);
    await load();
  }

  const TABS = ["assets","quality","lineage","policies","tools"] as const;
  const TIERS = ["Top Secret","Confidential","Restricted","Internal","Public"] as const;
  const ASSET_TYPES = ["dataset","table","file","api","stream","model"] as const;
  const TRANSFORM_TYPES = ["copy","transform","aggregate","filter","join","enrich"] as const;
  const DIMENSIONS = ["completeness","accuracy","consistency","timeliness","uniqueness","validity"] as const;

  return (
    <>
      <SiteMeta title="Data Governance · GP" description="FAM-DGV — 5-tier classification, ownership registry, 6-dim quality scoring, MDM, lineage mapper, 15 governance policies." />
      <div className="min-h-screen bg-[#050810] text-white p-6 max-w-7xl mx-auto">
        <div className="mb-8">
          <p className="text-[10px] font-mono text-white/30 uppercase tracking-widest mb-1">FAM-DGV · GP-#2615–#2624 · GP-NP-168</p>
          <h1 className="text-2xl font-bold">Data Governance & Classification</h1>
          <p className="text-white/40 text-sm mt-1">5-tier sensitivity classification · Data ownership · 6-dim quality scoring · MDM golden record · Lineage mapper · 15 governance policies · DAMA DMBOK2 · GDPR Art.5/30 · ISO 8000</p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-white/30">
            <div className="w-6 h-6 border-2 border-white/20 border-t-indigo-400 rounded-full animate-spin mb-3" />
            <p className="text-sm">Loading data governance posture…</p>
          </div>
        ) : (
          <>
            {stats && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-8">
                {[
                  { label: "Data Assets",      value: stats.total_assets,              color: "text-white/40" },
                  { label: "Avg Quality",       value: stats.avg_quality_score > 0 ? `${stats.avg_quality_score}/100` : "—", color: stats.avg_quality_score >= 70 ? "text-emerald-400" : stats.avg_quality_score >= 50 ? "text-amber-400" : "text-red-400" },
                  { label: "Low Quality",       value: stats.low_quality_assets,       color: stats.low_quality_assets > 0 ? "text-amber-400" : "text-emerald-400" },
                  { label: "Unowned",           value: stats.unowned_assets,            color: stats.unowned_assets > 0 ? "text-orange-400" : "text-emerald-400" },
                  { label: "Unauth Access 7d",  value: stats.unauthorized_access_7d,   color: stats.unauthorized_access_7d > 0 ? "text-red-400" : "text-emerald-400" },
                ].map(s => (
                  <div key={s.label} className="border border-white/8 bg-white/2 rounded-xl p-2.5 text-center">
                    <div className={`text-xl font-bold font-mono mb-0.5 ${s.color}`}>{s.value}</div>
                    <div className="text-[9px] text-white/20 uppercase tracking-wider font-mono">{s.label}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-1 mb-5 border-b border-white/8 overflow-x-auto">
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)}
                  className={`px-4 py-2 text-xs font-mono capitalize whitespace-nowrap transition-colors border-b-2 -mb-px ${
                    tab === t ? "border-indigo-400 text-indigo-400" : "border-transparent text-white/40 hover:text-white/60"
                  }`}>{t}</button>
              ))}
            </div>

            {/* Assets */}
            {tab === "assets" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DGVA · Data Asset Catalog — {assets.length} assets</p>
                <div className="grid sm:grid-cols-2 gap-3 mb-5">
                  {assets.map(a => (
                    <div key={a.asset_id} className={`border rounded-xl p-3 ${a.classification === "Top Secret" ? "border-red-500/30" : a.classification === "Confidential" ? "border-orange-500/20" : "border-white/8"}`}>
                      <div className="flex items-start justify-between mb-1">
                        <div>
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className={`text-[9px] font-mono border px-1.5 py-0.5 rounded ${TIER_STYLE[a.classification] ?? "text-white/30 border-white/8"}`}>{a.classification}</span>
                            <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{a.asset_type}</span>
                          </div>
                          <p className="text-xs font-semibold text-white/60">{a.name}</p>
                          {!a.owner_id && <p className="text-[9px] text-orange-400/60 font-mono">⚠ No owner assigned</p>}
                        </div>
                        {a.quality_score !== null && (
                          <div className="text-right shrink-0">
                            <p className={`text-lg font-bold font-mono ${a.quality_score >= 70 ? "text-emerald-400" : a.quality_score >= 50 ? "text-amber-400" : "text-red-400"}`}>{a.quality_score}</p>
                            <p className="text-[9px] text-white/15 font-mono">quality</p>
                          </div>
                        )}
                      </div>
                      <p className="text-[9px] font-mono text-white/15">{a.asset_id} · {fmt(a.created_at)}</p>
                    </div>
                  ))}
                  {assets.length === 0 && (
                    <div className="col-span-full text-center py-10 text-white/25 text-sm border border-white/8 rounded-xl">No data assets yet.</div>
                  )}
                </div>
                <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">DGVA · Register Asset</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={assetForm.name} onChange={e => setAssetForm(p => ({ ...p, name: e.target.value }))}
                      placeholder="Asset name" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <select value={assetForm.asset_type} onChange={e => setAssetForm(p => ({ ...p, asset_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {ASSET_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <select value={assetForm.classification} onChange={e => setAssetForm(p => ({ ...p, classification: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      <option value="">Auto-classify</option>
                      {TIERS.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <input type="text" value={assetForm.system_of_record} onChange={e => setAssetForm(p => ({ ...p, system_of_record: e.target.value }))}
                      placeholder="System of record (optional)" className="col-span-2 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                  </div>
                  <div className="flex items-center gap-3">
                    <button onClick={addAsset} disabled={!assetForm.name}
                      className="py-2 px-5 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                      Register Asset (DGVA)
                    </button>
                    {assetResult && <p className="text-xs text-emerald-400 font-mono">{assetResult}</p>}
                  </div>
                </div>
              </div>
            )}

            {/* Quality */}
            {tab === "quality" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DGVD · Data Quality Scorecard (6 dimensions · ISO 8000)</p>
                <div className="grid sm:grid-cols-2 gap-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-3">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Score Data Asset</p>
                    <input type="text" value={qForm.asset_id} onChange={e => setQForm(p => ({ ...p, asset_id: e.target.value }))}
                      placeholder="Asset ID (DAST-…)" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <div className="grid grid-cols-2 gap-2">
                      {DIMENSIONS.map(dim => (
                        <div key={dim}>
                          <p className="text-[9px] font-mono text-white/20 mb-0.5 capitalize">{dim}</p>
                          <div className="flex items-center gap-2">
                            <input type="range" min={0} max={100} value={qForm[dim as keyof typeof qForm] as number}
                              onChange={e => setQForm(p => ({ ...p, [dim]: Number(e.target.value) }))}
                              className="flex-1 accent-indigo-400 h-1" />
                            <span className="text-[9px] font-mono text-indigo-400 w-8 text-right">{qForm[dim as keyof typeof qForm]}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <button onClick={scoreQuality} disabled={!qForm.asset_id}
                      className="w-full py-2 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                      Score Quality (DGVD)
                    </button>
                    {qResult && (
                      <div className={`border rounded-lg p-3 ${(qResult.overall_score ?? 0) >= 70 ? "border-emerald-500/25" : "border-amber-500/20"}`}>
                        <p className={`text-xl font-bold font-mono ${(qResult.overall_score ?? 0) >= 70 ? "text-emerald-400" : "text-amber-400"}`}>Overall: {qResult.overall_score}/100</p>
                      </div>
                    )}
                  </div>
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4">
                    <p className="text-[10px] font-mono text-white/20 mb-3 uppercase tracking-widest">DGVC · Assign Data Owner</p>
                    <div className="space-y-2">
                      <input type="text" value={ownForm.asset_id} onChange={e => setOwnForm(p => ({ ...p, asset_id: e.target.value }))}
                        placeholder="Asset ID" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                      <input type="text" value={ownForm.owner_name} onChange={e => setOwnForm(p => ({ ...p, owner_name: e.target.value }))}
                        placeholder="Owner name" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                      <select value={ownForm.owner_role} onChange={e => setOwnForm(p => ({ ...p, owner_role: e.target.value }))}
                        className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                        {["data_owner","data_steward","data_custodian"].map(r => <option key={r} value={r}>{r.replace("_"," ")}</option>)}
                      </select>
                      <button onClick={addOwner} disabled={!ownForm.asset_id || !ownForm.owner_name}
                        className="w-full py-1.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400/70 text-xs font-mono rounded-lg hover:bg-indigo-500/20 transition-all disabled:opacity-50">
                        Assign Owner (DGVC)
                      </button>
                      {ownResult && <p className="text-xs text-emerald-400 font-mono">{ownResult}</p>}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Lineage */}
            {tab === "lineage" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DGVF · Data Lineage Mapper — {lineage.length} mappings</p>
                <div className="grid sm:grid-cols-2 gap-5 mb-5">
                  <div className="border border-white/8 bg-white/2 rounded-xl p-4 space-y-2">
                    <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">Map Data Flow</p>
                    <input type="text" value={linForm.source_asset} onChange={e => setLinForm(p => ({ ...p, source_asset: e.target.value }))}
                      placeholder="Source asset" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <input type="text" value={linForm.destination_asset} onChange={e => setLinForm(p => ({ ...p, destination_asset: e.target.value }))}
                      placeholder="Destination asset" className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={linForm.transformation_type} onChange={e => setLinForm(p => ({ ...p, transformation_type: e.target.value }))}
                      className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {TRANSFORM_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <button onClick={addLineage} disabled={!linForm.source_asset || !linForm.destination_asset}
                      className="w-full py-1.5 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                      Map Lineage (DGVF)
                    </button>
                    {linResult && <p className="text-xs text-emerald-400 font-mono">{linResult}</p>}
                  </div>
                  <div className="space-y-2">
                    {lineage.map(l => (
                      <div key={l.lineage_id} className="border border-white/8 rounded-xl p-3">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono text-white/40 truncate">{l.source_asset}</span>
                          <span className="text-white/20 shrink-0">→</span>
                          <span className="text-[10px] font-mono text-white/40 truncate">{l.destination_asset}</span>
                        </div>
                        <p className="text-[9px] font-mono text-indigo-400/40 mt-0.5">{l.transformation_type}</p>
                      </div>
                    ))}
                    {lineage.length === 0 && <div className="text-center py-8 text-white/25 text-sm border border-white/8 rounded-xl">No lineage mappings yet.</div>}
                  </div>
                </div>
              </div>
            )}

            {/* Policies */}
            {tab === "policies" && (
              <div>
                <p className="text-sm text-white/40 mb-4">DGVI · Governance Policy Library — {policies.length} policies</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {policies.map(p => (
                    <div key={p.id} className="border border-white/8 rounded-xl p-4">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[9px] font-mono text-white/20 border border-white/8 px-1 py-0.5 rounded">{p.id}</span>
                        <span className="text-[9px] font-mono text-indigo-400/50 border border-indigo-500/15 px-1 py-0.5 rounded">{p.category.replace("_"," ")}</span>
                      </div>
                      <p className="text-xs font-semibold text-white/60 mb-0.5">{p.name}</p>
                      <p className="text-[9px] text-white/30">{p.requirement}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tools */}
            {tab === "tools" && (
              <div className="space-y-5">
                {/* Auto-classifier */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">DGVB · Sensitivity Classifier</p>
                  <p className="text-[10px] text-white/25">Paste dataset name or description — auto-classifies to 5-tier sensitivity (Public→Top Secret).</p>
                  <textarea value={classifyText} onChange={e => setClassifyText(e.target.value)} rows={3}
                    placeholder="e.g. 'Patient medical records with PHI and SSN data for HIPAA-covered entity…'"
                    className="w-full bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none resize-none" />
                  <button onClick={classify} disabled={!classifyText}
                    className="py-2 px-5 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 text-xs font-mono rounded-lg hover:bg-indigo-500/25 transition-all disabled:opacity-50">
                    Classify (DGVB) — ISO 27001:2022 A.5.9
                  </button>
                  {classifyResult && (
                    <div className={`border rounded-xl p-4 ${TIER_STYLE[classifyResult.classification] ?? "border-white/8"}`}>
                      <p className="text-[9px] font-mono text-white/20 mb-0.5">Classification Result</p>
                      <p className={`text-xl font-bold ${TIER_STYLE[classifyResult.classification]?.split(" ")[0] ?? "text-white"}`}>{classifyResult.classification}</p>
                    </div>
                  )}
                </div>

                {/* Access audit */}
                <div className="border border-white/8 bg-white/2 rounded-xl p-5 space-y-3">
                  <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest">DGVH · Data Access Audit</p>
                  <div className="grid sm:grid-cols-3 gap-2">
                    <input type="text" value={accForm.asset_id} onChange={e => setAccForm(p => ({ ...p, asset_id: e.target.value }))}
                      placeholder="Asset ID" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-indigo-400" />
                    <input type="text" value={accForm.accessor} onChange={e => setAccForm(p => ({ ...p, accessor: e.target.value }))}
                      placeholder="Accessor (user/service)" className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none" />
                    <select value={accForm.access_type} onChange={e => setAccForm(p => ({ ...p, access_type: e.target.value }))}
                      className="bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none">
                      {["read","write","export","delete","share"].map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={accForm.is_authorized} onChange={e => setAccForm(p => ({ ...p, is_authorized: e.target.checked }))} />
                    <span className="text-xs text-white/40">Access is authorized</span>
                  </label>
                  <button onClick={logAccess} disabled={!accForm.asset_id || !accForm.accessor}
                    className="py-2 px-5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400/70 text-xs font-mono rounded-lg hover:bg-indigo-500/20 transition-all disabled:opacity-50">
                    Log Access Event (DGVH) — NIST AU-2
                  </button>
                  {accResult && <p className="text-xs text-emerald-400 font-mono">{accResult}</p>}
                </div>
              </div>
            )}

            {/* Manifest */}
            <div className="mt-10 border border-white/8 bg-white/2 rounded-xl p-5">
              <p className="text-[10px] font-mono text-white/20 uppercase tracking-widest mb-3">FAM-DGV Invention Manifest · GP-NP-168</p>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {[
                  ["DGVA","GP-#2615","Data Asset Catalog — 5-tier sensitivity + auto-classification by keyword"],
                  ["DGVB","GP-#2616","Sensitivity Classification Engine — keyword-based auto-classify (Public→Top Secret)"],
                  ["DGVC","GP-#2617","Data Ownership Registry — owner/steward/custodian model per DAMA DMBOK2"],
                  ["DGVD","GP-#2618","Data Quality Scorecard — 6-dim quality (completeness/accuracy/consistency/timeliness/uniqueness/validity)"],
                  ["DGVE","GP-#2619","MDM Record Tracker — golden record + source merge log per domain"],
                  ["DGVF","GP-#2620","Data Lineage Mapper — source→transform→destination graph edges"],
                  ["DGVG","GP-#2621","Metadata Manager — business + technical + operational metadata per asset"],
                  ["DGVH","GP-#2622","Data Access Audit — access event log (authorized/unauthorized) NIST AU-2"],
                  ["DGVI","GP-#2623","Governance Policy Library — 15 seeded enterprise data governance policies"],
                  ["DGVJ","GP-#2624","Data Governance Evidence Bundle — CRTA-sealed full governance pack"],
                ].map(([id, gp, desc]) => (
                  <div key={`${id}-${gp}`} className="flex gap-2 text-xs">
                    <span className="font-mono text-indigo-400/60 w-10 shrink-0">{id}</span>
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
