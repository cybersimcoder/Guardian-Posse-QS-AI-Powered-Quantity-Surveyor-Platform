import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { InstallationStart } from "./InstallationStart";
import contract from "../../../../config/hub-installation-contract.json";
import { hubInstallCommands, hubPlatformGuidance } from "@/lib/hubInstallationCopy";

afterEach(cleanup);
const setup = (adv = vi.fn()) => {
  render(<InstallationStart onOpenAdvanced={adv} />);
  return { adv };
};

describe("InstallationStart", () => {
  it("shows online and offline Mac commands by default", () => {
    setup();
    fireEvent.click(screen.getByRole("radio", { name: /Fresh Mac/ }));
    expect(screen.getByText(hubInstallCommands.freshOnline)).toBeTruthy();
    expect(screen.getByText(hubInstallCommands.prepareOffline)).toBeTruthy();
    expect(screen.getByText(hubInstallCommands.freshOffline)).toBeTruthy();
    expect(screen.getByText(hubInstallCommands.migrateOnline)).toBeTruthy();
    expect(screen.getByTestId("install-live-source").textContent).toContain("protected master");
    expect(screen.getByText(/A new folder on a working Mac/)).toBeTruthy();
    expect(screen.getByText(/this page does not install anything/)).toBeTruthy();
  });
  it("switches platforms with honest limits and no remote pipe", () => {
    const { container } = render(<InstallationStart onOpenAdvanced={() => {}} />);
    fireEvent.click(screen.getByRole("radio", { name: /Windows/ }));
    expect(screen.getByLabelText(hubPlatformGuidance.windows.steps[2].label).textContent)
      .toBe(hubPlatformGuidance.windows.steps[2].command);
    expect(screen.getByTestId("install-windows-guide").textContent).toContain("all --apply operations remain BLOCKED");
    expect(screen.getByText(/not an equivalent qualified Mac/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Linux/ }));
    expect(screen.getByTestId("install-linux-guide")).toBeTruthy();
    expect(container.textContent).not.toMatch(/\|\s*(ba)?sh/);
  });
  it("copies exact Windows backslashes and newlines without executing commands", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    setup();
    fireEvent.click(screen.getByRole("radio", { name: /Windows/ }));
    const command = hubPlatformGuidance.windows.steps[2].command;
    fireEvent.click(screen.getByRole("button", { name: `Copy command: ${command}` }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(command));
    expect(screen.getByText("Copied")).toBeTruthy();
    expect(command).toContain("'scripts\\offline\\prepare-windows-frontend.ps1'");
  });
  it("renders each platform's canonical instructions and preserved-state update limits", () => {
    setup();
    for (const [platform, guide] of Object.entries(hubPlatformGuidance)) {
      fireEvent.click(screen.getByRole("radio", { name: new RegExp(platform, "i") }));
      const section = screen.getByTestId(`install-${platform}-guide`);
      for (const text of [guide.summary, guide.prerequisites, guide.limitations, guide.update])
        expect(section.textContent).toContain(text);
      for (const step of guide.steps) {
        expect(screen.getByLabelText(step.label).textContent).toBe(step.command);
        expect(section.textContent).toContain(step.note);
      }
    }
    expect(screen.getByRole("link", { name: /canonical operator manual/ }).getAttribute("href"))
      .toBe("/guardianposse-grid/field-toolkit/Guardian-Posse-Operator-Manual.html");
  });
  it("keeps one complete manual prominent and available across every platform", () => {
    setup();
    const manual = screen.getByTestId("primary-operator-manual");
    expect(manual.textContent).toContain("GP-OPS-001");
    expect(manual.textContent).toContain("not additional installation sequences");
    const open = screen.getByRole("link", { name: "Open the complete operator manual" });
    const download = screen.getByRole("link", { name: /canonical operator manual/ });
    expect(open.getAttribute("href")).toBe(download.getAttribute("href"));
    expect(open.getAttribute("target")).toBe("_blank");
    expect(open.getAttribute("rel")).toContain("noopener");
    expect(download.hasAttribute("download")).toBe(true);
    for (const name of [/MacBook Pro/, /Mac mini/, /Windows/, /Linux/]) {
      fireEvent.click(screen.getByRole("radio", { name }));
      expect(screen.getAllByTestId("primary-operator-manual")).toHaveLength(1);
      expect(screen.getByRole("link", { name: "Open the complete operator manual" })).toBe(open);
    }
  });
  it("uses maintained role-specific Pi sources, not the legacy full-Pi-Hub download", () => {
    const { adv } = setup();
    for (const role of ["pi1", "pi2"] as const) {
      const link = screen.getByRole("link", { name: `Review maintained Pi ${role === "pi1" ? 1 : 2} source (online)` });
      expect(link.getAttribute("href")).toContain(contract.profiles[role].installer);
    }
    expect(screen.getByText(contract.profiles.pi1.installer)).toBeTruthy();
    expect(screen.getByText("sudo bash standalone/scripts/sovereignpi-standalone.sh --role pi1")).toBeTruthy();
    expect(screen.getByText(/MANIFEST.sha256/)).toBeTruthy();
    expect(screen.getByText(`sudo bash ${contract.profiles.pi2.installer}`)).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Download signed script/ })).toBeNull();
    fireEvent.click(screen.getByText("Advanced / Operations"));
    expect(adv).toHaveBeenCalled();
  });
  it("makes no readiness claims", () => {
    const { container } = render(<InstallationStart onOpenAdvanced={() => {}} />);
    expect(container.textContent).not.toMatch(/\bready\b|production[- ]ready|certified/i);
  });
  it("reports a blocked clipboard without an unhandled rejection", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Not permitted"));
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    setup();
    fireEvent.click(screen.getByRole("radio", { name: /Fresh Mac/ }));
    fireEvent.click(screen.getByRole("button", { name: `Copy command: ${hubInstallCommands.freshOnline}` }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("copy it manually"));
  });
});
