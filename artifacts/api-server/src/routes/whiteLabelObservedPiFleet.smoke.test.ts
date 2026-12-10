import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  resolve(process.cwd(), "../sovereign-wl-composer/src/pages/pi-fleet.tsx"),
  "utf8",
);
const hccSource = readFileSync(resolve(process.cwd(), "src/routes/hcc.ts"), "utf8");

describe("White Label Pi evidence and workspace boundary", () => {
  it("uses owner-bound signed fleet receipts separately from legacy workspace operational presence", () => {
    expect(source).toContain("apiJson<SignedFleet>(source === 'hub-local'");
    expect(source).toContain("'/telemetry/signed-fleet/mine'");
    expect(source).toContain("'/telemetry/hub-local/signed-fleet/mine'");
    expect(source).toContain("legacy shared-bearer operational telemetry");
    expect(source).toContain("not a node-signed receipt");
    expect(source).toContain("authorized installation receipt feed");
    expect(source).toContain("lastReceivedAt");
    expect(source).toContain("lastIssuedAt");
  });

  it("preserves distinct Pi 1/Pi 2 roles and exposes unsupported Pi 3 owner binding", () => {
    expect(source).toContain("Pi 1 · Sovereign Pi");
    expect(source).toContain("Pi 2 · Pen Testing Pi");
    expect(source).toContain("Pi 3 · Dedicated SpiderClaw collector");
    expect(source).toContain("owner-bound adapter is unsupported here");
    expect(source).toContain("Dedicated Pi 3 SpiderClaw enrollment is unsupported");
  });

  it("authorizes each HCC workspace operation and binds dispatch, audit, and acknowledgement to its workspace", () => {
    expect(hccSource).toContain("requireWorkspaceAccess");
    expect(hccSource).toContain("workspace_superuser_required_for_command_dispatch");
    expect(hccSource).toContain("workspace_superuser_required_for_command_cancel");
    expect(hccSource).toContain("workspace_superuser_required_for_alert_ack");
    expect(hccSource).toContain("WHERE node_id = $1 AND wl_id = $2 AND arc_hmac_secret IS NOT NULL");
    expect(hccSource).toContain("issued_by");
    expect(hccSource).toContain("WHERE wl_id = $2");
    expect(hccSource).toContain("command_ack_state_changed");
    expect(hccSource).toContain("ack_sequence_replayed_or_out_of_order");
  });
});