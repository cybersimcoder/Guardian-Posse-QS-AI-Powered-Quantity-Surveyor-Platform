import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

function SevBadge({ s }: { s: string }) {
  const m: Record<string, string> = { critical: "bg-red-100 text-red-700", high: "bg-orange-100 text-orange-700", medium: "bg-yellow-100 text-yellow-700", low: "bg-green-100 text-green-700" };
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${m[s] ?? "bg-gray-100 text-gray-600"}`}>{s}</span>;
}

function fmt(bytes: number) {
  if (bytes > 1e9) return (bytes / 1e9).toFixed(1) + " GB";
  if (bytes > 1e6) return (bytes / 1e6).toFixed(1) + " MB";
  return (bytes / 1e3).toFixed(1) + " KB";
}

export default function NetworkSecurityMonitoring() {
  const [tab, setTab] = useState("dashboard");
  const [dashboard, setDashboard] = useState<any>(null);
  const [flows, setFlows] = useState<any[]>([]);
  const [sigs, setSigs] = useState<any[]>([]);
  const [dns, setDns] = useState<any[]>([]);
  const [paths, setPaths] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadTab = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "dashboard") {
        const r = await fetch(`${API}/nsm/ndr-dashboard`, { credentials: "include" });
        setDashboard(await r.json());
      } else if (t === "flows") {
        const r = await fetch(`${API}/nsm/flows`, { credentials: "include" });
        setFlows((await r.json()).flows ?? []);
      } else if (t === "signatures") {
        const r = await fetch(`${API}/nsm/signatures`, { credentials: "include" });
        setSigs((await r.json()).signatures ?? []);
      } else if (t === "dns") {
        const r = await fetch(`${API}/nsm/dns`, { credentials: "include" });
        setDns((await r.json()).domains ?? []);
      } else if (t === "paths") {
        const r = await fetch(`${API}/nsm/paths`, { credentials: "include" });
        setPaths((await r.json()).paths ?? []);
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { loadTab("dashboard"); }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Network Security Monitoring</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-NSM · GP-#2885–#2894 · GP-NP-195 · NetFlow · DNS Intel · TLS · Lateral paths</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {["dashboard","flows","signatures","dns","paths"].map(t => (
          <button key={t} onClick={() => loadTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize
              ${tab === t ? "bg-teal-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {t === "dashboard" ? "NDR Dashboard" : t === "flows" ? "Flow Analysis" : t === "signatures" ? "Signatures" : t === "dns" ? "DNS Intel" : "Lateral Paths"}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && tab === "dashboard" && dashboard && (
        <div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-6">
            {[
              ["Total Flows", dashboard.total_flows, "bg-gray-50"],
              ["Flagged Flows", dashboard.flagged_flows, "bg-red-50"],
              ["Signature Hits", dashboard.signature_hits, "bg-orange-50"],
              ["DNS Threats", dashboard.dns_threat_domains, "bg-yellow-50"],
              ["Lateral Paths", dashboard.lateral_paths, "bg-purple-50"],
              ["Total Bytes Out", fmt(dashboard.total_bytes_out ?? 0), "bg-blue-50"],
            ].map(([k, v, bg]) => (
              <div key={k as string} className={`rounded-xl ${bg} border border-gray-200 p-4 text-center`}>
                <div className="text-2xl font-bold text-gray-800">{v}</div>
                <div className="text-sm text-gray-500">{k}</div>
              </div>
            ))}
          </div>
          <div className="text-xs text-gray-400 font-mono">CRTA: {dashboard.crta_tag}</div>
        </div>
      )}

      {!loading && tab === "flows" && (
        <div className="overflow-auto rounded-xl border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
              <tr>{["Src IP","Dst IP","Proto","App","Bytes Out","Risk","Threat","Flag"].map(h => <th key={h} className="px-3 py-2 text-left">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {flows.map(f => (
                <tr key={f.id} className={`hover:bg-gray-50 ${f.flagged ? "bg-red-50" : ""}`}>
                  <td className="px-3 py-2 font-mono text-xs">{f.src_ip}</td>
                  <td className="px-3 py-2 font-mono text-xs">{f.dst_ip}:{f.dst_port}</td>
                  <td className="px-3 py-2 text-xs uppercase">{f.protocol}</td>
                  <td className="px-3 py-2 text-xs">{f.app_proto}</td>
                  <td className="px-3 py-2 text-xs">{fmt(Number(f.bytes_out))}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1">
                      <div className="w-12 h-1.5 bg-gray-200 rounded-full">
                        <div className={`h-1.5 rounded-full ${Number(f.risk_score) >= 80 ? "bg-red-500" : Number(f.risk_score) >= 50 ? "bg-yellow-400" : "bg-green-500"}`}
                          style={{ width: `${f.risk_score}%` }} />
                      </div>
                      <span className="text-xs font-medium">{f.risk_score}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs text-orange-700">{f.threat_label || "—"}</td>
                  <td className="px-3 py-2">{f.flagged ? <span className="text-red-600 font-bold">⚑</span> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && tab === "signatures" && (
        <div className="space-y-3">
          {sigs.map(s => (
            <div key={s.id} className={`rounded-xl border p-4 ${s.severity === "critical" ? "border-red-200 bg-red-50" : "border-gray-200"}`}>
              <div className="flex justify-between items-start mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-gray-400">{s.sig_id}</span>
                  <SevBadge s={s.severity} />
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded capitalize">{s.category}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold">{s.hit_count} hits</span>
                  {s.enabled ? <span className="text-green-600 text-xs font-bold">Active</span> : <span className="text-gray-400 text-xs">Disabled</span>}
                </div>
              </div>
              <div className="font-semibold text-gray-800 mb-1">{s.name}</div>
              <div className="text-xs text-gray-500">Protocol: {s.protocol} · MITRE: {s.mitre_tid ?? "—"}</div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "dns" && (
        <div className="space-y-3">
          {dns.map(d => (
            <div key={d.id} className={`rounded-xl border p-3 ${d.risk_score >= 80 ? "border-red-200 bg-red-50" : d.risk_score >= 50 ? "border-orange-200 bg-orange-50" : "border-gray-200"}`}>
              <div className="flex justify-between items-start">
                <div>
                  <span className="font-mono font-semibold text-sm">{d.domain}</span>
                  {d.blocked && <span className="ml-2 text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded font-bold">BLOCKED</span>}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-gray-500">{d.query_count} queries</span>
                  <span className={`font-bold ${d.risk_score >= 80 ? "text-red-600" : d.risk_score >= 50 ? "text-orange-600" : "text-green-600"}`}>Risk: {d.risk_score}</span>
                </div>
              </div>
              <div className="flex gap-3 mt-1 text-xs text-gray-500">
                <span>Resolves: {d.resolved_ip ?? "unknown"}</span>
                <span>Category: {d.category}</span>
                {d.threat_class && <span className="text-orange-600 font-medium">{d.threat_class}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "paths" && (
        <div className="space-y-3">
          {paths.map(p => (
            <div key={p.id} className={`rounded-xl border p-4 ${p.lateral_flag ? "border-red-200 bg-red-50" : "border-gray-200"}`}>
              <div className="flex items-center gap-3 mb-2">
                <span className="font-mono text-sm font-bold">{p.src_host}</span>
                <span className="text-gray-400">→</span>
                <span className="font-mono text-sm font-bold">{p.dst_host}</span>
                {p.lateral_flag && <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded font-bold">LATERAL</span>}
                {p.segment_cross && <span className="text-xs bg-orange-100 text-orange-700 px-2 py-0.5 rounded font-bold">SEGMENT CROSS</span>}
              </div>
              <div className="flex gap-4 text-xs text-gray-500">
                <span>Hops: {p.hop_count}</span>
                <span>Risk: <span className={`font-bold ${p.path_risk >= 70 ? "text-red-600" : p.path_risk >= 40 ? "text-yellow-600" : "text-green-600"}`}>{p.path_risk}</span></span>
                <span>Protocols: {(p.protocols as string[])?.join(", ")}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
