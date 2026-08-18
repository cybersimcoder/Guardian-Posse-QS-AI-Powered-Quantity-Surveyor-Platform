import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

function StatusPill({ status }: { status: string }) {
  const map: Record<string, string> = {
    available: "bg-green-100 text-green-700",
    checked_out: "bg-yellow-100 text-yellow-700",
    approved: "bg-green-100 text-green-700",
    pending: "bg-gray-100 text-gray-600",
    denied: "bg-red-100 text-red-700",
    critical: "bg-red-100 text-red-700",
    high: "bg-orange-100 text-orange-700",
    medium: "bg-yellow-100 text-yellow-700",
    low: "bg-green-100 text-green-700",
    scheduled: "bg-blue-100 text-blue-700",
    completed: "bg-green-100 text-green-700",
  };
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${map[status] ?? "bg-gray-100 text-gray-600"}`}>{status}</span>;
}

export default function PrivilegedAccessManagement() {
  const [tab, setTab] = useState("vault");
  const [vault, setVault] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [jit, setJit] = useState<any[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [compliance, setCompliance] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadTab = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "vault") {
        const [v, s] = await Promise.all([
          fetch(`${API}/pam/vault`, { credentials: "include" }).then(r => r.json()),
          fetch(`${API}/pam/sessions`, { credentials: "include" }).then(r => r.json()),
        ]);
        setVault(v.accounts ?? []);
        setSessions(s.sessions ?? []);
      } else if (t === "jit") {
        const r = await fetch(`${API}/pam/jit`, { credentials: "include" });
        setJit((await r.json()).grants ?? []);
      } else if (t === "policies") {
        const r = await fetch(`${API}/pam/policies`, { credentials: "include" });
        setPolicies((await r.json()).policies ?? []);
      } else if (t === "accounts") {
        const r = await fetch(`${API}/pam/accounts`, { credentials: "include" });
        setAccounts((await r.json()).accounts ?? []);
      } else if (t === "compliance") {
        const r = await fetch(`${API}/pam/compliance`, { credentials: "include" });
        setCompliance(await r.json());
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { loadTab("vault"); }, []);

  const tabs = ["vault", "jit", "policies", "accounts", "compliance"];

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Privileged Access Management</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-PAM · GP-#2835–#2844 · GP-NP-190 · Vault · JIT · Recording · Rotation</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {tabs.map(t => (
          <button key={t} onClick={() => loadTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors
              ${tab === t ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {t === "vault" ? "Vault & Sessions" : t === "jit" ? "JIT Grants" : t === "accounts" ? "Discovered Accounts" : t === "compliance" ? "Compliance" : "Policies"}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {/* Vault & Sessions */}
      {!loading && tab === "vault" && (
        <div className="space-y-6">
          <div>
            <h3 className="font-semibold text-gray-700 mb-3">Vault Accounts</h3>
            <div className="overflow-auto rounded-xl border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                  <tr>
                    {["Account","Type","System","Status","Checked Out By","Rotation Due"].map(h => (
                      <th key={h} className="px-3 py-2 text-left">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {vault.map(v => (
                    <tr key={v.id} className="hover:bg-gray-50">
                      <td className="px-3 py-2 font-mono text-xs font-medium">{v.account_name}</td>
                      <td className="px-3 py-2 text-gray-500 text-xs">{v.account_type}</td>
                      <td className="px-3 py-2">{v.system}</td>
                      <td className="px-3 py-2"><StatusPill status={v.status} /></td>
                      <td className="px-3 py-2 text-gray-500">{v.checked_out_by ?? "—"}</td>
                      <td className="px-3 py-2 text-xs text-gray-400">
                        {v.rotation_due ? new Date(v.rotation_due).toLocaleDateString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          {sessions.length > 0 && (
            <div>
              <h3 className="font-semibold text-gray-700 mb-3">Recent Sessions</h3>
              <div className="overflow-auto rounded-xl border border-gray-200">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                    <tr>
                      {["Account","System","User","Session Type","Recording","Started"].map(h => (
                        <th key={h} className="px-3 py-2 text-left">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {sessions.map(s => (
                      <tr key={s.id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono text-xs">{s.account_name}</td>
                        <td className="px-3 py-2">{s.system}</td>
                        <td className="px-3 py-2">{s.user_id}</td>
                        <td className="px-3 py-2 capitalize">{s.session_type}</td>
                        <td className="px-3 py-2"><StatusPill status={s.recording_status} /></td>
                        <td className="px-3 py-2 text-xs text-gray-400">{new Date(s.started_at).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* JIT Grants */}
      {!loading && tab === "jit" && (
        <div>
          {jit.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center text-gray-400">
              No JIT grants yet. Submit a request to provision just-in-time privilege.
            </div>
          ) : (
            <div className="overflow-auto rounded-xl border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                  <tr>
                    {["User","System","Privilege","Justification","Status","Expires","Approved By"].map(h => (
                      <th key={h} className="px-3 py-2 text-left">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {jit.map(j => (
                    <tr key={j.id} className="hover:bg-gray-50">
                      <td className="px-3 py-2">{j.user_id}</td>
                      <td className="px-3 py-2">{j.system}</td>
                      <td className="px-3 py-2 font-mono text-xs">{j.privilege}</td>
                      <td className="px-3 py-2 text-gray-500 max-w-xs truncate">{j.justification}</td>
                      <td className="px-3 py-2"><StatusPill status={j.status} /></td>
                      <td className="px-3 py-2 text-xs text-gray-400">{j.expires_at ? new Date(j.expires_at).toLocaleString() : "—"}</td>
                      <td className="px-3 py-2 text-gray-500">{j.approved_by ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Policies */}
      {!loading && tab === "policies" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {policies.map(p => (
            <div key={p.id} className="rounded-xl border border-gray-200 p-4">
              <div className="flex justify-between items-start mb-2">
                <span className="font-mono text-xs text-gray-400">{p.policy_code}</span>
                <span className={`text-xs px-2 py-0.5 rounded font-bold ${p.enabled ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                  {p.enabled ? "Enabled" : "Disabled"}
                </span>
              </div>
              <div className="font-semibold text-gray-800 mb-1">{p.name}</div>
              <div className="text-xs text-gray-500 mb-2 capitalize">Rule type: {p.rule_type.replace(/_/g," ")}</div>
              <div className="text-xs bg-gray-50 rounded p-2 font-mono">Action: {p.action}</div>
            </div>
          ))}
        </div>
      )}

      {/* Discovered Accounts */}
      {!loading && tab === "accounts" && (
        <div>
          <div className="grid grid-cols-3 gap-4 mb-6">
            {["critical","high","medium"].map(r => (
              <div key={r} className={`rounded-xl p-4 border ${r==="critical"?"border-red-200 bg-red-50":r==="high"?"border-orange-200 bg-orange-50":"border-yellow-200 bg-yellow-50"}`}>
                <div className="text-2xl font-bold">{accounts.filter(a => a.risk_level === r).length}</div>
                <div className="text-sm text-gray-600 capitalize">{r} Risk</div>
              </div>
            ))}
          </div>
          <div className="overflow-auto rounded-xl border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                <tr>
                  {["Account","System","Type","Managed","Standing Priv","Risk"].map(h => (
                    <th key={h} className="px-3 py-2 text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {accounts.map(a => (
                  <tr key={a.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-mono text-xs font-medium">{a.account_name}</td>
                    <td className="px-3 py-2">{a.system}</td>
                    <td className="px-3 py-2 text-gray-500 text-xs">{a.account_type}</td>
                    <td className="px-3 py-2">{a.is_managed ? <span className="text-green-600 font-bold">✓</span> : <span className="text-red-500 font-bold">✗</span>}</td>
                    <td className="px-3 py-2">{a.standing_priv ? <span className="text-red-500 font-bold">YES</span> : <span className="text-green-600">No</span>}</td>
                    <td className="px-3 py-2"><StatusPill status={a.risk_level} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Compliance */}
      {!loading && tab === "compliance" && compliance && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.entries(compliance.metrics as Record<string, number>).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-gray-50 border border-gray-200 p-4 text-center">
                <div className="text-2xl font-bold text-gray-800">{v}</div>
                <div className="text-xs text-gray-500 mt-1 capitalize">{k.replace(/_/g," ")}</div>
              </div>
            ))}
          </div>
          <div className="space-y-3">
            {compliance.controls?.map((c: any) => (
              <div key={c.id} className="rounded-xl border border-gray-200 p-4 flex items-start justify-between">
                <div>
                  <div className="font-mono text-xs text-gray-400 mb-1">{c.id}</div>
                  <div className="font-semibold">{c.title}</div>
                  <div className="text-xs text-gray-400 mt-1">{c.evidence}</div>
                </div>
                <span className={`text-xs px-2 py-1 rounded font-bold ${c.status==="implemented"?"bg-green-100 text-green-700":"bg-yellow-100 text-yellow-700"}`}>{c.status}</span>
              </div>
            ))}
          </div>
          <div className="text-xs text-gray-400 font-mono">CRTA: {compliance.crta_tag}</div>
        </div>
      )}
    </div>
  );
}
