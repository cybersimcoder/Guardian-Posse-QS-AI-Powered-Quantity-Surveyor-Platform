import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, BatteryCharging, CheckCircle, XCircle, Award } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}ups-transfer-time`;

type UpsType = {
  id: string; label: string; transferMs: number; minMs: number; maxMs: number;
  description: string; iticZone: "no-interruption" | "ride-through" | "prohibited";
};

const UPS_TYPES: UpsType[] = [
  { id: "double_conv",   label: "Double Conversion (Online)",     transferMs: 0,   minMs: 0,  maxMs: 0,   description: "True online double-conversion. Input AC → DC → AC continuously. IT load sees 0 ms transfer — no break in conditioned power. IEC 62040-3 Class VFI.", iticZone: "no-interruption" },
  { id: "static_bypass", label: "Static Bypass (Line-Interactive)", transferMs: 4,   minMs: 2,  maxMs: 16,  description: "Transfers via static switch (SCR/IGBT) on utility failure. Transfer time typically 2–16 ms per IEC 62040-3 Class VI. Voltage sag occurs during transition.", iticZone: "ride-through" },
  { id: "online_interactive", label: "Online Interactive",        transferMs: 2,   minMs: 1,  maxMs: 4,   description: "Hybrid topology — inverter online but bypass preferred. Very short transfer time (1–4 ms). IEC 62040-3 Class VI with near-online performance.", iticZone: "ride-through" },
  { id: "offline",       label: "Offline / Standby",              transferMs: 20,  minMs: 10, maxMs: 30,  description: "Inverter off during normal operation, transfers on utility failure. Transfer time 10–30 ms. Not suitable for mission-critical IT loads that require ITIC zone A compliance.", iticZone: "prohibited" },
];

function iticRating(transferMs: number): { zone: string; color: string; desc: string } {
  if (transferMs === 0) return { zone: "Uninterruptible", color: "text-emerald-400", desc: "No transfer break. Voltage maintained continuously. All IT equipment compliant." };
  if (transferMs <= 8.33) return { zone: "Zone A — No Interruption", color: "text-emerald-400", desc: "Within one half-cycle (8.33 ms @ 60 Hz). ITIC curve allows this without equipment upset." };
  if (transferMs <= 16.7) return { zone: "Zone B — Ride-Through Required", color: "text-yellow-400", desc: "1–2 half-cycles. Sensitive IT equipment may reset. Verify server PSU hold-up time ≥ transfer time." };
  return { zone: "Zone C — Potentially Prohibited", color: "text-red-400", desc: "Transfer time exceeds 2 half-cycles. ITIC curve violation likely. Not suitable for mission-critical single-corded loads." };
}

type Result = {
  upsType: UpsType;
  transferMs: number;
  itic: ReturnType<typeof iticRating>;
  holdUpMs: number;
  bridgeSufficient: boolean;
  genTransferSec: number;
  battBridgeMin: number;
  voltageSagPct: number;
  recommendation: string;
};

export default function UPSTransferTime() {
  const [upsTypeId,    setUpsTypeId]    = useState("double_conv");
  const [customXfer,   setCustomXfer]   = useState("");
  const [itLoadKw,     setItLoadKw]     = useState("");
  const [battAh,       setBattAh]       = useState("");
  const [voltString,   setVoltString]   = useState("240");
  const [battEff,      setBattEff]      = useState("0.95");
  const [genStartSec,  setGenStartSec]  = useState("12");
  const [result,       setResult]       = useState<Result | null>(null);
  const [error,        setError]        = useState("");

  const VOLT_OPTIONS = [
    { id: "48",  label: "48V DC (telecom/small)" },
    { id: "120", label: "120V DC (mid-range)" },
    { id: "240", label: "240V DC (large 3-phase)" },
    { id: "480", label: "480V DC (utility-scale)" },
  ];

  function calculate() {
    setError(""); setResult(null);
    const upsType  = UPS_TYPES.find(u => u.id === upsTypeId)!;
    const load     = parseFloat(itLoadKw);
    const ah       = parseFloat(battAh);
    const volt     = parseFloat(voltString);
    const eff      = parseFloat(battEff);
    const genSec   = parseFloat(genStartSec) || 12;
    const xferMs   = customXfer ? parseFloat(customXfer) : upsType.transferMs;

    if (!load || load <= 0) { setError("Enter IT load in kW."); return; }
    if (!ah  || ah  <= 0) { setError("Enter battery capacity in Ah."); return; }
    if (eff  <= 0 || eff > 1) { setError("Battery efficiency must be 0.5–1.0."); return; }

    const battBridgeMin   = (ah * volt * eff) / (load * 1000) * 60;
    const holdUpMs        = battBridgeMin * 60 * 1000;
    const bridgeSufficient = holdUpMs >= (genSec * 1000);
    const itic            = iticRating(xferMs);
    const voltageSagPct   = upsType.id === "double_conv" ? 0 : upsType.id === "offline" ? 30 : 5;

    let recommendation = "";
    if (upsType.id === "double_conv") {
      recommendation = "Double-conversion provides zero-break transfer. Ideal for Tier III/IV facilities and sensitive IT loads. Ensure UPS is sized for long-term battery runtime, not just transfer time.";
    } else if (xferMs <= 8.33) {
      recommendation = "Transfer time is within one AC half-cycle. Most enterprise server PSUs tolerate this without a reset (typical PSU hold-up time is 16–20 ms). Verify with PSU specifications for critical single-corded loads.";
    } else if (xferMs <= 16.7) {
      recommendation = "Transfer time spans 1–2 AC half-cycles. Server PSUs with ≥20 ms hold-up time will ride through successfully. Single-corded servers and edge devices may reset — consider dual-corded power supplies or online UPS.";
    } else {
      recommendation = "Transfer time exceeds 2 AC half-cycles. High risk of IT equipment reset or data corruption on utility failure. Upgrade to static-switch or online double-conversion UPS for mission-critical loads.";
    }

    if (!bridgeSufficient) {
      recommendation += ` ⚠ Battery bridge time (${battBridgeMin.toFixed(1)} min) may be insufficient for generator start + transfer (${genSec}s ATS). Increase battery capacity or reduce generator start time.`;
    }

    setResult({ upsType, transferMs: xferMs, itic, holdUpMs, bridgeSufficient, genTransferSec: genSec, battBridgeMin, voltageSagPct, recommendation });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "SoftwareApplication", "name": "UPS Transfer Time & Ride-Through Calculator", "applicationCategory": "UtilitiesApplication", "operatingSystem": "Any", "url": canonical, "description": "Calculate UPS transfer time, ITIC/CBEMA curve compliance, battery ride-through, and generator bridge time for data center L4 commissioning.", "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" } },
      { "@type": "BreadcrumbList", "itemListElement": [{ "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" }, { "@type": "ListItem", "position": 2, "name": "UPS Transfer Time", "item": canonical }] },
      { "@type": "FAQPage", "mainEntity": [
        { "@type": "Question", "name": "What is the ITIC curve and why does it matter for UPS selection?", "acceptedAnswer": { "@type": "Answer", "text": "The ITIC (Information Technology Industry Council) curve defines voltage tolerance envelopes for IT equipment. Zone A (no interruption) covers disturbances shorter than one AC half-cycle (8.33 ms at 60 Hz). Double-conversion UPS systems provide 0 ms transfer and fully comply. Static bypass systems transferring in 2–16 ms fall in the ride-through zone — most enterprise server PSUs tolerate this, but single-corded edge devices may not." } },
        { "@type": "Question", "name": "How long must a UPS battery bridge the load during generator start?", "acceptedAnswer": { "@type": "Answer", "text": "A typical emergency standby generator requires 10–30 seconds from utility failure to ready-to-accept-load status (cranking + warm-up + ATS closure). Most modern generators are set for 10–15 second delay with auto-transfer. UPS batteries must bridge the full generator start time plus ATS transfer time. Industry standard is to size for a minimum 15 minutes of runtime as margin." } },
      ]},
    ],
  };

  return (
    <>
      <SiteMeta
        title="UPS Transfer Time & Ride-Through Calculator — ITIC Curve | Kojie"
        description="Calculate UPS transfer time, ITIC/CBEMA compliance, battery bridge time, and generator start window for data center L4 commissioning — free, no login."
        keywords="UPS transfer time, ITIC curve compliance, CBEMA curve, UPS ride-through, battery bridge time, double conversion UPS, static bypass transfer"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <BatteryCharging className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            UPS Transfer Time &<br />
            <span className="text-primary">Ride-Through</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Commissioning Level 4 — Integrated Systems Testing. Checks UPS transfer time against the ITIC/CBEMA curve,
            verifies battery bridge time covers generator start, and flags risks to IT load continuity.
          </p>
        </div>

        <div className="rounded-xl border border-orange-500/20 bg-orange-500/5 px-4 py-3 text-xs text-muted-foreground mb-5 flex gap-2">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-400" />
          <span>L4 Integrated Testing: When utility fails, the ATS must fire and generator must accept load before batteries are depleted. This tool verifies the transfer chain holds — UPS → battery bridge → generator ready.</span>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">UPS Type</Label>
            <select className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              value={upsTypeId} onChange={e => setUpsTypeId(e.target.value)}>
              {UPS_TYPES.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
            <p className="text-[10px] text-muted-foreground mt-1">{UPS_TYPES.find(u => u.id === upsTypeId)?.description}</p>
          </div>

          {upsTypeId !== "double_conv" && (
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Actual Transfer Time (ms) — override</Label>
              <Input type="number" min="0" max="100" step="0.5" placeholder={`Default: ${UPS_TYPES.find(u => u.id === upsTypeId)?.transferMs} ms`}
                value={customXfer} onChange={e => setCustomXfer(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">From UPS commissioning test report or manufacturer spec sheet.</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">IT Load (kW)</Label>
              <Input type="number" min="1" step="any" placeholder="e.g. 500"
                value={itLoadKw} onChange={e => setItLoadKw(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Battery Capacity (Ah)</Label>
              <Input type="number" min="1" step="any" placeholder="e.g. 200"
                value={battAh} onChange={e => setBattAh(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">DC Voltage String</Label>
              <select className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                value={voltString} onChange={e => setVoltString(e.target.value)}>
                {VOLT_OPTIONS.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Battery Efficiency</Label>
              <Input type="number" min="0.5" max="1" step="0.01" placeholder="0.95"
                value={battEff} onChange={e => setBattEff(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">VRLA ≈ 0.95, Li-ion ≈ 0.97</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Generator Start + ATS (sec)</Label>
              <Input type="number" min="5" max="120" step="1" placeholder="12"
                value={genStartSec} onChange={e => setGenStartSec(e.target.value)} />
              <p className="text-[10px] text-muted-foreground mt-1">Typical: 10–15 s for diesel ATS.</p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Assess Transfer & Ride-Through →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className={`rounded-2xl border px-6 py-5 ${result.itic.color === "text-emerald-400" ? "border-emerald-400/30 bg-emerald-400/10" : result.itic.color === "text-yellow-400" ? "border-yellow-400/30 bg-yellow-400/10" : "border-red-400/30 bg-red-400/10"}`}>
              <p className="text-xs font-mono uppercase tracking-widest mb-3 text-muted-foreground">ITIC / CBEMA Compliance</p>
              <div className="flex flex-wrap gap-8">
                <Stat label="Transfer time" value={result.transferMs === 0 ? "0 ms" : `${result.transferMs} ms`} primary />
                <Stat label="ITIC zone" value={result.itic.zone.split(" — ")[0]} />
                <Stat label="Voltage sag" value={result.voltageSagPct === 0 ? "None" : `~${result.voltageSagPct}%`} />
              </div>
              <p className={`text-xs mt-3 ${result.itic.color}`}>{result.itic.desc}</p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Battery Bridge Assessment</p>
              <Row label="Battery bridge time" value={`${result.battBridgeMin.toFixed(1)} min (${(result.battBridgeMin * 60).toFixed(0)} sec)`} />
              <Row label="Generator start window" value={`${result.genTransferSec} sec required`} />
              <Row label="Bridge adequate?" value={result.bridgeSufficient ? "✓ Yes — covers generator start" : "✗ No — battery may exhaust before generator ready"} highlight />
              {!result.bridgeSufficient && (
                <Row label="Bridge shortfall" value={`${((result.genTransferSec / 60) - result.battBridgeMin).toFixed(1)} min gap — increase battery Ah`} />
              )}
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Engineering Recommendation</p>
              <p className="text-sm text-foreground leading-relaxed">{result.recommendation}</p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-2">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Transfer Chain Summary</p>
              {[
                { label: "Utility failure detected", time: "0 ms", ok: true },
                { label: "UPS transfers to battery", time: result.transferMs === 0 ? "0 ms (continuous)" : `${result.transferMs} ms`, ok: result.itic.color !== "text-red-400" },
                { label: "IT load on battery", time: "Running", ok: result.bridgeSufficient },
                { label: "Generator starts + ATS closes", time: `${result.genTransferSec} sec`, ok: result.bridgeSufficient },
                { label: "Load transferred to generator", time: `~${result.genTransferSec + 2} sec`, ok: result.bridgeSufficient },
              ].map(item => (
                <div key={item.label} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    {item.ok ? <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />}
                    <span className="text-muted-foreground">{item.label}</span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-foreground">{item.time}</span>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              ITIC curve compliance per IEEE 1346-1998 / CBEMA. Transfer times from IEC 62040-3. Battery runtime formula: t(min) = (Ah × V × η) ÷ (kW × 1000) × 60. Verify PSU hold-up time from server manufacturer spec sheet — most enterprise PSUs: 16–20 ms at full load.
            </div>
            <div className="rounded-xl border border-secondary/20 bg-secondary/5 px-4 py-3 text-xs text-muted-foreground flex items-start gap-2.5">
              <Award className="w-3.5 h-3.5 mt-0.5 shrink-0 text-secondary" />
              <span>Process flow methodology contributed by <span className="text-foreground font-semibold">Amir Olajuwon</span>, CPMP · LEED CIPP US — Integrated Infrastructure &amp; Data Center Systems SME.</span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Stat({ label, value, primary }: { label: string; value: string; primary?: boolean }) {
  return (
    <div>
      <div className={`text-xl font-bold ${primary ? "text-primary" : "text-foreground"}`}>{value}</div>
      <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={highlight ? "font-semibold text-primary" : "font-semibold text-foreground"}>{value}</span>
    </div>
  );
}
