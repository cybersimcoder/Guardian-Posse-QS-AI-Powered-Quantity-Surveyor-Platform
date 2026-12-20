import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { JacobWorkspaceShell } from "@workspace/jacob-shell";
import { AGENT_CHOICE_KEY, chooseAgent, getAgentChoice, useAgentChoice } from "./agent-choice";

function Workspace() {
  const { agent, name, chooseAgent, error } = useAgentChoice();
  return <JacobWorkspaceShell agent={agent} agentArtwork="/jill.webp" onAgentChange={chooseAgent}>
    <h1>{name} workspace</h1>
    <input aria-label="Unfinished project note" defaultValue="Keep this work" />
    <button>Collect evidence</button>
    <button>Engineering tools</button>
    {error && <p role="status">{error}</p>}
  </JacobWorkspaceShell>;
}

beforeEach(() => { chooseAgent("jacob"); localStorage.clear(); });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  chooseAgent("jacob");
  localStorage.clear();
});

describe("agent appearance, not account identity", () => {
  it("defaults safely and remembers only a valid appearance choice", () => {
    localStorage.setItem(AGENT_CHOICE_KEY, "administrator");
    expect(getAgentChoice()).toBe("jacob");
    expect(chooseAgent("jill")).toBe(true);
    expect(getAgentChoice()).toBe("jill");
    expect(localStorage.length).toBe(1);
    expect(localStorage.getItem(AGENT_CHOICE_KEY)).toBe("jill");
    expect(chooseAgent("gp")).toBe(true);
    expect(getAgentChoice()).toBe("gp");
    expect(localStorage.getItem(AGENT_CHOICE_KEY)).toBe("gp");
  });

  it("switches the shared shell without remounting work or changing navigation and tools", () => {
    render(<Workspace />);
    const links = screen.getAllByRole("link").map((item) => item.getAttribute("href"));
    const buttons = screen.getAllByRole("button").map((item) => item.textContent);
    const note = screen.getByRole("textbox", { name: "Unfinished project note" });
    fireEvent.change(note, { target: { value: "Still reviewing" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Choose your agent" }), { target: { value: "jill" } });
    expect(screen.getByRole("heading", { name: "Jill workspace" })).toBeTruthy();
    expect(screen.getByTestId("jacob-shell").getAttribute("data-agent")).toBe("jill");
    expect(screen.getByTestId("link-jacob-home").textContent).toContain("Jill");
    expect(screen.getByTestId("link-jacob-home").querySelector("img")?.getAttribute("src")).toBe("/jill.webp");
    expect(screen.getByRole("textbox", { name: "Unfinished project note" })).toBe(note);
    expect((note as HTMLInputElement).value).toBe("Still reviewing");
    expect(screen.getAllByRole("link").map((item) => item.getAttribute("href"))).toEqual(links);
    expect(screen.getAllByRole("button").map((item) => item.textContent)).toEqual(buttons);
    fireEvent.change(screen.getByRole("combobox", { name: "Choose your agent" }), { target: { value: "gp" } });
    expect(screen.getByRole("heading", { name: "GP workspace" })).toBeTruthy();
    expect(screen.getByTestId("jacob-shell").getAttribute("data-agent")).toBe("gp");
    expect(screen.getByTestId("link-jacob-home").textContent).toContain("GP");
    expect(screen.getByTestId("link-jacob-home").querySelector("img")?.getAttribute("src")).toBe("/jill.webp");
    expect(screen.getByRole("textbox", { name: "Unfinished project note" })).toBe(note);
    expect((note as HTMLInputElement).value).toBe("Still reviewing");
    expect(screen.getAllByRole("link").map((item) => item.getAttribute("href"))).toEqual(links);
    expect(screen.getAllByRole("button").map((item) => item.textContent)).toEqual(buttons);
    fireEvent.change(screen.getByRole("combobox", { name: "Choose your agent" }), { target: { value: "jacob" } });
    expect(screen.getByRole("heading", { name: "Jacob workspace" })).toBeTruthy();
    expect((note as HTMLInputElement).value).toBe("Still reviewing");
  });

  it("restores the choice on remount, including a different tool page", () => {
    chooseAgent("gp");
    const view = render(<Workspace />);
    expect(screen.getByTestId("jacob-shell").getAttribute("data-agent")).toBe("gp");
    view.unmount();
    render(<Workspace />);
    expect(screen.getByRole("heading", { name: "GP workspace" })).toBeTruthy();
  });

  it("responds to another tab changing the appearance", () => {
    render(<Workspace />);
    localStorage.setItem(AGENT_CHOICE_KEY, "gp");
    fireEvent(window, new StorageEvent("storage", { key: AGENT_CHOICE_KEY, newValue: "gp" }));
    expect(screen.getByRole("heading", { name: "GP workspace" })).toBeTruthy();
  });

  it("keeps current work usable and discloses a failed preference save", () => {
    render(<Workspace />);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Blocked"); });
    fireEvent.change(screen.getByRole("combobox", { name: "Choose your agent" }), { target: { value: "jill" } });
    expect(screen.getByRole("heading", { name: "Jill workspace" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("lasts only until you reload");
    expect(screen.getByRole("button", { name: "Collect evidence" })).toBeTruthy();
  });
});
