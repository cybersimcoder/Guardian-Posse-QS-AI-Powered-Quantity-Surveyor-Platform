import { useState, useMemo } from "react";
import { Grid3x3, Plus, Trash2, Printer, Info, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { DownloadGate } from "@/components/DownloadGate";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}panel-schedule-builder`;

// NEC 220 standard breaker sizes
const BREAKER_SIZES = [15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 90, 100, 110, 125, 150, 175, 200, 225, 250, 300, 350, 400];
function nextBreaker(amps: number): number {
  return BREAKER_SIZES.find(b => b >= amps) ?? BREAKER_SIZES[BREAKER_SIZES.length - 1];
}

type Voltage = "120" | "208" | "240" | "277" | "480";
type Poles = 1 | 2 | 3;
type Phase = "A" | "B" | "C";

interface Circuit {
  id: number;
  desc: string;
  amps: string;
  poles: Poles;
  voltage: Voltage;
  phase: Phase;
  demand: string; // demand factor %
}

let nextId = 1;
function mkCircuit(): Circuit {
  return { id: nextId++, desc: "", amps: "20", poles: 1, voltage: "120", phase: "A", demand: "100" };
}

const VOLT_OPTS: { v: Voltage; label: string }[] = [
  { v: "120",  label: "120 V (1φ/N)" },
  { v: "208",  label: "208 V (1φ or L-L)" },
  { v: "240",  label: "240 V (1φ)" },
  { v: "277",  label: "277 V (1φ/N)" },
  { v: "480",  label: "480 V (L-L)" },
];

const EXAMPLE_CIRCS: Circuit[] = [
  { id: nextId++, desc: "Lighting — Office East",   amps: "20", poles: 1, voltage: "120", phase: "A", demand: "100" },
  { id: nextId++, desc: "Lighting — Office West",   amps: "20", poles: 1, voltage: "120", phase: "B", demand: "100" },
  { id: nextId++, desc: "Receptacles — East Wall",  amps: "20", poles: 1, voltage: "120", phase: "C", demand: "50"  },
  { id: nextId++, desc: "Receptacles — West Wall",  amps: "20", poles: 1, voltage: "120", phase: "A", demand: "50"  },
  { id: nextId++, desc: "HVAC — AHU-1",             amps: "30", poles: 3, voltage: "208", phase: "A", demand: "100" },
  { id: nextId++, desc: "Water Heater",              amps: "20", poles: 2, voltage: "240", phase: "B", demand: "100" },
  { id: nextId++, desc: "Spare",                    amps: "20", poles: 1, voltage: "120", phase: "C", demand: "0"   },
];

function circuitKva(c: Circuit): number {
  const a = parseFloat(c.amps) || 0;
  const v = parseFloat(c.voltage) || 120;
  const d = (parseFloat(c.demand) || 0) / 100;
  return (a * v * d) / 1000;
}

function phaseKva(circs: Circuit[], ph: Phase): number {
  return circs.reduce((sum, c) => {
    if (c.poles === 1 && c.phase === ph) return sum + circuitKva(c);
    if (c.poles === 2) {
      const pair: Record<Phase, Phase[]> = { A: ["A","B"], B: ["B","C"], C: ["C","A"] };
      if (pair[c.phase].includes(ph)) return sum + circuitKva(c) / 2;
    }
    if (c.poles === 3) return sum + circuitKva(c) / 3;
    return sum;
  }, 0);
}

export default function PanelScheduleBuilder() {
  const [panelName, setPanelName] = useState("LP-1");
  const [location,  setLocation]  = useState("Main Electrical Room");
  const [voltage,   setVoltage]   = useState("120/208V 3φ 4W");
  const [circs,     setCircs]     = useState<Circuit[]>(EXAMPLE_CIRCS);
  const [showNote,  setShowNote]  = useState(false);

  const addCircuit = () => setCircs(c => [...c, mkCircuit()]);
  const delCircuit = (id: number) => setCircs(c => c.filter(x => x.id !== id));
  const updCircuit = (id: number, patch: Partial<Circuit>) =>
    setCircs(c => c.map(x => x.id === id ? { ...x, ...patch } : x));

  const totals = useMemo(() => {
    const kvaA = phaseKva(circs, "A");
    const kvaB = phaseKva(circs, "B");
    const kvaC = phaseKva(circs, "C");
    const totalKva = kvaA + kvaB + kvaC;
    const maxPhase = Math.max(kvaA, kvaB, kvaC);
    // Main breaker: for 3φ panel, use max phase kVA ÷ voltage × 3
    const sysV = voltage.includes("480") ? 480 : voltage.includes("240") ? 240 : 208;
    const mainAmps = (totalKva * 1000) / (sysV * Math.sqrt(3));
    const mainBreaker = nextBreaker(Math.ceil(mainAmps * 1.25));
    const neutralA = nextBreaker(Math.ceil(mainAmps));
    const count = circs.filter(c => parseFloat(c.demand) > 0).length;
    return { kvaA, kvaB, kvaC, totalKva, mainAmps, mainBreaker, neutralA, count };
  }, [circs, voltage]);

  return (
    <>
      <SiteMeta
        title="Panel Schedule Builder — NEC 220 Load Calculation | Kojie Tools"
        description="Build a complete electrical panel schedule online. Enter circuits with amperage, poles, voltage, and phase assignment. Calculates per-phase kVA, demand load, main breaker size, and neutral per NEC 220."
        keywords="panel schedule builder, electrical panel schedule calculator, NEC 220 load calculation, panel load schedule, branch circuit schedule, main breaker sizing, panel kVA calculator"
        canonical={canonical}
        jsonLd={[{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Kojie Tools", item: "https://kojie.works/kojie-tools/" },
            { "@type": "ListItem", position: 2, name: "Panel Schedule Builder", item: canonical },
          ],
        }]}
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-5xl mx-auto px-4 py-10">

          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
                <Grid3x3 className="w-5 h-5 text-yellow-400" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest">Electrical & I&C</p>
                <h1 className="text-2xl font-bold text-foreground">Panel Schedule Builder</h1>
              </div>
            </div>
            <p className="text-muted-foreground text-sm mt-1">
              Build a branch-circuit panel schedule with per-phase kVA totals, demand factors, and main breaker recommendation per NEC 220.
            </p>
          </div>

          {/* Panel Info */}
          <div className="bg-card border border-border rounded-xl p-5 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Panel Name / Tag</label>
              <input className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={panelName} onChange={e => setPanelName(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Location</label>
              <input className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={location} onChange={e => setLocation(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">System Voltage / Phase</label>
              <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={voltage} onChange={e => setVoltage(e.target.value)}>
                <option>120/208V 3φ 4W</option>
                <option>277/480V 3φ 4W</option>
                <option>120/240V 1φ 3W</option>
                <option>240V 3φ 3W (Delta)</option>
              </select>
            </div>
          </div>

          {/* Circuit Table */}
          <div className="bg-card border border-border rounded-xl mb-5 overflow-x-auto">
            <div className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-border">
              <h2 className="text-sm font-semibold text-foreground">{panelName} — {location} — {voltage}</h2>
              <button onClick={addCircuit} className="flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary/80 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Circuit
              </button>
            </div>
            <table className="w-full text-xs min-w-[640px]">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="px-3 py-2 text-left font-medium w-8">#</th>
                  <th className="px-3 py-2 text-left font-medium">Description / Load Name</th>
                  <th className="px-3 py-2 text-left font-medium w-20">Amps (A)</th>
                  <th className="px-3 py-2 text-left font-medium w-16">Poles</th>
                  <th className="px-3 py-2 text-left font-medium w-24">Voltage</th>
                  <th className="px-3 py-2 text-left font-medium w-16">Phase</th>
                  <th className="px-3 py-2 text-left font-medium w-20">Demand %</th>
                  <th className="px-3 py-2 text-right font-medium w-20">kVA</th>
                  <th className="px-3 py-2 w-8"></th>
                </tr>
              </thead>
              <tbody>
                {circs.map((c, i) => (
                  <tr key={c.id} className="border-b border-border/50 last:border-0 hover:bg-muted/20">
                    <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                    <td className="px-3 py-2">
                      <input className="w-full bg-transparent border-none outline-none text-foreground placeholder-muted-foreground/50" placeholder="Circuit description…"
                        value={c.desc} onChange={e => updCircuit(c.id, { desc: e.target.value })} />
                    </td>
                    <td className="px-3 py-2">
                      <input type="number" min="1" max="800" className="w-full bg-background border border-border rounded px-2 py-1 text-foreground"
                        value={c.amps} onChange={e => updCircuit(c.id, { amps: e.target.value })} />
                    </td>
                    <td className="px-3 py-2">
                      <select className="w-full bg-background border border-border rounded px-2 py-1 text-foreground"
                        value={c.poles} onChange={e => updCircuit(c.id, { poles: Number(e.target.value) as Poles })}>
                        <option value={1}>1P</option>
                        <option value={2}>2P</option>
                        <option value={3}>3P</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <select className="w-full bg-background border border-border rounded px-2 py-1 text-foreground"
                        value={c.voltage} onChange={e => updCircuit(c.id, { voltage: e.target.value as Voltage })}>
                        {VOLT_OPTS.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <select className="w-full bg-background border border-border rounded px-2 py-1 text-foreground"
                        value={c.phase} onChange={e => updCircuit(c.id, { phase: e.target.value as Phase })}>
                        <option>A</option><option>B</option><option>C</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input type="number" min="0" max="100" className="w-full bg-background border border-border rounded px-2 py-1 text-foreground"
                        value={c.demand} onChange={e => updCircuit(c.id, { demand: e.target.value })} />
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-foreground/80">
                      {circuitKva(c).toFixed(2)}
                    </td>
                    <td className="px-3 py-2">
                      <button onClick={() => delCircuit(c.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phase Totals */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
            {([["A", totals.kvaA], ["B", totals.kvaB], ["C", totals.kvaC]] as [Phase, number][]).map(([ph, kva]) => (
              <div key={ph} className="bg-card border border-border rounded-xl p-4">
                <div className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Phase {ph} Demand Load</div>
                <div className="text-2xl font-bold text-foreground">{kva.toFixed(2)} <span className="text-sm font-normal text-muted-foreground">kVA</span></div>
                <div className="text-xs text-muted-foreground">{(kva * 1000 / (parseFloat(voltage.split("/")[1] ?? "208") || 208)).toFixed(1)} A demand</div>
              </div>
            ))}
          </div>

          {/* Summary */}
          <div className="bg-card border border-border rounded-xl p-5 mb-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-4">Panel Summary</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: "Total Connected Load", value: (circs.reduce((s, c) => s + circuitKva(c), 0)).toFixed(2), unit: "kVA" },
                { label: "Total Demand Load", value: totals.totalKva.toFixed(2), unit: "kVA" },
                { label: "Active Circuits", value: totals.count.toString(), unit: `of ${circs.length}` },
                { label: "Calculated Main Amps", value: totals.mainAmps.toFixed(1), unit: "A" },
              ].map(s => (
                <div key={s.label} className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">{s.label}</div>
                  <div className="text-xl font-bold text-foreground">{s.value} <span className="text-sm font-normal text-muted-foreground">{s.unit}</span></div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div className="bg-primary/10 border border-primary/30 rounded-lg p-4">
                <div className="text-xs text-primary uppercase tracking-widest mb-1">Recommended Main Breaker</div>
                <div className="text-3xl font-bold text-primary">{totals.mainBreaker} A</div>
                <div className="text-xs text-muted-foreground">125% of calculated demand — NEC 220.87</div>
              </div>
              <div className="bg-secondary/10 border border-secondary/20 rounded-lg p-4">
                <div className="text-xs text-secondary uppercase tracking-widest mb-1">Minimum Neutral Size</div>
                <div className="text-3xl font-bold text-secondary">{totals.neutralA} A</div>
                <div className="text-xs text-muted-foreground">100% of calculated demand — NEC 220.61</div>
              </div>
            </div>

            {totals.mainAmps > 0 && Math.abs(totals.kvaA - totals.kvaB) / (totals.totalKva / 3 || 1) > 0.15 && (
              <div className="flex items-start gap-2 bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3 mt-4 text-xs text-yellow-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                Phase imbalance detected. Redistribute loads across phases to keep each phase within ±15% of the average. Excessive imbalance increases neutral current and transformer losses.
              </div>
            )}
          </div>

          <div className="flex items-start gap-2 bg-muted/20 rounded-lg p-3 mb-5 text-xs text-muted-foreground">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              NEC 220 — demand factors vary by load type. Standard 100% demand is used here unless you enter a custom %. Apply NEC 220.42 lighting demand factors, NEC 220.50 motor demand, and NEC 220.53 appliance demand as applicable for your jurisdiction. Breaker sizing per NEC 240.6(A) standard sizes.
            </span>
          </div>

          <DownloadGate toolName="panel-schedule-builder">
            <button className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Print Panel Schedule / Save PDF
            </button>
          </DownloadGate>
        </div>
      </div>
    </>
  );
}
