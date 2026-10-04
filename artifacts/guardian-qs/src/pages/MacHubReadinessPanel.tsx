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
import { HubGovernanceTelemetry } from "@/components/HubGovernanceTelemetry";
import { NucleusOperatorTelemetry } from "@/components/NucleusOperatorTelemetry";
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
    idle: "bg-muted-foreground",
    running: "bg-primary animate-pulse",
    pass: "bg-green-500",
    fail: "bg-destructive",
    blocked: "bg-muted",
  };
  return <div className={`h-2 w-2 rounded-full shrink-0 mt-1.5 ${map[status]}`} />;
}

function Badge({ status }: { status: StageStatus }) {
  const map: Record<StageStatus, string> = {
    idle: "text-muted-foreground",
    running: "text-primary animate-pulse",
    pass: "text-green-600",
    fail: "text-destructive",
    blocked: "text-muted-foreground",
  };
  const labels: Record<StageStatus, string> = {
    idle: "IDLE",
    running: "RUNNING",
    pass: "PASS",
    fail: "FAIL",
    blocked: "BLOCKED",
  };
  return (
    <span className={`text-xs font-medium ${map[status]}`}>{labels[status]}</span>
  );
}

// ── Result detail ─────────────────────────────────────────────────────────────

function ResultDetail({ stage }: { stage: Stage }) {
  if (!stage.result) return null;
  const r = stage.result;

  if (stage.status === "fail" || stage.status === "blocked") {
    const msgs = r.blockers ?? r.incomplete ?? [JSON.stringify(r).slice(0, 200)];
    return (
      <div className="mt-3 space-y-2">
        {(msgs as string[]).map((m, i) => (
          <div key={i} className="text-xs font-medium text-destructive bg-destructive/10 rounded px-3 py-2">
            Fail: {m}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-3 rounded bg-card border px-4 py-3 text-xs font-medium space-y-1.5">
      {r.crtaTag && (
        <div className="flex gap-2">
          <span className="text-muted-foreground w-12">CRTA</span>
          <span className="text-foreground">{String(r.crtaTag)}</span>
        </div>
      )}
      {r.pqTag && (
        <div className="flex gap-2">
          <span className="text-muted-foreground w-12">PQ</span>
          <span className="text-foreground">{String(r.pqTag).slice(0, 40)}…</span>
        </div>
      )}
      {r.pubFingerprint && (
        <div className="flex gap-2">
          <span className="text-muted-foreground w-12">Key</span>
          <span className="text-foreground">{String(r.pubFingerprint).slice(0, 40)}…</span>
        </div>
      )}
      {r.enrolledCount != null && (
        <div className="flex gap-2">
          <span className="text-muted-foreground w-12">Fleet</span>
          <span className="text-foreground">
            {String(r.enrolledCount)} enrolled · {String(r.rejectedCount ?? 0)} rejected
          </span>
        </div>
      )}
      {r.clearedForOps != null && (
        <div className={r.clearedForOps ? "text-green-600 font-bold" : "text-primary font-medium"}>
          {r.clearedForOps ? "Pass: HUB CLEARED FOR OPERATIONS" : "Seal issued — stages still pending"}
        </div>
      )}
      {r.avgLanPingMs != null && (
        <div className="flex gap-2">
          <span className="text-muted-foreground w-12">LAN</span>
          <span className="text-foreground">{String(r.avgLanPingMs)} ms avg</span>
        </div>
      )}
      {r.macosVersion && (
        <div className="flex gap-2">
          <span className="text-muted-foreground w-12">macOS</span>
          <span className="text-foreground">{String(r.macosVersion)}</span>
        </div>
      )}
    </div>
  );
}

function ExecutionStatusBar({ state }: { state: string }) {
  return (
    <div className="flex flex-wrap items-center gap-6 bg-card border rounded-lg p-4 mb-6 text-sm">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Hub</span>
        <span className="text-foreground">MacBook Pro M3 Max</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Target</span>
        <span className="text-foreground">Local System</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Destination</span>
        <span className="text-muted-foreground">No local output folder selected</span>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted-foreground">Permission</span>
        <span className="text-foreground">Write</span>
      </div>
      <div className="flex flex-col gap-1 ml-auto text-right">
        <span className="text-xs font-medium text-muted-foreground">Status</span>
        <span className="text-foreground font-medium">{state}</span>
      </div>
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
    <div className="min-h-screen bg-background text-foreground p-4 md:p-8 font-sans max-w-5xl mx-auto">
      <p className="mb-4 rounded border border-amber-700/50 p-3 text-sm text-amber-400" data-testid="readiness-evidence-boundary">
        These stages evaluate supplied inputs and record receipts. Their results alone do not prove
        the installed Mac's startup, enforcement or production acceptance. Use governance telemetry
        below to inspect recorded activity; target-host acceptance remains separate.
      </p>
      <NucleusOperatorTelemetry compact />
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

      <ExecutionStatusBar state={running ? "Running" : complete ? "Complete" : "Idle"} />

      {/* ── Header ── */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-2">
          <div className={`h-2 w-2 rounded-full ${clearedForOps ? "bg-green-500 animate-pulse" : "bg-muted-foreground"}`} />
          <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded">
            FAM-MOR · GP-#2050–#2059
          </span>
        </div>
        <h1 className="text-3xl font-bold text-foreground mb-2">
          Mac Hub Operational Readiness
        </h1>
        <p className="text-muted-foreground text-base max-w-2xl leading-relaxed">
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
              className="px-2 py-0.5 rounded text-xs font-medium bg-muted text-muted-foreground"
            >
              {r}
            </span>
          ))}
        </div>
      </div>

      {/* ── Progress bar ── */}
      {(running || complete) && (
        <div className="mb-8 bg-card border rounded-lg p-6">
          <div className="flex justify-between text-sm font-medium text-muted-foreground mb-3">
            <span>{doneCount}/{stages.length} stages complete · {pct}%</span>
            <span>{passCount} PASS · {failCount} FAIL/BLOCKED</span>
          </div>
          <div className="h-2 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                failCount > 0 ? "bg-destructive" : "bg-primary"
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          {/* Cleared for ops banner */}
          {complete && clearedForOps && (
            <div className="mt-6 px-6 py-5 rounded-lg bg-green-500/10 border border-green-500/30 text-green-600">
              <div className="text-lg font-bold mb-1">Pass: HUB CLEARED FOR OPERATIONS</div>
              <div className="text-sm">
                MacBook Pro M3 Max · All 10 FAM-MOR stages sealed · Sovereign fleet command authorised
              </div>
              <div className="mt-2 text-xs opacity-90">
                PQ seal anchored · CRTA chain complete · Fleet can now receive mission broadcasts
              </div>
            </div>
          )}
          {complete && !clearedForOps && failCount > 0 && (
            <div className="mt-6 px-6 py-5 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-sm font-medium">
              Fail: Hub NOT cleared for ops — {failCount} stage(s) failed. Resolve blockers and re-run.
            </div>
          )}
        </div>
      )}

      {/* ── Controls ── */}
      <div className="mb-8 flex gap-3">
        <button
          onClick={runFullSequence}
          disabled={running}
          className="px-5 py-2.5 rounded bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground font-medium text-sm transition-colors"
        >
          {running ? "Running Readiness Sequence…" : "Run Full Readiness Sequence"}
        </button>
        <button
          onClick={() => { setStages(makeStages()); setComplete(false); setClearedForOps(false); }}
          disabled={running}
          className="px-5 py-2.5 rounded border bg-card hover:bg-muted text-foreground text-sm font-medium transition-colors disabled:opacity-40"
        >
          Reset
        </button>
      </div>

      {/* ── Stage list — terminal-style vertical pipeline ── */}
      <div className="relative">
        {/* Connector line */}
        <div className="absolute left-[11px] top-4 bottom-8 w-px bg-border" />

        <div className="space-y-4">
          {stages.map((stage, idx) => (
            <div key={stage.id} className="relative pl-8">
              {/* Stage indicator dot */}
              <div className="absolute left-0 top-3">
                <Indicator status={stage.status} />
              </div>

              <div
                className={`rounded-lg border p-5 transition-all duration-300 ${
                  stage.status === "pass"
                    ? "border-green-500/30 bg-green-500/5"
                    : stage.status === "fail" || stage.status === "blocked"
                      ? "border-destructive/30 bg-destructive/5"
                      : stage.status === "running"
                        ? "border-primary/30 bg-primary/5"
                        : "border-border bg-card"
                }`}
              >
                {/* Stage header */}
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-xs font-medium text-muted-foreground">{String(idx + 1).padStart(2, "0")}</span>
                      <span className="text-xs font-medium text-muted-foreground">{stage.gp}</span>
                      <span className="text-xs font-medium text-primary bg-primary/10 px-2 py-0.5 rounded">{stage.receipt}</span>
                    </div>
                    <div className="font-semibold text-foreground text-base mt-2">{stage.name}</div>
                    <div className="text-sm text-muted-foreground mt-1">{stage.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Badge status={stage.status} />
                    <button
                      onClick={() => runStage(stage)}
                      disabled={running}
                      className="px-3 py-1.5 text-xs rounded border bg-background hover:bg-muted text-foreground transition-colors disabled:opacity-40 font-medium"
                    >
                      Run
                    </button>
                  </div>
                </div>

                {/* Description */}
                <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{stage.description}</p>

                {/* Regulatory */}
                <div className="mt-3 text-xs font-medium text-muted-foreground opacity-80">{stage.regulatory}</div>

                {/* Result */}
                <ResultDetail stage={stage} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-12"><HubGovernanceTelemetry /></div>
      {/* ── Security posture footer ── */}
      <div className="mt-12 border-t pt-8 text-sm text-muted-foreground">
        <div className="font-semibold text-foreground mb-4">Security Posture</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          <div className="bg-card border rounded p-3 text-xs">SSRF guard: mDNS enrollment (RFC-1918 only)</div>
          <div className="bg-card border rounded p-3 text-xs">HMAC-SHA256 CRTA: every stage receipt</div>
          <div className="bg-card border rounded p-3 text-xs">Secure Boot: Full Security required (no bypass)</div>
          <div className="bg-card border rounded p-3 text-xs">ML-KEM-768: key ceremony + quantum seal</div>
          <div className="bg-card border rounded p-3 text-xs">MFA gate: TOTP / Hardware-Key / Biometric before ops</div>
          <div className="bg-card border rounded p-3 text-xs">Quantum seal: gated on all 9 prior stages passing</div>
        </div>
      </div>
    </div>
  );
}
