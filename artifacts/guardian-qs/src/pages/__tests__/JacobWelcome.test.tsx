// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AGENT_CHOICE_KEY, chooseAgent } from "@/lib/agent-choice";
import fs from "node:fs";
import path from "node:path";
import JacobWelcome from "../JacobWelcome";

beforeEach(() => { chooseAgent("jacob"); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); chooseAgent("jacob"); localStorage.clear(); });

describe("public Jacob welcome", () => {
  it("offers both agents below Overwatch with the same protected login destination", () => {
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    expect(screen.getByRole("heading", { name: "Jacob", level: 1 })).toBeTruthy();
    expect(screen.getByAltText("Jacob character")).toBeTruthy();
    expect(screen.getByAltText("Jill character")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Jill", level: 2 })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Jill workspace" })).toBeTruthy();
    expect(screen.queryByText("Sign-in is not connected yet.")).toBeNull();
    expect(screen.queryByText("Guardian Posse Cyber Pi2")).toBeNull();
    expect(screen.getByAltText("Guardian Posse eagle emblem")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "OVERWATCH", level: 2 })).toBeTruthy();
    expect(screen.getByText("Choose your agent")).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(2);
    for (const name of ["Choose Jacob", "Choose Jill"]) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe("/sign-in?next=%2Fjacob");
    }
    expect(document.title).toBe("Jacob");
    const overwatch = screen.getByRole("region", { name: "Guardian Posse Overwatch" });
    expect(overwatch.compareDocumentPosition(screen.getByRole("region", { name: "Jacob workspace" }))
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("retains the supplied deployment prefix on the login destination", () => {
    render(<JacobWelcome loginHref="/guardian-qs/sign-in?next=%2Fjacob" />);
    for (const name of ["Choose Jacob", "Choose Jill"]) {
      expect(screen.getByRole("link", { name }).getAttribute("href"))
        .toBe("/guardian-qs/sign-in?next=%2Fjacob");
    }
  });

  it("remembers Jill before handing off to the existing login", () => {
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    // Stop jsdom navigation after React's selection handler has run.
    document.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(screen.getByRole("link", { name: "Choose Jill" }));
    expect(localStorage.getItem(AGENT_CHOICE_KEY)).toBe("jill");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("explains blocked preference storage rather than silently dropping the selection", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Blocked"); });
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    expect(fireEvent.click(screen.getByRole("link", { name: "Choose Jill" }))).toBe(false);
    expect(screen.getByRole("alert").textContent).toContain("couldn’t save this agent choice");
    expect(screen.getByRole("link", { name: "Log in without saving a choice" }).getAttribute("href"))
      .toBe("/sign-in?next=%2Fjacob");
  });

  it("keeps the public introduction outside the unchanged workspace guard", () => {
    const app = fs.readFileSync(path.resolve(process.cwd(), "src/App.tsx"), "utf8");
    expect(app).toContain('return <JacobWelcome loginHref={`${basePath}/sign-in?next=%2Fjacob`} />;');
    expect(app).toContain('<Route path="/jacob" component={JacobEntry} />');
    expect(app).toContain("return <ClerkGate>{content}</ClerkGate>;");
    expect(app).toContain('if (isOfflineMode) return <Redirect to={`/jacob${window.location.search}${window.location.hash}`} />;');
    expect(app).toContain('if (normalizedAppPath(currentLocation) === "/")');
  });
});
