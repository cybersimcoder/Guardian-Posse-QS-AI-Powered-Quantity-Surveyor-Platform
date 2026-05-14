import { useState, useRef } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  Wifi, Tag, Database, Link2, List, Filter,
  Download, Search, Plus, ChevronRight, Activity,
  Trash2, X, AlertCircle,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}scada-tag-register`;
const LS_KEY = "kojie_scada_tags";

const IO_TYPES   = ["AI", "AO", "DI", "DO", "PI", "Virtual"];
const PROTOCOLS  = ["HART", "Modbus RTU", "Modbus TCP", "OPC-UA", "Foundation Fieldbus", "Profibus PA", "DNP3", "Hardwired", "Ethernet/IP"];
const STATUSES   = ["Active", "Standby", "Fault", "Decommissioned", "Spare"];

interface ScadaTag {
  id: string;
  tag: string;
  service: string;
  type: string;
  protocol: string;
  rangeMin: string;
  rangeMax: string;
  units: string;
  address: string;
  status: string;
  notes: string;
  createdAt: string;
}

const EMPTY: Omit<ScadaTag, "id" | "createdAt"> = {
  tag: "", service: "", type: "AI", protocol: "HART",
  rangeMin: "0", rangeMax: "", units: "",
  address: "", status: "Active", notes: "",
};

function load(): ScadaTag[] {
  try { return JSON.parse(localStorage.getItem(LS_KEY) ?? "[]"); } catch { return []; }
}
function save(d: ScadaTag[]) { localStorage.setItem(LS_KEY, JSON.stringify(d)); }

function statusColor(s: string) {
  if (s === "Active")          return "bg-emerald-500/10 text-emerald-400";
  if (s === "Standby")         return "bg-blue-500/10 text-blue-400";
  if (s === "Fault")           return "bg-red-500/10 text-red-400";
  if (s === "Decommissioned")  return "bg-muted/30 text-muted-foreground";
  return "bg-yellow-500/10 text-yellow-400";
}

function typeColor(t: string) {
  if (t === "AI") return "bg-sky-500/10 text-sky-400";
  if (t === "AO") return "bg-violet-500/10 text-violet-400";
  if (t === "DI") return "bg-emerald-500/10 text-emerald-400";
  if (t === "DO") return "bg-orange-500/10 text-orange-400";
  if (t === "PI") return "bg-pink-500/10 text-pink-400";
  return "bg-muted/30 text-muted-foreground";
}

function exportCSV(tags: ScadaTag[]) {
  const headers = ["Tag","Service","I/O Type","Protocol","Range Min","Range Max","Units","Address","Status","Notes","Created"];
  const rows = tags.map(t => [
    t.tag, t.service, t.type, t.protocol, t.rangeMin, t.rangeMax, t.units,
    t.address, t.status, t.notes, t.createdAt,
  ].map(v => `"${v}"`).join(","));
  const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "scada-tag-register.csv" });
  a.click();
}

function importCSV(text: string): Omit<ScadaTag, "id" | "createdAt">[] {
  const lines = text.trim().split("\n").slice(1);
  return lines.map(line => {
    const cols = line.split(",").map(c => c.replace(/^"|"$/g, "").trim());
    return {
      tag: cols[0] ?? "", service: cols[1] ?? "", type: cols[2] ?? "AI",
      protocol: cols[3] ?? "HART", rangeMin: cols[4] ?? "0", rangeMax: cols[5] ?? "",
      units: cols[6] ?? "", address: cols[7] ?? "", status: cols[8] ?? "Active",
      notes: cols[9] ?? "",
    };
  }).filter(t => t.tag);
}

export default function SCADATagRegister() {
  const [tags, setTags]           = useState<ScadaTag[]>(load);
  const [showForm, setShowForm]   = useState(false);
  const [form, setForm]           = useState({ ...EMPTY });
  const [search, setSearch]       = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [deleting, setDeleting]   = useState<string | null>(null);
  const [importErr, setImportErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const fld = <K extends keyof typeof EMPTY>(k: K, v: typeof EMPTY[K]) => setForm(p => ({ ...p, [k]: v }));

  const addTag = () => {
    if (!form.tag.trim()) return;
    const next: ScadaTag = { ...form, id: crypto.randomUUID(), createdAt: new Date().toISOString().split("T")[0] };
    const updated = [next, ...tags];
    save(updated);
    setTags(updated);
    setForm({ ...EMPTY });
    setShowForm(false);
  };

  const deleteTag = (id: string) => {
    const updated = tags.filter(t => t.id !== id);
    save(updated);
    setTags(updated);
    setDeleting(null);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = importCSV(ev.target!.result as string);
        if (!parsed.length) { setImportErr("No valid rows found in CSV."); return; }
        const newTags: ScadaTag[] = parsed.map(p => ({
          ...p, id: crypto.randomUUID(), createdAt: new Date().toISOString().split("T")[0],
        }));
        const updated = [...newTags, ...tags];
        save(updated);
        setTags(updated);
        setImportErr("");
      } catch { setImportErr("Could not parse CSV file."); }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  let filtered = tags;
  if (search)              filtered = filtered.filter(t => [t.tag, t.service, t.address, t.protocol].some(v => v.toLowerCase().includes(search.toLowerCase())));
  if (typeFilter !== "All")   filtered = filtered.filter(t => t.type === typeFilter);
  if (statusFilter !== "All") filtered = filtered.filter(t => t.status === statusFilter);

  const faults = tags.filter(t => t.status === "Fault").length;

  return (
    <>
      <SiteMeta
        title="SCADA Tag Register — Instrument Tag Database | Kojie Tools"
        description="Industrial SCADA tag register for field instruments. Track tag names, I/O addresses, engineering ranges, protocols, and connection points for PLC/DCS systems."
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "SCADA Tag Register", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />

      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <Wifi className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">SCADA Tag Register</h1>
              <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">INDUSTRIAL MAINTENANCE</span>
              <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">LIVE</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Central instrument tag database for your process plant. Track every I/O point — tag name, service, protocol, address, range, and engineering units — in one searchable register.
            </p>
          </div>
        </div>

        {/* KPIs */}
        {tags.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: "Total Tags",   value: tags.length,                                 color: "" },
              { label: "Active",       value: tags.filter(t => t.status === "Active").length, color: "text-emerald-400" },
              { label: "Faults",       value: faults,                                      color: faults > 0 ? "text-red-400" : "text-emerald-400" },
              { label: "Protocols",    value: new Set(tags.map(t => t.protocol)).size,     color: "text-primary" },
            ].map(k => (
              <div key={k.label} className="bg-card border border-border rounded-xl p-4 text-center">
                <p className={`text-2xl font-mono font-bold ${k.color || "text-foreground"}`}>{k.value}</p>
                <p className="text-xs text-muted-foreground mt-1">{k.label}</p>
              </div>
            ))}
          </div>
        )}

        {/* Toolbar */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tags, services, addresses…"
              className="w-full h-9 bg-card border border-border rounded-lg pl-9 pr-3 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/60 transition-colors" />
            {search && <button onClick={() => setSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>}
          </div>
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
            className="h-9 bg-card border border-border rounded-lg px-2 text-xs text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors">
            <option value="All">All Types</option>
            {IO_TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
            className="h-9 bg-card border border-border rounded-lg px-2 text-xs text-muted-foreground focus:outline-none focus:border-primary/60 transition-colors">
            <option value="All">All Statuses</option>
            {STATUSES.map(s => <option key={s}>{s}</option>)}
          </select>
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleImport} />
          <button onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 h-9 px-3 rounded-lg bg-card border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors">
            <List className="w-3.5 h-3.5" /> Import CSV
          </button>
          {tags.length > 0 && (
            <button onClick={() => exportCSV(tags)}
              className="flex items-center gap-1.5 h-9 px-3 rounded-lg bg-card border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          )}
          <button onClick={() => setShowForm(s => !s)}
            className="flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary/10 border border-primary/25 text-primary text-sm font-bold hover:bg-primary/20 transition-colors">
            <Plus className="w-4 h-4" /> Add Tag
          </button>
        </div>

        {importErr && (
          <div className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {importErr}
          </div>
        )}

        {/* Add form */}
        {showForm && (
          <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                <Plus className="w-4 h-4" /> New Tag
              </h2>
              <button onClick={() => { setShowForm(false); setForm({ ...EMPTY }); }} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {[
                { k: "tag"     as const, label: "Tag *",           placeholder: "FT-1201" },
                { k: "service" as const, label: "Service",          placeholder: "Feed water flow" },
                { k: "address" as const, label: "I/O Address",      placeholder: "AI-01:01" },
                { k: "rangeMin" as const, label: "Range Min",       placeholder: "0" },
                { k: "rangeMax" as const, label: "Range Max",       placeholder: "500" },
                { k: "units"   as const, label: "Units",            placeholder: "GPM" },
              ].map(({ k, label, placeholder }) => (
                <div key={k} className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                  <input value={form[k]} onChange={e => fld(k, e.target.value)} placeholder={placeholder}
                    className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm font-mono placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 transition-colors" />
                </div>
              ))}
              {[
                { k: "type" as const, label: "I/O Type", opts: IO_TYPES },
                { k: "protocol" as const, label: "Protocol", opts: PROTOCOLS },
                { k: "status" as const, label: "Status", opts: STATUSES },
              ].map(({ k, label, opts }) => (
                <div key={k} className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                  <select value={form[k]} onChange={e => fld(k, e.target.value)}
                    className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-primary/60 transition-colors">
                    {opts.map(o => <option key={o}>{o}</option>)}
                  </select>
                </div>
              ))}
            </div>
            <div className="space-y-1">
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Notes</label>
              <textarea value={form.notes} onChange={e => fld("notes", e.target.value)} rows={2}
                placeholder="Alarm set-points, special conditions, loop assignment…"
                className="w-full rounded-lg border border-border bg-background text-sm px-3 py-2 resize-none focus:outline-none focus:border-primary/60 transition-colors" />
            </div>
            <div className="flex gap-3">
              <button onClick={addTag} disabled={!form.tag.trim()}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-black text-sm font-bold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                <Plus className="w-4 h-4" /> Save Tag
              </button>
              <button onClick={() => { setShowForm(false); setForm({ ...EMPTY }); }}
                className="px-4 py-2 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
            </div>
          </div>
        )}

        {/* Tag table */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-primary" />
              <h2 className="font-bold text-sm">Tag Register</h2>
              <span className="text-[13px] font-mono text-muted-foreground/60 bg-muted/40 px-2 py-0.5 rounded">{filtered.length} / {tags.length} tags</span>
            </div>
          </div>

          {tags.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <Database className="w-10 h-10 mx-auto mb-3 opacity-25" />
              <p className="font-mono text-sm mb-1">No tags in register yet</p>
              <p className="text-xs">Add tags manually or import from a CSV file.</p>
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">No tags match your filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono">
                <thead>
                  <tr className="border-b border-border bg-muted/20">
                    {["Tag", "Service", "Type", "Protocol", "Range", "Address", "Status", ""].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-muted-foreground font-bold uppercase tracking-wider text-[13px]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(row => (
                    <tr key={row.id} className="border-b border-border/50 hover:bg-muted/10 transition-colors">
                      <td className="px-4 py-3 font-bold text-primary">{row.tag}</td>
                      <td className="px-4 py-3 text-foreground/80 max-w-[160px] truncate">{row.service}</td>
                      <td className="px-4 py-3">
                        <span className={`px-1.5 py-0.5 rounded text-[13px] font-bold ${typeColor(row.type)}`}>{row.type}</span>
                      </td>
                      <td className="px-4 py-3 text-foreground/70">{row.protocol}</td>
                      <td className="px-4 py-3 text-foreground/70">
                        {row.rangeMin || row.rangeMax ? `${row.rangeMin}–${row.rangeMax} ${row.units}` : row.units || "—"}
                      </td>
                      <td className="px-4 py-3 text-foreground/60">{row.address || "—"}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[13px] font-bold ${statusColor(row.status)}`}>{row.status}</span>
                      </td>
                      <td className="px-4 py-3">
                        {deleting === row.id ? (
                          <div className="flex items-center gap-1">
                            <button onClick={() => deleteTag(row.id)} className="text-[13px] text-red-400 hover:text-red-300 font-bold">DEL</button>
                            <button onClick={() => setDeleting(null)} className="text-[13px] text-muted-foreground">✕</button>
                          </div>
                        ) : (
                          <button onClick={() => setDeleting(row.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Related */}
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5" /> Related Calculators
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "SCADA Tag Bandwidth → OPC-UA/Modbus network load", href: `${BASE}scada-tag-bandwidth` },
              { label: "Loop Scaling → 4-20mA ↔ engineering units",         href: `${BASE}loop-scaling-calculator` },
              { label: "RTD Calculator → PT100/PT1000",                      href: `${BASE}rtd-calculator` },
              { label: "Thermocouple → mV ↔ °C",                            href: `${BASE}thermocouple-calculator` },
              { label: "DP Flow → orifice + flow",                          href: `${BASE}dp-flow-calculator` },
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
