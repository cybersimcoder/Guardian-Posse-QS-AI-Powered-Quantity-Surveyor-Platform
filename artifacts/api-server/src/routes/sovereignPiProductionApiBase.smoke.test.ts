import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./kojie-hub.ts", import.meta.url), "utf8");

describe("FPE and PenTest SovereignPi production API routing", () => {
  it("restarts the updated FPE service and checks only post-restart telemetry", () => {
    const start = source.indexOf("sudo systemctl daemon-reload", source.indexOf('target === "fpe-harvest-pi"'));
    const end = source.indexOf('echo "  ✓ Production telemetry accepted', start);
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const startup = source.slice(start, end);
    expect(startup).not.toContain("sudo systemctl enable --now");
    expect(startup).toContain("sudo systemctl restart gp-fpe-harvest");
    expect(startup).toContain('--since "$_TELEMETRY_SINCE"');

    const stubs = `
set -euo pipefail
RESTARTED=0
date() { printf '%s\\n' '2026-10-05 13:45:00.000000'; }
sleep() { :; }
sudo() {
  if [ "$1" = systemctl ]; then
    if [ "$2" = restart ]; then
      [ "\${FAIL_RESTART:-0}" = 0 ] || return 17
      RESTARTED=1
    fi
    return 0
  fi
  if [ "$1" = journalctl ]; then
    [ "$RESTARTED" = 1 ] || return 18
    case "$*" in
      *"--since 2026-10-05 13:45:00.000000"*)
        [ "\${ACCEPTED:-1}" = 1 ] && echo 'telemetry:accepted'
        return 0 ;;
      *"-n 20"*) return 0 ;;
      *) echo 'stale telemetry:accepted'; return 19 ;;
    esac
  fi
  return 20
}
`;
    const run = (options: string) => spawnSync("bash", ["-c", stubs + options + "\n" + startup], { encoding: "utf8" });
    expect(run("").status).toBe(0);
    const rejected = run("ACCEPTED=0");
    expect(rejected.status).toBe(1);
    expect(rejected.stderr).toContain("production telemetry was not accepted");
    expect(run("FAIL_RESTART=1").status).toBe(17);
  });

  it("uses the artifact prefix only for Replit development domains", () => {
    const fpeStart = source.indexOf('target === "fpe-harvest-pi"');
    const ptexStart = source.indexOf('target === "pentest-pi-elite"');
    const nextTarget = source.indexOf('target === "pcm-signal-pi"', ptexStart);
    const fpe = source.slice(fpeStart, ptexStart);
    const ptex = source.slice(ptexStart, nextTarget);

    for (const installer of [fpe, ptex]) {
      expect(installer).toContain("replit\\\\.dev");
      expect(installer).toContain('/api-server');
      expect(installer).toContain('GP_BASE.replace(/\\\\/+$/, "")');
      expect(installer).toContain("fetch(\\`\\${API_BASE}\\${path}\\`");
      expect(installer).toContain('\\${GP_API_BASE}/api/pi-telemetry/heartbeat');
      expect(installer).toContain("telemetry:\\${accepted ? \"accepted\" : \"failed\"}");
      expect(installer).toContain("production telemetry was not accepted");
      expect(installer).toContain("journalctl -u gp-");
    }
  });
});