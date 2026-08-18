import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

export default function SupplyChainThirdPartyRisk() {
  const [tab, setTab] = useState("vendors");
  const [vendors, setVendors] = useState<any>(null);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [access, setAccess] = useState<any>(null);
  const [fourthParty, setFourthParty] = useState<any[]>([]);
  const [brief, setBrief] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "vendors") {
        const r = await fetch(`${API}/sct/vendors`, { credentials: "include" }).then(r => r.json());
        setVendors(r);
      } else if (t === "incidents") {
        const r = await fetch(`${API}/sct/incidents`, { credentials: "include" }).then(r => r.json());
        setIncidents(r.incidents ?? []);
      } else if (t === "access") {
        const r = await fetch(`${API}/sct/access`, { credentials: "include" }).then(r => r.json());
        setAccess(r);
      } else if (t === "fourth") {
        const r = await fetch(`${API}/sct/fourth-party`, { credentials: "include" }).then(r => r.json());
        setFourthParty(r.risks ?? []);
      } else if (t === "brief") {
        const r = await fetch(`${API}/sct/exec-brief`, { credentials: "include" }).then(r => r.json());
        setBrief(r.brief);
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { load("vendors"); }, []);

  const riskBg = (score: number) =>
    score < 30 ? "bg-green-50 border-green-200" :
    score < 60 ? "bg-yellow-50 border-yellow-200" :
    "bg-red-50 border-red-200";

  const sevColor = (s: string) =>
    s === "critical" ? "bg-red-100 text-red-800" :
    s === "high" ? "bg-orange-100 text-orange-800" :
    s === "medium" ? "bg-yellow-100 text-yellow-800" :
    "bg-green-100 text-green-800";

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Supply Chain & Third-Party Risk</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-SCT · GP-#2935–#2944 · GP-NP-200 · Vendor registry · Questionnaires · Scorecard · Fourth-party risk · Access monitor</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {[
          { key: "vendors", label: "Vendor Registry" },
          { key: "incidents", label: "Vendor Incidents" },
          { key: "access", label: "Access Monitor" },
          { key: "fourth", label: "Fourth-Party Risk" },
          { key: "brief", label: "Executive Brief" },
        ].map(({ key, label }) => (
          <button key={key} onClick={() => load(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
              ${tab === key ? "bg-violet-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {label}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && tab === "vendors" && vendors && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
              <div className="text-2xl font-bold text-gray-800">{vendors.total ?? 0}</div>
              <div className="text-sm text-gray-500 mt-1">Total Vendors</div>
            </div>
            <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-center">
              <div className="text-2xl font-bold text-orange-700">{vendors.avg_risk_score ?? 0}</div>
              <div className="text-sm text-orange-600 mt-1">Avg Risk Score</div>
            </div>
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-center">
              <div className="text-2xl font-bold text-gray-700">{(vendors.vendors ?? []).filter((v: any) => v.soc2_certified).length}</div>
              <div className="text-sm text-gray-500 mt-1">SOC 2 Certified</div>
            </div>
          </div>
          <div className="space-y-3">
            {(vendors.vendors ?? []).map((v: any) => (
              <div key={v.id} className={`rounded-xl border p-4 ${riskBg(v.risk_score)}`}>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-semibold text-gray-800">{v.name}</div>
                    <div className="text-xs text-gray-500 mt-0.5 capitalize">
                      Tier {v.tier} · {v.category.replace(/_/g, " ")} · {v.country}
                    </div>
                    <div className="flex gap-2 mt-1">
                      {v.soc2_certified && <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium">SOC2</span>}
                      {v.iso27001 && <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded text-xs font-medium">ISO27001</span>}
                      {v.fedramp && <span className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-xs font-medium">FedRAMP</span>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-bold text-gray-800">{v.risk_score}</div>
                    <div className="text-xs text-gray-500">Risk Score</div>
                    <div className="text-sm font-semibold text-gray-700 mt-1">{v.security_score} sec</div>
                    <div className={`mt-1 px-2 py-0.5 rounded-full text-xs font-bold capitalize ${sevColor(v.criticality)}`}>{v.criticality}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === "incidents" && (
        <div className="space-y-3">
          {incidents.length === 0 && <div className="text-gray-400 text-center py-12">No vendor incidents</div>}
          {incidents.map((i: any) => (
            <div key={i.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-gray-800">{i.title}</div>
                  <div className="text-xs text-gray-500 mt-0.5 capitalize">
                    Vendor: {i.vendor_id} · {i.category.replace(/_/g, " ")} · {new Date(i.detected_at).toLocaleDateString()}
                  </div>
                  {i.impact && <div className="text-xs text-gray-400 mt-1">{i.impact}</div>}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`px-2 py-1 rounded-full text-xs font-bold ${sevColor(i.severity)}`}>{i.severity}</span>
                  <span className={`px-2 py-0.5 rounded text-xs capitalize ${i.status === "resolved" || i.status === "closed" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>{i.status}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "access" && access && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
              <div className="text-2xl font-bold text-gray-800">{access.access_grants?.length ?? 0}</div>
              <div className="text-sm text-gray-500 mt-1">Total Access Grants</div>
            </div>
            <div className={`rounded-xl border p-4 text-center ${access.expired_count > 0 ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"}`}>
              <div className={`text-2xl font-bold ${access.expired_count > 0 ? "text-red-700" : "text-green-700"}`}>{access.expired_count}</div>
              <div className={`text-sm mt-1 ${access.expired_count > 0 ? "text-red-600" : "text-green-600"}`}>Expired (still active)</div>
            </div>
          </div>
          <div className="space-y-3">
            {(access.access_grants ?? []).map((a: any, i: number) => (
              <div key={i} className={`rounded-xl border p-4 ${a.status === "active" ? "border-gray-200 bg-white" : "border-gray-100 bg-gray-50"}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-gray-800">{a.system}</div>
                    <div className="text-xs text-gray-500">Vendor: {a.vendor_id} · Type: {a.access_type} · Granted by: {a.granted_by}</div>
                    {a.expires_at && <div className="text-xs text-gray-400 mt-0.5">Expires: {new Date(a.expires_at).toLocaleDateString()}</div>}
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs font-bold capitalize ${a.status === "active" ? "bg-green-100 text-green-800" : a.status === "expired" ? "bg-red-100 text-red-800" : "bg-gray-100 text-gray-700"}`}>{a.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === "fourth" && (
        <div className="space-y-3">
          {fourthParty.length === 0 && (
            <div className="text-gray-400 text-center py-12">No fourth-party risks identified</div>
          )}
          {fourthParty.map((r: any) => (
            <div key={r.id} className={`rounded-xl border p-4 ${r.risk_level === "high" || r.risk_level === "critical" ? "border-red-200 bg-red-50" : "border-yellow-200 bg-yellow-50"}`}>
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-gray-800">{r.subcontractor}</div>
                  <div className="text-xs text-gray-500 mt-0.5">Via vendor {r.vendor_id} · Service: {r.service}</div>
                  {r.mitigation && <div className="text-xs text-gray-400 mt-1">{r.mitigation}</div>}
                </div>
                <span className={`px-2 py-1 rounded-full text-xs font-bold capitalize ${sevColor(r.risk_level)}`}>{r.risk_level}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "brief" && brief && (
        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="font-semibold text-gray-700">Supply Chain Posture</div>
              <span className={`px-3 py-1 rounded-full text-sm font-bold ${brief.posture === "Controlled" ? "bg-green-100 text-green-800" : brief.posture === "Moderate" ? "bg-yellow-100 text-yellow-800" : "bg-red-100 text-red-800"}`}>{brief.posture}</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                ["Active Access Grants", brief.active_access_grants, "bg-blue-50"],
                ["High-Risk 4th Party", brief.high_risk_fourth_party, "bg-red-50"],
                ["Open Critical Incidents", (brief.open_incidents?.critical ?? 0), "bg-red-50"],
                ["Open High Incidents", (brief.open_incidents?.high ?? 0), "bg-orange-50"],
              ].map(([k, v, bg]) => (
                <div key={k as string} className={`rounded-xl ${bg} border border-gray-200 p-4 text-center`}>
                  <div className="text-2xl font-bold text-gray-800">{v}</div>
                  <div className="text-xs text-gray-600 mt-1">{k}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="font-semibold text-gray-700 mb-3">Recommendations</div>
            <ul className="space-y-2">
              {(brief.recommendations ?? []).map((r: string, i: number) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                  <span className="text-violet-500 mt-0.5">›</span>{r}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
