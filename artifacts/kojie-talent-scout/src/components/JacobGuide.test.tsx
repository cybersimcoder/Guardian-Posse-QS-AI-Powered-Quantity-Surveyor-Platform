import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { JacobGuide } from "./JacobGuide";

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });
const mount = (owner: string | null = "synthetic-a@example.test") => render(<Router><JacobGuide key={owner} owner={owner} expanded route="/app/morning-brief" /></Router>);

describe("Jacob recruiting guide", () => {
  it("retains only manually marked progress across reloads for the same account", () => {
    const view = mount();
    const checkbox = screen.getByRole("checkbox", { name: "Mark Set your focus as reviewed" }) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    fireEvent.click(screen.getByRole("link", { name: "Open Scouts" }));
    expect(checkbox.checked).toBe(false);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    view.unmount();
    const second = mount();
    expect((screen.getByRole("checkbox", { name: "Mark Set your focus as reviewed" }) as HTMLInputElement).checked).toBe(true);
    second.unmount();
    mount("synthetic-b@example.test");
    expect((screen.getByRole("checkbox", { name: "Mark Set your focus as reviewed" }) as HTMLInputElement).checked).toBe(false);
  });

  it("remembers collapse and restores marks when the operator reopens the guide", () => {
    const view = mount();
    fireEvent.click(screen.getByRole("checkbox", { name: "Mark Find a good match as reviewed" }));
    fireEvent.click(screen.getByRole("button", { name: "Collapse guide" }));
    view.unmount();
    mount();
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show getting-started guide" }));
    expect((screen.getByRole("checkbox", { name: "Mark Find a good match as reviewed" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("link", { name: "Open Resume Vault" })).toBeTruthy();
  });

  it("reports blocked storage without losing the operator's current-visit mark", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("blocked"); });
    mount();
    fireEvent.click(screen.getByRole("checkbox", { name: "Mark Set your focus as reviewed" }));
    expect(screen.getByRole("status").textContent).toContain("could not be saved");
    expect((screen.getByRole("checkbox", { name: "Mark Set your focus as reviewed" }) as HTMLInputElement).checked).toBe(true);
  });

  it("handles malformed retained marks and clears them on cross-tab storage removal", () => {
    localStorage.setItem("jacob_ts_guide_v1:synthetic-a%40example.test", '{"marked":["not-a-step"],"collapsed":false}');
    mount();
    expect(screen.getAllByRole("checkbox").every(box => !(box as HTMLInputElement).checked)).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Mark Set your focus as reviewed" }));
    localStorage.clear();
    fireEvent(window, new StorageEvent("storage", { key: null }));
    expect(screen.getAllByRole("checkbox").every(box => !(box as HTMLInputElement).checked)).toBe(true);
  });
});
