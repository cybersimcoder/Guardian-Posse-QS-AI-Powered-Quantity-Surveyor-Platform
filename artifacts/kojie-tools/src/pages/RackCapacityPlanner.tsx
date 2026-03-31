import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Server, Plus, Trash2 } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}rack-capacity-planner`;

const RACK_HEIGHTS: Record<string, number> = {
  "42u": 42, "45u": 45, "47u": 47, "48u": 48,
};

type Device = { id: number; name: string; u: string; kw: string; lbs: string };
let nextId = 1;

function pct(used: number, total: number) {
  return total > 0 ? Math.min((used / total) * 100, 100) : 0;
}

function Bar({ value, warn = 80, danger = 95 }: { value: number; warn?: number; danger?: number }) {
  const color = value >= danger ? "bg-red-500" : value >= warn ? "bg-yellow-500" : "bg-primary";
  return (
    <div className="h-2 rounded-full bg-muted/40 overflow-hidden">
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${Math.min(value, 100)}%` }} />
    </div>
  );
}

export default function RackCapacityPlanner() {
  const [rackHeight, setRackHeight] = useState("42u");
  const [circuitKw,  setCircuitKw]  = useState("20");
  const [weightLim,  setWeightLim]  = useState("2000");
  const [devices, setDevices]       = useState<Device[]>([
    { id: nextId++, name: "Server 1", u: "1", kw: "0.5", lbs: "30" },
  ]);

  type Results = {
    uTotal: number; uUsed: number; uFree: number; uPct: number;
    kwUsed: number; kwPct: number; kwFree: number;
    lbsUsed: number; lbsPct: number; lbsFree: number;
    warnings: string[];
  };
  const [result, setResult] = useState<null | Results>(null);
  const [error,  setError]  = useState("");

  function addDevice() {
    setDevices(d => [...d, { id: nextId++, name: `Device ${d.length + 1}`, u: "1", kw: "0.5", lbs: "20" }]);
  }
  function removeDevice(id: number) {
    setDevices(d => d.filter(x => x.id !== id));
  }
  function updateDevice(id: number, field: keyof Device, val: string) {
    setDevices(d => d.map(x => x.id === id ? { ...x, [field]: val } : x));
  }

  function calculate() {
    setError(""); setResult(null);
    const uTotal   = RACK_HEIGHTS[rackHeight];
    const kwLimit  = parseFloat(circuitKw) || 0;
    const lbsLimit = parseFloat(weightLim) || 0;

    if (kwLimit <= 0)  { setError("Enter a positive circuit capacity."); return; }
    if (lbsLimit <= 0) { setError("Enter a positive rack weight limit."); return; }

    let uUsed = 0, kwUsed = 0, lbsUsed = 0;
    for (const d of devices) {
      const u   = parseInt(d.u)   || 0;
      const kw  = parseFloat(d.kw) || 0;
      const lbs = parseFloat(d.lbs) || 0;
      if (u < 0 || kw < 0 || lbs < 0) { setError(`"${d.name}" has a negative value.`); return; }
      uUsed   += u;
      kwUsed  += kw;
      lbsUsed += lbs;
    }

    const warnings: string[] = [];
    if (uUsed > uTotal)         warnings.push(`U space over capacity by ${uUsed - uTotal}U.`);
    if (kwUsed > kwLimit)        warnings.push(`Power draw exceeds circuit by ${(kwUsed - kwLimit).toFixed(1)} kW.`);
    if (kwUsed > kwLimit * 0.8)  warnings.push("Power draw exceeds NEC 80% continuous load limit — add a circuit or reduce load.");
    if (lbsUsed > lbsLimit)      warnings.push(`Weight exceeds rack/floor limit by ${(lbsUsed - lbsLimit).toFixed(0)} lbs.`);

    setResult({
      uTotal, uUsed, uFree: uTotal - uUsed, uPct: pct(uUsed, uTotal),
      kwUsed, kwPct: pct(kwUsed, kwLimit), kwFree: parseFloat((kwLimit - kwUsed).toFixed(2)),
      lbsUsed, lbsPct: pct(lbsUsed, lbsLimit), lbsFree: parseFloat((lbsLimit - lbsUsed).toFixed(0)),
      warnings,
    });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Server Rack Capacity Planner",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Plan server rack capacity by tracking U space, power draw vs circuit limits, and rack weight. Get utilization percentages and NEC compliance warnings — free, no login.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Kojie.works — cpwe.biz (Guardian Posse), LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Rack Capacity Planner", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How many U spaces are in a standard server rack?", "acceptedAnswer": { "@type": "Answer", "text": "Standard server racks are 42U (most common for data centers), 45U, 47U, or 48U tall. A rack unit (U) is 1.75 inches (44.45 mm) of vertical space. A 1U server is 1.75 inches tall; a 2U server is 3.5 inches tall. Some racks reserve 1–2U for patch panels, power distribution units (PDUs), or cable management." } },
          { "@type": "Question", "name": "What is the NEC 80% rule for rack power?", "acceptedAnswer": { "@type": "Answer", "text": "NEC 210.20 requires that continuous loads (running for 3 or more hours) not exceed 80% of the circuit breaker rating. A 30A, 208V single-phase circuit has a maximum continuous load of 24A (80% × 30A). For rack power planning, multiply your circuit breaker rating by 0.8 to get the maximum safe continuous load." } },
          { "@type": "Question", "name": "How much weight can a server rack hold?", "acceptedAnswer": { "@type": "Answer", "text": "Standard open-frame and enclosed server racks typically have static load ratings of 1,000–3,000 lbs. However, the floor rating (PSF — pounds per square foot) and raised floor tile rating are often the binding constraint, not the rack frame itself. High-density GPU racks can weigh 2,500–4,000 lbs when fully loaded." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Server Rack Capacity Planner | Kojie"
        description="Plan server rack capacity: track U space, power draw vs NEC 80% circuit limit, and rack weight. Get utilization percentages and compliance warnings — free, no login."
        keywords="rack capacity planner, rack unit calculator, server rack U space, rack power capacity, NEC 80% rule rack, data center rack planning"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Server className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Server Rack<br />
            <span className="text-primary">Capacity Planner</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Add your devices to track U space utilization, power draw vs circuit limit,
            and rack weight — with NEC 80% continuous load compliance warnings.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Rack Height</Label>
              <Select value={rackHeight} onValueChange={setRackHeight}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="42u">42U (standard)</SelectItem>
                  <SelectItem value="45u">45U</SelectItem>
                  <SelectItem value="47u">47U</SelectItem>
                  <SelectItem value="48u">48U (tall)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Circuit Capacity (kW)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 20"
                value={circuitKw} onChange={e => setCircuitKw(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Total kW available from rack PDU circuit(s).</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Rack Weight Limit (lbs)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 2000"
                value={weightLim} onChange={e => setWeightLim(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Rack static load or floor tile rating.</p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Devices</p>
              <button onClick={addDevice} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Device
              </button>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-1 px-1">
                {["Name", "U", "kW", "lbs", ""].map((h, i) => (
                  <p key={i} className={`text-[10px] text-muted-foreground uppercase tracking-wider ${i === 0 ? "col-span-5" : i === 4 ? "col-span-1" : "col-span-2"}`}>{h}</p>
                ))}
              </div>
              {devices.map(d => (
                <div key={d.id} className="grid grid-cols-12 gap-1 items-center">
                  <Input className="col-span-5 h-8 text-xs" value={d.name}
                    onChange={e => updateDevice(d.id, "name", e.target.value)} placeholder="Device name" />
                  <Input className="col-span-2 h-8 text-xs" type="number" min="0" step="1" value={d.u}
                    onChange={e => updateDevice(d.id, "u", e.target.value)} placeholder="1" />
                  <Input className="col-span-2 h-8 text-xs" type="number" min="0" step="any" value={d.kw}
                    onChange={e => updateDevice(d.id, "kw", e.target.value)} placeholder="0.5" />
                  <Input className="col-span-2 h-8 text-xs" type="number" min="0" step="any" value={d.lbs}
                    onChange={e => updateDevice(d.id, "lbs", e.target.value)} placeholder="30" />
                  <button onClick={() => removeDevice(d.id)}
                    className="col-span-1 flex justify-center text-muted-foreground hover:text-red-400 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Rack Capacity →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            {result.warnings.length > 0 && (
              <div className="rounded-2xl border border-red-400/30 bg-red-400/10 px-5 py-4 space-y-1.5">
                <p className="text-xs font-mono text-red-400 uppercase tracking-widest mb-2">Capacity Warnings</p>
                {result.warnings.map((w, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm text-red-400">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    {w}
                  </div>
                ))}
              </div>
            )}

            {result.warnings.length === 0 && (
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-5 py-3 flex items-center gap-2 text-sm text-emerald-400">
                <Server className="w-4 h-4" />
                All constraints within limits.
              </div>
            )}

            {[
              { label: "U Space", used: `${result.uUsed}U used`, free: `${result.uFree}U free`, pct: result.uPct, total: `of ${result.uTotal}U` },
              { label: "Power Draw", used: `${result.kwUsed.toFixed(2)} kW used`, free: `${result.kwFree.toFixed(2)} kW free`, pct: result.kwPct, total: `of ${circuitKw} kW` },
              { label: "Rack Weight", used: `${result.lbsUsed.toFixed(0)} lbs used`, free: `${result.lbsFree.toFixed(0)} lbs free`, pct: result.lbsPct, total: `of ${weightLim} lbs` },
            ].map(r => (
              <div key={r.label} className="rounded-2xl border border-border bg-card/60 p-5">
                <div className="flex justify-between items-center mb-2">
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">{r.label}</p>
                  <p className="text-xs text-muted-foreground">{r.pct.toFixed(1)}% {r.total}</p>
                </div>
                <Bar value={r.pct} />
                <div className="flex justify-between text-sm mt-2">
                  <span className="text-foreground font-semibold">{r.used}</span>
                  <span className="text-muted-foreground">{r.free}</span>
                </div>
              </div>
            ))}

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              Power draw warning at 80% reflects NEC 210.20 continuous load limit. Floor tile PSF should be verified against rack + equipment weight for raised-floor installations — standard tiles are typically rated 1,000–1,500 lbs concentrated load.
            </div>
          </div>
        )}
      </div>
    </>
  );
}
