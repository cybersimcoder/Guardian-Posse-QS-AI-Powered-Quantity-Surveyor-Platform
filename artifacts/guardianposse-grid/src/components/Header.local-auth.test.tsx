import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Header } from "./Header";

afterEach(cleanup);

describe("native header without Clerk", () => {
  it("renders navigation and local account controls without a Clerk provider", () => {
    render(<Header />);
    expect(screen.getByAltText("Guardian Posse")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Local account" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Account setup" }).length).toBeGreaterThan(0);
  });
});
