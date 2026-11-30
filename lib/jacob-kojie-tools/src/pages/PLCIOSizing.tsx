import { useState } from "react";
import { Cpu, Plus, Trash2, ChevronDown, ChevronUp, Download, AlertTriangle, CheckCircle2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { DownloadGate } from "@/components/DownloadGate";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}plc-io-sizing`;

type CardType = { label: string; points: number; currentDraw: number; };
type CardConfig = { type: "DI" | "DO" | "AI" | "AO" | "HSC" | "SAFETY_DI" | "SAFETY_DO" | "COMM"; qty: number; };

const IO_CARDS: Record<string, CardType[]> = {
  DI: [
    { label: "DI-16 (16-pt Discrete Input, 24VDC)", points: 16, currentDraw: 0.15 },
    { label: "DI-32 (32-pt Discrete Input, 24VDC)", points: 32, currentDraw: 0.25 },
    { label: "DI-8 (8-pt Discrete Input, 24VDC)",   points: 8,  currentDraw: 0.10 },
  ],
  DO: [
    { label: "DO-16 (16-pt Relay Output, 2A)",       points: 16, currentDraw: 0.40 },
    { label: "DO-32 (32-pt Transistor Output, 24VDC)", points: 32, currentDraw: 0.30 },
    { label: "DO-8 (8-pt Relay Output, 5A)",          points: 8,  currentDraw: 0.25 },
  ],
  AI: [
    { label: "AI-8 (8-ch Analog Input, 4-20mA/0-10V)", points: 8, currentDraw: 0.18 },
    { label: "AI-16 (16-ch Analog Input, 4-20mA)",      points: 16, currentDraw: 0.30 },
    { label: "AI-4 (4-ch RTD/TC Input)",                points: 4,  currentDraw: 0.12 },
  ],
  AO: [
    { label: "AO-4 (4-ch Analog Output, 4-20mA)",   points: 4,  currentDraw: 0.15 },
    { label: "AO-8 (8-ch Analog Output, 4-20mA)",   points: 8,  currentDraw: 0.22 },
    { label: "AO-2 (2-ch Analog Output, ±10V)",     points: 2,  currentDraw: 0.10 },
  ],
  HSC: [
    { label: "HSC-2 (2-ch High Speed Counter, 500kHz)", points: 2, currentDraw: 0.12 },
    { label: "HSC-4 (4-ch High Speed Counter, 1MHz)",   points: 4, currentDraw: 0.18 },
  ],
  SAFETY_DI: [
    { label: "Safety DI-8 (SIL 2/3 certified, 24VDC)", points: 8, currentDraw: 0.20 },
    { label: "Safety DI-16 (SIL 2 certified, 24VDC)",  points: 16, currentDraw: 0.35 },
  ],
  SAFETY_DO: [
    { label: "Safety DO-4 (SIL 2 relay, 2A/ch)",       points: 4,  currentDraw: 0.25 },
    { label: "Safety DO-8 (SIL 2 relay, 2A/ch)",       points: 8,  currentDraw: 0.40 },
  ],
  COMM: [
    { label: "Profibus DP Master Module",               points: 0, currentDraw: 0.15 },
    { label: "EtherNet/IP Scanner Module",              points: 0, currentDraw: 0.18 },
    { label: "Modbus TCP Gateway Module",               points: 0, currentDraw: 0.12 },
    { label: "DeviceNet Scanner Module",                points: 0, currentDraw: 0.15 },
    { label: "HART Multiplexer (8-ch)",                 points: 8, currentDraw: 0.20 },
  ],
};

const RACK_SIZES = [4, 8, 12, 16];

const POWER_SUPPLIES = [
  { label: "PS-5A  (5A @ 24VDC backplane)",   amps: 5,  watts: 120 },
  { label: "PS-10A (10A @ 24VDC backplane)",  amps: 10, watts: 240 },
  { label: "PS-20A (20A @ 24VDC backplane)",  amps: 20, watts: 480 },
];

const DEFAULT_CONFIGS: CardConfig[] = [
  { type: "DI",   qty: 2 },
  { type: "DO",   qty: 2 },
  { type: "AI",   qty: 1 },
  { type: "AO",   qty: 1 },
];

type IOType = "DI" | "DO" | "AI" | "AO" | "HSC" | "SAFETY_DI" | "SAFETY_DO" | "COMM";

const IO_LABELS: Record<IOType, string> = {
  DI: "Discrete Input", DO: "Discrete Output",
  AI: "Analog Input",   AO: "Analog Output",
  HSC: "High-Speed Counter", SAFETY_DI: "Safety Discrete Input",
  SAFETY_DO: "Safety Discrete Output", COMM: "Communication Module",
};

interface Row {
  id: number;
  ioType: IOType;
  cardIndex: number;
  qty: number;
  sparePercent: number;
}

let nextId = 1;

function makeRow(ioType: IOType = "DI"): Row {
  return { id: nextId++, ioType, cardIndex: 0, qty: 2, sparePercent: 20 };
}

function fmt(n: number, d = 2) { return n.toFixed(d); }

export default function PLCIOSizing() {
  const [rows, setRows] = useState<Row[]>([
    { id: nextId++, ioType: "DI", cardIndex: 0, qty: 4, sparePercent: 20 },
    { id: nextId++, ioType: "DO", cardIndex: 0, qty: 3, sparePercent: 20 },
    { id: nextId++, ioType: "AI", cardIndex: 0, qty: 2, sparePercent: 25 },
    { id: nextId++, ioType: "AO", cardIndex: 0, qty: 1, sparePercent: 25 },
  ]);
  const [rackSize, setRackSize] = useState(8);
  const [redundancy, setRedundancy] = useState(false);
  const [cpuSlots, setCpuSlots] = useState(1);
  const [showBOM, setShowBOM] = useState(true);
  const [projectName, setProjectName] = useState("");
  const [vendor, setVendor] = useState("Brand-Agnostic");

  const addRow = () => setRows(r => [...r, makeRow()]);
  const removeRow = (id: number) => setRows(r => r.filter(x => x.id !== id));

  const updateRow = (id: number, patch: Partial<Row>) => {
    setRows(r => r.map(x => x.id === id ? { ...x, ...patch } : x));
  };

  const results = (() => {
    const bomLines: { label: string; qty: number; pointsEach: number; currentEach: number; ioType: string }[] = [];

    let totalCurrentDraw = 0;
    let totalPoints = 0;
    let totalCards = 0;

    rows.forEach(row => {
      const cards = IO_CARDS[row.ioType];
      const card = cards[row.cardIndex] ?? cards[0];
      const rawCount = row.qty;
      const sparedCount = Math.ceil(rawCount * (1 + row.sparePercent / 100));
      const numCards = Math.ceil(sparedCount / (card.points || 1));
      const effectiveCards = card.points === 0 ? row.qty : numCards;

      totalCurrentDraw += effectiveCards * card.currentDraw;
      totalPoints += effectiveCards * card.points;
      totalCards += effectiveCards;

      const existing = bomLines.find(b => b.label === card.label);
      if (existing) {
        existing.qty += effectiveCards;
      } else {
        bomLines.push({ label: card.label, qty: effectiveCards, pointsEach: card.points, currentEach: card.currentDraw, ioType: row.ioType });
      }
    });

    if (redundancy) totalCurrentDraw *= 2;

    const powerSupply = POWER_SUPPLIES.find(ps => ps.amps >= totalCurrentDraw) ?? POWER_SUPPLIES[POWER_SUPPLIES.length - 1];
    const psLoadPercent = (totalCurrentDraw / powerSupply.amps) * 100;

    const slotsNeeded = totalCards + cpuSlots + (redundancy ? cpuSlots : 0);
    const numRacks = Math.ceil(slotsNeeded / rackSize);
    const totalSlots = numRacks * rackSize;
    const spareSlots = totalSlots - slotsNeeded;
    const slotUtilization = (slotsNeeded / totalSlots) * 100;

    return { bomLines, totalCurrentDraw, totalCards, totalPoints, powerSupply, psLoadPercent, numRacks, totalSlots, spareSlots, slotUtilization, slotsNeeded };
  })();

  const handlePrint = () => window.print();

  return (
    <>
      <SiteMeta
        title="PLC I/O Sizing & BOM Estimator — Industrial Automation | Kojie.works"
        description="Brand-agnostic PLC rack sizing tool. Enter DI/DO/AI/AO/HSC counts with spare %, get rack count, I/O card BOM, power supply sizing, and slot utilization."
        canonical={canonical}
      />

      <div className="min-h-screen bg-background py-10 px-4">
        <div className="max-w-5xl mx-auto">

          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center">
                <Cpu className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl font-bold font-display">PLC I/O Sizing & BOM Estimator</h1>
                  <span className="text-[13px] font-mono font-bold px-2 py-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary uppercase tracking-wider">Pro</span>
                </div>
                <p className="text-sm text-muted-foreground">Brand-agnostic rack sizing · ISA-5.1 loop count → card count → BOM</p>
              </div>
            </div>

            {/* Project info row */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
              <div>
                <label className="text-xs text-muted-foreground font-mono uppercase mb-1 block">Project / System Name</label>
                <input
                  className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm"
                  placeholder="e.g. Plant 7 Upgrade — PLC-A"
                  value={projectName}
                  onChange={e => setProjectName(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-mono uppercase mb-1 block">Vendor / Platform</label>
                <select
                  className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm"
                  value={vendor}
                  onChange={e => setVendor(e.target.value)}
                >
                  {["Brand-Agnostic","Allen-Bradley (RSLogix 5000)","Siemens S7-1500","Schneider Modicon M580","GE iFIX / PACSystems","Honeywell C300","ABB AC500","Mitsubishi MELSEC Q/iQ-R"].map(v => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-mono uppercase mb-1 block">Rack Slot Size</label>
                <select
                  className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm"
                  value={rackSize}
                  onChange={e => setRackSize(Number(e.target.value))}
                >
                  {RACK_SIZES.map(s => <option key={s} value={s}>{s}-slot rack</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-muted-foreground font-mono uppercase mb-1 block">CPU / Processor Slots</label>
                <select
                  className="w-full bg-card border border-border rounded-lg px-3 py-2 text-sm"
                  value={cpuSlots}
                  onChange={e => setCpuSlots(Number(e.target.value))}
                >
                  {[1,2,3].map(n => <option key={n} value={n}>{n} CPU slot{n>1?"s":""}</option>)}
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <div
                    className={`w-10 h-5 rounded-full transition-colors ${redundancy ? "bg-primary" : "bg-muted"} relative cursor-pointer`}
                    onClick={() => setRedundancy(r => !r)}
                  >
                    <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${redundancy ? "translate-x-5" : ""}`} />
                  </div>
                  <span className="text-sm">CPU Redundancy</span>
                </label>
              </div>
            </div>
          </div>

          {/* I/O Table */}
          <div className="bg-card border border-border rounded-xl p-5 mb-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold font-mono text-sm uppercase tracking-wider text-muted-foreground">I/O Requirements</h2>
              <button
                onClick={addRow}
                className="flex items-center gap-1.5 text-xs font-mono bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 rounded-lg px-3 py-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add I/O Type
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs font-mono text-muted-foreground border-b border-border">
                    <th className="text-left pb-2 pr-3">I/O Type</th>
                    <th className="text-left pb-2 pr-3">Card Model</th>
                    <th className="text-left pb-2 pr-3 w-24">Required Points</th>
                    <th className="text-left pb-2 pr-3 w-24">Spare %</th>
                    <th className="text-left pb-2 pr-3 w-20">Cards</th>
                    <th className="w-8 pb-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => {
                    const cards = IO_CARDS[row.ioType];
                    const card = cards[row.cardIndex] ?? cards[0];
                    const sparedPoints = Math.ceil(row.qty * (1 + row.sparePercent / 100));
                    const numCards = card.points === 0 ? row.qty : Math.ceil(sparedPoints / card.points);
                    return (
                      <tr key={row.id} className="border-b border-border/50">
                        <td className="py-2 pr-3">
                          <select
                            className="bg-background border border-border rounded-lg px-2 py-1.5 text-xs w-full"
                            value={row.ioType}
                            onChange={e => updateRow(row.id, { ioType: e.target.value as IOType, cardIndex: 0 })}
                          >
                            {(Object.keys(IO_LABELS) as IOType[]).map(k => (
                              <option key={k} value={k}>{IO_LABELS[k]}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-3">
                          <select
                            className="bg-background border border-border rounded-lg px-2 py-1.5 text-xs w-full min-w-[200px]"
                            value={row.cardIndex}
                            onChange={e => updateRow(row.id, { cardIndex: Number(e.target.value) })}
                          >
                            {cards.map((c, i) => (
                              <option key={i} value={i}>{c.label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-3">
                          <input
                            type="number"
                            min={1}
                            max={999}
                            value={row.qty}
                            onChange={e => updateRow(row.id, { qty: Math.max(1, Number(e.target.value)) })}
                            className="w-20 bg-background border border-border rounded-lg px-2 py-1.5 text-xs text-right"
                          />
                        </td>
                        <td className="py-2 pr-3">
                          <select
                            className="bg-background border border-border rounded-lg px-2 py-1.5 text-xs w-full"
                            value={row.sparePercent}
                            onChange={e => updateRow(row.id, { sparePercent: Number(e.target.value) })}
                          >
                            {[0,10,15,20,25,30,50].map(v => (
                              <option key={v} value={v}>{v}% spare</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 pr-3 text-center font-mono font-bold text-primary">{numCards}</td>
                        <td className="py-2">
                          {rows.length > 1 && (
                            <button onClick={() => removeRow(row.id)} className="text-muted-foreground hover:text-red-400 transition-colors">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Results grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
            {[
              { label: "Racks Required",       val: results.numRacks,    unit: redundancy ? "(×2 redundant)" : `× ${rackSize}-slot`, color: "text-primary" },
              { label: "Total I/O Cards",       val: results.totalCards,  unit: `+ ${results.spareSlots} spare slots`, color: "text-amber-400" },
              { label: "Slot Utilization",      val: fmt(results.slotUtilization,1)+"%", unit: `${results.slotsNeeded}/${results.totalSlots} slots`, color: results.slotUtilization > 85 ? "text-red-400" : "text-green-400" },
              { label: "PS Load",               val: fmt(results.psLoadPercent,1)+"%",  unit: results.powerSupply.label, color: results.psLoadPercent > 80 ? "text-red-400" : "text-green-400" },
            ].map(({ label, val, unit, color }) => (
              <div key={label} className="bg-card border border-border rounded-xl p-4">
                <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">{label}</div>
                <div className={`text-2xl font-bold font-mono ${color}`}>{val}</div>
                <div className="text-xs text-muted-foreground mt-1">{unit}</div>
              </div>
            ))}
          </div>

          {/* Warnings */}
          {(results.slotUtilization > 85 || results.psLoadPercent > 80) && (
            <div className="flex items-start gap-3 bg-amber-400/10 border border-amber-400/30 rounded-xl p-4 mb-6">
              <AlertTriangle className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
              <div className="text-sm">
                {results.slotUtilization > 85 && <p className="text-amber-300">Slot utilization exceeds 85% — consider upsizing to a larger rack or adding an expansion chassis.</p>}
                {results.psLoadPercent > 80 && <p className="text-amber-300 mt-1">Power supply load exceeds 80% of rating — upsize to the next PS model for NEC 80% continuous load compliance.</p>}
              </div>
            </div>
          )}

          {/* BOM Table */}
          <div className="bg-card border border-border rounded-xl p-5 mb-6">
            <button
              className="flex items-center justify-between w-full mb-4"
              onClick={() => setShowBOM(b => !b)}
            >
              <h2 className="font-semibold font-mono text-sm uppercase tracking-wider text-muted-foreground">Bill of Materials</h2>
              {showBOM ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </button>

            {showBOM && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs font-mono text-muted-foreground border-b border-border">
                      <th className="text-left pb-2 pr-4">Component</th>
                      <th className="text-right pb-2 pr-4">Qty</th>
                      <th className="text-right pb-2 pr-4">Pts/Card</th>
                      <th className="text-right pb-2">I-draw (A)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* CPU / Processor */}
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4">
                        <span className="font-medium">CPU / Processor Module ({vendor})</span>
                      </td>
                      <td className="text-right py-2 pr-4 font-mono font-bold">{cpuSlots + (redundancy ? cpuSlots : 0)}</td>
                      <td className="text-right py-2 pr-4 text-muted-foreground">—</td>
                      <td className="text-right py-2 text-muted-foreground">0.50</td>
                    </tr>
                    {/* Rack chassis */}
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4">
                        <span className="font-medium">{rackSize}-Slot Rack Chassis</span>
                      </td>
                      <td className="text-right py-2 pr-4 font-mono font-bold">{results.numRacks * (redundancy ? 2 : 1)}</td>
                      <td className="text-right py-2 pr-4 text-muted-foreground">—</td>
                      <td className="text-right py-2 text-muted-foreground">—</td>
                    </tr>
                    {/* Power supply */}
                    <tr className="border-b border-border/50">
                      <td className="py-2 pr-4">
                        <span className="font-medium">{results.powerSupply.label}</span>
                      </td>
                      <td className="text-right py-2 pr-4 font-mono font-bold">{results.numRacks * (redundancy ? 2 : 1)}</td>
                      <td className="text-right py-2 pr-4 text-muted-foreground">—</td>
                      <td className="text-right py-2 text-muted-foreground">—</td>
                    </tr>
                    {/* I/O Cards */}
                    {results.bomLines.map((b, i) => (
                      <tr key={i} className="border-b border-border/50">
                        <td className="py-2 pr-4">
                          <span className="font-medium">{b.label}</span>
                          <span className="ml-2 text-xs text-muted-foreground font-mono">[{IO_LABELS[b.ioType as IOType]}]</span>
                        </td>
                        <td className="text-right py-2 pr-4 font-mono font-bold text-primary">{b.qty}</td>
                        <td className="text-right py-2 pr-4 text-muted-foreground">{b.pointsEach || "—"}</td>
                        <td className="text-right py-2 text-muted-foreground">{fmt(b.currentEach)}</td>
                      </tr>
                    ))}
                    {/* Total row */}
                    <tr className="border-t-2 border-border font-bold">
                      <td className="py-2 pr-4">TOTAL (I/O cards only)</td>
                      <td className="text-right py-2 pr-4 font-mono text-primary">{results.totalCards}</td>
                      <td className="text-right py-2 pr-4 text-muted-foreground">{results.totalPoints} pts</td>
                      <td className="text-right py-2 text-muted-foreground">{fmt(results.totalCurrentDraw)}A</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Sizing basis */}
          <div className="bg-card border border-border rounded-xl p-5 mb-6">
            <h2 className="font-semibold font-mono text-sm uppercase tracking-wider text-muted-foreground mb-3">Sizing Basis</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <ul className="space-y-1.5 text-muted-foreground">
                <li className="flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" /><span>Spare capacity applied per ISA-5.4 — minimum 20% I/O spare on new installations</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" /><span>Rack slot utilization target: ≤85% per common practice (10–15% expansion headroom)</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" /><span>Power supply rated at ≤80% continuous load per NEC 384.15 / UL 508A</span></li>
              </ul>
              <ul className="space-y-1.5 text-muted-foreground">
                <li className="flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" /><span>CPU/processor slot(s) reserved and deducted from available I/O slots</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" /><span>Current draw estimates based on typical manufacturer specifications (±15%)</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="w-4 h-4 text-primary mt-0.5 shrink-0" /><span>Redundant CPU doubles CPU slot count and power supply; I/O cards shared</span></li>
              </ul>
            </div>
          </div>

          {/* Print */}
          <div className="flex justify-end">
            <DownloadGate
              onProceed={handlePrint}
              label="Export / Print BOM"
              className="flex items-center gap-2 bg-primary text-background font-bold px-5 py-2.5 rounded-xl hover:bg-primary/90 transition-colors text-sm print:hidden disabled:opacity-60"
            >
              <Download className="w-4 h-4" /> Export / Print BOM
            </DownloadGate>
          </div>

        </div>
      </div>
    </>
  );
}
