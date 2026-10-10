import { describe, expect, it } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(here, "../../../../");
const routeSource = fs.readFileSync(path.join(here, "kojie-hub.ts"), "utf8");
const launcherPath = path.join(workspaceRoot, "scripts/spiderclaw-pi/sovereignpi-standalone.sh");
const agentPath = path.join(workspaceRoot, "scripts/spiderclaw-pi/pi2-field-agent.sh");

describe("SovereignPi standalone bundle contract", () => {
  it("ships the standalone installer directory and an in-bundle integrity manifest", () => {
    expect(routeSource).toContain('src: "scripts/spiderclaw-pi",                        dest: "standalone/scripts"');
    expect(routeSource).toContain('path.join(stagingPath, "MANIFEST.sha256")');
    expect(routeSource).toContain('path.join(stagingPath, "README-SOVEREIGNPI.md")');
    expect(routeSource).toContain('path.join(stagingPath, "SOVEREIGNPI-BUNDLE-METADATA.json")');
    expect(routeSource).toContain('runtimeArchitecture: process.arch');
  });

  it("exposes an authenticated archive with an outer SHA-256 integrity header", () => {
    expect(routeSource).toContain('"/kojie/sovereignpi-standalone-bundle", requireAuth');
    expect(routeSource).toContain('"/kojie/sovereignpi-standalone-manifest", requireAuth');
    expect(routeSource).toContain('"X-Integrity-Sha256"');
    expect(routeSource).toContain("arm64_pi_bundle_unavailable");
  });

  it("keeps PI1 network discovery opt-in and PI2 hub targeting explicit", () => {
    const launcher = fs.readFileSync(launcherPath, "utf8");
    const agent = fs.readFileSync(agentPath, "utf8");
    expect(launcher).toContain("--skip-net");
    expect(launcher).toContain("--allow-network-discovery");
    expect(launcher).toContain("--role pi2 --hub-url");
    expect(launcher).toContain("--enrollment-token");
    expect(agent).toContain("Hub URL must include the API base path ending in /api");
    expect(agent).toContain("printf '%s/telemetry/ingest'");
    expect(agent).toContain("printf '%s/telemetry/pi2/enroll'");
    expect(agent).not.toContain('printf \'%s/api/telemetry/');
    expect(agent).toContain("openssl pkeyutl -sign");
    expect(agent).not.toContain(">/dev/null || true");
    expect(agent).toContain("sovereignpi-pi2.service");
    expect(launcher).toContain("require_supported_pi_runtime");
    expect(launcher).toContain("SOVEREIGNPI-BUNDLE-METADATA.json");
    expect(agent).toContain("require_supported_pi_host");
    expect(agent).toContain("record_success");
    expect(agent).toContain('PREV_HASH="$NEXT_HASH"');
  });

  it("keeps the PI1 service helper and API entrypoint aligned with the archive", () => {
    const install = fs.readFileSync(path.join(workspaceRoot, "scripts/spiderclaw-pi/install.sh"), "utf8");
    const service = fs.readFileSync(path.join(workspaceRoot, "scripts/spiderclaw-pi/spiderclaw.service"), "utf8");
    const apiLauncher = fs.readFileSync(path.join(workspaceRoot, "scripts/spiderclaw-pi/run-api.sh"), "utf8");
    expect(install).toContain('"$INSTALL_DIR/wait-for-ollama.sh"');
    expect(install).toContain('"$INSTALL_DIR/run-api.sh"');
    expect(service).toContain("ExecStart=/opt/spiderclaw/run-api.sh");
    expect(apiLauncher).toContain('"$INSTALL_DIR/dist/index.mjs"');
    expect(apiLauncher).toContain('"$INSTALL_DIR/dist/index.js"');
  });

  it("keeps the portable launcher scripts syntactically valid", () => {
    expect(() => execFileSync("bash", ["-n", launcherPath], { stdio: "pipe" })).not.toThrow();
    expect(() => execFileSync("bash", ["-n", agentPath], { stdio: "pipe" })).not.toThrow();
  });

  it("rejects x64 hosts before either Pi installer writes files", () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), "sovereignpi-arch-test-"));
    const bin = path.join(temp, "bin");
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, "id"), "#!/usr/bin/env bash\necho 0\n", { mode: 0o755 });
    fs.writeFileSync(path.join(bin, "uname"), "#!/usr/bin/env bash\necho x86_64\n", { mode: 0o755 });
    const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };

    try {
      const launcher = spawnSync("bash", [launcherPath, "--role", "pi1", "--bundle-root", temp], {
        env,
        encoding: "utf8",
      });
      expect(launcher.status).toBe(1);
      expect(launcher.stderr).toContain("unsupported architecture 'x86_64'");

      const pi2 = spawnSync("bash", [agentPath, "--hub-url", "https://hub.example", "--enrollment-token", "test"], {
        env,
        encoding: "utf8",
      });
      expect(pi2.status).toBe(1);
      expect(pi2.stderr).toContain("unsupported architecture 'x86_64'");
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
});