// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import contract from "../../../../../config/hub-installation-contract.json";
import { FullHubOperationsGuide } from "../FullHubOperationsGuide";

afterEach(cleanup);
const section = () => screen.getByTestId("hub-consolidated-workflow");

it("renders contract phases and profiles", () => {
  render(<FullHubOperationsGuide />);
  for (const p of contract.phases) expect(screen.getByTestId("hub-workflow-phases").textContent).toContain(p.title);
  const keys = Object.keys(contract.profiles) as (keyof typeof contract.profiles)[];
  for (const k of keys) {
    fireEvent.click(screen.getByRole("button", { name: contract.profiles[k].label }));
    expect(screen.getByTestId("hub-profile-detail").textContent).toContain(contract.profiles[k].description);
    expect(section().textContent).toContain(`--profile ${k} --json`);
  }
});
it("links downloads and states read-only boundaries", () => {
  render(<FullHubOperationsGuide />);
  const hrefs = screen.getAllByRole("link").map(a => a.getAttribute("href"));
  for (const f of ["hub-workflow.mjs", "hub-installation-contract.json", "HUB-INSTALLATION-RUNBOOK.md", "DATA-CENTER-PCM-PATHS.md"])
    expect(hrefs).toContain("/guardianposse-grid/field-toolkit/" + f);
  expect(section().textContent).toContain("does not install, restart, enroll, scan or certify");
  expect(section().textContent).toContain("--profile hub-and-pis");
});
it("is plan-first with no execute, hash or curl-pipe-shell", () => {
  render(<FullHubOperationsGuide />);
  const t = section().textContent ?? "";
  expect(t).toContain('plan --action install --root "$GP_SOURCE_ROOT" --profile');
  expect(t).toContain("GP_API_URL:?Use the commissioned API URL");
  expect(t).not.toContain("/absolute/checkout");
  expect(t).toContain("Automatic Mac profile");
  expect(t).not.toMatch(/--execute|--approve|sha256[= ]/i);
  expect(t).not.toMatch(/(curl|wget)[^\n]*\|\s*(ba|z)?sh/);
  expect(t).toContain("exact hash approval");
});
it("offers the offline data-center profile without requiring Pi 2 or an unsupported install action", () => {
  render(<FullHubOperationsGuide />);
  fireEvent.click(screen.getByRole("button",{name:contract.profiles["data-center-testbed"].label}));
  expect(screen.getByTestId("hub-profile-detail").textContent).toContain("Pi 2 is optional");
  expect(screen.getByTestId("hub-profile-detail").textContent).toContain("Path C selected");
  expect(screen.getByTestId("hub-profile-detail").textContent).toContain("data-center-controlled-stream");
  expect(screen.getByTestId("hub-profile-detail").textContent).not.toContain("data-center-mirror-and-test-path");
  expect(section().textContent).toContain("--profile data-center-testbed --json");
  expect(section().textContent).toContain("does not offer an installation action");
  expect(section().textContent).not.toContain("plan --action install");
});
