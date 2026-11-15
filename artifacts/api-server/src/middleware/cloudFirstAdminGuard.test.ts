import { describe, expect, it, vi, afterEach } from "vitest";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { guardCloudFirstAdmin } from "./cloudFirstAdminGuard.js";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

function invoke(guard: typeof guardCloudFirstAdmin) {
  const next = vi.fn();
  const res: any = { setHeader: vi.fn(), status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  const request: any = {
    headers: { authorization: "Bearer synthetic-operator", "x-approved": "true" },
    body: { approved: true, cloudFirstAdminDenied: false },
    query: { enable: "true" }, ip: "127.0.0.1",
  };
  guard(request, res, next);
  return { next, res };
}

async function compiled(closed: boolean): Promise<typeof guardCloudFirstAdmin> {
  const result = await build({
    entryPoints: [fileURLToPath(new URL("./cloudFirstAdminGuard.ts", import.meta.url))],
    bundle: true, write: false, platform: "node", format: "esm",
    minify: true, define: { __GP_CLOUD_FIRST_ADMIN_DENIED__: String(closed) },
  });
  // Load ONLY the compiled, dependency-free guard, never the API application.
  const source = result.outputFiles[0]!.text;
  const module = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
  return module.guardCloudFirstAdmin;
}

describe("cloud-only first-admin setup guard", () => {
  it("keeps ordinary source/Hub setup compatible", () => {
    const result = invoke(guardCloudFirstAdmin);
    expect(result.next).toHaveBeenCalledOnce();
    expect(result.res.status).not.toHaveBeenCalled();
  });

  it.each(["local", "hosted", ""])("compiled cloud guard cannot reopen in auth mode %s", async mode => {
    const guard = await compiled(true);
    vi.stubEnv("GP_AUTH_MODE", mode);
    vi.stubEnv("__GP_CLOUD_FIRST_ADMIN_DENIED__", "false");
    vi.stubGlobal("__GP_CLOUD_FIRST_ADMIN_DENIED__", false);
    const result = invoke(guard);
    expect(result.next).not.toHaveBeenCalled();
    expect(result.res.status).toHaveBeenCalledWith(403);
    expect(result.res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
    expect(result.res.json).toHaveBeenCalledWith({
      error: "cloud_first_admin_enrollment_closed",
      message: expect.stringContaining("independently approved installation procedure"),
    });
  });

  it("ordinary compiled build remains compatible regardless of runtime marker", async () => {
    const guard = await compiled(false);
    vi.stubGlobal("__GP_CLOUD_FIRST_ADMIN_DENIED__", true);
    const result = invoke(guard);
    expect(result.next).toHaveBeenCalledOnce();
    expect(result.res.status).not.toHaveBeenCalled();
  });

  it("cloud release builder selects the fixed deny build and checks its policy marker", () => {
    const buildSource = readFileSync(new URL("../../build.ts", import.meta.url), "utf8");
    const cloudSource = readFileSync(
      new URL("../../../../scripts/cloud/build-cloud-release.mjs", import.meta.url), "utf8");
    expect(buildSource).toContain('"__GP_CLOUD_FIRST_ADMIN_DENIED__": process.argv.includes("--cloud-pilot") ? "true" : "false"');
    expect(buildSource.match(/\bdefine:\s*\{/g)).toHaveLength(1);
    expect(cloudSource).toContain('"run", "build", "--cloud-pilot"');
    expect(cloudSource).toContain("firstAdminPolicy.publicSetupDenied !== true");
    expect(cloudSource).toContain("firstAdminPolicy.runtimeOverride !== false");
  });
});
