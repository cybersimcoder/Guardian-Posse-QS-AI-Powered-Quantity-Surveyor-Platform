import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { JacobHostProvider } from "@workspace/jacob-shell";
import Nav from "./Nav";
import { VerificationBar } from "./VerificationBar";

afterEach(cleanup);

function mount(hosted = true) {
  const { hook } = memoryLocation({ path: "/" });
  const content = <Router hook={hook}><Nav /><VerificationBar /></Router>;
  return render(hosted ? <JacobHostProvider><div className="jws">{content}</div></JacobHostProvider> : content);
}

function openCategory() {
  fireEvent.click(screen.getByRole("button", { name: /^NUCLEAR$/ }));
  return screen.getByTestId("kojie-category-dropdown");
}

it("does not stack standalone sticky bars inside Jacob", () => {
  mount();
  const nav = document.querySelector("nav.gp-navigation")!;
  expect(nav.classList.contains("sticky")).toBe(false);
  expect(screen.getByTestId("verification-bar").style.position).toBe("relative");
  expect(screen.getByTestId("verification-bar").style.top).toBe("");
});

it("preserves the standalone sticky navigation", () => {
  mount(false);
  expect(document.querySelector("nav.gp-navigation")!.classList.contains("sticky")).toBe(true);
  expect(screen.getByTestId("verification-bar").style.position).toBe("sticky");
});

it("renders the embedded dropdown outside the clipped controls and keeps clicks inside usable", () => {
  mount();
  const panel = openCategory();
  expect(panel.parentElement?.classList.contains("jws")).toBe(true);
  expect(panel.closest(".jws-tool-controls__body")).toBeNull();
  fireEvent.pointerDown(panel);
  expect(screen.getByTestId("kojie-category-dropdown")).toBe(panel);
  fireEvent.scroll(panel);
  expect(screen.getByTestId("kojie-category-dropdown")).toBe(panel);
  fireEvent.pointerDown(document.body);
  expect(screen.queryByTestId("kojie-category-dropdown")).toBeNull();
});

it("dismisses a menu on ancestor scrolling, resizing and Escape instead of leaving it stuck", () => {
  mount();
  openCategory();
  fireEvent.scroll(screen.getByTestId("jacob-domain-controls"));
  expect(screen.queryByTestId("kojie-category-dropdown")).toBeNull();
  openCategory();
  fireEvent.resize(window);
  expect(screen.queryByTestId("kojie-category-dropdown")).toBeNull();
  openCategory();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByTestId("kojie-category-dropdown")).toBeNull();
});

it("also dismisses the portaled dropdown when Engineering controls are collapsed by keyboard", () => {
  mount();
  const controls = screen.getByTestId("jacob-domain-controls") as HTMLDetailsElement;
  controls.open = true;
  openCategory();
  controls.open = false;
  fireEvent(controls, new Event("toggle"));
  expect(screen.queryByTestId("kojie-category-dropdown")).toBeNull();
});
