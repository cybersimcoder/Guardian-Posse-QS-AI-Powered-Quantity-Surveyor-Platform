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
  it("leads with the approved purpose and offers both agents with the same protected login destination", () => {
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    expect(screen.getByRole("heading", { name: "Turn complex work into clear, traceable workflows", level: 1 })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Jacob", level: 2 })).toBeTruthy();
    expect(screen.getByAltText("Jacob character")).toBeTruthy();
    expect(screen.getByAltText("Jill character")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Jill", level: 2 })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Jill workspace" })).toBeTruthy();
    expect(screen.queryByText("Sign-in is not connected yet.")).toBeNull();
    expect(screen.queryByText("Guardian Posse Cyber Pi2")).toBeNull();
    expect(screen.getByAltText("Guardian Posse eagle emblem")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "OVERWATCH", level: 2 })).toBeTruthy();
    for (const name of ["Choose Jacob", "Choose Jill", "Try in browser", "Log in", "Log in to evaluate"]) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe("/sign-in?next=%2Fjacob");
    }
    expect(screen.getByRole("link", { name: "Desktop options" }).getAttribute("href")).toBe("#desktop");
    expect(screen.getByRole("link", { name: "Review desktop status and scripts" }).getAttribute("href")).toBe("/lsoa-desktop-agent/");
    expect(screen.getByRole("link", { name: "operator manual" }).getAttribute("href")).toBe("/full-hub-install");
    expect(screen.getByRole("link", { name: "Request an assisted preview" }).getAttribute("href")).toMatch(/^mailto:kojie@guardianposse\.com\?/);
    for (const link of screen.getAllByRole("link")) {
      expect(link.getAttribute("href")).not.toMatch(/localhost|replit\.dev|\.(sh|ps1|dmg|exe|pkg)$/);
    }
    expect(document.title).toBe("Jacob");
    const overwatch = screen.getByRole("region", { name: "Guardian Posse Overwatch" });
    expect(overwatch.compareDocumentPosition(screen.getByRole("region", { name: "Jacob workspace" }))
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("states desktop release status truthfully without promising installs or free access", () => {
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("approved account");
    expect(text).toContain("Candidate · not yet released");
    expect(text).toContain("do not install or start the Jacob app");
    expect(text).toContain("is not qualified");
    expect(text).toContain("Humans keep authority");
    expect(text).not.toMatch(/free trial|instant access|certified|CUI|notarized and released/i);
    expect(localStorage.getItem(AGENT_CHOICE_KEY)).toBeNull();
    document.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(screen.getByRole("link", { name: "Try in browser" }));
    // Try in browser respects the current preference rather than choosing one.
    expect(localStorage.getItem(AGENT_CHOICE_KEY)).toBeNull();
  });

  it("retains the supplied deployment prefix on the login destination", () => {
    render(<JacobWelcome loginHref="/guardian-qs/sign-in?next=%2Fjacob" />);
    for (const name of ["Choose Jacob", "Choose Jill"]) {
      expect(screen.getByRole("link", { name }).getAttribute("href"))
        .toBe("/guardian-qs/sign-in?next=%2Fjacob");
    }
    expect(screen.getByRole("link", { name: "Try in browser" }).getAttribute("href")).toBe("/guardian-qs/sign-in?next=%2Fjacob");
    expect(screen.getByRole("link", { name: "Review desktop status and scripts" }).getAttribute("href")).toBe("/guardian-qs/lsoa-desktop-agent/");
    expect(screen.getByRole("link", { name: "operator manual" }).getAttribute("href")).toBe("/guardian-qs/full-hub-install");
    expect(screen.getByRole("link", { name: "Terms & privacy" }).getAttribute("href")).toBe("/guardian-qs/legal");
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
