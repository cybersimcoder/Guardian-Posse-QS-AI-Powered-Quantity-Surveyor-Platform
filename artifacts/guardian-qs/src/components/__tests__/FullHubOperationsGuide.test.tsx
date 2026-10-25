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
  for (const f of ["hub-workflow.mjs", "hub-installation-contract.json", "HUB-INSTALLATION-RUNBOOK.md"])
    expect(hrefs).toContain("/guardianposse-grid/field-toolkit/" + f);
  expect(section().textContent).toContain("does not install, restart, enroll, scan or certify");
  expect(section().textContent).toContain("--profile hub-and-pis");
});
it("is plan-first with no execute, hash or curl-pipe-shell", () => {
  render(<FullHubOperationsGuide />);
  const t = section().textContent ?? "";
  expect(t).toContain("plan --action install --root /absolute/checkout --profile");
  expect(t).toContain("http://127.0.0.1:18080/api");
  expect(t).not.toMatch(/--execute|--approve|sha256[= ]/i);
  expect(t).not.toMatch(/(curl|wget)[^\n]*\|\s*(ba|z)?sh/);
  expect(t).toContain("exact hash approval");
});
