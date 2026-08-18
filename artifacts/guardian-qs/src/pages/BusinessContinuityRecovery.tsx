import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

export default function BusinessContinuityRecovery() {
  const [tab, setTab] = useState("bia");
  const [processes, setProcesses] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [exercises, setExercises] = useState<any[]>([]);
  const [backups, setBackups] = useState<any>(null);
  const [metrics, setMetrics] = useState<any>(null);
  const [brief, setBrief] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const load = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "bia") {
        const r = await fetch(`${API}/bcr/bia`, { credentials: "include" }).then(r => r.json());
        setProcesses(r.processes ?? []);
      } else if (t === "plans") {
        const r = await fetch(`${API}/bcr/plans`, { credentials: "include" }).then(r => r.json());
        setPlans(r.plans ?? []);
      } else if (t === "exercises") {
        const r = await fetch(`${API}/bcr/exercises`, { credentials: "include" }).then(r => r.json());
        setExercises(r.exercises ?? []);
      } else if (t === "backups") {
        const r = await fetch(`${API}/bcr/backup-verifications`, { credentials: "include" }).then(r => r.json());
        setBackups(r);
      } else if (t === "metrics") {
        const r = await fetch(`${API}/bcr/metrics`, { credentials: "include" }).then(r => r.json());
        setMetrics(r);
      } else if (t === "brief") {
        const r = await fetch(`${API}/bcr/exec-brief`, { credentials: "include" }).then(r => r.json());
        setBrief(r.brief);
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { load("bia"); }, []);

  const critColor = (c: string) =>
    c === "critical" ? "bg-red-100 text-red-800 border-red-200" :
    c === "high" ? "bg-orange-100 text-orange-800 border-orange-200" :
    c === "medium" ? "bg-yellow-100 text-yellow-800 border-yellow-200" :
    "bg-green-100 text-green-800 border-green-200";

  const statusBadge = (s: string) =>
    s === "approved" ? "bg-green-100 text-green-800" :
    s === "review" ? "bg-blue-100 text-blue-800" :
    s === "draft" ? "bg-gray-100 text-gray-700" :
    "bg-red-100 text-red-800";

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Business Continuity & Recovery</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-BCR · GP-#2925–#2934 · GP-NP-199 · BIA · RTO/RPO · BCP plans · Backup chain · Tabletop exercises</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {[
          { key: "bia", label: "BIA Processes" },
          { key: "plans", label: "BCP Plans" },
          { key: "exercises", label: "Exercises" },
          { key: "backups", label: "Backup Verification" },
          { key: "metrics", label: "Metrics" },
          { key: "brief", label: "Executive Brief" },
        ].map(({ key, label }) => (
          <button key={key} onClick={() => load(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors
              ${tab === key ? "bg-teal-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {label}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {!loading && tab === "bia" && (
        <div className="space-y-3">
          {processes.map((p: any) => (
            <div key={p.id} className={`rounded-xl border p-4 ${critColor(p.criticality)}`}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-gray-800">{p.name}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{p.department} · <span className={`font-bold capitalize ${critColor(p.criticality).split(" ")[1]}`}>{p.criticality}</span></div>
                </div>
                <div className="flex gap-6 text-center text-sm">
                  <div>
                    <div className="font-bold text-gray-800">{p.rto_hours}h</div>
                    <div className="text-xs text-gray-500">RTO</div>
                  </div>
                  <div>
                    <div className="font-bold text-gray-800">{p.rpo_hours}h</div>
                    <div className="text-xs text-gray-500">RPO</div>
                  </div>
                  {p.annual_revenue_impact > 0 && (
                    <div>
                      <div className="font-bold text-gray-800">${Number(p.annual_revenue_impact).toLocaleString()}</div>
                      <div className="text-xs text-gray-500">Annual Impact</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "plans" && (
        <div className="space-y-3">
          {plans.map((p: any) => (
            <div key={p.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-gray-800">{p.title}</div>
                  <div className="text-xs text-gray-500 mt-0.5">v{p.version} · Owner: {p.owner} · {p.scope}</div>
                  {p.last_tested && (
                    <div className="text-xs text-gray-400 mt-0.5">Last tested: {new Date(p.last_tested).toLocaleDateString()} — {p.test_result}</div>
                  )}
                </div>
                <span className={`px-2 py-1 rounded-full text-xs font-bold capitalize ${statusBadge(p.status)}`}>{p.status}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "exercises" && (
        <div className="space-y-3">
          {exercises.length === 0 && <div className="text-gray-400 text-center py-12">No exercises scheduled</div>}
          {exercises.map((e: any) => (
            <div key={e.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-semibold text-gray-800">{e.title}</div>
                  <div className="text-xs text-gray-500 mt-0.5 capitalize">{e.exercise_type} · {e.scenario}</div>
                  {e.scheduled_at && <div className="text-xs text-gray-400 mt-0.5">Scheduled: {new Date(e.scheduled_at).toLocaleDateString()}</div>}
                </div>
                <div className="text-right">
                  <span className={`px-2 py-1 rounded-full text-xs font-bold capitalize ${statusBadge(e.status)}`}>{e.status}</span>
                  {e.pass_rate != null && <div className="text-sm font-bold text-gray-700 mt-1">{e.pass_rate}% pass</div>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "backups" && backups && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4 text-center">
              <div className="text-2xl font-bold text-gray-800">{backups.verifications?.length ?? 0}</div>
              <div className="text-sm text-gray-500 mt-1">Total Verifications</div>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center">
              <div className="text-2xl font-bold text-red-700">{backups.summary?.failed ?? 0}</div>
              <div className="text-sm text-red-600 mt-1">Failed</div>
            </div>
          </div>
          <div className="space-y-3">
            {(backups.verifications ?? []).map((v: any, i: number) => (
              <div key={i} className={`rounded-xl border p-4 ${v.status === "verified" ? "border-green-200 bg-green-50" : "border-red-200 bg-red-50"}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-gray-800">{v.system_name}</div>
                    <div className="text-xs text-gray-500">{v.backup_type} · {v.size_gb} GB · {v.duration_min}min · {new Date(v.verified_at).toLocaleDateString()}</div>
                  </div>
                  <div className="text-right">
                    <span className={`px-2 py-1 rounded-full text-xs font-bold capitalize ${v.status === "verified" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>{v.status}</span>
                    {v.restore_tested && <div className="text-xs text-gray-500 mt-1">Restore tested: {v.restore_rto_min}min</div>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === "metrics" && metrics && (
        <div className="grid md:grid-cols-2 gap-6">
          {[
            { title: "BIA by Criticality", data: metrics.bia_by_criticality },
            { title: "Plan Status", data: metrics.plan_status },
            { title: "Exercise Status", data: metrics.exercise_status },
            { title: "Backup Status", data: metrics.backup_status },
          ].map(({ title, data }) => (
            <div key={title} className="rounded-xl border border-gray-200 bg-white p-5">
              <div className="font-semibold text-gray-700 mb-3">{title}</div>
              <div className="space-y-2">
                {Object.entries(data ?? {}).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between text-sm">
                    <span className="capitalize text-gray-600">{k}</span>
                    <span className="font-bold text-gray-800">{v as number}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && tab === "brief" && brief && (
        <div className="space-y-6">
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="font-semibold text-gray-700">BCR Posture</div>
              <span className={`px-3 py-1 rounded-full text-sm font-bold ${brief.overall_posture === "Maintained" ? "bg-green-100 text-green-800" : "bg-yellow-100 text-yellow-800"}`}>{brief.overall_posture}</span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                ["Critical Processes", brief.critical_processes, "bg-red-50"],
                ["Approved Plans", brief.approved_plans, "bg-green-50"],
                ["Plans in Review", brief.plans_under_review, "bg-blue-50"],
                ["Backup Failures (7d)", brief.backup_failures_7d, "bg-orange-50"],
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
                  <span className="text-teal-500 mt-0.5">›</span>{r}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
