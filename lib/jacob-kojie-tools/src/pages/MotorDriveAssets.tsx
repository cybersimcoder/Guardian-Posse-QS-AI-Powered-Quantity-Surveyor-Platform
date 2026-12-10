import { useState, useEffect } from "react";
import { bridgeMotors } from "@/lib/calcDataBridge";
import SiteMeta from "@/components/SiteMeta";
import {
  Settings, Zap, Thermometer, BarChart2, Clock,
  AlertTriangle, CheckCircle, ChevronRight, Wrench, TrendingUp,
  Plus, Trash2, X, ChevronDown, ChevronUp, Download, Calendar,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}motor-drive-assets`;
const LS_KEY  = "kojie_motor_assets";
const LS_PM   = "kojie_motor_pm";

const STATUSES = ["Running", "Standby", "Down", "Under Maintenance", "Decommissioned"];
const BRANDS   = ["ABB", "Allen-Bradley", "Baldor", "GE", "Leeson", "Marathon", "Siemens", "Toshiba", "WEG", "Other"];
const FRAMES   = ["143T","145T","182T","184T","213T","215T","254T","256T","284T","286T","324T","326T","364T","365T","404T","405T","444T","445T","447T","449T","Other"];

interface Motor {
  id: string;
  motorId: string;
  service: string;
  hp: string;
  rpm: string;
  fla: string;
  eff: string;
  frame: string;
  brand: string;
  voltage: string;
  vfd: boolean;
  nextPM: string;
  status: string;
  notes: string;
  createdAt: string;
}

interface PMLog {
  id: string;
  motorId: string;
  date: string;
  type: string;
  technician: string;
  vibration: string;
  insulationR: string;
  notes: string;
}

const EMPTY_MOTOR: Omit<Motor, "id" | "createdAt"> = {
  motorId: "", service: "", hp: "", rpm: "", fla: "", eff: "", frame: "365T",
  brand: "WEG", voltage: "460", vfd: false, nextPM: "", status: "Running", notes: "",
};

const EMPTY_PM: Omit<PMLog, "id"> = {
  motorId: "", date: new Date().toISOString().split("T")[0],
  type: "Routine Inspection", technician: "", vibration: "", insulationR: "", notes: "",
};

function loadMotors(): Motor[] { try { return JSON.parse(localStorage.getItem(LS_KEY) ?? "[]"); } catch { return []; } }
function loadPMs(): PMLog[] { try { return JSON.parse(localStorage.getItem(LS_PM) ?? "[]"); } catch { return []; } }
function saveMotors(d: Motor[]) { localStorage.setItem(LS_KEY, JSON.stringify(d)); }
function savePMs(d: PMLog[]) { localStorage.setItem(LS_PM, JSON.stringify(d)); }

function statusColor(s: string) {
  if (s === "Running")           return "bg-emerald-500/10 text-emerald-400";
  if (s === "Standby")           return "bg-blue-500/10 text-blue-400";
  if (s === "Down")              return "bg-red-500/10 text-red-400";
  if (s === "Under Maintenance") return "bg-yellow-500/10 text-yellow-400";
  return "bg-muted/30 text-muted-foreground";
}

function pmDueColor(date: string) {
  if (!date) return "text-muted-foreground";
  const diff = (new Date(date).getTime() - Date.now()) / 86400000;
  if (diff < 0)  return "text-red-400 font-bold";
  if (diff < 30) return "text-yellow-400";
  return "text-foreground/60";
}

function exportCSV(motors: Motor[]) {
  const headers = ["Motor ID","Service","HP","RPM","FLA (A)","Eff%","Frame","Brand","Voltage","VFD","Next PM","Status","Notes","Created"];
  const rows = motors.map(m => [
    m.motorId, m.service, m.hp, m.rpm, m.fla, m.eff, m.frame, m.brand,
    m.voltage, m.vfd ? "Yes" : "No", m.nextPM, m.status, m.notes, m.createdAt,
  ].map(v => `"${v}"`).join(","));
  const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "motor-assets.csv" });
  a.click();
}

export default function MotorDriveAssets() {
  const [motors, setMotors]   = useState<Motor[]>(loadMotors);
  const [pms, setPMs]         = useState<PMLog[]>(loadPMs);
  const [tab, setTab]         = useState<"assets" | "pm">("assets");
  const [showForm, setShowForm] = useState(false);
  const [showPMForm, setShowPMForm] = useState<string | null>(null);
  const [form, setForm]       = useState({ ...EMPTY_MOTOR });
  const [pmForm, setPMForm]   = useState({ ...EMPTY_PM });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  useEffect(() => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const in30 = new Date(today); in30.setDate(today.getDate() + 30);
    let running = 0, down = 0, standby = 0, vfdCount = 0, pmDueSoon = 0, pmOverdue = 0;
    for (const m of motors) {
      if (m.status === "Running")       running++;
      else if (m.status === "Down")     down++;
      else if (m.status === "Standby")  standby++;
      if (m.vfd) vfdCount++;
      if (m.nextPM) {
        const d = new Date(m.nextPM);
        if (d < today)        pmOverdue++;
        else if (d <= in30)   pmDueSoon++;
      }
    }
    bridgeMotors.save({ totalMotors: motors.length, running, down, standby, vfdCount, pmDueSoon, pmOverdue });
  }, [motors]);

  const fld = <K extends keyof typeof EMPTY_MOTOR>(k: K, v: typeof EMPTY_MOTOR[K]) => setForm(p => ({ ...p, [k]: v }));
  const fpd = <K extends keyof typeof EMPTY_PM>(k: K, v: typeof EMPTY_PM[K]) => setPMForm(p => ({ ...p, [k]: v }));

  const addMotor = () => {
    if (!form.motorId.trim()) return;
    const next: Motor = { ...form, id: crypto.randomUUID(), createdAt: new Date().toISOString().split("T")[0] };
    const updated = [next, ...motors];
    saveMotors(updated);
    setMotors(updated);
    setForm({ ...EMPTY_MOTOR });
    setShowForm(false);
  };

  const deleteMotor = (id: string) => {
    const updated = motors.filter(m => m.id !== id);
    saveMotors(updated);
    setMotors(updated);
    setDeleting(null);
    if (expanded === id) setExpanded(null);
  };

  const addPM = () => {
    if (!pmForm.motorId || !pmForm.date) return;
    const next: PMLog = { ...pmForm, id: crypto.randomUUID() };
    const updated = [next, ...pms];
    savePMs(updated);
    setPMs(updated);
    setPMForm({ ...EMPTY_PM });
    setShowPMForm(null);
  };

  const deletePM = (id: string) => {
    const updated = pms.filter(p => p.id !== id);
    savePMs(updated);
    setPMs(updated);
  };

  const running   = motors.filter(m => m.status === "Running").length;
  const pmOverdue = motors.filter(m => m.nextPM && new Date(m.nextPM) < new Date()).length;
  const vfdDriven = motors.filter(m => m.vfd).length;

  return (
    <>
      <SiteMeta
        title="Motor & Drive Assets — Motor Asset Register | Kojie Tools"
        description="Industrial motor and VFD asset register. Track nameplate data, efficiency, VFD parameters, maintenance intervals, and operating status for every motor in your plant."
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Motor & Drive Assets", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />

      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <Settings className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Motor & Drive Assets</h1>
              <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">INDUSTRIAL MAINTENANCE</span>
              <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">LIVE</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Motor and VFD asset register for industrial facilities. Track nameplate data, efficiency ratings, VFD assignments, next PM dates, and operating status.
            </p>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Total Motors",  value: motors.length || 0,  color: "" },
            { label: "Running",       value: running,              color: "text-emerald-400" },
            { label: "PM Overdue",    value: pmOverdue,            color: pmOverdue > 0 ? "text-red-400" : "text-emerald-400" },
            { label: "VFD-Driven",   value: vfdDriven,            color: "text-primary" },
          ].map(k => (
            <div key={k.label} className="bg-card border border-border rounded-xl p-4 text-center">
              <p className={`text-2xl font-mono font-bold ${k.color || "text-foreground"}`}>{k.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{k.label}</p>
            </div>
          ))}
        </div>

        {/* Tabs + toolbar */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex gap-1 bg-muted/30 rounded-xl p-1 w-fit">
            {[{ k: "assets", label: "Asset Register" }, { k: "pm", label: "PM Log" }].map(t => (
              <button key={t.k} onClick={() => setTab(t.k as any)}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${tab === t.k ? "bg-card border border-border text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {tab === "assets" && motors.length > 0 && (
              <button onClick={() => exportCSV(motors)}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-card border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors">
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            )}
            {tab === "assets" && (
              <button onClick={() => setShowForm(s => !s)}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-primary/10 border border-primary/25 text-primary text-xs font-bold hover:bg-primary/20 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Motor
              </button>
            )}
            {tab === "pm" && (
              <button onClick={() => { setShowPMForm("new"); setPMForm({ ...EMPTY_PM }); }}
                className="flex items-center gap-1.5 h-8 px-3 rounded-lg bg-primary/10 border border-primary/25 text-primary text-xs font-bold hover:bg-primary/20 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Log PM
              </button>
            )}
          </div>
        </div>

        {/* Add motor form */}
        {tab === "assets" && showForm && (
          <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider">Add Motor / Drive</h2>
              <button onClick={() => { setShowForm(false); setForm({ ...EMPTY_MOTOR }); }} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { k: "motorId"  as const, label: "Motor ID *",  placeholder: "M-101" },
                { k: "service"  as const, label: "Service",     placeholder: "Feed pump — main" },
                { k: "hp"       as const, label: "HP",          placeholder: "75" },
                { k: "rpm"      as const, label: "RPM",         placeholder: "1775" },
                { k: "fla"      as const, label: "FLA (A)",     placeholder: "92.0" },
                { k: "eff"      as const, label: "Eff%",        placeholder: "95.4" },
                { k: "voltage"  as const, label: "Voltage",     placeholder: "460" },
                { k: "nextPM"   as const, label: "Next PM Date", placeholder: "", type: "date" },
              ].map(({ k, label, placeholder, type }) => (
                <div key={k} className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                  <input type={type ?? "text"} value={form[k] as string} onChange={e => fld(k, e.target.value)} placeholder={placeholder}
                    className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm font-mono placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 transition-colors" />
                </div>
              ))}
              {[
                { k: "frame" as const, label: "Frame", opts: FRAMES },
                { k: "brand" as const, label: "Brand", opts: BRANDS },
                { k: "status" as const, label: "Status", opts: STATUSES },
              ].map(({ k, label, opts }) => (
                <div key={k} className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                  <select value={form[k] as string} onChange={e => fld(k, e.target.value)}
                    className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-primary/60 transition-colors">
                    {opts.map(o => <option key={o}>{o}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.vfd} onChange={e => fld("vfd", e.target.checked)}
                className="w-4 h-4 accent-primary rounded" />
              <span className="text-sm text-foreground">VFD / Variable Frequency Drive</span>
            </label>
            <div className="space-y-1">
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Notes</label>
              <textarea value={form.notes} onChange={e => fld("notes", e.target.value)} rows={2}
                placeholder="Installation notes, bearing type, grease interval…"
                className="w-full rounded-lg border border-border bg-background text-sm px-3 py-2 resize-none focus:outline-none focus:border-primary/60 transition-colors" />
            </div>
            <div className="flex gap-3">
              <button onClick={addMotor} disabled={!form.motorId.trim()}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-black text-sm font-bold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                <Plus className="w-4 h-4" /> Save Motor
              </button>
              <button onClick={() => { setShowForm(false); setForm({ ...EMPTY_MOTOR }); }}
                className="px-4 py-2 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
            </div>
          </div>
        )}

        {/* Asset table */}
        {tab === "assets" && (
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-primary" />
              <h2 className="font-bold text-sm">Asset Register</h2>
              <span className="text-[13px] font-mono text-muted-foreground/60 bg-muted/40 px-2 py-0.5 rounded">{motors.length} motors</span>
            </div>

            {motors.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Settings className="w-10 h-10 mx-auto mb-3 opacity-25" />
                <p className="font-mono text-sm mb-1">No motors in register yet</p>
                <p className="text-xs">Click <strong>Add Motor</strong> to document your first motor or drive.</p>
              </div>
            ) : (
              <div className="space-y-0">
                {motors.map(m => {
                  const isOpen = expanded === m.id;
                  const effVal = parseFloat(m.eff);
                  const effColor = isNaN(effVal) ? "" : effVal >= 95 ? "text-emerald-400" : effVal >= 93 ? "text-yellow-400" : "text-foreground/60";
                  return (
                    <div key={m.id} className="border-b border-border/50 last:border-0">
                      <button className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-muted/10 transition-colors text-left"
                        onClick={() => setExpanded(isOpen ? null : m.id)}>
                        <div className="flex items-center gap-3 min-w-0">
                          <Settings className="w-4 h-4 text-primary shrink-0" />
                          <span className="font-mono font-bold text-sm text-foreground">{m.motorId}</span>
                          <span className="text-xs text-muted-foreground truncate hidden sm:block">{m.service}</span>
                          {m.vfd && <span className="text-[13px] font-mono px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">VFD</span>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`px-2 py-0.5 rounded-full text-[13px] font-bold ${statusColor(m.status)}`}>{m.status}</span>
                          {m.nextPM && <span className={`text-[13px] font-mono ${pmDueColor(m.nextPM)}`}>{m.nextPM}</span>}
                          {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                        </div>
                      </button>

                      {isOpen && (
                        <div className="border-t border-border px-5 py-4 space-y-4">
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-3 text-sm">
                            {[
                              ["HP",       m.hp],
                              ["RPM",      m.rpm],
                              ["FLA (A)",  m.fla],
                              ["Eff%",     m.eff],
                              ["Frame",    m.frame],
                              ["Brand",    m.brand],
                              ["Voltage",  m.voltage ? `${m.voltage}V` : "—"],
                              ["VFD",      m.vfd ? "Yes" : "No"],
                              ["Next PM",  m.nextPM || "—"],
                              ["Created",  m.createdAt],
                            ].map(([label, value]) => (
                              <div key={label}>
                                <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
                                <p className={`font-medium mt-0.5 ${label === "Eff%" ? effColor : "text-foreground"}`}>{value || "—"}</p>
                              </div>
                            ))}
                          </div>
                          {m.notes && <p className="text-sm text-muted-foreground border-t border-border/40 pt-3">{m.notes}</p>}
                          <div className="flex items-center justify-between pt-1 border-t border-border/40">
                            <button onClick={() => { setTab("pm"); setShowPMForm("new"); setPMForm({ ...EMPTY_PM, motorId: m.motorId }); }}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-primary hover:border-primary/40 transition-colors">
                              <Calendar className="w-3.5 h-3.5" /> Log PM
                            </button>
                            {deleting === m.id ? (
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">Delete {m.motorId}?</span>
                                <button onClick={() => deleteMotor(m.id)} className="text-xs text-red-400 hover:text-red-300 font-bold">Yes, delete</button>
                                <button onClick={() => setDeleting(null)} className="text-xs text-muted-foreground">Cancel</button>
                              </div>
                            ) : (
                              <button onClick={() => setDeleting(m.id)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/20 text-xs text-red-400 hover:bg-red-500/10 transition-colors">
                                <Trash2 className="w-3.5 h-3.5" /> Delete
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* PM Log tab */}
        {tab === "pm" && (
          <div className="space-y-4">
            {showPMForm === "new" && (
              <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider">Log PM Activity</h2>
                  <button onClick={() => setShowPMForm(null)} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Motor ID *</label>
                    <select value={pmForm.motorId} onChange={e => fpd("motorId", e.target.value)}
                      className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-primary/60 transition-colors">
                      <option value="">— Select motor —</option>
                      {motors.map(m => <option key={m.id} value={m.motorId}>{m.motorId} — {m.service}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Date</label>
                    <input type="date" value={pmForm.date} onChange={e => fpd("date", e.target.value)}
                      className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-primary/60 transition-colors" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">PM Type</label>
                    <select value={pmForm.type} onChange={e => fpd("type", e.target.value)}
                      className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-primary/60 transition-colors">
                      {["Routine Inspection","Greasing","Bearing Replacement","Insulation Test","Vibration Check","VFD Parameter Backup","Overhaul"].map(t => <option key={t}>{t}</option>)}
                    </select>
                  </div>
                  {[
                    { k: "technician"  as const, label: "Technician",         placeholder: "Name" },
                    { k: "vibration"   as const, label: "Vibration (mm/s)",   placeholder: "1.2" },
                    { k: "insulationR" as const, label: "Insulation R (MΩ)",  placeholder: "500" },
                  ].map(({ k, label, placeholder }) => (
                    <div key={k} className="space-y-1">
                      <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                      <input value={pmForm[k]} onChange={e => fpd(k, e.target.value)} placeholder={placeholder}
                        className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm font-mono placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 transition-colors" />
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Notes / Findings</label>
                  <textarea value={pmForm.notes} onChange={e => fpd("notes", e.target.value)} rows={2}
                    placeholder="Findings, parts replaced, corrective actions taken…"
                    className="w-full rounded-lg border border-border bg-background text-sm px-3 py-2 resize-none focus:outline-none focus:border-primary/60 transition-colors" />
                </div>
                <div className="flex gap-3">
                  <button onClick={addPM} disabled={!pmForm.motorId || !pmForm.date}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-black text-sm font-bold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                    <Plus className="w-4 h-4" /> Save PM Log
                  </button>
                  <button onClick={() => setShowPMForm(null)}
                    className="px-4 py-2 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
                </div>
              </div>
            )}

            <div className="bg-card border border-border rounded-2xl overflow-hidden">
              <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary" />
                <h2 className="font-bold text-sm">PM Activity Log</h2>
                <span className="text-[13px] font-mono text-muted-foreground/60 bg-muted/40 px-2 py-0.5 rounded">{pms.length} records</span>
              </div>

              {pms.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Calendar className="w-10 h-10 mx-auto mb-3 opacity-25" />
                  <p className="font-mono text-sm">No PM entries yet — log your first maintenance activity.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs font-mono">
                    <thead>
                      <tr className="border-b border-border bg-muted/20">
                        {["Motor","Date","Type","Technician","Vibration","Insulation R","Notes",""].map(h => (
                          <th key={h} className="text-left px-4 py-3 text-muted-foreground font-bold uppercase tracking-wider text-[13px] whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pms.map(pm => (
                        <tr key={pm.id} className="border-b border-border/50 hover:bg-muted/10 transition-colors">
                          <td className="px-4 py-3 font-bold text-primary">{pm.motorId}</td>
                          <td className="px-4 py-3 text-foreground/70">{pm.date}</td>
                          <td className="px-4 py-3 text-foreground/80">{pm.type}</td>
                          <td className="px-4 py-3 text-foreground/60">{pm.technician || "—"}</td>
                          <td className="px-4 py-3 text-foreground/70">{pm.vibration ? `${pm.vibration} mm/s` : "—"}</td>
                          <td className="px-4 py-3 text-foreground/70">{pm.insulationR ? `${pm.insulationR} MΩ` : "—"}</td>
                          <td className="px-4 py-3 text-foreground/60 max-w-[200px] truncate">{pm.notes || "—"}</td>
                          <td className="px-4 py-3">
                            <button onClick={() => deletePM(pm.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Related */}
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" /> Related Calculators
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Motor Circuit (NEC 430) → FLA, conductor, breaker sizing", href: `${BASE}motor-circuit-calculator` },
              { label: "Bearing Life (L10) → ISO 281 bearing hours",              href: `${BASE}bearing-life-calculator` },
              { label: "Power Factor Correction → kVAR cap bank",                href: `${BASE}power-factor-correction` },
            ].map(l => (
              <a key={l.label} href={l.href}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary/8 border border-primary/15 text-primary text-xs font-medium hover:bg-primary/15 transition-colors">
                {l.label} <ChevronRight className="w-3 h-3" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
