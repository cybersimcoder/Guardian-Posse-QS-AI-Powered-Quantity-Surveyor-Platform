/**
 * ChangeControlChain.tsx
 * FAM-CC — Change Control & Work Permit Evidence Family
 * GP-#341–#344 · PCM-CCXXVIII–CCXXXI
 *
 * Live WebCrypto HMAC-SHA-256 demonstration of four change control
 * forensic gaps solved with tamper-evident PCM chains. Chain topology:
 * CRQ-CR → AWP-CR → WEX-CR → PCF-CR. Bridges upstream FAM-DC CAP-CR.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ClipboardList, Shield, Wrench, CheckSquare,
  AlertTriangle, GitMerge, Users, Lock,
} from "lucide-react";
import {
  initCcKey,
  mintCrqReceipt, CrqReceipt,
  mintAwpReceipt, AwpReceipt,
  mintWexReceipt, WexReceipt,
  mintPcfReceipt, PcfReceipt,
  ChangeRiskTier, TestResult,
} from "@/lib/pcmChangeControl";

// ── helpers ───────────────────────────────────────────────────────────────────

function rng(min: number, max: number, seed: number): number {
  const x = Math.sin(seed + 13) * 10000;
  return min + (x - Math.floor(x)) * (max - min);
}
function pick<T>(arr: T[], seed: number): T {
  return arr[Math.floor(Math.abs(rng(0, arr.length, seed)))];
}
function fmt1(n: number) { return n.toFixed(1); }
function fmtTag(t: string) { return t.slice(0, 8); }

// ── static pools ──────────────────────────────────────────────────────────────

const TECH_IDS = ["TECH-A1", "TECH-B2", "TECH-C3", "TECH-D4", "TECH-E5", "TECH-F6"];
const SAFETY_OFFICERS = ["SO-0011", "SO-0022", "SO-0033"];
const CAB_APPROVERS = ["CAB-OPS", "CAB-SEC", "CAB-NET", "CAB-APP", "CAB-CTO"];
const CIRCUITS = ["PDU-A-01", "PDU-A-02", "PDU-B-01", "PDU-B-02", "UPS-FEED-1", "UPS-FEED-2", "COOLING-L1", "COOLING-L2"];
const DESCRIPTIONS = [
  "Rack PDU firmware upgrade — RACK-07 / RACK-08",
  "Replace failed NIC — RACK-12 blade server",
  "Cable tray reorganisation — Row C / Row D",
  "UPS bypass for scheduled maintenance — UPS-2B",
  "CRAC unit filter replacement — CRAC-ROW-A",
  "Emergency patch — top-of-rack switch RACK-03",
];
const WORK_ORDER_IDS = ["WO-4401", "WO-4402", "WO-4403", "WO-4404", "WO-4405", "WO-4406"];

// ── Permit card ───────────────────────────────────────────────────────────────

function PermitCard({
  title, icon, color, border, bg, children,
}: {
  title: string; icon: React.ReactNode;
  color: string; border: string; bg: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`rounded-lg border ${border} ${bg} p-4 flex flex-col gap-3`}>
      <div className={`flex items-center gap-2 text-xs font-bold tracking-wider ${color}`}>
        {icon}{title}
      </div>
      {children}
    </div>
  );
}

function KV({ k, v, warn }: { k: string; v: string; warn?: boolean }) {
  return (
    <div className="flex justify-between gap-2 text-[13px]">
      <span className="text-muted-foreground">{k}</span>
      <span className={warn ? "text-red-400 font-bold" : "text-foreground"}>{v}</span>
    </div>
  );
}

function TagRow({ tag, extra, fault }: { tag: string; extra?: string; fault?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
      className={`text-[13px] flex items-center gap-2 px-2 py-1 rounded border ${
        fault ? "border-red-500/25 text-red-400" : "border-primary/15 text-primary/70"
      }`}>
      <span className="font-bold">{fmtTag(tag)}</span>
      {extra && <><span className="opacity-40">·</span><span className="opacity-70">{extra}</span></>}
    </motion.div>
  );
}

// ── step indicator ────────────────────────────────────────────────────────────

function StepPipeline({ crq, awp, wex, pcf, fault }: {
  crq: CrqReceipt | null; awp: AwpReceipt | null;
  wex: WexReceipt | null; pcf: PcfReceipt | null; fault: boolean;
}) {
  const steps = [
    { label: "CRQ-CR", sub: "CAB Approval", done: !!crq, tag: crq?.shortTag },
    { label: "AWP-CR", sub: "Work Permit", done: !!awp, tag: awp?.shortTag },
    { label: "WEX-CR", sub: "Execution", done: !!wex, tag: wex?.shortTag,
      warn: wex?.executionStatus !== "on-plan" },
    { label: "PCF-CR", sub: "Verification", done: !!pcf, tag: pcf?.shortTag,
      warn: pcf?.verificationStatus !== "verified" },
  ];
  return (
    <div className="flex items-center gap-0 w-full">
      {steps.map((s, i) => (
        <div key={s.label} className="flex items-center flex-1 min-w-0">
          <div className={`flex flex-col items-center gap-1 flex-1 min-w-0 px-1 py-2 rounded border transition-all ${
            !s.done ? "border-muted/20 opacity-40" :
            s.warn ? "border-red-500/40 bg-red-500/6" :
            fault && i > 1 ? "border-red-500/30 bg-red-500/4" :
            "border-primary/30 bg-primary/4"
          }`}>
            <span className={`text-[13px] font-bold ${
              s.warn ? "text-red-400" : s.done ? "text-primary" : "text-muted-foreground"
            }`}>{s.label}</span>
            <span className="text-[8px] text-muted-foreground/70 truncate max-w-full">{s.sub}</span>
            {s.tag && <span className={`text-[8px] font-mono ${s.warn ? "text-red-400/70" : "text-primary/50"}`}>{s.tag}</span>}
          </div>
          {i < steps.length - 1 && (
            <div className={`w-4 h-px flex-shrink-0 ${
              steps[i + 1].done ? (fault && i >= 1 ? "bg-red-500/40" : "bg-primary/30") : "bg-muted/20"
            }`} />
          )}
        </div>
      ))}
    </div>
  );
}

// ── inventory cards ───────────────────────────────────────────────────────────

const INVENTIONS = [
  {
    id: "GP-#341", code: "CRQ-CR", pcm: "PCM-CCXXVIII",
    title: "Change Request Receipt",
    std: "ITIL v4 · CMII · ISO 20000-1 · COBIT 2019 · SOX ITGC · NIST SP 800-128 §3.1",
    desc: "CAB approver records are text fields in a ticketing system — there is no cryptographic binding between the declared approvers and the actual change. CRQ-CR seals the approver set, risk tier, and approved time window into a single HMAC tag anchored to the FAM-DC CAP-CR receipt for the target rack. A signer added after the fact changes the approver set hash; a risk tier downgraded to bypass full CAB diverges CRQ.2; work started before the approved window is forensically captioned at AWP-CR comparison time.",
    icon: <ClipboardList className="w-5 h-5" />, color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/6",
  },
  {
    id: "GP-#342", code: "AWP-CR", pcm: "PCM-CCXXIX",
    title: "Authorized Work Permit Receipt",
    std: "OSHA 29 CFR 1910.147 (LOTO) · NFPA 70E · Uptime Institute M&O Stamp · TIA-942-B · IEC 61511",
    desc: "Lockout/tagout permits in data centers are paper forms or PDF records — there is no cryptographic binding between the permit, the approved change request, and the personnel who performed the work. AWP-CR seals the authorized personnel list, LOTO circuit scope, safety officer sign-off, and CRQ-CR tag into a single receipt. An unlisted technician performing work cannot be retroactively added without breaking AWP.1; an unplanned circuit touched outside permit scope diverges AWP.2 permanently.",
    icon: <Lock className="w-5 h-5" />, color: "text-amber-400", border: "border-amber-500/30", bg: "bg-amber-500/6",
  },
  {
    id: "GP-#343", code: "WEX-CR", pcm: "PCM-CCXXX",
    title: "Work Execution Receipt",
    std: "ANSI/TIA-942 O&M documentation · ITIL v4 incident/problem bridge · DCIM integration · ISO 27001 A.12.1.2",
    desc: "The gap between plan and reality lives in the execution record. DCIM systems record what was planned; paper sign-off sheets record what happened — neither is cryptographically bound to the permit. WEX-CR seals actual duration, the technician who closed the permit, the deviation flag, and restored circuits into a receipt anchored to AWP-CR. An undeclared deviation that surfaces in PCF-CR produces a permanent divergence between WEX.2 and PCF.2 that cannot be retroactively corrected.",
    icon: <Wrench className="w-5 h-5" />, color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/6",
  },
  {
    id: "GP-#344", code: "PCF-CR", pcm: "PCM-CCXXXI",
    title: "Post-Change Functional Receipt",
    std: "NIST SP 800-128 §3.4 · ISO 27001 A.12.1.2 · CMMI Level 3 CM 3.1 · SOX ITGC · COBIT 2019 BAI06",
    desc: "CMDB records are notoriously stale — assets moved, replaced, or added without being recorded. PCF-CR seals per-circuit test results (pass/fail/partial), a configuration baseline diff hash (before/after CMDB snapshot), and the final sign-off chain into a receipt anchored to WEX-CR. A CMDB update that differs from the approved change diverges PCF.2 and propagates into every downstream PCF-CR via the prevPcfTag chain — making a stale CMDB a permanent forensic artifact across every subsequent audit interval.",
    icon: <CheckSquare className="w-5 h-5" />, color: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/6",
  },
];

// ── main ──────────────────────────────────────────────────────────────────────

export default function ChangeControlChain() {
  const keyRef = useRef<CryptoKey | null>(null);
  const [ready, setReady] = useState(false);
  const [faultActive, setFaultActive] = useState(false);

  const [crqEvents, setCrqEvents] = useState<CrqReceipt[]>([]);
  const [awpEvents, setAwpEvents] = useState<AwpReceipt[]>([]);
  const [wexEvents, setWexEvents] = useState<WexReceipt[]>([]);
  const [pcfEvents, setPcfEvents] = useState<PcfReceipt[]>([]);

  const prevCrq = useRef("0".repeat(64));
  const prevAwp = useRef("0".repeat(64));
  const prevWex = useRef("0".repeat(64));
  const prevPcf = useRef("0".repeat(64));

  // simulated upstream FAM-DC CAP-CR tag
  const capTag = useRef("b7e3f2a0c1d4e8f9" + "b7e3f2a0c1d4e8f9" + "b7e3f2a0c1d4e8f9" + "b7e3f2a0");

  const scanN = useRef(0);

  useEffect(() => {
    let disposed = false;
    initCcKey().then(k => {
      if (disposed) return;
      keyRef.current = k;
      setReady(true);
    });
    return () => {
      disposed = true;
      keyRef.current = null;
    };
  }, []);

  const runScan = useCallback(async (fault: boolean) => {
    const key = keyRef.current;
    if (!key) return;
    const now = Date.now();
    const n = scanN.current++;

    const riskTier: ChangeRiskTier = fault
      ? pick(["standard", "significant"] as ChangeRiskTier[], n)
      : pick(["significant", "standard", "significant", "emergency"] as ChangeRiskTier[], n);

    const approverCount = riskTier === "emergency" ? 2 : riskTier === "significant" ? 3 : 4;
    const approvers = fault
      ? CAB_APPROVERS.slice(0, approverCount - 1)   // one signer missing (fault: quorum failure)
      : CAB_APPROVERS.slice(0, approverCount);

    const changeId = `CHG-${String(20000 + n).padStart(5, "0")}`;
    const rackId = `RACK-${String(Math.floor(rng(1, 24, n))).padStart(2, "0")}`;
    const windowStart = now - 3_600_000;
    const windowEnd = now + 7_200_000;

    // ── CRQ-CR
    const crq = await mintCrqReceipt(key, {
      changeId, siteId: "DC-ASHBURN-01", rackId,
      description: pick(DESCRIPTIONS, n),
      riskTier,
      cabApprovers: approvers,
      approvedStartUtc: windowStart,
      approvedEndUtc: windowEnd,
      prevCapReceiptTag: capTag.current,
      issuedAt: now,
      prevCrqTag: prevCrq.current,
    });
    if (keyRef.current !== key) return;
    prevCrq.current = crq.tag;
    setCrqEvents(p => [crq, ...p].slice(0, 5));

    // ── AWP-CR
    const personnelPool = fault
      ? [...TECH_IDS.slice(0, 2), "TECH-UNAUTH"]   // unauthorised tech (fault)
      : TECH_IDS.slice(0, Math.floor(rng(2, 4, n)));
    const circuitPool = fault
      ? [...CIRCUITS.slice(0, 2), "CIRCUIT-UNPLANNED"]  // unplanned circuit (fault)
      : CIRCUITS.slice(0, Math.floor(rng(2, 4, n + 1)));
    const permitNum = `WP-${String(90000 + n).padStart(5, "0")}`;
    const estDuration = Math.floor(rng(30, 120, n + 2));

    const awp = await mintAwpReceipt(key, {
      permitNumber: permitNum,
      changeId,
      authorizedPersonnel: personnelPool,
      safetyOfficerId: pick(SAFETY_OFFICERS, n + 3),
      lotoCircuits: circuitPool,
      lotoType: pick(["electrical", "pneumatic", "thermal"] as const, n + 4),
      estimatedDurationMin: estDuration,
      prevCrqReceiptTag: crq.tag,
      issuedAt: now + 5,
      prevAwpTag: prevAwp.current,
    });
    if (keyRef.current !== key) return;
    prevAwp.current = awp.tag;
    setAwpEvents(p => [awp, ...p].slice(0, 5));

    // ── WEX-CR
    const deviationFlag = fault && n % 2 === 0;
    const actualDuration = fault
      ? Math.floor(estDuration * rng(1.4, 2.2, n + 5))
      : Math.floor(estDuration * rng(0.8, 1.1, n + 5));
    const closedBy = fault && n % 3 === 0
      ? "TECH-UNAUTH"      // closed by unauthorised person
      : pick(personnelPool.filter(t => !t.includes("UNAUTH")).length > 0
          ? personnelPool.filter(t => !t.includes("UNAUTH"))
          : TECH_IDS, n + 6);

    const wex = await mintWexReceipt(key, {
      workOrderId: pick(WORK_ORDER_IDS, n),
      permitNumber: permitNum,
      closedByTechId: closedBy,
      actualDurationMin: actualDuration,
      deviationFlag,
      deviationDescription: deviationFlag
        ? pick(["Unexpected cable interference — rerouted", "CRAC unit blocked aisle access — workaround used",
                "Additional PDU feed found — documented"], n + 7)
        : "",
      affectedCircuitsRestored: circuitPool,
      prevAwpReceiptTag: awp.tag,
      issuedAt: now + 10,
      prevWexTag: prevWex.current,
    }, estDuration);
    if (keyRef.current !== key) return;
    prevWex.current = wex.tag;
    setWexEvents(p => [wex, ...p].slice(0, 5));

    // ── PCF-CR
    const testKeys = circuitPool.slice(0, Math.min(circuitPool.length, 4));
    const testResults: Record<string, TestResult> = {};
    testKeys.forEach((c, i) => {
      testResults[c] = fault && i === 0 ? "fail" : fault && i === 1 ? "partial" : "pass";
    });
    const failCount = Object.values(testResults).filter(v => v === "fail").length;
    const cmdbUpdated = !(fault && n % 4 === 0);

    const pcf = await mintPcfReceipt(key, {
      changeId, rackId,
      testResults,
      baselineDiffHash: fault
        ? "ffffffffffffffff" + cmdbUpdated.toString()  // dirty diff (fault)
        : `${crq.shortTag}${awp.shortTag}`,
      verifiedByIds: [closedBy, pick(CAB_APPROVERS, n + 8)],
      allCircuitsRestored: !fault || failCount === 0,
      baselineUpdatedInCmdb: cmdbUpdated,
      prevWexReceiptTag: wex.tag,
      issuedAt: now + 15,
      prevPcfTag: prevPcf.current,
    });
    if (keyRef.current !== key) return;
    prevPcf.current = pcf.tag;
    setPcfEvents(p => [pcf, ...p].slice(0, 5));

    if (fault) capTag.current = "de" + capTag.current.slice(2);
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

  const latestCrq = crqEvents[0];
  const latestAwp = awpEvents[0];
  const latestWex = wexEvents[0];
  const latestPcf = pcfEvents[0];

  const anyFault = faultActive ||
    latestWex?.executionStatus !== "on-plan" ||
    latestPcf?.verificationStatus !== "verified";

  return (
    <div className="min-h-screen bg-background text-foreground font-mono">

      {/* ── Hero ── */}
      <div className={`relative overflow-hidden border-b transition-colors duration-700 ${
        anyFault ? "border-red-500/40 bg-red-950/6" : "border-primary/20"
      }`}>
        <div className="absolute inset-0 pointer-events-none">
          {[0,1,2].map(n => (
            <motion.div key={n} className="absolute rounded-full"
              style={{ top: "50%", left: "50%", transform: "translate(-50%,-50%)",
                border: `1px solid ${anyFault ? "rgba(239,68,68,0.06)" : "rgba(6,182,212,0.06)"}` }}
              animate={{ width: ["10px","480px"], height: ["10px","480px"], opacity: [0.6, 0] }}
              transition={{ duration: 5, repeat: Infinity, delay: n * 1.6, ease: "linear" }} />
          ))}
        </div>
        <div className="container mx-auto px-6 py-10 relative z-10">
          <div className="flex items-start justify-between gap-6 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 mb-3">
                <ClipboardList className={`w-5 h-5 ${anyFault ? "text-red-400" : "text-primary"}`} />
                <span className="text-[13px] tracking-[0.18em] text-muted-foreground">
                  FAM-CC · GP-#341–#344 · PCM-CCXXVIII–CCXXXI
                </span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight mb-1">
                Change Control &{" "}
                <span className={anyFault ? "text-red-400" : "text-primary"}>
                  Work Permit Chain
                </span>
              </h1>
              <p className="text-sm text-muted-foreground max-w-xl mb-4">
                Live WebCrypto HMAC-SHA-256 chains closing four change management
                forensic gaps. CRQ-CR → AWP-CR → WEX-CR → PCF-CR.
                Bridges upstream FAM-DC CAP-CR.
              </p>

              {/* chain pipeline */}
              <div className="max-w-lg">
                <StepPipeline crq={latestCrq} awp={latestAwp} wex={latestWex} pcf={latestPcf} fault={anyFault} />
              </div>
            </div>

            <div className="flex flex-col items-end gap-4">
              {/* signers badge */}
              {latestCrq && (
                <div className={`rounded border px-3 py-2 text-center ${
                  anyFault ? "border-red-500/40 bg-red-500/8" : "border-violet-500/30 bg-violet-500/6"
                }`}>
                  <div className={`text-2xl font-bold ${anyFault ? "text-red-400" : "text-violet-400"}`}>
                    {latestCrq.approverCount}
                  </div>
                  <div className="text-[13px] text-muted-foreground">CAB signers</div>
                  <div className={`text-[13px] mt-0.5 ${anyFault ? "text-red-400" : "text-muted-foreground/60"}`}>
                    {latestCrq.input.riskTier.toUpperCase()} · {latestCrq.input.rackId}
                  </div>
                </div>
              )}
              <button onClick={injectFault} disabled={faultActive}
                className={`px-5 py-2 rounded border text-xs font-bold tracking-wider transition-all ${
                  faultActive
                    ? "border-red-500/50 text-red-400 bg-red-500/10 cursor-not-allowed"
                    : "border-primary/50 text-primary bg-primary/8 hover:bg-primary/15"
                }`}>
                {faultActive ? "⚠ DEVIATION IN PROGRESS" : "⚠ INJECT FAULT (DEVIATION + CMDB DRIFT)"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── 4-column live data ── */}
      <div className="container mx-auto px-6 py-8 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">

        {/* CRQ-CR */}
        <PermitCard title="CHANGE REQUEST — CRQ-CR"
          icon={<ClipboardList className="w-4 h-4" />}
          color="text-violet-400" border="border-violet-500/20" bg="bg-violet-500/3">
          {latestCrq ? (
            <>
              <div className="space-y-1">
                <KV k="change ID" v={latestCrq.input.changeId} />
                <KV k="rack" v={latestCrq.input.rackId} />
                <KV k="risk tier" v={latestCrq.input.riskTier} />
                <KV k="CAB signers" v={`${latestCrq.approverCount} (${latestCrq.input.cabApprovers.join(", ")})`} warn={latestCrq.approverCount < 3} />
                <KV k="window" v={`${fmt1(latestCrq.windowHours)} h approved`} />
                <KV k="CAP-CR anchor" v={fmtTag(latestCrq.input.prevCapReceiptTag)} />
              </div>
              <div className="text-[13px] text-muted-foreground/60 truncate max-w-full border border-muted/10 rounded px-2 py-1">
                {latestCrq.input.description}
              </div>
              <div className="space-y-1">
                <AnimatePresence mode="popLayout">
                  {crqEvents.map((ev, i) => (
                    <motion.div key={ev.tag} layout
                      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1 - i * 0.18, y: 0 }} exit={{ opacity: 0 }}>
                      <TagRow tag={ev.tag} extra={`${ev.approverCount} signers · ${ev.input.riskTier}`}
                        fault={ev.approverCount < 3} />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          ) : <div className="text-xs text-muted-foreground">Awaiting CAB…</div>}
        </PermitCard>

        {/* AWP-CR */}
        <PermitCard title="WORK PERMIT — AWP-CR"
          icon={<Lock className="w-4 h-4" />}
          color="text-amber-400" border="border-amber-500/20" bg="bg-amber-500/3">
          {latestAwp ? (
            <>
              <div className="space-y-1">
                <KV k="permit #" v={latestAwp.input.permitNumber} />
                <KV k="LOTO type" v={latestAwp.input.lotoType} />
                <KV k="personnel" v={latestAwp.input.authorizedPersonnel.join(", ")}
                  warn={latestAwp.input.authorizedPersonnel.some(t => t.includes("UNAUTH"))} />
                <KV k="circuits" v={latestAwp.circuitCount.toString()}
                  warn={latestAwp.input.lotoCircuits.some(c => c.includes("UNPLANNED"))} />
                <KV k="safety officer" v={latestAwp.input.safetyOfficerId} />
                <KV k="est. duration" v={`${latestAwp.input.estimatedDurationMin} min`} />
              </div>
              {latestAwp.input.lotoCircuits.some(c => c.includes("UNPLANNED")) && (
                <div className="text-[13px] text-red-400 border border-red-500/30 bg-red-500/6 rounded px-2 py-1">
                  ⚠ UNPLANNED CIRCUIT IN SCOPE — AWP.2 DIVERGENCE
                </div>
              )}
              {latestAwp.input.authorizedPersonnel.some(t => t.includes("UNAUTH")) && (
                <div className="text-[13px] text-red-400 border border-red-500/30 bg-red-500/6 rounded px-2 py-1">
                  ⚠ UNAUTHORISED TECHNICIAN — AWP.1 DIVERGENCE
                </div>
              )}
              <div className="space-y-1">
                <AnimatePresence mode="popLayout">
                  {awpEvents.map((ev, i) => (
                    <motion.div key={ev.tag} layout
                      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1 - i * 0.18, y: 0 }} exit={{ opacity: 0 }}>
                      <TagRow tag={ev.tag}
                        extra={`${ev.input.permitNumber} · ${ev.circuitCount} circuits`}
                        fault={ev.input.lotoCircuits.some(c => c.includes("UNPLANNED")) ||
                               ev.input.authorizedPersonnel.some(t => t.includes("UNAUTH"))} />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          ) : <div className="text-xs text-muted-foreground">Awaiting permit…</div>}
        </PermitCard>

        {/* WEX-CR */}
        <PermitCard title="EXECUTION — WEX-CR"
          icon={<Wrench className="w-4 h-4" />}
          color="text-orange-400" border="border-orange-500/20" bg="bg-orange-500/3">
          {latestWex ? (
            <>
              <div className="space-y-1">
                <KV k="work order" v={latestWex.input.workOrderId} />
                <KV k="closed by" v={latestWex.input.closedByTechId}
                  warn={latestWex.input.closedByTechId.includes("UNAUTH")} />
                <KV k="actual duration" v={`${latestWex.input.actualDurationMin} min`}
                  warn={Math.abs(latestWex.durationVariancePct) > 30} />
                <KV k="variance" v={`${latestWex.durationVariancePct >= 0 ? "+" : ""}${fmt1(latestWex.durationVariancePct)}%`}
                  warn={Math.abs(latestWex.durationVariancePct) > 30} />
                <KV k="deviation" v={latestWex.executionStatus} warn={latestWex.executionStatus !== "on-plan"} />
              </div>
              {latestWex.input.deviationFlag && latestWex.input.deviationDescription && (
                <div className="text-[13px] text-amber-400 border border-amber-500/25 bg-amber-500/6 rounded px-2 py-1">
                  DEVIATION: {latestWex.input.deviationDescription}
                </div>
              )}
              {latestWex.executionStatus === "major-deviation" && (
                <div className="text-[13px] text-red-400 border border-red-500/30 bg-red-500/6 rounded px-2 py-1">
                  ⚠ MAJOR DEVIATION — WEX.2 DIVERGENCE — PCF-CR WILL DIVERGE
                </div>
              )}
              <div className="space-y-1">
                <AnimatePresence mode="popLayout">
                  {wexEvents.map((ev, i) => (
                    <motion.div key={ev.tag} layout
                      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1 - i * 0.18, y: 0 }} exit={{ opacity: 0 }}>
                      <TagRow tag={ev.tag}
                        extra={`${ev.executionStatus} · var=${fmt1(ev.durationVariancePct)}%`}
                        fault={ev.executionStatus !== "on-plan"} />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          ) : <div className="text-xs text-muted-foreground">Awaiting execution…</div>}
        </PermitCard>

        {/* PCF-CR */}
        <PermitCard title="VERIFICATION — PCF-CR"
          icon={<CheckSquare className="w-4 h-4" />}
          color="text-emerald-400" border="border-emerald-500/20" bg="bg-emerald-500/3">
          {latestPcf ? (
            <>
              <div className={`text-center py-2 rounded border mb-1 ${
                latestPcf.verificationStatus === "verified"
                  ? "border-emerald-500/30 bg-emerald-500/6 text-emerald-400"
                  : latestPcf.verificationStatus === "cmdb-drift"
                  ? "border-red-500/30 bg-red-500/6 text-red-400"
                  : latestPcf.verificationStatus === "failed"
                  ? "border-red-500/30 bg-red-500/6 text-red-400"
                  : "border-amber-500/30 bg-amber-500/6 text-amber-400"
              }`}>
                <div className="text-sm font-bold">{latestPcf.verificationStatus.replace("-", " ").toUpperCase()}</div>
                <div className="text-[13px] opacity-60 mt-0.5">
                  {latestPcf.passCount}P · {latestPcf.failCount}F · {latestPcf.partialCount}partial
                </div>
              </div>
              <div className="space-y-1">
                {Object.entries(latestPcf.input.testResults).map(([circuit, result]) => (
                  <div key={circuit} className="flex justify-between text-[13px]">
                    <span className="text-muted-foreground truncate max-w-[100px]">{circuit}</span>
                    <span className={
                      result === "pass" ? "text-emerald-400" :
                      result === "fail" ? "text-red-400 font-bold" : "text-amber-400"
                    }>{result}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-0.5 text-[13px]">
                <KV k="CMDB updated" v={latestPcf.input.baselineUpdatedInCmdb ? "yes" : "NO — DRIFT"}
                  warn={!latestPcf.input.baselineUpdatedInCmdb} />
                <KV k="circuits restored" v={latestPcf.input.allCircuitsRestored ? "all" : "INCOMPLETE"}
                  warn={!latestPcf.input.allCircuitsRestored} />
                <KV k="verifiers" v={latestPcf.input.verifiedByIds.join(", ")} />
              </div>
              {latestPcf.verificationStatus === "cmdb-drift" && (
                <div className="text-[13px] text-red-400 border border-red-500/30 bg-red-500/6 rounded px-2 py-1">
                  ⚠ CMDB NOT UPDATED — PCF.2 DIVERGENCE — PROPAGATES VIA prevPcfTag
                </div>
              )}
              <div className="space-y-1">
                <AnimatePresence mode="popLayout">
                  {pcfEvents.map((ev, i) => (
                    <motion.div key={ev.tag} layout
                      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1 - i * 0.18, y: 0 }} exit={{ opacity: 0 }}>
                      <TagRow tag={ev.tag}
                        extra={`${ev.verificationStatus} · ${ev.passCount}P${ev.failCount > 0 ? `/${ev.failCount}F` : ""}`}
                        fault={ev.verificationStatus !== "verified"} />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </>
          ) : <div className="text-xs text-muted-foreground">Awaiting verification…</div>}
        </PermitCard>
      </div>

      {/* ── Invention cards ── */}
      <div className="container mx-auto px-6 pb-12">
        <div className="flex items-center gap-3 mb-6">
          <GitMerge className="w-5 h-5 text-primary" />
          <h2 className="text-sm font-bold tracking-wider">FAM-CC INVENTIONS — GP-#341 through GP-#344</h2>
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

        {/* topology notes */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border border-primary/20 bg-primary/4 p-4 text-xs text-muted-foreground">
            <span className="text-primary font-bold">Chain topology</span> —
            CRQ-CR (CAB approval) → AWP-CR (work permit, prevCrqReceiptTag) →
            WEX-CR (execution, prevAwpReceiptTag) → PCF-CR (verification, prevWexReceiptTag).
            CRQ-CR binds the upstream FAM-DC CAP-CR tag, tying the entire
            change audit trail to the rack's physical capacity and thermal
            state at the moment of CAB authorization.
          </div>
          <div className="rounded-lg border border-red-500/20 bg-red-500/4 p-4 text-xs text-muted-foreground">
            <span className="text-red-400 font-bold">Forensic gap closed</span> —
            An undeclared WEX deviation that surfaces in PCF testing produces a permanent
            divergence between WEX.2 and PCF.2 that cannot be retroactively corrected —
            the two receipts exist independently in the chain. A CMDB that wasn't updated
            after the change diverges PCF.2 and propagates via prevPcfTag into every
            subsequent audit interval, making stale-CMDB a forensic artifact rather than
            a silent operational debt.
          </div>
        </div>
      </div>
    </div>
  );
}
