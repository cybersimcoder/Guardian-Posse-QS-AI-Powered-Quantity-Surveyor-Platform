import { afterEach, describe, expect, it, vi } from "vitest";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import child from "node:child_process";
import {
  acceptanceConfig, acceptanceFence, acceptanceRequestAllowed,
  composeAcceptance, prepareBrowserAcceptance,
} from "./browserAcceptance.js";

vi.mock("@workspace/db", () => { throw Error("Database imports forbidden in source-only tests"); });
const args = ["--allow-browser-acceptance-api"];
const origin = "https://guardian-qs--test.picard.replit.dev";
const env = (): NodeJS.ProcessEnv => ({
  GP_BROWSER_ACCEPTANCE: "1", NODE_ENV: "development", GP_AUTH_MODE: "local",
  SESSION_SECRET: randomBytes(32).toString("hex"),
  AUDIT_SIGNING_KEY: randomBytes(32).toString("hex"), AUDIT_SIGNING_KEY_ID: "acceptance-fixture",
  EPHEMERAL_DATABASE_TESTS: "1", GUARDIAN_GOVERNOR_TEST_ROOT: "/tmp/gov_pg_fixture",
  DATABASE_URL: "postgresql://postgres@localhost/guardian_governor_test?host=/tmp/gov_pg_fixture/socket",
  GP_BROWSER_ACCEPTANCE_ORIGIN: origin,
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe("source-only browser acceptance launcher — no services or providers", () => {
  it("imports module and CLI cold without connecting, listening or launching anything", async () => {
    vi.spyOn(http.Server.prototype, "listen").mockImplementation(() => { throw Error("listen denied"); });
    vi.spyOn(net.Socket.prototype, "connect").mockImplementation(() => { throw Error("connect denied"); });
    vi.spyOn(globalThis, "fetch").mockImplementation(() => { throw Error("fetch denied"); });
    for (const key of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync"] as const)
      vi.spyOn(child, key).mockImplementation((() => { throw Error("process denied"); }) as never);
    const interval = vi.spyOn(globalThis, "setInterval");
    vi.resetModules();
    await import("./browserAcceptance.js");
    await import("../scripts/browser-acceptance.js");
    expect(interval).not.toHaveBeenCalled();
    expect(http.Server.prototype.listen).not.toHaveBeenCalled();
    expect(net.Socket.prototype.connect).not.toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
    for (const key of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync"] as const)
      expect(child[key]).not.toHaveBeenCalled();
  });
  it("refuses default-off preparation before loading a database or reading its marker", async () => {
    vi.stubEnv("GP_BROWSER_ACCEPTANCE", "0");
    await expect(prepareBrowserAcceptance(args)).rejects.toThrow("browser_acceptance_disabled");
  });
  it("requires BOTH the environment opt-in and explicit CLI permission", () => {
    expect(() => acceptanceConfig(env(), [])).toThrow("browser_acceptance_disabled");
    expect(() => acceptanceConfig({ ...env(), GP_BROWSER_ACCEPTANCE: "0" }, args)).toThrow("browser_acceptance_disabled");
  });
  it("defaults to loopback and does not enable PCM or expose signing material", () => {
    const config = acceptanceConfig(env(), args);
    expect(config.bind).toBe("127.0.0.1");
    expect(config.pcmEnabled).toBe(false);
    expect(config.jobDirectory).toBeNull();
    expect(Object.keys(config).sort()).toEqual(["bind", "jobDirectory", "origin", "pcmEnabled", "port", "root"]);
  });
  it.each([
    { NODE_ENV: "production" }, { REPLIT_DEPLOYMENT: "0" }, { GP_AUTH_MODE: "clerk" },
    { GP_LOCAL_OPERATOR_ACCESS: "loopback" }, { GOVERNED_TRAINING_WORKER: "1" },
  ])("refuses production, alternate identity and worker configuration %#", override => {
    expect(() => acceptanceConfig({ ...env(), ...override }, args)).toThrow("nonlocal_or_worker_configuration_refused");
  });
  it.each(["SESSION_SECRET", "AUDIT_SIGNING_KEY", "AUDIT_SIGNING_KEY_ID"])("requires explicit %s without printing it", key => {
    expect(() => acceptanceConfig({ ...env(), [key]: "" }, args)).toThrow("explicit_local_session_and_audit_keys_required");
  });
  it("refuses remote signing and implicit integration-test keys", () => {
    expect(() => acceptanceConfig({ ...env(), AUDIT_KEY_AUTHORITY: "aws-kms" }, args)).toThrow();
    expect(() => acceptanceConfig({ ...env(), GOVERNANCE_TEST_SIGNING_KEY: randomBytes(32).toString("hex") }, args)).toThrow();
  });
  it("requires separate ingress permission, exact origin and an unprivileged port", () => {
    const input = { ...env(), GP_BROWSER_ACCEPTANCE_BIND: "0.0.0.0" };
    expect(() => acceptanceConfig(input, args)).toThrow("sandbox_ingress_requires_separate_opt_in");
    expect(acceptanceConfig(input, [...args, "--allow-sandbox-ingress"]).bind).toBe("0.0.0.0");
    for (const value of ["https://production.replit.app", `${origin}/other`, `${origin}/?token=redacted`])
      expect(() => acceptanceConfig({ ...env(), GP_BROWSER_ACCEPTANCE_ORIGIN: value }, args)).toThrow();
    expect(() => acceptanceConfig({ ...env(), PORT: "80" }, args)).toThrow("invalid_unprivileged_port");
  });
  it("requires disposable-store custody and a dedicated PCM directory for separate PCM opt-in", () => {
    expect(() => acceptanceConfig({ ...env(), EPHEMERAL_DATABASE_TESTS: "0" }, args)).toThrow();
    expect(() => acceptanceConfig({ ...env(), GP_PCM_ROUNDTRIP_SANDBOX: "1" }, args)).toThrow("dedicated_private_job_directory_required");
    const config = acceptanceConfig({ ...env(), GP_PCM_ROUNDTRIP_SANDBOX: "1",
      GP_PCM_ROUNDTRIP_DIRECTORY: "/tmp/gov_pg_fixture/pcm-host-jobs" }, args);
    expect(config.pcmEnabled).toBe(true);
  });
  it("permits only exact browser acceptance operations, never device/worker/service paths", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    for (const path of ["/api/platform/login", "/api/platform/setup", "/api/governance-actions/approve",
      "/api/pcm-roundtrip-sandbox/jobs", `/api/pcm-roundtrip-sandbox/jobs/${id}/run`])
      expect(acceptanceRequestAllowed("POST", path)).toBe(true);
    for (const path of ["/api/platform/me", "/api/governance-actions/verify",
      `/api/pcm-roundtrip-sandbox/jobs/${id}`])
      expect(acceptanceRequestAllowed("GET", path)).toBe(true);
    for (const path of ["/api/platform/local-operator", "/api/platform/mac-owner/claim",
      "/api/platform/invite", "/api/isabelle-admission/jobs", "/api/telemetry/pi2",
      "/api/hub/restart", "/api/../platform/login", "/api/%70latform/login",
      "/api-server/api/platform/login", "/api/platform/login/"])
      for (const method of ["GET", "POST"]) expect(acceptanceRequestAllowed(method, path)).toBe(false);
    expect(acceptanceRequestAllowed("DELETE", "/api/platform/login")).toBe(false);
  });
  it("blocks wrong-origin/cross-site traffic and non-allowlisted paths without calling downstream", () => {
    const fence = acceptanceFence(acceptanceConfig(env(), args));
    for (const [path, headers, status] of [
      ["/api/platform/login", { origin: "https://other.invalid" }, 403],
      ["/api/platform/login", { origin, "sec-fetch-site": "cross-site" }, 403],
      ["/api/platform/mac-owner/challenge", { origin }, 404],
    ] as const) {
      const res: any = { setHeader: vi.fn(), status: vi.fn().mockReturnThis(), json: vi.fn() };
      const next = vi.fn();
      fence({ method: "POST", originalUrl: path, headers } as any, res, next);
      expect(res.status).toHaveBeenCalledWith(status);
      expect(next).not.toHaveBeenCalled();
    }
    const next = vi.fn();
    fence({ method: "GET", originalUrl: "/api/platform/me", headers: {} } as any,
      { setHeader: vi.fn() } as any, next);
    expect(next).toHaveBeenCalledOnce(); // Transport allowlist is NOT authentication.
  });
  it("uses selected auth composition but never claims browser validation", () => {
    const app: any = { disable: vi.fn(), set: vi.fn(), use: vi.fn(), get: vi.fn() };
    const platform = vi.fn(), governance = vi.fn(), pcm = vi.fn(), requireAuth = vi.fn();
    composeAcceptance(acceptanceConfig(env(), args), {
      app: () => app, json: () => vi.fn(), platform, governance, pcm, requireAuth,
    });
    expect(app.use).toHaveBeenCalledWith("/api/governance-actions", requireAuth, governance);
    expect(app.use).toHaveBeenCalledWith("/api/pcm-roundtrip-sandbox", pcm);
    const res = { json: vi.fn() };
    app.get.mock.calls[0][1]({}, res);
    expect(res.json.mock.calls[0][0]).toMatchObject({
      localPcmBrowserAcceptance: "SCOPED_ADAPTER_WIRED_NOT_BROWSER_VALIDATED", productionReady: false,
    });
  });
  it("has an explicit narrow dynamic-import list, with no normal application bootstrap", () => {
    const source = fs.readFileSync(new URL("./browserAcceptance.ts", import.meta.url), "utf8");
    const imports = [...source.matchAll(/import\(["']([^"']+)["']\)/g)].map(match => match[1]);
    expect(imports.sort()).toEqual([
      "@workspace/db", "express",
      "./routes/platform-auth.js", "./routes/governance-actions.js",
      "./routes/pcm-roundtrip-sandbox.js", "./services/pcmRoundTripSandbox.js", "./lib/governance-action.js",
    ].sort());
    expect(source).toContain('new URL("../scripts/guardian-governor-test-isolation.ts", import.meta.url)');
  });
});
