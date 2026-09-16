import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import MarsameOffline from "../index";

describe("MarsameOffline Smoke Test", () => {
  it("renders the dashboard", () => {
    render(<MarsameOffline />);
    expect(screen.getByText("Surveys")).toBeTruthy();
    expect(screen.getByText(/Manage local MARSAME/i)).toBeTruthy();
  });
});
