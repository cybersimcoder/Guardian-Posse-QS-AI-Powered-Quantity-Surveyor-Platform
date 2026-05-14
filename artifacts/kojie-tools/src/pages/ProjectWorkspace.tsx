import { useState, useEffect } from "react";
import { Briefcase, Plus, Trash2, Download, Clock, ChevronDown, ChevronUp, FolderOpen, Tag, Edit3, Check, X } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}project-workspace`;

const STORAGE_KEY = "kojie_project_workspace_v1";

type SavedCalc = {
  id: string;
  calcName: string;
  discipline: string;
  inputs: Record<string, string>;
  outputs: Record<string, string>;
  note: string;
  timestamp: string;
};

type Project = {
  id: string;
  name: string;
  client: string;
  description: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  calcs: SavedCalc[];
};

function genId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function load(): Project[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function save(projects: Project[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
}

const EXAMPLE_CALCS: SavedCalc[] = [
  {
    id: genId(),
    calcName: "Motor Circuit Calculator",
    discipline: "Electrical",
    inputs: { "Motor HP": "10 hp", "Voltage": "460 V", "Phase": "3-phase" },
    outputs: { "NEC FLA": "14.0 A", "Min Conductor (125%)": "17.5 A", "Max Breaker (250%)": "35 A", "OL Relay (115%)": "16.1 A" },
    note: "MCC-A Panel, Motor M-101, Pump P-102",
    timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: genId(),
    calcName: "Voltage Drop Calculation",
    discipline: "Electrical",
    inputs: { "Voltage": "480 V", "Current": "30 A", "Run": "150 ft", "Resistance": "0.49 Ω/kft", "Phase": "3-phase" },
    outputs: { "Voltage Drop": "3.83 V (0.80%)", "NEC 3% Check": "PASS ✓", "Receiving Voltage": "476.2 V" },
    note: "Feed to MCC-A from SWGR-1",
    timestamp: new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(),
  },
];

const DISCIPLINE_COLORS: Record<string, string> = {
  "Electrical": "text-yellow-400 border-yellow-400/30 bg-yellow-400/10",
  "Mechanical": "text-amber-400 border-amber-400/30 bg-amber-400/10",
  "Nuclear": "text-green-400 border-green-400/30 bg-green-400/10",
  "Oil & Gas": "text-orange-400 border-orange-400/30 bg-orange-400/10",
  "Civil": "text-emerald-400 border-emerald-400/30 bg-emerald-400/10",
  "Data Center": "text-sky-400 border-sky-400/30 bg-sky-400/10",
  "Software": "text-violet-400 border-violet-400/30 bg-violet-400/10",
  "Automation": "text-blue-400 border-blue-400/30 bg-blue-400/10",
  "Other": "text-muted-foreground border-border bg-card",
};

function calcColor(discipline: string) {
  return DISCIPLINE_COLORS[discipline] ?? DISCIPLINE_COLORS["Other"];
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

type View = { type: "list" } | { type: "project"; id: string } | { type: "new-project" } | { type: "add-calc"; projectId: string };

export default function ProjectWorkspace() {
  const [projects, setProjects] = useState<Project[]>(() => {
    const saved = load();
    if (saved.length === 0) {
      const example: Project = {
        id: genId(),
        name: "Demo — Building 18 D&D",
        client: "DOE / NRC",
        description: "Nuclear decommissioning electrical survey and cleanup calculations",
        tags: ["nuclear", "electrical", "d&d"],
        createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
        updatedAt: new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(),
        calcs: EXAMPLE_CALCS,
      };
      save([example]);
      return [example];
    }
    return saved;
  });
  const [view, setView] = useState<View>({ type: "list" });

  const [newName, setNewName] = useState("");
  const [newClient, setNewClient] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTags, setNewTags] = useState("");

  const [newCalc, setNewCalc] = useState({
    calcName: "", discipline: "Electrical", inputs: "", outputs: "", note: ""
  });

  const [editingCalcId, setEditingCalcId] = useState<string | null>(null);
  const [expandedCalcs, setExpandedCalcs] = useState<Set<string>>(new Set());

  useEffect(() => { save(projects); }, [projects]);

  const mutate = (fn: (ps: Project[]) => Project[]) => {
    setProjects(ps => { const next = fn([...ps]); save(next); return next; });
  };

  const createProject = () => {
    if (!newName) return;
    const p: Project = {
      id: genId(), name: newName, client: newClient, description: newDesc,
      tags: newTags.split(",").map(t => t.trim()).filter(Boolean),
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      calcs: [],
    };
    mutate(ps => [...ps, p]);
    setView({ type: "project", id: p.id });
    setNewName(""); setNewClient(""); setNewDesc(""); setNewTags("");
  };

  const deleteProject = (id: string) => {
    mutate(ps => ps.filter(p => p.id !== id));
    setView({ type: "list" });
  };

  const addCalcToProject = (projectId: string) => {
    if (!newCalc.calcName) return;
    const entries = (s: string): Record<string, string> => {
      const out: Record<string, string> = {};
      s.split("\n").forEach(line => {
        const [k, ...v] = line.split(":");
        if (k && v.length) out[k.trim()] = v.join(":").trim();
      });
      return out;
    };
    const calc: SavedCalc = {
      id: genId(),
      calcName: newCalc.calcName,
      discipline: newCalc.discipline,
      inputs: entries(newCalc.inputs),
      outputs: entries(newCalc.outputs),
      note: newCalc.note,
      timestamp: new Date().toISOString(),
    };
    mutate(ps => ps.map(p => p.id === projectId
      ? { ...p, calcs: [...p.calcs, calc], updatedAt: new Date().toISOString() }
      : p));
    setNewCalc({ calcName: "", discipline: "Electrical", inputs: "", outputs: "", note: "" });
    setView({ type: "project", id: projectId });
  };

  const removeCalc = (projectId: string, calcId: string) => {
    mutate(ps => ps.map(p => p.id === projectId
      ? { ...p, calcs: p.calcs.filter(c => c.id !== calcId), updatedAt: new Date().toISOString() }
      : p));
  };

  const toggleCalc = (id: string) => {
    setExpandedCalcs(s => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const exportProject = (p: Project) => {
    const lines = [
      `PROJECT: ${p.name}`,
      `Client: ${p.client || "—"}`,
      `Description: ${p.description || "—"}`,
      `Tags: ${p.tags.join(", ") || "—"}`,
      `Created: ${new Date(p.createdAt).toLocaleString()}`,
      `Updated: ${new Date(p.updatedAt).toLocaleString()}`,
      "",
      "─".repeat(60),
      "",
      ...p.calcs.flatMap((c, i) => [
        `${i + 1}. ${c.calcName} [${c.discipline}]`,
        `   Date: ${new Date(c.timestamp).toLocaleString()}`,
        c.note ? `   Note: ${c.note}` : "",
        "   Inputs:",
        ...Object.entries(c.inputs).map(([k, v]) => `     ${k}: ${v}`),
        "   Outputs:",
        ...Object.entries(c.outputs).map(([k, v]) => `     ${k}: ${v}`),
        "",
      ]),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${p.name.replace(/[^a-z0-9]/gi, "-")}-calcs.txt`;
    a.click(); URL.revokeObjectURL(url);
  };

  const currentProject = view.type === "project" ? projects.find(p => p.id === view.id) : null;
  const addCalcProject = view.type === "add-calc" ? projects.find(p => p.id === view.projectId) : null;

  return (
    <>
      <SiteMeta
        title="Engineering Project Workspace — Save & Organize Calculator Runs | Kojie.works"
        description="Create engineering projects, save calculation runs with inputs and outputs, add notes, organize by discipline, and export calculation logs. Free, no account required."
        canonical={canonical}
      />

      <div className="min-h-screen bg-background py-10 px-4">
        <div className="max-w-5xl mx-auto">

          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center">
                <Briefcase className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold font-display">Project Workspace</h1>
                  <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary uppercase tracking-wider">Pro</span>
                </div>
                <p className="text-sm text-muted-foreground">Save & organize calculation runs by project · exports to text file · stored locally in your browser</p>
              </div>
            </div>
          </div>

          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground mb-6">
            <button onClick={() => setView({ type: "list" })} className={`hover:text-foreground transition-colors ${view.type === "list" ? "text-foreground font-bold" : ""}`}>
              Projects
            </button>
            {(view.type === "project" || view.type === "add-calc") && currentProject && (
              <>
                <span>/</span>
                <button
                  onClick={() => view.type === "add-calc" && setView({ type: "project", id: (view as { type: "add-calc"; projectId: string }).projectId })}
                  className="hover:text-foreground transition-colors"
                >
                  {currentProject.name}
                </button>
              </>
            )}
            {view.type === "add-calc" && addCalcProject && (
              <>
                <span>/</span>
                <button
                  onClick={() => setView({ type: "project", id: addCalcProject.id })}
                  className="hover:text-foreground"
                >
                  {addCalcProject.name}
                </button>
                <span>/</span>
                <span className="text-foreground">Add Calculation</span>
              </>
            )}
            {view.type === "new-project" && (
              <>
                <span>/</span>
                <span className="text-foreground">New Project</span>
              </>
            )}
          </div>

          {/* ── LIST VIEW ── */}
          {view.type === "list" && (
            <div>
              <div className="flex justify-between items-center mb-4">
                <p className="text-sm text-muted-foreground">{projects.length} project{projects.length !== 1 ? "s" : ""}</p>
                <button
                  onClick={() => setView({ type: "new-project" })}
                  className="flex items-center gap-2 bg-primary text-background font-bold px-4 py-2 rounded-xl text-sm hover:bg-primary/90 transition-colors"
                >
                  <Plus className="w-4 h-4" /> New Project
                </button>
              </div>

              {projects.length === 0 && (
                <div className="flex flex-col items-center justify-center h-48 border border-dashed border-border rounded-xl text-muted-foreground">
                  <FolderOpen className="w-12 h-12 mb-3 opacity-30" />
                  <p className="text-sm">No projects yet — create your first one</p>
                </div>
              )}

              <div className="space-y-3">
                {projects.map(p => (
                  <div
                    key={p.id}
                    className="bg-card border border-border rounded-xl p-5 hover:border-primary/40 transition-colors cursor-pointer"
                    onClick={() => setView({ type: "project", id: p.id })}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">{p.name}</h3>
                        {p.client && <p className="text-xs text-muted-foreground mt-0.5">Client: {p.client}</p>}
                        {p.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{p.description}</p>}
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {p.tags.map(t => (
                            <span key={t} className="text-[13px] font-mono px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary">{t}</span>
                          ))}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-lg font-bold font-mono text-primary">{p.calcs.length}</div>
                        <div className="text-xs text-muted-foreground">calc{p.calcs.length !== 1 ? "s" : ""}</div>
                        <div className="text-xs text-muted-foreground mt-1 flex items-center gap-1 justify-end">
                          <Clock className="w-3 h-3" /> {timeAgo(p.updatedAt)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── NEW PROJECT ── */}
          {view.type === "new-project" && (
            <div className="bg-card border border-border rounded-xl p-6">
              <h2 className="font-semibold font-mono text-sm uppercase tracking-wider text-muted-foreground mb-5">New Project</h2>
              <div className="space-y-4">
                {[
                  { label: "Project Name *", val: newName, set: setNewName, placeholder: "e.g. Plant 7 Electrical Upgrade" },
                  { label: "Client / Owner", val: newClient, set: setNewClient, placeholder: "e.g. ABC Industrial Corp" },
                  { label: "Description", val: newDesc, set: setNewDesc, placeholder: "Brief project scope..." },
                  { label: "Tags (comma-separated)", val: newTags, set: setNewTags, placeholder: "electrical, nec, panel-upgrade" },
                ].map(f => (
                  <div key={f.label}>
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">{f.label}</label>
                    <input
                      className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm"
                      placeholder={f.placeholder}
                      value={f.val}
                      onChange={e => f.set(e.target.value)}
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-3 mt-6">
                <button onClick={() => setView({ type: "list" })} className="text-sm text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
                <button
                  onClick={createProject}
                  disabled={!newName}
                  className="bg-primary text-background font-bold px-5 py-2.5 rounded-xl text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 ml-auto"
                >
                  Create Project
                </button>
              </div>
            </div>
          )}

          {/* ── PROJECT DETAIL ── */}
          {view.type === "project" && currentProject && (
            <div>
              <div className="bg-card border border-border rounded-xl p-5 mb-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-bold">{currentProject.name}</h2>
                    {currentProject.client && <p className="text-sm text-muted-foreground">Client: {currentProject.client}</p>}
                    {currentProject.description && <p className="text-sm text-muted-foreground mt-1">{currentProject.description}</p>}
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {currentProject.tags.map(t => (
                        <span key={t} className="flex items-center gap-1 text-[13px] font-mono px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary">
                          <Tag className="w-2.5 h-2.5" />{t}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => exportProject(currentProject)}
                      className="flex items-center gap-1.5 text-xs font-mono border border-border rounded-lg px-3 py-2 hover:border-primary/40 hover:text-primary transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" /> Export
                    </button>
                    <button
                      onClick={() => deleteProject(currentProject.id)}
                      className="flex items-center gap-1.5 text-xs font-mono border border-red-400/30 rounded-lg px-3 py-2 text-red-400 hover:bg-red-400/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-between items-center mb-4">
                <p className="text-sm text-muted-foreground">{currentProject.calcs.length} saved calculation{currentProject.calcs.length !== 1 ? "s" : ""}</p>
                <button
                  onClick={() => setView({ type: "add-calc", projectId: currentProject.id })}
                  className="flex items-center gap-2 bg-primary/10 border border-primary/30 text-primary font-bold px-4 py-2 rounded-xl text-sm hover:bg-primary/20 transition-colors"
                >
                  <Plus className="w-4 h-4" /> Save Calculation
                </button>
              </div>

              {currentProject.calcs.length === 0 && (
                <div className="flex flex-col items-center justify-center h-36 border border-dashed border-border rounded-xl text-muted-foreground">
                  <p className="text-sm">No calculations saved yet — click "Save Calculation" to add one</p>
                </div>
              )}

              <div className="space-y-3">
                {currentProject.calcs.map(calc => {
                  const isExpanded = expandedCalcs.has(calc.id);
                  return (
                    <div key={calc.id} className="bg-card border border-border rounded-xl overflow-hidden">
                      <div
                        className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-card/80"
                        onClick={() => toggleCalc(calc.id)}
                      >
                        <div className="flex items-center gap-3">
                          <span className={`text-[13px] font-mono font-bold px-2 py-0.5 rounded-full border ${calcColor(calc.discipline)}`}>
                            {calc.discipline}
                          </span>
                          <span className="font-medium text-sm">{calc.calcName}</span>
                          {calc.note && <span className="text-xs text-muted-foreground hidden sm:inline truncate max-w-48">{calc.note}</span>}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />{timeAgo(calc.timestamp)}</span>
                          <button onClick={e => { e.stopPropagation(); removeCalc(currentProject.id, calc.id); }} className="text-muted-foreground hover:text-red-400 p-1">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          {isExpanded ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-border px-4 py-4">
                          {calc.note && <p className="text-sm text-muted-foreground italic mb-3">Note: {calc.note}</p>}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Inputs</p>
                              {Object.entries(calc.inputs).map(([k, v]) => (
                                <div key={k} className="flex justify-between text-sm py-1 border-b border-border/40">
                                  <span className="text-muted-foreground">{k}</span>
                                  <span className="font-mono">{v}</span>
                                </div>
                              ))}
                            </div>
                            <div>
                              <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2">Outputs</p>
                              {Object.entries(calc.outputs).map(([k, v]) => (
                                <div key={k} className="flex justify-between text-sm py-1 border-b border-border/40">
                                  <span className="text-muted-foreground">{k}</span>
                                  <span className="font-mono font-bold text-primary">{v}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── ADD CALC ── */}
          {view.type === "add-calc" && addCalcProject && (
            <div className="bg-card border border-border rounded-xl p-6">
              <h2 className="font-semibold font-mono text-sm uppercase tracking-wider text-muted-foreground mb-5">
                Save Calculation to "{addCalcProject.name}"
              </h2>
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">Calculator Name *</label>
                    <input
                      className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm"
                      placeholder="e.g. Arc Flash Calculator"
                      value={newCalc.calcName}
                      onChange={e => setNewCalc(c => ({ ...c, calcName: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">Discipline</label>
                    <select
                      className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm"
                      value={newCalc.discipline}
                      onChange={e => setNewCalc(c => ({ ...c, discipline: e.target.value }))}
                    >
                      {["Electrical","Mechanical","Nuclear","Oil & Gas","Civil","Data Center","Software","Automation","Other"].map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">Note / Purpose</label>
                  <input
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm"
                    placeholder="e.g. Motor M-102, MCC-A Panel, 480V feed"
                    value={newCalc.note}
                    onChange={e => setNewCalc(c => ({ ...c, note: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">Inputs (one per line: Label: Value)</label>
                  <textarea
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono h-28 resize-none"
                    placeholder={"Motor HP: 10 hp\nVoltage: 460 V\nPhase: 3-phase"}
                    value={newCalc.inputs}
                    onChange={e => setNewCalc(c => ({ ...c, inputs: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1 block">Outputs (one per line: Label: Value)</label>
                  <textarea
                    className="w-full bg-background border border-border rounded-lg px-3 py-2.5 text-sm font-mono h-28 resize-none"
                    placeholder={"NEC FLA: 14.0 A\nMin Conductor: 17.5 A\nMax Breaker: 35 A"}
                    value={newCalc.outputs}
                    onChange={e => setNewCalc(c => ({ ...c, outputs: e.target.value }))}
                  />
                </div>
              </div>
              <div className="flex gap-3 mt-6">
                <button onClick={() => setView({ type: "project", id: addCalcProject.id })} className="text-sm text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
                <button
                  onClick={() => addCalcToProject(addCalcProject.id)}
                  disabled={!newCalc.calcName}
                  className="bg-primary text-background font-bold px-5 py-2.5 rounded-xl text-sm hover:bg-primary/90 transition-colors disabled:opacity-50 ml-auto"
                >
                  Save Calculation
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </>
  );
}
