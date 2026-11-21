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
  it("introduces the network agent and links to evaluation and limitations", () => {
    renderProduct();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/SpiderClaw Standalone.*Your Network Agent/i);
    for (const [label, id, heading] of [
      ["View evaluation kit", "evaluation-kit", "Generic Linux Kit: Evaluation Only"],
      ["Read limitations", "limitations", "Honest Disclosure & Limitations"],
    ]) {
      expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", `#${id}`);
      expect(document.getElementById(id)).toContainElement(screen.getByRole("heading", { name: heading }));
    }
  });

  it("distinguishes the unsigned generic evaluation kit from the unavailable accepted Pi3 release", () => {
    const page = renderProduct();

    expect(page).toMatch(/Unsigned Evaluation Kit/i);
    expect(page).toMatch(/accepted native production release is not available/i);
    expect(page).toMatch(/not accepted Pi3 media/i);
    expect(page).toMatch(/same-location SHA-256 sidecar.*does not authenticate a publisher/i);
  });

  it("preserves all five physical-host diagnostic roles and their pinned read-only helper", () => {
    const page = renderProduct();

    for (const role of ["machub", "pi1", "pi2", "spiderclaw-pi", "c2edge"]) {
      expect(page).toContain(`--role ${role} --expected-commit 3443b37908335e0e350aa75eac9dcc24de3dbf38`);
    }
    expect(page).toMatch(/GitHub authentication and repository authorization are required/i);
    expect(page).toMatch(/helper derives its source root from its script location; it has no --source-root argument/i);
    expect(page).toMatch(/Each report intentionally returns NOT_RELEASE_READY/i);
    expect(page).toMatch(/signed-release\/hardware acceptance and agent-governance evidence blocked/i);
    expect(page).toMatch(/exit code 2 is that gate, not a failed install/i);
    expect(page).toMatch(/this public page's current edits are not represented by the pin/i);
  });

  it("protects the current Pi1 identity and limits Pi2 to approved passive scope", () => {
    const page = renderProduct();

    expect(page).toMatch(/do not run the legacy standalone Pi1 reinstall/i);
    expect(page).toMatch(/may remove installed \/opt\/spiderclaw contents/i);
    expect(page).toMatch(/active testing still requires current, scoped, time-bounded, technique-specific authorization/i);
    expect(page).toMatch(/install-pentest-pi\.sh mutates the host and is not a dry-run/i);
    expect(page).toMatch(/new, fresh, dedicated ARM64 SpiderClaw collector/i);
  });

  it("requires owner-bound actions, terminal receipts, and reviewed compliance mappings", () => {
    const page = renderProduct();

    expect(page).toMatch(/White-label governance is required for every role/i);
    expect(page).toMatch(/verified actor\/node identity, current bounded authority, applicable policy, and explicit human approval/i);
    expect(page).toMatch(/completed, denied, failed, expired, or interrupted/i);
    expect(page).toMatch(/versioned mapping basis and human review state/i);
    expect(page).toMatch(/unsupported adapters.*remain visible as NOT_READY/i);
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
    expect(page).toMatch(/--verify-install is an installed-file check, not a readiness probe/i);
    expect(page).toMatch(/signed: false/i);
  });
});
