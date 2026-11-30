import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Drain Rough-In Dimensions (Pipefitters × Carpentry) ─────────────────────
// Standard rough-in dimensions for residential plumbing fixtures
// Reference: IPC 2021 · IRC 2021 P-3005 · NAHB Builder's Guide
// Trap arm lengths: IPC 2021 Table 906.1

interface Fixture {
  name:          string;
  drainSize:     string;    // min pipe size
  roughInDesc:   string;    // main location dimension
  roughInVal:    string;
  floorHeight:   string;    // trap outlet height above finish floor
  maxTrapArm:    string;
  notes:         string;
  dims: { label: string; value: string; note?: string }[];
}

const FIXTURES: Fixture[] = [
  {
    name: "Toilet (Standard)",
    drainSize: "3\" or 4\"",
    roughInDesc: "Flange center to finished wall",
    roughInVal: "12\" (10\" or 14\" models available)",
    floorHeight: "Flange top: ½\" to 1\" above finished floor",
    maxTrapArm: "6.0 ft (IPC Table 906.1 — 3\" line)",
    notes: "12\" rough-in is most common. Measure from FINISHED wall (not studs). Flange must be secured to subfloor.",
    dims: [
      { label: "Flange center → finished wall",    value: "12\"",              note: "10\" or 14\" available" },
      { label: "Flange center → side wall (min)",  value: "15\"",              note: "18\" comfortable" },
      { label: "Flange top above fin. floor",       value: "½\" to 1\"" },
      { label: "Drain line size",                   value: "3\" (4\" preferred)" },
      { label: "Closet flange inside dia",          value: "3\" (4\" pipe OD = 4.5\")" },
      { label: "Wax ring thickness (standard)",     value: "½\" to ¾\"",        note: "use extension if floor is thick" },
    ],
  },
  {
    name: "Lavatory / Bathroom Sink",
    drainSize: "1½\"",
    roughInDesc: "Drain outlet center above finished floor",
    roughInVal: "18\" to 20\"",
    floorHeight: "18\"–20\" (drain center)",
    maxTrapArm: "42\" (3.5 ft) for 1½\" trap arm",
    notes: "P-trap should be directly below drain outlet. Supply stubs at 21\" (hot left, cold right) from floor, 4\" apart center-to-center.",
    dims: [
      { label: "Drain center above fin. floor",     value: "18\"–20\"" },
      { label: "Supply stub height",                value: "21\"",              note: "hot left, cold right" },
      { label: "Supply stub spacing (C-to-C)",      value: "4\"" },
      { label: "Drain pipe size",                   value: "1½\" min" },
      { label: "P-trap size",                       value: "1¼\" or 1½\"" },
      { label: "Max trap arm (1½\")",               value: "42\" (3.5 ft)" },
    ],
  },
  {
    name: "Kitchen Sink",
    drainSize: "2\"",
    roughInDesc: "Drain outlet center above finished floor",
    roughInVal: "20\" to 24\"",
    floorHeight: "20\"–24\" (drain center)",
    maxTrapArm: "60\" (5.0 ft) for 2\" trap arm",
    notes: "Double bowl kitchen sinks use a continuous waste fitting. Garbage disposal adds 1½\" outlet at disposal.",
    dims: [
      { label: "Drain center above fin. floor",     value: "20\"–24\"" },
      { label: "Supply stub height",                value: "21\"–24\"",         note: "hot left, cold right" },
      { label: "Supply stub spacing (C-to-C)",      value: "8\"" },
      { label: "Drain pipe size",                   value: "2\"" },
      { label: "P-trap size",                       value: "1½\" or 2\"" },
      { label: "Max trap arm (2\")",                value: "60\" (5.0 ft)" },
    ],
  },
  {
    name: "Bathtub",
    drainSize: "2\"",
    roughInDesc: "Tub drain to finished wall",
    roughInVal: "Tub drain: set to tub spec (varies)",
    floorHeight: "Trap: 6\"–14\" below finished floor",
    maxTrapArm: "60\" (5.0 ft) for 2\" trap arm",
    notes: "Tub drain location varies by tub model — always reference manufacturer spec. Overflow connection sets trap position.",
    dims: [
      { label: "Tub drain size",                    value: "2\"" },
      { label: "Trap depth below subfloor",         value: "6\" min (local codes vary)" },
      { label: "Overflow → drain (typical)",        value: "Per tub specification" },
      { label: "Supply rough-in height",            value: "28\"–32\"",         note: "for shower/tub valve" },
      { label: "Tub supply C-to-C",                 value: "3½\" (ADA 8\")" },
      { label: "Showerhead rough-in height",        value: "72\"–78\" (6–6.5 ft)" },
    ],
  },
  {
    name: "Shower Stall",
    drainSize: "2\"",
    roughInDesc: "Drain location per shower pan layout",
    roughInVal: "Center of shower base (varies)",
    floorHeight: "Flush with finished floor — weir at drain edge",
    maxTrapArm: "60\" (5.0 ft) for 2\" trap arm",
    notes: "Linear drains: 2\" min, run parallel to wall. Shower valve rough-in height 48\" (seated) to 60\" typical.",
    dims: [
      { label: "Drain pipe size",                   value: "2\" min" },
      { label: "Shower valve rough-in height",      value: "48\"–60\" typical" },
      { label: "Showerhead rough-in height",        value: "72\"–78\"" },
      { label: "Supply C-to-C",                     value: "3½\"" },
      { label: "Linear drain slope",                value: "1/4\" per foot toward drain" },
      { label: "Hot/cold identification",           value: "Hot left, cold right" },
    ],
  },
  {
    name: "Clothes Washer (Standpipe)",
    drainSize: "2\"",
    roughInDesc: "Standpipe height above floor",
    roughInVal: "18\" min to 42\" max (IPC §802.4)",
    floorHeight: "18\"–42\" (trap outlet in standpipe)",
    maxTrapArm: "60\" (5.0 ft) for 2\"",
    notes: "Standpipe must be 2\" min. Trap must be accessible. Height range prevents backflow siphoning.",
    dims: [
      { label: "Standpipe height above floor",      value: "18\"–42\"" },
      { label: "Standpipe pipe size",               value: "2\" min (IPC §802.4)" },
      { label: "Hot supply rough-in",               value: "39\"–42\"",         note: "left side" },
      { label: "Cold supply rough-in",              value: "39\"–42\"",         note: "right side" },
      { label: "Supply C-to-C",                     value: "8\"" },
      { label: "Box recessed depth",                value: "3½\"" },
    ],
  },
  {
    name: "Utility / Laundry Sink",
    drainSize: "1½\" or 2\"",
    roughInDesc: "Drain outlet center above finished floor",
    roughInVal: "18\"–24\"",
    floorHeight: "18\"–24\" (drain center)",
    maxTrapArm: "42\" (1½\") or 60\" (2\")",
    notes: "Utility sinks may connect to floor drain. Supply stubs same as laundry.",
    dims: [
      { label: "Drain center above fin. floor",     value: "18\"–24\"" },
      { label: "Drain pipe size",                   value: "1½\" min, 2\" preferred" },
      { label: "Supply stub height",                value: "18\"–24\"" },
      { label: "Supply C-to-C",                     value: "8\"" },
      { label: "Max trap arm (1½\")",               value: "42\"" },
    ],
  },
];

const TRAP_ARM_TABLE = [
  { size: '1¼"', maxLen: "30\" (2.5 ft)" },
  { size: '1½"', maxLen: "42\" (3.5 ft)" },
  { size: '2"',  maxLen: "60\" (5.0 ft)" },
  { size: '3"',  maxLen: "72\" (6.0 ft)" },
  { size: '4"',  maxLen: "10.0 ft" },
];

export default function PipefitterDrainRoughIn() {
  const [fixIdx, setFixIdx] = useState(0);
  const fix = FIXTURES[fixIdx];

  return (
    <>
      <SiteMeta
        title="Drain Rough-In Dimensions Calculator — IPC Fixture Guide | Kojie Tools"
        description="Plumbing rough-in dimensions for toilet, lavatory, kitchen sink, bathtub, shower, washer, and utility sink. IPC 2021 standard rough-ins, trap arm lengths, supply stub heights. Licensed pipefitter tool."
        slug="pipefitter-drain-roughin"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters</span>
            <span className="text-zinc-500">×</span>
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpentry</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Drain Rough-In Dimensions</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Standard rough-in heights · supply stub locations · trap arm limits — IPC 2021 / IRC 2021
          </p>
        </div>

        {/* Fixture selector */}
        <div className="flex flex-wrap gap-2">
          {FIXTURES.map((f, i) => (
            <button key={i} onClick={() => setFixIdx(i)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                i === fixIdx
                  ? "bg-blue-500/20 border-blue-500/50 text-blue-300"
                  : "bg-background border-border text-foreground/60 hover:border-blue-500/30"
              }`}>
              {f.name}
            </button>
          ))}
        </div>

        {/* Fixture details */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-foreground">{fix.name}</h2>
              <p className="text-sm text-foreground/60 mt-0.5">{fix.notes}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-foreground/60">Drain pipe</p>
              <p className="text-sm font-mono font-bold text-blue-300">{fix.drainSize}</p>
            </div>
          </div>

          <div className="bg-blue-500/8 border border-blue-500/20 rounded-lg p-3">
            <div className="grid md:grid-cols-3 gap-3">
              <div>
                <p className="text-xs text-foreground/60">{fix.roughInDesc}</p>
                <p className="text-sm font-mono font-semibold text-blue-200">{fix.roughInVal}</p>
              </div>
              <div>
                <p className="text-xs text-foreground/60">Trap / drain height</p>
                <p className="text-sm font-mono font-semibold text-blue-200">{fix.floorHeight}</p>
              </div>
              <div>
                <p className="text-xs text-foreground/60">Max trap arm</p>
                <p className="text-sm font-mono font-semibold text-blue-200">{fix.maxTrapArm}</p>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-2">
            {fix.dims.map((d, i) => (
              <div key={i} className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">{d.label}</p>
                <p className="text-sm font-mono font-semibold text-foreground">{d.value}</p>
                {d.note && <p className="text-xs text-zinc-500 mt-0.5">{d.note}</p>}
              </div>
            ))}
          </div>
        </div>

        {/* Trap arm reference table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400 mb-3">
            Maximum Trap Arm Lengths — IPC 2021 Table 906.1
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-8">Trap Arm Diameter</th>
                  <th className="text-right py-1">Maximum Length (vent to trap weir)</th>
                </tr>
              </thead>
              <tbody>
                {TRAP_ARM_TABLE.map(r => (
                  <tr key={r.size} className="border-b border-border/30 hover:bg-white/2 text-muted-foreground">
                    <td className="py-2 pr-8 font-semibold">{r.size}</td>
                    <td className="py-2 text-right">{r.maxLen}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-foreground/60 mt-2">
            Trap arm = distance from trap weir (outlet) to vent connection. Slope 1/4"/ft downward to drain.
          </p>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Reference:</strong> IPC 2021 Chapter 9 (Venting) · Chapter 10 (Traps) · IRC 2021 Part VII Plumbing</p>
          <p>All dimensions are to rough/unfinished floor and wall unless stated. Always add tile, hardwood, or other finish material thickness.</p>
          <p>AHJ may have local amendments. Verify rough-in dimensions against specific fixture manufacturer's specification.</p>
        </div>
      </div>
    </>
  );
}
