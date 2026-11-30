import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CheckCircle, XCircle, Cable } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}rs485-bus-design`;

// Baud rate → recommended max cable length (feet) per TIA/EIA-485
const BAUD_LIMITS: Record<string, { maxFt: number; maxM: number }> = {
  "1200":   { maxFt: 4000, maxM: 1220 },
  "2400":   { maxFt: 4000, maxM: 1220 },
  "4800":   { maxFt: 4000, maxM: 1220 },
  "9600":   { maxFt: 4000, maxM: 1220 },
  "19200":  { maxFt: 2000, maxM: 609 },
  "38400":  { maxFt: 1000, maxM: 305 },
  "57600":  { maxFt: 500,  maxM: 152 },
  "115200": { maxFt: 250,  maxM: 76 },
  "250000": { maxFt: 100,  maxM: 30 },
  "500000": { maxFt: 50,   maxM: 15 },
  "1000000":{ maxFt: 25,   maxM: 7.6 },
};

const CABLE_TYPES: Record<string, { z0: number; capPfPerFt: number; desc: string }> = {
  "22awg_120": { z0: 120, capPfPerFt: 17, desc: "22 AWG twisted pair — 120Ω (Belden 9841 / equiv.)" },
  "24awg_120": { z0: 120, capPfPerFt: 20, desc: "24 AWG twisted pair — 120Ω (generic)" },
  "22awg_100": { z0: 100, capPfPerFt: 22, desc: "22 AWG twisted pair — 100Ω" },
};

export default function RS485BusDesign() {
  const [baud,     setBaud]     = useState("9600");
  const [cableKey, setCableKey] = useState("22awg_120");
  const [lengthFt, setLengthFt] = useState("");
  const [nodes,    setNodes]    = useState("8");
  const [termBoth, setTermBoth] = useState<"yes" | "no">("yes");

  type Result = {
    termResistor: number; maxLengthFt: number; maxLengthM: number;
    actualLengthFt: number; lengthOk: boolean; nodesOk: boolean;
    capLoad: number; capLimit: number; capOk: boolean;
    propDelayNs: number; biasResistor: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const n   = parseInt(nodes);
    const ft  = parseFloat(lengthFt) || BAUD_LIMITS[baud].maxFt * 0.5;
    const cab = CABLE_TYPES[cableKey];

    if (!n || n < 1)        { setError("Node count must be ≥ 1."); return; }
    if (n > 32 && n <= 256) {} // 32 UL standard; drivers can handle 256+ with 1/8 UL devices
    if (n > 256)             { setError("TIA/EIA-485 supports up to 256 nodes with 1/8 unit-load transceivers."); return; }

    const limits = BAUD_LIMITS[baud];
    const termResistor  = cab.z0; // match characteristic impedance
    const capPerFt      = cab.capPfPerFt;
    const totalCapPf    = ft * capPerFt;
    const capLimit      = 52_500; // TIA/EIA-485 limit: max 52.5 nF (52,500 pF)
    const propDelayNs   = ft * 1.5; // ~1.5 ns/ft for typical twisted pair
    const biasResistor  = Math.round(termResistor / (n > 0 ? 1 : 1)); // simplified — actually ~470Ω typical

    setResult({
      termResistor, maxLengthFt: limits.maxFt, maxLengthM: limits.maxM,
      actualLengthFt: ft, lengthOk: ft <= limits.maxFt,
      nodesOk: n <= 32, capLoad: totalCapPf, capLimit, capOk: totalCapPf <= capLimit,
      propDelayNs, biasResistor: 470,
    });
  }

  const limits = BAUD_LIMITS[baud];

  return (
    <>
      <SiteMeta
        title="RS-485 / RS-422 Bus Design Calculator — Termination, Cable Length, Nodes"
        description="Calculate RS-485 termination resistor, maximum cable length vs baud rate, capacitive loading, and propagation delay. TIA/EIA-485 compliant bus design."
        keywords="RS-485 calculator, RS485 termination resistor, cable length baud rate, Modbus wiring, industrial serial bus, TIA 485"
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "RS-485 Bus Design Calculator", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-sky-400/10 text-sky-400 border border-sky-400/20 shrink-0">
            <Cable className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">RS-485 Bus Design Calculator</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-sky-400/10 text-sky-400 border-sky-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm">TIA/EIA-485 compliant bus design — termination resistor, maximum cable length vs. baud rate, capacitive loading, propagation delay, and node count limits for Modbus RTU, PROFIBUS, and other RS-485 protocols.</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Baud Rate</Label>
              <Select value={baud} onValueChange={setBaud}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.keys(BAUD_LIMITS).map(b => <SelectItem key={b} value={b}>{Number(b).toLocaleString()} baud — max {BAUD_LIMITS[b].maxFt.toLocaleString()} ft</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">TIA/EIA-485 max cable length: <strong>{limits.maxFt.toLocaleString()} ft ({limits.maxM} m)</strong></p>
            </div>
            <div className="space-y-1.5">
              <Label>Cable Type</Label>
              <Select value={cableKey} onValueChange={setCableKey}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(CABLE_TYPES).map(([k, v]) => <SelectItem key={k} value={k}>{v.desc}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Total Bus Length (ft)</Label>
              <Input value={lengthFt} onChange={e => setLengthFt(e.target.value)} placeholder={`e.g. ${Math.round(limits.maxFt * 0.5)} ft (default = 50% of max)`} />
              <p className="text-xs text-muted-foreground">End-to-end stub-inclusive total cable length</p>
            </div>
            <div className="space-y-1.5">
              <Label>Number of Nodes (including master)</Label>
              <Input value={nodes} onChange={e => setNodes(e.target.value)} placeholder="e.g. 8 (max 32 standard UL)" />
              <p className="text-xs text-muted-foreground">Standard unit-load: 32 nodes max · 1/8 UL devices: 256 max</p>
            </div>
            <div className="space-y-1.5">
              <Label>Termination — Both Ends?</Label>
              <Select value={termBoth} onValueChange={v => setTermBoth(v as "yes" | "no")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Yes — both line ends (recommended for &gt;10 ft)</SelectItem>
                  <SelectItem value="no">No — one end only (DC-coupled short runs)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-sky-500 hover:bg-sky-400 text-black font-bold">
            Analyze Bus Design
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            {/* Pass/Fail summary */}
            {[
              { label: "Cable Length", ok: result.lengthOk, msg: result.lengthOk ? `${result.actualLengthFt.toLocaleString()} ft ≤ ${result.maxLengthFt.toLocaleString()} ft max — OK` : `${result.actualLengthFt.toLocaleString()} ft EXCEEDS ${result.maxLengthFt.toLocaleString()} ft max — reduce baud rate or use repeater` },
              { label: "Node Count",   ok: result.nodesOk,  msg: result.nodesOk ? `${nodes} nodes ≤ 32 standard unit loads — OK` : `${nodes} nodes exceeds 32 standard UL — use 1/8 UL transceivers (max 256) or add repeaters` },
              { label: "Cap. Load",    ok: result.capOk,    msg: result.capOk ? `${result.capLoad.toFixed(0)} pF ≤ 52,500 pF limit — OK` : `${(result.capLoad/1000).toFixed(1)} nF exceeds 52.5 nF limit — shorten cable or use low-cap cable` },
            ].map(r => (
              <div key={r.label} className={`flex items-start gap-3 p-3 rounded-xl border ${r.ok ? "bg-emerald-400/5 border-emerald-400/20" : "bg-red-400/5 border-red-400/20"}`}>
                {r.ok ? <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
                <div>
                  <span className={`text-xs font-semibold ${r.ok ? "text-emerald-400" : "text-red-400"}`}>{r.label}:</span>
                  <span className="text-xs text-muted-foreground ml-2">{r.msg}</span>
                </div>
              </div>
            ))}

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Design Values</p>
              {[
                { label: "Termination resistor (each end)",   value: `${result.termResistor} Ω`, note: "Match characteristic impedance Z₀ of cable — typical 120Ω" },
                { label: "Bias resistors (fail-safe)",        value: `~${result.biasResistor} Ω pull-up + pull-down`, note: "Keeps bus at defined state when no driver active; master end only" },
                { label: "Propagation delay (one-way)",       value: `${result.propDelayNs.toFixed(0)} ns`, note: `${result.actualLengthFt.toFixed(0)} ft × 1.5 ns/ft` },
                { label: "Capacitive load",                   value: `${result.capLoad.toFixed(0)} pF (${(result.capLoad/1000).toFixed(2)} nF)`, note: "TIA/EIA-485 limit: 52,500 pF (52.5 nF) total" },
              ].map(r => (
                <div key={r.label} className="flex justify-between items-start text-xs py-1.5 border-b border-border/40 last:border-0 gap-4">
                  <div><p className="font-semibold text-foreground">{r.label}</p><p className="text-muted-foreground/70">{r.note}</p></div>
                  <span className="font-mono font-bold text-sm shrink-0 text-sky-400">{r.value}</span>
                </div>
              ))}
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Max Cable Length by Baud Rate (TIA/EIA-485)</p>
              {Object.entries(BAUD_LIMITS).map(([b, lim]) => (
                <div key={b} className={`flex justify-between text-xs py-0.5 border-b border-border/30 last:border-0 ${b === baud ? "text-sky-400 font-semibold" : "text-muted-foreground"}`}>
                  <span>{Number(b).toLocaleString()} baud</span>
                  <span className="font-mono">{lim.maxFt.toLocaleString()} ft</span>
                  <span className="font-mono">{lim.maxM} m</span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-sky-400/5 border border-sky-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-sky-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>TIA/EIA-485-A: Electrical Characteristics of Generators and Receivers for Use in Balanced Digital Multipoint Systems. Standard unit load = 12 kΩ input impedance. 1/8 unit load (96 kΩ) devices support 256 nodes. Maximum capacitance: 52.5 nF total. Termination at both line ends required when cable length &gt; one-tenth of the wavelength at the highest data frequency.</p>
            </div>
            <SaveToProject
              tool="rs485-bus-design"
              toolLabel="RS-485 Bus Design Calculator"
              inputs={{ baud, cableKey, lengthFt, nodes, termBoth }}
              outputs={{ termResistor_ohm: result.termResistor, maxLengthFt: result.maxLengthFt, nodesOk: result.nodesOk, lengthOk: result.lengthOk, capOk: result.capOk }}
              resultSummary={`${baud} baud · ${nodes} nodes · ${result.nodesOk && result.lengthOk ? "PASS" : "CHECK"}`}
            />
          </div>
        )}
      </div>
    </>
  );
}
