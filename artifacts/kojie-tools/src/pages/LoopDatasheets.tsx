import SiteMeta from "@/components/SiteMeta";
import {
  FileText, Tag, Gauge, Thermometer, Droplets, Zap,
  Printer, Download, Search, Plus, ChevronRight, Wrench,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}loop-datasheets`;

const INSTRUMENT_TYPES = [
  { code: "FT",  name: "Flow Transmitter",       icon: Droplets },
  { code: "PT",  name: "Pressure Transmitter",    icon: Gauge },
  { code: "TT",  name: "Temperature Transmitter", icon: Thermometer },
  { code: "LT",  name: "Level Transmitter",       icon: Gauge },
  { code: "AE",  name: "Analytical Element",      icon: Zap },
  { code: "CV",  name: "Control Valve",           icon: Wrench },
];

const FUTURE_FEATURES = [
  { title: "ISA 5.1 Loop Sheets",     desc: "Auto-generated instrument loop diagrams from tag data — printable PDF, A3/A4/letter" },
  { title: "Calibration Records",     desc: "As-left / as-found with technician sign-off, date, test equipment ID, and tolerance check" },
  { title: "Multi-loop Export",       desc: "Export full instrument index to Excel / CSV for document control and handover packages" },
  { title: "P&ID Tag Sync",          desc: "Paste tag list from P&ID and auto-populate service descriptions and loop assignments" },
];

export default function LoopDatasheets() {
  return (
    <>
      <SiteMeta
        title="Loop Datasheets — Instrument Loop Documentation | Kojie Tools"
        description="ISA 5.1 loop datasheets for field instruments. Enter tag, service, range, and calibration data; generate printable loop documentation for process & maintenance teams."
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Loop Datasheets", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />

      <div className="max-w-4xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <FileText className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Loop Datasheets</h1>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                INDUSTRIAL MAINTENANCE
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
                PHASE 2
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              ISA 5.1 instrument loop documentation for field technicians. Enter tag number, service description, range, and calibration data — generate printable loop datasheets for every instrument in the loop.
            </p>
          </div>
        </div>

        {/* Quick-start form skeleton */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-primary" />
              <h2 className="font-bold text-sm">New Loop Datasheet</h2>
            </div>
            <span className="text-xs text-muted-foreground font-mono">Quick entry</span>
          </div>
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {[
                { label: "Tag Number",     placeholder: "FT-1201", hint: "P&ID tag" },
                { label: "Service Description", placeholder: "Feed water flow", hint: "Plain-language service" },
                { label: "Loop Number",    placeholder: "L-1201", hint: "ISA loop ref" },
                { label: "Input Range (LRV)", placeholder: "0", hint: "Process units" },
                { label: "Input Range (URV)", placeholder: "500", hint: "Process units" },
                { label: "Engineering Units", placeholder: "GPM", hint: "gal/min, psig, °F…" },
              ].map(f => (
                <div key={f.label} className="space-y-1">
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{f.label}</label>
                  <input
                    type="text" placeholder={f.placeholder} disabled
                    className="w-full h-9 bg-muted/30 border border-border rounded-lg px-3 text-sm font-mono placeholder:text-muted-foreground/40 cursor-not-allowed opacity-60"
                  />
                  <p className="text-[10px] text-muted-foreground/60">{f.hint}</p>
                </div>
              ))}
            </div>

            <div>
              <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-2 block">Instrument Type</label>
              <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                {INSTRUMENT_TYPES.map(t => (
                  <div key={t.code}
                    className="flex flex-col items-center gap-1.5 p-3 rounded-xl border border-border bg-muted/20 opacity-50 cursor-not-allowed">
                    <t.icon className="w-4 h-4 text-muted-foreground" />
                    <span className="text-[10px] font-mono text-muted-foreground">{t.code}</span>
                    <span className="text-[9px] text-muted-foreground/60 text-center leading-tight">{t.name.split(" ").slice(-1)[0]}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button disabled className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary/10 border border-primary/20 text-primary text-sm font-bold opacity-50 cursor-not-allowed">
                <Plus className="w-4 h-4" /> Generate Loop Sheet
              </button>
              <button disabled className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-muted/30 border border-border text-muted-foreground text-sm opacity-50 cursor-not-allowed">
                <Printer className="w-4 h-4" /> Print
              </button>
              <button disabled className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-muted/30 border border-border text-muted-foreground text-sm opacity-50 cursor-not-allowed">
                <Download className="w-4 h-4" /> Export PDF
              </button>
            </div>

            <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4">
              <p className="text-xs font-bold text-yellow-400 mb-1">Phase 2 — Under Development</p>
              <p className="text-xs text-muted-foreground">
                Full loop datasheet generation is coming in the next release. This tool will connect to your instrument tag list, auto-fill manufacturer data, and produce ISA 5.1-compliant documentation your whole team can use.
              </p>
            </div>
          </div>
        </div>

        {/* Coming features */}
        <div>
          <h2 className="text-sm font-display font-bold text-foreground mb-4">What's Coming</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FUTURE_FEATURES.map(f => (
              <div key={f.title} className="bg-card border border-border rounded-xl p-4 flex gap-4">
                <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-foreground">{f.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bridge to existing tools */}
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5" /> Available Now — Related Tools
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Loop Scaling Calculator → 4-20mA ↔ EU", href: `${BASE}loop-scaling-calculator` },
              { label: "Loop Power Budget → max cable distance", href: `${BASE}loop-power-budget` },
              { label: "DP Flow Calculator → orifice sizing",     href: `${BASE}dp-flow-calculator` },
              { label: "RTD Calculator → PT100/PT1000",           href: `${BASE}rtd-calculator` },
              { label: "Thermocouple Calculator → mV ↔ °C",      href: `${BASE}thermocouple-calculator` },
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
