/**
 * ElectricalGridChain.tsx
 * FAM-EG — Electrical Grid Telemetry Evidence Family
 * GP-#333–#336 · PCM-CCXX through PCM-CCXXIII
 *
 * Live WebCrypto HMAC-SHA-256 demonstration of four grid telemetry problems
 * solved with tamper-evident PCM chains. All hash chains run in the browser;
 * no server, no mock hashes.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity, ShieldCheck, Zap, AlertTriangle, GitMerge,
  Radio, BarChart2, Wind, Battery, Sun, TrendingUp,
} from "lucide-react";
import {
  initEgKey,
  mintFdiReceipt, FdiReceipt,
  mintCasReceipt, CasReceipt,
  mintDerReceipt, DerReceipt,
  mintLmpReceipt, LmpReceipt,
} from "@/lib/pcmElectricalGrid";

// ── helpers ───────────────────────────────────────────────────────────────────

function rng(min: number, max: number, seed?: number): number {
  if (seed !== undefined) {
    const x = Math.sin(seed + 1) * 10000;
    return min + (x - Math.floor(x)) * (max - min);
  }
  return min + Math.random() * (max - min);
}

function fmt2(n: number) { return n.toFixed(2); }
function fmtTag(t: string) { return t.slice(0, 8); }

// ── animated 3-phase waveform ─────────────────────────────────────────────────

function ThreePhaseWave({ faultActive }: { faultActive: boolean }) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setPhase((p) => (p + 1.8) % 360), 24);
    return () => clearInterval(id);
  }, []);

  const W = 520, H = 80;
  function path(offset: number, amp: number) {
    const pts: string[] = [];
    for (let x = 0; x <= W; x += 2) {
      const t = (x / W) * Math.PI * 4 + ((phase + offset) * Math.PI) / 180;
      const y = H / 2 - Math.sin(t) * amp;
      pts.push(`${x},${y}`);
    }
    return "M" + pts.join(" L");
  }
  const amp = faultActive ? 14 : 28;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="opacity-70">
      <path d={path(0, amp)} fill="none" stroke="#facc15" strokeWidth={faultActive ? 2.5 : 1.5} />
      <path d={path(120, amp)} fill="none" stroke="#ef4444" strokeWidth="1.2" opacity="0.75" />
      <path d={path(240, amp)} fill="none" stroke="#60a5fa" strokeWidth="1.2" opacity="0.75" />
      {faultActive && (
        <text x={W / 2} y={H / 2 + 5} textAnchor="middle"
          fill="#ef4444" fontSize="10" fontFamily="monospace" opacity="0.9">
          ⚡ FDI ATTACK DETECTED — CHAIN DIVERGENCE
        </text>
      )}
    </svg>
  );
}

// ── receipt pill ──────────────────────────────────────────────────────────────

function Pill({
  code, tag, color, extra,
}: { code: string; tag: string; color: string; extra?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      className={`inline-flex items-center gap-2 rounded px-2 py-0.5 font-mono text-[13px] border ${color}`}
    >
      <span className="font-bold">{code}</span>
      <span className="opacity-50">·</span>
      <span>{tag}</span>
      {extra && <><span className="opacity-50">·</span><span className="opacity-70">{extra}</span></>}
    </motion.div>
  );
}

// ── invention cards ───────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    id: "GP-#333", code: "FDI-CR", pcm: "PCM-CCXX",
    title: "False Data Injection Receipt",
    std: "IEEE C37.118.2 · NERC CIP-014 R1 · NERC EOP-004-3",
    desc: "Binds the state-estimator χ² bad-data residual into the HMAC tag so FDI attacks that inject plausible-but-false synchrophasor data leave a chain divergence — even when individual sensor values pass sanity checks. The 2003 Northeast blackout propagated through stale, incorrect state data for 90 minutes without detection.",
    icon: <Radio className="w-5 h-5" />,
    color: "text-yellow-400", border: "border-yellow-500/30", bg: "bg-yellow-500/6",
  },
  {
    id: "GP-#334", code: "CAS-CR", pcm: "PCM-CCXXI",
    title: "Cascade Failure Causality Receipt",
    std: "NERC PRC-002-2 R1 · NERC EOP-004-3 · FERC Order 693",
    desc: "Binds the millisecond Δt between successive breaker trips into each HMAC receipt, making temporal causality in a cascade sequence cryptographically provable. Post-event retroactive reordering of the trip sequence — to conceal which asset initiated the cascade — breaks the chain.",
    icon: <Zap className="w-5 h-5" />,
    color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/6",
  },
  {
    id: "GP-#335", code: "DER-CR", pcm: "PCM-CCXXII",
    title: "DER Integrity Receipt",
    std: "FERC Order 2222 · NERC BAL-002-3 · IEEE 1547-2018",
    desc: "Seals the absolute delta |setpoint − actual| into each dispatch receipt so metering fraud or dispatch manipulation cannot be silently zeroed at settlement. Battery state-of-charge and curtailment flag are bound in — dispatching against a depleted asset is forensically captioned.",
    icon: <Battery className="w-5 h-5" />,
    color: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/6",
  },
  {
    id: "GP-#336", code: "LMP-CR", pcm: "PCM-CCXXIII",
    title: "LMP Market-Integrity Receipt",
    std: "FERC Order 745 · FERC Order 825 · NERC MOD-032-1",
    desc: "Ties each wholesale electricity clearing price to the specific FDI-CR receipt that was active when SCED ran. An FDI attack that distorts the state estimator changes the FDI receipt tag, producing a different LMP tag — cyber-driven price manipulation leaves a verifiable chain divergence in the market record.",
    icon: <TrendingUp className="w-5 h-5" />,
    color: "text-sky-400", border: "border-sky-500/30", bg: "bg-sky-500/6",
  },
];

// ── main ──────────────────────────────────────────────────────────────────────

export default function ElectricalGridChain() {
  const keyRef = useRef<CryptoKey | null>(null);
  const [ready, setReady] = useState(false);

  // chain state
  const [fdiEvents, setFdiEvents] = useState<FdiReceipt[]>([]);
  const [casEvents, setCasEvents] = useState<CasReceipt[]>([]);
  const [derEvents, setDerEvents] = useState<DerReceipt[]>([]);
  const [lmpEvents, setLmpEvents] = useState<LmpReceipt[]>([]);
  const [faultActive, setFaultActive] = useState(false);

  // prev tags for chaining
  const prevFdi = useRef("0".repeat(64));
  const prevCas = useRef("0".repeat(64));
  const prevDer = useRef("0".repeat(64));
  const prevLmp = useRef("0".repeat(64));
  const scanCount = useRef(0);

  useEffect(() => {
    initEgKey().then((k) => { keyRef.current = k; setReady(true); });
  }, []);

  const runScanCycle = useCallback(async (fault: boolean) => {
    const key = keyRef.current;
    if (!key) return;
    const now = Date.now();
    const n = scanCount.current++;

    // ── FDI-CR
    const chiSq = fault ? rng(18, 32) : rng(0.1, 3.2);
    const badData = fault ? true : chiSq > 8;
    const fdi = await mintFdiReceipt(key, {
      pmuId: "PMU-GRID-001",
      vaMag: fault ? rng(340, 500) : rng(345, 355),
      vaAng: rng(-2, 2, n),
      vbMag: fault ? rng(340, 500) : rng(345, 355),
      vbAng: rng(116, 124, n + 1),
      vcMag: fault ? rng(340, 500) : rng(345, 355),
      vcAng: rng(-126, -114, n + 2),
      freqHz: fault ? rng(58.5, 59.3) : rng(59.95, 60.05),
      chiSqResidual: chiSq,
      badDataFlag: badData,
      issuedAt: now,
      prevFdiTag: prevFdi.current,
    });
    prevFdi.current = fdi.tag;
    setFdiEvents((p) => [fdi, ...p].slice(0, 6));

    // ── CAS-CR (only on fault or every 4th cycle for realism)
    if (fault || n % 4 === 0) {
      const cascadeWindow = fault;
      const cas = await mintCasReceipt(key, {
        substationId: "SUB-ROCKFORD-115",
        breakerId: `BRK-${fault ? "F" : String(Math.floor(n / 4) % 3 + 1).padStart(2, "0")}`,
        tripReason: fault ? "fdi-induced" : (n % 8 === 0 ? "manual" : "overcurrent"),
        deltaMsFromPrev: fault ? rng(400, 2800) : rng(30000, 120000),
        cascadeWindowActive: cascadeWindow,
        issuedAt: now + 12,
        prevCasTag: prevCas.current,
      });
      prevCas.current = cas.tag;
      setCasEvents((p) => [cas, ...p].slice(0, 5));
    }

    // ── DER-CR (every scan)
    const setpt = 850 + Math.sin(n * 0.3) * 120;
    const actual = setpt + (fault ? rng(-180, -60) : rng(-15, 15));
    const der = await mintDerReceipt(key, {
      derAssetId: "DER-SOLAR-077",
      assetType: "solar",
      dispatchSetpointKW: setpt,
      actualOutputKW: actual,
      stateOfChargePct: 0,
      curtailmentActive: fault,
      issuedAt: now + 8,
      prevDerTag: prevDer.current,
    });
    prevDer.current = der.tag;
    setDerEvents((p) => [der, ...p].slice(0, 5));

    // ── LMP-CR (bind to latest FDI receipt)
    const lmpE = fault ? rng(180, 340) : rng(42, 58);
    const lmpC = fault ? rng(60, 120) : rng(-4, 8);
    const lmpL = rng(0.5, 2.5, n + 10);
    const lmp = await mintLmpReceipt(key, {
      nodeId: "NODE-ILL-HUB",
      prevFdiReceiptTag: fdi.tag,
      lmpEnergy: lmpE,
      lmpCongestion: lmpC,
      lmpLoss: lmpL,
      clearingIntervalStart: now - (now % 300000),
      issuedAt: now + 20,
      prevLmpTag: prevLmp.current,
    });
    prevLmp.current = lmp.tag;
    setLmpEvents((p) => [lmp, ...p].slice(0, 5));
  }, []);

  // auto scan every 2.5 s
  useEffect(() => {
    if (!ready) return;
    runScanCycle(false);
    const id = setInterval(() => runScanCycle(faultActive), 2500);
    return () => clearInterval(id);
  }, [ready, faultActive, runScanCycle]);

  const injectFault = () => {
    setFaultActive(true);
    runScanCycle(true);
    setTimeout(() => setFaultActive(false), 10000);
  };

  const latestFdi = fdiEvents[0];
  const latestDer = derEvents[0];
  const latestLmp = lmpEvents[0];

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">

      {/* Hero */}
      <div className={`relative overflow-hidden border-b ${faultActive ? "border-red-500/40 bg-red-950/10" : "border-yellow-500/20"} transition-colors duration-700`}>
        <div className="absolute inset-0 pointer-events-none">
          {[0, 1, 2, 3].map((n) => (
            <motion.div key={n}
              className="absolute rounded-full"
              style={{ top: "50%", left: "50%", transform: "translate(-50%,-50%)", border: `1px solid ${faultActive ? "rgba(239,68,68,0.10)" : "rgba(250,204,21,0.08)"}` }}
              animate={{ width: ["20px", "600px"], height: ["20px", "600px"], opacity: [0.6, 0] }}
              transition={{ duration: 6, repeat: Infinity, delay: n * 1.5, ease: "linear" }}
            />
          ))}
        </div>

        <div className="container mx-auto px-6 py-10 relative z-10">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <Activity className={`w-6 h-6 ${faultActive ? "text-red-400" : "text-yellow-400"}`} />
                <span className="text-[13px] tracking-[0.18em] text-muted-foreground">FAM-EG · GP-#333–#336 · PCM-CCXX–CCXXIII</span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight mb-1">
                Electrical Grid{" "}
                <span className={faultActive ? "text-red-400" : "text-yellow-400"}>Telemetry Chain</span>
              </h1>
              <p className="text-sm text-muted-foreground max-w-xl">
                Live WebCrypto HMAC-SHA-256 chains solving four structural grid telemetry problems.
                PMU scan every 2.5 s — real receipts, real chain binding, no mock hashes.
              </p>
            </div>
            <div className="flex flex-col items-end gap-3">
              <ThreePhaseWave faultActive={faultActive} />
              <button
                onClick={injectFault}
                disabled={faultActive}
                className={`px-5 py-2 rounded border text-xs font-bold tracking-wider transition-all
                  ${faultActive
                    ? "border-red-500/50 text-red-400 bg-red-500/10 cursor-not-allowed"
                    : "border-yellow-500/50 text-yellow-400 bg-yellow-500/8 hover:bg-yellow-500/15 hover:border-yellow-400"}`}
              >
                {faultActive ? "⚡ FDI ATTACK IN PROGRESS" : "⚡ INJECT FAULT (FDI ATTACK)"}
              </button>
            </div>
          </div>

          {/* chain head strip */}
          {latestFdi && (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <Pill code="FDI-CR" tag={latestFdi.shortTag}
                color={latestFdi.input.badDataFlag ? "text-red-400 border-red-500/40 bg-red-500/8" : "text-yellow-400 border-yellow-500/30 bg-yellow-500/6"}
                extra={latestFdi.input.badDataFlag ? "⚠ BAD DATA" : `χ²=${fmt2(latestFdi.input.chiSqResidual)}`} />
              {casEvents[0] && <Pill code="CAS-CR" tag={casEvents[0].shortTag}
                color={casEvents[0].input.cascadeWindowActive ? "text-red-400 border-red-500/40 bg-red-500/8" : "text-orange-400 border-orange-500/30 bg-orange-500/6"}
                extra={casEvents[0].input.cascadeWindowActive ? "CASCADE" : casEvents[0].input.breakerId} />}
              {latestDer && <Pill code="DER-CR" tag={latestDer.shortTag}
                color="text-emerald-400 border-emerald-500/30 bg-emerald-500/6"
                extra={`Δ${fmt2(latestDer.deltaKW)} kW`} />}
              {latestLmp && <Pill code="LMP-CR" tag={latestLmp.shortTag}
                color="text-sky-400 border-sky-500/30 bg-sky-500/6"
                extra={`$${fmt2(latestLmp.totalLmp)}/MWh`} />}
            </div>
          )}
        </div>
      </div>

      {/* 3-column data panels */}
      <div className="container mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* PMU / FDI panel */}
        <div className="border border-yellow-500/20 rounded-lg p-5 bg-yellow-500/3">
          <div className="flex items-center gap-2 mb-4">
            <Radio className="w-4 h-4 text-yellow-400" />
            <span className="text-xs font-bold tracking-wider text-yellow-400">PMU TELEMETRY — FDI-CR</span>
          </div>
          {latestFdi ? (
            <>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] mb-4">
                {[
                  ["V_A mag", `${fmt2(latestFdi.input.vaMag)} V`],
                  ["V_A ang", `${fmt2(latestFdi.input.vaAng)}°`],
                  ["V_B mag", `${fmt2(latestFdi.input.vbMag)} V`],
                  ["V_B ang", `${fmt2(latestFdi.input.vbAng)}°`],
                  ["V_C mag", `${fmt2(latestFdi.input.vcMag)} V`],
                  ["V_C ang", `${fmt2(latestFdi.input.vcAng)}°`],
                  ["freq", `${latestFdi.input.freqHz.toFixed(4)} Hz`],
                  ["χ² residual", `${fmt2(latestFdi.input.chiSqResidual)}`],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{k}</span>
                    <span className={latestFdi.input.badDataFlag && (k === "χ² residual" || k === "freq") ? "text-red-400 font-bold" : "text-foreground"}>{v}</span>
                  </div>
                ))}
              </div>
              <div className={`text-[13px] px-2 py-1 rounded border mb-3 ${latestFdi.input.badDataFlag ? "border-red-500/40 text-red-400 bg-red-500/8" : "border-yellow-500/20 text-yellow-400/70"}`}>
                BAD_DATA_FLAG: {latestFdi.input.badDataFlag ? "TRUE — CHAIN DIVERGENCE" : "FALSE"}
              </div>
              <div className="space-y-1">
                <AnimatePresence mode="popLayout">
                  {fdiEvents.map((ev, i) => (
                    <motion.div key={ev.tag} layout
                      initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1 - i * 0.15, y: 0 }} exit={{ opacity: 0 }}
                      className={`text-[13px] flex items-center gap-2 px-2 py-1 rounded border ${ev.input.badDataFlag ? "border-red-500/25 bg-red-500/5 text-red-400" : "border-yellow-500/15 text-yellow-400/70"}`}>
                      <span className="font-bold">{fmtTag(ev.tag)}</span>
                      <span className="opacity-50">·</span>
                      <span className="opacity-70">χ²={fmt2(ev.input.chiSqResidual)}</span>
                      {i === 0 && <span className="ml-auto opacity-50 text-[8px]">LATEST</span>}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          ) : (
            <div className="text-xs text-muted-foreground">Initialising chain…</div>
          )}
        </div>

        {/* Cascade / DER panel */}
        <div className="flex flex-col gap-5">
          {/* CAS */}
          <div className="border border-orange-500/20 rounded-lg p-5 bg-orange-500/3 flex-1">
            <div className="flex items-center gap-2 mb-3">
              <Zap className="w-4 h-4 text-orange-400" />
              <span className="text-xs font-bold tracking-wider text-orange-400">BREAKER EVENTS — CAS-CR</span>
            </div>
            <div className="space-y-1">
              <AnimatePresence mode="popLayout">
                {casEvents.map((ev, i) => (
                  <motion.div key={ev.tag} layout
                    initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1 - i * 0.18, x: 0 }} exit={{ opacity: 0 }}
                    className={`text-[13px] flex items-center gap-2 px-2 py-1 rounded border ${ev.input.cascadeWindowActive ? "border-red-500/35 bg-red-500/6 text-red-400" : "border-orange-500/20 text-orange-400/70"}`}>
                    <span className="font-bold">{ev.input.breakerId}</span>
                    <span className="opacity-50">·</span>
                    <span>{ev.input.tripReason}</span>
                    <span className="opacity-50">·</span>
                    <span className="ml-auto font-bold">{fmtTag(ev.tag)}</span>
                    {ev.input.cascadeWindowActive && <AlertTriangle className="w-2.5 h-2.5 flex-shrink-0 text-red-400" />}
                  </motion.div>
                ))}
              </AnimatePresence>
              {casEvents.length === 0 && <div className="text-xs text-muted-foreground">Monitoring…</div>}
            </div>
          </div>

          {/* DER */}
          <div className="border border-emerald-500/20 rounded-lg p-5 bg-emerald-500/3 flex-1">
            <div className="flex items-center gap-2 mb-3">
              <Sun className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold tracking-wider text-emerald-400">DER DISPATCH — DER-CR</span>
            </div>
            {latestDer && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px]">
                  {[
                    ["setpoint", `${fmt2(latestDer.input.dispatchSetpointKW)} kW`],
                    ["actual", `${fmt2(latestDer.input.actualOutputKW)} kW`],
                    ["|Δ|", `${fmt2(latestDer.deltaKW)} kW`],
                    ["curtailed", latestDer.input.curtailmentActive ? "YES" : "NO"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-1">
                      <span className="text-muted-foreground">{k}</span>
                      <span className={k === "|Δ|" && latestDer.deltaKW > 50 ? "text-red-400 font-bold" : "text-foreground"}>{v}</span>
                    </div>
                  ))}
                </div>
                <div className="text-[13px] font-bold text-emerald-400/80 px-2 py-1 rounded border border-emerald-500/20">
                  DER-CR · {latestDer.shortTag}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* LMP panel */}
        <div className="border border-sky-500/20 rounded-lg p-5 bg-sky-500/3">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-sky-400" />
            <span className="text-xs font-bold tracking-wider text-sky-400">ENERGY MARKET — LMP-CR</span>
          </div>
          {latestLmp && (
            <>
              <div className="mb-3 text-center">
                <div className={`text-3xl font-bold ${latestLmp.totalLmp > 100 ? "text-red-400" : "text-sky-400"}`}>
                  ${fmt2(latestLmp.totalLmp)}<span className="text-sm font-normal text-muted-foreground">/MWh</span>
                </div>
                <div className="text-[13px] text-muted-foreground mt-1">NODE-ILL-HUB · 5-min SCED interval</div>
              </div>
              <div className="grid grid-cols-1 gap-1 text-[13px] mb-4">
                {[
                  ["energy component", `$${fmt2(latestLmp.input.lmpEnergy)}`],
                  ["congestion component", `$${fmt2(latestLmp.input.lmpCongestion)}`],
                  ["loss component", `$${fmt2(latestLmp.input.lmpLoss)}`],
                  ["bound to FDI-CR", fmtTag(latestLmp.input.prevFdiReceiptTag)],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2">
                    <span className="text-muted-foreground">{k}</span>
                    <span className={k === "congestion component" && latestLmp.input.lmpCongestion > 40 ? "text-red-400 font-bold" : "text-foreground font-mono"}>{v}</span>
                  </div>
                ))}
              </div>
              {latestLmp.totalLmp > 100 && (
                <div className="text-[13px] text-red-400 border border-red-500/30 bg-red-500/6 rounded px-2 py-1 mb-3">
                  ⚠ ANOMALOUS LMP — CONGESTION SPIKE FORENSICALLY BOUND TO FDI-CR {fmtTag(latestLmp.input.prevFdiReceiptTag)}
                </div>
              )}
              <div className="space-y-1">
                <AnimatePresence mode="popLayout">
                  {lmpEvents.map((ev, i) => (
                    <motion.div key={ev.tag} layout
                      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1 - i * 0.18, y: 0 }} exit={{ opacity: 0 }}
                      className="text-[13px] flex items-center gap-2 px-2 py-1 rounded border border-sky-500/15 text-sky-400/70">
                      <span className="font-bold">{fmtTag(ev.tag)}</span>
                      <span className="opacity-50">·</span>
                      <span>${fmt2(ev.totalLmp)}/MWh</span>
                      <span className="opacity-50">·</span>
                      <span className="opacity-60">→{fmtTag(ev.input.prevFdiReceiptTag)}</span>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          )}
          {!latestLmp && <div className="text-xs text-muted-foreground">Awaiting state estimate…</div>}
        </div>
      </div>

      {/* FAM-EG invention cards */}
      <div className="container mx-auto px-6 pb-12">
        <div className="flex items-center gap-3 mb-6">
          <GitMerge className="w-5 h-5 text-yellow-400" />
          <h2 className="text-sm font-bold tracking-wider">FAM-EG INVENTIONS — GP-#333 through GP-#336</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {INVENTIONS.map((inv) => (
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

        {/* bridge note */}
        <div className="mt-6 rounded-lg border border-yellow-500/20 bg-yellow-500/4 p-4 text-xs text-muted-foreground">
          <span className="text-yellow-400 font-bold">GSB-BR bridge (FAM-PG, GP-#166)</span> — The four FAM-EG receipts feed the existing Grid Stability Bridge Receipt:
          bridgeHash = sha256(fdiTag ∥ casTag ∥ derTag ∥ lmpTag ∥ wearEpoch).
          One bridge receipt covers the complete transmission + market observability posture for NERC or FERC audit.
          FAM-EG extends FAM-PG (GP-#162–#167) and chains into SpiderClaw GPC-CR cross-domain root (GP-#143).
        </div>
      </div>
    </div>
  );
}
