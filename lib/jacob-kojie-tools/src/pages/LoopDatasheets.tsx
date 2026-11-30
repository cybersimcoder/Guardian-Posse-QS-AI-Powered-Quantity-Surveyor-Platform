import { useState, useRef } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  FileText, Tag, Gauge, Thermometer, Droplets, Zap,
  Printer, Download, Search, Plus, ChevronRight, Wrench,
  Trash2, ChevronDown, ChevronUp, X,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}loop-datasheets`;
const LS_KEY = "kojie_loop_datasheets";

const INSTRUMENT_TYPES = [
  { code: "FT",  name: "Flow Transmitter",       icon: Droplets },
  { code: "PT",  name: "Pressure Transmitter",    icon: Gauge },
  { code: "TT",  name: "Temperature Transmitter", icon: Thermometer },
  { code: "LT",  name: "Level Transmitter",       icon: Gauge },
  { code: "AE",  name: "Analytical Element",      icon: Zap },
  { code: "CV",  name: "Control Valve",           icon: Wrench },
];

const SIGNAL_TYPES = ["4–20 mA", "HART", "Profibus PA", "Foundation Fieldbus", "0–10 V", "Discrete", "RTD", "Thermocouple", "Modbus RTU"];
const FAIL_STATES  = ["Fail-Safe", "Fail-Open", "Fail-Closed", "Fail-Last", "Fail-High", "Fail-Low"];

interface Sheet {
  id: string;
  tagNumber: string;
  service: string;
  loopNumber: string;
  lrv: string;
  urv: string;
  units: string;
  instrumentType: string;
  manufacturer: string;
  model: string;
  signal: string;
  failState: string;
  location: string;
  notes: string;
  createdAt: string;
}

const EMPTY: Omit<Sheet, "id" | "createdAt"> = {
  tagNumber: "", service: "", loopNumber: "",
  lrv: "0", urv: "", units: "",
  instrumentType: "FT", manufacturer: "", model: "",
  signal: "4–20 mA", failState: "Fail-Safe",
  location: "", notes: "",
};

function load(): Sheet[] {
  try { return JSON.parse(localStorage.getItem(LS_KEY) ?? "[]"); } catch { return []; }
}
function save(sheets: Sheet[]) { localStorage.setItem(LS_KEY, JSON.stringify(sheets)); }

function exportCSV(sheets: Sheet[]) {
  const headers = ["Tag","Service","Loop","LRV","URV","Units","Type","Manufacturer","Model","Signal","Fail State","Location","Notes","Created"];
  const rows = sheets.map(s => [
    s.tagNumber, s.service, s.loopNumber, s.lrv, s.urv, s.units,
    s.instrumentType, s.manufacturer, s.model, s.signal, s.failState, s.location,
    s.notes, s.createdAt,
  ].map(v => `"${v}"`).join(","));
  const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "loop-datasheets.csv" });
  a.click();
}

function printSheet(s: Sheet) {
  const win = window.open("", "_blank")!;
  win.document.write(`
    <html><head><title>Loop Datasheet — ${s.tagNumber}</title>
    <style>body{font-family:monospace;padding:20px;max-width:700px;margin:auto}
    h1{font-size:18px;border-bottom:2px solid #333;padding-bottom:8px}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 24px;margin:16px 0}
    .field{border-bottom:1px solid #ccc;padding:4px 0}
    .label{font-size:10px;text-transform:uppercase;color:#666;letter-spacing:.05em}
    .value{font-size:13px;font-weight:bold}
    .notes{margin-top:16px;border:1px solid #ccc;padding:10px;min-height:60px}
    </style></head><body>
    <h1>ISA 5.1 Loop Datasheet — ${s.tagNumber}</h1>
    <div class="grid">
      ${[["Tag Number",s.tagNumber],["Service",s.service],["Loop Number",s.loopNumber],
         ["Instrument Type",s.instrumentType],["Manufacturer",s.manufacturer],["Model",s.model],
         ["Input Range",`${s.lrv} – ${s.urv} ${s.units}`],["Signal",s.signal],
         ["Fail State",s.failState],["Location",s.location]
        ].map(([l,v])=>`<div class="field"><div class="label">${l}</div><div class="value">${v||"—"}</div></div>`).join("")}
    </div>
    <div class="notes"><div class="label">Notes</div><div>${s.notes||"—"}</div></div>
    <p style="margin-top:24px;font-size:10px;color:#999">Generated ${new Date().toLocaleString()}</p>
    <script>window.onload=()=>{window.print();}</script>
    </body></html>`);
  win.document.close();
}

export default function LoopDatasheets() {
  const [sheets, setSheets] = useState<Sheet[]>(load);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...EMPTY });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const f = (k: keyof typeof EMPTY, v: string) => setForm(p => ({ ...p, [k]: v }));

  const addSheet = () => {
    if (!form.tagNumber.trim()) return;
    const next: Sheet = { ...form, id: crypto.randomUUID(), createdAt: new Date().toISOString().split("T")[0] };
    const updated = [next, ...sheets];
    save(updated);
    setSheets(updated);
    setForm({ ...EMPTY });
    setShowForm(false);
  };

  const deleteSheet = (id: string) => {
    const updated = sheets.filter(s => s.id !== id);
    save(updated);
    setSheets(updated);
    if (expanded === id) setExpanded(null);
  };

  const filtered = search
    ? sheets.filter(s =>
        [s.tagNumber, s.service, s.loopNumber, s.instrumentType, s.manufacturer, s.location]
          .some(v => v.toLowerCase().includes(search.toLowerCase())))
    : sheets;

  const selectedType = INSTRUMENT_TYPES.find(t => t.code === form.instrumentType);

  return (
    <>
      <SiteMeta
        title="Loop Datasheets — Instrument Loop Documentation | Kojie Tools"
        description="ISA 5.1 loop datasheets for field instruments. Enter tag, service, range, and calibration data; generate printable loop documentation for process & maintenance teams."
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Loop Datasheets", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />

      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <FileText className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Loop Datasheets</h1>
              <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                ISA 5.1
              </span>
              <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                LIVE
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              ISA 5.1 instrument loop documentation for field technicians. Enter tag number, service description, range, and calibration data — generate printable loop datasheets for every instrument on site.
            </p>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search tags, services, locations…"
              className="w-full h-9 bg-card border border-border rounded-lg pl-9 pr-3 text-sm placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/60 transition-colors" />
            {search && <button onClick={() => setSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><X className="w-3.5 h-3.5" /></button>}
          </div>
          {sheets.length > 0 && (
            <button onClick={() => exportCSV(sheets)}
              className="flex items-center gap-1.5 h-9 px-3 rounded-lg bg-card border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          )}
          <button onClick={() => setShowForm(s => !s)}
            className="flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary/10 border border-primary/25 text-primary text-sm font-bold hover:bg-primary/20 transition-colors">
            <Plus className="w-4 h-4" /> New Datasheet
          </button>
        </div>

        {/* Entry form */}
        {showForm && (
          <div className="bg-card border border-border rounded-2xl p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-mono font-bold text-primary uppercase tracking-wider flex items-center gap-2">
                <Tag className="w-4 h-4" /> New Loop Datasheet
              </h2>
              <button onClick={() => { setShowForm(false); setForm({ ...EMPTY }); }} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {[
                { k: "tagNumber"  as const, label: "Tag Number *",        placeholder: "FT-1201" },
                { k: "service"    as const, label: "Service Description",  placeholder: "Feed water flow" },
                { k: "loopNumber" as const, label: "Loop Number",          placeholder: "L-1201" },
                { k: "lrv"        as const, label: "Input Range (LRV)",    placeholder: "0" },
                { k: "urv"        as const, label: "Input Range (URV)",    placeholder: "500" },
                { k: "units"      as const, label: "Engineering Units",    placeholder: "GPM" },
                { k: "manufacturer" as const, label: "Manufacturer",       placeholder: "Rosemount" },
                { k: "model"      as const, label: "Model",                placeholder: "3051" },
                { k: "location"   as const, label: "Location",             placeholder: "Panel 3, Bldg A" },
              ].map(({ k, label, placeholder }) => (
                <div key={k} className="space-y-1">
                  <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</label>
                  <input value={form[k]} onChange={e => f(k, e.target.value)} placeholder={placeholder}
                    className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm font-mono placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 transition-colors" />
                </div>
              ))}
            </div>

            {/* Instrument type selector */}
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider mb-2 block">Instrument Type</label>
              <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                {INSTRUMENT_TYPES.map(t => (
                  <button key={t.code} onClick={() => f("instrumentType", t.code)}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all ${
                      form.instrumentType === t.code
                        ? "border-primary/50 bg-primary/10 text-primary"
                        : "border-border bg-muted/20 text-muted-foreground hover:border-primary/30 hover:text-foreground"
                    }`}>
                    <t.icon className="w-4 h-4" />
                    <span className="text-[13px] font-mono font-bold">{t.code}</span>
                    <span className="text-[13px] text-center leading-tight opacity-70">{t.name.split(" ").slice(-1)[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Signal Type</label>
                <select value={form.signal} onChange={e => f("signal", e.target.value)}
                  className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-primary/60 transition-colors">
                  {SIGNAL_TYPES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Fail State</label>
                <select value={form.failState} onChange={e => f("failState", e.target.value)}
                  className="w-full h-9 bg-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-primary/60 transition-colors">
                  {FAIL_STATES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">Notes</label>
              <textarea value={form.notes} onChange={e => f("notes", e.target.value)} rows={2}
                placeholder="Installation notes, calibration intervals, special conditions…"
                className="w-full rounded-lg border border-border bg-background text-sm px-3 py-2 resize-none focus:outline-none focus:border-primary/60 transition-colors" />
            </div>

            <div className="flex gap-3">
              <button onClick={addSheet} disabled={!form.tagNumber.trim()}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-black text-sm font-bold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                <Plus className="w-4 h-4" /> Save Datasheet
              </button>
              <button onClick={() => { setShowForm(false); setForm({ ...EMPTY }); }}
                className="px-4 py-2 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground transition-colors">
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Empty state */}
        {sheets.length === 0 && !showForm && (
          <div className="text-center py-16 border border-dashed border-border rounded-2xl text-muted-foreground">
            <FileText className="w-10 h-10 mx-auto mb-3 opacity-25" />
            <p className="font-mono text-sm mb-2">No loop datasheets yet</p>
            <p className="text-xs">Click <strong>New Datasheet</strong> to document your first instrument loop.</p>
          </div>
        )}

        {/* Datasheet list */}
        {filtered.length > 0 && (
          <div className="space-y-2">
            {filtered.map(sheet => {
              const typeInfo = INSTRUMENT_TYPES.find(t => t.code === sheet.instrumentType);
              const isOpen = expanded === sheet.id;
              return (
                <div key={sheet.id} className="bg-card border border-border rounded-xl overflow-hidden">
                  <button className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-muted/20 transition-colors text-left"
                    onClick={() => setExpanded(isOpen ? null : sheet.id)}>
                    <div className="flex items-center gap-3 min-w-0">
                      <Tag className="w-4 h-4 text-primary shrink-0" />
                      <span className="font-mono font-bold text-foreground text-sm">{sheet.tagNumber}</span>
                      <span className="text-[13px] font-mono px-1.5 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 shrink-0">{sheet.instrumentType}</span>
                      <span className="text-xs text-muted-foreground truncate hidden sm:block">{sheet.service}</span>
                      <span className="text-xs text-muted-foreground hidden md:block shrink-0">{sheet.signal}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[13px] font-mono text-muted-foreground">{sheet.failState}</span>
                      {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="border-t border-border px-5 py-4 space-y-4">
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-3 text-sm">
                        {[
                          ["Service", sheet.service],
                          ["Loop Number", sheet.loopNumber],
                          ["Manufacturer", sheet.manufacturer],
                          ["Model", sheet.model],
                          ["Range", sheet.lrv && sheet.urv ? `${sheet.lrv} – ${sheet.urv} ${sheet.units}` : sheet.units || "—"],
                          ["Signal", sheet.signal],
                          ["Fail State", sheet.failState],
                          ["Location", sheet.location],
                        ].map(([label, value]) => (
                          <div key={label}>
                            <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-wider">{label}</p>
                            <p className="font-medium text-foreground mt-0.5">{value || "—"}</p>
                          </div>
                        ))}
                      </div>
                      {sheet.notes && <p className="text-sm text-muted-foreground border-t border-border/40 pt-3">{sheet.notes}</p>}
                      <div className="flex items-center justify-between pt-1 border-t border-border/40">
                        <span className="text-[13px] font-mono text-muted-foreground">{sheet.createdAt}</span>
                        <div className="flex gap-2">
                          <button onClick={() => printSheet(sheet)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors">
                            <Printer className="w-3.5 h-3.5" /> Print
                          </button>
                          <button onClick={() => deleteSheet(sheet.id)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/20 text-xs text-red-400 hover:bg-red-500/10 transition-colors">
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {search && filtered.length === 0 && (
              <p className="text-center text-sm text-muted-foreground py-8">No results for "{search}"</p>
            )}
          </div>
        )}

        {/* Related tools */}
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5" /> Related Calculators
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Loop Scaling → 4-20mA ↔ EU",         href: `${BASE}loop-scaling-calculator` },
              { label: "Loop Power Budget → max cable distance", href: `${BASE}loop-power-budget` },
              { label: "DP Flow Calculator → orifice sizing",  href: `${BASE}dp-flow-calculator` },
              { label: "RTD Calculator → PT100/PT1000",        href: `${BASE}rtd-calculator` },
              { label: "Thermocouple → mV ↔ °C",              href: `${BASE}thermocouple-calculator` },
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
