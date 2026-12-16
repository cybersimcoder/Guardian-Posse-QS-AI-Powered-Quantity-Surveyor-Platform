// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { JACOB_AREAS } from "@workspace/jacob-shell/areas";
import { InstallationStart } from "../InstallationStart";
import { hubSourceRepositoryUrl } from "@/lib/hubInstallationCopy";

afterEach(cleanup);

it("offers the canonical source and honest Hub/Pi directions without executing installers", () => {
  render(<InstallationStart onOpenAdvanced={vi.fn()} />);
  const source = screen.getByRole("link", { name: "View GitHub source" });
  expect(source.getAttribute("href")).toBe(hubSourceRepositoryUrl);
  expect(source.getAttribute("target")).toBe("_blank");
  expect(source.getAttribute("rel")).toBe("noopener noreferrer");
  expect(screen.getByText(/The same source and instructions are available to Jacob and Jill/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "role-specific Pi instructions" }).getAttribute("href")).toBe("#pi-installers");
  expect(document.getElementById("pi-installers")).toBe(screen.getByRole("region", { name: "Pi installers" }));
  expect(screen.getByText(/If the required approved bundle is unavailable, stop/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open the complete operator manual" }).getAttribute("href"))
    .toBe("/guardianposse-grid/field-toolkit/Guardian-Posse-Operator-Manual.html");
});

it("keeps one setup destination in shared agent navigation", () => {
  const links = JACOB_AREAS.flatMap(area => area.links).filter(link => link.href === "/full-hub-install");
  expect(links).toHaveLength(1);
  expect(links[0].label).toBe("Source, Hub & Pi setup");
});
