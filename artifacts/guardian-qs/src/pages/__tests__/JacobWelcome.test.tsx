// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import JacobWelcome from "../JacobWelcome";

afterEach(cleanup);

describe("public Jacob welcome", () => {
  it("shows the approved character and one explicit login action", () => {
    render(<JacobWelcome loginHref="/sign-in?next=%2Fjacob" />);
    expect(screen.getByRole("heading", { name: "Jacob", level: 1 })).toBeTruthy();
    expect(screen.getByAltText("Jacob character")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Guardian Posse Cyber Pi2 Overwatch" })).toBeTruthy();
    expect(screen.getByAltText("Guardian Posse eagle emblem")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "OVERWATCH", level: 2 })).toBeTruthy();
    expect(screen.getByText("Guardian Posse Cyber Pi2")).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href"))
      .toBe("/sign-in?next=%2Fjacob");
    expect(document.title).toBe("Jacob");
  });

  it("retains the supplied deployment prefix on the login destination", () => {
    render(<JacobWelcome loginHref="/guardian-qs/sign-in?next=%2Fjacob" />);
    expect(screen.getByRole("link", { name: "Log in" }).getAttribute("href"))
      .toBe("/guardian-qs/sign-in?next=%2Fjacob");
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
