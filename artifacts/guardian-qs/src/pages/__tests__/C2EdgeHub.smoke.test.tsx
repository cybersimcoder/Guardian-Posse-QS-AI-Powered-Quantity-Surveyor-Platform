/**
 * Smoke test — C2EdgeHub.tsx (FAM-C2E dashboard, GP-#2020–#2029)
 */
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/preact";
import C2EdgeHub from "../C2EdgeHub.js";

vi.mock("lucide-preact", () => {
  const el = () => null;
  return new Proxy({}, { get: () => el });
});

global.fetch = vi.fn().mockResolvedValue({
  ok: false,
  json: () => Promise.resolve({}),
});

describe("C2EdgeHub smoke", () => {
  it("renders without crashing", () => {
    const { container } = render(<C2EdgeHub />);
    expect(container.firstChild).toBeTruthy();
  });

  it("shows FAM-C2E heading content", () => {
    const { getByText } = render(<C2EdgeHub />);
    expect(getByText(/C2 Edge Sovereignty Hub/i)).toBeTruthy();
  });

  it("shows topology labels", () => {
    const { getByText } = render(<C2EdgeHub />);
    expect(getByText(/MacBook Pro/i)).toBeTruthy();
    expect(getByText(/Mac Mini/i)).toBeTruthy();
  });

  it("shows GP number range", () => {
    const { container } = render(<C2EdgeHub />);
    expect(container.textContent).toContain("GP-#2020");
    expect(container.textContent).toContain("GP-#2029");
  });

  it("shows all 10 invention codes", () => {
    const { container } = render(<C2EdgeHub />);
    const text = container.textContent ?? "";
    const codes = ["C2EA-CR", "C2EH-CR", "C2ED-CR", "C2ER-CR", "C2EI-CR",
                   "C2EL-CR", "C2EK-CR", "C2EN-CR", "C2EF-CR", "C2EV-CR"];
    for (const code of codes) {
      expect(text).toContain(code);
    }
  });

  it("shows quick-start install command", () => {
    const { container } = render(<C2EdgeHub />);
    expect(container.textContent).toContain("install-c2edge.sh");
  });

  it("shows Hub absence protocol section", () => {
    const { getByText } = render(<C2EdgeHub />);
    expect(getByText(/Hub Absence Protocol/i)).toBeTruthy();
  });
});
