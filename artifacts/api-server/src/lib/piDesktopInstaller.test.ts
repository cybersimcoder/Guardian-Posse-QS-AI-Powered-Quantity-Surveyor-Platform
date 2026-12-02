import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { attachPiDesktopInstaller } from "./piDesktopInstaller.js";
import { PI_DESKTOP_ICON, PI_DESKTOP_PYTHON } from "./piDesktopAssets.generated.js";

describe("Pi desktop installer delivery", () => {
  it("embeds exact canonical helper and icon bytes, without a helper download", () => {
    const root = path.resolve(import.meta.dirname, "../../../..");
    expect(PI_DESKTOP_PYTHON).toBe(fs.readFileSync(path.join(root, "scripts/offline/install-pi-desktop-launcher.py"), "utf8"));
    expect(PI_DESKTOP_ICON).toBe(fs.readFileSync(path.join(root, "scripts/offline/guardian-posse-pi-launcher.svg"), "utf8"));
    const script = attachPiDesktopInstaller("#!/bin/bash\nset -eu\n", "pi1");
    expect(script).toContain("install-auto --role pi1");
    expect(script).toContain("${GP_DESKTOP_APP_URL:-http://127.0.0.1/}");
    expect(spawnSync("bash", ["-n"], { input: script }).status).toBe(0);
  });

  it("does not pretend a telemetry agent has a GUI or alter non-Pi installers", () => {
    expect(attachPiDesktopInstaller("", "pi2")).toContain('--url "${GP_DESKTOP_APP_URL:-}"');
    expect(attachPiDesktopInstaller("", "pentest-pi")).toContain("install-auto --role pi2");
    expect(attachPiDesktopInstaller("", "ghn-home-network")).toContain("127.0.0.1:9090/");
    for (const target of ["mac-hub", "mac-mini-edge", "pentest-mac", "pentest-linux"]) {
      expect(attachPiDesktopInstaller("unchanged", target)).toBe("unchanged");
    }
  });

  it("runs the embedded install step and cleans temporary files on failure", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "pi-shortcut-render-"));
    try {
      const bin = path.join(root, "bin");
      fs.mkdirSync(bin);
      const marker = path.join(root, "called");
      fs.writeFileSync(path.join(bin, "python3"), "#!/bin/sh\nprintf '%s\\n' \"$*\" > \"$CALL_MARKER\"\nexit 47\n", { mode: 0o755 });
      const script = attachPiDesktopInstaller("#!/bin/bash\nset -eu\n", "pi1");
      const result = spawnSync("bash", ["-c", script], {
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, TMPDIR: root, CALL_MARKER: marker },
      });
      expect(result.status).toBe(47);
      expect(fs.readFileSync(marker, "utf8")).toContain("install-auto --role pi1 --url");
      expect(fs.readdirSync(root).sort()).toEqual(["bin", "called"]);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });

  it("retains hooks in source installers and delivers the payload in both Pi bundles", () => {
    const root = path.resolve(import.meta.dirname, "../../../..");
    const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");
    for (const file of ["install-pentest-pi.sh", "pi2-field-agent.sh"]) {
      expect(read(`scripts/spiderclaw-pi/${file}`)).toContain('bash "$SCRIPT_DIR/install-desktop-shortcut.sh"');
    }
    expect(read("scripts/spiderclaw-pi/install.sh")).toContain('bash "$(helper_path install-desktop-shortcut.sh)"');
    const legacy = read("scripts/spiderclaw-pi/bundle-app.sh");
    expect(legacy).toContain("install-isabelle-harness.sh install-desktop-shortcut.sh");
    expect(legacy).toContain('cp "$REPO_ROOT/scripts/offline/install-pi-desktop-launcher.py" "$STAGE/installer/"');
    expect(legacy).toContain('cp "$REPO_ROOT/scripts/offline/guardian-posse-pi-launcher.svg" "$STAGE/installer/"');
    const route = read("artifacts/api-server/src/routes/kojie-hub.ts");
    expect(route).toContain('res.send(attachPiDesktopInstaller(pi1Script, target))');
    expect(route).toContain('dest: "standalone/scripts/install-pi-desktop-launcher.py"');
    expect(route).toContain('dest: "standalone/scripts/guardian-posse-pi-launcher.svg"');
    const builder = read("scripts/spiderclaw-pi/build-pentest-bundle.sh");
    expect(builder).toContain('cp "$SCRIPT_DIR/install-desktop-shortcut.sh" "$STAGE/"');
    expect(builder).toContain('cp "$REPO_ROOT/scripts/offline/install-pi-desktop-launcher.py" "$STAGE/"');
    expect(builder).toContain('cp "$REPO_ROOT/scripts/offline/guardian-posse-pi-launcher.svg" "$STAGE/"');
    const offline = read("scripts/offline/install.sh");
    expect(offline.indexOf('install-pi-desktop-launcher.py" install-auto')).toBeLessThan(
      offline.indexOf('if [ "$SKIP_START" = 1 ]'));
  });
});
