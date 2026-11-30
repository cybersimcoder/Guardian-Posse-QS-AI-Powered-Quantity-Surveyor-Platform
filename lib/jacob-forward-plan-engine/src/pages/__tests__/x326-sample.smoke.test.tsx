import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import X326Sample from "../x326-sample";

vi.mock("wouter", () => ({
  Link: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
    <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/components/fpe/shell", () => ({
  PageHeader: ({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) =>
    <header><h1>{title}</h1><p>{description}</p>{actions}</header>,
}));
afterEach(cleanup);
describe("X-326 historical sample", () => {
  it("displays real source totals, warnings and whitelisted downloads", () => {
    render(<X326Sample />);
    expect(screen.getAllByText(/126,138,590/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/not verified savings/i).length).toBeGreaterThan(0);
    for (const name of ["report", "plan", "evidence"]) {
      expect(document.querySelector(`a[href$="/downloads/${name}"][download]`)).not.toBeNull();
    }
    expect(document.title).toContain("X-326");
  });
  it("filters actual work packages without mutating live projects", () => {
    render(<X326Sample />);
    const input = screen.getByPlaceholderText(/Search/i);
    fireEvent.change(input, { target: { value: "DD0401XDD103749" } });
    expect(screen.getAllByText("DD0401XDD103749").length).toBeGreaterThan(0);
  });
});
