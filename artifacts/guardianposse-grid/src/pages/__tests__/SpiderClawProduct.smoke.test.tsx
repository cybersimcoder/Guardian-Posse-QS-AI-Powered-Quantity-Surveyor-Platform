import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import SpiderClawProduct from "../SpiderClawProduct";

afterEach(cleanup);

const renderProduct = () => {
  render(<SpiderClawProduct />);
  return document.body.textContent ?? "";
};

describe("SpiderClaw Standalone product page", () => {
  it("introduces the network agent with capability-led copy and useful links", () => {
    renderProduct();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/SpiderClaw Standalone.*Your Network Agent/i);
    for (const [label, id, heading] of [
      ["View evaluation kit", "evaluation-kit", "Start Your Linux Evaluation"],
      ["How it works", "limitations", "Your Team Stays in Control"],
    ]) {
      expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", `#${id}`);
      expect(document.getElementById(id)).toContainElement(screen.getByRole("heading", { name: heading }));
    }
  });

  it("keeps evaluation status and signature requirements clear", () => {
    const page = renderProduct();

    expect(page).toMatch(/Unsigned Evaluation Kit/i);
    expect(page).toMatch(/Pi3 production acceptance is pending/i);
    expect(page).toMatch(/Pi-role releases follow their own acceptance path/i);
    expect(page).toMatch(/Publisher authenticity requires an independently trusted signature/i);
    expect(page).toMatch(/this evaluation kit is supplied unsigned/i);
    expect(page).not.toMatch(/No Compliance Claims|No Automatic Findings|Honest Disclosure & Limitations|Adaptability Hedge/i);
  });

  it("preserves all five physical-host diagnostic roles and their pinned read-only helper", () => {
    const page = renderProduct();

    for (const role of ["machub", "pi1", "pi2", "spiderclaw-pi", "c2edge"]) {
      expect(page).toContain(`--role ${role} --expected-commit 3443b37908335e0e350aa75eac9dcc24de3dbf38`);
    }
    expect(page).toMatch(/Authorized repository members/i);
    expect(page).toMatch(/helper derives its source root from its script location/i);
    expect(page).toMatch(/Reports return NOT_RELEASE_READY and exit code 2/i);
    expect(page).toMatch(/separate signed-release, hardware and agent-governance acceptance/i);
    expect(page).toMatch(/current page copy and signed runtime releases have separate provenance/i);
  });

  it("protects the current Pi1 identity and limits Pi2 to approved passive scope", () => {
    const page = renderProduct();

    expect(page).toMatch(/Preserve Pi1’s Sovereign identity and installed \/opt\/spiderclaw state/i);
    expect(page).toMatch(/legacy standalone reinstall can remove those files/i);
    expect(page).toMatch(/active testing requires current, scoped, time-bounded, technique-specific authorization/i);
    expect(page).toMatch(/install-pentest-pi\.sh as a host-changing installer/i);
    expect(page).toMatch(/fresh dedicated ARM64 collector with its own credentials and qualified native release/i);
  });

  it("requires owner-bound actions, terminal receipts, and reviewed compliance mappings", () => {
    const page = renderProduct();

    expect(page).toMatch(/White-label governance is required for every role/i);
    expect(page).toMatch(/verified actor\/node identity, current bounded authority, applicable policy, and explicit human approval/i);
    expect(page).toMatch(/completed, denied, failed, expired, or interrupted/i);
    expect(page).toMatch(/versioned mapping basis and human review state/i);
    expect(page).toMatch(/Gaps in adapters, approved mappings, signatures or terminal receipts remain NOT_READY/i);
    expect(page).toMatch(/authorized assessors make compliance, certification and ATO decisions/i);
  });

  it("offers the real kit and sidecar URLs with checksum-first, inspect-before-execute commands", () => {
    const page = renderProduct();

    expect(screen.getByRole("link", { name: /Download Kit/i })).toHaveAttribute(
      "href",
      "/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit",
    );
    expect(screen.getByRole("link", { name: /Download Checksum/i })).toHaveAttribute(
      "href",
      "/guardianposse-grid/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit.sha256",
    );
    expect(page).toContain("sha256sum -c spiderclaw-install-kit-1.0.0.tar.gz.sha256");
    expect(page).toContain("sha256sum -c spiderclaw-1.0.0-linux.tar.gz.sha256");
    expect(page).toContain("bash install-spiderclaw.sh --dry-run");
    expect(page).not.toMatch(/curl\b[^\n]*\|\s*(?:sudo\s+)?(?:ba)?sh\b/i);
  });

  it("documents real installer prerequisites, collision stop conditions, and separate readiness evidence", () => {
    const page = renderProduct();

    expect(page).toMatch(/systemd and Node\.js 20\+/i);
    expect(page).toMatch(/free port 8080/i);
    expect(page).toContain("systemctl list-unit-files spiderclaw.service");
    expect(page).toContain("sudo ss -ltnp 'sport = :8080'");
    expect(page).toContain("sudo bash install-spiderclaw.sh --model llama3.2:3b");
    expect(page).toContain("sudo /opt/spiderclaw-package/current/runtime/service/servicectl.sh status");
    expect(page).toMatch(/--verify-install checks installed file integrity/i);
    expect(page).toMatch(/service status command checks runtime health/i);
    expect(page).toMatch(/signed: false/i);
  });

  it("keeps detailed host guidance and commands collapsed by default", () => {
    renderProduct();

    for (const label of ["Host roles & operator guide", "Evaluation setup & commands"]) {
      const summary = screen.getByText(label);
      expect(summary.tagName).toBe("SUMMARY");
      expect(summary.closest("details")).not.toHaveAttribute("open");
    }
    expect(screen.getByText("Local diagnostics. Clear evidence. Operator-led control.").closest("details")).toBeNull();
    const planLink = screen.getByRole("link", { name: "Plan Your Deployment" });
    expect(planLink.closest("details")).toBeNull();
    expect(planLink.getAttribute("href")).toBe("/contact");
  });
});
