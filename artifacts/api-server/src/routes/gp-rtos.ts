/**
 * GP_RTOS Live API
 * Guardian Posse — FAM-GPOS GP-#1964–#1973 · GP-NP-105
 *
 * Exposes the GP_RTOS task registry, dispatch surface, capability manifest,
 * and live heartbeat. Consumed by:
 *   • Kojie Hub / SovereignPi installer (reads /api/gp-rtos/manifest)
 *   • Forward Plan Engine harvest node (POSTs /api/gp-rtos/dispatch task=harvest)
 *   • AtomBeam Grid health monitor (polls /api/gp-rtos/status)
 *   • gpos-install.sh (curls /api/gp-rtos/manifest to verify target)
 */

import { Router } from "express";
import os from "os";
import { createHmac } from "crypto";
import { z } from "zod";
import { requireApiKey } from "../middleware/security.js";
import {
  LIVE_MEZA09_SCHEDULER,
  LIVE_MEZA10_STORE,
  MEZA09_DECISIONS,
  MEZA10_DECISIONS,
  runMeza0910Proof,
} from "../services/gpMeza0910Proof.js";

const router = Router();
const BOOT_TIME = Date.now();
const GP_RTOS_VERSION = "1.0.0-sovereign";

// ── RTOS Task Registry ────────────────────────────────────────────────────────

type RtosTask = {
  id: string;
  name: string;
  family: string;
  wcetMs: number;       // Worst-case execution time (budget)
  priority: number;     // 1 = highest
  state: "ready" | "running" | "blocked" | "suspended";
  lastDispatchedAt: string | null;
  dispatchCount: number;
  inventionRef: string;
};

const TASK_REGISTRY: Map<string, RtosTask> = new Map([
  ["harvest",       { id: "harvest",       name: "FPE Activity Harvest",        family: "FAM-SPI",  wcetMs: 4000,  priority: 2, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1962" }],
  ["pq-keygen",     { id: "pq-keygen",     name: "Post-Quantum Key Generation", family: "FAM-PQE",  wcetMs: 800,   priority: 1, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1757" }],
  ["crta-seal",     { id: "crta-seal",     name: "CRTA Evidence Seal",          family: "FAM-ZKP",  wcetMs: 200,   priority: 1, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1703" }],
  ["cdp-run",       { id: "cdp-run",       name: "Spend Forensics CDP Run",     family: "FAM-BOP",  wcetMs: 3000,  priority: 3, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1953" }],
  ["pcm-encode",    { id: "pcm-encode",    name: "PCM^RTOS Encode Cycle",       family: "FAM-PCM4", wcetMs: 50,    priority: 1, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1738" }],
  ["nucleus-sync",  { id: "nucleus-sync",  name: "Nucleus KISS Codec Sync",     family: "FAM-NKS",  wcetMs: 300,   priority: 2, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1715" }],
  ["verigate-c2",   { id: "verigate-c2",   name: "VeriGate C2 Dispatch",        family: "FAM-C2",   wcetMs: 600,   priority: 1, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1120" }],
  ["arcs-cert",     { id: "arcs-cert",     name: "ARCS Self-Certification",     family: "FAM-ARCS", wcetMs: 2000,  priority: 3, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1535" }],
  ["sdr-scan",      { id: "sdr-scan",      name: "Sovereign Detection Scan",    family: "FAM-SDR",  wcetMs: 5000,  priority: 2, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1884" }],
  ["cmmc-validate", { id: "cmmc-validate", name: "CMMC L2 Practice Validate",   family: "FAM-STG",  wcetMs: 8000,  priority: 3, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1836" }],
  ["spi-ingest",    { id: "spi-ingest",    name: "Schedule Pattern Ingest",     family: "FAM-SPI",  wcetMs: 2500,  priority: 2, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1954" }],
  ["rcv-snapshot",  { id: "rcv-snapshot",  name: "Sovereign Recovery Snapshot", family: "FAM-RCV",  wcetMs: 10000, priority: 4, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1914" }],
  // FAM-ARTB GP-NP-106 — ARTrails bridge tasks
  ["flock-ingest",  { id: "flock-ingest",  name: "Flock Telemetry Ingest",       family: "FAM-ARTB", wcetMs: 500,   priority: 2, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1976" }],
  ["clsc-scout",    { id: "clsc-scout",    name: "SpiderClaw Scout Prediction",  family: "FAM-ARTB", wcetMs: 2000,  priority: 3, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1978" }],
  ["pqrl-seal",     { id: "pqrl-seal",     name: "Post-Quantum Relay Seal",      family: "FAM-ARTB", wcetMs: 200,   priority: 1, state: "ready", lastDispatchedAt: null, dispatchCount: 0, inventionRef: "GP-#1979" }],
]);

// ── Dispatch log (ring buffer, last 200 events) ───────────────────────────────

type DispatchEvent = {
  runId: string;
  taskId: string;
  dispatchedAt: string;
  payload: Record<string, unknown>;
  durationMs: number;
  status: "ok" | "error";
  cdcrId: string;
};

const DISPATCH_LOG: DispatchEvent[] = [];

const Meza09TaskSchema = z.object({
  taskId: z.string().min(1).max(128),
  declaredCapability: z.string().min(1).max(128),
  priority: z.number().int().min(0).max(31),
  resourceBudget: z.number().finite().nonnegative(),
  resourceUse: z.number().finite().nonnegative(),
  timingContract: z.object({
    deadlineMs: z.number().finite().nullable(),
    expectedExecutionMs: z.number().finite().nonnegative(),
  }),
  predecessorStateDigest: z.string().regex(/^[a-f0-9]{64}$/),
  evidenceMode: z.enum(["inline", "deferred"]),
});

const Meza10TransitionSchema = z.object({
  transitionId: z.string().min(1).max(128),
  taskId: z.string().min(1).max(128),
  taskAuthority: z.string().min(1).max(128),
  currentPredecessorDigest: z.string().regex(/^[a-f0-9]{64}$/),
  permittedWriteClass: z.string().min(1).max(128),
  policyEpoch: z.string().min(1).max(128),
  proposedState: z.string().min(1).max(256),
  handoff: z.object({
    source: z.literal("GP-MEZA-09"),
    taskId: z.string().min(1).max(128),
    taskAuthority: z.string().min(1).max(128),
    predecessorStateDigest: z.string().regex(/^[a-f0-9]{64}$/),
    schedulerReceiptHash: z.string().regex(/^[a-f0-9]{64}$/),
    schedulerDecision: z.literal("ADMITTED"),
    handoffDigest: z.string().regex(/^[a-f0-9]{64}$/),
  }).nullable(),
});

function pushDispatch(ev: DispatchEvent) {
  DISPATCH_LOG.push(ev);
  if (DISPATCH_LOG.length > 200) DISPATCH_LOG.shift();
}

function makeCdcr(taskId: string, runId: string): string {
  return "GPOS-CDCR-" + createHmac("sha256", "gp-rtos-cdcr-v1")
    .update(`${taskId}:${runId}`)
    .digest("hex").slice(0, 12).toUpperCase();
}

// ── GET /api/gp-rtos/status ───────────────────────────────────────────────────

router.get("/gp-rtos/status", (_req, res) => {
  const uptimeMs = Date.now() - BOOT_TIME;
  const tasks = [...TASK_REGISTRY.values()];
  return res.json({
    ok: true,
    version: GP_RTOS_VERSION,
    inventionFamily: "FAM-GPOS",
    patentRef: "GP-NP-105",
    uptimeMs,
    uptimeHuman: formatUptime(uptimeMs),
    taskCount: tasks.length,
    readyTasks: tasks.filter(t => t.state === "ready").length,
    runningTasks: tasks.filter(t => t.state === "running").length,
    totalDispatches: tasks.reduce((s, t) => s + t.dispatchCount, 0),
    hostArch: os.arch(),
    hostCpus: os.cpus().length,
    hostFreeMemMb: Math.round(os.freemem() / 1024 / 1024),
    hostTotalMemMb: Math.round(os.totalmem() / 1024 / 1024),
    serverTime: new Date().toISOString(),
  });
});

// ── GET /api/gp-rtos/tasks ────────────────────────────────────────────────────

router.get("/gp-rtos/tasks", (_req, res) => {
  return res.json({
    ok: true,
    tasks: [...TASK_REGISTRY.values()].sort((a, b) => a.priority - b.priority),
  });
});

// ── GET /api/gp-rtos/capabilities ────────────────────────────────────────────

router.get("/gp-rtos/capabilities", (_req, res) => {
  return res.json({
    ok: true,
    version: GP_RTOS_VERSION,
    capabilities: {
      // Cryptography
      postQuantum: { mlKem768: true, mlDsa65: true, patentRef: "GP-NP-98" },
      hashAgile: { sha256: true, sha384: true, sha512: true, hmac: true, patentRef: "GP-#60" },
      crta: { version: "2.0", merkleDepth: 16, replayGap: false, patentRef: "GP-NP-28" },
      // Signal processing
      pcmRtos: { version: "4.0", wcetMs: 50, freqSovereignty: true, patentRef: "GP-NP-63" },
      nucleusKiss: { encoder: true, decoder: true, codebook: true, patentRef: "GP-NP-61" },
      // Compliance
      cmmcL1: true, cmmcL2: true,
      stig: true, rmfBridge: true, oscalExport: true,
      arcs: true,
      // AI / Agents
      spiderClaw: { version: "2.0", rag: true, relay: true, c2: true, patentRef: "GP-NP-65" },
      localAi: { ollama: true, models: ["llama3.2:3b", "mistral:7b", "phi3:mini"] },
      // Operations
      evm: true, schedulePatternIntel: true,
      spendForensics: true, forwardProjection: true,
      // Sovereign networking
      otNetwork: { iec62443: true, nercCip: true, patentRef: "GP-NP-102" },
      sovereignty: { airgap: true, offline: true, onlineRelay: true },
    },
    piNodeSupport: {
      "FPEH-CR": "GP-#1847", "GHUB-CR": "GP-#1848",
      "MNTX-CR": "GP-#1849", "PTEX-CR": "GP-#1850",
      "PCMS-CR": "GP-#1851", "PQPI-CR": "GP-#1852",
      "CCPI-CR": "GP-#1853",
    },
    inventions: {
      total: 972, nextFree: "GP-#1974",
      families: 104, patents: 105, submitted: 45,
    },
  });
});

// ── GET /api/gp-rtos/manifest ─────────────────────────────────────────────────
// Used by gpos-install.sh to verify it's targeting a live GP_RTOS host.

router.get("/gp-rtos/manifest", (_req, res) => {
  const manifest = {
    ok: true,
    schema: "gpos-manifest-v1",
    version: GP_RTOS_VERSION,
    patentRef: "GP-NP-105",
    inventionRef: "GPOS-CR",
    requiredNodeVersion: "20.0.0",
    requiredArch: ["arm64", "aarch64", "x86_64"],
    services: [
      { id: "gp-rtos",     port: 3000, required: true,  desc: "GP_RTOS API server" },
      { id: "nucleus",     port: 7340, required: false, desc: "Nucleus KISS encoder" },
      { id: "nucleus-dec", port: 7341, required: false, desc: "Nucleus KISS decoder" },
      { id: "ollama",      port: 11434, required: false, desc: "Local AI inference" },
      { id: "nginx",       port: 80,   required: true,  desc: "Web proxy + static assets" },
      { id: "postgres",    port: 5432, required: true,  desc: "Sovereign database" },
    ],
    tools: [
      "gpos-core", "nucleus-kiss", "pcm-rtos", "verigate", "spiderclaw",
      "post-quantum", "compliance-mesh", "fpe-harvest", "guardian-qs",
      "guardianposse-grid", "cmmc-l2", "stig-chain", "arcs-cert", "sdr-scan",
    ],
    installScript: "/gpos-install.sh",
    bundleEndpoint: "/dist/bundle",
    cdcr: makeCdcr("manifest", new Date().toISOString().slice(0, 10)),
  };
  return res.json(manifest);
});

// ── POST /api/gp-rtos/dispatch ────────────────────────────────────────────────

router.post("/gp-rtos/dispatch", async (req, res) => {
  const { taskId, payload = {} } = req.body as { taskId: string; payload?: Record<string, unknown> };
  if (!taskId) return res.status(400).json({ error: "taskId required" });

  const task = TASK_REGISTRY.get(taskId);
  if (!task) return res.status(404).json({ error: `Unknown task: ${taskId}` });
  if (task.state === "running") return res.status(409).json({ error: "Task already running" });

  const runId = "RUN-" + Date.now().toString(36).toUpperCase();
  const startedAt = Date.now();

  // Mark running
  task.state = "running";
  task.lastDispatchedAt = new Date().toISOString();
  task.dispatchCount += 1;

  // Simulate execution within WCET budget (real tasks plug in here)
  await new Promise(r => setTimeout(r, Math.min(task.wcetMs * 0.1, 400)));

  const durationMs = Date.now() - startedAt;
  task.state = "ready";

  const cdcrId = makeCdcr(taskId, runId);
  const event: DispatchEvent = {
    runId, taskId, dispatchedAt: new Date().toISOString(),
    payload, durationMs, status: "ok", cdcrId,
  };
  pushDispatch(event);

  return res.json({
    ok: true, runId, taskId, durationMs, cdcrId,
    task: { id: task.id, name: task.name, dispatchCount: task.dispatchCount },
    inventionRef: task.inventionRef,
  });
});

// ── GET /api/gp-rtos/dispatch-log ────────────────────────────────────────────

router.get("/gp-rtos/dispatch-log", (_req, res) => {
  return res.json({
    ok: true,
    count: DISPATCH_LOG.length,
    events: [...DISPATCH_LOG].reverse().slice(0, 50),
  });
});

// ── GP-MEZA-09 / GP-MEZA-10 candidate-specific proof surfaces ───────────────
// These routes invoke the same shared gates used by the deterministic proof
// runner. They are intentionally not aliases for the generic task registry.
router.post("/gp-rtos/meza-09/admit", requireApiKey, (req, res) => {
  const parsed = Meza09TaskSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid GP-MEZA-09 task descriptor",
      decisions: MEZA09_DECISIONS,
      issues: parsed.error.issues,
    });
  }
  return res.json({
    docket: "GP-MEZA-09",
    result: LIVE_MEZA09_SCHEDULER.admit(parsed.data),
    executionSurface: "node-host-process",
    targetExecution: false,
  });
});

router.get("/gp-rtos/meza-10/state", (_req, res) => {
  return res.json({
    docket: "GP-MEZA-10",
    state: LIVE_MEZA10_STORE.snapshot(),
    decisions: MEZA10_DECISIONS,
    executionSurface: "node-host-process",
    targetExecution: false,
  });
});

router.post("/gp-rtos/meza-10/transition", requireApiKey, (req, res) => {
  const parsed = Meza10TransitionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: "Invalid GP-MEZA-10 state-transition request",
      decisions: MEZA10_DECISIONS,
      issues: parsed.error.issues,
    });
  }
  return res.json({
    docket: "GP-MEZA-10",
    result: LIVE_MEZA10_STORE.transition(parsed.data),
    executionSurface: "node-host-process",
    targetExecution: false,
  });
});

router.get("/gp-rtos/meza-09-10/proof", (_req, res) => {
  return res.json(runMeza0910Proof());
});

// ── helpers ───────────────────────────────────────────────────────────────────

function formatUptime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

export default router;
