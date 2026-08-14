/**
 * FAM-FSO — Fleet Sovereign Operations Panel
 * GP-#2040–#2049 · Patent GP-NP-115 (preparing)
 *
 * Governs, attests, and commands the provisioned Pi fleet as a
 * cohesive sovereign unit.  Every op emits a CRTA receipt sealed
 * with HMAC-SHA256.
 *
 * Security mapping (visible to auditors):
 *   NIST SP 800-53: CM-2/6/7, IA-3/9, SC-5/7/8/10/12/13, SI-3/7, AU-10, CP-9/10, SA-10
 *   CMMC L2: CM.L2-3.4.x, IA.L2-3.5.3, SC.L2-3.13.x, MA.L2-3.7.5, SI.L2-3.14.2
 *   IEC 62443-2-1 §4.3.3.6, §4.3.4.3
 *   CISA CNSA 2.0 · NIST SP 800-208 · EO 14028 §4(e) SBOM
 */

import { useState } from "react";
import { useUser } from "@clerk/react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { isOfflineMode } from "@/lib/authContext";
import { ClusterAdminReport } from "@/components/ClusterAdminReport";

const API = getApiBase();

interface OpResult {
  gp: string;
  receipt: string;
  crtaTag?: string;
  fleetCrtaTag?: string;
  merkleRoot?: string;
  pqTag?: string;
  quorumMet?: boolean;
  confirmingCount?: number;
  quorumThreshold?: number;
  blockedCount?: number;
  allPass?: boolean;
  failCount?: number;
  gatePass?: boolean;
  deviatingCount?: number;
  [key: string]: unknown;
}

interface FleetOp {
  id: string;
  gp: string;
  receipt: string;
  name: string;
  description: string;
  regulatory: string;
  endpoint: string;
  buildBody: () => object;
  status: "idle" | "running" | "pass" | "fail";
  result?: OpResult;
}

const DEMO_NODES = [
  { nodeId: "pi-node-001", ip: "10.0.0.10", healthTag: "sha256:aabbcc" },
  { nodeId: "pi-node-002", ip: "10.0.0.11", healthTag: "sha256:ddeeff" },
  { nodeId: "pi-node-003", ip: "10.0.0.12", healthTag: "sha256:112233" },
];

function makeOps(): FleetOp[] {
  return [
    {
      id: "fsoa",
      gp: "GP-#2040",
      receipt: "FSOA-CR",
      name: "Fleet Health Attestation",
      description:
        "Merkle-aggregate signed health receipts from all Pi nodes. Detects silent failures before mission launch.",
      regulatory:
        "NIST SI-7 · AU-10 · SP 800-137 · CMMC MA.L2-3.7.5 · IEC 62443 §4.3.4.3",
      endpoint: "fleet-ops/health-attest",
      buildBody: () => ({ nodes: DEMO_NODES }),
      status: "idle",
    },
    {
      id: "fsod",
      gp: "GP-#2041",
      receipt: "FSOD-CR",
      name: "Sovereign Delta-Deploy",
      description:
        "Push only changed config blocks to the fleet — minimises attack surface by reducing transfer scope.",
      regulatory:
        "NIST CM-6 · SA-10 · CMMC CM.L2-3.4.2 / CM.L2-3.4.8",
      endpoint: "fleet-ops/delta-deploy",
      buildBody: () => ({
        deltaBlocks: [
          { key: "sshd_config", sha256: "abc123", size: 1024 },
          { key: "firewall_rules", sha256: "def456", size: 512 },
        ],
        targetNodes: ["pi-node-001", "pi-node-002"],
        bundleVersion: "2.1.4-delta",
      }),
      status: "idle",
    },
    {
      id: "fsom",
      gp: "GP-#2042",
      receipt: "FSOM-CR",
      name: "Fleet Mission Broadcast",
      description:
        "C2-authenticated simultaneous command push to all Pi nodes. Supports ROUTINE / URGENT / FLASH priority.",
      regulatory:
        "NIST SC-8 · SC-10 · CMMC SC.L2-3.13.15 · IEC 62443 §4.3.3.6",
      endpoint: "fleet-ops/mission-broadcast",
      buildBody: () => ({
        missionId: `MISSION-${Date.now()}`,
        command: "ENTER_LOCKDOWN_MODE",
        priority: "URGENT",
        targetNodes: DEMO_NODES.map((n) => n.nodeId),
      }),
      status: "idle",
    },
    {
      id: "fsoc",
      gp: "GP-#2043",
      receipt: "FSOC-CR",
      name: "Fleet Compliance Quorum",
      description:
        "Require N-of-M Pi node confirmations before a sensitive op proceeds. Prevents single-node compromise from unblocking ops.",
      regulatory: "NIST IA-3 · CP-9 · CMMC IA.L2-3.5.3",
      endpoint: "fleet-ops/compliance-quorum",
      buildBody: () => ({
        operationId: `OP-${Date.now()}`,
        confirmingNodes: [
          { nodeId: "pi-node-001", crtaTag: "crta-aabb" },
          { nodeId: "pi-node-002", crtaTag: "crta-ccdd" },
        ],
        quorumThreshold: 2,
      }),
      status: "idle",
    },
    {
      id: "fsor",
      gp: "GP-#2044",
      receipt: "FSOR-CR",
      name: "Fleet Rollback Receipt",
      description:
        "Coordinated CRTA-anchored rollback across the fleet. Every reverted node gets a provable receipt for auditors.",
      regulatory: "NIST CP-10 · CM-2 · CMMC CM.L2-3.4.1",
      endpoint: "fleet-ops/rollback",
      buildBody: () => ({
        rollbackToVersion: "2.0.9",
        affectedNodes: ["pi-node-001", "pi-node-002"],
        reason: "Critical CVE in 2.1.x — authorised emergency rollback",
      }),
      status: "idle",
    },
    {
      id: "fsok",
      gp: "GP-#2045",
      receipt: "FSOK-CR",
      name: "Fleet PQ Key Rotation",
      description:
        "Coordinated ML-KEM-768 key rotation across the entire Pi fleet. Old keys revoked; new fingerprints Merkle-anchored.",
      regulatory:
        "NIST SC-12 · SC-13 · SP 800-208 · CMMC SC.L2-3.13.10 · CISA CNSA 2.0",
      endpoint: "fleet-ops/pq-key-rotate",
      buildBody: () => ({
        rotationId: `ROTATE-${Date.now()}`,
        nodeKeyUpdates: [
          {
            nodeId: "pi-node-001",
            oldKeyId: "key-old-001",
            newKeyId: "key-new-001",
            newPubFingerprint: "fp:aabb",
          },
          {
            nodeId: "pi-node-002",
            oldKeyId: "key-old-002",
            newKeyId: "key-new-002",
            newPubFingerprint: "fp:ccdd",
          },
        ],
      }),
      status: "idle",
    },
    {
      id: "fsof",
      gp: "GP-#2046",
      receipt: "FSOF-CR",
      name: "Fleet Firmware Attestation",
      description:
        "SBOM-sealed firmware hash verification across all nodes before any mission. Blocks ops if any node deviates.",
      regulatory:
        "NIST SI-3 · SI-7 · SA-10 · CMMC SI.L2-3.14.2 · EO 14028 §4(e) SBOM",
      endpoint: "fleet-ops/firmware-attest",
      buildBody: () => ({
        expectedManifest: {
          "pi-node-001": "sha256:aabbccdd",
          "pi-node-002": "sha256:aabbccdd",
          "pi-node-003": "sha256:aabbccdd",
        },
        nodeReports: [
          { nodeId: "pi-node-001", firmwareHash: "sha256:aabbccdd" },
          { nodeId: "pi-node-002", firmwareHash: "sha256:aabbccdd" },
          { nodeId: "pi-node-003", firmwareHash: "sha256:aabbccdd" },
        ],
      }),
      status: "idle",
    },
    {
      id: "fsog",
      gp: "GP-#2047",
      receipt: "FSOG-CR",
      name: "Fleet Governance Gate",
      description:
        "Enforces GP policy baseline across all Pi nodes before any op. Blocks if any node reports a policy deviation.",
      regulatory:
        "NIST CM-7 · CM-6 · CMMC CM.L2-3.4.6 / CM.L2-3.4.7 · IEC 62443 §4.3.3.6",
      endpoint: "fleet-ops/governance-gate",
      buildBody: () => ({
        gateId: `GATE-${Date.now()}`,
        policyVersion: "v2.4.1",
        // server derives canonical hash from policyVersion — match it client-side
        nodeCheckins: [
          { nodeId: "pi-node-001", policyHash: "gp-policy:v2.4.1" },
          { nodeId: "pi-node-002", policyHash: "gp-policy:v2.4.1" },
          { nodeId: "pi-node-003", policyHash: "gp-policy:v2.4.1" },
        ],
      }),
      status: "idle",
    },
    {
      id: "fsoe",
      gp: "GP-#2048",
      receipt: "FSOE-CR",
      name: "Fleet Egress Control",
      description:
        "Per-fleet outbound traffic policy enforcement. Any node requesting an unapproved destination is blocked with a CRTA receipt.",
      regulatory:
        "NIST SC-5 · SC-7 · CMMC SC.L2-3.13.6 · IEC 62443 §4.3.4.3",
      endpoint: "fleet-ops/egress-control",
      buildBody: () => ({
        policyId: "EGRESS-POLICY-001",
        allowedDestinations: ["10.0.0.1", "10.0.0.2", "ntp.guardian.internal"],
        nodeEgressRequests: [
          { nodeId: "pi-node-001", destination: "10.0.0.1" },
          { nodeId: "pi-node-002", destination: "ntp.guardian.internal" },
          { nodeId: "pi-node-003", destination: "8.8.8.8" }, // blocked — public DNS
        ],
      }),
      status: "idle",
    },
    {
      id: "fsoq",
      gp: "GP-#2049",
      receipt: "FSOQ-CR",
      name: "Fleet Quantum Seal",
      description:
        "ML-KEM-768 / SHA-384 PQ-sealed compliance snapshot of the entire fleet. Merkle-anchored for audit-grade provability.",
      regulatory:
        "NIST CP-9 · AU-10 · SP 800-208 · CMMC SC.L2-3.13.10 · CISA CNSA 2.0",
      endpoint: "fleet-ops/quantum-seal",
      buildBody: () => ({
        sealId: `SEAL-${Date.now()}`,
        includeNodes: DEMO_NODES.map((n) => n.nodeId),
      }),
      status: "idle",
    },
  ];
}

// ── Status badge ─────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: FleetOp["status"] }) {
  if (status === "idle")
    return <span className="text-xs text-slate-400 font-mono">IDLE</span>;
  if (status === "running")
    return (
      <span className="text-xs text-amber-400 font-mono animate-pulse">
        RUNNING
      </span>
    );
  if (status === "pass")
    return <span className="text-xs text-emerald-400 font-mono">PASS</span>;
  return <span className="text-xs text-red-400 font-mono">FAIL</span>;
}

// ── Result pane ──────────────────────────────────────────────────────────────
function ResultPane({ op }: { op: FleetOp }) {
  if (!op.result) return null;
  const r = op.result;
  return (
    <div className="mt-2 rounded bg-slate-950 border border-slate-800 p-3 text-xs font-mono overflow-x-auto">
      {op.status === "pass" ? (
        <div className="space-y-1">
          {r.crtaTag && (
            <div className="text-emerald-400">
              CRTA:{" "}
              <span className="text-emerald-300">{String(r.crtaTag)}</span>
            </div>
          )}
          {r.fleetCrtaTag && (
            <div className="text-emerald-400">
              Fleet CRTA:{" "}
              <span className="text-emerald-300">{String(r.fleetCrtaTag)}</span>
            </div>
          )}
          {r.merkleRoot && (
            <div className="text-slate-500">
              Merkle:{" "}
              <span className="text-slate-400">
                {String(r.merkleRoot).slice(0, 32)}…
              </span>
            </div>
          )}
          {r.pqTag && (
            <div className="text-violet-400">
              PQ seal:{" "}
              <span className="text-violet-300">
                {String(r.pqTag).slice(0, 32)}…
              </span>
            </div>
          )}
          {r.quorumMet != null && (
            <div
              className={
                r.quorumMet ? "text-emerald-400" : "text-red-400"
              }
            >
              Quorum: {r.quorumMet ? "MET" : "NOT MET"} (
              {String(r.confirmingCount)}/{String(r.quorumThreshold)})
            </div>
          )}
          {r.blockedCount != null && (
            <div className="text-amber-400">
              Egress blocked:{" "}
              <span className="text-amber-300">{String(r.blockedCount)}</span>
            </div>
          )}
          {r.allPass != null && (
            <div className={r.allPass ? "text-emerald-400" : "text-red-400"}>
              Firmware:{" "}
              {r.allPass ? "ALL PASS" : `${String(r.failCount)} node(s) deviated`}
            </div>
          )}
          {r.gatePass != null && (
            <div className={r.gatePass ? "text-emerald-400" : "text-red-400"}>
              Gate: {r.gatePass ? "OPEN — all nodes compliant" : `BLOCKED — ${String(r.deviatingCount)} node(s) deviated`}
            </div>
          )}
        </div>
      ) : (
        <div className="text-red-400">
          {JSON.stringify(op.result).slice(0, 160)}
        </div>
      )}
    </div>
  );
}

// ── Main panel ───────────────────────────────────────────────────────────────
export default function FleetOpsPanel() {
  const { user } = isOfflineMode ? { user: null } : useUser();
  const clerkUserId = user?.id ?? null;
  const [ops, setOps] = useState<FleetOp[]>(makeOps);
  const [running, setRunning] = useState(false);
  const [sequenceComplete, setSequenceComplete] = useState(false);

  const updateOp = (id: string, patch: Partial<FleetOp>) =>
    setOps((prev) =>
      prev.map((op) => (op.id === id ? { ...op, ...patch } : op)),
    );

  async function runSingle(op: FleetOp) {
    updateOp(op.id, { status: "running", result: undefined });
    try {
      const r = await hubFetch(`${API}api/${op.endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(op.buildBody()),
      }, clerkUserId);
      const data: OpResult = await r.json();
      updateOp(op.id, { status: r.ok ? "pass" : "fail", result: data });
    } catch (err) {
      updateOp(op.id, {
        status: "fail",
        result: { error: String(err), gp: op.gp, receipt: op.receipt },
      });
    }
  }

  async function runAutoSequence() {
    setRunning(true);
    setSequenceComplete(false);
    const fresh = makeOps();
    setOps(fresh);
    for (const op of fresh) {
      // run against live state; patch after each
      await runSingle(op);
    }
    setRunning(false);
    setSequenceComplete(true);
  }

  const passCount = ops.filter((o) => o.status === "pass").length;
  const failCount = ops.filter((o) => o.status === "fail").length;
  const completeCount = passCount + failCount;
  const qSeal = ops.find((o) => o.id === "fsoq");

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <ClusterAdminReport
        pageTitle="Fleet Sovereign Operations"
        adminEmail={user?.primaryEmailAddress?.emailAddress}
        getData={() => [
          { title: "Fleet Sovereign Operations Summary", rows: [
            { label: "Operations Run", value: (ops ?? []).length },
            { label: "Running", value: running },
            { label: "Sequence Complete", value: sequenceComplete },
          ]},
        ]}
      />
      {/* ── Header ── */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-xs font-mono text-emerald-400 tracking-widest uppercase">
            FAM-FSO · GP-#2040–#2049 · GP-NP-115
          </span>
        </div>
        <h1 className="text-3xl font-bold text-white mb-1">
          Fleet Sovereign Operations
        </h1>
        <p className="text-slate-400 text-sm max-w-2xl">
          10-invention sovereign fleet command pipeline — health attestation,
          delta-deploy, mission broadcast, compliance quorum, coordinated
          rollback, PQ key rotation, firmware attestation, governance gate,
          egress control, and quantum seal. Every op emits a CRTA receipt
          sealed with HMAC-SHA256.
        </p>

        {/* Regulatory badges */}
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            "NIST SP 800-53",
            "CMMC L2",
            "IEC 62443-2-1",
            "CISA CNSA 2.0",
            "SP 800-208 ML-KEM-768",
            "EO 14028 SBOM",
          ].map((r) => (
            <span
              key={r}
              className="px-2 py-0.5 rounded text-xs font-mono bg-slate-800 text-emerald-300 border border-emerald-900"
            >
              {r}
            </span>
          ))}
        </div>
      </div>

      {/* ── Progress ── */}
      {(running || sequenceComplete) && (
        <div className="mb-6">
          <div className="flex justify-between text-xs font-mono text-slate-400 mb-1">
            <span>
              {completeCount}/{ops.length} operations complete
            </span>
            <span>
              {passCount} PASS · {failCount} FAIL
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                failCount > 0 ? "bg-red-500" : "bg-emerald-500"
              }`}
              style={{ width: `${(completeCount / ops.length) * 100}%` }}
            />
          </div>
          {sequenceComplete && failCount === 0 && (
            <div className="mt-3 px-4 py-3 rounded-lg bg-emerald-950 border border-emerald-700 text-emerald-300 text-sm font-mono">
              ✓ All 10 FAM-FSO mechanisms sealed · Fleet sovereign state verified
              {qSeal?.result?.pqTag
                ? ` · PQ seal: ${String(qSeal.result.pqTag).slice(0, 24)}…`
                : ""}
            </div>
          )}
        </div>
      )}

      {/* ── Controls ── */}
      <div className="mb-8 flex gap-3">
        <button
          onClick={runAutoSequence}
          disabled={running}
          className="px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white font-semibold text-sm transition-colors"
        >
          {running ? "Running Sovereign Sequence…" : "Run Fleet Sovereign Sequence"}
        </button>
        <button
          onClick={() => {
            setOps(makeOps());
            setSequenceComplete(false);
          }}
          disabled={running}
          className="px-4 py-2.5 rounded-lg border border-slate-700 hover:border-slate-500 text-slate-300 text-sm transition-colors disabled:opacity-40"
        >
          Reset
        </button>
      </div>

      {/* ── Op grid ── */}
      <div className="grid gap-4 md:grid-cols-2">
        {ops.map((op) => (
          <div
            key={op.id}
            className={`rounded-xl border p-5 transition-colors ${
              op.status === "pass"
                ? "border-emerald-800 bg-emerald-950/40"
                : op.status === "fail"
                  ? "border-red-800 bg-red-950/30"
                  : op.status === "running"
                    ? "border-amber-700 bg-amber-950/20"
                    : "border-slate-800 bg-slate-900"
            }`}
          >
            {/* Op header */}
            <div className="flex items-start justify-between mb-2">
              <div>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-xs font-mono text-slate-500">
                    {op.gp}
                  </span>
                  <span className="text-xs font-mono text-slate-400">·</span>
                  <span className="text-xs font-mono text-emerald-500">
                    {op.receipt}
                  </span>
                </div>
                <h3 className="font-semibold text-white text-sm">{op.name}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <StatusBadge status={op.status} />
                <button
                  onClick={() => runSingle(op)}
                  disabled={running}
                  className="px-2 py-1 text-xs rounded bg-slate-700 hover:bg-slate-600 text-slate-300 transition-colors disabled:opacity-40"
                >
                  Run
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-400 mb-2 leading-relaxed">
              {op.description}
            </p>

            <div className="text-xs font-mono text-slate-400 mb-3">
              {op.regulatory}
            </div>

            <ResultPane op={op} />
          </div>
        ))}
      </div>

      {/* ── Security posture footer ── */}
      <div className="mt-10 border-t border-slate-800 pt-6 text-xs font-mono text-slate-400">
        <div className="mb-1 text-slate-500">SECURITY POSTURE</div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-1">
          <div>SSRF guard: all outbound probes</div>
          <div>HMAC-SHA256 CRTA sealing: every op</div>
          <div>Merkle aggregation: health + firmware + key rotation</div>
          <div>ML-KEM-768: PQ key rotation + quantum seal</div>
          <div>Quorum gate: N-of-M before sensitive ops</div>
          <div>Admin-only: requireAdmin on all mutation endpoints</div>
        </div>
      </div>
    </div>
  );
}
