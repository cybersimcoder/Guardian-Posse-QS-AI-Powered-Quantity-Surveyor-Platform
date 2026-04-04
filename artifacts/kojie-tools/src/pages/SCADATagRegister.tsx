import SiteMeta from "@/components/SiteMeta";
import {
  Wifi, Tag, Database, Link2, List, Filter,
  Download, Search, Plus, ChevronRight, Activity,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}scada-tag-register`;

const DEMO_TAGS = [
  { tag: "FT-1201", service: "Feed water flow",       type: "AI", protocol: "HART",     range: "0–500 GPM",      addr: "AI-01:01", status: "Active" },
  { tag: "PT-1101", service: "Suction header press.",  type: "AI", protocol: "Modbus",   range: "0–150 psig",     addr: "1:40001",  status: "Active" },
  { tag: "TT-2301", service: "Reactor outlet temp.",   type: "AI", protocol: "HART",     range: "0–500 °F",       addr: "AI-01:05", status: "Active" },
  { tag: "LT-3401", service: "Feed tank level",        type: "AI", protocol: "HART",     range: "0–10 ft",        addr: "AI-02:01", status: "Fault"  },
  { tag: "CV-1201", service: "Feed flow control vlv",  type: "AO", protocol: "HART",     range: "4–20 mA (0–100%)",addr: "AO-01:01", status: "Active" },
  { tag: "MOV-3001",service: "Isolation valve",        type: "DO", protocol: "Hardwired", range: "Open/Close",    addr: "DO-01:03", status: "Active" },
];

const FUTURE_FEATURES = [
  { title: "Import from P&ID / IO List", desc: "Paste CSV or Excel tag list and auto-populate service, type, range, and I/O address" },
  { title: "OPC-UA / Modbus Browse",    desc: "Connect to your PLC/DCS and live-browse available tags — no manual entry" },
  { title: "Bandwidth Calculator",       desc: "Select tags and instantly see total network load across OPC-UA, Modbus TCP, DNP3 — use alongside the SCADA Tag Bandwidth calculator" },
  { title: "Alarm Tag Flagging",         desc: "Mark tags as alarm-enabled and auto-generate alarm philosophy table with priority and set-points" },
];

export default function SCADATagRegister() {
  return (
    <>
      <SiteMeta
        title="SCADA Tag Register — Instrument Tag Database | Kojie Tools"
        description="Industrial SCADA tag register for field instruments. Track tag names, I/O addresses, engineering ranges, protocols, and connection points for PLC/DCS systems."
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "SCADA Tag Register", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />

      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <Wifi className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">SCADA Tag Register</h1>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                INDUSTRIAL MAINTENANCE
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
                PHASE 2
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Central instrument tag database for your process plant. Track every I/O point — tag name, service, protocol, address, range, and engineering units — in one searchable register your maintenance and controls team can share.
            </p>
          </div>
        </div>

        {/* Demo tag table */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-primary" />
              <h2 className="font-bold text-sm">Tag Register</h2>
              <span className="text-[10px] font-mono text-muted-foreground/50 bg-muted/30 px-2 py-0.5 rounded">Demo data — read-only</span>
            </div>
            <div className="flex items-center gap-2">
              <button disabled className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted/30 border border-border text-xs text-muted-foreground opacity-50 cursor-not-allowed">
                <Filter className="w-3.5 h-3.5" /> Filter
              </button>
              <button disabled className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-muted/30 border border-border text-xs text-muted-foreground opacity-50 cursor-not-allowed">
                <Download className="w-3.5 h-3.5" /> Export
              </button>
              <button disabled className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-xs text-primary font-bold opacity-50 cursor-not-allowed">
                <Plus className="w-3.5 h-3.5" /> Add Tag
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border bg-muted/20">
                  {["Tag", "Service Description", "Type", "Protocol", "Eng. Range", "I/O Address", "Status"].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-muted-foreground font-bold uppercase tracking-wider text-[10px]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DEMO_TAGS.map((row, i) => (
                  <tr key={i} className="border-b border-border/50 hover:bg-muted/10 transition-colors opacity-70">
                    <td className="px-4 py-3 font-bold text-primary">{row.tag}</td>
                    <td className="px-4 py-3 text-foreground/80">{row.service}</td>
                    <td className="px-4 py-3">
                      <span className="px-1.5 py-0.5 rounded bg-muted/30 text-muted-foreground">{row.type}</span>
                    </td>
                    <td className="px-4 py-3 text-foreground/70">{row.protocol}</td>
                    <td className="px-4 py-3 text-foreground/70">{row.range}</td>
                    <td className="px-4 py-3 text-foreground/60">{row.addr}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                        row.status === "Active" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"
                      }`}>{row.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-6 py-4 border-t border-border bg-muted/20 flex items-center justify-between">
            <p className="text-xs text-muted-foreground font-mono">Showing 6 of 6 tags (demo)</p>
            <div className="rounded-lg border border-yellow-500/20 bg-yellow-500/5 px-3 py-1.5">
              <p className="text-[10px] text-yellow-400 font-mono">Full database + import coming in Phase 2</p>
            </div>
          </div>
        </div>

        {/* Coming features */}
        <div>
          <h2 className="text-sm font-display font-bold text-foreground mb-4">What's Coming in Phase 2</h2>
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
            <Activity className="w-3.5 h-3.5" /> Available Now — Related Calculators
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "SCADA Tag Bandwidth → OPC-UA/Modbus network load", href: `${BASE}scada-tag-bandwidth` },
              { label: "Loop Scaling → 4-20mA ↔ engineering units",         href: `${BASE}loop-scaling-calculator` },
              { label: "RTD Calculator → PT100/PT1000 resistance/temp",      href: `${BASE}rtd-calculator` },
              { label: "Thermocouple Calculator → mV ↔ °C",                 href: `${BASE}thermocouple-calculator` },
              { label: "DP Flow Calculator → orifice + flow",               href: `${BASE}dp-flow-calculator` },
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
