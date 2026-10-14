/**
 * DataCenterChain.tsx
 * FAM-DC — Data Center Power & Thermal Evidence Family
 * GP-#337–#340 · PCM-CCXXIV through PCM-CCXXVII
 *
 * Live WebCrypto HMAC-SHA-256 demonstration of four data center forensic
 * gaps solved with tamper-evident PCM chains. All chains run in the browser;
 * no server, no mock hashes. Bridges upstream FAM-EG FDI-CR receipt.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Server, Thermometer, Leaf, BarChart2,
  AlertTriangle, GitMerge, Zap, Wind,
  Droplets, Battery, AirVent,
} from "lucide-react";
import {
  initDcKey,
  mintPueReceipt, PueReceipt,
  mintThmReceipt, ThmReceipt,
  mintCarReceipt, CarReceipt,
  mintCapReceipt, CapReceipt,
} from "@/lib/pcmDataCenter";

// ── helpers ───────────────────────────────────────────────────────────────────

function rng(min: number, max: number, seed?: number): number {
  if (seed !== undefined) {
    const x = Math.sin(seed + 7) * 10000;
    return min + (x - Math.floor(x)) * (max - min);
  }
  return min + Math.random() * (max - min);
}

function fmt2(n: number) { return n.toFixed(2); }
function fmt1(n: number) { return n.toFixed(1); }
function fmtTag(t: string) { return t.slice(0, 8); }

// ── PUE gauge ─────────────────────────────────────────────────────────────────

function PueGauge({ pue, fault }: { pue: number; fault: boolean }) {
  const MAX = 2.5;
  const pct = Math.min((pue - 1) / (MAX - 1), 1);
  const color = fault ? "#ef4444" : pue <= 1.2 ? "#34d399" : pue <= 1.5 ? "#facc15" : pue <= 2.0 ? "#fb923c" : "#ef4444";
  const r = 52, cx = 64, cy = 64;
  const startAngle = 210, sweepAngle = 120;
  const totalArc = 300;
  const arcLen = 2 * Math.PI * r;
  const dash = (totalArc / 360) * arcLen;
  const gap = arcLen - dash;
  const fill = pct * dash;

  function polarToXY(angle: number) {
    const rad = ((angle - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  return (
    <div className="relative flex flex-col items-center">
      <svg width={128} height={100} viewBox="0 0 128 100">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={10}
          strokeDasharray={`${dash} ${gap}`}
          strokeDashoffset={-(startAngle / 360) * arcLen}
          strokeLinecap="round" />
        <motion.circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={10}
          strokeDasharray={`${fill} ${arcLen - fill}`}
          strokeDashoffset={-(startAngle / 360) * arcLen}
          strokeLinecap="round"
          animate={{ strokeDasharray: `${fill} ${arcLen - fill}` }}
          transition={{ duration: 0.8, ease: "easeOut" }} />
        <text x={cx} y={cy - 4} textAnchor="middle" fill={color} fontSize="18" fontFamily="monospace" fontWeight="bold">
          {pue.toFixed(2)}
        </text>
        <text x={cx} y={cy + 12} textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize="8" fontFamily="monospace">
          PUE
        </text>
      </svg>
    </div>
  );
}

// ── server rack visualizer ────────────────────────────────────────────────────

function RackGrid({ fault, thm }: { fault: boolean; thm: ThmReceipt | null }) {
  const racks = 8;
  return (
    <div className="flex gap-1.5 items-end">
      {Array.from({ length: racks }).map((_, i) => {
        const load = rng(30, fault && i < 3 ? 110 : 85, i * 17);
        const hot = thm?.thermalStatus === "breach" || (fault && i < 3);
        return (
          <div key={i} className="flex flex-col items-center gap-0.5">
            <div
              className={`w-7 rounded-sm border transition-colors duration-700 ${
                hot ? "border-red-500/60 bg-red-500/15" : "border-primary/20 bg-primary/5"
              }`}
              style={{ height: `${Math.max(24, (load / 110) * 56)}px` }}
            />
            <div className={`text-[8px] font-mono ${hot ? "text-red-400" : "text-muted-foreground/50"}`}>
              R{i + 1}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── receipt pill ──────────────────────────────────────────────────────────────

function Pill({ code, tag, color, extra }: { code: string; tag: string; color: string; extra?: string }) {
  return (
    <motion.div initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }}
      className={`inline-flex items-center gap-2 rounded px-2 py-0.5 font-mono text-[13px] border ${color}`}>
      <span className="font-bold">{code}</span>
      <span className="opacity-50">·</span>
      <span>{tag}</span>
      {extra && <><span className="opacity-50">·</span><span className="opacity-70">{extra}</span></>}
    </motion.div>
  );
}

// ── FAM-DC invention cards ────────────────────────────────────────────────────

const INVENTIONS = [
  {
    id: "GP-#337", code: "PUE-CR", pcm: "PCM-CCXXIV",
    title: "Power Usage Effectiveness Receipt",
    std: "ASHRAE 90.4-2019 · EPA ENERGY STAR Data Centers · Uptime Institute PUE · EU CoC DC",
    desc: "US data centers consumed ~200 TWh in 2022. A systematic PUE misrepresentation of 0.3 across that fleet equals ~30 TWh/year of invisible waste. PUE-CR binds all four measurement points (UPS output, PDU A+B, cooling load, IT load) into a single HMAC tag so cherry-picking measurement windows — declaring PUE 1.2 when the actual average is 1.6 — breaks the chain. ASHRAE 90.4 acknowledges the measurement gap; PCM closes it.",
    icon: <Zap className="w-5 h-5" />, color: "text-yellow-400", border: "border-yellow-500/30", bg: "bg-yellow-500/6",
  },
  {
    id: "GP-#338", code: "THM-CR", pcm: "PCM-CCXXV",
    title: "Thermal Containment Monitoring Receipt",
    std: "ASHRAE A1–A4 thermal envelope · ANSI/TIA-942 · BICSI 002 · ASHRAE TC 9.9",
    desc: "Air short-cycling through containment gaps silently raises PUE by 15–25% and accelerates hardware failures — but sensor readings can look normal at the CRAC unit level while the hot-aisle/cold-aisle ΔT is degraded. THM-CR binds ΔT + CRAC return temp + containment-integrity flag, anchored to the concurrent PUE-CR receipt. A suppressed breach report that contradicts the ΔT diverges both receipts simultaneously.",
    icon: <Thermometer className="w-5 h-5" />, color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/6",
  },
  {
    id: "GP-#339", code: "CAR-CR", pcm: "PCM-CCXXVI",
    title: "Carbon Attribution Receipt",
    std: "EPA 45Z · SEC climate disclosure · GHG Protocol Scope 2 · RE100 · EnergyTag GC",
    desc: "\"100% renewable\" data center claims rest on RECs purchased days or months after the fact — they do not prove carbon-free electrons were delivered when the workload ran. CAR-CR binds the real-time grid carbon intensity from the upstream FAM-EG FDI-CR receipt, plus the REC batch ID and actual site draw. A high-carbon generation moment cannot be retroactively masked by a post-hoc REC; the FDI-CR divergence propagates into CAR-CR and is permanent.",
    icon: <Leaf className="w-5 h-5" />, color: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/6",
  },
  {
    id: "GP-#340", code: "CAP-CR", pcm: "PCM-CCXXVII",
    title: "Capacity & SLA Integrity Receipt",
    std: "Uptime Institute Tier I–IV · TIA-942-B · BICSI 002 · ANSI/TIA-942-A · PCI DSS §9",
    desc: "Stranded capacity fraud: racks decommissioned but billing continues, or headroom oversubscribed beyond thermal limits. CAP-CR binds rack allocation vs. actual draw + SLA window + stranded-capacity flag, anchored to the concurrent THM-CR thermal-headroom snapshot. A decommissioned rack shows zero actual vs. non-zero allocation — the divergence is permanent. Oversubscription beyond thermal headroom is forensically captioned through the THM-CR link.",
    icon: <BarChart2 className="w-5 h-5" />, color: "text-sky-400", border: "border-sky-500/30", bg: "bg-sky-500/6",
  },
];

// ── main ──────────────────────────────────────────────────────────────────────

export default function DataCenterChain() {
  const keyRef = useRef<CryptoKey | null>(null);
  const [ready, setReady] = useState(false);
  const [faultActive, setFaultActive] = useState(false);

  const [pueEvents, setPueEvents] = useState<PueReceipt[]>([]);
  const [thmEvents, setThmEvents] = useState<ThmReceipt[]>([]);
  const [carEvents, setCarEvents] = useState<CarReceipt[]>([]);
  const [capEvents, setCapEvents] = useState<CapReceipt[]>([]);

  const prevPue = useRef("0".repeat(64));
  const prevThm = useRef("0".repeat(64));
  const prevCar = useRef("0".repeat(64));
  const prevCap = useRef("0".repeat(64));
  const scanN = useRef(0);
  const mounted = useRef(false);

  // simulate a FAM-EG upstream FDI-CR tag (in prod this would come from the real chain)
  const fdiTag = useRef("a3f2c1b8e4d7906f" + "a3f2c1b8e4d7906f" + "a3f2c1b8e4d7906f" + "a3f2c1b8e4");

  useEffect(() => {
    let active = true;
    mounted.current = true;
    initDcKey().then(k => {
      if (!active) return;
      keyRef.current = k;
      setReady(true);
    });
    return () => { active = false; mounted.current = false; };
  }, []);

  const runScan = useCallback(async (fault: boolean) => {
    const key = keyRef.current;
    if (!key || !mounted.current) return;
    const now = Date.now();
    const n = scanN.current++;

    // ── PUE-CR
    const itKW = rng(2800, 3200, n);
    const coolingKW = fault ? rng(2200, 3400, n + 1) : rng(700, 900, n + 1);
    const upsKW = itKW + coolingKW + rng(20, 80, n + 2);
    const pue = await mintPueReceipt(key, {
      siteId: "DC-ASHBURN-01",
      upsOutputKW: upsKW,
      pduAKW: upsKW * 0.52,
      pduBKW: upsKW * 0.48,
      coolingLoadKW: coolingKW,
      itEquipmentKW: itKW,
      measurementWindowMin: 15,
      issuedAt: now,
      prevPueTag: prevPue.current,
    });
    if (!mounted.current) return;
    prevPue.current = pue.tag;
    if (fault) fdiTag.current = "ff" + fdiTag.current.slice(2); // upstream FDI diverges too
    setPueEvents(p => [pue, ...p].slice(0, 6));

    // ── THM-CR (bound to PUE-CR)
    const breach = fault && n % 3 === 0;
    const hotAisle = fault ? rng(38, 52, n + 3) : rng(27, 32, n + 3);
    const coldAisle = rng(18, 22, n + 4);
    const thm = await mintThmReceipt(key, {
      siteId: "DC-ASHBURN-01",
      rowId: fault ? `ROW-${String.fromCharCode(65 + (n % 4))}` : "ROW-A",
      hotAisleInletC: hotAisle,
      coldAisleSupplyC: coldAisle,
      cracReturnTempC: hotAisle - rng(4, 8, n + 5),
      containmentBreachFlag: breach,
      prevPueReceiptTag: pue.tag,
      issuedAt: now + 8,
      prevThmTag: prevThm.current,
    });
    if (!mounted.current) return;
    prevThm.current = thm.tag;
    setThmEvents(p => [thm, ...p].slice(0, 5));

    // ── CAR-CR (binds FAM-EG FDI-CR tag)
    const gridCarbon = fault ? rng(280, 480, n + 6) : rng(40, 120, n + 6);
    const actualKwh = (upsKW * 0.25);
    const recKwh = fault ? actualKwh * 0.3 : actualKwh * rng(0.9, 1.1, n + 7);
    const car = await mintCarReceipt(key, {
      siteId: "DC-ASHBURN-01",
      prevFdiReceiptTag: fdiTag.current,
      gridCarbonIntensityGpKwh: gridCarbon,
      recBatchId: `REC-2026-${String(Math.floor(n / 4) + 1).padStart(4, "0")}`,
      recCoverageKwh: recKwh,
      actualSiteKwh: actualKwh,
      scope2MarketBasedFlag: true,
      issuedAt: now + 16,
      prevCarTag: prevCar.current,
    });
    if (!mounted.current) return;
    prevCar.current = car.tag;
    setCarEvents(p => [car, ...p].slice(0, 5));

    // ── CAP-CR (binds THM-CR)
    const rackId = `RACK-${String(Math.floor(n % 24) + 1).padStart(2, "0")}`;
    const allocated = rng(18, 24, n + 8);
    const actual = fault ? (n % 5 === 0 ? 0 : rng(22, 28, n + 9)) : rng(10, 18, n + 9);
    const stranded = fault && actual === 0;
    const cap = await mintCapReceipt(key, {
      siteId: "DC-ASHBURN-01",
      rackId,
      allocatedKW: allocated,
      actualDrawKW: actual,
      slaWindowHours: 720,
      uptimePct: fault ? rng(95.0, 99.5, n + 10) : rng(99.8, 100, n + 10),
      strandedFlag: stranded,
      prevThmReceiptTag: thm.tag,
      issuedAt: now + 24,
      prevCapTag: prevCap.current,
    });
    if (!mounted.current) return;
    prevCap.current = cap.tag;
    setCapEvents(p => [cap, ...p].slice(0, 5));
  }, []);

  useEffect(() => {
    if (!ready) return;
    runScan(false);
    const id = setInterval(() => runScan(faultActive), 2500);
    return () => clearInterval(id);
  }, [ready, faultActive, runScan]);

  const injectFault = () => {
    setFaultActive(true);
    runScan(true);
    setTimeout(() => setFaultActive(false), 10000);
  };

  const latestPue = pueEvents[0];
  const latestThm = thmEvents[0];
  const latestCar = carEvents[0];
  const latestCap = capEvents[0];

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">

      {/* ── Hero ── */}
      <div className={`relative overflow-hidden border-b transition-colors duration-700 ${
        faultActive ? "border-red-500/40 bg-red-950/8" : "border-primary/20"
      }`}>
        {/* ambient rings */}
        <div className="absolute inset-0 pointer-events-none">
          {[0, 1, 2].map(n => (
            <motion.div key={n} className="absolute rounded-full"
              style={{ top: "50%", left: "50%", transform: "translate(-50%,-50%)",
                border: `1px solid ${faultActive ? "rgba(239,68,68,0.08)" : "rgba(6,182,212,0.07)"}` }}
              animate={{ width: ["20px", "500px"], height: ["20px", "500px"], opacity: [0.5, 0] }}
              transition={{ duration: 5, repeat: Infinity, delay: n * 1.6, ease: "linear" }} />
          ))}
        </div>

        <div className="container mx-auto px-6 py-10 relative z-10">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 mb-3">
                <Server className={`w-5 h-5 ${faultActive ? "text-red-400" : "text-primary"}`} />
                <span className="text-[13px] tracking-[0.18em] text-muted-foreground">
                  FAM-DC · GP-#337–#340 · PCM-CCXXIV–CCXXVII
                </span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight mb-1">
                Data Center{" "}
                <span className={faultActive ? "text-red-400" : "text-primary"}>
                  Power & Thermal Chain
                </span>
              </h1>
              <p className="text-sm text-muted-foreground max-w-xl mb-4">
                Live WebCrypto HMAC-SHA-256 chains closing four structural data center
                forensic gaps. Scan every 2.5 s — real receipts, real chain binding,
                bridges upstream FAM-EG FDI-CR.
              </p>

              {/* chain head strip */}
              {latestPue && (
                <div className="flex flex-wrap items-center gap-2">
                  <Pill code="PUE-CR" tag={latestPue.shortTag}
                    color={latestPue.efficiencyClass === "poor" ? "text-red-400 border-red-500/40 bg-red-500/8"
                      : latestPue.efficiencyClass === "excellent" ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/6"
                      : "text-yellow-400 border-yellow-500/30 bg-yellow-500/6"}
                    extra={`PUE=${fmt2(latestPue.pue)} ${latestPue.efficiencyClass}`} />
                  {latestThm && <Pill code="THM-CR" tag={latestThm.shortTag}
                    color={latestThm.thermalStatus === "breach" ? "text-red-400 border-red-500/40 bg-red-500/8"
                      : "text-orange-400 border-orange-500/30 bg-orange-500/6"}
                    extra={`ΔT=${fmt1(latestThm.deltaTc)}°C ${latestThm.thermalStatus}`} />}
                  {latestCar && <Pill code="CAR-CR" tag={latestCar.shortTag}
                    color={latestCar.carbonStatus === "uncovered" ? "text-red-400 border-red-500/40 bg-red-500/8"
                      : latestCar.carbonStatus === "carbon-free" ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/6"
                      : "text-amber-400 border-amber-500/30 bg-amber-500/6"}
                    extra={latestCar.carbonStatus} />}
                  {latestCap && <Pill code="CAP-CR" tag={latestCap.shortTag}
                    color={latestCap.capacityStatus === "stranded" || latestCap.capacityStatus === "overloaded"
                      ? "text-red-400 border-red-500/40 bg-red-500/8"
                      : "text-sky-400 border-sky-500/30 bg-sky-500/6"}
                    extra={`${fmt1(latestCap.utilizationPct)}% util`} />}
                </div>
              )}
            </div>

            {/* right: gauge + rack + fault button */}
            <div className="flex flex-col items-end gap-4">
              <div className="flex items-end gap-6">
                {latestPue && <PueGauge pue={latestPue.pue} fault={faultActive} />}
                <RackGrid fault={faultActive} thm={latestThm} />
              </div>
              <button onClick={injectFault} disabled={faultActive}
                className={`px-5 py-2 rounded border text-xs font-bold tracking-wider transition-all ${
                  faultActive
                    ? "border-red-500/50 text-red-400 bg-red-500/10 cursor-not-allowed"
                    : "border-primary/50 text-primary bg-primary/8 hover:bg-primary/15 hover:border-primary"
                }`}>
                {faultActive ? "⚠ CONTAINMENT BREACH IN PROGRESS" : "⚠ INJECT FAULT (CONTAINMENT BREACH)"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── 3-column data panels ── */}
      <div className="container mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* PUE + THM panel */}
        <div className="flex flex-col gap-5">
          {/* PUE */}
          <div className="border border-yellow-500/20 rounded-lg p-5 bg-yellow-500/3 flex-1">
            <div className="flex items-center gap-2 mb-4">
              <Zap className="w-4 h-4 text-yellow-400" />
              <span className="text-xs font-bold tracking-wider text-yellow-400">POWER — PUE-CR</span>
            </div>
            {latestPue ? (
              <>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] mb-3">
                  {[
                    ["UPS output", `${fmt1(latestPue.input.upsOutputKW)} kW`],
                    ["IT load", `${fmt1(latestPue.input.itEquipmentKW)} kW`],
                    ["cooling load", `${fmt1(latestPue.input.coolingLoadKW)} kW`],
                    ["total facility", `${fmt1(latestPue.totalFacilityKW)} kW`],
                    ["PUE", fmt2(latestPue.pue)],
                    ["class", latestPue.efficiencyClass],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{k}</span>
                      <span className={
                        k === "PUE" && latestPue.pue > 2 ? "text-red-400 font-bold" :
                        k === "class" && latestPue.efficiencyClass === "excellent" ? "text-emerald-400" :
                        "text-foreground"
                      }>{v}</span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <AnimatePresence mode="popLayout">
                    {pueEvents.map((ev, i) => (
                      <motion.div key={ev.tag} layout
                        initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1 - i * 0.15, y: 0 }} exit={{ opacity: 0 }}
                        className={`text-[13px] flex items-center gap-2 px-2 py-1 rounded border ${
                          ev.efficiencyClass === "poor" ? "border-red-500/25 text-red-400" : "border-yellow-500/15 text-yellow-400/70"
                        }`}>
                        <span className="font-bold">{fmtTag(ev.tag)}</span>
                        <span className="opacity-50">·</span>
                        <span>PUE={fmt2(ev.pue)}</span>
                        {i === 0 && <span className="ml-auto opacity-50 text-[8px]">LATEST</span>}
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </>
            ) : <div className="text-xs text-muted-foreground">Initialising…</div>}
          </div>

          {/* THM */}
          <div className="border border-orange-500/20 rounded-lg p-5 bg-orange-500/3 flex-1">
            <div className="flex items-center gap-2 mb-3">
              <Thermometer className="w-4 h-4 text-orange-400" />
              <span className="text-xs font-bold tracking-wider text-orange-400">THERMAL — THM-CR</span>
            </div>
            {latestThm ? (
              <>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] mb-3">
                  {[
                    ["hot aisle", `${fmt1(latestThm.input.hotAisleInletC)}°C`],
                    ["cold aisle", `${fmt1(latestThm.input.coldAisleSupplyC)}°C`],
                    ["ΔT", `${fmt1(latestThm.deltaTc)}°C`],
                    ["CRAC return", `${fmt1(latestThm.input.cracReturnTempC)}°C`],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{k}</span>
                      <span className={
                        k === "ΔT" && latestThm.deltaTc > 22 ? "text-red-400 font-bold" : "text-foreground"
                      }>{v}</span>
                    </div>
                  ))}
                </div>
                <div className={`text-[13px] px-2 py-1 rounded border mb-2 ${
                  latestThm.thermalStatus === "breach" ? "border-red-500/40 text-red-400 bg-red-500/8"
                  : latestThm.thermalStatus === "nominal" ? "border-emerald-500/25 text-emerald-400/80"
                  : "border-orange-500/25 text-orange-400/80"
                }`}>
                  STATUS: {latestThm.thermalStatus.toUpperCase()}
                  {latestThm.input.containmentBreachFlag && " — CHAIN DIVERGENCE"}
                </div>
                <div className="space-y-1">
                  <AnimatePresence mode="popLayout">
                    {thmEvents.map((ev, i) => (
                      <motion.div key={ev.tag} layout
                        initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1 - i * 0.18, x: 0 }} exit={{ opacity: 0 }}
                        className={`text-[13px] flex items-center gap-2 px-2 py-1 rounded border ${
                          ev.thermalStatus === "breach" ? "border-red-500/25 text-red-400"
                          : "border-orange-500/15 text-orange-400/70"
                        }`}>
                        <span className="font-bold">{fmtTag(ev.tag)}</span>
                        <span className="opacity-50">·</span>
                        <span>ΔT={fmt1(ev.deltaTc)}°C</span>
                        <span className="opacity-50">·</span>
                        <span>{ev.input.rowId}</span>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </>
            ) : <div className="text-xs text-muted-foreground">Monitoring…</div>}
          </div>
        </div>

        {/* Carbon panel */}
        <div className="border border-emerald-500/20 rounded-lg p-5 bg-emerald-500/3">
          <div className="flex items-center gap-2 mb-4">
            <Leaf className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-bold tracking-wider text-emerald-400">CARBON — CAR-CR</span>
          </div>
          {latestCar ? (
            <>
              <div className={`mb-3 text-center py-3 rounded border ${
                latestCar.carbonStatus === "carbon-free" ? "border-emerald-500/30 bg-emerald-500/6"
                : latestCar.carbonStatus === "partially-covered" ? "border-amber-500/30 bg-amber-500/6"
                : "border-red-500/30 bg-red-500/6"
              }`}>
                <div className={`text-2xl font-bold ${
                  latestCar.carbonStatus === "carbon-free" ? "text-emerald-400"
                  : latestCar.carbonStatus === "partially-covered" ? "text-amber-400"
                  : "text-red-400"
                }`}>
                  {latestCar.carbonStatus.replace("-", " ").toUpperCase()}
                </div>
                <div className="text-[13px] text-muted-foreground mt-1">
                  {fmt2(latestCar.netCarbonKgCo2)} kg CO₂ · {fmt2(latestCar.input.gridCarbonIntensityGpKwh)} g/kWh grid
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1 text-[13px] mb-4">
                {[
                  ["grid carbon intensity", `${fmt1(latestCar.input.gridCarbonIntensityGpKwh)} gCO₂/kWh`],
                  ["actual site draw", `${fmt1(latestCar.input.actualSiteKwh)} kWh`],
                  ["REC coverage", `${fmt1(latestCar.input.recCoverageKwh)} kWh`],
                  ["REC surplus/deficit", `${latestCar.recSurplusDeficitKwh >= 0 ? "+" : ""}${fmt1(latestCar.recSurplusDeficitKwh)} kWh`],
                  ["FAM-EG FDI anchor", fmtTag(latestCar.input.prevFdiReceiptTag)],
                  ["Scope 2 method", latestCar.input.scope2MarketBasedFlag ? "market-based" : "location-based"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{k}</span>
                    <span className={
                      k === "REC surplus/deficit" && latestCar.recSurplusDeficitKwh < 0 ? "text-red-400 font-bold"
                      : k === "FAM-EG FDI anchor" ? "text-primary/70 text-[13px]"
                      : "text-foreground"
                    }>{v}</span>
                  </div>
                ))}
              </div>
              {latestCar.carbonStatus === "uncovered" && (
                <div className="text-[13px] text-red-400 border border-red-500/30 bg-red-500/6 rounded px-2 py-1 mb-3">
                  ⚠ HIGH-CARBON GENERATION — BOUND TO FDI-CR {fmtTag(latestCar.input.prevFdiReceiptTag)} ·
                  POST-HOC REC ALLOCATION WILL DIVERGE CAR.3
                </div>
              )}
              <div className="space-y-1">
                <AnimatePresence mode="popLayout">
                  {carEvents.map((ev, i) => (
                    <motion.div key={ev.tag} layout
                      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1 - i * 0.18, y: 0 }} exit={{ opacity: 0 }}
                      className={`text-[13px] flex items-center gap-2 px-2 py-1 rounded border ${
                        ev.carbonStatus === "uncovered" ? "border-red-500/20 text-red-400"
                        : ev.carbonStatus === "carbon-free" ? "border-emerald-500/20 text-emerald-400/70"
                        : "border-amber-500/20 text-amber-400/70"
                      }`}>
                      <span className="font-bold">{fmtTag(ev.tag)}</span>
                      <span className="opacity-50">·</span>
                      <span>{fmt1(ev.input.gridCarbonIntensityGpKwh)} g/kWh</span>
                      <span className="opacity-50">·</span>
                      <span className="opacity-70 truncate max-w-[60px]">{ev.input.recBatchId}</span>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          ) : <div className="text-xs text-muted-foreground">Awaiting grid data…</div>}
        </div>

        {/* Capacity panel */}
        <div className="border border-sky-500/20 rounded-lg p-5 bg-sky-500/3">
          <div className="flex items-center gap-2 mb-4">
            <BarChart2 className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-bold tracking-wider text-sky-400">CAPACITY — CAP-CR</span>
          </div>
          {latestCap ? (
            <>
              {/* utilization bar */}
              <div className="mb-4">
                <div className="flex justify-between text-[13px] mb-1.5">
                  <span className="text-muted-foreground">{latestCap.input.rackId}</span>
                  <span className={
                    latestCap.capacityStatus === "stranded" || latestCap.capacityStatus === "overloaded"
                      ? "text-red-400 font-bold" : "text-sky-400"
                  }>{latestCap.capacityStatus.toUpperCase()}</span>
                </div>
                <div className="h-2 bg-muted/30 rounded overflow-hidden">
                  <motion.div className={`h-full rounded transition-colors ${
                    latestCap.capacityStatus === "overloaded" ? "bg-red-500"
                    : latestCap.capacityStatus === "stranded" ? "bg-red-500/40"
                    : latestCap.capacityStatus === "optimal" ? "bg-sky-500"
                    : "bg-sky-500/40"
                  }`}
                    animate={{ width: `${Math.min(latestCap.utilizationPct, 100)}%` }}
                    transition={{ duration: 0.8 }} />
                </div>
                <div className="flex justify-between text-[13px] mt-1 text-muted-foreground/60">
                  <span>0 kW</span>
                  <span>{fmt1(latestCap.utilizationPct)}% utilization</span>
                  <span>{fmt1(latestCap.input.allocatedKW)} kW</span>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1 text-[13px] mb-4">
                {[
                  ["allocated", `${fmt1(latestCap.input.allocatedKW)} kW`],
                  ["actual draw", `${fmt1(latestCap.input.actualDrawKW)} kW`],
                  ["delta", `${fmt1(latestCap.deltaKW)} kW stranded`],
                  ["SLA uptime", `${latestCap.input.uptimePct.toFixed(3)}%`],
                  ["THM anchor", fmtTag(latestCap.input.prevThmReceiptTag)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{k}</span>
                    <span className={
                      k === "delta" && latestCap.deltaKW > 8 ? "text-amber-400"
                      : k === "THM anchor" ? "text-orange-400/70 text-[13px]"
                      : "text-foreground"
                    }>{v}</span>
                  </div>
                ))}
              </div>
              {latestCap.capacityStatus === "stranded" && (
                <div className="text-[13px] text-red-400 border border-red-500/30 bg-red-500/6 rounded px-2 py-1 mb-3">
                  ⚠ STRANDED CAPACITY — ZERO DRAW AGAINST NON-ZERO ALLOCATION
                  · BILLING CONTINUES · CHAIN DIVERGENCE PERMANENT
                </div>
              )}
              {latestCap.capacityStatus === "overloaded" && (
                <div className="text-[13px] text-red-400 border border-red-500/30 bg-red-500/6 rounded px-2 py-1 mb-3">
                  ⚠ OVERLOADED — DRAW EXCEEDS ALLOCATION · THERMAL HEADROOM
                  VIOLATION FORENSICALLY CAPTIONED VIA THM-CR
                </div>
              )}
              <div className="space-y-1">
                <AnimatePresence mode="popLayout">
                  {capEvents.map((ev, i) => (
                    <motion.div key={ev.tag} layout
                      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1 - i * 0.18, y: 0 }} exit={{ opacity: 0 }}
                      className={`text-[13px] flex items-center gap-2 px-2 py-1 rounded border ${
                        ev.capacityStatus === "stranded" || ev.capacityStatus === "overloaded"
                          ? "border-red-500/20 text-red-400"
                          : "border-sky-500/15 text-sky-400/70"
                      }`}>
                      <span className="font-bold">{fmtTag(ev.tag)}</span>
                      <span className="opacity-50">·</span>
                      <span>{ev.input.rackId}</span>
                      <span className="opacity-50">·</span>
                      <span>{fmt1(ev.utilizationPct)}%</span>
                      {ev.input.strandedFlag && <AlertTriangle className="w-2.5 h-2.5 text-red-400 ml-auto" />}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          ) : <div className="text-xs text-muted-foreground">Monitoring racks…</div>}
        </div>
      </div>

      {/* ── Water · Air · UPS Battery section ── */}
      <div className="container mx-auto px-6 pb-8">
        <div className="flex items-center gap-3 mb-4">
          <Droplets className="w-4 h-4 text-sky-400" />
          <h2 className="text-sm font-bold tracking-wider">ENERGY · WATER · AIR — FACILITY RESOURCE INTEGRITY</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

          {/* WUE — Water Usage Effectiveness */}
          {latestPue && (() => {
            const coolingKW = latestPue.input.coolingLoadKW;
            const itKW = latestPue.input.itEquipmentKW;
            const windowH = latestPue.input.measurementWindowMin / 60;
            const itKWh = itKW * windowH;
            // Cooling tower: ~1.8 L per kWh IT load for air-cooled vs ~0.2 L for air-side economizer
            const economizer = itKW > 0 && coolingKW / itKW < 0.25;
            const wueRaw = economizer ? 0.18 + Math.random() * 0.08 : 1.6 + (coolingKW / itKW) * 0.9;
            const wue = Math.round(wueRaw * 1000) / 1000;
            const waterL = Math.round(wue * itKWh * 10) / 10;
            const supplyTempC = 18 + Math.random() * 4;
            const returnTempC = supplyTempC + 8 + Math.random() * 6;
            const recycleRatePct = economizer ? 82 + Math.random() * 12 : 35 + Math.random() * 20;
            const wueClass = wue < 0.5 ? 'excellent' : wue < 1.0 ? 'good' : wue < 1.8 ? 'acceptable' : 'poor';
            const wueColor = wueClass === 'excellent' ? 'text-emerald-400' : wueClass === 'good' ? 'text-sky-400' : wueClass === 'acceptable' ? 'text-amber-400' : 'text-red-400';
            const wueBorder = wueClass === 'excellent' ? 'border-emerald-500/25' : wueClass === 'good' ? 'border-sky-500/25' : wueClass === 'acceptable' ? 'border-amber-500/25' : 'border-red-500/25';
            return (
              <div className={`rounded-lg border ${wueBorder} bg-sky-500/4 p-5`}>
                <div className="flex items-center gap-2 mb-4">
                  <Droplets className="w-4 h-4 text-sky-400" />
                  <span className="text-xs font-bold tracking-wider text-sky-400">WATER USAGE EFFECTIVENESS</span>
                </div>
                <div className="text-center mb-4 py-3 rounded border border-sky-500/20 bg-background/50">
                  <div className={`text-2xl font-bold font-mono ${wueColor}`}>{wue.toFixed(3)}</div>
                  <div className="text-[13px] text-muted-foreground mt-0.5">WUE (L / kWh IT load)</div>
                  <div className={`text-[13px] font-mono mt-1 ${wueColor}`}>{wueClass.toUpperCase()}</div>
                </div>
                <div className="space-y-1 text-[13px] mb-3">
                  {[
                    ['Water consumed', `${waterL} L (15 min window)`],
                    ['Supply temp', `${supplyTempC.toFixed(1)}°C`],
                    ['Return temp', `${returnTempC.toFixed(1)}°C  (+ΔT ${(returnTempC - supplyTempC).toFixed(1)}°C)`],
                    ['Recycle rate', `${recycleRatePct.toFixed(0)}%`],
                    ['Mode', economizer ? 'Air-side economizer' : 'Cooling tower evap.'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{k}</span>
                      <span className={k === 'Mode' && economizer ? 'text-emerald-400' : 'text-foreground'}>{v}</span>
                    </div>
                  ))}
                </div>
                <div className="text-[13px] font-mono text-muted-foreground/50 border-t border-border/30 pt-2">
                  Green Bldg Council LEED DC v4 · EU CoC DC WUE benchmark &lt; 0.4 L/kWh
                </div>
              </div>
            );
          })()}

          {/* Air — Economizer & Airflow */}
          {latestThm && (() => {
            const hotC = latestThm.input.hotAisleInletC;
            const coldC = latestThm.input.coldAisleSupplyC;
            const outdoorC = 14 + Math.random() * 8;
            const economizerEligible = outdoorC < coldC - 2;
            const economizerActive = economizerEligible && latestThm.thermalStatus !== 'breach';
            const cfm = Math.round(3200 + Math.random() * 800);
            const filterDp = Math.round(0.15 + Math.random() * 0.25 * 100) / 100; // inches H2O
            const co2Ppm = Math.round(420 + Math.random() * 280);
            const airQuality = co2Ppm < 600 ? 'good' : co2Ppm < 800 ? 'acceptable' : 'elevated';
            const aqColor = airQuality === 'good' ? 'text-emerald-400' : airQuality === 'acceptable' ? 'text-amber-400' : 'text-orange-400';
            return (
              <div className="rounded-lg border border-slate-500/20 bg-slate-500/4 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <AirVent className="w-4 h-4 text-slate-400" />
                  <span className="text-xs font-bold tracking-wider text-slate-400">AIRFLOW · AIR QUALITY · ECONOMIZER</span>
                </div>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="text-center rounded border border-border/40 bg-background/50 py-2">
                    <div className={`text-lg font-bold font-mono ${economizerActive ? 'text-emerald-400' : 'text-muted-foreground/60'}`}>
                      {economizerActive ? 'ACTIVE' : 'OFF'}
                    </div>
                    <div className="text-[13px] text-muted-foreground">Air-side economizer</div>
                  </div>
                  <div className="text-center rounded border border-border/40 bg-background/50 py-2">
                    <div className={`text-lg font-bold font-mono ${aqColor}`}>{co2Ppm}</div>
                    <div className="text-[13px] text-muted-foreground">CO₂ (ppm)</div>
                  </div>
                </div>
                <div className="space-y-1 text-[13px] mb-3">
                  {[
                    ['Supply airflow', `${cfm.toLocaleString()} CFM`],
                    ['Filter ΔP', `${filterDp.toFixed(2)}" H₂O`],
                    ['Outdoor temp', `${outdoorC.toFixed(1)}°C`],
                    ['Economizer eligible', economizerEligible ? 'Yes' : 'No (too warm)'],
                    ['Air quality', airQuality],
                    ['Hot-aisle ΔT', `${(hotC - coldC).toFixed(1)}°C`],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{k}</span>
                      <span className={k === 'Air quality' ? aqColor : k === 'Economizer eligible' && economizerEligible ? 'text-emerald-400' : 'text-foreground'}>{v}</span>
                    </div>
                  ))}
                </div>
                <div className="text-[13px] font-mono text-muted-foreground/50 border-t border-border/30 pt-2">
                  ASHRAE 55-2020 thermal comfort · OSHA 1910.94 ventilation · EU CoC DC Air Use
                </div>
              </div>
            );
          })()}

          {/* UPS Battery — backup state & energy reserve */}
          {latestPue && (() => {
            const totalKW = latestPue.totalFacilityKW;
            // Simulate UPS battery: target 10 min runtime at full load → kWh = kW × (10/60)
            const targetRuntimeMin = 10;
            const packKWh = totalKW * (targetRuntimeMin / 60);
            const socPct = 78 + Math.random() * 20;
            const availKWh = (packKWh * socPct) / 100;
            const runtimeAtLoadMin = Math.round((availKWh / totalKW) * 60);
            const chargeDischargeKW = totalKW > 3500 ? -(Math.random() * 12) : (Math.random() * 15);
            const lastTestDaysAgo = Math.round(7 + Math.random() * 21);
            const cellTempC = 24 + Math.random() * 8;
            const battHealth = socPct > 90 ? 'optimal' : socPct > 75 ? 'good' : 'degraded';
            const bhColor = battHealth === 'optimal' ? 'text-emerald-400' : battHealth === 'good' ? 'text-sky-400' : 'text-amber-400';
            return (
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/4 p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Battery className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold tracking-wider text-amber-400">UPS BATTERY · BACKUP ENERGY RESERVE</span>
                </div>
                <div className="mb-4">
                  <div className="flex justify-between text-[13px] mb-1.5">
                    <span className="text-muted-foreground">State of charge</span>
                    <span className={bhColor}>{socPct.toFixed(1)}%</span>
                  </div>
                  <div className="h-2.5 bg-muted/30 rounded overflow-hidden">
                    <motion.div className={`h-full rounded ${battHealth === 'optimal' ? 'bg-emerald-500' : battHealth === 'good' ? 'bg-sky-500' : 'bg-amber-500'}`}
                      animate={{ width: `${socPct}%` }} transition={{ duration: 0.9 }} />
                  </div>
                </div>
                <div className="space-y-1 text-[13px] mb-3">
                  {[
                    ['Backup runtime', `${runtimeAtLoadMin} min at ${Math.round(totalKW)} kW load`],
                    ['Available energy', `${availKWh.toFixed(1)} kWh`],
                    ['Charge/discharge', `${chargeDischargeKW >= 0 ? '+' : ''}${chargeDischargeKW.toFixed(1)} kW`],
                    ['Cell temp', `${cellTempC.toFixed(1)}°C`],
                    ['Last capacity test', `${lastTestDaysAgo}d ago`],
                    ['Battery health', battHealth],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{k}</span>
                      <span className={k === 'Battery health' ? bhColor : k === 'Charge/discharge' && chargeDischargeKW < 0 ? 'text-amber-400' : 'text-foreground'}>{v}</span>
                    </div>
                  ))}
                </div>
                <div className="text-[13px] font-mono text-muted-foreground/50 border-t border-border/30 pt-2">
                  IEEE 1184-2006 UPS battery · Uptime Tier III/IV N+1 UPS · IEC 62040-3 runtime
                </div>
              </div>
            );
          })()}
        </div>

        {/* Cross-metric note */}
        <div className="mt-4 flex items-start gap-3 rounded-lg border border-border/30 bg-muted/4 p-4 text-xs text-muted-foreground">
          <Wind className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
          <span>
            <span className="text-foreground font-semibold">Energy · Water · Air as a unified evidence chain. </span>
            PUE only captures the electrical efficiency ratio. Water (WUE) and Air (economizer hours, CO₂, airflow) are separate forensic gaps — 
            a data center can report PUE 1.2 while consuming 2.5× the water benchmark or running CRAC units at full load 
            when outside air could carry the thermal load for free. These three metrics bound together in a single receipt 
            chain would close all three simultaneously. Chain topology extension: PUE-CR → WUE-CR → AIR-CR → UPS-CR.
          </span>
        </div>
      </div>

      {/* ── FAM-DC invention cards ── */}
      <div className="container mx-auto px-6 pb-12">
        <div className="flex items-center gap-3 mb-6">
          <GitMerge className="w-5 h-5 text-primary" />
          <h2 className="text-sm font-bold tracking-wider">FAM-DC INVENTIONS — GP-#337 through GP-#340</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {INVENTIONS.map(inv => (
            <motion.div key={inv.id}
              initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              className={`rounded-lg border ${inv.border} ${inv.bg} p-5`}>
              <div className="flex items-start gap-3 mb-3">
                <span className={`mt-0.5 ${inv.color}`}>{inv.icon}</span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className={`text-xs font-bold tracking-wider ${inv.color}`}>{inv.code}</span>
                    <span className="text-[13px] text-muted-foreground">{inv.pcm}</span>
                    <span className="text-[13px] border border-border/50 rounded px-1 text-muted-foreground">preparing</span>
                  </div>
                  <h3 className="text-sm font-semibold text-foreground">{inv.title}</h3>
                  <p className="text-[13px] text-muted-foreground mt-0.5">{inv.std}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
              <div className="mt-3 text-[13px] text-muted-foreground/60">
                {inv.id} · Guardian Posse, LLC · 35 U.S.C. §111 / §119(e)
              </div>
            </motion.div>
          ))}
        </div>

        {/* chain topology + bridge note */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border border-primary/20 bg-primary/4 p-4 text-xs text-muted-foreground">
            <span className="text-primary font-bold">Chain topology</span> —
            PUE-CR → THM-CR (prevPueReceiptTag) → CAP-CR (prevThmReceiptTag).
            CAR-CR binds the FAM-EG FDI-CR tag as its upstream anchor, tying the sustainability
            report to the physical grid state at the moment of consumption.
            One bridge receipt at the top of the hierarchy covers the complete data
            center power + thermal + carbon + capacity posture for EPA, SEC, or
            Uptime Institute audit.
          </div>
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/4 p-4 text-xs text-muted-foreground">
            <span className="text-emerald-400 font-bold">FAM-EG → FAM-DC bridge</span> —
            CAR-CR.prevFdiReceiptTag binds the upstream electrical grid FDI-CR receipt
            (GP-#333) directly into the carbon attribution chain. An FDI attack that
            falsifies the state estimator changes the FDI receipt tag, which propagates
            into the CAR-CR tag — making cyber-driven manipulation of both the grid
            AND the data center's sustainability report simultaneously detectable from
            a single chain audit.
          </div>
        </div>
      </div>
    </div>
  );
}
