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
    // Browser link, parser sentinel and existing public legal-disclosure links
    // are not enrollment targets. Keep the complete URL inventory explicit.
    expect(new Set([...kit.matchAll(/https?:\/\/[^ "'$]+/g)].map(match => match[0])))
      .toEqual(new Set(["http://127.0.0.1:8765/", "http://loopback.invalid",
        "https://guardianposse.com", "https://gpjacob.com", "https://kojie.works", "https://kojieai.com"]));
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
          'source "$1"; resolve_identity "$2" true sovereign false "" https://hub.example; resolve_identity "$2" true pentest false "" https://hub.example',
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

  it("installs an embedded clean kit through staged files and rolls back staged and systemd failures", () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-enrollment-generated-install-"));
    const realNode = process.execPath;
    const realMv = execFileSync("which", ["mv"], { encoding: "utf8" }).trim();
    const kitPath = path.join(tempDir, "kit.sh");
    const binDir = path.join(tempDir, "bin");
    fs.mkdirSync(binDir);
    fs.writeFileSync(kitPath, createEnrollmentKit(agent, installer), { mode: 0o700 });

    fs.writeFileSync(path.join(binDir, "install"), `#!/usr/bin/env bash
set -eu
mode=""
if [[ "$1" == "-d" ]]; then
  shift
  dirs=()
  while (($#)); do
    case "$1" in
      -o|-g|-m) [[ "$1" == "-m" ]] && mode="$2"; shift 2 ;;
      *) dirs+=("$1"); shift ;;
    esac
  done
  mkdir -p "\${dirs[@]}"
  [[ -z "$mode" ]] || chmod "$mode" "\${dirs[@]}"
  exit 0
fi
mode=""
args=()
while (($#)); do
  case "$1" in
    -o|-g|-m) [[ "$1" == "-m" ]] && mode="$2"; shift 2 ;;
    *) args+=("$1"); shift ;;
  esac
done
source="\${args[0]}"
target="\${args[1]}"
cp "$source" "$target"
[[ -z "$mode" ]] || chmod "$mode" "$target"
`);
    fs.writeFileSync(path.join(binDir, "node"), `#!/usr/bin/env bash
set -eu
if [[ "$#" -ge 2 && "$1" != "-" && "$1" == *pi-fleet-agent* ]]; then
  case "$2" in
    prepare-identity) exit 0 ;;
    identity-status)
      printf '%s\\n' '{"nodeId":"pi1-sovereign","role":"sovereign","label":"Sovereign Pi","localEnrollmentConfigured":false,"publicKeyFingerprintSha256":"fixture-fingerprint","freshSignedHeartbeatAccepted":false}'
      exit 0
      ;;
    *) exit 2 ;;
  esac
fi
exec ${JSON.stringify(realNode)} "$@"
`);
    fs.writeFileSync(path.join(binDir, "mv"), `#!/usr/bin/env bash
set -eu
if [[ "\${PI_TEST_FAIL_MV_TARGET:-}" == "\${3:-}" && "\${2:-}" == *".stage."* ]]; then exit 81; fi
exec ${JSON.stringify(realMv)} "$@"
`);
    fs.writeFileSync(path.join(binDir, "systemctl"), `#!/usr/bin/env bash
set -eu
printf '%s\\n' "$*" >>"$PI_TEST_SYSTEMCTL_LOG"
if [[ "\${PI_TEST_FAIL_SYSTEMCTL:-}" == "$*" ]]; then exit 82; fi
case "$*" in
  "is-active --quiet pi-fleet-agent.service"|"is-enabled --quiet pi-fleet-agent.service") exit 1 ;;
  *) exit 0 ;;
esac
`);
    fs.writeFileSync(path.join(binDir, "chown"), "#!/usr/bin/env bash\nexit 0\n");
    fs.writeFileSync(path.join(binDir, "avahi-daemon"), "#!/usr/bin/env bash\nexit 0\n");
    for (const name of ["install", "node", "mv", "systemctl", "chown", "avahi-daemon"]) {
      fs.chmodSync(path.join(binDir, name), 0o755);
    }

    const fixture = (name: string) => {
      const root = path.join(tempDir, name);
      const config = path.join(root, "etc", "pi-fleet", "agent.json");
      const agentPath = path.join(root, "usr", "local", "sbin", "pi-fleet-agent");
      const unit = path.join(root, "etc", "systemd", "system", "pi-fleet-agent.service");
      const data = path.join(root, "var", "lib", "pi-fleet");
      const log = path.join(root, "systemctl.log");
      const env = {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH ?? ""}`,
        PI_FLEET_CONFIG_PATH: config,
        PI_FLEET_AGENT_PATH: agentPath,
        PI_FLEET_UNIT_PATH: unit,
        PI_FLEET_DATA_ROOT: data,
        PI_FLEET_AVAHI_DAEMON: "avahi-daemon",
        PI_FLEET_AVAHI_SERVICES_DIR: path.join(root, "avahi", "services"),
        PI_TEST_SYSTEMCTL_LOG: log,
      };
      return { root, config, agentPath, unit, data, log, env };
    };
    const run = (caseFixture: ReturnType<typeof fixture>, sourceKit = kitPath) => execFileSync(
      "bash",
      ["-c", 'source "$1"; install_main_impl --api-url https://hub.example --role sovereign </dev/null', "bash", sourceKit],
      { cwd: caseFixture.root, env: caseFixture.env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );

    try {
      const clean = fixture("clean");
      fs.mkdirSync(clean.root, { recursive: true });
      expect(run(clean)).toContain("Enrollment/key: pending");
      expect(fs.readFileSync(clean.agentPath, "utf8")).toBe(agent);
      expect(fs.readFileSync(clean.unit, "utf8")).toContain(`ExecStart=${clean.agentPath} run`);
      expect(fs.existsSync(clean.config)).toBe(true);
      expect(fs.readdirSync(path.dirname(clean.agentPath)).filter(name => name.includes(".stage."))).toEqual([]);

      const adjacentKitDir = path.join(tempDir, "adjacent-kit");
      fs.mkdirSync(adjacentKitDir);
      const adjacentKit = path.join(adjacentKitDir, "kit.sh");
      fs.writeFileSync(adjacentKit, createEnrollmentKit(agent, installer), { mode: 0o700 });
      fs.writeFileSync(path.join(adjacentKitDir, "pi-fleet-agent.mjs"), agent, { mode: 0o600 });
      const adjacent = fixture("adjacent");
      fs.mkdirSync(adjacent.root, { recursive: true });
      expect(run(adjacent, adjacentKit)).toContain("Enrollment/key: pending");
      expect(fs.readFileSync(adjacent.agentPath, "utf8")).toBe(agent);

      for (const failure of ["staged-file", "systemd"]) {
        const fixtureCase = fixture(failure);
        fs.mkdirSync(path.dirname(fixtureCase.config), { recursive: true });
        fs.mkdirSync(path.dirname(fixtureCase.agentPath), { recursive: true });
        fs.mkdirSync(path.dirname(fixtureCase.unit), { recursive: true });
        const oldAgent = "#!/bin/sh\necho previous-agent\n";
        const oldConfig = '{"apiBaseUrl":"https://hub.example","nodeId":"pi1-sovereign","role":"sovereign","label":"Sovereign Pi","legacy":"keep"}\n';
        const oldUnit = "[Unit]\nDescription=previous\n";
        fs.writeFileSync(fixtureCase.agentPath, oldAgent, { mode: 0o755 });
        fs.writeFileSync(fixtureCase.config, oldConfig, { mode: 0o600 });
        fs.writeFileSync(fixtureCase.unit, oldUnit, { mode: 0o644 });
        if (failure === "staged-file") fixtureCase.env.PI_TEST_FAIL_MV_TARGET = fixtureCase.agentPath;
        else fixtureCase.env.PI_TEST_FAIL_SYSTEMCTL = "daemon-reload";
        let failureResult: unknown;
        try { run(fixtureCase); } catch (error) { failureResult = error; }
        expect(failureResult, `${failure} fixture should fail`).toBeDefined();
        expect((failureResult as NodeJS.ErrnoException & { status?: number }).status).toBe(1);
        expect(fs.readFileSync(fixtureCase.agentPath, "utf8")).toBe(oldAgent);
        expect(fs.readFileSync(fixtureCase.config, "utf8")).toBe(oldConfig);
        expect(fs.readFileSync(fixtureCase.unit, "utf8")).toBe(oldUnit);
      }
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
      .toThrow(/staging contract drifted/);
    expect(() => createEnrollmentKit(agent, `${installer}\n${installer.match(/^  # PI_FLEET_AGENT_STAGE_BEGIN\n[\s\S]*?^  # PI_FLEET_AGENT_STAGE_END$/m)?.[0]}\n`))
      .toThrow(/must occur exactly once/);
    expect(() => createEnrollmentKit(`${agent}\n### EMBEDDED_PI_FLEET_AGENT_BEGIN\n`, installer))
      .toThrow(/reserved embedding delimiter/);
  });
});