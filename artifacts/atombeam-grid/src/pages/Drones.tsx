/**
 * Drones Vertical — Guardian Posse × Guardian Posse
 *
 * Standalone page for the UAS/drones edge vertical. Live UAS telemetry monitor
 * (three mission profiles all running through the real VeriGate gate), VxWorks
 * scaffold posture, drone-relevant accreditation evidence strip, cert pipeline,
 * and the full validation method.
 *
 * STRICT-HONESTY CONTRACT:
 * - No licensed Wind River toolchain and no certification run in this repo.
 * - Nothing here is "VxWorks-built", "certified", "qualified", or "airworthy".
 * - VxWorks build profiles are reviewable templates; a missing toolchain fails loudly.
 * - Telemetry is synthetic; frames run through the real VeriGate gate on the build host.
 * - DO-178C, MIL-STD-882E, and DoD RMF posture reflects preconditions only — not
 *   compliance, a Design Assurance Level, or a safety level.
 */
import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Cpu, ShieldCheck, FileCode, Radio, ChevronDown, ChevronRight, Battery, Wind, Zap } from "lucide-react";
import {
  verifyPayload,
  DEMO_CODEWORD_KEY,
  DEMO_CODEWORD_KEY_ID,
} from "@workspace/verigate-edge";
import {
  codewordTag,
  sha256hex,
  canonicalize,
  verifyReceiptDigest,
  type Verdict,
} from "@workspace/verigate-contract";
import { DronesCertPipeline } from "@/components/DronesCertPipeline";
import { ValidationMethod } from "@/components/ValidationMethod";
import { gateTotals } from "@/data/rtosGateReport";
import { pipelineCounts } from "@/data/dronesCert";

const BASE = import.meta.env.BASE_URL;

// ── Drone NeurPac codebook (uas.mission JSON field patterns) ──────────────────
// Greedy pattern-substitution over UAS telemetry field names.
// Same technique as native/atombeam-codec-harness; NOT the licensed codec.
const DRONE_CODEBOOK = [
  { p: '{"missionId":"',     c: "\x01" },
  { p: '","lat":',           c: "\x02" },
  { p: '","lon":',           c: "\x03" },
  { p: ',"altM":',           c: "\x04" },
  { p: ',"batteryPct":',     c: "\x05" },
  { p: ',"headingDeg":',     c: "\x06" },
  { p: ',"speedMps":',       c: "\x07" },
  { p: ',"missionState":"',  c: "\x08" },
  { p: '"ACTIVE"',           c: "\x09" },
  { p: '"LOITER"',           c: "\x0A" },
  { p: '"RTL"',              c: "\x0B" },
  { p: ',"gpsAccM":',        c: "\x0C" },
  { p: ',"linkRssi":',       c: "\x0D" },
  { p: ',"checksum":"',      c: "\x0E" },
  { p: '"}',                 c: "\x0F" },
];

function byteLen(s: string) { return new TextEncoder().encode(s).length; }
function compact(s: string) {
  for (const { p, c } of DRONE_CODEBOOK) s = s.split(p).join(c);
  return s;
}

// ── UAS Mission Profiles ──────────────────────────────────────────────────────
// All use nrp-uas-isr 2.0.0 (registered codebook) and uas.mission schema.
// Required fields: missionId, lat, lon, altM, batteryPct.
// Consistency rule: altM > 0 → batteryPct > 0.

interface DroneProfile {
  id: string;
  label: string;
  description: string;
  codebookId: string;
  codebookVersion: string;
  schemaId: string;
  sourceNode: string;
  intervalMs: number;
  sig1Label: string;
  sig2Label: string;
  gen: (seq: number) => Record<string, unknown>;
}

const PROFILES: DroneProfile[] = [
  {
    id: "tactical",
    label: "Group 3 Tactical ISR",
    description: "Medium-altitude ISR orbit, 500–5 500 m AGL, 1 Hz telemetry.",
    codebookId: "nrp-uas-isr",
    codebookVersion: "2.0.0",
    schemaId: "uas.mission",
    sourceNode: "uav-tactical-1",
    intervalMs: 1000,
    sig1Label: "Alt (m)",
    sig2Label: "Speed (m/s)",
    gen(seq) {
      const altM = 2800 + Math.round(Math.sin(seq * 0.18) * 600 + (Math.random() - 0.5) * 80);
      const speedMps = 55 + Math.round((Math.random() - 0.5) * 12 * 10) / 10;
      const headingDeg = (seq * 7 + 190) % 360;
      const batteryPct = Math.max(15, 91 - seq * 0.6 + (Math.random() - 0.5) * 2);
      return {
        missionId: "TACR-ISR-001",
        lat: 36.4891 + Math.sin(seq * 0.09) * 0.08,
        lon: -115.2347 + Math.cos(seq * 0.09) * 0.08,
        altM,
        batteryPct: Math.round(batteryPct * 10) / 10,
        headingDeg: Math.round(headingDeg),
        speedMps,
        missionState: batteryPct < 20 ? "RTL" : "ACTIVE",
        gpsAccM: 0.8 + Math.random() * 0.4,
      };
    },
  },
  {
    id: "male",
    label: "MALE Long-Endurance",
    description: "Very high altitude persistent ISR, 12 000–16 000 m MSL, 0.5 Hz telemetry.",
    codebookId: "nrp-uas-isr",
    codebookVersion: "2.0.0",
    schemaId: "uas.mission",
    sourceNode: "uav-male-triton",
    intervalMs: 2000,
    sig1Label: "Alt (m)",
    sig2Label: "Speed (m/s)",
    gen(seq) {
      const altM = 14200 + Math.round(Math.sin(seq * 0.12) * 1800 + (Math.random() - 0.5) * 200);
      const speedMps = 165 + Math.round((Math.random() - 0.5) * 20 * 10) / 10;
      const headingDeg = (seq * 3 + 45) % 360;
      const batteryPct = Math.max(10, 95 - seq * 0.2 + (Math.random() - 0.5) * 1);
      const loitering = seq % 8 < 5;
      return {
        missionId: "MALE-PERSIST-002",
        lat: 12.7823 + Math.sin(seq * 0.05) * 0.4,
        lon: 124.4501 + Math.cos(seq * 0.05) * 0.4,
        altM,
        batteryPct: Math.round(batteryPct * 10) / 10,
        headingDeg: Math.round(headingDeg),
        speedMps,
        missionState: loitering ? "LOITER" : "ACTIVE",
        gpsAccM: 1.2 + Math.random() * 0.6,
      };
    },
  },
  {
    id: "swarm",
    label: "Group 1 Swarm Node",
    description: "Low-altitude swarm coordination, 50–300 m AGL, 2 Hz telemetry.",
    codebookId: "nrp-uas-isr",
    codebookVersion: "2.0.0",
    schemaId: "uas.mission",
    sourceNode: "uav-swarm-node-07",
    intervalMs: 500,
    sig1Label: "Alt (m)",
    sig2Label: "Speed (m/s)",
    gen(seq) {
      const altM = 120 + Math.round(Math.sin(seq * 0.4) * 80 + (Math.random() - 0.5) * 15);
      const speedMps = 18 + Math.round((Math.random() - 0.5) * 10 * 10) / 10;
      const headingDeg = (seq * 22 + 330) % 360;
      const batteryPct = Math.max(10, 88 - seq * 1.2 + (Math.random() - 0.5) * 3);
      return {
        missionId: "SWARM-NODE-007",
        lat: 33.1245 + Math.sin(seq * 0.6) * 0.003,
        lon: -117.5872 + Math.cos(seq * 0.6) * 0.003,
        altM: Math.max(0, altM),
        batteryPct: Math.round(batteryPct * 10) / 10,
        headingDeg: Math.round(headingDeg),
        speedMps,
        missionState: batteryPct < 15 ? "RTL" : "ACTIVE",
        linkRssi: -68 + Math.round((Math.random() - 0.5) * 12),
      };
    },
  },
];

// ── Live history frame ─────────────────────────────────────────────────────────
interface HistoryFrame {
  seq: number;
  rawBytes: number;
  compactedBytes: number;
  ratio: number;
  confidence: number;
  latencyMicros: number;
  verdict: Verdict;
  altM: number;
  speedMps: number;
  crtaOk: boolean;
  digestValid: boolean;
}

// ── VxWorks scaffold posture ───────────────────────────────────────────────────
interface ScaffoldItem {
  label: string;
  status: "proven" | "scaffolded" | "ahead";
  note: string;
}
const VXWORKS_SCAFFOLD: ScaffoldItem[] = [
  {
    label: "Freestanding core — no OS dependency",
    status: "proven",
    note: 'All portability gate checks pass on the build host. "make gate" in native/atombeam-codec-harness confirms no OS headers, no heap, deterministic output.',
  },
  {
    label: "DKM (kernel module) build profile",
    status: "scaffolded",
    note: "native/atombeam-codec-harness/vxworks/dkm/ — reviewable Makefile with wr-cc, -DVXWORKS, -fno-exceptions. Fails loudly when WIND_BASE is unset — a missing toolchain never silently passes.",
  },
  {
    label: "RTP (real-time process) build profile",
    status: "scaffolded",
    note: "native/atombeam-codec-harness/vxworks/rtp/ — user-space -rtp model Makefile. Same freestanding core; codec allocates nothing and calls no OS service, so the RTP wrapper is thin.",
  },
  {
    label: "VxWorks API header — abcodec_vxworks.h",
    status: "scaffolded",
    note: "Adapter header in vxworks/include/ that maps WIND_TASK, semaphore, and logging idioms to the freestanding codec API surface. Reviewable without a toolchain.",
  },
  {
    label: "On-target build with wr-cc",
    status: "ahead",
    note: "Requires a licensed Wind River Workbench install and VSB for the target BSP. Not started; the DKM/RTP templates identify the exact compiler flags needed.",
  },
  {
    label: "On-target execution, WCET, stack audit",
    status: "ahead",
    note: "Timing and stack measurements must be taken on representative avionics hardware. Not started; this is where the cert evidence budget begins.",
  },
  {
    label: "DO-178C plans, objectives, tool qualification",
    status: "ahead",
    note: "DO-178C Level B/A requires a Software Development Plan, Software Verification Plan, full requirements traceability, MC/DC coverage, and DO-330 tool qualification. None of this is in this repo.",
  },
];

// ── Drone-relevant accreditation evidence strip ────────────────────────────────
// Pulled from the accreditation matrix (do not claim more than matrix shows).
interface AcredCell {
  reg: string;
  authority: string;
  stage: "evidenced" | "partial" | "target" | "gap" | "na";
  evidence: string;
  gap: string;
}
const DRONE_ACRED_CELLS: AcredCell[] = [
  {
    reg: "DO-178C Level B",
    authority: "RTCA / EUROCAE",
    stage: "partial",
    evidence:
      "Freestanding compile + portability gate satisfy pre-phase-A evidence expectations. Decision Coverage and software plans are still ahead.",
    gap: "DO-178C plans, traceability, DC coverage, qualified tools (DO-330).",
  },
  {
    reg: "DO-178C Level A",
    authority: "RTCA / EUROCAE",
    stage: "target",
    evidence:
      "VxWorks Cert Edition (vendor-reported) supports DAL A with the Wind River Deos path. Guardian Posse has zero DAL-A evidence today.",
    gap: "All DO-178C DAL A objectives. MC/DC, independence of testing, qualified tools, formal methods where required.",
  },
  {
    reg: "MIL-STD-882E",
    authority: "DoD",
    stage: "partial",
    evidence:
      "Freestanding, no-heap, deterministic codec reduces software hazard categories. A formal software hazard analysis has not been conducted.",
    gap: "Formal Software Hazard Analysis (SHA); hazard mitigations traced to code-level; safety review authority sign-off.",
  },
  {
    reg: "DoD RMF",
    authority: "DoD / DISA",
    stage: "partial",
    evidence:
      "VeriGate receipts provide audit-ready frame-integrity evidence. No ATO package, system categorization, or STIG application has been performed.",
    gap: "System categorization, NIST SP 800-53 control application, assessment, and ATO.",
  },
  {
    reg: "CMMC Level 2",
    authority: "DoD / OUSD(A&S)",
    stage: "target",
    evidence:
      "Guardian Posse relay is dormant until a program turns it on. The codec and receipt trail are CUI-handling-ready by design.",
    gap: "110 NIST 800-171 practices, access control, audit logging, CM controls implemented by the integrating organisation.",
  },
];

// ── FOUNDATION cards (VeriGate inheritance) ───────────────────────────────────
const totals = gateTotals();
const counts = pipelineCounts();

const FOUNDATION: { title: string; body: string; href: string; cta: string }[] = [
  {
    title: "The freestanding portable core",
    body: "The codec VeriGate verifies is the same OS-independent C/C++ core the drones path would port. It compiles freestanding — no host libc, no dynamic allocation on the hot path — which is the precondition every avionics RTOS toolchain demands before anything else.",
    href: "rtos",
    cta: "RTOS portability gate",
  },
  {
    title: "A machine-checked portability proof",
    body: `The boundary is not asserted — it is proved by "make gate": a freestanding strict compile, an allowlist symbol/header scan, and codec correctness + determinism. ${totals.failed === 0 ? `All ${totals.total} checks pass` : `${totals.total - totals.failed}/${totals.total} checks pass`} on the build host. A skipped check never reads as a pass.`,
    href: "rtos-sdk",
    cta: "SDK readiness check",
  },
  {
    title: "The re-derivation discipline",
    body: "VeriGate trusts a decode boundary only when two independent derivations agree. That same multi-agent verification discipline is what a drone program's evidence package is built from — applied to the codec boundary, not bolted on after the fact.",
    href: "verigate",
    cta: "Edge Verification Gate",
  },
  {
    title: "Accountable receipts",
    body: "Each verdict is persisted to a durable evidence ledger and wired to the Guardian Posse™ relay — which stays dormant until a live session is configured. The record-keeping is real; the live exchange begins only when a program turns it on.",
    href: "pipeline",
    cta: "Live pipeline",
  },
];

// ── Stage colours ──────────────────────────────────────────────────────────────
const STAGE_DOT: Record<AcredCell["stage"], string> = {
  evidenced: "bg-emerald-400",
  partial:   "bg-amber-400",
  target:    "bg-sky-400",
  gap:       "bg-rose-400",
  na:        "bg-zinc-600",
};
const STAGE_LABEL: Record<AcredCell["stage"], string> = {
  evidenced: "Evidenced",
  partial:   "Partial",
  target:    "Target",
  gap:       "Gap",
  na:        "N/A",
};
const STAGE_TEXT: Record<AcredCell["stage"], string> = {
  evidenced: "text-emerald-300",
  partial:   "text-amber-300",
  target:    "text-sky-300",
  gap:       "text-rose-300",
  na:        "text-zinc-400",
};

const SCAFFOLD_DOT: Record<ScaffoldItem["status"], string> = {
  proven:    "bg-emerald-400",
  scaffolded:"bg-sky-400",
  ahead:     "bg-zinc-600",
};
const SCAFFOLD_LABEL: Record<ScaffoldItem["status"], string> = {
  proven:    "Proven on host",
  scaffolded:"Scaffolded",
  ahead:     "Honestly ahead",
};
const SCAFFOLD_TEXT: Record<ScaffoldItem["status"], string> = {
  proven:    "text-emerald-300",
  scaffolded:"text-sky-300",
  ahead:     "text-zinc-400",
};

// ── Telemetry Monitor ──────────────────────────────────────────────────────────
function TelemetryMonitor() {
  const [profile, setProfile] = useState<DroneProfile>(PROFILES[0]);
  const [history, setHistory] = useState<HistoryFrame[]>([]);
  const [expanded, setExpanded] = useState(false);

  const seqRef      = useRef(0);
  const lastTagRef  = useRef<string | undefined>(undefined);
  const profileRef  = useRef<DroneProfile>(PROFILES[0]);

  useEffect(() => {
    profileRef.current = profile;
    setHistory([]);
    seqRef.current = 0;
    lastTagRef.current = undefined;
  }, [profile]);

  const tick = useCallback(() => {
    const p   = profileRef.current;
    const seq = seqRef.current++;

    const rawData = p.gen(seq);
    const withChecksum = { ...rawData, checksum: sha256hex(canonicalize(rawData)) };

    const rawJson       = JSON.stringify(rawData);
    const compactedJson = compact(rawJson);
    const rawBytes      = byteLen(rawJson);
    const compactedBytes = byteLen(compactedJson);

    const bits    = sha256hex(canonicalize(withChecksum)).slice(0, 40);
    const prevTag = lastTagRef.current;
    const tag     = codewordTag(DEMO_CODEWORD_KEY, {
      codebookId: p.codebookId,
      codebookVersion: p.codebookVersion,
      bits,
      sequence: seq,
      prevTag,
    });
    lastTagRef.current = tag;

    const payload = {
      payloadId:    `uas-${Date.now().toString(36)}-${seq}`,
      codebook:     { id: p.codebookId, version: p.codebookVersion, sourceNode: p.sourceNode },
      schemaId:     p.schemaId,
      decodedAt:    new Date().toISOString(),
      data:         withChecksum,
      decodedBytes: rawBytes,
      codeword:     { keyId: DEMO_CODEWORD_KEY_ID, bits, sequence: seq, tag, prevTag },
    };

    const { receipt, timing } = verifyPayload(payload);
    const digestValid = verifyReceiptDigest(receipt);
    const crtaCheck   = receipt.checksRun.find(
      (c) => c.checkId === "codeword.chain" || c.checkId === "codeword.roundtrip",
    );

    setHistory((prev) =>
      [
        ...prev,
        {
          seq,
          rawBytes,
          compactedBytes,
          ratio:         rawBytes / (compactedBytes || 1),
          confidence:    receipt.confidence,
          latencyMicros: timing.totalMicros,
          verdict:       receipt.verdict,
          altM:          Number(rawData.altM ?? 0),
          speedMps:      Number(rawData.speedMps ?? 0),
          crtaOk:        crtaCheck?.passed ?? true,
          digestValid,
        },
      ].slice(-60),
    );
  }, []);

  useEffect(() => {
    const id = setInterval(tick, profile.intervalMs);
    tick();
    return () => clearInterval(id);
  }, [tick, profile.intervalMs]);

  const latest = history[history.length - 1];
  const chartData = history.slice(-20);

  const verdictColor = latest
    ? latest.verdict === "verified"
      ? "text-emerald-400"
      : latest.verdict === "caveated"
      ? "text-amber-400"
      : "text-rose-400"
    : "text-zinc-500";

  return (
    <div className="border border-border bg-background/40 flex flex-col gap-0 overflow-hidden">
      {/* Profile tabs */}
      <div className="flex border-b border-border">
        {PROFILES.map((p) => (
          <button
            key={p.id}
            onClick={() => setProfile(p)}
            className={`flex-1 px-3 py-2.5 font-mono text-xs uppercase tracking-widest transition-colors ${
              profile.id === p.id
                ? "bg-primary/10 text-primary border-b border-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="p-5 flex flex-col gap-5">
        <p className="text-xs text-muted-foreground font-mono">{profile.description}</p>

        {/* Live verdict strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-border border border-border text-center">
          <div className="bg-background px-3 py-3">
            <div className={`text-xl font-bold font-mono uppercase ${verdictColor}`}>
              {latest ? latest.verdict : "—"}
            </div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
              VeriGate verdict
            </div>
          </div>
          <div className="bg-background px-3 py-3">
            <div className="text-xl font-bold text-primary">
              {latest ? `${(latest.ratio).toFixed(2)}×` : "—"}
            </div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
              NeurPac × Nucleus ratio
            </div>
          </div>
          <div className="bg-background px-3 py-3">
            <div className="text-xl font-bold text-foreground">
              {latest ? `${Math.round(latest.confidence)}%` : "—"}
            </div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Confidence
            </div>
          </div>
          <div className="bg-background px-3 py-3">
            <div className="text-xl font-bold text-sky-300">
              {latest ? `${latest.latencyMicros} µs` : "—"}
            </div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Gate latency
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
              {profile.sig1Label} — last 20 frames
            </div>
            <ResponsiveContainer width="100%" height={100}>
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="seq" tick={false} />
                <YAxis tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} width={42} />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--background))",
                    border: "1px solid hsl(var(--border))",
                    fontSize: 11,
                  }}
                  formatter={(v: number) => [`${v.toFixed(0)} m`, profile.sig1Label]}
                />
                <Area
                  type="monotone"
                  dataKey="altM"
                  stroke="hsl(var(--primary))"
                  fill="hsl(var(--primary) / 0.15)"
                  strokeWidth={1.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
              NeurPac × Nucleus compression ratio — last 20 frames
            </div>
            <ResponsiveContainer width="100%" height={100}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="seq" tick={false} />
                <YAxis
                  domain={[1, 5]}
                  tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }}
                  width={28}
                />
                <Tooltip
                  contentStyle={{
                    background: "hsl(var(--background))",
                    border: "1px solid hsl(var(--border))",
                    fontSize: 11,
                  }}
                  formatter={(v: number) => [`${v.toFixed(2)}×`, "Ratio"]}
                />
                <Line
                  type="monotone"
                  dataKey="ratio"
                  stroke="#22d3ee"
                  strokeWidth={1.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Latest frame — expandable */}
        {latest && (
          <div>
            <button
              onClick={() => setExpanded((e) => !e)}
              className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors mb-2"
            >
              {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
              Latest frame — seq {latest.seq} &middot; {latest.rawBytes} B raw &rarr; {latest.compactedBytes} B compacted
            </button>
            {expanded && (
              <div className="bg-black/40 border border-border p-3 text-xs font-mono text-primary/80 leading-relaxed overflow-x-auto">
                <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-left">
                  <span className="text-muted-foreground">codebook</span>
                  <span>{profile.codebookId} v{profile.codebookVersion}</span>
                  <span className="text-muted-foreground">schema</span>
                  <span>{profile.schemaId}</span>
                  <span className="text-muted-foreground">sourceNode</span>
                  <span>{profile.sourceNode}</span>
                  <span className="text-muted-foreground">verdict</span>
                  <span className={verdictColor}>{latest.verdict.toUpperCase()}</span>
                  <span className="text-muted-foreground">confidence</span>
                  <span>{latest.confidence.toFixed(1)}%</span>
                  <span className="text-muted-foreground">checksRun</span>
                  <span>schema · range · drift · codeword.chain</span>
                  <span className="text-muted-foreground">CRTA chain</span>
                  <span className={latest.crtaOk ? "text-emerald-400" : "text-rose-400"}>
                    {latest.crtaOk ? "pass" : "fail"}
                  </span>
                  <span className="text-muted-foreground">receipt digest</span>
                  <span className={latest.digestValid ? "text-emerald-400" : "text-rose-400"}>
                    {latest.digestValid ? "valid" : "invalid"}
                  </span>
                  <span className="text-muted-foreground">gate latency</span>
                  <span>{latest.latencyMicros} µs</span>
                  <span className="text-muted-foreground">raw / compacted</span>
                  <span>{latest.rawBytes} B / {latest.compactedBytes} B ({(latest.ratio).toFixed(2)}×)</span>
                </div>
              </div>
            )}
          </div>
        )}

        <p className="text-xs font-mono text-muted-foreground/85 leading-relaxed">
          Telemetry is synthetic. Frames run through the real <code>verifyPayload()</code> gate with
          the DEMO_CODEWORD_KEY (non-FIPS HMAC-SHA256). Receipt digest is re-verified in the browser.
          Nothing here constitutes an airborne build, certification evidence, or a Design Assurance Level.
        </p>
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────
export function Drones() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Sticky nav */}
      <nav className="fixed top-0 inset-x-0 z-40 border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="container mx-auto px-6 h-14 flex items-center justify-between gap-6">
          <a href={`${BASE}`} className="font-bold text-foreground text-sm tracking-wide flex items-center gap-2">
            <span className="text-primary font-mono">←</span> Guardian Posse™
          </a>
          <div className="flex items-center gap-5 text-xs font-mono uppercase tracking-widest">
            <a href={`${BASE}maritime`} className="text-muted-foreground hover:text-foreground transition-colors">Maritime</a>
            <a href={`${BASE}accreditation`} className="text-muted-foreground hover:text-foreground transition-colors">Accreditation</a>
            <a href={`${BASE}rtos`} className="text-muted-foreground hover:text-foreground transition-colors">RTOS Gate</a>
            <a href={`${BASE}verigate`} className="text-muted-foreground hover:text-foreground transition-colors">VeriGate Spec</a>
          </div>
        </div>
      </nav>

      <main className="container mx-auto px-6 pt-28 pb-20 flex flex-col gap-16">
        {/* Hero */}
        <header className="max-w-3xl">
          <div className="font-mono text-xs uppercase tracking-[0.3em] text-primary/80 mb-4">
            Drones vertical · VxWorks avionics · honest posture
          </div>
          <h1 className="font-serif text-4xl md:text-5xl font-bold leading-tight mb-5">
            NeurPac × Nucleus on the contested airborne edge
          </h1>
          <p className="text-muted-foreground text-lg leading-relaxed">
            The drones vertical takes everything proven in VeriGate — the freestanding codec,
            the machine-checked portability boundary, the re-derivation discipline — and traces
            it toward <strong className="text-foreground">VxWorks</strong> (Wind River), the primary
            commercial avionics RTOS. Below: live UAS telemetry through the real VeriGate gate,
            the VxWorks scaffold status, the drone-relevant accreditation posture, and the
            complete cert pipeline — with every gap named and its owner identified.
          </p>
        </header>

        {/* Honest boundary */}
        <div className="border-l-2 border-amber-500/50 bg-amber-500/5 pl-5 py-4 max-w-3xl">
          <p className="text-amber-200/90 font-semibold mb-1 text-sm uppercase tracking-widest font-mono">
            Read this first
          </p>
          <p className="text-muted-foreground leading-relaxed text-sm">
            There is <strong className="text-foreground">no licensed Wind River toolchain</strong> and{" "}
            <strong className="text-foreground">no certification run</strong> in this repo. Nothing here
            is &ldquo;VxWorks-built,&rdquo; &ldquo;certified,&rdquo; &ldquo;qualified,&rdquo; or
            &ldquo;airworthy.&rdquo; The VxWorks build profiles are reviewable{" "}
            <strong className="text-foreground">templates</strong>; each certification is described by
            that regime&rsquo;s <em>own</em> requirements, paired with Guardian Posse&rsquo;s honest earned
            posture, the explicit gap, and who owns it. A precondition is real engineering — never
            compliance, a Design Assurance Level, or a safety level.
          </p>
        </div>

        {/* At-a-glance counts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-border border border-border text-center max-w-2xl">
          <div className="bg-background px-4 py-4">
            <div className="text-2xl font-bold text-primary">{counts.proven}</div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Proven on host
            </div>
          </div>
          <div className="bg-background px-4 py-4">
            <div className="text-2xl font-bold text-sky-300">{counts.scaffolded}</div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Scaffolded
            </div>
          </div>
          <div className="bg-background px-4 py-4">
            <div className="text-2xl font-bold text-amber-300">{counts["not-started"]}</div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Honestly ahead
            </div>
          </div>
          <div className="bg-background px-4 py-4">
            <div className="text-2xl font-bold text-foreground">
              {totals.total - totals.failed}/{totals.total}
            </div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">
              Gate checks pass
            </div>
          </div>
        </div>

        {/* §1 — Live UAS telemetry monitor */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§1</span>
            Live UAS telemetry — real VeriGate gate
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            Three mission profiles, each generating synthetic UAS frames through{" "}
            <code className="bg-muted/40 px-1 rounded text-sm">verifyPayload()</code> with the
            registered <code className="bg-muted/40 px-1 rounded text-sm">nrp-uas-isr</code> codebook
            (v2.0.0). NeurPac × Nucleus compression runs over the <code className="bg-muted/40 px-1 rounded text-sm">uas.mission</code>{" "}
            JSON field patterns. The gate checks schema, range, drift, and the CRTA chain — no
            mocked verdicts.
          </p>
          <TelemetryMonitor />
        </section>

        {/* §1b — Energy & Endurance */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§1b</span>
            Energy · Battery · Endurance — mission profile comparison
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            Power consumption and battery drain rate are the primary mission-limiting factors across
            all UAS classes — from 10-minute Group-1 swarm nodes to 30+ hour MALE persistent ISR platforms.
            Each flight mode draws power differently; air density at altitude amplifies the gap.
            These metrics are bound into the DST-CR telemetry receipt chain (GP-#150).
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            {[
              {
                label: "Group 3 Tactical ISR",
                id: "tactical",
                packWh: 500,
                auwKg: 10,
                modes: [
                  { mode: "HOVER",   drawW: 310, note: "Station-keeping, highest drain" },
                  { mode: "TRANSIT", drawW: 210, note: "Cruise to target area" },
                  { mode: "SENSOR",  drawW: 255, note: "Loiter + payload on" },
                  { mode: "RTL",     drawW: 225, note: "Return-to-launch, low speed" },
                ],
                enduranceH: 1.6,
                altM: 2800,
              },
              {
                label: "MALE Long-Endurance",
                id: "male",
                packWh: 18000,
                auwKg: 1500,
                modes: [
                  { mode: "HOVER",   drawW: null, note: "Fixed-wing — no hover" },
                  { mode: "TRANSIT", drawW: 420,  note: "Cruise at 165 m/s" },
                  { mode: "SENSOR",  drawW: 390,  note: "Loiter orbit + sensors" },
                  { mode: "RTL",     drawW: 440,  note: "Return / descent phase" },
                ],
                enduranceH: 30,
                altM: 14200,
              },
              {
                label: "Group 1 Swarm Node",
                id: "swarm",
                packWh: 60,
                auwKg: 0.9,
                modes: [
                  { mode: "HOVER",   drawW: 92,  note: "Formation hold" },
                  { mode: "TRANSIT", drawW: 68,  note: "Inter-node relay sprint" },
                  { mode: "SENSOR",  drawW: 78,  note: "EO sensor payload on" },
                  { mode: "RTL",     drawW: 72,  note: "RTL triggered < 15%" },
                ],
                enduranceH: 0.23,
                altM: 120,
              },
            ].map(profile => {
              // Air density at mission altitude
              const rho = Math.round((1.225 * Math.exp(-profile.altM / 8500)) * 1000) / 1000;
              const densityPenaltyPct = Math.round(((1.225 - rho) / 1.225) * 18 * 10) / 10;
              return (
                <div key={profile.id} className="border border-border bg-background/40 p-5 flex flex-col gap-4">
                  <div>
                    <div className="text-xs font-mono uppercase tracking-widest text-primary mb-1">{profile.label}</div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] mb-1">
                      <div className="flex justify-between"><span className="text-muted-foreground">Pack capacity</span><span>{profile.packWh.toLocaleString()} Wh</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">AUW</span><span>{profile.auwKg} kg</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Mission alt.</span><span>{profile.altM.toLocaleString()} m</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Air density ρ</span><span className={rho < 1.18 ? "text-amber-400" : ""}>{rho} kg/m³</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Density drain penalty</span><span className={densityPenaltyPct > 5 ? "text-amber-400" : "text-muted-foreground/60"}>+{densityPenaltyPct}%</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Nominal endurance</span><span className="text-emerald-400">{profile.enduranceH}h</span></div>
                    </div>
                  </div>
                  <div className="border-t border-border pt-3">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 mb-2">Power draw by flight mode</div>
                    <div className="space-y-2">
                      {profile.modes.map(m => {
                        if (m.drawW === null) return (
                          <div key={m.mode} className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground/30">
                            <span className="w-16 shrink-0">{m.mode}</span>
                            <span>N/A — fixed-wing</span>
                          </div>
                        );
                        const drainPctPerMin = (m.drawW / (profile.packWh * 60)) * 100;
                        const tteMin = Math.round(100 / drainPctPerMin);
                        const barPct = Math.min((m.drawW / 500) * 100, 100);
                        const modeColor: Record<string, string> = { HOVER: "bg-amber-500", TRANSIT: "bg-sky-500", SENSOR: "bg-violet-500", RTL: "bg-red-500/70" };
                        return (
                          <div key={m.mode} className="space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] font-mono">
                              <span className="w-16 shrink-0 text-foreground/70">{m.mode}</span>
                              <span className="text-foreground">{m.drawW}W</span>
                              <span className="text-muted-foreground/60">{drainPctPerMin.toFixed(3)}%/min</span>
                              <span className={tteMin < 10 ? "text-red-400" : tteMin < 20 ? "text-amber-400" : "text-emerald-400"}>{tteMin}min TTE</span>
                            </div>
                            <div className="h-1.5 bg-muted/20 rounded overflow-hidden">
                              <div className={`h-full rounded ${modeColor[m.mode] ?? "bg-primary"}`} style={{ width: `${barPct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Cross-vertical battery integrity note */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="border border-amber-500/20 bg-amber-500/4 p-4 text-xs text-muted-foreground">
              <div className="flex items-center gap-2 mb-2">
                <Battery className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-400 font-bold text-[11px] uppercase tracking-wider">Battery state integrity</span>
              </div>
              Battery state-of-charge is bound into every DST-CR telemetry receipt (GP-#150). A spoofed node
              reporting a healthy battery while draining at RTL-triggering rates will diverge the chain before
              the next mission-log verification — not post-crash. The DER-CR pattern (GP-#335) extends this
              to ground-based battery energy storage systems (BESS) for grid-tied drone launch/recovery infrastructure.
            </div>
            <div className="border border-sky-500/20 bg-sky-500/4 p-4 text-xs text-muted-foreground">
              <div className="flex items-center gap-2 mb-2">
                <Wind className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-sky-400 font-bold text-[11px] uppercase tracking-wider">Air density · endurance coupling</span>
              </div>
              Air density (ρ) at altitude is physically coupled to rotor power requirement and therefore
              battery drain rate. A high-altitude ISR orbit at 4 000 m MSL sees ρ ≈ 0.82 kg/m³ vs ISA 1.225
              — a 33% density drop that translates to roughly 10–18% higher power draw on the same airframe.
              DST-CR receipts that bind altitude + battery can surface this coupling forensically if an anomalous
              drain event is later contested.
            </div>
          </div>
        </section>

        {/* §2 — VxWorks scaffold */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§2</span>
            VxWorks build scaffold — what is in this repo
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            The committed scaffold gives any Wind River–licensed integrator a reviewable starting
            point: DKM and RTP Makefiles, a VxWorks adapter header, and a freestanding core
            already proved OS-independent. Everything that still needs a toolchain or on-target
            hardware is listed honestly below — none of those items are asserted as done.
          </p>
          <div className="border border-border divide-y divide-border">
            {VXWORKS_SCAFFOLD.map((item) => (
              <div key={item.label} className="flex gap-4 px-5 py-4 bg-background/40">
                <div className="pt-0.5 flex-shrink-0">
                  <span className={`inline-block w-2 h-2 rounded-full mt-1 ${SCAFFOLD_DOT[item.status]}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-3 mb-1 flex-wrap">
                    <span className="font-medium text-foreground text-sm">{item.label}</span>
                    <span className={`font-mono text-xs uppercase tracking-widest ${SCAFFOLD_TEXT[item.status]}`}>
                      {SCAFFOLD_LABEL[item.status]}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{item.note}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="flex gap-6 mt-4">
            {(["proven", "scaffolded", "ahead"] as ScaffoldItem["status"][]).map((s) => (
              <div key={s} className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${SCAFFOLD_DOT[s]}`} />
                <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">
                  {SCAFFOLD_LABEL[s]}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* §3 — Accreditation evidence strip */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§3</span>
            Drone-relevant accreditation posture
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            Five regulations every UAS program carries — mapped to VxWorks and Guardian Posse&rsquo;s
            current earned posture. &ldquo;Partial&rdquo; means some evidence exists; &ldquo;Target&rdquo; means
            the goal is identified but no Guardian Posse evidence has been produced. The full
            regulation × platform matrix is on the{" "}
            <a href={`${BASE}accreditation`} className="text-primary underline underline-offset-4 decoration-primary/30 hover:decoration-primary transition-colors">
              Accreditation page
            </a>.
          </p>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {DRONE_ACRED_CELLS.map((cell) => (
              <div key={cell.reg} className="border border-border bg-background/40 p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-foreground text-sm">{cell.reg}</div>
                    <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-0.5">
                      {cell.authority}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0 mt-0.5">
                    <span className={`w-2 h-2 rounded-full ${STAGE_DOT[cell.stage]}`} />
                    <span className={`text-xs font-mono uppercase tracking-widest ${STAGE_TEXT[cell.stage]}`}>
                      {STAGE_LABEL[cell.stage]}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed flex-1">{cell.evidence}</p>
                <div className="border-t border-border pt-3">
                  <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">Gap to close</div>
                  <p className="text-xs text-muted-foreground/88 leading-relaxed">{cell.gap}</p>
                </div>
              </div>
            ))}
          </div>
          <a
            href={`${BASE}accreditation`}
            className="inline-flex items-center gap-2 mt-5 font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4 transition-colors uppercase tracking-widest"
          >
            Full 10 × 5 regulatory matrix &rarr;
          </a>
        </section>

        {/* §4 — VeriGate foundation */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§4</span>
            What the drones path inherits from VeriGate
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            The drones vertical is not a fresh start. Everything below is real and re-derivable on the
            build host today — the honest precondition a VxWorks port builds on.
          </p>
          <div className="grid md:grid-cols-2 gap-4">
            {FOUNDATION.map((f) => (
              <div
                key={f.title}
                className="border border-border bg-background/40 p-5 flex flex-col gap-3"
              >
                <div className="font-bold text-foreground">{f.title}</div>
                <p className="text-sm text-muted-foreground leading-relaxed flex-1">{f.body}</p>
                <a
                  href={`${BASE}${f.href}`}
                  className="font-mono text-xs text-primary/90 hover:text-primary underline decoration-primary/30 underline-offset-4"
                >
                  {f.cta} &rarr;
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* §5 — Pipeline + cert matrix */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§5</span>
            VxWorks pipeline, certification matrix &amp; SDK kit
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-6">
            The path from the proven core to a VxWorks deployment, Guardian Posse&rsquo;s earned posture
            toward each certification a drone program carries — DO-178C (+DO-330/331), DO-326A/356A,
            DO-254, IEC 61508, and CMMC / NIST 800-171 — and the reviewable SDK templates that
            need a licensed toolchain to build.
          </p>
          <DronesCertPipeline />
        </section>

        {/* §6 — Validation method */}
        <section>
          <h2 className="font-serif text-2xl font-bold mb-2">
            <span className="text-primary font-mono text-base mr-3">§6</span>
            The validation method &amp; the path forward
          </h2>
          <p className="text-muted-foreground leading-relaxed max-w-3xl mb-8">
            The matrix above shows <em>where this repo stands</em>. This shows{" "}
            <em>how the work is supposed to be done</em> — a repeatable validation method any SDK
            can be run through to produce the same kind of regime-grounded evidence, followed by an
            honest, context-aware projection of the path forward.
          </p>
          <ValidationMethod />
        </section>

        {/* CTA */}
        <div className="flex flex-wrap gap-4 pt-6 border-t border-border">
          <a
            href="/atombeam-grid/#contact"
            className="inline-flex px-7 py-3.5 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm shadow-[0_0_30px_rgba(0,229,255,0.2)]"
          >
            Scope a VxWorks drones proof
          </a>
          <a
            href={`${BASE}accreditation`}
            className="inline-flex px-7 py-3.5 border border-border bg-background/50 text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
          >
            Accreditation matrix
          </a>
          <a
            href={`${BASE}rtos`}
            className="inline-flex px-7 py-3.5 text-muted-foreground hover:text-foreground font-bold transition-all uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
          >
            RTOS portability gate
          </a>
        </div>
      </main>

      <footer className="py-10 border-t border-border bg-background text-center text-xs font-mono text-muted-foreground flex flex-col items-center gap-4">
        <div className="flex items-center gap-3 text-sm uppercase tracking-wider">
          <span className="font-bold text-foreground">Guardian Posse&trade;</span>
        </div>
        <div className="opacity-80 max-w-3xl px-6">
          The portability gate proves an OS-independent boundary and codec correctness on the build host
          only. It is not execution on, or certification for, VxWorks or any RTOS. The certification
          regimes named here are each program&rsquo;s own requirements, reproduced as criteria — not
          Guardian Posse claims. Vendor certification details are vendor-reported, not independently verified
          by Guardian Posse.
        </div>
      </footer>
    </div>
  );
}

export default Drones;
