import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Router, useLocation } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { JacobHostProvider } from "@workspace/jacob-shell";
import Nav from "./Nav";
import { VerificationBar } from "./VerificationBar";
import { KOJIE_NAV_CATEGORIES } from "@/lib/navCategories";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Path() {
  const [path] = useLocation();
  return <output data-testid="current-path">{path}</output>;
}
function fixture(hosted = true) {
  const { hook } = memoryLocation({ path: "/" });
  const content = <section data-testid="workspace-scroll">
    <Nav /><VerificationBar /><Path />
  </section>;
  render(<Router hook={hook}>{hosted ? <JacobHostProvider>{content}</JacobHostProvider> : content}</Router>);
  if (hosted) fireEvent.click(screen.getByTestId("summary-jacob-domain-controls"));
  return screen.getByRole("button", { name: /^NUCLEAR$/ });
}

describe("engineering menu inside the unified workspace", () => {
  it("does not stack legacy sticky bars inside the workspace's scrolling controls", () => {
    fixture();
    expect(document.querySelector("nav.gp-navigation")!.classList.contains("sticky")).toBe(false);
    expect(screen.getByTestId("verification-bar").style.position).toBe("relative");
    expect(screen.getByTestId("verification-bar").style.top).toBe("");
  });

  it("preserves standalone sticky navigation", () => {
    fixture(false);
    expect(document.querySelector("nav.gp-navigation")!.classList.contains("sticky")).toBe(true);
    expect(screen.getByTestId("verification-bar").style.position).toBe("sticky");
  });

  it("positions the dropdown outside the contained controls and keeps its links clickable", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return { top: 64, bottom: this.tagName === "NAV" ? 180 : 100, left: 24, right: 120, width: 96, height: 36, x: 24, y: 64, toJSON() {} };
    });
    const trigger = fixture();
    fireEvent.click(trigger);
    const panel = screen.getByRole("region", { name: "NUCLEAR tools" });
    expect(panel.parentElement).toBe(document.body);
    expect(panel.style.top).toBe("186px");
    expect(panel.style.maxHeight).toContain("194px");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const tool = KOJIE_NAV_CATEGORIES.find(c => c.label === "NUCLEAR")!.tools.find(t => !("header" in t))!;
    const button = within(panel).getByText(tool.label, { exact: true }).closest("button")!;
    fireEvent.pointerDown(button);
    expect(screen.getByRole("region", { name: "NUCLEAR tools" })).toBeTruthy();
    fireEvent.click(button);
    expect(screen.queryByRole("region", { name: "NUCLEAR tools" })).toBeNull();
    expect(screen.getByTestId("current-path").textContent).toBe(tool.path);
  });

  it("allows menu scrolling but dismisses stale positioning when the nested workspace scrolls", () => {
    const trigger = fixture();
    fireEvent.click(trigger);
    const panel = screen.getByRole("region", { name: "NUCLEAR tools" });
    fireEvent.scroll(panel);
    expect(screen.getByRole("region", { name: "NUCLEAR tools" })).toBeTruthy();
    fireEvent.scroll(screen.getByTestId("workspace-scroll"));
    expect(screen.queryByRole("region", { name: "NUCLEAR tools" })).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("dismisses on outside touch, Escape, resize and keyboard collapse of domain controls", () => {
    const trigger = fixture();
    for (const dismiss of [
      () => fireEvent.pointerDown(document.body),
      () => fireEvent.keyDown(document, { key: "Escape" }),
      () => fireEvent.resize(window),
      () => {
        const details = screen.getByTestId("jacob-domain-controls");
        details.removeAttribute("open");
        fireEvent(details, new Event("toggle"));
      },
    ]) {
      fireEvent.click(trigger);
      expect(screen.getByRole("region", { name: "NUCLEAR tools" })).toBeTruthy();
      dismiss();
      expect(screen.queryByRole("region", { name: "NUCLEAR tools" })).toBeNull();
    }
  });
});
