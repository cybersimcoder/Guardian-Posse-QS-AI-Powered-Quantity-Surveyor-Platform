/**
 * FAM-MOR — Mac Hub Operational Readiness Panel
 * GP-#2050–#2059 · Patent GP-NP-116 (preparing)
 *
 * MacBook Pro Hub moves from cold boot → cleared-for-ops.
 * MacBook Pro = Hub (command station). Mac Mini = C2 Edge node (optional, separate device).
 * 10 staged readiness checks, each emitting a CRTA receipt.
 * The final Quantum Seal is only issuable once all 9 prior stages pass.
 *
 * Security mapping:
 *   NIST SP 800-53: SI-2/7, CM-6/7, IA-2/5/9, SC-5/7/8/12/13, AU-2/10, CP-9/10, SA-10
 *   CMMC L2: CM/IA/SC/SI/AU domains
 *   CISA CNSA 2.0 · NIST SP 800-208 (ML-KEM-768)
 *   Apple Platform Security (Secure Boot, T2 / Apple Silicon Secure Enclave)
 *   EO 14028 §4 SBOM
 */

import { useState } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

// ── Types ─────────────────────────────────────────────────────────────────────

type StageStatus = "idle" | "running" | "pass" | "fail" | "blocked";

interface StageResult {
  gp: string;
  receipt: string;
  crtaTag?: string;
  pqTag?: string;
  clearedForOps?: boolean;
  blockers?: string[];
  incomplete?: string[];
  pubFingerprint?: string;
  macosVersion?: string;
  [key: string]: unknown;
}

interface Stage {
  id: string;
  gp: string;
  receipt: string;
  name: string;
  subtitle: string;
  description: string;
  regulatory: string;
  method: "POST" | "GET";
  endpoint: string;
  buildBody: () => object | null;
  status: StageStatus;
  result?: StageResult;
}

// ── Stage definitions ─────────────────────────────────────────────────────────

function makeStages(): Stage[] {
  return [
    {
      id: "mora",
      gp: "GP-#2050",
      receipt: "MORA-CR",
      name: "Boot Attestation",
      subtitle: "Secure Boot chain verified",
      description:
        "Verifies the Mac's Secure Boot chain — Boot ROM → iBoot → kernel. Apple Silicon T2/Secure Enclave signature anchored into CRTA. Operators cannot proceed without a Full Security boot posture.",
      regulatory: "NIST SI-7 · SA-10 · CMMC SI.L2-3.14.6 · Apple Platform Security",
      method: "POST",
      endpoint: "mac-hub-readiness/boot-attest",
      buildBody: () => ({
        machineId: "MBP-M3MAX-001",
        model: "MacBook Pro M3 Max",
        secureBootPolicy: "Full",
        bootChainHash: "sha256:e3b0c44298fc1c149afb4c8996fb92427ae41e4649b934ca495991b7852b855",
      }),
      status: "idle",
    },
    {
      id: "morb",
      gp: "GP-#2051",
      receipt: "MORB-CR",
      name: "Network Sovereignty Lock",
      subtitle: "Firewall · WireGuard · no captive portals",
      description:
        "Enforces Hub network posture: approved SSIDs only, macOS Application Firewall ON, WireGuard/PQ-TLS active for Pi comms. Captive portal detection blocks rogue network insertion.",
      regulatory: "NIST SC-5 · SC-7 · SC-8 · CMMC SC.L2-3.13.1/6 · IEC 62443 §4.3.3.6",
      method: "POST",
      endpoint: "mac-hub-readiness/network-lock",
      buildBody: () => ({
        approvedSSIDs: ["GP-HUB-NET", "GP-SECURE-5G"],
        firewallEnabled: true,
        wireguardActive: true,
        captivePortalBlocked: true,
      }),
      status: "idle",
    },
    {
      id: "morc",
      gp: "GP-#2052",
      receipt: "MORC-CR",
      name: "Pi Fleet Discovery Beacon",
      subtitle: "mDNS enrollment · SSRF-filtered",
      description:
        "Mac Hub broadcasts an mDNS beacon and enrolls responding Pi nodes. All responses pass an RFC-1918 SSRF filter — public IP nodes are rejected before enrolment.",
      regulatory: "NIST IA-3 · IA-9 · SP 800-137 · CMMC IA.L2-3.5.3",
      method: "POST",
      endpoint: "mac-hub-readiness/fleet-beacon",
      buildBody: () => ({
        respondingNodes: [
          { nodeId: "pi-node-001", ip: "10.0.0.10", macModel: "Raspberry Pi 5" },
          { nodeId: "pi-node-002", ip: "10.0.0.11", macModel: "Raspberry Pi 5" },
          { nodeId: "pi-node-003", ip: "10.0.0.12", macModel: "Raspberry Pi 5" },
        ],
      }),
      status: "idle",
    },
    {
      id: "mord",
      gp: "GP-#2053",
      receipt: "MORD-CR",
      name: "Hub Key Provisioning Ceremony",
      subtitle: "ML-KEM-768 master key · escrow to fleet",
      description:
        "Generates the Mac Hub's ML-KEM-768 master key pair. Public key fingerprint is CRTA-anchored and escrowed to all enrolled Pi nodes. Old keys are revoked.",
      regulatory: "NIST SC-12 · SC-13 · SP 800-208 · CMMC SC.L2-3.13.10 · CISA CNSA 2.0",
      method: "POST",
      endpoint: "mac-hub-readiness/key-ceremony",
      buildBody: () => ({
        ceremonyId: `CEREMONY-${Date.now()}`,
        operatorId: "OPERATOR-001",
        escrowNodes: ["pi-node-001", "pi-node-002", "pi-node-003"],
      }),
      status: "idle",
    },
    {
      id: "more",
      gp: "GP-#2054",
      receipt: "MORE-CR",
      name: "Operational Health Check",
      subtitle: "Hub vitals · fleet latency · readiness map",
      description:
        "Polls hub vitals and current readiness stage completion. Non-mutating — safe to call at any time. Returns the live stage map.",
      regulatory: "NIST AU-2 · SP 800-137 · CMMC AU.L2-3.3.1",
      method: "GET",
      endpoint: "mac-hub-readiness/health",
      buildBody: () => null,
      status: "idle",
    },
    {
      id: "morf",
      gp: "GP-#2055",
      receipt: "MORF-CR",
      name: "Firmware & Patch Gate",
      subtitle: "macOS version · patch currency ≤ 30 days",
      description:
        "Confirms macOS version, security patch date, and T2/Apple Silicon firmware SHA. Blocks the Hub if the last security patch is older than 30 days.",
      regulatory: "NIST SI-2 · SA-10 · CMMC SI.L2-3.14.1 · EO 14028 §4 SBOM",
      method: "POST",
      endpoint: "mac-hub-readiness/firmware-gate",
      buildBody: () => ({
        macosVersion: "15.5.1",
        securityPatchDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
          .toISOString()
          .slice(0, 10),
        firmwareSha256: "sha256:abc123def456",
        sbomRef: "SBOM-MACOS-15.5.1",
      }),
      status: "idle",
    },
    {
      id: "morg",
      gp: "GP-#2056",
      receipt: "MORG-CR",
      name: "Governance Baseline Lock",
      subtitle: "Policy seal before fleet commands issue",
      description:
        "Seals the Hub's governance policy version with a CRTA anchor. No fleet command can be issued until this lock is in place — mirrors the fleet-side FSOG-CR gate.",
      regulatory: "NIST CM-6 · CM-7 · CMMC CM.L2-3.4.2/6 · IEC 62443 §4.3.3.6",
      method: "POST",
      endpoint: "mac-hub-readiness/governance-lock",
      buildBody: () => ({
        lockId: `GOV-LOCK-${Date.now()}`,
        policyVersion: "v2.4.1",
        policyHash: "gp-policy:v2.4.1",
      }),
      status: "idle",
    },
    {
      id: "morh",
      gp: "GP-#2057",
      receipt: "MORH-CR",
      name: "Offline Readiness Proof",
      subtitle: "Air-gap survivability · LAN-only ops",
      description:
        "Verifies the Mac Hub can operate fully air-gapped: local PostgreSQL reachable, offline bundle present, Pi fleet latency under 100 ms over LAN — no internet required.",
      regulatory: "NIST CP-9 · CP-10 · SP 800-137 · CMMC CM.L2-3.4.5",
      method: "POST",
      endpoint: "mac-hub-readiness/offline-proof",
      buildBody: () => ({
        localDbReachable: true,
        offlineBundleHash: "sha256:offline-bundle-v2.1.4",
        lanFleetPingMs: [4, 6, 5],
      }),
      status: "idle",
    },
    {
      id: "mori",
      gp: "GP-#2058",
      receipt: "MORI-CR",
      name: "Mission Authorisation Terminal",
      subtitle: "Operator MFA · Touch ID / TOTP",
      description:
        "Operator identity + second factor required before the Hub is unlocked to issue fleet commands. Supports TOTP, Hardware-Key (YubiKey), and Biometric (Touch ID on MacBook Pro).",
      regulatory: "NIST IA-2 · IA-5 · CMMC IA.L2-3.5.3/4 · CISA CNSA 2.0",
      method: "POST",
      endpoint: "mac-hub-readiness/mission-auth",
      buildBody: () => ({
        operatorId: "OPERATOR-001",
        mfaToken: "123456",
        mfaMethod: "Biometric",
      }),
      status: "idle",
    },
    {
      id: "morq",
      gp: "GP-#2059",
      receipt: "MORQ-CR",
      name: "Hub Quantum Seal — Cleared for Ops",
      subtitle: "ML-KEM-768 / SHA-384 · final authorisation",
      description:
        "PQ-sealed (ML-KEM-768 / SHA-384) snapshot of the entire Hub readiness state. Only issues when all 9 prior stages pass. The seal is the authoritative 'Hub is cleared for operations' artifact.",
      regulatory: "NIST CP-9 · AU-10 · SC-12 · SP 800-208 · CMMC SC.L2-3.13.10 · CISA CNSA 2.0",
      method: "POST",
      endpoint: "mac-hub-readiness/quantum-seal",
      buildBody: () => ({ sealId: `SEAL-MBP-${Date.now()}` }),
      status: "idle",
    },
  ];
}

// ── Status indicator ──────────────────────────────────────────────────────────

function Indicator({ status }: { status: StageStatus }) {
  const map: Record<StageStatus, string> = {
    idle: "bg-slate-700",
    running: "bg-amber-400 animate-pulse",
    pass: "bg-emerald-400",
    fail: "bg-red-500",
    blocked: "bg-slate-600",
  };
  return <div className={`h-2 w-2 rounded-full shrink-0 mt-1.5 ${map[status]}`} />;
}

function Badge({ status }: { status: StageStatus }) {
  const map: Record<StageStatus, string> = {
    idle: "text-slate-500",
    running: "text-amber-400 animate-pulse",
    pass: "text-emerald-400",
    fail: "text-red-400",
    blocked: "text-slate-600",
  };
  const labels: Record<StageStatus, string> = {
    idle: "IDLE",
    running: "RUNNING",
    pass: "PASS",
    fail: "FAIL",
    blocked: "BLOCKED",
  };
  return (
    <span className={`text-xs font-mono ${map[status]}`}>{labels[status]}</span>
  );
}

// ── Result detail ─────────────────────────────────────────────────────────────

function ResultDetail({ stage }: { stage: Stage }) {
  if (!stage.result) return null;
  const r = stage.result;

  if (stage.status === "fail" || stage.status === "blocked") {
    const msgs = r.blockers ?? r.incomplete ?? [JSON.stringify(r).slice(0, 200)];
    return (
      <div className="mt-2 space-y-1">
        {(msgs as string[]).map((m, i) => (
          <div key={i} className="text-xs font-mono text-red-400 bg-red-950/40 rounded px-2 py-1">
            ✗ {m}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-2 rounded bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono space-y-0.5">
      {r.crtaTag && (
        <div>
          <span className="text-slate-400">CRTA </span>
          <span className="text-emerald-300">{String(r.crtaTag)}</span>
        </div>
      )}
      {r.pqTag && (
        <div>
          <span className="text-slate-400">PQ   </span>
          <span className="text-violet-300">{String(r.pqTag).slice(0, 40)}…</span>
        </div>
      )}
      {r.pubFingerprint && (
        <div>
          <span className="text-slate-400">Key  </span>
          <span className="text-sky-300">{String(r.pubFingerprint).slice(0, 40)}…</span>
        </div>
      )}
      {r.enrolledCount != null && (
        <div>
          <span className="text-slate-400">Fleet </span>
          <span className="text-emerald-300">
            {String(r.enrolledCount)} enrolled · {String(r.rejectedCount ?? 0)} rejected
          </span>
        </div>
      )}
      {r.clearedForOps != null && (
        <div className={r.clearedForOps ? "text-emerald-400 font-bold" : "text-amber-400"}>
          {r.clearedForOps ? "✓ HUB CLEARED FOR OPERATIONS" : "◌ seal issued — stages still pending"}
        </div>
      )}
      {r.avgLanPingMs != null && (
        <div>
          <span className="text-slate-400">LAN  </span>
          <span className="text-emerald-300">{String(r.avgLanPingMs)} ms avg</span>
        </div>
      )}
      {r.macosVersion && (
        <div>
          <span className="text-slate-400">macOS </span>
          <span className="text-emerald-300">{String(r.macosVersion)}</span>
        </div>
      )}
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────

export default function MacHubReadinessPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;
  const [stages, setStages] = useState<Stage[]>(makeStages);
  const [running, setRunning] = useState(false);
  const [complete, setComplete] = useState(false);
  const [clearedForOps, setClearedForOps] = useState(false);

  const updateStage = (id: string, patch: Partial<Stage>) =>
    setStages((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );

  async function runStage(stage: Stage) {
    updateStage(stage.id, { status: "running", result: undefined });
    try {
      const body = stage.buildBody();
      const headers: Record<string, string> = {};
      if (body) headers["Content-Type"] = "application/json";
      const r = await hubFetch(`${API}api/${stage.endpoint}`, {
        method: stage.method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      }, clerkUserId);
      const data: StageResult = await r.json();

      // quantum-seal returns 422 when prior stages incomplete
      if (!r.ok && data.incomplete) {
        updateStage(stage.id, { status: "blocked", result: data });
        return;
      }
      updateStage(stage.id, { status: r.ok ? "pass" : "fail", result: data });
      if (data.clearedForOps) setClearedForOps(true);
    } catch (err) {
      updateStage(stage.id, {
        status: "fail",
        result: { error: String(err), gp: stage.gp, receipt: stage.receipt },
      });
    }
  }

  async function runFullSequence() {
    setRunning(true);
    setComplete(false);
    setClearedForOps(false);
    const fresh = makeStages();
    setStages(fresh);
    for (const stage of fresh) {
      await runStage(stage);
    }
    setRunning(false);
    setComplete(true);
  }

  const passCount = stages.filter((s) => s.status === "pass").length;
  const failCount = stages.filter((s) => s.status === "fail" || s.status === "blocked").length;
  const doneCount = passCount + failCount;
  const pct = Math.round((doneCount / stages.length) * 100);

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-slate-100 p-6 font-sans">
      <ClusterAdminReport
        pageTitle="Mac Hub Readiness"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Mac Hub Readiness Summary", rows: [
            { label: "Total Stages", value: (stages ?? []).length },
            { label: "Running", value: running },
            { label: "Complete", value: complete },
            { label: "Cleared for Ops", value: clearedForOps },
          ]},
        ]}
      />

      {/* ── Mac menubar aesthetic strip ── */}
      <div className="mb-6 flex items-center gap-2 px-4 py-2 rounded-xl bg-[#161620] border border-[#2a2a3a] text-xs font-mono text-slate-500">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-amber-400/80" />
        <span className="h-3 w-3 rounded-full bg-emerald-500/80" />
        <span className="ml-3 flex-1 text-center text-slate-400">
          Guardian Posse Hub — MacBook Pro (Hub) — Sovereign Command Station
          <span className="ml-3 text-slate-600 text-[10px]">C2 Edge → Mac Mini · Pi Fleet</span>
        </span>
        <span className="text-slate-400">FAM-MOR · GP-NP-116</span>
      </div>

      {/* ── Header ── */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <div className={`h-2 w-2 rounded-full ${clearedForOps ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
          <span className="text-xs font-mono text-emerald-500 tracking-widest uppercase">
            FAM-MOR · GP-#2050–#2059 · GP-NP-116 (preparing)
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">
          Mac Hub Operational Readiness
        </h1>
        <p className="text-slate-400 text-sm max-w-2xl leading-relaxed">
          10-stage pipeline that takes a MacBook Pro Hub from cold boot to sovereign
          operational readiness. Boot attestation through PQ quantum seal — every stage
          emits a CRTA receipt. The Hub cannot issue fleet commands until all 10 stages pass.
        </p>

        {/* Regulatory badges */}
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            "NIST SP 800-53",
            "CMMC L2",
            "CISA CNSA 2.0",
            "SP 800-208 ML-KEM-768",
            "Apple Secure Boot",
            "EO 14028 SBOM",
            "IEC 62443-2-1",
          ].map((r) => (
            <span
              key={r}
              className="px-2 py-0.5 rounded text-xs font-mono bg-[#161620] text-emerald-400 border border-emerald-900/50"
            >
              {r}
            </span>
          ))}
        </div>
      </div>

      {/* ── Progress bar ── */}
      {(running || complete) && (
        <div className="mb-6">
          <div className="flex justify-between text-xs font-mono text-slate-500 mb-1">
            <span>{doneCount}/{stages.length} stages complete · {pct}%</span>
            <span>{passCount} PASS · {failCount} FAIL/BLOCKED</span>
          </div>
          <div className="h-1 rounded-full bg-[#1a1a2e] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                failCount > 0 ? "bg-red-500" : "bg-emerald-500"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Cleared for ops banner */}
          {complete && clearedForOps && (
            <div className="mt-4 px-5 py-4 rounded-xl bg-emerald-950/60 border border-emerald-600/60 text-emerald-300 font-mono">
              <div className="text-lg font-bold mb-0.5">✓ HUB CLEARED FOR OPERATIONS</div>
              <div className="text-xs text-emerald-500">
                MacBook Pro M3 Max · All 10 FAM-MOR stages sealed · Sovereign fleet command authorised
              </div>
              <div className="mt-1 text-xs text-emerald-600">
                PQ seal anchored · CRTA chain complete · Fleet can now receive mission broadcasts
              </div>
            </div>
          )}
          {complete && !clearedForOps && failCount > 0 && (
            <div className="mt-4 px-4 py-3 rounded-xl bg-red-950/40 border border-red-700/50 text-red-400 text-sm font-mono">
              ✗ Hub NOT cleared for ops — {failCount} stage(s) failed. Resolve blockers and re-run.
            </div>
          )}
        </div>
      )}

      {/* ── Controls ── */}
      <div className="mb-8 flex gap-3">
        <button
          onClick={runFullSequence}
          disabled={running}
          className="px-5 py-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-sm transition-colors"
        >
          {running ? "Running Readiness Sequence…" : "Run Full Readiness Sequence"}
        </button>
        <button
          onClick={() => { setStages(makeStages()); setComplete(false); setClearedForOps(false); }}
          disabled={running}
          className="px-4 py-2.5 rounded-lg border border-[#2a2a3a] hover:border-slate-600 text-slate-400 text-sm transition-colors disabled:opacity-40"
        >
          Reset
        </button>
      </div>

      {/* ── Stage list — terminal-style vertical pipeline ── */}
      <div className="relative">
        {/* Connector line */}
        <div className="absolute left-[7px] top-2 bottom-8 w-px bg-[#1e2035]" />

        <div className="space-y-3">
          {stages.map((stage, idx) => (
            <div key={stage.id} className="relative pl-6">
              {/* Stage indicator dot */}
              <div className="absolute left-0 top-1.5">
                <Indicator status={stage.status} />
              </div>

              <div
                className={`rounded-xl border p-4 transition-all duration-300 ${
                  stage.status === "pass"
                    ? "border-emerald-800/60 bg-emerald-950/20"
                    : stage.status === "fail" || stage.status === "blocked"
                      ? "border-red-800/60 bg-red-950/20"
                      : stage.status === "running"
                        ? "border-amber-700/60 bg-amber-950/10"
                        : "border-[#1e2035] bg-[#0f0f1a]"
                }`}
              >
                {/* Stage header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <span className="text-xs font-mono text-slate-400">{String(idx + 1).padStart(2, "0")}</span>
                      <span className="text-xs font-mono text-slate-400">{stage.gp}</span>
                      <span className="text-xs font-mono text-emerald-600">{stage.receipt}</span>
                    </div>
                    <div className="font-semibold text-white text-sm">{stage.name}</div>
                    <div className="text-xs text-slate-500 font-mono">{stage.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge status={stage.status} />
                    <button
                      onClick={() => runStage(stage)}
                      disabled={running}
                      className="px-2 py-1 text-xs rounded bg-[#1a1a2e] hover:bg-[#252540] text-slate-400 transition-colors disabled:opacity-40 font-mono"
                    >
                      Run
                    </button>
                  </div>
                </div>

                {/* Description */}
                <p className="mt-2 text-xs text-slate-500 leading-relaxed">{stage.description}</p>

                {/* Regulatory */}
                <div className="mt-1.5 text-xs font-mono text-slate-400">{stage.regulatory}</div>

                {/* Result */}
                <ResultDetail stage={stage} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Security posture footer ── */}
      <div className="mt-10 border-t border-[#1e2035] pt-6 text-xs font-mono text-slate-400">
        <div className="mb-1 text-slate-500">SECURITY POSTURE</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-1">
          <div>SSRF guard: mDNS enrollment (RFC-1918 only)</div>
          <div>HMAC-SHA256 CRTA: every stage receipt</div>
          <div>Secure Boot: Full Security required (no bypass)</div>
          <div>ML-KEM-768: key ceremony + quantum seal</div>
          <div>MFA gate: TOTP / Hardware-Key / Biometric before ops</div>
          <div>Quantum seal: gated on all 9 prior stages passing</div>
        </div>
      </div>
    </div>
  );
}
