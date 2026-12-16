import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Jill } from "../src/components/mockups/jill-workspace/Jill";
import { Workspace } from "../src/components/mockups/jill-workspace/Workspace";

let request: ReturnType<typeof vi.fn>;
let scroll: ReturnType<typeof vi.fn>;

beforeEach(() => {
  request = vi.fn(() => { throw new Error("A design preview must not call an API."); });
  scroll = vi.fn();
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  Element.prototype.scrollIntoView = scroll;
});

afterEach(() => {
  expect(request).not.toHaveBeenCalled();
  cleanup();
  vi.unstubAllGlobals();
});

describe("Jill's landing character and local workspace", () => {
  it("shows Jill's own character on her landing and keeps login explicitly disconnected", () => {
    render(<Jill />);
    const character = screen.getByRole("img", { name: /Jill, a friendly field-engineering robot/ });
    expect(character.getAttribute("src")).toContain("jill-companion.webp");
    expect(screen.getByRole("img", { name: /Original Guardian Posse eagle/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(screen.getByRole("dialog").textContent).toContain("Sign-in is not connected");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Log in" }));
  });

  it("shows the character again on the project landing with truthful sample status", () => {
    render(<Workspace />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("North Ridge Field Upgrade");
    expect(screen.getByRole("img", { name: "Jill, your field-work companion" })).toBeTruthy();
    expect(screen.getByRole("note").textContent).toContain("Sample data · resets on reload");
    expect(screen.getByText("0 of 4 sample items reviewed here")).toBeTruthy();
  });

  it("searches and filters engineering and evidence tool areas without launching them", () => {
    render(<Workspace />);
    fireEvent.change(screen.getByRole("textbox", { name: "Search tool areas" }), { target: { value: "CMMC" } });
    expect(screen.queryByRole("button", { name: /Engineering calculators/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /CMMC evidence preparation/ }));
    expect(screen.getByRole("region", { name: "CMMC evidence preparation details" }).textContent)
      .toContain("Selecting this card only opens this local explanation");
    fireEvent.click(screen.getByRole("button", { name: "Clear tool search" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Filter tool areas" })).getByRole("button", { name: "Engineering" }));
    expect(screen.getByRole("button", { name: /Engineering calculators/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /CMMC evidence preparation/ })).toBeNull();
  });

  it("updates evidence marks, filters, review flags and activity together", () => {
    render(<Workspace />);
    fireEvent.click(screen.getByRole("button", { name: "Mark reviewed here" }));
    expect(screen.getByText("1 of 4 sample items reviewed here")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Flag for human review" }));
    expect(screen.getByRole("button", { name: "Remove human-review flag" })).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Filter sample evidence" }), { target: { value: "Reviewed here" } });
    expect(screen.getByRole("button", { name: /Panel layout · Rev C/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Walkdown note · Area B/ })).toBeNull();
    const detail = screen.getByRole("complementary", { name: "Selected sample evidence details" });
    expect(detail.textContent).toContain("not an approval, finding, or compliance conclusion");
    expect(screen.getByText(/Marked as reviewed in this preview · Panel layout/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Undo preview mark" }));
    expect(screen.getByText("No sample items match")).toBeTruthy();
    expect(screen.getByText("0 of 4 sample items reviewed here")).toBeTruthy();
  });

  it("keeps each project's review and checklist state separate and clears stale filters", () => {
    render(<Workspace />);
    fireEvent.click(screen.getByRole("button", { name: "Mark reviewed here" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Confirm the approved drawing excerpt" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Search sample evidence" }), { target: { value: "Panel layout" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Filter sample evidence" }), { target: { value: "Reviewed here" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Switch project" }), { target: { value: "cedar" } });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Cedar Point Dose Assessment");
    expect(screen.getByRole("button", { name: /Survey plan · Area 2/ })).toBeTruthy();
    expect(screen.getByText("0 of 4 sample items reviewed here")).toBeTruthy();
    expect((screen.getByRole("checkbox", { name: "Select the approved sample survey input" }) as HTMLInputElement).checked).toBe(false);
    fireEvent.change(screen.getByRole("combobox", { name: "Switch project" }), { target: { value: "ridge" } });
    expect(screen.getByText("1 of 4 sample items reviewed here")).toBeTruthy();
    expect((screen.getByRole("checkbox", { name: "Confirm the approved drawing excerpt" }) as HTMLInputElement).checked).toBe(true);
  });

  it("can reset sample work and returns fresh defaults after remounting", () => {
    const view = render(<Workspace />);
    fireEvent.click(screen.getByRole("button", { name: "Mark reviewed here" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Confirm the approved drawing excerpt" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset preview activity and review state" }));
    expect(screen.getByText("0 of 4 sample items reviewed here")).toBeTruthy();
    expect((screen.getByRole("checkbox", { name: "Confirm the approved drawing excerpt" }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Mark reviewed here" }));
    view.unmount();
    render(<Workspace />);
    expect(screen.getByText("0 of 4 sample items reviewed here")).toBeTruthy();
  });

  it("labels Jill's guidance as a fixed example and respects reduced-motion navigation", () => {
    render(<Workspace />);
    fireEvent.click(screen.getByRole("button", { name: "Open workspace navigation" }));
    expect(screen.getByRole("button", { name: "Close workspace navigation" }).getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Evidence review" }));
    expect(scroll).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
    expect(screen.getByRole("button", { name: "Open workspace navigation" }).getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: /Show a preview suggestion/ }));
    expect(screen.getByRole("status").textContent).toContain("Deterministic example · not generated advice");
  });
});
