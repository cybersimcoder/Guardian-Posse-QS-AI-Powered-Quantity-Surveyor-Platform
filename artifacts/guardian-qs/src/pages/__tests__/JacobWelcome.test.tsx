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
  it("leads with agent choice and keeps both agents on the protected login destination", () => {
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    expect(screen.getByRole("heading", { name: "Choose your agent", level: 1 })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Jacob", level: 2 })).toBeTruthy();
    expect(screen.getByText("Nuclear Tools and CMMC Readiness")).toBeTruthy();
    expect(screen.getByAltText("Jacob character")).toBeTruthy();
    expect(screen.getByAltText("GP character")).toBeTruthy();
    expect(screen.getByAltText("Jill character")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Jill", level: 2 })).toBeTruthy();
    expect(screen.getByText("Networking and Cybersecurity")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Jill workspace" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "GP", level: 2 })).toBeTruthy();
    expect(screen.getByText("Cloud · Compression, GP_RTOS & PCM")).toBeTruthy();
    expect(screen.getByRole("region", { name: "GP cloud workspace" })).toBeTruthy();
    expect(screen.queryByText("Sign-in is not connected yet.")).toBeNull();
    expect(screen.queryByText("Guardian Posse Cyber Pi2")).toBeNull();
    expect(screen.getByAltText("Guardian Posse eagle emblem")).toBeTruthy();
    expect(screen.queryByText("OVERWATCH")).toBeNull();
    expect(screen.getByText("guardianposse.com")).toBeTruthy();
    expect(screen.getByText("Guardian Posse Software")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Primary navigation" })).toBeTruthy();
    expect(screen.getByText("SDVOSB · Russellville, AR")).toBeTruthy();
    for (const name of ["Choose Jacob", "Choose Jill", "Choose GP", "Log in"]) {
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe("/sign-in?next=%2Fjacob");
    }
    expect(screen.getByRole("link", { name: "Desktop options" }).getAttribute("href")).toBe("/lsoa-desktop-agent/");
    expect(screen.getByTestId("link-install-desktop-windows").getAttribute("href")).toBe("/lsoa-desktop-agent/?platform=windows#install");
    expect(screen.getByTestId("link-install-desktop-macos").getAttribute("href")).toBe("/lsoa-desktop-agent/?platform=macos#install");
    expect(screen.getByTestId("link-install-desktop-linux").getAttribute("href")).toBe("/lsoa-desktop-agent/?platform=linux#install");
    expect(screen.getByTestId("link-install-gpjacob-hub").getAttribute("href")).toBe("/full-hub-install?platform=macos");
    for (const link of screen.getAllByRole("link")) {
      expect(link.getAttribute("href")).not.toMatch(/localhost|replit\.dev|\.(sh|ps1|dmg|exe|pkg)$/);
    }
    expect(document.title).toBe("Jacob");
    const brand = screen.getByRole("region", { name: "Guardian Posse Software" });
    expect(brand.compareDocumentPosition(screen.getByRole("region", { name: "Jacob workspace" }))
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the page simple without promising installs or automatic access", () => {
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    const text = document.body.textContent ?? "";
    expect(screen.queryByRole("heading", { name: "Assisted Mac preview" })).toBeNull();
    expect(screen.queryByRole("list", { name: "What Jacob helps with" })).toBeNull();
    expect(text).not.toContain("Turn complex work into clear, traceable workflows");
    expect(text).not.toMatch(/free trial|instant access|certified|CUI|notarized and released/i);
    expect(localStorage.getItem(AGENT_CHOICE_KEY)).toBeNull();
    document.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(screen.getByRole("link", { name: "Log in" }));
    // Direct login respects the current preference rather than choosing one.
    expect(localStorage.getItem(AGENT_CHOICE_KEY)).toBeNull();
  });

  it("retains the supplied deployment prefix on the login destination", () => {
    render(<JacobWelcome loginHref="/guardian-qs/sign-in?next=%2Fjacob" />);
    for (const name of ["Choose Jacob", "Choose Jill"]) {
      expect(screen.getByRole("link", { name }).getAttribute("href"))
        .toBe("/guardian-qs/sign-in?next=%2Fjacob");
    }
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href")).toBe("/guardian-qs/sign-in?next=%2Fjacob");
    expect(screen.getByRole("link", { name: "Desktop options" }).getAttribute("href")).toBe("/guardian-qs/lsoa-desktop-agent/");
    expect(screen.getByTestId("link-install-desktop-windows").getAttribute("href")).toBe("/guardian-qs/lsoa-desktop-agent/?platform=windows#install");
    expect(screen.getByTestId("link-install-desktop-macos").getAttribute("href")).toBe("/guardian-qs/lsoa-desktop-agent/?platform=macos#install");
    expect(screen.getByTestId("link-install-desktop-linux").getAttribute("href")).toBe("/guardian-qs/lsoa-desktop-agent/?platform=linux#install");
    expect(screen.getByTestId("link-install-gpjacob-hub").getAttribute("href")).toBe("/guardian-qs/full-hub-install?platform=macos");
    expect(screen.getByRole("link", { name: "Hub setup" }).getAttribute("href")).toBe("/guardian-qs/full-hub-install");
    expect(screen.getByRole("link", { name: "Pi setup" }).getAttribute("href")).toBe("/guardian-qs/full-hub-install#pi-installers");
    const source = screen.getByRole("link", { name: "GitHub source" });
    expect(source.getAttribute("href")).toBe("https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform");
    expect(source.getAttribute("rel")).toBe("noopener noreferrer");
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

  it("remembers GP before handing off to the existing login", () => {
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    document.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(screen.getByRole("link", { name: "Choose GP" }));
    expect(localStorage.getItem(AGENT_CHOICE_KEY)).toBe("gp");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("remembers Jacob before handing off to the existing login", () => {
    chooseAgent("jill");
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    document.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(screen.getByRole("link", { name: "Choose Jacob" }));
    expect(localStorage.getItem(AGENT_CHOICE_KEY)).toBe("jacob");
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
