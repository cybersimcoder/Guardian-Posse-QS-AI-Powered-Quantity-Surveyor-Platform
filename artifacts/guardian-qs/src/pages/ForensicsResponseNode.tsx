import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

function PriBadge({ p }: { p: string }) {
  const m: Record<string, string> = { critical: "bg-red-100 text-red-700", high: "bg-orange-100 text-orange-700", medium: "bg-yellow-100 text-yellow-700", low: "bg-green-100 text-green-700" };
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${m[p] ?? "bg-gray-100 text-gray-600"}`}>{p}</span>;
}

function fmtSize(bytes: number) {
  if (!bytes) return "—";
  if (bytes > 1e12) return (bytes / 1e12).toFixed(1) + " TB";
  if (bytes > 1e9) return (bytes / 1e9).toFixed(1) + " GB";
  if (bytes > 1e6) return (bytes / 1e6).toFixed(1) + " MB";
  return (bytes / 1e3).toFixed(1) + " KB";
}

export default function ForensicsResponseNode() {
  const [tab, setTab] = useState("cases");
  const [cases, setCases] = useState<any[]>([]);
  const [selectedCase, setSelectedCase] = useState<any>(null);
  const [artifacts, setArtifacts] = useState<any[]>([]);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadTab = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "cases") {
        const r = await fetch(`${API}/frn/cases`, { credentials: "include" });
        setCases((await r.json()).cases ?? []);
      } else if (t === "artifacts") {
        const r = await fetch(`${API}/frn/artifacts`, { credentials: "include" });
        setArtifacts((await r.json()).artifacts ?? []);
      }
    } finally { setLoading(false); }
  };

  const openCase = async (cid: string) => {
    setLoading(true);
    try {
      const [caseData, tl] = await Promise.all([
        fetch(`${API}/frn/cases/${cid}`, { credentials: "include" }).then(r => r.json()),
        fetch(`${API}/frn/timeline/${cid}`, { credentials: "include" }).then(r => r.json()),
      ]);
      setSelectedCase(caseData);
      setTimeline(tl.timeline ?? []);
      setTab("case-detail");
    } finally { setLoading(false); }
  };

  useEffect(() => { loadTab("cases"); }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Forensics & Response Node</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-FRN · GP-#2895–#2904 · GP-NP-196 · Case management · Artifact custody · Timeline reconstruction</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {["cases","artifacts"].map(t => (
          <button key={t} onClick={() => loadTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize
              ${tab === t ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {t === "cases" ? "Cases" : "Evidence Artifacts"}
          </button>
        ))}
        {tab === "case-detail" && selectedCase && (
          <span className="px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 text-white">
            Case: {selectedCase.case?.case_id}
          </span>
        )}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && tab === "cases" && (
        <div className="space-y-4">
          {cases.map(c => (
            <div key={c.id} className={`rounded-xl border p-4 cursor-pointer hover:shadow-md transition-shadow
              ${c.status === "active" ? "border-indigo-200 bg-indigo-50" : "border-gray-200"}`}
              onClick={() => openCase(c.case_id)}>
              <div className="flex justify-between items-start mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-gray-400">{c.case_id}</span>
                  <PriBadge p={c.priority} />
                  <span className="text-xs capitalize bg-gray-100 text-gray-600 px-2 py-0.5 rounded">{c.incident_type.replace(/_/g," ")}</span>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded font-bold ${c.status === "active" ? "bg-indigo-100 text-indigo-700" : "bg-green-100 text-green-700"}`}>{c.status}</span>
              </div>
              <div className="font-semibold text-gray-800 mb-1">{c.title}</div>
              <div className="text-sm text-gray-600 mb-3">{c.description}</div>
              <div className="flex gap-4 text-xs text-gray-500">
                <span>Examiner: {c.examiner}</span>
                <span>Artifacts: {c.artifact_count}</span>
                <span>Opened: {new Date(c.opened_at).toLocaleDateString()}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "artifacts" && (
        <div className="overflow-auto rounded-xl border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
              <tr>{["Artifact ID","Case","Type","Name","Source","Size","Acquisition"].map(h => <th key={h} className="px-3 py-2 text-left">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {artifacts.map(a => (
                <tr key={a.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-mono text-xs">{a.artifact_id}</td>
                  <td className="px-3 py-2 font-mono text-xs text-gray-500">{a.case_id}</td>
                  <td className="px-3 py-2 text-xs capitalize">{a.artifact_type.replace(/_/g," ")}</td>
                  <td className="px-3 py-2 font-medium max-w-xs truncate">{a.name}</td>
                  <td className="px-3 py-2 font-mono text-xs">{a.source_host}</td>
                  <td className="px-3 py-2 text-xs">{fmtSize(Number(a.file_size))}</td>
                  <td className="px-3 py-2 text-xs capitalize">{a.acquisition}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && tab === "case-detail" && selectedCase && (
        <div className="space-y-6">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4">
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-gray-400">{selectedCase.case?.case_id}</span>
                <PriBadge p={selectedCase.case?.priority} />
              </div>
              <span className={`text-xs px-2 py-0.5 rounded font-bold ${selectedCase.case?.status === "active" ? "bg-indigo-100 text-indigo-700" : "bg-green-100 text-green-700"}`}>{selectedCase.case?.status}</span>
            </div>
            <div className="font-semibold text-lg text-gray-800">{selectedCase.case?.title}</div>
            <div className="text-sm text-gray-600 mt-1">{selectedCase.case?.description}</div>
          </div>

          <div>
            <h3 className="font-semibold text-gray-700 mb-3">Attack Timeline ({timeline.length} events)</h3>
            <div className="relative">
              <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200" />
              <div className="space-y-3">
                {timeline.map((e, idx) => (
                  <div key={e.id} className="relative pl-10">
                    <div className={`absolute left-2.5 w-3 h-3 rounded-full border-2 border-white
                      ${e.event_type === "impact" ? "bg-red-500" : e.event_type === "lateral_movement" ? "bg-orange-500" : e.event_type === "initial_access" ? "bg-yellow-500" : "bg-blue-500"}`} />
                    <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
                      <div className="flex justify-between items-start mb-1">
                        <span className="text-xs font-mono bg-gray-100 text-gray-600 px-2 py-0.5 rounded capitalize">{e.event_type.replace(/_/g," ")}</span>
                        <span className="text-xs text-gray-400">{new Date(e.event_time).toLocaleString()}</span>
                      </div>
                      <div className="text-sm font-medium text-gray-800">{e.description}</div>
                      <div className="flex gap-3 mt-1 text-xs text-gray-500">
                        {e.host && <span>Host: {e.host}</span>}
                        {e.user_actor && <span>Actor: {e.user_actor}</span>}
                        {e.mitre_tid && <span className="font-mono text-indigo-600">{e.mitre_tid}</span>}
                        <span>Source: {e.source}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {selectedCase.artifacts?.length > 0 && (
            <div>
              <h3 className="font-semibold text-gray-700 mb-3">Evidence Artifacts ({selectedCase.artifacts.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {selectedCase.artifacts.map((a: any) => (
                  <div key={a.id} className="rounded-lg border border-gray-200 p-3">
                    <div className="font-mono text-xs text-gray-400 mb-1">{a.artifact_id}</div>
                    <div className="font-medium text-sm">{a.name}</div>
                    <div className="flex gap-3 mt-1 text-xs text-gray-500">
                      <span className="capitalize">{a.artifact_type.replace(/_/g," ")}</span>
                      <span>{fmtSize(Number(a.file_size))}</span>
                      <span className="capitalize">{a.acquisition}</span>
                    </div>
                    {a.md5_hash && <div className="text-xs font-mono text-gray-300 mt-1 truncate">MD5: {a.md5_hash}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
          <button onClick={() => loadTab("cases")} className="text-sm text-indigo-600 hover:underline">← Back to Cases</button>
        </div>
      )}
    </div>
  );
}
