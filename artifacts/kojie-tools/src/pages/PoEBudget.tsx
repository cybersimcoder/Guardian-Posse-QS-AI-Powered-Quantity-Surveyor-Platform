import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CheckCircle, XCircle, Zap } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}poe-budget`;

// IEEE 802.3 PoE classes
const POE_CLASSES = [
  { id: "af1",  label: "Class 1 (802.3af)",      portW: 4.0,  devW: 3.84,  std: "802.3af/at" },
  { id: "af2",  label: "Class 2 (802.3af)",      portW: 7.0,  devW: 6.49,  std: "802.3af/at" },
  { id: "af3",  label: "Class 3 (802.3af)",      portW: 15.4, devW: 12.95, std: "802.3af/at" },
  { id: "at4",  label: "Class 4 (802.3at/PoE+)", portW: 30.0, devW: 25.5,  std: "802.3at" },
  { id: "bt5",  label: "Class 5 (802.3bt/4PPoE)",portW: 45.0, devW: 40.0,  std: "802.3bt" },
  { id: "bt6",  label: "Class 6 (802.3bt/4PPoE)",portW: 60.0, devW: 51.0,  std: "802.3bt" },
  { id: "bt7",  label: "Class 7 (802.3bt/4PPoE)",portW: 75.0, devW: 62.0,  std: "802.3bt" },
  { id: "bt8",  label: "Class 8 (802.3bt/PoE++)",portW: 90.0, devW: 71.3,  std: "802.3bt" },
];

type ClassEntry = { id: string; count: string; };

export default function PoEBudget() {
  const [switchPSU,  setSwitchPSU]  = useState("370");
  const [efficiency, setEfficiency] = useState("92");
  const [entries,    setEntries]    = useState<ClassEntry[]>(
    [{ id: "af3", count: "8" }, { id: "at4", count: "4" }]
  );

  type Result = {
    totalPortW: number; totalDevW: number; availableW: number;
    headroomW: number; headroomPct: number; ok: boolean;
    rows: { label: string; count: number; portW: number; devW: number; totalPort: number; totalDev: number; }[];
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function addEntry() {
    setEntries(prev => [...prev, { id: "af3", count: "1" }]);
  }
  function removeEntry(i: number) {
    setEntries(prev => prev.filter((_, idx) => idx !== i));
  }
  function updateEntry(i: number, field: "id" | "count", value: string) {
    setEntries(prev => prev.map((e, idx) => idx === i ? { ...e, [field]: value } : e));
  }

  function calculate() {
    setError(""); setResult(null);
    const psu = parseFloat(switchPSU);
    const eff = parseFloat(efficiency) / 100;
    if (!psu || psu <= 0) { setError("Switch PSU rating must be > 0 W."); return; }

    const availableW = psu * eff;
    const rows = entries.map(e => {
      const cls   = POE_CLASSES.find(c => c.id === e.id)!;
      const count = parseInt(e.count) || 0;
      return { label: cls.label, count, portW: cls.portW, devW: cls.devW, totalPort: cls.portW * count, totalDev: cls.devW * count };
    }).filter(r => r.count > 0);

    const totalPortW = rows.reduce((s, r) => s + r.totalPort, 0);
    const totalDevW  = rows.reduce((s, r) => s + r.totalDev,  0);
    const headroomW  = availableW - totalPortW;
    const headroomPct= (headroomW / availableW) * 100;

    setResult({ totalPortW, totalDevW, availableW, headroomW, headroomPct, ok: headroomW >= 0, rows });
  }

  return (
    <>
      <SiteMeta
        title="PoE Switch Power Budget Calculator — IEEE 802.3af/at/bt Classes"
        description="Calculate PoE switch power budget from device count and IEEE 802.3af/at/bt class mix. Port watts vs. device watts, PSU headroom, and over-budget warning."
        keywords="PoE power budget calculator, 802.3af at bt, PoE switch sizing, PoE++ Class 8, industrial PoE, network power planning"
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "PoE Switch Budget Calculator", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-sky-400/10 text-sky-400 border border-sky-400/20 shrink-0">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">PoE Switch Power Budget</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-sky-400/10 text-sky-400 border-sky-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm">IEEE 802.3af/at/bt (PoE/PoE+/PoE++) power budget — mix device classes, enter switch PSU rating, get port power draw, PSU headroom, and over-budget warning. IP cameras, wireless APs, VoIP, I/O modules.</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Switch PoE PSU Rating (W)</Label>
              <Input value={switchPSU} onChange={e => setSwitchPSU(e.target.value)} placeholder="e.g. 370 W" />
              <p className="text-xs text-muted-foreground">Total PoE power supply wattage (from switch datasheet)</p>
            </div>
            <div className="space-y-1.5">
              <Label>PSU Efficiency (%)</Label>
              <Input value={efficiency} onChange={e => setEfficiency(e.target.value)} placeholder="e.g. 92" />
              <p className="text-xs text-muted-foreground">Available port watts = PSU × efficiency</p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Connected Devices</p>
              <button onClick={addEntry} className="text-xs text-sky-400 hover:text-sky-300 font-mono font-bold">+ Add Device Type</button>
            </div>
            <div className="space-y-2">
              {entries.map((e, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={e.id} onChange={ev => updateEntry(i, "id", ev.target.value)}
                    className="col-span-9 h-9 rounded-lg border border-input bg-background px-3 text-sm">
                    {POE_CLASSES.map(c => (
                      <option key={c.id} value={c.id}>{c.label} — {c.portW}W port / {c.devW}W device</option>
                    ))}
                  </select>
                  <Input className="col-span-2 h-9 text-sm font-mono" value={e.count} onChange={ev => updateEntry(i, "count", ev.target.value)} placeholder="qty" />
                  <button onClick={() => removeEntry(i)} className="col-span-1 text-muted-foreground hover:text-red-400 text-sm">✕</button>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-sky-500 hover:bg-sky-400 text-black font-bold">
            Calculate PoE Budget
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className={`p-5 rounded-2xl border text-center ${result.ok ? result.headroomPct >= 20 ? "bg-emerald-400/10 border-emerald-400/30" : "bg-yellow-400/10 border-yellow-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <div className="flex items-center justify-center gap-2 mb-1">
                {result.ok ? <CheckCircle className={`w-5 h-5 ${result.headroomPct >= 20 ? "text-emerald-400" : "text-yellow-400"}`} /> : <XCircle className="w-5 h-5 text-red-400" />}
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                  {!result.ok ? "OVER BUDGET — reduce devices or upgrade PSU" : result.headroomPct < 20 ? "Marginal headroom — leave capacity for expansion" : "Budget OK"}
                </span>
              </div>
              <p className={`text-5xl font-mono font-bold ${result.ok ? result.headroomPct >= 20 ? "text-emerald-400" : "text-yellow-400" : "text-red-400"}`}>
                {result.headroomW.toFixed(0)} W
              </p>
              <p className="text-sm text-muted-foreground mt-1">Headroom = {result.availableW.toFixed(0)} W available − {result.totalPortW.toFixed(0)} W port draw ({result.headroomPct.toFixed(1)}%)</p>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className="text-xl font-mono font-bold">{result.availableW.toFixed(0)} W</p>
                <p className="text-xs text-muted-foreground mt-1">Available (PSU × eff.)</p>
              </div>
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className={`text-xl font-mono font-bold ${result.ok ? "text-foreground" : "text-red-400"}`}>{result.totalPortW.toFixed(0)} W</p>
                <p className="text-xs text-muted-foreground mt-1">Port draw (worst case)</p>
              </div>
              <div className="p-4 bg-card border border-border rounded-xl text-center">
                <p className="text-xl font-mono font-bold text-muted-foreground">{result.totalDevW.toFixed(0)} W</p>
                <p className="text-xs text-muted-foreground mt-1">Device draw (actual)</p>
              </div>
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Device Breakdown</p>
              {result.rows.map(r => (
                <div key={r.label} className="flex justify-between text-xs py-1.5 border-b border-border/40 last:border-0 gap-4">
                  <span className="text-muted-foreground">{r.count}× {r.label}</span>
                  <span className="font-mono">{r.totalPort.toFixed(0)} W port / {r.totalDev.toFixed(0)} W device</span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-sky-400/5 border border-sky-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-sky-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>IEEE 802.3af (PoE, 2003): max 15.4 W port / 12.95 W device. IEEE 802.3at (PoE+, 2009): max 30 W / 25.5 W. IEEE 802.3bt (PoE++, 2018): Type 3 = 60 W / 51 W; Type 4 = 90 W / 71.3 W (4-pair). PSU budget uses port (not device) watts because the switch guarantees port power regardless of device consumption. Maintain ≥ 20% headroom for thermal margin and future expansion.</p>
            </div>
            <SaveToProject
              tool="poe-budget"
              toolLabel="PoE Budget Calculator"
              inputs={{ switchPSU, efficiency, deviceCount: entries.length }}
              outputs={{ totalPortW: +result.totalPortW.toFixed(1), headroomW: +result.headroomW.toFixed(1), headroomPct: +result.headroomPct.toFixed(1), ok: result.ok }}
              resultSummary={`${result.totalPortW.toFixed(0)} W load · ${result.headroomPct.toFixed(0)}% headroom · ${result.ok ? "OK" : "OVERLOADED"}`}
            />
          </div>
        )}
      </div>
    </>
  );
}
