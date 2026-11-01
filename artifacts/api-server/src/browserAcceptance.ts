/**
 * Separate, default-off acceptance composition. Importing this module performs
 * no application imports, DB connections, filesystem writes or server starts.
 * This is an allowlisted test surface, not an OS/network confinement boundary.
 */
import type { Express, RequestHandler } from "express";
import { lstat, realpath } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

export type AcceptanceConfig = {
  origin: string; bind: "127.0.0.1" | "0.0.0.0"; port: number;
  root: string; pcmEnabled: boolean; jobDirectory: string | null;
};

export function acceptanceConfig(env: NodeJS.ProcessEnv, args: string[]): AcceptanceConfig {
  if (env.GP_BROWSER_ACCEPTANCE !== "1" || !args.includes("--allow-browser-acceptance-api"))
    throw Error("browser_acceptance_disabled");
  if (args.some(arg => !["--allow-browser-acceptance-api", "--allow-sandbox-ingress"].includes(arg)) ||
      new Set(args).size !== args.length) throw Error("unsupported_acceptance_argument");
  if (env.NODE_ENV !== "development" || env.REPLIT_DEPLOYMENT ||
      env.GP_AUTH_MODE !== "local" || env.GP_LOCAL_OPERATOR_ACCESS ||
      env.GOVERNED_TRAINING_WORKER === "1")
    throw Error("nonlocal_or_worker_configuration_refused");
  if ((env.AUDIT_KEY_AUTHORITY ?? "local") !== "local" ||
      !env.SESSION_SECRET || env.SESSION_SECRET.length < 32 ||
      !env.AUDIT_SIGNING_KEY || env.AUDIT_SIGNING_KEY.length < 32 ||
      !env.AUDIT_SIGNING_KEY_ID || env.GOVERNANCE_TEST_SIGNING_KEY)
    throw Error("explicit_local_session_and_audit_keys_required");
  if (env.EPHEMERAL_DATABASE_TESTS !== "1" || !env.GUARDIAN_GOVERNOR_TEST_ROOT ||
      !env.DATABASE_URL) throw Error("owned_disposable_database_required");
  const root = env.GUARDIAN_GOVERNOR_TEST_ROOT;
  if (resolve(root) !== root) throw Error("absolute_test_root_required");
  let url: URL;
  try { url = new URL(env.GP_BROWSER_ACCEPTANCE_ORIGIN ?? ""); }
  catch { throw Error("exact_acceptance_origin_required"); }
  const sandbox = url.protocol === "https:" && url.hostname.endsWith(".picard.replit.dev");
  const loopback = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((!sandbox && !loopback) || url.username || url.password || url.pathname !== "/" ||
      url.search || url.hash) throw Error("sandbox_or_loopback_origin_required");
  const bind = env.GP_BROWSER_ACCEPTANCE_BIND ?? "127.0.0.1";
  if (bind !== "127.0.0.1" && bind !== "0.0.0.0") throw Error("unsupported_acceptance_bind");
  if (bind === "0.0.0.0" && !args.includes("--allow-sandbox-ingress"))
    throw Error("sandbox_ingress_requires_separate_opt_in");
  const rawPort = env.PORT ?? "8080";
  if (!/^\d+$/.test(rawPort) || Number(rawPort) < 1024 || Number(rawPort) > 65535)
    throw Error("invalid_unprivileged_port");
  if (env.GP_PCM_ROUNDTRIP_SANDBOX !== undefined && env.GP_PCM_ROUNDTRIP_SANDBOX !== "0" &&
      env.GP_PCM_ROUNDTRIP_SANDBOX !== "1") throw Error("invalid_pcm_opt_in");
  const pcmEnabled = env.GP_PCM_ROUNDTRIP_SANDBOX === "1";
  const jobDirectory = pcmEnabled ? env.GP_PCM_ROUNDTRIP_DIRECTORY ?? null : null;
  if (pcmEnabled && jobDirectory !== join(root, "pcm-host-jobs"))
    throw Error("dedicated_private_job_directory_required");
  return { origin: url.origin, bind, port: Number(rawPort), root, pcmEnabled, jobDirectory };
}

const uuid = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const jobRead = new RegExp(`^/api/pcm-roundtrip-sandbox/jobs/${uuid}$`);
const jobWrite = new RegExp(`^/api/pcm-roundtrip-sandbox/jobs/${uuid}/(?:authorize|run|revoke|publish-evidence)$`);

export function acceptanceRequestAllowed(method: string, path: string): boolean {
  if (method === "GET") return [
    "/api/healthz", "/api/platform/setup-status", "/api/platform/me",
    "/api/governance-actions", "/api/governance-actions/",
    "/api/governance-actions/verify", "/api/governance-actions/export",
  ].includes(path) || jobRead.test(path);
  return method === "POST" && ([
    "/api/platform/setup", "/api/platform/login",
    "/api/governance-actions/approve", "/api/pcm-roundtrip-sandbox/jobs",
  ].includes(path) || jobWrite.test(path));
}

export function acceptanceFence(config: AcceptanceConfig): RequestHandler {
  return (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    // Exact raw path: encoded traversal, extra slashes and prefix aliases are
    // refused, not normalized into the allowlist. Browser uses /api via Vite.
    const path = req.originalUrl.split("?")[0];
    if (!acceptanceRequestAllowed(req.method, path))
      return void res.status(404).json({ error: "outside_browser_acceptance_surface" });
    if (req.headers.origin !== undefined && req.headers.origin !== config.origin)
      return void res.status(403).json({ error: "acceptance_origin_mismatch" });
    if (req.headers["sec-fetch-site"] === "cross-site")
      return void res.status(403).json({ error: "cross_site_acceptance_refused" });
    next();
  };
}

type Bindings = {
  app: () => Express;
  json: () => RequestHandler;
  platform: RequestHandler;
  governance: RequestHandler;
  pcm: RequestHandler;
  requireAuth: RequestHandler;
};

/** Trusted composition seam for in-memory tests; never an HTTP input. */
export function composeAcceptance(config: AcceptanceConfig, bindings: Bindings): Express {
  const app = bindings.app();
  app.disable("x-powered-by");
  app.set("trust proxy", false);
  app.use(acceptanceFence(config));
  app.use(bindings.json());
  app.get("/api/healthz", (_req, res) => res.json({
    status: "restricted_acceptance_surface",
    localPcmBrowserAcceptance: "BLOCKED_AUTH_COMPATIBILITY",
    productionReady: false, nativeRtosDispatch: false,
    isabelleEvaluation: false, generatedCodebookCrta: false,
  }));
  app.use("/api", bindings.platform);
  // The normal application supplies this outer layer. Do not inject verified
  // claims or exchange platform tokens to bypass the known incompatibility.
  app.use("/api/governance-actions", bindings.requireAuth, bindings.governance);
  app.use("/api/pcm-roundtrip-sandbox", bindings.pcm); // Already auth + admin.
  app.use((_req, res) => res.status(404).json({ error: "acceptance_route_not_found" }));
  app.use((_error: unknown, _req: unknown, res: any, _next: unknown) =>
    res.status(400).json({ error: "acceptance_request_failed" }));
  return app;
}

/** Explicit preparation only; does not listen, initialize a schema or start DB. */
export async function prepareBrowserAcceptance(args: string[] = process.argv.slice(2)) {
  const config = acceptanceConfig(process.env, args);
  if (process.getuid?.() === 0) throw Error("unprivileged_runner_owner_required");
  // Source-only CLI uses tsx. Resolve the maintained script explicitly without
  // adding scripts/ to the production src/ compilation root.
  const isolationModule = new URL("../scripts/guardian-governor-test-isolation.ts", import.meta.url).href;
  const { governorTestPreflight, assertGovernorTestDatabase } = await import(isolationModule);
  // Private, runner-owned marker and paths BEFORE loading ordinary DB module.
  await governorTestPreflight();
  if (config.jobDirectory) {
    const info = await lstat(config.jobDirectory);
    if (!info.isDirectory() || info.isSymbolicLink() || (info.mode & 0o777) !== 0o700 ||
        info.uid !== process.getuid?.() || await realpath(config.jobDirectory) !== config.jobDirectory ||
        dirname(config.jobDirectory) !== config.root || basename(config.jobDirectory) !== "pcm-host-jobs")
      throw Error("private_job_store_custody_required");
  }
  const { pool } = await import("@workspace/db");
  try {
    const expected = await assertGovernorTestDatabase(pool);
    const { rows } = await pool.query(`SELECT current_setting('listen_addresses') AS addresses,
      to_regclass('public.platform_users') AS users,
      to_regclass('public.platform_invites') AS invites,
      to_regclass('public.qs_audit_logs') AS audit`);
    if (expected.socketDirectory !== new URL(process.env.DATABASE_URL!).searchParams.get("host") ||
        rows.length !== 1 || rows[0].addresses !== "" ||
        !rows[0].users || !rows[0].invites || !rows[0].audit)
      throw Error("private_socket_and_existing_acceptance_schema_required");
    // Do not import app.ts, index.ts or routes/index.ts. Only this explicit
    // allowlist; no normal initialization, schedulers, seeds, relay or workers.
    const [express, platform, governance, pcm, security] = await Promise.all([
      import("express"), import("./routes/platform-auth.js"),
      import("./routes/governance-actions.js"), import("./routes/pcm-roundtrip-sandbox.js"),
      import("./middleware/security.js"),
    ]);
    const app = composeAcceptance(config, {
      app: express.default, json: () => express.default.json({ limit: "16kb" }),
      platform: platform.default, governance: governance.default,
      pcm: pcm.default, requireAuth: security.requireAuth,
    });
    return { app, config, close: () => pool.end() };
  } catch (error) {
    await pool.end();
    throw error;
  }
}
