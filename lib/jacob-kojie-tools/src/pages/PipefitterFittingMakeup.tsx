import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Fitting Takeout / Makeup Engine ─────────────────────────────────────────
// Spool length = Center-to-Center - Sum(center-to-end of fittings) + Sum(makeup)
//
// Makeup (thread engagement) per ASME B1.20.1 NPT:
// Center-to-end (face distance) from manufacturer's standard — approximate values shown
// for schedule 40 fittings. Always verify against manufacturer's data.

interface PipeSize {
  label:       string;  // nominal pipe size
  od:          number;  // actual OD, inches
  tpi:         number;  // threads per inch (NPT)
  makeupIn:    number;  // NPT thread makeup (engagement), inches
}

const NPT_SIZES: PipeSize[] = [
  { label: '1/8"',  od: 0.405,  tpi: 27,   makeupIn: 0.180 },
  { label: '1/4"',  od: 0.540,  tpi: 18,   makeupIn: 0.200 },
  { label: '3/8"',  od: 0.675,  tpi: 18,   makeupIn: 0.240 },
  { label: '1/2"',  od: 0.840,  tpi: 14,   makeupIn: 0.320 },
  { label: '3/4"',  od: 1.050,  tpi: 14,   makeupIn: 0.339 },
  { label: '1"',    od: 1.315,  tpi: 11.5, makeupIn: 0.400 },
  { label: '1¼"',   od: 1.660,  tpi: 11.5, makeupIn: 0.420 },
  { label: '1½"',   od: 1.900,  tpi: 11.5, makeupIn: 0.420 },
  { label: '2"',    od: 2.375,  tpi: 11.5, makeupIn: 0.436 },
  { label: '2½"',   od: 2.875,  tpi: 8,    makeupIn: 0.682 },
  { label: '3"',    od: 3.500,  tpi: 8,    makeupIn: 0.766 },
  { label: '4"',    od: 4.500,  tpi: 8,    makeupIn: 0.844 },
  { label: '6"',    od: 6.625,  tpi: 8,    makeupIn: 0.958 },
  { label: '8"',    od: 8.625,  tpi: 8,    makeupIn: 1.063 },
];

// Approximate center-to-face (C-to-F) for Sch 40 threaded 90° elbows
const C_TO_F_90: Record<string, number> = {
  '1/8"': 0.69, '1/4"': 0.81, '3/8"': 0.94, '1/2"': 1.06,
  '3/4"': 1.25, '1"': 1.50, '1¼"': 1.69, '1½"': 1.88,
  '2"': 2.25, '2½"': 2.69, '3"': 3.25, '4"': 3.94,
  '6"': 5.63, '8"': 7.06,
};
const C_TO_F_45: Record<string, number> = {
  '1/8"': 0.44, '1/4"': 0.50, '3/8"': 0.56, '1/2"': 0.63,
  '3/4"': 0.75, '1"': 0.88, '1¼"': 1.00, '1½"': 1.13,
  '2"': 1.31, '2½"': 1.56, '3"': 1.88, '4"': 2.25,
  '6"': 3.13, '8"': 3.75,
};
const C_TO_F_TEE: Record<string, number> = {
  '1/8"': 0.69, '1/4"': 0.81, '3/8"': 0.94, '1/2"': 1.06,
  '3/4"': 1.25, '1"': 1.50, '1¼"': 1.75, '1½"': 1.94,
  '2"': 2.25, '2½"': 2.63, '3"': 3.25, '4"': 3.94,
  '6"': 5.63, '8"': 7.06,
};

type FittingType = "90-elbow" | "45-elbow" | "tee" | "coupling";

function getCenterToFace(type: FittingType, sizeLabel: string): number {
  if (type === "coupling") return 0; // couplings typically have no center — it's end-to-end
  if (type === "tee") return C_TO_F_TEE[sizeLabel] ?? 0;
  if (type === "45-elbow") return C_TO_F_45[sizeLabel] ?? 0;
  return C_TO_F_90[sizeLabel] ?? 0;
}

interface SpoolLeg {
  id:         number;
  ctcIn:      number;  // center-to-center distance
  fitting1:   FittingType;
  fitting2:   FittingType;
  connType:   "threaded" | "socket-weld" | "butt-weld" | "grooved";
}

const defaultLeg: SpoolLeg = {
  id: 1, ctcIn: 36,
  fitting1: "90-elbow", fitting2: "90-elbow",
  connType: "threaded",
};

function fmtIn(v: number, d = 4) { return `${v.toFixed(d)}"` }

export default function PipefitterFittingMakeup() {
  const [sizeLabelSel, setSizeLabelSel] = useState('1"');
  const [legs, setLegs] = useState<SpoolLeg[]>([{ ...defaultLeg }]);

  const size = NPT_SIZES.find(s => s.label === sizeLabelSel) ?? NPT_SIZES[5];

  function addLeg() {
    setLegs(prev => [...prev, { ...defaultLeg, id: prev.length + 1, ctcIn: 24 }]);
  }
  function removeLeg(id: number) {
    setLegs(prev => prev.filter(l => l.id !== id));
  }
  function updateLeg(id: number, patch: Partial<SpoolLeg>) {
    setLegs(prev => prev.map(l => l.id === id ? { ...l, ...patch } : l));
  }

  function getConnMakeup(type: SpoolLeg["connType"]): number {
    if (type === "threaded") return size.makeupIn;
    if (type === "socket-weld") return 0.5; // typical SW gap
    if (type === "butt-weld") return 0;
    if (type === "grooved") return 0;
    return 0;
  }

  const legResults = useMemo(() =>
    legs.map(leg => {
      const cf1 = getCenterToFace(leg.fitting1, sizeLabelSel);
      const cf2 = getCenterToFace(leg.fitting2, sizeLabelSel);
      const mu  = getConnMakeup(leg.connType);
      const cutLength = leg.ctcIn - cf1 - cf2 + 2 * mu;
      return { ...leg, cf1, cf2, mu, cutLength };
    }),
    [legs, sizeLabelSel, size]);

  const FITTING_OPTS: { value: FittingType; label: string }[] = [
    { value: "90-elbow",  label: "90° Elbow" },
    { value: "45-elbow",  label: "45° Elbow" },
    { value: "tee",       label: "Tee" },
    { value: "coupling",  label: "Coupling (0 CtoF)" },
  ];

  return (
    <>
      <SiteMeta
        title="Pipe Fitting Makeup & Spool Length Calculator | Kojie Tools"
        description="Pipe fitting takeout, makeup (thread engagement), and spool cut length calculator. NPT thread engagement per ASME B1.20.1. Center-to-center to cut length. Licensed pipefitter tool."
        slug="pipefitter-fitting-makeup"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters & Plumbers</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">ASME B1.20.1 NPT</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Fitting Makeup & Spool Length</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            NPT thread engagement · center-to-face dimensions · cut pipe length from center-to-center measurements
          </p>
        </div>

        {/* Formula callout */}
        <div className="bg-blue-500/8 border border-blue-500/20 rounded-xl p-4">
          <p className="text-xs font-mono text-blue-300">
            Cut Length = Center-to-Center − (C-to-F₁ + C-to-F₂) + (Makeup₁ + Makeup₂)
          </p>
          <p className="text-xs text-foreground/60 mt-1">
            Where C-to-F = center-to-face dimension of fitting, Makeup = thread engagement (how far pipe threads into fitting).
            Spool cut length is the actual pipe you cut — face-to-face minus nothing.
          </p>
        </div>

        {/* Pipe size selection */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400 mb-3">Pipe Size</h2>
          <div className="flex flex-wrap gap-1.5 mb-3">
            {NPT_SIZES.map(s => (
              <button key={s.label} onClick={() => setSizeLabelSel(s.label)}
                className={`text-xs px-2.5 py-1 rounded border font-mono transition-colors ${
                  sizeLabelSel === s.label
                    ? "bg-blue-500/20 border-blue-500/50 text-blue-300"
                    : "bg-background border-border text-foreground/60 hover:border-blue-500/30"
                }`}>
                {s.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3 mt-2">
            <Stat label="OD"                value={`${size.od}" OD`} />
            <Stat label="Threads per Inch"  value={`${size.tpi} TPI (NPT)`} />
            <Stat label="Thread Engagement" value={fmtIn(size.makeupIn)} highlight />
          </div>
        </div>

        {/* Spool legs */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">Spool Legs</h2>
            <button onClick={addLeg}
              className="text-xs px-3 py-1.5 rounded border border-blue-500/30 text-blue-400 hover:bg-blue-500/10 transition-colors">
              + Add leg
            </button>
          </div>

          {legResults.map((leg, idx) => (
            <div key={leg.id} className="border border-border rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-foreground/60 uppercase tracking-wider">Leg {idx + 1}</p>
                {legs.length > 1 && (
                  <button onClick={() => removeLeg(leg.id)}
                    className="text-xs text-foreground/60 hover:text-red-400 transition-colors">✕ Remove</button>
                )}
              </div>

              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Center-to-Center (in)</label>
                  <input type="number" min={0.5} step={0.125} value={leg.ctcIn}
                    onChange={e => updateLeg(leg.id, { ctcIn: Number(e.target.value) })}
                    className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                </div>

                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Fitting (End 1)</label>
                  <select value={leg.fitting1}
                    onChange={e => updateLeg(leg.id, { fitting1: e.target.value as FittingType })}
                    className="w-full bg-background border border-border rounded px-2 py-1.5 text-xs">
                    {FITTING_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Fitting (End 2)</label>
                  <select value={leg.fitting2}
                    onChange={e => updateLeg(leg.id, { fitting2: e.target.value as FittingType })}
                    className="w-full bg-background border border-border rounded px-2 py-1.5 text-xs">
                    {FITTING_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Connection Type</label>
                  <select value={leg.connType}
                    onChange={e => updateLeg(leg.id, { connType: e.target.value as SpoolLeg["connType"] })}
                    className="w-full bg-background border border-border rounded px-2 py-1.5 text-xs">
                    <option value="threaded">Threaded (NPT)</option>
                    <option value="socket-weld">Socket Weld</option>
                    <option value="butt-weld">Butt Weld</option>
                    <option value="grooved">Grooved (Victaulic)</option>
                  </select>
                </div>
              </div>

              {/* Leg result */}
              <div className="bg-blue-500/8 border border-blue-500/20 rounded-lg p-3">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <p className="text-xs text-foreground/60">C-to-F End 1</p>
                    <p className="text-sm font-mono text-muted-foreground">{fmtIn(leg.cf1)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-foreground/60">C-to-F End 2</p>
                    <p className="text-sm font-mono text-muted-foreground">{fmtIn(leg.cf2)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-foreground/60">Makeup (each end)</p>
                    <p className="text-sm font-mono text-muted-foreground">{fmtIn(leg.mu)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-foreground/60">Cut Length</p>
                    <p className={`text-base font-mono font-bold ${leg.cutLength > 0 ? "text-blue-200" : "text-red-400"}`}>
                      {leg.cutLength > 0 ? fmtIn(leg.cutLength) : "Negative — check dims"}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-foreground/60 mt-2 font-mono">
                  {leg.ctcIn}" − ({fmtIn(leg.cf1)} + {fmtIn(leg.cf2)}) + (2 × {fmtIn(leg.mu)}) = {fmtIn(leg.cutLength)}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* NPT Reference table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400 mb-3">
            NPT Thread Engagement Reference — ASME B1.20.1
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Nom. Size</th>
                  <th className="text-right py-1 pr-4">OD</th>
                  <th className="text-right py-1 pr-4">TPI</th>
                  <th className="text-right py-1 pr-4">Thread Makeup</th>
                  <th className="text-right py-1">90° Elbow C-to-F</th>
                </tr>
              </thead>
              <tbody>
                {NPT_SIZES.map(s => (
                  <tr key={s.label}
                    className={`border-b border-border/30 hover:bg-white/2 ${
                      s.label === sizeLabelSel ? "bg-blue-500/8 text-blue-200" : "text-muted-foreground"
                    }`}>
                    <td className="py-1.5 pr-4 font-semibold">{s.label}</td>
                    <td className="py-1.5 pr-4 text-right">{s.od}"</td>
                    <td className="py-1.5 pr-4 text-right">{s.tpi}</td>
                    <td className="py-1.5 pr-4 text-right">{s.makeupIn.toFixed(3)}"</td>
                    <td className="py-1.5 text-right text-foreground/60">{(C_TO_F_90[s.label] ?? 0).toFixed(2)}"</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Disclaimer:</strong> Center-to-face dimensions are approximate manufacturer averages for Sch 40 fittings.</p>
          <p>Always verify against the specific manufacturer's data sheet for precision spool fabrication. Thread engagement per ASME B1.20.1.</p>
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`bg-background/50 border rounded-lg px-3 py-2 ${highlight ? "border-blue-500/30" : "border-border/50"}`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`text-sm font-mono font-semibold ${highlight ? "text-blue-200" : "text-foreground"}`}>{value}</p>
    </div>
  );
}
