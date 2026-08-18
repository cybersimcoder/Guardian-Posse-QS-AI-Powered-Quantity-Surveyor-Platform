import { useState, useEffect } from "react";
import { getApiBase } from "@/lib/api";

const API = getApiBase();

function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, string> = {
    critical: "bg-red-100 text-red-700",
    high: "bg-orange-100 text-orange-700",
    medium: "bg-yellow-100 text-yellow-700",
    low: "bg-green-100 text-green-700",
  };
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${map[severity] ?? "bg-gray-100 text-gray-600"}`}>{severity}</span>;
}

function AlertBadge({ status }: { status: string }) {
  return <span className={`px-2 py-0.5 rounded text-xs font-bold ${status === "alert" ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"}`}>{status}</span>;
}

export default function DataCenterEnvironmentSecurity() {
  const [tab, setTab] = useState("access");
  const [accessLog, setAccessLog] = useState<any[]>([]);
  const [racks, setRacks] = useState<any[]>([]);
  const [sensors, setSensors] = useState<any[]>([]);
  const [cameras, setCameras] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [capacity, setCapacity] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadTab = async (t: string) => {
    setTab(t); setLoading(true);
    try {
      if (t === "access") {
        const r = await fetch(`${API}/dce/access-log`, { credentials: "include" });
        setAccessLog((await r.json()).events ?? []);
      } else if (t === "assets") {
        const r = await fetch(`${API}/dce/rack-assets`, { credentials: "include" });
        setRacks((await r.json()).assets ?? []);
      } else if (t === "environment") {
        const [sens, cam] = await Promise.all([
          fetch(`${API}/dce/sensors`, { credentials: "include" }).then(r => r.json()),
          fetch(`${API}/dce/cameras`, { credentials: "include" }).then(r => r.json()),
        ]);
        setSensors(sens.sensors ?? []);
        setCameras(cam.cameras ?? []);
      } else if (t === "incidents") {
        const r = await fetch(`${API}/dce/incidents`, { credentials: "include" });
        setIncidents((await r.json()).incidents ?? []);
      } else if (t === "capacity") {
        const r = await fetch(`${API}/dce/capacity`, { credentials: "include" });
        setCapacity(await r.json());
      }
    } finally { setLoading(false); }
  };

  useEffect(() => { loadTab("access"); }, []);

  const tabs = ["access", "assets", "environment", "incidents", "capacity"];

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Data Center & Environment Security</h1>
      <p className="text-sm text-gray-500 mb-6">FAM-DCE · GP-#2845–#2854 · GP-NP-191 · Physical access · HVAC/UPS · CCTV · Capacity</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {tabs.map(t => (
          <button key={t} onClick={() => loadTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors
              ${tab === t ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
            {t === "access" ? "Physical Access" : t === "assets" ? "Rack Assets" : t === "environment" ? "Environment & CCTV" : t === "incidents" ? "Incidents" : "Capacity Planning"}
          </button>
        ))}
      </div>

      {loading && <div className="text-center py-12 text-gray-400">Loading…</div>}

      {/* Physical Access Log */}
      {!loading && tab === "access" && (
        <div>
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-center">
              <div className="text-2xl font-bold text-blue-700">{accessLog.length}</div>
              <div className="text-sm text-blue-500">Total Events</div>
            </div>
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-center">
              <div className="text-2xl font-bold text-red-700">{accessLog.filter(e => !e.granted).length}</div>
              <div className="text-sm text-red-500">Denied</div>
            </div>
            <div className="rounded-xl bg-orange-50 border border-orange-200 p-4 text-center">
              <div className="text-2xl font-bold text-orange-700">{accessLog.filter(e => e.tailgate_flag).length}</div>
              <div className="text-sm text-orange-500">Tailgate Flags</div>
            </div>
          </div>
          <div className="overflow-auto rounded-xl border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                <tr>
                  {["Badge","Person","Zone","Direction","Access","Tailgate","Time"].map(h => (
                    <th key={h} className="px-3 py-2 text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {accessLog.map(e => (
                  <tr key={e.id} className={`hover:bg-gray-50 ${e.tailgate_flag ? "bg-orange-50" : ""}`}>
                    <td className="px-3 py-2 font-mono text-xs">{e.badge_id}</td>
                    <td className="px-3 py-2 font-medium">{e.person_name}</td>
                    <td className="px-3 py-2">{e.zone}</td>
                    <td className="px-3 py-2 capitalize">{e.direction}</td>
                    <td className="px-3 py-2">
                      {e.granted ? <span className="text-green-600 font-bold">✓ Granted</span> : <span className="text-red-500 font-bold">✗ Denied</span>}
                    </td>
                    <td className="px-3 py-2">
                      {e.tailgate_flag ? <span className="text-orange-600 font-bold text-xs">⚠ TAILGATE</span> : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-400">{new Date(e.event_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Rack Assets */}
      {!loading && tab === "assets" && (
        <div className="overflow-auto rounded-xl border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
              <tr>
                {["Asset Tag","Type","Vendor","Model","Rack","U Start","U Count","Power (W)","Cage","Status"].map(h => (
                  <th key={h} className="px-3 py-2 text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {racks.map(r => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-mono text-xs font-medium">{r.asset_tag}</td>
                  <td className="px-3 py-2 capitalize text-gray-500 text-xs">{r.asset_type}</td>
                  <td className="px-3 py-2">{r.vendor}</td>
                  <td className="px-3 py-2 text-xs">{r.model}</td>
                  <td className="px-3 py-2 font-mono text-xs">{r.rack_id}</td>
                  <td className="px-3 py-2 text-center">{r.rack_unit_start}</td>
                  <td className="px-3 py-2 text-center">{r.rack_unit_count}U</td>
                  <td className="px-3 py-2">{r.power_draw_w ? `${r.power_draw_w}W` : "—"}</td>
                  <td className="px-3 py-2 text-gray-400">{r.cage_id ?? "—"}</td>
                  <td className="px-3 py-2"><span className={`text-xs px-2 py-0.5 rounded font-bold ${r.status==="active"?"bg-green-100 text-green-700":"bg-gray-100 text-gray-500"}`}>{r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Environment & CCTV */}
      {!loading && tab === "environment" && (
        <div className="space-y-6">
          <div>
            <h3 className="font-semibold text-gray-700 mb-3">Environmental Sensors</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {sensors.map(s => (
                <div key={s.id} className={`rounded-xl border p-3 ${s.alert_status === "alert" ? "border-red-300 bg-red-50" : "border-gray-200"}`}>
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-xs font-mono text-gray-400">{s.sensor_id}</span>
                    <AlertBadge status={s.alert_status} />
                  </div>
                  <div className="text-2xl font-bold text-gray-800">{Number(s.value).toFixed(1)}<span className="text-sm font-normal text-gray-400 ml-1">{s.unit}</span></div>
                  <div className="text-xs text-gray-500 mt-1 capitalize">{s.sensor_type.replace(/_/g," ")} · {s.zone}</div>
                  <div className="text-xs text-gray-400 mt-1">Range: {s.baseline_min}–{s.baseline_max}</div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="font-semibold text-gray-700 mb-3">CCTV Cameras</h3>
            <div className="overflow-auto rounded-xl border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                  <tr>
                    {["Camera","Zone","Location","Coverage","Status","Recording","Blind Spot"].map(h => (
                      <th key={h} className="px-3 py-2 text-left">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {cameras.map(c => (
                    <tr key={c.id} className={`hover:bg-gray-50 ${c.blind_spot ? "bg-yellow-50" : ""}`}>
                      <td className="px-3 py-2 font-mono text-xs">{c.camera_id}</td>
                      <td className="px-3 py-2">{c.zone}</td>
                      <td className="px-3 py-2 text-xs text-gray-500">{c.location}</td>
                      <td className="px-3 py-2">{c.coverage_deg}°</td>
                      <td className="px-3 py-2">
                        <span className={`text-xs px-2 py-0.5 rounded font-bold ${c.status==="online"?"bg-green-100 text-green-700":"bg-red-100 text-red-700"}`}>{c.status}</span>
                      </td>
                      <td className="px-3 py-2">{c.recording ? <span className="text-green-600 font-bold">✓</span> : <span className="text-red-500">✗</span>}</td>
                      <td className="px-3 py-2">{c.blind_spot ? <span className="text-orange-600 font-bold text-xs">⚠ BLIND SPOT</span> : <span className="text-gray-300">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Incidents */}
      {!loading && tab === "incidents" && (
        <div className="space-y-3">
          {incidents.map(inc => (
            <div key={inc.id} className={`rounded-xl border p-4 ${inc.status==="open"?"border-red-200 bg-red-50":inc.status==="remediated"?"border-yellow-200 bg-yellow-50":"border-gray-200"}`}>
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <SeverityBadge severity={inc.severity} />
                  <span className="text-xs text-gray-400 capitalize">{inc.incident_type.replace(/_/g," ")}</span>
                  <span className="text-xs text-gray-400">· {inc.zone}</span>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded font-bold ${inc.status==="open"?"bg-red-100 text-red-700":inc.status==="remediated"?"bg-yellow-100 text-yellow-700":"bg-green-100 text-green-700"}`}>{inc.status}</span>
              </div>
              <div className="font-semibold text-gray-800 mb-1">{inc.title}</div>
              <div className="text-sm text-gray-600">{inc.description}</div>
              {inc.resolution_note && <div className="text-xs text-gray-500 mt-2 border-t pt-2">Resolution: {inc.resolution_note}</div>}
              <div className="text-xs text-gray-400 mt-2">{new Date(inc.occurred_at).toLocaleString()}</div>
            </div>
          ))}
        </div>
      )}

      {/* Capacity Planning */}
      {!loading && tab === "capacity" && capacity && (
        <div className="space-y-6">
          <h3 className="font-semibold text-gray-700">Rack Capacity Summary</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {capacity.racks?.map((r: any) => (
              <div key={r.rack_id} className="rounded-xl border border-gray-200 p-4">
                <div className="font-mono font-semibold text-gray-800 mb-3">{r.rack_id}</div>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">U Space Used</span>
                    <span className="font-medium">{r.used_u}U / 42U</span>
                  </div>
                  <div className="w-full h-2 bg-gray-200 rounded-full">
                    <div className={`h-2 rounded-full ${Number(r.used_u)/42 > 0.8 ? "bg-red-500" : "bg-blue-500"}`}
                      style={{ width: `${Math.min(100, (Number(r.used_u)/42)*100)}%` }} />
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">Power Draw</span>
                    <span className="font-medium">{r.total_power_w}W / 4000W</span>
                  </div>
                  <div className="w-full h-2 bg-gray-200 rounded-full">
                    <div className={`h-2 rounded-full ${Number(r.total_power_w)/4000 > 0.8 ? "bg-orange-500" : "bg-green-500"}`}
                      style={{ width: `${Math.min(100, (Number(r.total_power_w)/4000)*100)}%` }} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-gray-500 mt-1">
                    <span>Free: {r.free_u}U</span>
                    <span>Headroom: {r.power_headroom_w}W</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {capacity.power_by_zone?.length > 0 && (
            <div>
              <h3 className="font-semibold text-gray-700 mb-3">Power Draw by Zone</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {capacity.power_by_zone.map((z: any) => (
                  <div key={z.zone} className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-center">
                    <div className="text-xl font-bold text-gray-800">{Number(z.total_watts).toFixed(0)}W</div>
                    <div className="text-xs text-gray-500 mt-1">{z.zone}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="text-xs text-gray-400 font-mono">CRTA: {capacity.crta_tag}</div>
        </div>
      )}
    </div>
  );
}
