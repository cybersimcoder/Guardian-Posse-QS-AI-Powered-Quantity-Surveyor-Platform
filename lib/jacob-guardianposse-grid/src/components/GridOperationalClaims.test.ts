import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("Grid operational handoffs", () => {
  const home = readFileSync("src/pages/Home.tsx", "utf8");
  const modal = readFileSync("src/components/DeploymentShowcaseModal.tsx", "utf8");

  it("does not advertise unverified installer pipelines or mark navigation as LIVE", () => {
    expect(home).not.toContain("curl -fsSL install.gpcybersecurity.com");
    expect(home).not.toContain('badge: "LIVE"');
    expect(home).not.toContain("Live Tools — Try Now");
    expect(modal).not.toContain("navigator.clipboard.writeText");
    expect(modal).toContain("No verified unattended installer");
  });
  it("routes native sibling-workspace navigation through the configured Hub handoff", () => {
    expect(home).toContain("<GridSiblingLink href={item.href}");
    const sibling = readFileSync("src/components/GridSiblingLink.tsx", "utf8");
    expect(sibling).toContain("normalizeQsHubOrigin");
    expect(sibling).toContain("installer-pi#pi-operations");
    expect(home).toContain("Open sibling workspaces through QS Hub");
    expect(modal).toContain('LOCAL_HUB_MODE ? `${BASE}installer-pi#pi-operations` : "/full-hub-install"');
  });
  it("does not misroute a project-specific MARSSIM workflow to generic telemetry", () => {
    expect(home).not.toContain('label: "MARSSIM Survey AI", href: "nuclear-telemetry"');
    expect(home).not.toContain('href: `${window?.location?.origin ?? ""}/autospec/`');
  });
});
