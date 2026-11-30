/**
 * WatchdogGovernance — FAM-WG: Watchdog Governance Oracle hub.
 *
 * Four inventions (GP-#520–#523) turning the RTOS hardware watchdog timer
 * from a one-bit reset mechanism into a governance oracle that mints
 * tamper-evident PCM receipts of system state, failures, and recovery.
 */
import { useState, useCallback, useEffect, useRef } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Zap, Clock, AlertTriangle, RotateCcw, GitBranch, X, Copy, CheckCheck } from "lucide-react";

const bg     = "#060a0c";
const card   = "#0c1014";
const border = "rgba(255,255,255,0.07)";
const GOLD   = "#fbbf24";
const GREEN  = "#34d399";
const CYAN   = "#22d3ee";
const ORANGE = "#f97316";
const VIOLET = "#a78bfa";
const RED    = "#f87171";
const fg     = "#eef2f6";
const muted  = "rgba(238,242,246,0.55)";
const mono   = "'JetBrains Mono', monospace";

interface Innovation {
  tag: string; gp: string; pcm: string; color: string;
  Icon: React.ElementType;
  title: string; oneLiner: string; body: string;
  steps: string[]; receiptPrefix: string;
  VisualFn: (p: number, tick: number) => React.ReactNode;
}

const INNOVATIONS: Innovation[] = [
  {
    tag: "WDGR-CR", gp: "GP-#520", pcm: "PCM-CCCCVII", color: GOLD,
    Icon: Clock,
    title: "Watchdog Governance Receipt",
    oneLiner: "Watchdog tick count + CRTA hash chain = unforgeable liveness proof.",
    body: "The RTOS hardware watchdog counter ticks continuously. Each tick interval becomes a CRTA receipt node — WDGR[n] = HMAC(WDGR[n-1] || tick || taskStateHash). An attacker who silences the watchdog silences the CRTA chain. The absence of receipts IS the evidence of compromise. Liveness and governance are now the same thing.",
    steps: ["Initialising watchdog CRTA chain…", "Binding tick-0 to genesis receipt…", "Running tick-1: HMAC(prev || state)…", "Running tick-2: chain extended…", "Sealing WDGR-CR receipt…"],
    receiptPrefix: "WDGR",
    VisualFn: (p, tick) => {
      const rows = [
        { n: 0, hash: "a3f7c2e1b84d09f6", state: "NOMINAL", ts: "14:23:05.000" },
        { n: 1, hash: "8b2e4d6f1c7a3e09", state: "NOMINAL", ts: "14:23:06.000" },
        { n: 2, hash: "f1a9c7e3b5d2f840", state: "NOMINAL", ts: "14:23:07.000" },
      ];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <p style={{ fontSize: 9, fontFamily: mono, color: muted, textTransform: "uppercase" as const, letterSpacing: "0.12em", margin: "0 0 6px" }}>WDGR CRTA Chain</p>
          {rows.map((r, i) => (
            <div key={r.n} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 9px", borderRadius: 7, background: p > i * 0.28 ? `${GOLD}10` : "rgba(255,255,255,0.02)", border: `1px solid ${p > i * 0.28 ? GOLD + "35" : "rgba(255,255,255,0.06)"}`, transition: "all 0.4s" }}>
              <span style={{ fontSize: 9, fontFamily: mono, color: GOLD, width: 28, flexShrink: 0 }}>T[{r.n}]</span>
              <span style={{ fontSize: 9, fontFamily: mono, color: p > i * 0.28 ? GREEN : "rgba(255,255,255,0.1)", flex: 1, transition: "color 0.4s" }}>{r.hash}</span>
              <span style={{ fontSize: 8, fontFamily: mono, color: p > i * 0.28 ? muted : "transparent", transition: "color 0.3s" }}>{r.ts}</span>
            </div>
          ))}
          <div style={{ textAlign: "center", marginTop: 4 }}>
            <span style={{ fontSize: 8, fontFamily: mono, color: GOLD, opacity: 0.6 }}>WDGR[n] = HMAC(WDGR[n-1] ∥ tick ∥ taskStateHash)</span>
          </div>
        </div>
      );
    },
  },
  {
    tag: "WDFI-CR", gp: "GP-#521", pcm: "PCM-CCCCVIII", color: RED,
    Icon: AlertTriangle,
    title: "Failure Inception Receipt",
    oneLiner: "System state frozen at the exact moment before watchdog reset — the forensic artifact regulators will require.",
    body: "Before a watchdog-triggered reset, the RTOS snapshots the complete task state table — every task name, state, stack usage, and last-run timestamp — into a sealed WDFI-CR receipt. A watchdog reset is no longer an information loss event. It is a forensic artifact. Post-accident investigations in nuclear and safety-critical OT environments now have a machine-verifiable record of the exact system state at failure inception.",
    steps: ["Watchdog trip detected…", "Snapshotting task state table…", "Binding stack watermarks…", "Sealing failure timestamp…", "Committing WDFI-CR receipt…"],
    receiptPrefix: "WDFI",
    VisualFn: (p) => {
      const tasks = [
        { name: "TASK_CTRL",  state: "BLOCKED",    stack: "2048/4096", ts: "14:23:07.441", alert: false },
        { name: "TASK_IO",    state: "RUNNING",    stack: "1024/2048", ts: "14:23:07.442", alert: true  },
        { name: "TASK_COMM",  state: "SUSPENDED",  stack: "512/1024",  ts: "14:23:06.992", alert: false },
        { name: "TASK_SAFE",  state: "READY",      stack: "768/1536",  ts: "14:23:07.100", alert: false },
      ];
      const frozen = p > 0.6;
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <p style={{ fontSize: 9, fontFamily: mono, color: muted, textTransform: "uppercase" as const, letterSpacing: "0.12em", margin: 0 }}>Task State Table</p>
            {frozen && <span style={{ fontSize: 8, fontFamily: mono, padding: "1px 6px", borderRadius: 3, background: `${RED}20`, border: `1px solid ${RED}40`, color: RED }}>FROZEN AT FAILURE</span>}
          </div>
          {tasks.map((t, i) => (
            <div key={t.name} style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 8px", borderRadius: 6, background: p > i * 0.2 ? (t.alert && frozen ? `${RED}10` : "rgba(255,255,255,0.025)") : "transparent", border: `1px solid ${p > i * 0.2 ? (t.alert && frozen ? RED + "40" : "rgba(255,255,255,0.06)") : "transparent"}`, transition: "all 0.4s" }}>
              <span style={{ fontSize: 9, fontFamily: mono, color: t.alert && frozen ? RED : GOLD, width: 72, flexShrink: 0 }}>{t.name}</span>
              <span style={{ fontSize: 8, fontFamily: mono, color: t.alert && frozen ? RED : muted, width: 60, flexShrink: 0 }}>{t.state}</span>
              <span style={{ fontSize: 8, fontFamily: mono, color: muted, flex: 1 }}>{t.stack}</span>
              <span style={{ fontSize: 8, fontFamily: mono, color: p > i * 0.2 ? "rgba(238,242,246,0.3)" : "transparent" }}>{t.ts}</span>
            </div>
          ))}
        </div>
      );
    },
  },
  {
    tag: "WDRC-CR", gp: "GP-#522", pcm: "PCM-CCCCIX", color: GREEN,
    Icon: RotateCcw,
    title: "Recovery Governance Receipt",
    oneLiner: "The path from watchdog reset to operational — every step receipted, every milestone sealed.",
    body: "Recovery from a watchdog reset must be as governed as the failure itself. WDRC-CR receipts each milestone in the recovery sequence: Boot → SelfTest → InitDrivers → SpawnTasks → Operational. Each step is bound to its completion timestamp, the health check result, and the prior WDFI-CR failure receipt. For safety-critical systems, recovery IS a governance event — and now it has a tamper-evident chain.",
    steps: ["Binding WDFI-CR failure receipt…", "Receipting Boot milestone…", "Receipting SelfTest result…", "Receipting task spawn sequence…", "Sealing WDRC-CR receipt…"],
    receiptPrefix: "WDRC",
    VisualFn: (p) => {
      const milestones = [
        { label: "Boot",        ms: 0,   color: GOLD  },
        { label: "SelfTest",    ms: 145, color: CYAN  },
        { label: "InitDrivers", ms: 312, color: VIOLET },
        { label: "SpawnTasks",  ms: 456, color: ORANGE },
        { label: "Operational", ms: 601, color: GREEN },
      ];
      return (
        <div style={{ position: "relative", paddingTop: 24, paddingBottom: 8 }}>
          <div style={{ position: "absolute", top: 16, left: "5%", right: "5%", height: 2, background: "rgba(255,255,255,0.06)", borderRadius: 1 }} />
          <div style={{ position: "absolute", top: 16, left: "5%", width: `${Math.min(p * 1.1, 0.95) * 100}%`, height: 2, background: GREEN, borderRadius: 1, transition: "width 0.6s ease" }} />
          <div style={{ display: "flex", justifyContent: "space-between", padding: "0 5%" }}>
            {milestones.map((m, i) => (
              <div key={m.label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <div style={{ width: 10, height: 10, borderRadius: "50%", background: p > i * 0.2 ? m.color : "rgba(255,255,255,0.1)", border: `2px solid ${p > i * 0.2 ? m.color : "rgba(255,255,255,0.12)"}`, transition: "all 0.4s" }} />
                <span style={{ fontSize: 7, fontFamily: mono, color: p > i * 0.2 ? m.color : "rgba(255,255,255,0.2)", textAlign: "center" as const, transition: "color 0.4s" }}>{m.label}</span>
                <span style={{ fontSize: 7, fontFamily: mono, color: "rgba(255,255,255,0.2)" }}>{m.ms}ms</span>
              </div>
            ))}
          </div>
        </div>
      );
    },
  },
  {
    tag: "WDAG-CR", gp: "GP-#523", pcm: "PCM-CCCCX", color: VIOLET,
    Icon: GitBranch,
    title: "Watchdog Audit Genesis",
    oneLiner: "Multiple scattered reset events converge into one tamper-evident audit evidence spine.",
    body: "A system that has experienced three watchdog resets over its operational lifetime currently has three isolated log entries. WDAG-CR aggregates all WDFI-CR failure receipts and WDRC-CR recovery receipts into a single audit genesis chain. The genesis root IS the evidence spine for every post-maintenance review, regulatory inspection, and CISA incident report. One artifact. All resets. Continuous chain of custody.",
    steps: ["Loading WDFI-CR failure history…", "Aggregating WDRC-CR recovery receipts…", "Computing audit genesis root…", "Building evidence spine…", "Sealing WDAG-CR genesis…"],
    receiptPrefix: "WDAG",
    VisualFn: (p) => {
      const events = [
        { ts: "2026-04-12 09:57", type: "WDFI-CR", detail: "TASK_COMM deadlock" },
        { ts: "2026-05-31 02:14", type: "WDFI-CR", detail: "Stack overflow" },
        { ts: "2026-07-14 14:23", type: "WDFI-CR", detail: "IO timeout" },
      ];
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          {events.map((ev, i) => (
            <div key={ev.ts} style={{ display: "flex", alignItems: "center", gap: 8, opacity: p > i * 0.25 ? 1 : 0.15, transition: "opacity 0.4s" }}>
              <div style={{ width: 28, height: 28, borderRadius: 6, background: `${RED}15`, border: `1px solid ${RED}30`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <AlertTriangle style={{ width: 11, height: 11, color: RED }} />
              </div>
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: RED, margin: "0 0 1px" }}>{ev.type} · {ev.ts}</p>
                <p style={{ fontSize: 8, color: muted, margin: 0, fontFamily: mono }}>{ev.detail}</p>
              </div>
              {p > 0.8 && <span style={{ fontSize: 9, color: VIOLET }}>→ WDAG</span>}
            </div>
          ))}
          {p > 0.85 && (
            <div style={{ marginTop: 4, padding: "7px 10px", borderRadius: 8, background: `${VIOLET}10`, border: `1px solid ${VIOLET}35` }}>
              <p style={{ fontSize: 9, fontFamily: mono, color: VIOLET, margin: 0, fontWeight: 700 }}>WDAG-CR GENESIS ROOT · 3 events · continuous chain</p>
            </div>
          )}
        </div>
      );
    },
  },
];

async function deriveReceipt(prefix: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`WG|${prefix}|${Date.now()}`));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 18);
}

export default function WatchdogGovernance() {
  const [active, setActive] = useState<number | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [receipt, setReceipt] = useState("");
  const [done, setDone] = useState(false);
  const [tick, setTick] = useState(0);
  const [sealTag, setSealTag] = useState("");
  const [sealing, setSealing] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 1200);
    return () => clearInterval(id);
  }, []);

  const openModal = useCallback(async (idx: number) => {
    setActive(idx); setStepIdx(0); setProgress(0); setReceipt(""); setDone(false);
    const inv = INNOVATIONS[idx];
    for (let i = 0; i < inv.steps.length; i++) {
      await new Promise(r => setTimeout(r, 750));
      setStepIdx(i + 1);
      setProgress((i + 1) / inv.steps.length);
    }
    setReceipt(await deriveReceipt(inv.receiptPrefix));
    setDone(true);
  }, []);

  const closeModal = useCallback(() => setActive(null), []);

  const mintSeal = useCallback(async () => {
    setSealing(true);
    setSealTag(await deriveReceipt("WDGR-WG"));
    setSealing(false);
  }, []);

  useEffect(() => {
    document.body.style.overflow = active !== null ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [active]);

  const inv = active !== null ? INNOVATIONS[active] : null;

  return (
    <>
      <SiteMeta title="Watchdog Governance Oracle — FAM-WG GP-#520–#523 · Kojie Tools" description="Four RTOS watchdog governance inventions: liveness proof via CRTA chain, failure inception snapshot, recovery receipting, and audit genesis spine." />
      <div style={{ background: bg, minHeight: "100vh", color: fg, fontFamily: "'Inter', sans-serif" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: "48px 24px" }}>

          {/* Hero */}
          <div style={{ textAlign: "center", marginBottom: 52 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "5px 16px", borderRadius: 99, background: `${GOLD}12`, border: `1px solid ${GOLD}33`, marginBottom: 18 }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: GOLD, display: "inline-block", animation: `pulse 1.2s ease-in-out infinite` }} />
              <span style={{ fontSize: 10, fontFamily: mono, color: GOLD, textTransform: "uppercase" as const, letterSpacing: "0.18em", fontWeight: 700 }}>FAM-WG · GP-#520–#523 · Preparing</span>
            </div>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(2.2rem,4.5vw,3.2rem)", fontWeight: 700, margin: "0 0 14px", lineHeight: 1.12 }}>
              Watchdog<br /><span style={{ color: GOLD }}>Governance Oracle</span>
            </h1>
            <p style={{ fontSize: "clamp(0.9rem,2vw,1.05rem)", color: muted, maxWidth: 640, margin: "0 auto 10px", lineHeight: 1.72 }}>
              The hardware watchdog timer has produced one bit of information — reset or no reset — since 1980.
              FAM-WG turns it into a governance oracle: every tick is a liveness proof,
              every reset is a forensic artifact, every recovery is a receipted governance event.
            </p>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 12px", borderRadius: 6, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <Clock style={{ width: 10, height: 10, color: GOLD }} />
              <span style={{ fontSize: 10, fontFamily: mono, color: GOLD }}>WDT TICK · T[{tick}] · CRTA ACTIVE</span>
            </div>
          </div>

          {/* Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%,250px),1fr))", gap: 12, marginBottom: 44 }}>
            {INNOVATIONS.map((inv, i) => (
              <div key={inv.tag} style={{ background: card, border: `1px solid ${border}`, borderRadius: 14, padding: "18px 18px 14px", display: "flex", flexDirection: "column" }}
                onMouseEnter={e => (e.currentTarget.style.borderColor = `${inv.color}40`)}
                onMouseLeave={e => (e.currentTarget.style.borderColor = border)}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 8, background: `${inv.color}14`, border: `1px solid ${inv.color}30`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <inv.Icon style={{ width: 13, height: 13, color: inv.color }} />
                  </div>
                  <span style={{ fontSize: 9, fontFamily: mono, color: inv.color, fontWeight: 700, background: `${inv.color}14`, border: `1px solid ${inv.color}30`, padding: "2px 6px", borderRadius: 4 }}>{inv.tag}</span>
                  <span style={{ fontSize: 9, fontFamily: mono, color: muted, marginLeft: "auto" }}>{inv.gp}</span>
                </div>
                <h3 style={{ fontSize: 12, fontWeight: 700, color: fg, margin: "0 0 5px", lineHeight: 1.35 }}>{inv.title}</h3>
                <p style={{ fontSize: 11, color: muted, margin: "0 0 12px", lineHeight: 1.55, flex: 1 }}>{inv.oneLiner}</p>
                <button onClick={() => openModal(i)} style={{ width: "100%", padding: "7px 12px", borderRadius: 8, background: `${inv.color}16`, border: `1px solid ${inv.color}40`, color: inv.color, fontSize: 10, fontFamily: mono, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
                  <Zap style={{ width: 10, height: 10 }} /> Experience {inv.tag}
                </button>
              </div>
            ))}
          </div>

          {/* What RTOS safety certs miss */}
          <div style={{ background: card, border: `1px solid rgba(255,255,255,0.09)`, borderRadius: 14, padding: "24px 26px", marginBottom: 44 }}>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, margin: "0 0 14px" }}>What SafeRTOS and LynxOS Don't Certify</h2>
            <div style={{ fontFamily: mono, fontSize: 11, background: "rgba(255,255,255,0.02)", borderRadius: 9, padding: "14px 16px", color: muted, lineHeight: 1.8, marginBottom: 14 }}>
              IEC 61508 SIL 3 / IEC 62061 certifies that the RTOS <span style={{ color: GOLD }}>scheduler is correct</span>.<br />
              DO-178C Level A certifies that the <span style={{ color: GOLD }}>software logic is verified</span>.<br />
              ISO 26262 ASIL D certifies that the <span style={{ color: GOLD }}>hardware fault model is covered</span>.<br /><br />
              <span style={{ color: fg }}>None certify that a watchdog reset is a governed event with a tamper-evident record.</span><br />
              <span style={{ color: fg }}>None certify that recovery from reset is a receipted governance chain.</span><br />
              <span style={{ color: GOLD }}>FAM-WG adds the governance layer that no certification standard requires — yet.</span>
            </div>
            <p style={{ fontSize: 11, color: muted, margin: 0, lineHeight: 1.65 }}>
              NERC CIP-007 requires logging of security events. WDGR-CR makes every watchdog tick a security event.
              NRC 10 CFR 50 App. B Criterion XVII requires maintenance records. WDFI-CR and WDRC-CR are the maintenance receipts that don't exist yet.
            </p>
          </div>

          {/* Seal */}
          <div style={{ background: card, border: `1px solid rgba(255,255,255,0.08)`, borderRadius: 14, padding: "22px 22px 18px", marginBottom: 40 }}>
            <p style={{ fontSize: 10, fontFamily: mono, color: GOLD, textTransform: "uppercase" as const, letterSpacing: "0.16em", margin: "0 0 14px", fontWeight: 700 }}>FAM-WG Governance Seal</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8, marginBottom: 14 }}>
              {[{ k: "Family", v: "FAM-WG · Watchdog Governance Oracle" }, { k: "Claims", v: "GP-#520–#523 · 4 inventions" }, { k: "RTOS Basis", v: "SafeRTOS · FreeRTOS · VxWorks · QNX" }, { k: "Standards", v: "IEC 61508 · DO-178C · NERC CIP-007" }].map(r => (
                <div key={r.k} style={{ padding: "7px 10px", background: "rgba(255,255,255,0.02)", borderRadius: 7, border: "1px solid rgba(255,255,255,0.05)" }}>
                  <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: "0 0 2px" }}>{r.k}</p>
                  <p style={{ fontSize: 10, fontFamily: mono, color: fg, margin: 0 }}>{r.v}</p>
                </div>
              ))}
            </div>
            {sealTag && (
              <div style={{ background: `${GOLD}09`, border: `1px solid ${GOLD}33`, borderRadius: 9, padding: "10px 14px", marginBottom: 10 }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: "0 0 4px" }}>WDGR-CR Seal</p>
                <p style={{ fontSize: 12, fontFamily: mono, color: GOLD, fontWeight: 700, margin: 0 }}>WDGR-{sealTag.slice(0, 16).toUpperCase()}</p>
              </div>
            )}
            <button onClick={mintSeal} disabled={sealing} style={{ padding: "8px 20px", borderRadius: 9, background: GOLD, color: "#060a0c", fontSize: 11, fontFamily: mono, fontWeight: 700, border: "none", cursor: sealing ? "not-allowed" : "pointer", opacity: sealing ? 0.6 : 1 }}>
              {sealing ? "Sealing…" : "Mint WDGR-CR Seal"}
            </button>
          </div>

          {/* Patent table */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,210px),1fr))", gap: 10 }}>
            {INNOVATIONS.map(p => (
              <div key={p.tag} style={{ background: card, border: `1px solid ${border}`, borderRadius: 11, padding: "13px 15px" }}>
                <div style={{ display: "flex", gap: 6, marginBottom: 7, alignItems: "center" }}>
                  <span style={{ fontSize: 9, fontFamily: mono, color: p.color, background: `${p.color}14`, border: `1px solid ${p.color}30`, padding: "2px 5px", borderRadius: 4 }}>{p.tag}</span>
                  <span style={{ fontSize: 9, fontFamily: mono, color: muted, marginLeft: "auto" }}>{p.gp}</span>
                </div>
                <p style={{ fontSize: 11, fontWeight: 700, color: fg, margin: "0 0 3px", lineHeight: 1.35 }}>{p.title}</p>
                <p style={{ fontSize: 9, fontFamily: mono, color: "rgba(255,255,255,0.22)", margin: 0 }}>{p.pcm}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Modal */}
      {active !== null && inv && (
        <div onClick={e => { if (e.target === e.currentTarget) closeModal(); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.82)", backdropFilter: "blur(10px)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ background: "#0a0e12", border: `1px solid ${inv.color}40`, borderRadius: 18, padding: "28px 28px 24px", width: "100%", maxWidth: 500, position: "relative" }}>
            <button onClick={closeModal} style={{ position: "absolute", top: 12, right: 12, background: "transparent", border: "none", color: muted, cursor: "pointer" }}><X style={{ width: 15, height: 15 }} /></button>
            <div style={{ marginBottom: 18 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 7 }}>
                <span style={{ fontSize: 9, fontFamily: mono, color: inv.color, fontWeight: 700, background: `${inv.color}14`, border: `1px solid ${inv.color}30`, padding: "2px 8px", borderRadius: 4 }}>{inv.tag}</span>
                <span style={{ fontSize: 9, fontFamily: mono, color: muted }}>{inv.gp} · {inv.pcm}</span>
              </div>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 18, fontWeight: 700, color: fg, margin: "0 0 6px" }}>{inv.title}</h2>
              <p style={{ fontSize: 11, color: muted, margin: 0, lineHeight: 1.6 }}>{inv.body}</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 16 }}>
              {inv.steps.map((step, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, opacity: stepIdx > i ? 1 : 0.2, transition: "opacity 0.4s" }}>
                  <span style={{ width: 14, height: 14, borderRadius: "50%", background: stepIdx > i ? `${inv.color}20` : "rgba(255,255,255,0.03)", border: `1px solid ${stepIdx > i ? inv.color : "rgba(255,255,255,0.08)"}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 7, color: stepIdx > i ? inv.color : muted, flexShrink: 0 }}>{stepIdx > i ? "✓" : i + 1}</span>
                  <span style={{ fontSize: 10, fontFamily: mono, color: stepIdx > i ? fg : muted }}>{step}</span>
                </div>
              ))}
            </div>
            <div style={{ background: "rgba(255,255,255,0.02)", borderRadius: 9, padding: "12px", border: "1px solid rgba(255,255,255,0.05)", marginBottom: 14 }}>
              {inv.VisualFn(progress, tick)}
            </div>
            {done && receipt && (
              <div style={{ background: `${inv.color}09`, border: `1px solid ${inv.color}33`, borderRadius: 9, padding: "10px 14px", marginBottom: 10 }}>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: "0 0 4px", textTransform: "uppercase" as const, letterSpacing: "0.12em" }}>{inv.tag} Receipt</p>
                <p style={{ fontSize: 12, fontFamily: mono, color: inv.color, fontWeight: 700, margin: "0 0 2px" }}>{inv.receiptPrefix}-{receipt.slice(0, 16).toUpperCase()}</p>
                <p style={{ fontSize: 9, fontFamily: mono, color: muted, margin: 0 }}>FAM-WG · {inv.gp} · Nucleus-ready</p>
              </div>
            )}
            {done && <button onClick={closeModal} style={{ width: "100%", padding: "9px 14px", borderRadius: 8, background: inv.color, color: "#060a0c", fontWeight: 700, fontSize: 11, border: "none", cursor: "pointer", fontFamily: mono }}>View Governance Chain →</button>}
          </div>
        </div>
      )}
    </>
  );
}
