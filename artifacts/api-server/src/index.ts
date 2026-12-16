import http from "node:http";
import { mayReconcileStripeWebhookOnBoot } from "./lib/stripeWebhookBootPolicy.js";
import { applicationLifecycle, exposeApiShutdown, backgroundInterval, backgroundNow, backgroundTimeout } from "./lib/applicationLifecycle.js";
import { transientDatabaseRejection } from "./lib/transientDatabaseRejection.js";
import { CLOUD_PILOT_BUILD, runAutomaticBootWork } from "./lib/cloudPilotBootPolicy.js";

// ──────────────────────────────────────────────────────────────────────────────
// BIND THE PORT FIRST, BEFORE EVALUATING THE HEAVY MODULE GRAPH.
//
// In ESM, every static `import` at the top of a file is fully evaluated before
// any statement in that file runs. Previously this file statically imported
// `./app` (which pulls in the entire route graph: object storage, AI clients,
// email, voice/Twilio, document SDKs, the DB layer, schedulers, …). That whole
// graph evaluated *before* `app.listen()` was ever reached. If any single module
// in that graph crashed or hung during evaluation in production — a prod-only
// resolution failure, a slow SDK/native init, an unexpected throw — the process
// died (or stalled) before opening the port, with no logs. The deploy then failed
// the startup probe with the silent, maddening "required port was never opened"
// (seccomp + /proc/net/tcp both detecting 0 listeners).
//
// The fix: the ONLY eager import here is `node:http`. We bind a minimal bootstrap
// HTTP server on PORT immediately (answering the health probe with 200), THEN
// dynamically import the real application graph and hand request handling over to
// Express. Because nothing heavy is imported eagerly, nothing in the boot path can
// stop the port from opening — and any real boot error is logged loudly instead of
// killing the process before it can speak. The deploy health check probes
// /api/healthz (see artifact.toml health.startup.path); the bootstrap answers it.
// ──────────────────────────────────────────────────────────────────────────────

const rawPort = process.env["PORT"];
if (!rawPort) {
  console.error("PORT environment variable is required but was not provided.");
  process.exit(1);
}
const port = Number(rawPort);
if (Number.isNaN(port) || port <= 0) {
  console.error(`Invalid PORT value: "${rawPort}"`);
  process.exit(1);
}

// A number of route modules create their tables at module evaluation time.
// During an Autoscale cold start, a brief database connection failure can reject
// one of those background promises after Express has already become ready.
// Node 24 treats an unhandled rejection as fatal by default, which previously
// killed the entire API (including unrelated public/static-backed experiences).
// Keep only recognized transient database connectivity failures non-fatal.
// Unknown rejections still terminate the process on the next turn so genuine
// programming errors cannot be silently hidden.
process.on("unhandledRejection", (reason) => {
  const classification = transientDatabaseRejection(reason);
  if (classification.transient) {
    console.error(
      `[boot] transient database bootstrap rejection kept non-fatal (${classification.detail}); ` +
        "affected database routes remain unavailable until their initializer retries or the process restarts.",
    );
    return;
  }
  console.error("[boot] FATAL unhandled rejection:", reason);
  setImmediate(() => {
    throw reason instanceof Error ? reason : new Error(String(reason));
  });
});

// Health/probe paths answered by the bootstrap server during the brief window
// between binding the port and the Express app finishing loading. These mirror
// the fast-path health routes served by app.ts so the deploy startup probe
// (artifact.toml health.startup.path = /api/healthz) always gets a 200.
//
// CRITICAL: the autoscale promote gate does NOT only probe health.startup.path —
// it healthchecks every declared service path in artifact.toml
// ([[services]] paths = ["/api", "/api/voice/stream"]) and requires each to
// answer 2xx before the deploy is promoted. Those two paths are otherwise
// un-probeable over HTTP: `/api` is the router mount root (clerkMiddleware can
// 500 it, or the router 404s the bare path) and `/api/voice/stream` is a
// WebSocket-upgrade endpoint (the real route is /api/voice/stream/:callId via
// the `upgrade` event), so a plain GET can never be 2xx. Left alone the promote
// can never succeed. We therefore answer the exact service paths (and their
// /api-server-prefixed proxy variants) with 200 here during the load window,
// and app.ts serves the same exact paths after handoff — so both declared
// service paths are always healthy whether the app is mid-load or fully up.
// Honesty is preserved: a load FAILURE still flips bootState to "failed" below,
// which makes these paths 503 and fails the deploy loudly.
const HEALTH_PATHS = new Set([
  "/healthz",
  "/health",
  "/api/healthz",
  "/api/health",
  "/api-server/api/healthz",
  "/api-server/api/health",
  // Declared autoscale service paths (artifact.toml [[services]] paths) — must
  // answer 2xx for the promote healthcheck to pass.
  "/api",
  "/api/voice/stream",
  "/api-server/api",
  "/api-server/api/voice/stream",
]);

type ReqHandler = (req: http.IncomingMessage, res: http.ServerResponse) => void;

// Boot lifecycle. While "starting", the bootstrap server answers health probes
// with 200 (so the deploy can detect the open port during the brief load window).
// If the application graph fails to load, we flip to "failed" so health reports
// 503 instead of a permanent false-green — an unloadable app must fail the deploy
// loudly (with the logged FATAL error) rather than masquerade as healthy. Once
// the app is fully ready, request handling is handed to Express, which serves its
// own /api/healthz fast-path, so the bootstrap handler only ever sees
// starting/failed.
let bootState: "starting" | "ready" | "failed" = "starting";
type BootStage =
  | "bootstrap"
  | "hardware-binding-import"
  | "hardware-binding-check"
  | "application-import"
  | "runtime-relay-setup"
  | "media-stream-setup"
  | "meeting-signal-setup"
  | "agent-registry-setup"
  | "ready";
let bootStage: BootStage = "bootstrap";
let bootFailure: { name: string; code: string } | undefined;

function bootHealthBody() {
  return JSON.stringify({
    status: bootState === "failed" ? "error" : "ok",
    phase: bootState,
    stage: bootStage,
    ...(bootFailure ? { failure: bootFailure } : {}),
  });
}

function classifyBootFailure(err: unknown): { name: string; code: string } {
  if (!(err instanceof Error)) return { name: "UnknownError", code: "UNKNOWN" };
  const code =
    "code" in err && typeof err.code === "string" && err.code
      ? err.code
      : "UNCLASSIFIED";
  return { name: err.name || "Error", code };
}

// Mutable handler: starts as a minimal health responder, swapped to the real
// Express app once it finishes loading. Until then non-health requests get a
// 503 + Retry-After so callers know the service is still warming up.
let handler: ReqHandler = (req, res) => {
  const path = (req.url || "").split("?")[0];
  if (HEALTH_PATHS.has(path)) {
    if (bootState === "failed") {
      res.statusCode = 503;
      res.setHeader("content-type", "application/json");
      res.setHeader("retry-after", "5");
      res.end(bootHealthBody());
      return;
    }
    res.statusCode = 200;
    res.setHeader("content-type", "application/json");
    res.end(bootHealthBody());
    return;
  }
  res.statusCode = 503;
  res.setHeader("content-type", "application/json");
  res.setHeader("retry-after", "2");
  res.end('{"status":"starting"}');
};

const server = http.createServer((req, res) => handler(req, res));
let loadingTask: Promise<unknown> | undefined;
let httpDrain: Promise<void> | undefined;
const upgradeClosers: Array<() => Promise<void>> = [];
exposeApiShutdown();
applicationLifecycle.quiesce(() => {
  if (loadDeadline) clearTimeout(loadDeadline);
  handler = (_req, res) => { res.writeHead(503, { Connection: "close" }); res.end('{"status":"draining"}'); };
  httpDrain = new Promise<void>((resolve, reject) => {
    server.close(error => error && (!("code" in error) || error.code !== "ERR_SERVER_NOT_RUNNING") ? reject(error) : resolve());
    server.closeIdleConnections();
  });
});
applicationLifecycle.drain(async () => {
  // Imports already admitted at boot may attach resources. Join boot before
  // closing them; a wedged import is incomplete, not permission to force exit.
  await loadingTask;
  await Promise.all([
    httpDrain,
    ...upgradeClosers.map(close => close()),
  ]);
});
applicationLifecycle.finalize(async () => {
  const { pool } = await import("@workspace/db");
  await pool.end();
});

server.on("error", (err) => {
  console.error("[boot] HTTP server error:", err);
  process.exit(1);
});

// Bind explicitly to 0.0.0.0 (IPv4 unspecified). With no host, Node binds to the
// IPv6 unspecified address (::) when IPv6 is available; that socket only appears in
// /proc/net/tcp6. The autoscale promote gate detects the open port via the IPv4
// /proc/net/tcp (seccomp + /proc/net/tcp), so an IPv6-only bind is invisible to it
// and the deploy fails with "required port was never opened" (detected=0) even though
// the process is genuinely listening. Binding 0.0.0.0 puts the listener in
// /proc/net/tcp where the detector looks — the canonical Cloud Run / autoscale bind.
// Maximum time the app graph is allowed to load before we declare the boot a
// failure. A thrown error in loadApp() already flips bootState to "failed", but
// a *hang* (an import that never resolves or rejects — e.g. a wedged top-level
// network dependency) would otherwise leave bootState pinned at "starting" with
// the health/service paths reporting 200 forever, false-greening the deploy.
// The deadline closes that gap: if the app is not "ready" by then, we flip to
// "failed" so the declared service paths return 503 and the promote fails
// loudly. Sized well above an observed cold-start load (~6s) with generous
// headroom for a cold container, yet under typical autoscale promote windows.
const APP_LOAD_DEADLINE_MS = 120_000;
let loadDeadline: ReturnType<typeof setTimeout> | undefined;
// Give the deployment probe a real opportunity to reach the bound bootstrap
// listener before importing the large Express route graph. Dynamic import keeps
// the port declaration early, but evaluating a multi-megabyte ESM graph can
// still occupy the event loop long enough for a just-opened listener to appear
// unresponsive. This small grace window is intentional: it lets the health
// probe receive an honest `{ phase: "starting" }` response, then begins the
// actual application load.
const BOOTSTRAP_PROBE_GRACE_MS = 1_000;

server.listen(port, "0.0.0.0", () => {
  if (applicationLifecycle.draining) return;
  console.log(`Server listening on 0.0.0.0:${port} (bootstrap; loading app…)`);
  // Build marker — lets deploy runtime logs confirm WHICH image is live. If this
  // line is absent from a promote window's logs, the deploy is running stale code
  // (a pre-fix snapshot) rather than the latest build. healthPaths should be 10.
  console.log(
    `[boot] build=production-self-contained-runtime-v7 healthPaths=${HEALTH_PATHS.size}`,
  );
  loadDeadline = setTimeout(() => {
    if (bootState === "starting") {
      bootState = "failed";
      bootFailure = { name: "BootTimeoutError", code: "APP_LOAD_TIMEOUT" };
      console.error(
        `[boot] FATAL: application graph did not finish loading within ${APP_LOAD_DEADLINE_MS}ms ` +
          `(port stays open, health now reports 503). The deploy will fail loudly instead of ` +
          `false-greening a wedged boot.`,
      );
    }
  }, APP_LOAD_DEADLINE_MS);
  loadDeadline.unref?.();
  backgroundTimeout(() => {
    loadingTask = applicationLifecycle.run(loadApp);
    return loadingTask;
  }, BOOTSTRAP_PROBE_GRACE_MS);
});

// Dynamically import the real application graph AFTER the port is open. The port
// stays bound regardless of outcome, so any failure here is observable over HTTP
// and logged — never a silent port-never-opened. On success, health flips to
// "ready"; on failure, to "failed" (health 503) so a broken app fails the deploy
// loudly instead of false-greening.
async function loadApp() {
  try {
    // ── Hardware-binding check (Option A IP protection) ──────────────────
    // Runs synchronously before any app code loads. On a Pi with HW_BIND_TOKEN
    // set, a serial mismatch (cloned SD card) exits the process immediately.
    // On dev / Mac / Replit the token is never set so this is a no-op.
    bootStage = "hardware-binding-import";
    const { checkHardwareBinding } = await import("./lib/hwBind.js");
    bootStage = "hardware-binding-check";
    checkHardwareBinding();

    bootStage = "application-import";
    const { default: app } = await import("./app.js");
    if (applicationLifecycle.draining) return;

    bootStage = "runtime-relay-setup";
    if (!CLOUD_PILOT_BUILD && process.env.SOVEREIGN_RUNTIME_LANE !== "1") {
      const [{ default: fs }, { default: path }, { default: net }] = await Promise.all([
        import("node:fs"), import("node:path"), import("node:net"),
      ]);
      const activeFile = process.env.SOVEREIGN_RUNTIME_ACTIVE_FILE
        ?? path.resolve(process.env.SOVEREIGN_RUNTIME_STATE_DIR ?? ".guardian-posse/runtime-supervisor", "active.json");
      server.prependListener("upgrade", (req, socket, head) => {
        let targetPort: number | undefined;
        try { targetPort = JSON.parse(fs.readFileSync(activeFile, "utf8"))?.ports?.api; } catch { return; }
        if (!Number.isInteger(targetPort) || targetPort === port) return;
        const relayPort = targetPort as number;
        (socket as typeof socket & { __sovereignRelayed?: boolean }).__sovereignRelayed = true;
        const upstream = net.connect(relayPort, "127.0.0.1", () => {
          const headers = req.rawHeaders.reduce<string[]>((lines, value, index, all) => {
            if (index % 2 === 0) lines.push(`${value}: ${all[index + 1] ?? ""}`);
            return lines;
          }, []);
          upstream.write(`${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${headers.join("\r\n")}\r\n\r\n`);
          if (head.length) upstream.write(head);
          socket.pipe(upstream).pipe(socket);
        });
        upstream.on("error", () => socket.destroy());
      });
    }

    // Twilio Media Streams WebSocket — attaches to the same http.Server via the
    // `upgrade` event so it bypasses the Express middleware chain entirely
    // (helmet/CORS/rate-limit never see WS upgrades). Independent of the request
    // handler, so order relative to the swap below does not matter.
    bootStage = "media-stream-setup";
    const { attachMediaStreamServer } = await import("./voice/mediaStream.js");
    const media = attachMediaStreamServer(server);
    upgradeClosers.push(() => new Promise<void>((resolve, reject) => {
      for (const socket of media.clients) socket.close(1001, "Application shutting down");
      media.close(error => error ? reject(error) : resolve());
    }));

    bootStage = "meeting-signal-setup";
    const { attachMeetingSignalServer } = await import("./meet/meetingSignal.js");
    const meetings = attachMeetingSignalServer(server);
    upgradeClosers.push(() => new Promise<void>((resolve, reject) => {
      for (const socket of meetings.clients) socket.close(1001, "Application shutting down");
      meetings.close(error => error ? reject(error) : resolve());
    }));

    // Register the default agent roster so /api/agents/health is populated before
    // any background worker emits its first heartbeat. Synchronous and DB-free.
    bootStage = "agent-registry-setup";
    const { registerDefaultAgents } = await import("./lib/agentRegistry.js");
    registerDefaultAgents();

    // Hand off all request handling to the real Express app — LAST, only once
    // everything that must exist before serving is ready. If any step above threw,
    // we never swap and bootState flips to "failed" below.
    if (applicationLifecycle.draining) return;
    handler = app as unknown as ReqHandler;
    bootState = "ready";
    bootStage = "ready";
    if (loadDeadline) clearTimeout(loadDeadline);
    console.log("App fully loaded; serving real routes.");

    // Recover interrupted compression jobs and enforce retention even when
    // no browser returns after a restart. Keep this outside the boot deadline.
    backgroundNow(() => Promise.all([import("./lib/cloudPilotBootPolicy.js"), import("./lib/offlineIdentityMode.js")])
      .then(async ([pilot, identity]) => {
        if (!pilot.CLOUD_PILOT_BUILD && (identity.isOfflineIdentityMode() || process.env.PRIVATE_OBJECT_DIR)) {
          const { startCompressionWorker } = await import("./services/compression/jobs.js");
          startCompressionWorker();
        }
      }).catch(() => console.error("[nucleus-compression] worker unavailable")));

    // Heavy, DB-dependent initialization runs non-fatally in the background.
    runAutomaticBootWork(() => { backgroundNow(runStartupTasks); }, () => {
    // Explicitly opt-in only. The worker itself refuses non-Apple-Silicon hosts
    // and an absent/invalid MLX capability probe, so this cannot simulate MLX on
    // the API deployment host.
      backgroundNow(() => import("./services/governedTrainingWorker.js")
        .then(({ startGovernedTrainingWorker }) => startGovernedTrainingWorker())
        .catch(err => console.error("[governed-training] worker unavailable:", err)));
    }, process.env.GOVERNED_TRAINING_WORKER === "1");
  } catch (err) {
    // Keep the port open (so the failure is observable over HTTP) but report the
    // service as unhealthy so the deploy fails loudly with this logged error
    // instead of false-greening a broken app.
    bootState = "failed";
    bootFailure = classifyBootFailure(err);
    if (loadDeadline) clearTimeout(loadDeadline);
    console.error(
      "[boot] FATAL: failed to load application graph (port stays open, health now reports 503):",
      err,
    );
  }
}

async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.warn('DATABASE_URL not set — skipping Stripe init');
    return;
  }
  try {
    const { runMigrations } = await import('stripe-replit-sync');
    const { getStripeSync } = await import('./stripeClient.js');
    const { db } = await import('@workspace/db');
    const { sql } = await import('drizzle-orm');

    console.log('Initializing Stripe schema...');
    await runMigrations({ databaseUrl });
    console.log('Stripe schema ready');

    // Defensive: stripe-replit-sync can report migrations succeeded while
    // leaving the schema half-built (e.g. _migrations table populated but
    // accounts table missing). Verify the table actually exists before we
    // try to use it, otherwise syncBackfill() crashes loudly on every boot.
    const checkResult = await db.execute(
      sql`SELECT to_regclass('stripe.accounts') IS NOT NULL AS exists`
    );
    const exists = Boolean((checkResult.rows[0] as { exists?: boolean } | undefined)?.exists);
    if (!exists) {
      console.error(
        '[Stripe] Schema appears half-built (stripe.accounts missing after migrations). ' +
        'Skipping webhook setup and syncBackfill. ' +
        'To repair: POST /api/stripe/admin/reset-schema (auth required) — drops and rebuilds the stripe schema.'
      );
      return;
    }

    const stripeSync = await getStripeSync();

    const domains = process.env.REPLIT_DOMAINS?.split(',')[0];
    if (domains && mayReconcileStripeWebhookOnBoot(process.env.NODE_ENV)) {
      const webhookUrl = `https://${domains}/api-server/api/stripe/webhook`;
      await stripeSync.findOrCreateManagedWebhook(webhookUrl);
      console.log('Webhook configured:', webhookUrl);
    } else if (domains) {
      console.warn('[Stripe] Preview startup preserves existing managed webhooks; automatic endpoint reconciliation was not authorized. Checkout and webhook handlers remain configured.');
    }

    backgroundNow(() => stripeSync.syncBackfill().then(() => console.log('Stripe data synced')).catch(err => console.error('Stripe sync error:', err)));
  } catch (error) {
    console.error('Stripe init error (non-fatal):', error);
  }
}

async function waitForStartupDatabase(): Promise<boolean> {
  if (!process.env.DATABASE_URL) {
    console.warn("[startup] DATABASE_URL is not set; skipping DB-dependent initialization");
    return false;
  }
  const { pool } = await import("@workspace/db");
  const maxAttempts = 8;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      await pool.query("SELECT 1");
      if (attempt > 1) console.log(`[startup] database became ready on attempt ${attempt}`);
      return true;
    } catch (error) {
      if (attempt === maxAttempts) {
        console.error(
          `[startup] database unavailable after ${maxAttempts} attempts; ` +
          "skipping DB-dependent initialization until the next process start:",
          error,
        );
        return false;
      }
      const delayMs = Math.min(attempt * 1_000, 5_000);
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }
  return false;
}

// DB-dependent migrations/seeds + background schedulers. These run AFTER the HTTP
// port is already open (see loadApp) so a slow or failing step can never stop the
// server from binding the port — which is exactly what the deploy health check
// probes. Each step is individually non-fatal: a failure (including a failed
// dynamic import of the step's own module) is logged and the server stays up.
async function runStartupTasks() {
  const step = async (name: string, fn: () => Promise<unknown> | unknown) => {
    if (applicationLifecycle.draining) return;
    try {
      await fn();
    } catch (err) {
      console.error(`[startup] ${name} failed (non-fatal):`, err);
    }
  };

  // Start independently of the shared startup DB gate. A cold/unavailable DB
  // only makes this scheduler's first tick fail; its timer retries on cadence.
  await step("piTelemetryIncidentScheduler", async () => {
    const { startPiTelemetryIncidentScheduler } = await import("./services/piTelemetryIncidents.js");
    startPiTelemetryIncidentScheduler();
  });

  if (!await waitForStartupDatabase()) return;

  await step("piTelemetrySchema", async () => {
    const { ensurePiTelemetrySchema } = await import("./lib/piTelemetrySchema.js");
    await ensurePiTelemetrySchema();
  });

  // Schema/index bootstrap must precede every route-owned hydration or audit
  // initializer. Route imports are intentionally DB-free.
  await step("createIndexes", async () => {
    const { createIndexes } = await import("./lib/createIndexes.js");
    await createIndexes();
  });
  await step("initializeCalcGuardAuditTable", async () => {
    const { ensureAuditEvidenceSchema } = await import("./services/auditEvidenceSchema.js");
    await ensureAuditEvidenceSchema();
    const { ensureAuditClockTable } = await import("./services/auditClockEvidence.js");
    await ensureAuditClockTable();
    const { ensureSpiderclawCommandSchema } = await import("./services/spiderclawCommandSchema.js");
    await ensureSpiderclawCommandSchema();
    const { initializeCalcGuardAuditTable } = await import("./services/calcPromptGuard.js");
    await initializeCalcGuardAuditTable();
  });
  await step("publicTelemetryStore", async () => {
    const { pool } = await import("@workspace/db");
    const { initializePublicTelemetryStore } = await import("./services/landingTelemetryStore.js");
    await initializePublicTelemetryStore(pool);
    const { initializeRtosTimingSchema } = await import("./services/rtosTimingAdmission.js");
    await initializeRtosTimingSchema(pool);
  });
  await step("hydrateKnowledgeBank", async () => {
    const { hydrateKnowledgeBank } = await import("./routes/documents.js");
    await hydrateKnowledgeBank();
  });
  await step("initStripe", initStripe);
  // FAM-KEV: fire-and-forget CISA KEV ingest so dashboard badges are live on boot
  step("kevIngest", async () => {
    const { ingestCisaKev } = await import("./services/kevService.js");
    const r = await ingestCisaKev();
    console.log(`[KEV] ingest done: ${r.inserted} new, ${r.skipped} skipped`);
  });
  await step("seedCalcWorkflows", async () => {
    const { seedCalcWorkflows } = await import("./lib/seedCalcWorkflows.js");
    await seedCalcWorkflows();
  });
  await step("seedCalcPhaseTags", async () => {
    const { seedCalcPhaseTags } = await import("./lib/seedCalcPhaseTags.js");
    await seedCalcPhaseTags();
  });
  await step("seedRecruiterData", async () => {
    const { seedRecruiterData } = await import("./lib/seedRecruiterData.js");
    await seedRecruiterData();
  });
  await step("seedSmithEastRateCard", async () => {
    const { seedSmithEastRateCard } = await import("./lib/seedSmithEastRateCard.js");
    await seedSmithEastRateCard();
  });
  // Ensure deployment_context column exists on ai_risk_register for older
  // deployments that pre-date the column addition. The seed-gp INSERT writes
  // to this column; without the migration it would crash with a cryptic
  // Postgres "column does not exist" error rather than failing gracefully.
  await step("migrateAiRiskDeploymentContext", async () => {
    const { pool } = await import("@workspace/db");
    await pool.query(`
      ALTER TABLE ai_risk_register
      ADD COLUMN IF NOT EXISTS deployment_context TEXT
    `);
    console.log("[DB] ai_risk_register.deployment_context column ready");
  });
  // Ensure lsoa_early_access table exists for FAM-LSOA early access signups.
  await step("migrateLsoaEarlyAccess", async () => {
    const { pool } = await import("@workspace/db");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lsoa_early_access (
        id          SERIAL PRIMARY KEY,
        name        TEXT        NOT NULL,
        email       TEXT        NOT NULL UNIQUE,
        os          TEXT        NOT NULL DEFAULT 'unknown',
        uses_ollama BOOLEAN     NOT NULL DEFAULT FALSE,
        notes       TEXT,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    console.log("[DB] lsoa_early_access table ready");
  });

  // FAM-LCH — Local Channel Hub DB schema (GP-#2290–#2299)
  await step("migrateLchSchema", async () => {
    const { pool } = await import("@workspace/db");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lch_messages (
        id               SERIAL PRIMARY KEY,
        channel          TEXT        NOT NULL DEFAULT 'ops',
        sender_process   TEXT        NOT NULL DEFAULT 'anonymous',
        message          TEXT        NOT NULL,
        priority         TEXT        NOT NULL DEFAULT 'normal',
        crta_tag         TEXT        NOT NULL,
        subscriber_count INTEGER     NOT NULL DEFAULT 0,
        sent_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS lch_subscribers (
        id             SERIAL PRIMARY KEY,
        process_name   TEXT        NOT NULL UNIQUE,
        callback_url   TEXT,
        channels       JSONB       NOT NULL DEFAULT '["all"]',
        registered_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS lch_messages_channel_idx ON lch_messages(channel);
      CREATE INDEX IF NOT EXISTS lch_messages_sent_idx    ON lch_messages(sent_at DESC)
    `);
    console.log("[DB] LCH schema ready");
  });

  // FAM-SXC — Sovereign Exchange Channel DB schema (GP-#2280–#2289)
  await step("migrateSxcSchema", async () => {
    const { pool } = await import("@workspace/db");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS sxc_channels (
        id           SERIAL PRIMARY KEY,
        name         TEXT        NOT NULL,
        participants JSONB       NOT NULL DEFAULT '[]',
        channel_type TEXT        NOT NULL DEFAULT 'direct',
        created_by   TEXT        NOT NULL,
        crta_tag     TEXT        NOT NULL,
        created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS sxc_messages (
        id              SERIAL PRIMARY KEY,
        channel_id      INTEGER     NOT NULL REFERENCES sxc_channels(id) ON DELETE CASCADE,
        sender_email    TEXT        NOT NULL,
        plaintext       TEXT        NOT NULL,
        ciphertext      TEXT        NOT NULL,
        prev_crta_tag   TEXT        NOT NULL,
        crta_tag        TEXT        NOT NULL,
        delivery_status TEXT        NOT NULL DEFAULT 'delivered',
        delivery_route  TEXT        NOT NULL DEFAULT 'direct',
        sent_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        delivered_at    TIMESTAMPTZ,
        read_at         TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS sxc_messages_channel_idx ON sxc_messages(channel_id);
      CREATE INDEX IF NOT EXISTS sxc_channels_created_idx ON sxc_channels(created_at DESC)
    `);
    console.log("[DB] SXC schema ready");
  });

  // FAM-LAG — Local Action Guard DB schema (GP-#2270–#2279)
  await step("migrateLagSchema", async () => {
    const { pool } = await import("@workspace/db");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lag_actions (
        id               SERIAL PRIMARY KEY,
        intent           TEXT        NOT NULL,
        structured_plan  JSONB       NOT NULL DEFAULT '[]',
        risk_score       INTEGER     NOT NULL DEFAULT 20,
        risk_label       TEXT        NOT NULL DEFAULT 'LOW',
        category         TEXT        NOT NULL DEFAULT 'GENERAL',
        status           TEXT        NOT NULL DEFAULT 'pending',
        policy_triggered TEXT,
        deny_reason      TEXT,
        source           TEXT        NOT NULL DEFAULT 'guardian-qs',
        operator_email   TEXT,
        decided_by       TEXT,
        crta_tag         TEXT,
        proposed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        decided_at       TIMESTAMPTZ,
        executed_at      TIMESTAMPTZ
      );
      CREATE TABLE IF NOT EXISTS lag_policies (
        id          SERIAL PRIMARY KEY,
        label       TEXT    NOT NULL,
        pattern     TEXT    NOT NULL,
        action      TEXT    NOT NULL CHECK (action IN ('allow','block')),
        priority    INTEGER NOT NULL DEFAULT 50,
        is_active   BOOLEAN NOT NULL DEFAULT TRUE,
        created_by  TEXT,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    // Seed two starter policies so the UI isn't empty on first load
    await pool.query(`
      INSERT INTO lag_policies (label, pattern, action, priority, created_by)
      VALUES
        ('Block permanent deletion', 'delete|\\brm\\b|wipe|purge|destroy', 'block', 90, 'system'),
        ('Allow LAN scans', 'scan|discover|arp|ping|lan', 'allow', 80, 'system')
      ON CONFLICT DO NOTHING
    `);
    console.log("[DB] LAG schema ready");
  });

  // SGGA — Restore LCH chain head from DB after schema is ready
  await step("initLchChainHead", async () => {
    const { initLchChain } = await import("./routes/lch.js");
    await initLchChain();
  });

  // FAM-LAP — Local Agent Protocol DB schema (GP-#2310–#2319)
  await step("migrateLapSchema", async () => {
    const { pool } = await import("@workspace/db");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lap_agents (
        id            SERIAL PRIMARY KEY,
        agent_id      TEXT        NOT NULL UNIQUE,
        agent_name    TEXT        NOT NULL,
        capabilities  JSONB       NOT NULL DEFAULT '[]',
        host          TEXT,
        lap_version   TEXT        NOT NULL DEFAULT '1.0.0',
        status        TEXT        NOT NULL DEFAULT 'active',
        registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS lap_sessions (
        id                  SERIAL PRIMARY KEY,
        agent_id            TEXT        NOT NULL,
        session_token       TEXT        NOT NULL UNIQUE,
        chain_anchor        TEXT        NOT NULL,
        started_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_heartbeat      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        ended_at            TIMESTAMPTZ,
        status              TEXT        NOT NULL DEFAULT 'active',
        events_emitted      INTEGER     NOT NULL DEFAULT 0,
        intents_submitted   INTEGER     NOT NULL DEFAULT 0,
        intents_approved    INTEGER     NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS lap_receipts (
        id                   SERIAL PRIMARY KEY,
        agent_id             TEXT        NOT NULL,
        session_id           INTEGER     NOT NULL,
        session_duration_sec INTEGER,
        events_emitted       INTEGER     NOT NULL DEFAULT 0,
        intents_approved     INTEGER     NOT NULL DEFAULT 0,
        intents_denied       INTEGER     NOT NULL DEFAULT 0,
        crta_tag             TEXT        NOT NULL,
        sealed_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS lap_agents_status_idx   ON lap_agents(status);
      CREATE INDEX IF NOT EXISTS lap_sessions_agent_idx  ON lap_sessions(agent_id);
      CREATE INDEX IF NOT EXISTS lap_receipts_agent_idx  ON lap_receipts(agent_id)
    `);
    console.log("[DB] LAP schema ready");
  });

  // FAM-LNA — LAN Network Analyst DB schema (GP-#2260–#2269)
  await step("migrateLnaSchema", async () => {
    const { pool } = await import("@workspace/db");
    await pool.query(`
      CREATE TABLE IF NOT EXISTS lna_scan_sessions (
        id                SERIAL PRIMARY KEY,
        agent_id          TEXT        NOT NULL DEFAULT 'unknown',
        agent_version     TEXT        NOT NULL DEFAULT '0.0.0',
        operator_email    TEXT,
        status            TEXT        NOT NULL DEFAULT 'running',
        device_count      INTEGER,
        rogue_count       INTEGER     DEFAULT 0,
        pi_count          INTEGER     DEFAULT 0,
        lan_only_pi_count INTEGER     DEFAULT 0,
        crta_tag          TEXT,
        started_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        completed_at      TIMESTAMPTZ
      );
      CREATE TABLE IF NOT EXISTS lna_devices (
        id            SERIAL PRIMARY KEY,
        session_id    INTEGER     NOT NULL REFERENCES lna_scan_sessions(id) ON DELETE CASCADE,
        mac_address   TEXT        NOT NULL,
        ip_address    TEXT,
        hostname      TEXT,
        os_guess      TEXT,
        open_ports    JSONB       NOT NULL DEFAULT '[]',
        mdns_services JSONB       NOT NULL DEFAULT '[]',
        is_pi         BOOLEAN     NOT NULL DEFAULT FALSE,
        is_rogue      BOOLEAN     NOT NULL DEFAULT FALSE,
        vendor        TEXT,
        cloud_visible BOOLEAN     NOT NULL DEFAULT FALSE,
        anomaly_score INTEGER     NOT NULL DEFAULT 0,
        crta_tag      TEXT,
        discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (session_id, mac_address)
      )
    `);
    console.log("[DB] LNA schema ready");
  });

  // Ensure contract_value column exists on leads for deployments that pre-date
  // the task #1012 schema addition (contractValue integer on leadsTable).
  await step("migrateLeadsContractValue", async () => {
    const { pool } = await import("@workspace/db");
    await pool.query(`
      ALTER TABLE leads
      ADD COLUMN IF NOT EXISTS contract_value INTEGER
    `);
    console.log("[DB] leads.contract_value column ready");
  });

  // Background schedulers — started after seeds. Each is import-guarded so a
  // single missing/throwing module never takes down the others or the server.
  await step("aurReceiptMonitor", async () => {
    const { startAurMonitorScheduler } = await import("./services/aurMonitor.js");
    startAurMonitorScheduler();
  });
  await step("startRelay", async () => {
    const { startRelay } = await import("./lib/guardianPosseRelay.js");
    backgroundNow(() => startRelay().catch((err) => console.error("[Relay] Start failed (non-fatal):", err)));
  });
  await step("guardianGovernorRecovery", async () => {
    const { recoverStaleExecuting } = await import("./lib/guardian-governor.js");
    let recoveryRunning = false;
    const run = async () => {
      if (recoveryRunning) return;
      recoveryRunning = true;
      try {
        const report = await recoverStaleExecuting();
        if (report.scanFailed || report.failed) console.error("[Governor] recovery incomplete (non-fatal):", report);
        else if (report.recovered) console.warn("[Governor] unresolved executions retained; no automatic retry:", report);
      } catch { console.error("[Governor] recovery unavailable (non-fatal)"); }
      finally { recoveryRunning = false; }
    };
    backgroundNow(run);
    backgroundInterval(run, 60_000).unref();
  });
  await step("recruitingScheduler", async () => {
    const { startRecruitingScheduler } = await import("./lib/recruitingScheduler.js");
    const { heartbeat } = await import("./lib/agentRegistry.js");
    startRecruitingScheduler();
    heartbeat("recruiting-scheduler", { startedAt: new Date().toISOString() });
  });
  await step("recruitingDailyBriefScheduler", async () => {
    const { startRecruitingDailyBriefScheduler, ensureRecruitingDailyBriefTables } = await import("./services/recruitingDailyBrief.js");
    await ensureRecruitingDailyBriefTables();
    startRecruitingDailyBriefScheduler();
  });
  // Recruiter Gmail inbox poller — turns replies into pipeline 'replied'
  // transitions. No-op when GMAIL_EMAIL / GMAIL_APP_PASSWORD aren't set.
  await step("recruiterMailScheduler", async () => {
    const { startRecruiterMailScheduler } = await import("./services/recruiterMailScheduler.js");
    startRecruiterMailScheduler();
  });
  await step("followupSequencer", async () => {
    const { startFollowupSequencer } = await import("./services/followupSequencer.js");
    startFollowupSequencer();
  });
  // Auto-refresh stability badges: periodically re-replay stale live runs so
  // drift surfaces without an admin clicking "Replay stale runs."
  await step("legalVerifyStabilityScheduler", async () => {
    const { startLegalVerifyStabilityScheduler } = await import("./services/legalVerifyStabilityScheduler.js");
    startLegalVerifyStabilityScheduler();
  });
  // Weekly regulation update tracker — checks NIST/ISO/FedRAMP/CMMC/IEC/NERC
  // for version changes every Monday ~08:00 UTC; sends email digest on changes.
  await step("regUpdateScheduler", async () => {
    const { startRegUpdateScheduler } = await import("./services/regUpdateScheduler.js");
    startRegUpdateScheduler();
  });
}
