import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  createEnrollmentKit,
  enrollmentKitAssetPaths,
  readEnrollmentKit,
} from "./pi-enrollment-kit-assets";

describe("authenticated Pi enrollment kit", () => {
  const repoScripts = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../scripts/pi-telemetry");
  const agent = fs.readFileSync(path.join(repoScripts, "pi-fleet-agent.mjs"), "utf8");
  const installer = fs.readFileSync(path.join(repoScripts, "install-pi-fleet-agent.sh"), "utf8");

  it("is self-contained, fixed-source, and contains no enrollment secret", () => {
    const kit = createEnrollmentKit(agent, installer).toString("utf8");
    expect(kit).toContain("EMBEDDED_PI_FLEET_AGENT_BEGIN");
    expect(kit).toContain("pi-fleet-agent enroll --ticket-stdin");
    expect(kit).toContain("--api-url");
    expect(kit).toContain("read -r -s");
    expect(kit).toContain('sovereign: { nodeId: "pi1-sovereign", role: "sovereign" }');
    expect(kit).toContain('pentest: { nodeId: "pi2-pentesting", role: "pentest" }');
    expect(kit).toContain("--role)");
    expect(kit).not.toContain("enrollmentToken");
    expect(kit).not.toContain("10.0.0.2");
    expect(kit).not.toMatch(/https?:\/\/[^ "'$]+/);
    expect(kit).not.toContain("platform-signed");
    expect(crypto.createHash("sha256").update(Buffer.from(kit)).digest("hex")).toMatch(/^[a-f0-9]{64}$/);
  });

  it("resolves canonical sovereign and pentest identities from the generated kit", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-enrollment-roles-"));
    try {
      const kitPath = path.join(tempDir, "kit.sh");
      const configPath = path.join(tempDir, "agent.json");
      fs.writeFileSync(kitPath, createEnrollmentKit(agent, installer));
      const output = execFileSync(
        "bash",
        [
          "-c",
          'source "$1"; resolve_identity "$2" false "" false "" https://hub.example; resolve_identity "$2" true pentest false "" https://hub.example',
          "bash",
          kitPath,
          configPath,
        ],
        { encoding: "utf8" },
      );
      expect(output).toBe("sovereign\npi1-sovereign\npentest\npi2-pentesting\n");
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("loads only the deterministic dist asset path, independent of cwd", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-enrollment-kit-"));
    try {
      const modulePath = path.join(tempDir, "dist", "chunk-test.mjs");
      const paths = enrollmentKitAssetPaths(pathToFileURL(modulePath).href);
      expect(paths.agent).toBe(path.join(tempDir, "dist", "pi-telemetry-kit", "pi-fleet-agent.mjs"));
      expect(paths.installer).toBe(path.join(tempDir, "dist", "pi-telemetry-kit", "install-pi-fleet-agent.sh"));
      fs.mkdirSync(path.dirname(paths.agent), { recursive: true });
      fs.writeFileSync(paths.agent, agent);
      fs.writeFileSync(paths.installer, installer);
      expect(readEnrollmentKit(pathToFileURL(modulePath).href)).toEqual(createEnrollmentKit(agent, installer));
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("serves source assets before build only for the development route module", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-enrollment-dev-"));
    const routeModule = path.join(tempDir, "artifacts", "api-server", "src", "routes", "pi-telemetry.ts");
    const sourceDir = path.resolve(path.dirname(routeModule), "../../../../scripts/pi-telemetry");
    const previousNodeEnv = process.env.NODE_ENV;
    try {
      fs.mkdirSync(path.dirname(routeModule), { recursive: true });
      fs.mkdirSync(sourceDir, { recursive: true });
      fs.writeFileSync(path.join(sourceDir, "pi-fleet-agent.mjs"), agent);
      fs.writeFileSync(path.join(sourceDir, "install-pi-fleet-agent.sh"), installer);
      process.env.NODE_ENV = "development";
      expect(readEnrollmentKit(pathToFileURL(routeModule).href)).toEqual(createEnrollmentKit(agent, installer));
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("does not fall back to source assets when production dist assets are absent", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-enrollment-no-fallback-"));
    const routeModule = path.join(tempDir, "artifacts", "api-server", "src", "routes", "pi-telemetry.ts");
    const sourceDir = path.resolve(path.dirname(routeModule), "../../../../scripts/pi-telemetry");
    const previousNodeEnv = process.env.NODE_ENV;
    try {
      fs.mkdirSync(sourceDir, { recursive: true });
      fs.writeFileSync(path.join(sourceDir, "pi-fleet-agent.mjs"), agent);
      fs.writeFileSync(path.join(sourceDir, "install-pi-fleet-agent.sh"), installer);
      process.env.NODE_ENV = "production";
      expect(() => readEnrollmentKit(pathToFileURL(routeModule).href)).toThrow();
    } finally {
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("fails closed if the installer replacement command drifts or is duplicated", () => {
    expect(() => createEnrollmentKit(agent, installer.replace("pi-fleet-agent.mjs", "renamed-agent.mjs")))
      .toThrow(/must occur exactly once/);
    expect(() => createEnrollmentKit(agent, `${installer}\n${installer.match(/^install -o root.*$/m)?.[0]}\n`))
      .toThrow(/must occur exactly once/);
  });
});