import SiteMeta from "@/components/SiteMeta";
import {
  Settings, Zap, Thermometer, BarChart2, Clock,
  AlertTriangle, CheckCircle, ChevronRight, Wrench, TrendingUp,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}motor-drive-assets`;

const DEMO_ASSETS = [
  { id: "M-101",  service: "Feed pump — main",      hp: 75,  rpm: 1775, fla: 92.0,  eff: 95.4, frame: "365T", brand: "WEG",      vfd: "YES", nextPM: "2026-06-15", status: "Running"  },
  { id: "M-102",  service: "Feed pump — standby",   hp: 75,  rpm: 1775, fla: 92.0,  eff: 95.4, frame: "365T", brand: "WEG",      vfd: "YES", nextPM: "2026-06-15", status: "Standby"  },
  { id: "M-201",  service: "Cooling tower fan",     hp: 30,  rpm: 1180, fla: 40.2,  eff: 94.1, frame: "286T", brand: "Baldor",   vfd: "NO",  nextPM: "2026-05-01", status: "Running"  },
  { id: "M-301",  service: "Compressor drive",      hp: 200, rpm: 3560, fla: 230.0, eff: 96.2, frame: "449T", brand: "Siemens",  vfd: "YES", nextPM: "2026-04-20", status: "Running"  },
  { id: "M-401",  service: "Conveyor drive",        hp: 15,  rpm: 1760, fla: 21.0,  eff: 91.7, frame: "215T", brand: "Leeson",   vfd: "YES", nextPM: "2026-07-10", status: "Down"     },
  { id: "M-501",  service: "HVAC supply fan",       hp: 10,  rpm: 1760, fla: 14.0,  eff: 89.5, frame: "215T", brand: "Marathon", vfd: "YES", nextPM: "2026-08-01", status: "Running"  },
];

const FUTURE_FEATURES = [
  { title: "Nameplate Import",          desc: "Scan motor nameplate via phone camera — OCR extracts HP, RPM, FLA, frame, and voltage automatically" },
  { title: "Preventive Maintenance Log",desc: "Track greasing intervals, vibration readings, insulation resistance tests, and bearing temperatures over time" },
  { title: "VFD Parameter Backup",      desc: "Store drive parameter files (Allen-Bradley, Siemens, ABB) alongside the asset record — restore after drive swap in seconds" },
  { title: "NEC 430 Sizing Cross-Check",desc: "One click from any motor record to verify conductor sizing, breaker max, and overload setting against NEC 430 requirements" },
];

function statusColor(s: string) {
  if (s === "Running")  return "bg-emerald-500/10 text-emerald-400";
  if (s === "Standby")  return "bg-blue-500/10 text-blue-400";
  if (s === "Down")     return "bg-red-500/10 text-red-400";
  return "bg-muted/30 text-muted-foreground";
}

export default function MotorDriveAssets() {
  return (
    <>
      <SiteMeta
        title="Motor & Drive Assets — Motor Asset Register | Kojie Tools"
        description="Industrial motor and VFD asset register. Track nameplate data, efficiency, VFD parameters, maintenance intervals, and operating status for every motor in your plant."
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Motor & Drive Assets", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />

      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-start gap-5">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
            <Settings className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Motor & Drive Assets</h1>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/20">
                INDUSTRIAL MAINTENANCE
              </span>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
                PHASE 2
              </span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Motor and VFD asset register for industrial facilities. Track nameplate data, efficiency ratings, VFD assignments, next PM dates, and real-time operating status — all the information a maintenance technician needs at their fingertips.
            </p>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Total Motors",    value: "6",    sub: "in register",   color: "" },
            { label: "Running",         value: "4",    sub: "of 6",          color: "text-emerald-400" },
            { label: "PM Overdue",      value: "1",    sub: "this month",    color: "text-red-400" },
            { label: "VFD-Driven",      value: "5",    sub: "66% variable",  color: "text-primary" },
          ].map(k => (
            <div key={k.label} className="bg-card border border-border rounded-xl p-4 text-center">
              <p className={`text-2xl font-mono font-bold ${k.color || "text-foreground"}`}>{k.value}</p>
              <p className="text-[10px] text-muted-foreground font-mono mt-0.5">{k.sub}</p>
              <p className="text-xs text-muted-foreground mt-1">{k.label}</p>
            </div>
          ))}
        </div>

        {/* Asset table */}
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="bg-muted/40 border-b border-border px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-primary" />
              <h2 className="font-bold text-sm">Asset Register</h2>
              <span className="text-[10px] font-mono text-muted-foreground/50 bg-muted/30 px-2 py-0.5 rounded">Demo data — read-only</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border bg-muted/20">
                  {["ID", "Service", "HP", "RPM", "FLA (A)", "Eff%", "Frame", "Brand", "VFD", "Next PM", "Status"].map(h => (
                    <th key={h} className="text-left px-3 py-3 text-muted-foreground font-bold uppercase tracking-wider text-[9px] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DEMO_ASSETS.map((row, i) => (
                  <tr key={i} className="border-b border-border/50 hover:bg-muted/10 transition-colors opacity-75">
                    <td className="px-3 py-3 font-bold text-primary">{row.id}</td>
                    <td className="px-3 py-3 text-foreground/80 max-w-[160px] truncate">{row.service}</td>
                    <td className="px-3 py-3 text-foreground/80">{row.hp}</td>
                    <td className="px-3 py-3 text-foreground/70">{row.rpm}</td>
                    <td className="px-3 py-3 text-foreground/70">{row.fla}</td>
                    <td className={`px-3 py-3 font-bold ${row.eff >= 95 ? "text-emerald-400" : row.eff >= 93 ? "text-yellow-400" : "text-foreground/60"}`}>{row.eff}</td>
                    <td className="px-3 py-3 text-foreground/60">{row.frame}</td>
                    <td className="px-3 py-3 text-foreground/70">{row.brand}</td>
                    <td className="px-3 py-3">
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${row.vfd === "YES" ? "bg-primary/10 text-primary" : "bg-muted/30 text-muted-foreground"}`}>{row.vfd}</span>
                    </td>
                    <td className={`px-3 py-3 ${row.nextPM < "2026-05-01" ? "text-red-400 font-bold" : "text-foreground/60"}`}>{row.nextPM}</td>
                    <td className="px-3 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${statusColor(row.status)}`}>{row.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-6 py-3 border-t border-border bg-muted/20">
            <p className="text-[10px] text-muted-foreground font-mono">6 assets shown · Add / edit / PM log functionality coming in Phase 2</p>
          </div>
        </div>

        {/* Coming features */}
        <div>
          <h2 className="text-sm font-display font-bold mb-4">What's Coming in Phase 2</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {FUTURE_FEATURES.map(f => (
              <div key={f.title} className="bg-card border border-border rounded-xl p-4 flex gap-4">
                <div className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold">{f.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bridge */}
        <div className="bg-card border border-border rounded-xl p-5">
          <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" /> Available Now — Related Calculators
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "Motor Circuit (NEC 430) → FLA, conductor, breaker sizing", href: `${BASE}motor-circuit-calculator` },
              { label: "Bearing Life (L10) → ISO 281 bearing hours",              href: `${BASE}bearing-life-calculator` },
              { label: "VFD / Drive Sizer → HP to kW, current",                  href: `${BASE}autospec/vfd-sizer`,         ext: true },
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
