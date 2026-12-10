// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ExistingMacUpgradePreparation, existingMacUpgradeChecklist } from "../ExistingMacUpgradePreparation";
import { InstallationStart } from "../InstallationStart";
import { gpjacobExistingMacUpgrade as profile, hubInstallCommands } from "@/lib/hubInstallationCopy";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("offers a preparation-only existing-Mac profile without native or API actions", () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  render(<ExistingMacUpgradePreparation />);
  expect(screen.getByRole("heading", { name: profile.title })).toBeTruthy();
  expect(screen.getAllByRole("listitem")).toHaveLength(profile.steps.length + profile.preserve.length);
  expect(screen.getByText(profile.authority)).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: /install|upgrade now|apply/i })).toBeNull();
});

it("downloads the same checklist and links to the canonical existing-Mac appendix", () => {
  render(<ExistingMacUpgradePreparation />);
  const download = screen.getByRole("link", { name: "Download upgrade checklist" });
  expect(download.getAttribute("download")).toBe("GPJacob-Existing-Mac-Upgrade-Checklist.txt");
  const text = decodeURIComponent(download.getAttribute("href")!.split(",").slice(1).join(","));
  expect(text).toBe(existingMacUpgradeChecklist());
  expect(text).toContain("PREPARATION_ONLY");
  for (const item of profile.preserve) expect(text).toContain(item);
  for (const step of profile.steps) expect(text).toContain(step.title);
  expect(text).not.toContain("--apply");
  expect(text).not.toContain("--backup-restore-confirmed");
  expect(text).not.toContain("-----BEGIN");
  expect(screen.getByRole("link", { name: "Open existing-Mac procedure" }).getAttribute("href"))
    .toBe(`/guardianposse-grid/field-toolkit/Guardian-Posse-Operator-Manual.html#${profile.manualAnchor}`);
});

it("defaults to the existing Hub and keeps fresh installation commands in the fresh-Mac choice", () => {
  render(<InstallationStart onOpenAdvanced={vi.fn()} />);
  expect(screen.getByRole("radio", { name: /^Existing Mac Hub/ }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByTestId("existing-mac-upgrade-preparation")).toBeTruthy();
  expect(screen.queryByText(hubInstallCommands.freshOnline)).toBeNull();
  expect(screen.queryByText(hubInstallCommands.migrateOnline)).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: /^Fresh Mac/ }));
  expect(screen.queryByTestId("existing-mac-upgrade-preparation")).toBeNull();
  expect(screen.getByText(hubInstallCommands.freshOnline)).toBeTruthy();
  expect(screen.queryByText(hubInstallCommands.migrateOnline)).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: /^Existing Mac Hub/ }));
  expect(screen.queryByText(hubInstallCommands.freshOnline)).toBeNull();
  expect(screen.getByTestId("existing-mac-upgrade-preparation")).toBeTruthy();
});

it("carries the choice to supporting downloads and retains it between Mac hardware selections", () => {
  render(<InstallationStart onOpenAdvanced={vi.fn()} macFlow={mode => <p data-testid="selected-download-mode">{mode}</p>} />);
  expect(screen.getByTestId("selected-download-mode").textContent).toBe("existing");
  fireEvent.click(screen.getByRole("radio", { name: /^Fresh Mac/ }));
  expect(screen.getByTestId("selected-download-mode").textContent).toBe("fresh");
  fireEvent.click(screen.getByRole("radio", { name: /^Mac mini/ }));
  expect(screen.getByRole("radio", { name: /^Fresh Mac/ }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByTestId("selected-download-mode").textContent).toBe("fresh");
});
