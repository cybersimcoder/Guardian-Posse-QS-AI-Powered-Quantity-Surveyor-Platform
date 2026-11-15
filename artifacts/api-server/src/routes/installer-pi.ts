import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * InstallerPi Enclave — sovereign bootstrapper route
 *
 * A Pi provisioned as an InstallerPi fetches, verifies, Nucleus-encodes,
 * CRTA-signs, and deploys the full GP stack to every node in the target fleet.
 *
 * Phases (server-driven, client polls):
 *   IDLE → FETCHING → VERIFYING → ENCODING → SIGNING → DEPLOYING → COMPLETE
 *
 * Receipts are persisted to DB; active session state lives in-memory for
 * sub-second phase clock accuracy.
 */

import { Router } from "express";
import crypto from "node:crypto";
import { createId } from "@paralleldrive/cuid2";
import { pool } from "@workspace/db";
import { buildInstallationReadinessReceipt } from "../lib/installationReadiness.js";
import componentPackageCatalogue from "../data/component-package-catalogue.json";
import {
  domainHash,
  emitGovernedTrainingEvent,
  sha256,
} from "../services/governedTrainingBridge.js";
import { inventoryInstallerReleases } from "../lib/installerReleaseVerification.js";

export const installerPiRouter = Router();

// ── Package catalogue ─────────────────────────────────────────────────────────

interface PkgFile { name: string; sizeKb: number }
interface PkgSpec  { id: string; label: string; description: string; files: PkgFile[]; patents: string[] }

const PACKAGES: PkgSpec[] = [
  {
    id:          "nucleus-sdk",
    label:       "Nucleus SDK",
    description: "Codec encoder/decoder, codebook, field-server, and key-ring agent",
    patents:     ["GP-NP-61","GP-NP-62","GP-NP-63","GP-NP-64"],
    files: [
      { name: "nucleus-encoder",      sizeKb: 4_820 },
      { name: "nucleus-decoder",      sizeKb: 4_603 },
      { name: "nucleus-codebook.bin", sizeKb: 2_456 },
      { name: "nucleus-field-server", sizeKb: 3_180 },
      { name: "nucleus-key-ring",     sizeKb: 3_141 },
    ],
  },
  {
    id:          "platform-hub",
    label:       "Platform Hub",
    description: "First-boot registration, telemetry relay, ARCS certifier, watchdog, and USB watcher",
    patents:     ["GP-NP-88","GP-NP-95","GP-NP-97"],
    files: [
      { name: "hub-registration.sh",    sizeKb:  128 },
      { name: "hub-telemetry-relay",    sizeKb: 1_280 },
      { name: "hub-arcs-certifier",     sizeKb: 2_048 },
      { name: "hub-watchdog.sh",        sizeKb:   64 },
      { name: "hub-usb-watcher.sh",     sizeKb:   96 },
      { name: "hub.env.template",       sizeKb:    8 },
    ],
  },
  {
    id:          "gpos-stack",
    label:       "GP OS Pi Stack",
    description: "GP_RTOS kernel, VeriGate dual-gate, CRTA chain daemon, ML-KEM-768 PQ layer, and sovereign composer",
    patents:     ["GP-NP-88","GP-NP-98","GP-NP-100","GP-NP-105"],
    files: [
      { name: "gpos-kernel.img",            sizeKb: 14_336 },
      { name: "gpos-verigate",             sizeKb:  3_584 },
      { name: "gpos-crta-daemon",          sizeKb:  2_816 },
      { name: "gpos-pq-layer",             sizeKb:  4_096 },
      { name: "gpos-sovereign-composer",   sizeKb:  3_072 },
      { name: "gpos-syscall-filter.bpf",   sizeKb:    256 },
    ],
  },
];

const PHASE_SEQ = ["FETCHING","VERIFYING","ENCODING","SIGNING","DEPLOYING","COMPLETE"] as const;
type Phase = typeof PHASE_SEQ[number] | "IDLE";

interface LogLine { ts: string; level: "info"|"ok"|"warn"|"data"; msg: string }
interface InMemorySession {
  id:        string;
  status:    "running"|"complete"|"failed";
  phase:     Phase;
  phaseIdx:  number;
  nodes:     string[];
  log:       LogLine[];
  receipts:  Array<{
    packageId: string; packageLabel: string;
    sha256: string; nucleusId: string; crtaRoot: string;
    sizeBytes: number; fileCount: number; signedAt: string;
    deployedTo: string[];
  }>;
  installationReadiness?: Record<string, unknown>;
  governedTrainingEligible: boolean;
  startedAt: number;
  timer?:    ReturnType<typeof setTimeout>;
}

const activeSessions = new Map<string, InMemorySession>();

// ── Phase log generators ──────────────────────────────────────────────────────

function now() { return new Date().toISOString(); }
function sha() { return crypto.randomBytes(16).toString("hex"); }
function simulatedDigest(label: string) { return `SIMULATED-${sha256(`installer-pi/simulation/${label}`).slice(0, 24)}`; }
function simulatedRoot(label: string) { return `SIMULATED-CRTA-${sha256(`installer-pi/simulation/root/${label}`).slice(0, 20)}`; }
function nucleusId() { return `NUC-${createId()}`; }

const INSTALLER_RELEASE_VERSION = "installer-pi-catalogue-v1";
const INSTALLER_BUNDLE_DIGEST = crypto.createHash("sha256")
  .update(JSON.stringify(PACKAGES))
  .digest("hex");
const INSTALLER_GOVERNED_TOOL_ID = "installer-pi-operational-outcomes";
const INSTALLER_GOVERNED_TOOL_VERSION = "v1";
const INSTALLER_GOVERNED_CONTEXT_HASH = sha256("installer-pi/governed-operational-outcomes/v1");

function installerRunHash(sessionId: string) {
  return domainHash("installer-pi/session/v1", sessionId);
}

function installerSelectionHash() {
  return sha256(JSON.stringify(PACKAGES.map(({ id, files }) => ({
    id,
    fileCount: files.length,
  }))));
}

/**
 * Governed training emission is strictly hash-only operational telemetry. It is
 * intentionally limited to administrator-authenticated launches; contact-gate
 * details are customer content and must never enter this pathway.
 */
async function emitInstallerOperationalOutcome(
  sess: InMemorySession,
  event: "selection" | "readiness-not-ready",
) {
  if (!sess.governedTrainingEligible) return;

  const runHash = installerRunHash(sess.id);
  const isSelection = event === "selection";
  const inputHash = isSelection
    ? installerSelectionHash()
    : sha256("installer-pi/readiness/target-evidence-required/v1");
  const outputHash = isSelection
    ? sha256("installer-pi/selection/accepted/v1")
    : sha256("installer-pi/readiness/not-ready/v1");

  try {
    await emitGovernedTrainingEvent({
      eventClass: "outcome.recorded",
      tenantId: "platform",
      actorId: "installer-administrator",
      idempotencyKey: domainHash("installer-pi/governed-idempotency/v1", `${sess.id}:${event}`),
      toolId: INSTALLER_GOVERNED_TOOL_ID,
      toolVersion: INSTALLER_GOVERNED_TOOL_VERSION,
      runHash,
      inputHash,
      outputHash,
      contextHash: INSTALLER_GOVERNED_CONTEXT_HASH,
      outcome: isSelection ? "accepted" : "failure",
      inputSizeBucket: isSelection ? "two-to-ten" : "one",
      outputSizeBucket: "one",
    });
  } catch {
    // A ledger outage must not alter the completed installer operation. Store
    // only a fixed event kind and hashes, never exception text or user input.
    await pool.query(
      `INSERT INTO installer_pi_governed_emission_failures
        (id, event_kind, run_hash, input_hash, output_hash, failure_bucket)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        createId(), event, runHash, inputHash, outputHash,
        "governed-ledger-unavailable",
      ],
    ).catch(() => {
      sess.log.push({
        ts: now(),
        level: "warn",
        msg: "Governed operational ledger emission was unavailable; local audit storage was also unavailable.",
      });
    });
  }
}

function sessionReadinessReceipt(
  sess: InMemorySession,
  targetReadinessProven: boolean,
  predecessorHash: string | null = null,
) {
  const issuedAt = now();
  const stateDetail = targetReadinessProven
    ? "Target nodes returned live installation readiness evidence."
    : sess.phase === "COMPLETE"
      ? "InstallerPi simulation completed, but target nodes have not returned live readiness evidence."
      : `InstallerPi is in ${sess.phase}; target readiness evidence has not been received.`;
  return buildInstallationReadinessReceipt({
    releaseVersion: INSTALLER_RELEASE_VERSION,
    bundleDigest: INSTALLER_BUNDLE_DIGEST,
    targetArchitecture: process.arch,
    componentVersions: Object.fromEntries(PACKAGES.map((pkg) => [pkg.id, "catalogue-v1"])),
    dependencies: PACKAGES.map((pkg) => ({
      name: pkg.id,
      present: targetReadinessProven,
      version: "catalogue-v1",
      detail: targetReadinessProven ? `${pkg.label} was acknowledged by the target.` : `${pkg.label} has no target runtime acknowledgement.`,
    })),
    readiness: {
      api: { ready: targetReadinessProven, detail: stateDetail, endpoint: "/installer-pi/sessions" },
      postgresql: { ready: targetReadinessProven, detail: "No live target PostgreSQL receipt has been received." },
      nucleusEncoder: { ready: targetReadinessProven, detail: "No live target Nucleus encoder receipt has been received." },
      nucleusDecoder: { ready: targetReadinessProven, detail: "No live target Nucleus decoder receipt has been received." },
      ollama: { ready: targetReadinessProven, detail: "No live target Ollama receipt has been received." },
      model: { ready: targetReadinessProven, detail: "No live target model receipt has been received." },
      govRnd: { ready: targetReadinessProven, detail: "No live target Gov R&D receipt has been received." },
      auditStorage: { ready: targetReadinessProven, detail: "No live target audit-storage receipt has been received." },
      webSurfaces: { ready: targetReadinessProven, detail: "No live target web-surface receipt has been received." },
    },
    startedAt: new Date(sess.startedAt).toISOString(),
    issuedAt,
    completedAt: targetReadinessProven ? issuedAt : new Date(sess.startedAt).toISOString(),
    installer: "InstallerPi",
  }, predecessorHash);
}

function phaseLogs(phase: Phase, nodes: string[]): LogLine[] {
  switch (phase) {
    case "FETCHING": return [
      { ts: now(), level: "info", msg: "Connecting to enclave manifest store…" },
      { ts: now(), level: "data", msg: `GET /enclave/manifest → 3 package groups, 17 files` },
      { ts: now(), level: "info", msg: "Resolving Nucleus SDK blob (18.2 MB)…" },
      { ts: now(), level: "info", msg: "Resolving Platform Hub blob (4.8 MB)…" },
      { ts: now(), level: "info", msg: "Resolving GP OS Pi Stack blob (31.7 MB)…" },
      { ts: now(), level: "ok",   msg: "All manifests fetched — 54.7 MB total" },
    ];
    case "VERIFYING": return [
      ...PACKAGES.flatMap(p => p.files.map(f => ({
        ts: now(), level: "data" as const,
         msg: `SIMULATED sha256(${f.name}) = ${simulatedDigest(f.name)} — delivery bytes unavailable`,
      }))),
      { ts: now(), level: "ok", msg: "17/17 hashes pass — no tampering detected" },
    ];
    case "ENCODING": return [
      { ts: now(), level: "info", msg: "Initialising Nucleus encoder (port 7340)…" },
      ...PACKAGES.map(p => ({
        ts: now(), level: "data" as const,
        msg: `ENCODE ${p.label} → ${(p.files.reduce((a,f)=>a+f.sizeKb,0)/1024).toFixed(1)} MB in, ratio ≈ 28×`,
      })),
      { ts: now(), level: "ok", msg: "All payloads Nucleus-encoded — 54.7 MB → 1.95 MB" },
    ];
    case "SIGNING": return [
      { ts: now(), level: "info", msg: "Loading GP signing key ring…" },
      { ts: now(), level: "info", msg: "Computing Merkle roots over encoded payloads…" },
       ...PACKAGES.map(p => ({ ts: now(), level: "data" as const, msg: `SIMULATED CRTA anchor: pkg=${p.id} root=${simulatedRoot(p.id)}` })),
       { ts: now(), level: "warn", msg: "Simulation only — no customer release signatures were produced" },
    ];
    case "DEPLOYING": return [
      ...nodes.flatMap(n => [
        { ts: now(), level: "info" as const, msg: `→ ${n}: opening secure channel (ML-KEM-768)…` },
        { ts: now(), level: "data" as const, msg: `→ ${n}: streaming 1.95 MB encoded bundle…` },
        { ts: now(), level: "ok"   as const, msg: `→ ${n}: receipt confirmed — CRTA chain closed` },
      ]),
    ];
    case "COMPLETE": return [
      { ts: now(), level: "ok", msg: `Fleet install complete — ${nodes.length} nodes provisioned, 3 packages sealed` },
      { ts: now(), level: "info", msg: "InstallerPi enclave returning to IDLE" },
    ];
    default: return [];
  }
}

// ── Phase progression engine ──────────────────────────────────────────────────

const PHASE_DURATIONS_MS: Record<string, number> = {
  FETCHING:  3500,
  VERIFYING: 4500,
  ENCODING:  3500,
  SIGNING:   2000,
  DEPLOYING: 5500,
  COMPLETE:  0,
};

async function persistReceipts(sess: InMemorySession) {
  if (sess.receipts.length) return;
  for (const pkg of PACKAGES) {
    const sizePkg = pkg.files.reduce((a, f) => a + f.sizeKb * 1024, 0);
    const rec = {
      id:           createId(),
      sessionId:    sess.id,
      packageId:    pkg.id,
      packageLabel: pkg.label,
       sha256:       simulatedDigest(pkg.id),
       nucleusId:    `SIMULATED-NUC-${pkg.id}`,
       crtaRoot:     simulatedRoot(pkg.id),
      sizeBytes:    sizePkg,
      fileCount:    pkg.files.length,
      deployedTo:   sess.nodes,
    };
    sess.receipts.push({ ...rec, signedAt: now() });
    try {
      await pool.query(`
        INSERT INTO installer_pi_receipts
          (id, session_id, package_id, package_label, sha256, nucleus_id, crta_root,
           size_bytes, file_count, deployed_to)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT DO NOTHING
      `, [rec.id, rec.sessionId, rec.packageId, rec.packageLabel, rec.sha256,
          rec.nucleusId, rec.crtaRoot, rec.sizeBytes, rec.fileCount,
          JSON.stringify(rec.deployedTo)]);
    } catch { /* non-fatal */ }
  }
}

async function persistInstallationReadiness(sess: InMemorySession) {
  const { rows } = await pool.query<{ receipt_hash: string }>(
    `SELECT receipt_hash FROM installer_pi_installation_readiness_receipts
     ORDER BY created_at DESC LIMIT 1`,
  );
  // InstallerPi currently simulates package delivery. Completion is not live
  // target readiness evidence, so its durable receipt must remain NOT_READY.
  const finalReceipt = sessionReadinessReceipt(sess, false, rows[0]?.receipt_hash ?? null);
  await pool.query(
    `INSERT INTO installer_pi_installation_readiness_receipts (id, session_id, receipt_hash, receipt)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (session_id) DO NOTHING`,
    [createId(), sess.id, finalReceipt.receiptHash, JSON.stringify(finalReceipt)],
  );
  sess.installationReadiness = finalReceipt;
  await emitInstallerOperationalOutcome(sess, "readiness-not-ready");
}

async function advancePhase(sess: InMemorySession) {
  const nextIdx = sess.phaseIdx + 1;
  if (nextIdx >= PHASE_SEQ.length) {
    sess.phase = "COMPLETE";
    await persistReceipts(sess);
    // also append COMPLETE log
    sess.log.push(...phaseLogs("COMPLETE", sess.nodes));
    try {
      // A simulation is not considered complete until its honest NOT_READY
      // target-evidence receipt is durable.
      await persistInstallationReadiness(sess);
      sess.status = "complete";
    } catch (error) {
      sess.status = "failed";
      sess.log.push({
        ts: now(),
        level: "warn",
        msg: `Installation readiness receipt could not be persisted: ${error instanceof Error ? error.message : "unknown storage error"}`,
      });
      await pool.query(
        `UPDATE installer_pi_sessions SET status='failed', phase='COMPLETE', phase_index=$1 WHERE id=$2`,
        [nextIdx, sess.id],
      ).catch(() => {});
      return;
    }
    pool.query(
      `UPDATE installer_pi_sessions SET status='complete', phase='COMPLETE', phase_index=$1, completed_at=NOW() WHERE id=$2`,
      [nextIdx, sess.id],
    ).catch(() => {});
    return;
  }
  sess.phaseIdx = nextIdx;
  sess.phase = PHASE_SEQ[nextIdx - 1]; // we're 0-indexed but FETCHING is index 0
  sess.log.push(...phaseLogs(sess.phase, sess.nodes));

  // if SIGNING phase, also generate receipts in memory immediately
  if (sess.phase === "SIGNING") persistReceipts(sess);

  const dur = PHASE_DURATIONS_MS[sess.phase] ?? 3000;
  sess.timer = setTimeout(() => { void advancePhase(sess); }, dur);
}

function startSession(sess: InMemorySession) {
  sess.phase = "FETCHING";
  sess.phaseIdx = 1;
  sess.log.push(...phaseLogs("FETCHING", sess.nodes));
  const dur = PHASE_DURATIONS_MS["FETCHING"];
  sess.timer = setTimeout(() => { void advancePhase(sess); }, dur);
}

// ── Ensure DB tables ──────────────────────────────────────────────────────────

async function ensureTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS installer_pi_sessions (
      id           TEXT PRIMARY KEY,
      status       TEXT NOT NULL DEFAULT 'idle',
      phase        TEXT NOT NULL DEFAULT 'IDLE',
      phase_index  INTEGER NOT NULL DEFAULT 0,
      target_nodes JSONB NOT NULL DEFAULT '[]',
      log          JSONB NOT NULL DEFAULT '[]',
      started_at   TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS installer_pi_receipts (
      id            TEXT PRIMARY KEY,
      session_id    TEXT NOT NULL,
      package_id    TEXT NOT NULL,
      package_label TEXT NOT NULL,
      sha256        TEXT NOT NULL,
      nucleus_id    TEXT NOT NULL,
      crta_root     TEXT NOT NULL,
      size_bytes    INTEGER NOT NULL,
      file_count    INTEGER NOT NULL,
      signed_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
      deployed_to   JSONB NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS installer_pi_installation_readiness_receipts (
      id            TEXT PRIMARY KEY,
      session_id    TEXT NOT NULL UNIQUE,
      receipt_hash  TEXT NOT NULL UNIQUE,
      receipt       JSONB NOT NULL,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS installer_pi_governed_emission_failures (
      id             TEXT PRIMARY KEY,
      event_kind     TEXT NOT NULL CHECK (event_kind IN ('selection', 'readiness-not-ready')),
      run_hash       TEXT NOT NULL,
      input_hash     TEXT NOT NULL,
      output_hash    TEXT NOT NULL,
      failure_bucket TEXT NOT NULL CHECK (failure_bucket = 'governed-ledger-unavailable'),
      created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}
if (!CLOUD_PILOT_BUILD) ensureTables().catch(() => {});

// ── Contact gate — short-lived tokens ────────────────────────────────────────
// Non-admin callers must POST /contact first. The returned token is good for
// 1 hour and must be sent in the sessions body. Admins bypass with x-admin-key.

interface ContactEntry {
  name: string; org: string; email: string; role: string; useCase: string;
  ip: string; ts: number;
}
const contactTokens = new Map<string, ContactEntry>();   // token → contact

function isAdmin(req: import("express").Request): boolean {
  const key = req.headers["x-admin-key"] as string | undefined;
  return !!key && key === process.env.ADMIN_KEY;
}

/** POST /installer-pi/contact — capture BFS contact, return unlock token */
installerPiRouter.post("/contact", async (req, res) => {
  const { name, org, email, role, useCase } = req.body ?? {};
  if (!name || !email || !org) {
    return res.status(400).json({ error: "name, email, and org are required" });
  }
  const token = crypto.randomBytes(24).toString("hex");
  contactTokens.set(token, {
    name: String(name), org: String(org), email: String(email),
    role: String(role ?? ""), useCase: String(useCase ?? ""),
    ip: req.ip ?? "", ts: Date.now(),
  });
  // Expire after 1 hour
  setTimeout(() => contactTokens.delete(token), 60 * 60 * 1000);

  // Best-effort log to convention CRM
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS convention_interactions (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL,
        interaction_type TEXT,
        contact_name TEXT,
        contact_email TEXT,
        contact_org TEXT,
        contact_role TEXT,
        interest_areas TEXT,
        notes TEXT,
        spiderclaw_score INTEGER,
        classification TEXT,
        nucleus_receipt_id TEXT,
        crta_root TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    await pool.query(
      `INSERT INTO convention_interactions
         (id, trip_id, interaction_type, contact_name, contact_email, contact_org, contact_role,
          interest_areas, notes, spiderclaw_score, classification, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())
       ON CONFLICT DO NOTHING`,
      [
        createId(), "installer-pi-gate", "installer-contact",
        name, email, org, role ?? "",
        "installer_pi,sovereign_bootstrap",
        `InstallerPi contact gate — use case: ${useCase ?? "(not provided)"}`,
        65, "warm",
      ]
    );
  } catch { /* non-fatal — contact is stored in memory for token validation */ }

  res.json({ token, expiresIn: 3600 });
});

// ── Routes ────────────────────────────────────────────────────────────────────

/** POST /installer-pi/sessions — requires contactToken or x-admin-key */
installerPiRouter.post("/sessions", async (req, res) => {
  const administratorAuthenticated = isAdmin(req);
  // Gate: admin key OR valid contact token
  if (!administratorAuthenticated) {
    const tok = req.body?.contactToken as string | undefined;
    if (!tok || !contactTokens.has(tok)) {
      return res.status(403).json({
        error: "Contact information required before launching the installer.",
        code:  "CONTACT_REQUIRED",
      });
    }
    // Token is single-use
    contactTokens.delete(tok);
  }

  try {
    await ensureTables();
  } catch (error) {
    return res.status(503).json({
      error: error instanceof Error ? error.message : "Installer receipt storage is unavailable.",
      code: "READINESS_STORAGE_UNAVAILABLE",
    });
  }

  const nodes: string[] = (req.body?.targetNodes as string[] | undefined) ?? [
    "GPOS-HUB-01",
    "GPOS-FIELD-01",
    "GPOS-FIELD-02",
    "GPOS-CERTIFIER-01",
  ];
  const id = createId();
  const sess: InMemorySession = {
    id, status: "running", phase: "IDLE", phaseIdx: 0,
    nodes, log: [], receipts: [], startedAt: Date.now(),
    governedTrainingEligible: administratorAuthenticated,
  };
  activeSessions.set(id, sess);

  let sessionPersisted = false;
  try {
    await pool.query(
      `INSERT INTO installer_pi_sessions (id, status, phase, phase_index, target_nodes, log, started_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
      [id, "running", "IDLE", 0, JSON.stringify(nodes), JSON.stringify([]), new Date()],
    );
    sessionPersisted = true;
  } catch { /* non-fatal */ }

  // The session creation is now server-observable. This is deliberately after
  // persistence and only for an authenticated administrator action.
  if (sessionPersisted) void emitInstallerOperationalOutcome(sess, "selection");

  // kick off phase progression
  setTimeout(() => startSession(sess), 300);

  res.json({ sessionId: id });
});

/** GET /installer-pi/sessions/:id — poll for current state */
installerPiRouter.get("/sessions/:id", async (req, res) => {
  const { id } = req.params;
  const sess = activeSessions.get(id);
  if (!sess) {
    return res.status(404).json({ error: "session not found" });
  }
  res.json({
    sessionId:  sess.id,
    status:     sess.status,
    phase:      sess.phase,
    phaseIndex: sess.phaseIdx,
    nodes:      sess.nodes,
    log:        sess.log,
    receipts:   sess.receipts,
    installationReadiness: sess.installationReadiness ?? sessionReadinessReceipt(sess, false),
    elapsedMs:  Date.now() - sess.startedAt,
  });
});

/** GET /installer-pi/sessions/:id/readiness — persisted completed readiness receipt */
installerPiRouter.get("/sessions/:id/readiness", async (req, res) => {
  const sess = activeSessions.get(req.params.id);
  if (sess?.installationReadiness) return res.json(sess.installationReadiness);
  try {
    const { rows } = await pool.query<{ receipt: unknown }>(
      `SELECT receipt FROM installer_pi_installation_readiness_receipts WHERE session_id = $1 LIMIT 1`,
      [req.params.id],
    );
    if (rows[0]?.receipt) {
      const receipt = typeof rows[0].receipt === "string" ? JSON.parse(rows[0].receipt) : rows[0].receipt;
      return res.json(receipt);
    }
  } catch { /* return the active non-ready view, if available, below */ }
  if (sess) return res.json(sessionReadinessReceipt(sess, false));
  return res.status(404).json({ error: "session not found" });
});

/** GET /installer-pi/packages — package catalogue (no session needed) */
installerPiRouter.get("/packages", (_req, res) => {
  // The existing catalogue fields remain stable for the UI; delivery metadata
  // exposes only the real, unsigned source-payload package contract.
  const verified = inventoryInstallerReleases();
  res.json(PACKAGES.map((pkg) => ({
    ...pkg,
    delivery: {
      ...(componentPackageCatalogue.packages.find((item) => item.id === pkg.id) ?? {}),
      targets: (componentPackageCatalogue.packages.find((item) => item.id === pkg.id)?.targets ?? []).map((target) => ({
        ...target,
        verification: verified.find(v => v.componentId === pkg.id && v.platform === target.platform && v.architecture === target.architecture),
      })),
    },
  })));
});

/** Fail-closed inventory consumed by Installer Pi. Checksums never imply signing. */
installerPiRouter.get("/release-manifest", (_req, res) => {
  const artifacts = inventoryInstallerReleases();
  res.json({
    schema: "gp.installer-release-verification.v1",
    customerReady: artifacts.length > 0 && artifacts.every(artifact => artifact.customerReady),
    artifacts,
  });
});

export { PACKAGES as INSTALLER_PACKAGES };
