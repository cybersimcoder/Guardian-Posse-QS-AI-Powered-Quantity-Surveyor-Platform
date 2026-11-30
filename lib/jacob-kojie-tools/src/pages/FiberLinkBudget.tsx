import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CheckCircle, XCircle, Radio } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}fiber-link-budget`;

// Fiber types: [wavelength, attenuation dB/km, type label]
const FIBER_SPECS: Record<string, Record<string, { atten: number; label: string }>> = {
  "multimode_50_125": {
    "850":  { atten: 3.0,  label: "50/125 µm OM3/OM4 — 850 nm VCSEL (GbE, 10GbE)" },
    "1300": { atten: 1.0,  label: "50/125 µm OM3/OM4 — 1300 nm LED" },
  },
  "multimode_625_125": {
    "850":  { atten: 3.5,  label: "62.5/125 µm OM1/OM2 — 850 nm VCSEL" },
    "1300": { atten: 1.0,  label: "62.5/125 µm OM1/OM2 — 1300 nm LED" },
  },
  "singlemode_9_125": {
    "1310": { atten: 0.35, label: "9/125 µm OS2 — 1310 nm FP/DFB laser (typical campus/plant)" },
    "1550": { atten: 0.20, label: "9/125 µm OS2 — 1550 nm DFB laser (long-haul, DWDM)" },
  },
};

export default function FiberLinkBudget() {
  const [fiberType,  setFiberType]  = useState("singlemode_9_125");
  const [wavelength, setWavelength] = useState("1310");
  const [txPower,    setTxPower]    = useState("-5");
  const [rxSens,     setRxSens]     = useState("-23");
  const [distKm,     setDistKm]     = useState("2");
  const [connectors, setConnectors] = useState("4");
  const [splices,    setSplices]    = useState("2");
  const [connLoss,   setConnLoss]   = useState("0.5");
  const [spliceLoss, setSpliceLoss] = useState("0.1");
  const [systemMargin, setSystemMargin] = useState("3");

  type Result = {
    fiberLoss: number; connLoss: number; spliceLoss: number; totalLoss: number;
    powerBudget: number; margin: number; ok: boolean; maxDist: number;
    rxPower: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const spec = FIBER_SPECS[fiberType]?.[wavelength];
    if (!spec) { setError("Select a valid fiber type and wavelength combination."); return; }

    const tx  = parseFloat(txPower);
    const rx  = parseFloat(rxSens);
    const d   = parseFloat(distKm);
    const c   = parseInt(connectors) || 0;
    const s   = parseInt(splices)    || 0;
    const cl  = parseFloat(connLoss) || 0.5;
    const sl  = parseFloat(spliceLoss) || 0.1;
    const sm  = parseFloat(systemMargin) || 3;

    if (isNaN(tx))       { setError("Enter transmitter output power (dBm)."); return; }
    if (isNaN(rx))       { setError("Enter receiver sensitivity (dBm)."); return; }
    if (!d || d <= 0)    { setError("Distance must be > 0."); return; }

    const fiberLoss    = spec.atten * d;
    const connLossT    = c * cl;
    const spliceLossT  = s * sl;
    const totalLoss    = fiberLoss + connLossT + spliceLossT + sm;
    const powerBudget  = tx - rx;
    const margin       = powerBudget - totalLoss;
    const rxPower      = tx - fiberLoss - connLossT - spliceLossT;
    const maxDist      = (powerBudget - connLossT - spliceLossT - sm) / spec.atten;

    setResult({ fiberLoss, connLoss: connLossT, spliceLoss: spliceLossT, totalLoss, powerBudget, margin, ok: margin >= 0, maxDist, rxPower });
  }

  const availWavelengths = Object.keys(FIBER_SPECS[fiberType] || {});

  return (
    <>
      <SiteMeta
        title="Fiber Optic Link Budget Calculator — Power Margin, Max Distance"
        description="Calculate fiber optic link budget: transmitter power, receiver sensitivity, fiber attenuation, connector and splice losses → power margin and max distance. Industrial fiber design."
        keywords="fiber optic link budget calculator, optical power budget, fiber attenuation, dBm margin, single mode multimode, industrial fiber"
        canonical={canonical}
        jsonLd={{ "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Fiber Optic Link Budget Calculator", "applicationCategory": "Engineering", "url": canonical, "isAccessibleForFree": true }}
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-sky-400/10 text-sky-400 border border-sky-400/20 shrink-0">
            <Radio className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <h1 className="text-2xl font-display font-bold">Fiber Optic Link Budget</h1>
              <span className="text-[13px] font-mono uppercase tracking-widest border rounded-full px-2 py-0.5 bg-sky-400/10 text-sky-400 border-sky-400/20">Licensed Bundle</span>
            </div>
            <p className="text-muted-foreground text-sm">Calculates optical power budget, link margin, received power, and maximum distance for industrial fiber runs — single-mode and multimode at 850/1300/1310/1550 nm. ITU-T G.652 / IEC 61300 reference.</p>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Fiber Type</Label>
              <Select value={fiberType} onValueChange={t => { setFiberType(t); setWavelength(Object.keys(FIBER_SPECS[t] || {})[0]); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="singlemode_9_125">Single-mode 9/125 µm (OS1/OS2)</SelectItem>
                  <SelectItem value="multimode_50_125">Multimode 50/125 µm (OM3/OM4)</SelectItem>
                  <SelectItem value="multimode_625_125">Multimode 62.5/125 µm (OM1/OM2)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Wavelength (nm)</Label>
              <Select value={wavelength} onValueChange={setWavelength}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {availWavelengths.map(w => (
                    <SelectItem key={w} value={w}>{w} nm — {FIBER_SPECS[fiberType][w]?.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Transmitter Output Power (dBm)</Label>
              <Input value={txPower} onChange={e => setTxPower(e.target.value)} placeholder="e.g. -5 dBm" />
              <p className="text-xs text-muted-foreground">From transceiver datasheet (typical SFP: −8 to +3 dBm)</p>
            </div>
            <div className="space-y-1.5">
              <Label>Receiver Sensitivity (dBm)</Label>
              <Input value={rxSens} onChange={e => setRxSens(e.target.value)} placeholder="e.g. -23 dBm" />
              <p className="text-xs text-muted-foreground">Minimum received power for BER &lt; 10⁻¹²; from datasheet</p>
            </div>
            <div className="space-y-1.5">
              <Label>Fiber Distance (km)</Label>
              <Input value={distKm} onChange={e => setDistKm(e.target.value)} placeholder="e.g. 2" />
            </div>
            <div className="space-y-1.5">
              <Label>Number of Connectors (total, both ends)</Label>
              <Input value={connectors} onChange={e => setConnectors(e.target.value)} placeholder="e.g. 4 (2 per end)" />
            </div>
            <div className="space-y-1.5">
              <Label>Number of Splices</Label>
              <Input value={splices} onChange={e => setSplices(e.target.value)} placeholder="e.g. 2" />
            </div>
            <div className="space-y-1.5">
              <Label>Connector Loss (dB each)</Label>
              <Input value={connLoss} onChange={e => setConnLoss(e.target.value)} placeholder="0.5 dB (typical SC/LC)" />
            </div>
            <div className="space-y-1.5">
              <Label>Splice Loss (dB each)</Label>
              <Input value={spliceLoss} onChange={e => setSpliceLoss(e.target.value)} placeholder="0.1 dB (fusion splice)" />
            </div>
            <div className="space-y-1.5">
              <Label>System Margin (dB)</Label>
              <Input value={systemMargin} onChange={e => setSystemMargin(e.target.value)} placeholder="3 dB recommended" />
              <p className="text-xs text-muted-foreground">Safety margin for aging, temperature, fiber bend losses</p>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          <Button onClick={calculate} className="w-full bg-sky-500 hover:bg-sky-400 text-black font-bold">
            Calculate Link Budget
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className={`p-5 rounded-2xl border text-center ${result.ok ? "bg-emerald-400/10 border-emerald-400/30" : "bg-red-400/10 border-red-400/30"}`}>
              <div className="flex items-center justify-center gap-2 mb-1">
                {result.ok ? <CheckCircle className="w-5 h-5 text-emerald-400" /> : <XCircle className="w-5 h-5 text-red-400" />}
                <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                  {result.ok ? "Link budget — PASS" : "Insufficient margin — FAIL"}
                </span>
              </div>
              <p className={`text-5xl font-mono font-bold ${result.ok ? "text-emerald-400" : "text-red-400"}`}>{result.margin.toFixed(2)} dB</p>
              <p className="text-sm text-muted-foreground mt-1">Link Margin = Power Budget ({result.powerBudget.toFixed(1)} dB) − Total Loss ({result.totalLoss.toFixed(2)} dB)</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Power Budget",   value: `${result.powerBudget.toFixed(1)} dB`, note: "Tx − Rx sensitivity" },
                { label: "Fiber Loss",     value: `${result.fiberLoss.toFixed(2)} dB`,   note: `${distKm} km × ${FIBER_SPECS[fiberType]?.[wavelength]?.atten} dB/km` },
                { label: "Connector Loss", value: `${result.connLoss.toFixed(2)} dB`,    note: `${connectors} × ${connLoss} dB` },
                { label: "Splice Loss",    value: `${result.spliceLoss.toFixed(2)} dB`,  note: `${splices} × ${spliceLoss} dB` },
              ].map(r => (
                <div key={r.label} className="p-3 bg-card border border-border rounded-xl text-center">
                  <p className="text-lg font-mono font-bold">{r.value}</p>
                  <p className="text-[13px] text-muted-foreground/60">{r.note}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{r.label}</p>
                </div>
              ))}
            </div>

            <div className="bg-card border border-border rounded-2xl p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest border-b border-border pb-2">Link Budget Waterfall</p>
              {[
                { label: "Transmitter power",               value: `${parseFloat(txPower).toFixed(1)} dBm` },
                { label: "Fiber attenuation loss",          value: `−${result.fiberLoss.toFixed(2)} dB`, red: true },
                { label: "Connector loss (total)",          value: `−${result.connLoss.toFixed(2)} dB`,  red: true },
                { label: "Splice loss (total)",             value: `−${result.spliceLoss.toFixed(2)} dB`,red: true },
                { label: "Received power",                  value: `${result.rxPower.toFixed(2)} dBm` },
                { label: "Receiver sensitivity (min.)",     value: `${parseFloat(rxSens).toFixed(1)} dBm` },
                { label: "Link margin (before sys. margin)",value: `${(result.margin + parseFloat(systemMargin)).toFixed(2)} dB` },
                { label: "System margin (aging, bend)",     value: `−${parseFloat(systemMargin)} dB`, red: true },
                { label: "Net margin",                      value: `${result.margin.toFixed(2)} dB`, highlight: true },
              ].map(r => (
                <div key={r.label} className={`flex justify-between text-xs py-1.5 border-b border-border/40 last:border-0 ${r.highlight ? "font-bold" : ""}`}>
                  <span className={r.red ? "text-red-400" : "text-muted-foreground"}>{r.label}</span>
                  <span className={`font-mono font-semibold ${r.highlight ? (result.ok ? "text-emerald-400" : "text-red-400") : r.red ? "text-red-400" : "text-foreground"}`}>{r.value}</span>
                </div>
              ))}
            </div>

            <div className="p-4 bg-sky-400/5 border border-sky-400/20 rounded-xl text-xs text-muted-foreground">
              <p className="font-semibold text-sky-400 text-[13px] uppercase tracking-widest mb-1">Standard Reference</p>
              <p>Fiber attenuation per ITU-T G.652 (OS2 single-mode) and IEC 60793-2 (multimode). Connector loss per IEC 61300-3-4 (typical 0.3–0.5 dB). Fusion splice loss: 0.02–0.1 dB. Recommended minimum margin: 3 dB for industrial links (temperature variation, aging, field-made connectors). Max distance: {result.maxDist.toFixed(2)} km at current budget.</p>
            </div>
            <SaveToProject
              tool="fiber-link-budget"
              toolLabel="Fiber Link Budget Calculator"
              inputs={{ fiberType, wavelength, txPower, rxSens, distKm, connectors, splices, connLoss, spliceLoss, systemMargin }}
              outputs={{ rxPower_dBm: +result.rxPower.toFixed(2), margin_dB: +result.margin.toFixed(2), ok: result.ok, maxDist_km: +result.maxDist.toFixed(2) }}
              resultSummary={`${distKm} km · Margin ${result.margin.toFixed(1)} dB · ${result.ok ? "PASS" : "FAIL"}`}
            />
          </div>
        )}
      </div>
    </>
  );
}
